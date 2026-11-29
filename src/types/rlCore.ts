/**
 * RL CORE TYPES (client-safe)
 * ------------------------------------------------------------------
 * Shared payload contracts for the tabular Q-learning NEPSE portfolio
 * allocator (server/services/rl-core). Zero server imports so the
 * Strategy Lab frontend can consume /api/rl/* responses directly.
 *
 * Design language mirrors researchAndStrategy.ts: verdict unions in
 * SCREAMING_SNAKE, percentages suffixed Pct, NPR amounts suffixed Npr.
 */

/* ------------------------------------------------------------------ */
/* Configuration                                                        */
/* ------------------------------------------------------------------ */

export type RlWeightingSchemeId = 'EQUAL' | 'MOMENTUM' | 'LOW_VOL';

export interface RlPortfolioConfig {
  /** Top-K symbols per decision day ranked by 20d ADTV (3..20). */
  universeSize: number;
  /** Minimum eligible last price in NPR (dust / parking-lot guard). */
  minPriceNpr: number;
  /** Minimum rolling bar history before a symbol is eligible. */
  minHistoryBars: number;
  /** Discrete invested-fraction tiers the agent may choose (0..1). */
  exposureTiers: number[];
  /** Weighting schemes applied to the invested fraction. */
  weightingSchemes: RlWeightingSchemeId[];
  /** Starting sandbox NAV in NPR. */
  initialCapitalNpr: number;
  /** Replay date-aware NEPSE commission / SEBON / DP fees and CGT. */
  applyNepseFees: boolean;
  /** Reward penalty weight on drawdown deepening (per unit fraction). */
  drawdownPenaltyLambda: number;
  /** No-trade band: skip rebalance when total |target-current| weight drift is below this fraction of NAV. Kills fee-churning micro-rebalances. */
  rebalanceBandPct: number;
  /** Minimum decision steps between executed rebalances (1 step = 2 sessions). Institutional cadence guard against state-boundary flicker. */
  minRebalanceIntervalSteps: number;
}

export interface RlQLearningConfig {
  /** Full passes over the train window. */
  epochs: number;
  /** Initial and floor learning rates (linear decay per epoch). */
  alpha0: number;
  alphaMin: number;
  /** Initial and floor exploration rates (linear decay per epoch). */
  epsilon0: number;
  epsilonMin: number;
  /** Discount factor per decision step. */
  gamma: number;
  /** Deterministic xorshift32 seed — reproducible training, always. */
  seed: number;
}

export interface RlSplitSpec {
  trainStart: string; // YYYY-MM-DD inclusive
  trainEnd: string; // YYYY-MM-DD inclusive
  testStart: string; // YYYY-MM-DD inclusive
  testEnd: string; // YYYY-MM-DD inclusive
  /** Purge gap in NEPSE trading days enforced between trainEnd and testStart. */
  embargoDays: number;
}

/* ------------------------------------------------------------------ */
/* State, actions, discretizer                                         */
/* ------------------------------------------------------------------ */

export interface RlStateBuckets {
  /** 20d equal-weight market momentum: 0 down / 1 flat / 2 up. */
  marketMom20: 0 | 1 | 2;
  /** 20d annualized market volatility vs train median: 0 low / 1 high. */
  marketVol20: 0 | 1;
  /** Fraction of eligible symbols above SMA20: 0 weak / 1 mixed / 2 strong. */
  breadth: 0 | 1 | 2;
  /** Top-quartile 10d leader momentum: 0 negative / 1 positive. */
  leaderMom10: 0 | 1;
  /** Aggregate turnover vs 20d mean: 0 drying / 1 rising. */
  turnoverTrend: 0 | 1;
  /** Current invested fraction: 0 cash-heavy / 1 mid / 2 invested. Reported for diagnostics but NOT part of the state key — the policy must stay a pure function of market features so it cannot oscillate through its own endogenous exposure. */
  exposure: 0 | 1 | 2;
}

export interface RlDiscretizerSpec {
  /** Train-window median of annualized 20d market volatility (percent). */
  vol20MedianAnnPct: number;
  /** Aggregate turnover ratio threshold (day vs trailing 20d mean). */
  turnoverTrendRatioThreshold: number;
  /** Human-readable bucket legend for UIs. */
  legend: Array<{ feature: string; buckets: string[] }>;
}

export interface RlActionSpec {
  actionId: number;
  scheme: RlWeightingSchemeId;
  exposurePct: number;
  label: string;
}

/* ------------------------------------------------------------------ */
/* Evaluation & training reports                                        */
/* ------------------------------------------------------------------ */

export interface RlEquityPoint {
  date: string;
  nav: number;
  benchmarkNav: number;
  drawdownPct: number;
  investedPct: number;
}

export interface RlEvaluationMetrics {
  netReturnPct: number;
  cagrPct: number;
  /** Annualized from per-observation Sharpe x sqrt(observationsPerYear); risk-free-free by design. */
  annualizedSharpe: number;
  annualizedSortino: number;
  maxDrawdownPct: number;
  winRatePct: number;
  profitFactor: number;
  avgExposurePct: number;
  rebalanceCount: number;
  totalFeesNpr: number;
  totalCgtNpr: number;
  stepsCount: number;
  /** Per-observation Sharpe (registry convention: non-annualized). */
  perObservationSharpe: number;
}

