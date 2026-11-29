/**
 * RL CORE — TRAINER
 * ------------------------------------------------------------------
 * The registry-honest training pipeline. The order of operations IS
 * the honesty guarantee:
 *
 *   1. Load PIT bars + compute causal features over the full window.
 *   2. Derive/validate the purged split (embargo enforced in TRADING
 *      days between train end and test start).
 *   3. Fit the discretizer on the TRAIN slice only, then freeze it.
 *   4. REGISTER the trial BEFORE training: family, falsifiable
 *      hypothesis, paramsHash, exact split. Graveyard or active
 *      duplicates block the run — dead hypotheses stay dead.
 *   5. Train tabular Q-learning over the train window.
 *   6. Evaluate greedy policy on the untouched test window.
 *   7. Record the lifecycle decision with per-observation OOS metrics
 *      and the Deflated Sharpe Ratio (nTrials supplied by the registry
 *      — the multiple-testing correction you cannot fake).
 *   8. Persist the model artifact under db/engine/rl/models/.
 *
 * Deterministic end-to-end: same data, same config, same seed ->
 * byte-identical Q table and report.
 */

import fs from 'fs';
import path from 'path';
import { createHash } from 'node:crypto';

import { loadRlMarketData, type RlMarketData } from './bars.ts';
import { buildRlFeatureSeries, buildRlActionSpace, fitRlDiscretizer, type RlDayFeatures } from './features.ts';
import { NepsePortfolioRlEnv } from './env.ts';
import { TabularQLearningAgent } from './agent.ts';
import { runGreedyEvaluation } from './evaluate.ts';
import { defaultTrialRegistry, deflatedSharpeRatio } from '../engine-core/trial-registry.ts';
import type {
  RlEvaluationReport,
  RlModelArtifact,
  RlPortfolioConfig,
  RlQLearningConfig,
  RlSplitSpec,
  RlTrainingDiagnostics,
  RlTrainingReport
} from '../../../src/types/rlCore.ts';

export const RL_MODEL_FAMILY = 'rl-portfolio-exposure';

export const RL_DEFAULT_PORTFOLIO_CONFIG: RlPortfolioConfig = {
  universeSize: 10,
  minPriceNpr: 5,
  minHistoryBars: 60,
  exposureTiers: [0, 0.25, 0.5, 0.75, 1.0],
  weightingSchemes: ['EQUAL', 'MOMENTUM', 'LOW_VOL'],
  initialCapitalNpr: 1_000_000,
  applyNepseFees: true,
  drawdownPenaltyLambda: 0.25,
  rebalanceBandPct: 10,
  minRebalanceIntervalSteps: 5
};

export const RL_DEFAULT_QLEARNING_CONFIG: RlQLearningConfig = {
  epochs: 800,
  alpha0: 0.15,
  alphaMin: 0.03,
  epsilon0: 0.25,
  epsilonMin: 0.02,
  gamma: 0.9,
  seed: 1337
};

const MIN_TRAIN_DAYS = 120;
const MIN_TEST_DAYS = 40;
const DEFAULT_EMBARGO_DAYS = 5;
const DIAGNOSTIC_EVERY_N_EPOCHS = 25;
const MAX_EPOCH_CURVE_POINTS = 200;

const MODEL_ID_RE = /^[a-zA-Z0-9_\-]{3,80}$/;

