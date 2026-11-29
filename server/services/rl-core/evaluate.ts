/**
 * RL CORE — GREEDY EVALUATION
 * ------------------------------------------------------------------
 * Replays a trained Q table over an evaluation window with epsilon = 0
 * and produces the institutional report: after-fee NAV curve, per-step
 * return moments, action distribution, state coverage, and the
 * equal-weight buy & hold benchmark on identical cost physics.
 *
 * Registry conventions honored here: per-OBSERVATION (non-annualized)
 * Sharpe for the ledger, non-excess kurtosis, one observation = one
 * 2-session RL step (120 observations per NEPSE year).
 */

import { NepsePortfolioRlEnv } from './env.ts';
import { TabularQLearningAgent } from './agent.ts';
import {
  buildRlActionSpace,
  type RlDiscretizer,
  type RlDayFeatures,
  OBSERVATIONS_PER_YEAR
} from './features.ts';
import type { RlMarketData } from './bars.ts';
import type {
  RlActionDistributionRow,
  RlEquityPoint,
  RlEvaluationReport,
  RlPortfolioConfig
} from '../../../src/types/rlCore.ts';

const MAX_CURVE_POINTS = 500;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export interface RlGreedyPolicy {
  agent: TabularQLearningAgent;
  discretizer: RlDiscretizer;
}

