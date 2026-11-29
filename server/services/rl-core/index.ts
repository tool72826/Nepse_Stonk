/**
 * RL CORE — PUBLIC SURFACE
 * ------------------------------------------------------------------
 * Everything the Express server and the rl-cli need:
 *   runRlTraining / evaluateRlModel / listRlModels / getRlModelArtifact
 *   getRlStatus / ingestNepseOpenDataArchive
 *
 * Boundaries are enforced here so both callers agree on them.
 */

import fs from 'fs';
import path from 'path';

import {
  getRlDataCoverage,
  ingestNepseOpenDataArchive,
  loadRlMarketData
} from './bars.ts';
import { buildRlFeatureSeries } from './features.ts';
import { TabularQLearningAgent } from './agent.ts';
import { runGreedyEvaluation } from './evaluate.ts';
import {
  rlModelsDir,
  runRlTraining,
  RL_DEFAULT_PORTFOLIO_CONFIG,
  RL_DEFAULT_QLEARNING_CONFIG,
  type RlTrainParams
} from './trainer.ts';
import { discretizerFromSpec } from './features.ts';
import { defaultTrialRegistry } from '../engine-core/trial-registry.ts';
import type {
  RlEvaluateRequest,
  RlModelArtifact,
  RlModelSummary,
  RlSplitSpec,
  RlStatusPayload,
  RlTrainRequest,
  RlTrainingReport
} from '../../../src/types/rlCore.ts';

/** Hard bounds shared by /api/rl/train and rl-cli flags. */
export const RL_BOUNDS = {
  epochsMin: 10,
  epochsMax: 2000,
  universeSizeMin: 3,
  universeSizeMax: 20,
  lambdaMin: 0,
  lambdaMax: 3,
  gammaMin: 0.8,
  gammaMax: 0.995,
  alpha0Min: 0.01,
  alpha0Max: 0.5,
  epsilon0Min: 0.05,
  epsilon0Max: 0.9,
  initialCapitalMin: 1_000,
  initialCapitalMax: 10_000_000_000,
  maxWindowTradingDays: 4500
} as const;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MODEL_ID_RE = /^[a-zA-Z0-9_\-]{3,80}$/;

function assertIsoDate(label: string, value: string | undefined): void {
  if (value !== undefined && !ISO_DATE_RE.test(value)) {
    throw new Error(`Invalid ${label} "${value}": expected YYYY-MM-DD.`);
  }
}