export function rlModelsDir(): string {
  return path.join(process.cwd(), 'db', 'engine', 'rl', 'models');
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function canonicalConfigJson(config: {
  portfolio: RlPortfolioConfig;
  qLearning: RlQLearningConfig;
  split: RlSplitSpec;
}): string {
  return JSON.stringify(config);
}

function buildHypothesis(portfolio: RlPortfolioConfig): string {
  return (
    `Tabular Q-learning on (marketMom20, marketVol20, breadth, leaderMom10, turnoverTrend, exposure) ` +
    `state buckets with a ${portfolio.universeSize}-symbol 20d-ADTV universe and ` +
    `${portfolio.exposureTiers.length} exposure tiers x ${portfolio.weightingSchemes.length} weighting schemes ` +
    `beats cost-aware equal-weight buy-and-hold out-of-sample on NEPSE daily bars after date-aware fees and CGT`
  );
}

/** Trading-day gap between an ISO date and a session index. */
function tradingDayGap(market: RlMarketData, fromIso: string, toIdx: number): number {
  const fromIdx = market.dateIndex.get(fromIso);
  if (fromIdx === undefined) return -1;
  return toIdx - fromIdx;
}

export interface RlTrainParams {
  portfolio?: Partial<RlPortfolioConfig>;
  qLearning?: Partial<RlQLearningConfig>;
  trainStart?: string;
  trainEnd?: string;
  testStart?: string;
  testEnd?: string;
  embargoDays?: number;
  modelId?: string;
}

export function runRlTraining(params: RlTrainParams): RlTrainingReport {
  const portfolio: RlPortfolioConfig = {
    ...RL_DEFAULT_PORTFOLIO_CONFIG,
    ...stripUndefined(params.portfolio)
  };
  const qLearning: RlQLearningConfig = {
    ...RL_DEFAULT_QLEARNING_CONFIG,
    ...stripUndefined(params.qLearning)
  };

  const registry = defaultTrialRegistry();

  // ---- 1. Data window & split derivation ----
  // Full window: data start -> data end (or explicit bounds).
  const dbAny = loadRlMarketDataWindow(params, portfolio);
  const { market, features } = dbAny;

  const dates = market.dates;
  if (dates.length < MIN_TRAIN_DAYS + MIN_TEST_DAYS + DEFAULT_EMBARGO_DAYS) {
    throw new Error(
      `Not enough PIT sessions (${dates.length}) for honest training; need at least ${
        MIN_TRAIN_DAYS + MIN_TEST_DAYS + DEFAULT_EMBARGO_DAYS
      }. Ingest more history first (rl-cli ingest-archive).`
    );
  }

  let split: RlSplitSpec;
  if (params.trainStart || params.trainEnd || params.testStart || params.testEnd) {
    const trainStart = params.trainStart ?? dates[0];
    const trainEnd = params.trainEnd ?? dates[Math.floor(dates.length * 0.7) - 1];
    const testStart = params.testStart ?? dates[Math.floor(dates.length * 0.7) + DEFAULT_EMBARGO_DAYS];
    const testEnd = params.testEnd ?? dates[dates.length - 1];
    split = { trainStart, trainEnd, testStart, testEnd, embargoDays: params.embargoDays ?? DEFAULT_EMBARGO_DAYS };
  } else {
    const trainCut = Math.floor(dates.length * 0.7);
    split = {
      trainStart: dates[0],
      trainEnd: dates[trainCut - 1],
      testStart: dates[Math.min(dates.length - 1, trainCut + DEFAULT_EMBARGO_DAYS)],
      testEnd: dates[dates.length - 1],
      embargoDays: params.embargoDays ?? DEFAULT_EMBARGO_DAYS
    };
  }

  const trainStartIdx = market.dateIndex.get(split.trainStart);
  const trainEndIdx = market.dateIndex.get(split.trainEnd);
  const testStartIdx = market.dateIndex.get(split.testStart);
  const testEndIdx = market.dateIndex.get(split.testEnd);
  if (
    trainStartIdx === undefined ||
    trainEndIdx === undefined ||
    testStartIdx === undefined ||
    testEndIdx === undefined
  ) {
    throw new Error('Split dates fall outside the loaded bar window.');
  }

  // Embargo enforcement in trading days.
  const gap = tradingDayGap(market, split.trainEnd, testStartIdx);
  if (gap < split.embargoDays) {
    throw new Error(
      `Embargo violation: only ${gap} trading sessions between trainEnd ${split.trainEnd} and testStart ${split.testStart}; required >= ${split.embargoDays}.`
    );
  }
  if (trainEndIdx - trainStartIdx + 1 < MIN_TRAIN_DAYS) {
    throw new Error(`Train window too short (${trainEndIdx - trainStartIdx + 1} sessions; min ${MIN_TRAIN_DAYS}).`);
  }
  if (testEndIdx - testStartIdx + 1 < MIN_TEST_DAYS) {
    throw new Error(`Test window too short (${testEndIdx - testStartIdx + 1} sessions; min ${MIN_TEST_DAYS}).`);
  }

  // ---- 2. Discretizer fit on TRAIN slice only ----
  const trainFeatures = features.slice(trainStartIdx, trainEndIdx + 1);
  const discretizer = fitRlDiscretizer(trainFeatures);

  // ---- 3. Trial registration (graveyard gate) ----
  const hypothesis = buildHypothesis(portfolio);
  const paramsHash = createHash('sha1').update(canonicalConfigJson({ portfolio, qLearning, split })).digest('hex');
  const registration = registry.register({
    family: RL_MODEL_FAMILY,
    hypothesis,
    paramsHash,
    split,
    notes: `tabular Q-learning; ${qLearning.epochs} epochs; seed ${qLearning.seed}; actions ${portfolio.exposureTiers.length}x${portfolio.weightingSchemes.length}`
  });

  if (registration.blocked) {
    return buildBlockedReport({ portfolio, qLearning, split, market, registration, hypothesis, paramsHash });
  }

  // ---- 4. Training loop (crash-safe: a failed run is retired, never re-mined) ----
  const actions = buildRlActionSpace(portfolio);
  const agent = new TabularQLearningAgent(actions.length, qLearning.seed);
  const env = new NepsePortfolioRlEnv({ market, features, discretizer, actions, config: portfolio });

  const epochsCurve: Array<{ epoch: number; tdErrorMae: number; epsilon: number; greedyTrainSharpe: number }> = [];
  let tdErrorMaeLastEpoch = 0;
  const thinning = Math.max(1, Math.ceil(qLearning.epochs / MAX_EPOCH_CURVE_POINTS));

  const linearDecay = (from: number, to: number, epoch: number, total: number): number => {
    if (total <= 1) return to;
    const t = (epoch - 1) / (total - 1);
    return from + (to - from) * t;
  };

  try {
  for (let epoch = 1; epoch <= qLearning.epochs; epoch++) {
    const epsilon = linearDecay(qLearning.epsilon0, qLearning.epsilonMin, epoch, qLearning.epochs);
    const alpha = linearDecay(qLearning.alpha0, qLearning.alphaMin, epoch, qLearning.epochs);

    let stateKey = env.reset(trainStartIdx, trainEndIdx);
    let tdAbsSum = 0;
    let tdCount = 0;
    let safety = 0;
    while (stateKey !== null && !env.isDone() && safety < 100000) {
      const actionId = agent.act(stateKey, epsilon);
      const res = env.step(actionId);
      const tdErr = agent.update(
        stateKey,
        actionId,
        res.reward,
        res.stateKey,
        res.done,
        alpha,
        qLearning.gamma
      );
      tdAbsSum += tdErr;
      tdCount++;
      stateKey = res.stateKey;
      safety++;
    }
    tdErrorMaeLastEpoch = tdCount > 0 ? tdAbsSum / tdCount : 0;

    if (epoch % DIAGNOSTIC_EVERY_N_EPOCHS === 0 || epoch === 1 || epoch === qLearning.epochs) {
      const greedyReport = runGreedyEvaluation({
        policy: { agent, discretizer },
        market,
        features,
        config: portfolio,
        startIdx: trainStartIdx,
        endIdx: trainEndIdx
      });
      if (epochsCurve.length < MAX_EPOCH_CURVE_POINTS) {
        epochsCurve.push({
          epoch,
          tdErrorMae: round4To(tdErrorMaeLastEpoch),
          epsilon: round4To(epsilon),
          greedyTrainSharpe: greedyReport.metrics.annualizedSharpe
        });
      }
    } else if (epoch % thinning === 0 && epochsCurve.length < MAX_EPOCH_CURVE_POINTS) {
      epochsCurve.push({
        epoch,
        tdErrorMae: round4To(tdErrorMaeLastEpoch),
        epsilon: round4To(epsilon),
        greedyTrainSharpe: 0
      });
    }
  }
  } catch (err) {
    // The attempt was registered; retire it with the failure reason so the
    // ledger stays honest (the hypothesis was never evaluated, not killed).
    registry.decide(
      registration.trialId as string,
      'retired',
      `run failed before evaluation: ${(err as Error)?.message || String(err)}`
    );
    throw err;
  }

  const agentStats = agent.stats();

  // ---- 5. Out-of-sample greedy evaluation ----
  const oos = runGreedyEvaluation({
    policy: { agent, discretizer },
    market,
    features,
    config: portfolio,
    startIdx: testStartIdx,
    endIdx: testEndIdx
  });

  // ---- 6. Registry lifecycle decision with DSR ----
  const nTrialsAtDecision = registry.nTrials();
  const dsrInput = {
    sr: oos.metrics.perObservationSharpe,
    nObs: oos.stepReturnsStats.nObs,
    skew: oos.stepReturnsStats.skew,
    kurt: oos.stepReturnsStats.kurtosis,
    nTrials: nTrialsAtDecision
  };
  const dsr = Number.isFinite(dsrInput.sr) ? deflatedSharpeRatio(dsrInput) : null;
  const promoteToShadow =
    dsr !== null &&
    Number.isFinite(dsr) &&
    dsr >= 0.5 &&
    oos.metrics.annualizedSharpe > 0.25;

  const decisionNote =
    `OOS ann. Sharpe ${oos.metrics.annualizedSharpe.toFixed(2)}, DSR ${
      dsr !== null && Number.isFinite(dsr) ? dsr.toFixed(3) : 'n/a'
    } over ${oos.stepReturnsStats.nObs} observations; alpha vs equal-weight B&H ${
      oos.benchmarks.alphaVsEqualWeightPct.toFixed(2)
    }%.`;

  const decision = registry.decide(
    registration.trialId as string,
    promoteToShadow ? 'shadow' : 'killed',
    decisionNote,
    {
      sr: round4To(oos.metrics.perObservationSharpe),
      nObs: oos.stepReturnsStats.nObs,
      hitRate: round2To(oos.metrics.winRatePct / 100),
      trades: oos.metrics.rebalanceCount,
      maxDrawdown: round2To(oos.metrics.maxDrawdownPct / 100)
    },
    dsrInput
  );

  // ---- 7. Persist artifact ----
  const modelId = sanitizeModelId(params.modelId) ?? generateModelId(qLearning.seed);
  const artifact: RlModelArtifact = {
    version: 1,
    modelId,
    createdAt: new Date().toISOString(),
    config: { portfolio, qLearning, split },
    discretizer: discretizer.spec,
    qTable: agent.serializeQTable(),
    training: {
      epochs: qLearning.epochs,
      finalEpsilon: round4To(qLearning.epsilonMin),
      finalAlpha: round4To(qLearning.alphaMin),
      tdErrorMaeLastEpoch: round4To(tdErrorMaeLastEpoch),
      greedyTrainAnnualizedSharpe: epochsCurve.length > 0 ? epochsCurve[epochsCurve.length - 1].greedyTrainSharpe : 0,
      statesVisited: agentStats.statesVisited,
      qCellsPopulated: agentStats.qCellsPopulated,
      qCellCount: agentStats.qCellsPopulated,
      epochsCurve
    },
    registry: {
      trialId: registration.trialId,
      family: RL_MODEL_FAMILY,
      hypothesis,
      paramsHash
    },
    oosSummary: {
      annualizedSharpe: oos.metrics.annualizedSharpe,
      netReturnPct: oos.metrics.netReturnPct,
      maxDrawdownPct: oos.metrics.maxDrawdownPct,
      dsr: dsr !== null && Number.isFinite(dsr) ? round3(dsr) : null,
      verdict: promoteToShadow ? 'SHADOW_CANDIDATE' : 'GRAVEYARD'
    }
  };

  const modelsDir = rlModelsDir();
  fs.mkdirSync(modelsDir, { recursive: true });
  const artifactPath = path.join(modelsDir, `${modelId}.json`);
  fs.writeFileSync(artifactPath, JSON.stringify(artifact), 'utf8');

  // ---- 8. Assemble report ----
  const symbolsSeen = market.seriesBySymbol.size;
  return {
    modelId,
    computedAt: new Date().toISOString(),
    hypothesis,
    config: { portfolio, qLearning, split },
    dataWindow: {
      trainStart: split.trainStart,
      trainEnd: split.trainEnd,
      testStart: split.testStart,
      testEnd: split.testEnd,
      trainTradingDays: trainEndIdx - trainStartIdx + 1,
      testTradingDays: testEndIdx - testStartIdx + 1,
      embargoTradingDays: gap,
      symbolsSeen
    },
    trainDiagnostics: artifact.training,
    oosEvaluation: oos,
    registry: {
      trialId: registration.trialId,
      family: RL_MODEL_FAMILY,
      hypothesis,
      paramsHash,
      blocked: false,
      blockReason: null,
      decidedStatus: decision.ok ? (promoteToShadow ? 'shadow' : 'killed') : 'none',
      dsr: dsr !== null && Number.isFinite(dsr) ? round3(dsr) : null,
      nTrialsAtDecision,
      note: decision.ok ? decisionNote : decision.reason
    },
    artifactPath
  };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

function round4To(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}
function round2To(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/** Drop undefined entries so request translators cannot nuke defaults. */
function stripUndefined<T extends Record<string, unknown>>(raw: T | undefined): Partial<T> {
  if (!raw) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

function loadRlMarketDataWindow(params: RlTrainParams, effectivePortfolio: RlPortfolioConfig): {
  market: RlMarketData;
  features: RlDayFeatures[];
} {
  const from = params.trainStart ?? '0000-01-01';
  const to = params.testEnd ?? '9999-12-31';
  const market = loadRlMarketData(from, to);
  // Features MUST be computed with the exact effective config the env will
  // use (universe size, eligibility floors) — never a re-merged copy.
  const features = buildRlFeatureSeries(market, effectivePortfolio);
  return { market, features };
}

function sanitizeModelId(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!MODEL_ID_RE.test(trimmed)) {
    throw new Error(`Invalid modelId "${raw}": must match ${MODEL_ID_RE}.`);
  }
  return trimmed;
}

function generateModelId(seed: number): string {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return `rlpo-${stamp}-s${seed}`;
}

function buildBlockedReport(ctx: {
  portfolio: RlPortfolioConfig;
  qLearning: RlQLearningConfig;
  split: RlSplitSpec;
  market: RlMarketData;
  registration: { blocked: boolean; reason: string; trialId: string | null };
  hypothesis: string;
  paramsHash: string;
}): RlTrainingReport {
  const emptyEval: RlEvaluationReport = {
    startDate: '',
    endDate: '',
    steps: 0,
    observationsPerYear: 120,
    metrics: {
      netReturnPct: 0,
      cagrPct: 0,
      annualizedSharpe: 0,
      annualizedSortino: 0,
      maxDrawdownPct: 0,
      winRatePct: 0,
      profitFactor: 0,
      avgExposurePct: 0,
      rebalanceCount: 0,
      totalFeesNpr: 0,
      totalCgtNpr: 0,
      stepsCount: 0,
      perObservationSharpe: 0
    },
    benchmarks: { equalWeightBuyHoldReturnPct: 0, alphaVsEqualWeightPct: 0, cashReturnPct: 0 },
    stepReturnsStats: { nObs: 0, mean: 0, std: 0, skew: 0, kurtosis: 3 },
    actionDistribution: [],
    stateCoverage: { statesVisited: 0, statesPossible: 216, visitCoveragePct: 0 },
    equityCurve: []
  };
  return {
    modelId: '(blocked)',
    computedAt: new Date().toISOString(),
    hypothesis: ctx.hypothesis,
    config: { portfolio: ctx.portfolio, qLearning: ctx.qLearning, split: ctx.split },
    dataWindow: {
      trainStart: ctx.split.trainStart,
      trainEnd: ctx.split.trainEnd,
      testStart: ctx.split.testStart,
      testEnd: ctx.split.testEnd,
      trainTradingDays: 0,
      testTradingDays: 0,
      embargoTradingDays: 0,
      symbolsSeen: ctx.market.seriesBySymbol.size
    },
    trainDiagnostics: {
      epochs: 0,
      finalEpsilon: 0,
      finalAlpha: 0,
      tdErrorMaeLastEpoch: 0,
      greedyTrainAnnualizedSharpe: 0,
      statesVisited: 0,
      qCellsPopulated: 0,
      qCellCount: 0,
      epochsCurve: []
    },
    oosEvaluation: emptyEval,
    registry: {
      trialId: ctx.registration.trialId,
      family: RL_MODEL_FAMILY,
      hypothesis: ctx.hypothesis,
      paramsHash: ctx.paramsHash,
      blocked: true,
      blockReason: ctx.registration.reason,
      decidedStatus: 'none',
      dsr: null,
      nTrialsAtDecision: 0,
      note: ctx.registration.reason
    },
    artifactPath: ''
  };
}