export function runGreedyEvaluation(params: {
  policy: RlGreedyPolicy;
  market: RlMarketData;
  features: RlDayFeatures[];
  config: RlPortfolioConfig;
  startIdx: number;
  endIdx: number;
}): RlEvaluationReport {
  const { policy, market, features, config, startIdx, endIdx } = params;
  const actions = buildRlActionSpace(config);
  const env = new NepsePortfolioRlEnv({ market, features, discretizer: policy.discretizer, actions, config });

  let stateKey = env.reset(startIdx, endIdx);
  const statesVisited = new Set<string>();
  const actionCounts = new Array(actions.length).fill(0);

  while (stateKey !== null && !env.isDone()) {
    if (stateKey !== null) statesVisited.add(stateKey);
    const actionId = policy.agent.greedyAction(stateKey);
    actionCounts[actionId] = (actionCounts[actionId] ?? 0) + 1;
    const res = env.step(actionId);
    stateKey = res.stateKey;
  }

  const steps = env.stepRecords;
  const navs = steps.map((s) => s.navAfter);
  const returns: number[] = [];
  let prevNav = config.initialCapitalNpr;
  for (const nav of navs) {
    if (prevNav > 0) returns.push(nav / prevNav - 1);
    prevNav = nav;
  }

  // ---- Return moments (registry convention: non-excess kurtosis). ----
  const nObs = returns.length;
  const mean = nObs > 0 ? returns.reduce((a, b) => a + b, 0) / nObs : 0;
  const std =
    nObs > 1
      ? Math.sqrt(returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (nObs - 1))
      : 0;
  let skew = 0;
  let kurt = 3;
  if (std > 1e-12 && nObs > 2) {
    let m3 = 0;
    let m4 = 0;
    for (const r of returns) {
      const z = (r - mean) / std;
      m3 += z ** 3;
      m4 += z ** 4;
    }
    skew = m3 / nObs;
    kurt = m4 / nObs;
  }

  // ---- Equity curve & drawdown. ----
  const curve: RlEquityPoint[] = [];
  const bench = env.runEqualWeightBuyHoldBenchmark(startIdx, endIdx);
  const benchFinal = bench.finalNav;
  const benchInitial = bench.initialNav > 0 ? bench.initialNav : 1;
  let peak = config.initialCapitalNpr;
  const thinning = Math.max(1, Math.ceil(steps.length / MAX_CURVE_POINTS));
  steps.forEach((s, i) => {
    if (s.navAfter > peak) peak = s.navAfter;
    const dd = peak > 0 ? Math.max(0, 1 - s.navAfter / peak) : 0;
    const elapsedFrac = steps.length > 0 ? (i + 1) / steps.length : 1;
    const benchNav = benchInitial * (1 + (benchFinal / benchInitial - 1) * elapsedFrac);
    if (i % thinning === 0 || i === steps.length - 1) {
      curve.push({
        date: s.decisionDate,
        nav: round2(s.navAfter),
        benchmarkNav: round2(benchNav),
        drawdownPct: round2(dd * 100),
        investedPct: round2(s.investedPct)
      });
    }
  });

  // ---- Metrics. ----
  const finalNav = navs.length > 0 ? navs[navs.length - 1] : config.initialCapitalNpr;
  const netReturnPct = (finalNav / config.initialCapitalNpr - 1) * 100;
  const years = nObs / OBSERVATIONS_PER_YEAR;
  const cagrPct =
    years > 0 && finalNav > 0 && config.initialCapitalNpr > 0
      ? (Math.pow(finalNav / config.initialCapitalNpr, 1 / years) - 1) * 100
      : 0;
  const perObsSharpe = std > 1e-12 ? mean / std : 0;
  const annualizedSharpe = perObsSharpe * Math.sqrt(OBSERVATIONS_PER_YEAR);
  const downside = returns.filter((r) => r < 0);
  const downsideStd =
    downside.length > 1
      ? Math.sqrt(downside.reduce((a, r) => a + r * r, 0) / downside.length)
      : 0;
  const annualizedSortino = downsideStd > 1e-12 ? (mean / downsideStd) * Math.sqrt(OBSERVATIONS_PER_YEAR) : 0;
  let maxDd = 0;
  peak = config.initialCapitalNpr;
  for (const nav of navs) {
    if (nav > peak) peak = nav;
    const dd = peak > 0 ? 1 - nav / peak : 0;
    if (dd > maxDd) maxDd = dd;
  }
  const wins = returns.filter((r) => r > 0).length;
  const grossWin = returns.filter((r) => r > 0).reduce((a, b) => a + b, 0);
  const grossLoss = Math.abs(returns.filter((r) => r < 0).reduce((a, b) => a + b, 0));
  const profitFactor = grossLoss > 1e-12 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0;
  const totalFees = steps.reduce((a, s) => a + s.feesNpr, 0);
  const totalCgt = steps.reduce((a, s) => a + s.cgtNpr, 0);
  const avgExposure = steps.length > 0 ? steps.reduce((a, s) => a + s.investedPct, 0) / steps.length : 0;

  const actionDistribution: RlActionDistributionRow[] = actions.map((a) => {
    const count = actionCounts[a.actionId] ?? 0;
    return {
      actionId: a.actionId,
      label: a.label,
      count,
      pct: steps.length > 0 ? round2((count / steps.length) * 100) : 0
    };
  });

  const statesPossible = policy.discretizer.statesPossible();
  const benchmarkReturnPct = (benchFinal / benchInitial - 1) * 100;

  return {
    startDate: steps.length > 0 ? steps[0].decisionDate : '',
    endDate: steps.length > 0 ? steps[steps.length - 1].execDate : '',
    steps: steps.length,
    observationsPerYear: OBSERVATIONS_PER_YEAR,
    metrics: {
      netReturnPct: round2(netReturnPct),
      cagrPct: round2(cagrPct),
      annualizedSharpe: round3(annualizedSharpe),
      annualizedSortino: round3(annualizedSortino),
      maxDrawdownPct: round2(maxDd * 100),
      winRatePct: round2(nObs > 0 ? (wins / nObs) * 100 : 0),
      profitFactor: round2(profitFactor),
      avgExposurePct: round2(avgExposure),
      rebalanceCount: steps.length,
      totalFeesNpr: round2(totalFees),
      totalCgtNpr: round2(totalCgt),
      stepsCount: steps.length,
      perObservationSharpe: round4(perObsSharpe)
    },
    benchmarks: {
      equalWeightBuyHoldReturnPct: round2(benchmarkReturnPct),
      alphaVsEqualWeightPct: round2(netReturnPct - benchmarkReturnPct),
      cashReturnPct: 0
    },
    stepReturnsStats: {
      nObs,
      mean: round4(mean),
      std: round4(std),
      skew: round3(skew),
      kurtosis: round3(kurt)
    },
    actionDistribution,
    stateCoverage: {
      statesVisited: statesVisited.size,
      statesPossible,
      visitCoveragePct: round2(statesPossible > 0 ? (statesVisited.size / statesPossible) * 100 : 0)
    },
    equityCurve: curve
  };
}