export interface RlStepReturnsStats {
  nObs: number;
  mean: number;
  std: number;
  skew: number;
  /** Non-excess kurtosis (registry convention: 3 = normal). */
  kurtosis: number;
}

export interface RlActionDistributionRow {
  actionId: number;
  label: string;
  count: number;
  pct: number;
}

export interface RlEvaluationReport {
  startDate: string;
  endDate: string;
  steps: number;
  observationsPerYear: number;
  metrics: RlEvaluationMetrics;
  benchmarks: {
    equalWeightBuyHoldReturnPct: number;
    alphaVsEqualWeightPct: number;
    cashReturnPct: number;
  };
  stepReturnsStats: RlStepReturnsStats;
  actionDistribution: RlActionDistributionRow[];
  stateCoverage: {
    statesVisited: number;
    statesPossible: number;
    visitCoveragePct: number;
  };
  equityCurve: RlEquityPoint[];
}

export interface RlEpochCurvePoint {
  epoch: number;
  tdErrorMae: number;
  epsilon: number;
  greedyTrainSharpe: number;
}

export interface RlTrainingDiagnostics {
  epochs: number;
  finalEpsilon: number;
  finalAlpha: number;
  tdErrorMaeLastEpoch: number;
  greedyTrainAnnualizedSharpe: number;
  statesVisited: number;
  qCellsPopulated: number;
  qCellCount: number;
  epochsCurve: RlEpochCurvePoint[];
}

export interface RlRegistryDecision {
  trialId: string | null;
  family: string;
  hypothesis: string;
  paramsHash: string;
  blocked: boolean;
  blockReason: string | null;
  /** Lifecycle decision recorded after OOS evaluation. */
  decidedStatus: 'shadow' | 'killed' | 'none';
  /** Bailey & Lopez de Prado Deflated Sharpe Ratio at decision time. */
  dsr: number | null;
  nTrialsAtDecision: number;
  note: string;
}

export interface RlTrainingReport {
  modelId: string;
  computedAt: string;
  hypothesis: string;
  config: {
    portfolio: RlPortfolioConfig;
    qLearning: RlQLearningConfig;
    split: RlSplitSpec;
  };
  dataWindow: {
    trainStart: string;
    trainEnd: string;
    testStart: string;
    testEnd: string;
    trainTradingDays: number;
    testTradingDays: number;
    embargoTradingDays: number;
    symbolsSeen: number;
  };
  trainDiagnostics: RlTrainingDiagnostics;
  oosEvaluation: RlEvaluationReport;
  registry: RlRegistryDecision;
  artifactPath: string;
}

/* ------------------------------------------------------------------ */
/* Model artifacts & API payloads                                       */
/* ------------------------------------------------------------------ */

export interface RlModelArtifact {
  version: 1;
  modelId: string;
  createdAt: string;
  config: {
    portfolio: RlPortfolioConfig;
    qLearning: RlQLearningConfig;
    split: RlSplitSpec;
  };
  discretizer: RlDiscretizerSpec;
  /** stateKey -> per-action Q values (length = actions count). */
  qTable: Record<string, number[]>;
  training: RlTrainingDiagnostics;
  registry: {
    trialId: string | null;
    family: string;
    hypothesis: string;
    paramsHash: string;
  };
  oosSummary: {
    annualizedSharpe: number;
    netReturnPct: number;
    maxDrawdownPct: number;
    dsr: number | null;
    verdict: 'SHADOW_CANDIDATE' | 'GRAVEYARD' | 'UNDECIDED';
  };
}

export interface RlModelSummary {
  modelId: string;
  createdAt: string;
  trialId: string | null;
  decidedStatus: 'shadow' | 'killed' | 'none';
  oos: {
    annualizedSharpe: number;
    netReturnPct: number;
    maxDrawdownPct: number;
    dsr: number | null;
    verdict: string;
  };
  qStates: number;
  split: RlSplitSpec;
}

export interface RlDataCoverage {
  barDays: number;
  barRows: number;
  symbols: number;
  firstDate: string | null;
  lastDate: string | null;
}

export interface RlStatusPayload {
  computedAt: string;
  dataLake: RlDataCoverage;
  models: RlModelSummary[];
  registry: {
    nTrials: number;
    byStatus: Record<string, number>;
    graveyardCount: number;
    championCount: number;
    families: string[];
    lastActivityAt: string | null;
    registryPath: string;
  };
}

export interface RlTrainRequest {
  epochs?: number;
  universeSize?: number;
  drawdownPenaltyLambda?: number;
  gamma?: number;
  alpha0?: number;
  epsilon0?: number;
  seed?: number;
  trainStart?: string;
  trainEnd?: string;
  testStart?: string;
  testEnd?: string;
  embargoDays?: number;
  modelId?: string;
  minRebalanceIntervalSteps?: number;
}

export interface RlEvaluateRequest {
  modelId: string;
  startDate?: string;
  endDate?: string;
}

export interface RlIngestReport {
  archiveDir: string;
  from: string;
  to: string;
  daysConsidered: number;
  daysIngested: number;
  rowsValid: number;
  rowsRejected: number;
  rowsSkippedExisting: number;
  quarantineSample: Array<{ symbol: string; date: string; errors: string[] }>;
  durationMs: number;
}