function clampNumber(label: string, value: number | undefined, min: number, max: number): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Invalid ${label} ${value}: must be within [${min}, ${max}].`);
  }
  return value;
}

/** Validate & clamp a /api/rl/train request into trainer params. */
export function translateTrainRequest(request: RlTrainRequest): RlTrainParams {
  assertIsoDate('trainStart', request.trainStart);
  assertIsoDate('trainEnd', request.trainEnd);
  assertIsoDate('testStart', request.testStart);
  assertIsoDate('testEnd', request.testEnd);

  return {
    qLearning: {
      epochs: clampNumber('epochs', request.epochs, RL_BOUNDS.epochsMin, RL_BOUNDS.epochsMax),
      gamma: clampNumber('gamma', request.gamma, RL_BOUNDS.gammaMin, RL_BOUNDS.gammaMax),
      alpha0: clampNumber('alpha0', request.alpha0, RL_BOUNDS.alpha0Min, RL_BOUNDS.alpha0Max),
      epsilon0: clampNumber('epsilon0', request.epsilon0, RL_BOUNDS.epsilon0Min, RL_BOUNDS.epsilon0Max),
      seed: request.seed
    },
    portfolio: {
      universeSize: clampNumber(
        'universeSize',
        request.universeSize,
        RL_BOUNDS.universeSizeMin,
        RL_BOUNDS.universeSizeMax
      ),
      drawdownPenaltyLambda: clampNumber(
        'drawdownPenaltyLambda',
        request.drawdownPenaltyLambda,
        RL_BOUNDS.lambdaMin,
        RL_BOUNDS.lambdaMax
      ),
      minRebalanceIntervalSteps: clampNumber(
        'minRebalanceIntervalSteps',
        request.minRebalanceIntervalSteps,
        0,
        20
      )
    },
    trainStart: request.trainStart,
    trainEnd: request.trainEnd,
    testStart: request.testStart,
    testEnd: request.testEnd,
    embargoDays: clampNumber('embargoDays', request.embargoDays, 0, 60),
    modelId: request.modelId
  };
}

export { runRlTraining, RL_DEFAULT_PORTFOLIO_CONFIG, RL_DEFAULT_QLEARNING_CONFIG };
export { ingestNepseOpenDataArchive, getRlDataCoverage };

/* ------------------------------------------------------------------ */
/* Model artifacts                                                      */
/* ------------------------------------------------------------------ */

export function listRlModels(): RlModelSummary[] {
  const dir = rlModelsDir();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const raw = fs.readFileSync(path.join(dir, f), 'utf8');
        const artifact = JSON.parse(raw) as RlModelArtifact;
        return summarizeArtifact(artifact);
      } catch {
        return null;
      }
    })
    .filter((x): x is RlModelSummary => x !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getRlModelArtifact(modelId: string): RlModelArtifact {
  if (!MODEL_ID_RE.test(modelId)) {
    throw new Error(`Invalid modelId "${modelId}".`);
  }
  const artifactPath = path.join(rlModelsDir(), `${modelId}.json`);
  if (!fs.existsSync(artifactPath)) {
    throw new Error(`RL model artifact not found: ${modelId}`);
  }
  return JSON.parse(fs.readFileSync(artifactPath, 'utf8')) as RlModelArtifact;
}

function summarizeArtifact(a: RlModelArtifact): RlModelSummary {
  return {
    modelId: a.modelId,
    createdAt: a.createdAt,
    trialId: a.registry?.trialId ?? null,
    decidedStatus:
      a.oosSummary?.verdict === 'SHADOW_CANDIDATE'
        ? 'shadow'
        : a.oosSummary?.verdict === 'GRAVEYARD'
        ? 'killed'
        : 'none',
    oos: {
      annualizedSharpe: a.oosSummary?.annualizedSharpe ?? 0,
      netReturnPct: a.oosSummary?.netReturnPct ?? 0,
      maxDrawdownPct: a.oosSummary?.maxDrawdownPct ?? 0,
      dsr: a.oosSummary?.dsr ?? null,
      verdict: a.oosSummary?.verdict ?? 'UNDECIDED'
    },
    qStates: Object.keys(a.qTable ?? {}).length,
    split: a.config?.split as RlSplitSpec
  };
}

/** Re-run greedy evaluation for a saved model over its (or a custom) window. */
export function evaluateRlModel(request: RlEvaluateRequest) {
  const artifact = getRlModelArtifact(request.modelId);
  const portfolio = artifact.config.portfolio;
  const qLearning = artifact.config.qLearning;

  const evalFrom = request.startDate ?? artifact.config.split.trainStart;
  const evalTo = request.endDate ?? artifact.config.split.testEnd;
  assertIsoDate('startDate', request.startDate);
  assertIsoDate('endDate', request.endDate);

  const market = loadRlMarketData(evalFrom, evalTo);
  const fromIdx = market.dateIndex.get(evalFrom);
  const toIdx = market.dateIndex.get(evalTo);
  if (fromIdx === undefined || toIdx === undefined) {
    throw new Error(`Evaluation window [${evalFrom}, ${evalTo}] outside available bar coverage.`);
  }
  if (toIdx - fromIdx > RL_BOUNDS.maxWindowTradingDays) {
    throw new Error(`Evaluation window exceeds ${RL_BOUNDS.maxWindowTradingDays} sessions.`);
  }

  const features = buildRlFeatureSeries(market, portfolio);
  // Discretizer thresholds are frozen in the artifact (train-era medians).
  const discretizer = discretizerFromSpec(artifact.discretizer ?? { vol20MedianAnnPct: 30, turnoverTrendRatioThreshold: 0.9, legend: [] });
  const agent = new TabularQLearningAgent(
    portfolio.exposureTiers.length * portfolio.weightingSchemes.length,
    qLearning.seed
  );
  agent.loadQTable(artifact.qTable ?? {});

  const report = runGreedyEvaluation({
    policy: { agent, discretizer },
    market,
    features,
    config: portfolio,
    startIdx: fromIdx,
    endIdx: toIdx
  });

  return {
    modelId: artifact.modelId,
    evaluatedAt: new Date().toISOString(),
    window: { startDate: evalFrom, endDate: evalTo },
    registeredSplit: artifact.config.split,
    evaluation: report
  };
}

/* ------------------------------------------------------------------ */
/* Status                                                               */
/* ------------------------------------------------------------------ */

export function getRlStatus(): RlStatusPayload {
  const coverage = getRlDataCoverage();
  const models = listRlModels();
  const registry = defaultTrialRegistry();
  const stats = registry.stats();
  return {
    computedAt: new Date().toISOString(),
    dataLake: coverage,
    models,
    registry: {
      nTrials: stats.nTrials,
      byStatus: stats.byStatus,
      graveyardCount: stats.graveyardCount,
      championCount: stats.championCount,
      families: stats.families,
      lastActivityAt: stats.lastActivityAt,
      registryPath: stats.registryPath
    }
  };
}

export function getRlTrials() {
  const registry = defaultTrialRegistry();
  return {
    stats: registry.stats(),
    trials: registry.list().map((t) => ({
      trialId: t.trialId,
      family: t.family,
      hypothesis: t.hypothesis,
      status: t.status,
      split: t.split,
      registeredAt: t.registeredAt,
      metricsOOS: t.metricsOOS,
      dsr: t.dsr,
      decisionNote: t.decisionNote
    }))
  };
}

export type { RlTrainingReport };
