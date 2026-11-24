export type SignalFamilyId =
  | 'MARKOV_REGIME'
  | 'BROKER_FLOW'
  | 'MEDIA_SENTIMENT'
  | 'FUNDAMENTAL_QUALITY'
  | 'LIQUIDITY_DEPTH'
  | 'NRB_MACRO';

export type LearningHorizon = '1D' | '5D' | '20D';
export type ProjectionMode = 'BASELINE' | 'STRESS';
export type StudentTDof = 3 | 5 | 8 | 12 | 30;
export type LookbackWindowDays = 30 | 60 | 90 | 130;

export type StressScenarioPresetId =
  | 'NRB_RATE_HIKE_150BPS'
  | 'CD_RATIO_CRUNCH_90'
  | 'HYDRO_MONSOON_DEFICIT'
  | 'NEPSE_2021_UNWIND_REPLAY'
  | 'BROKER_SYNDICATE_FREEZE'
  | 'CUSTOM';

export interface SignalPerformanceMetric {
  signalFamily: SignalFamilyId;
  label: string;
  description: string;
  sampleSize: number;
  hitRatePct: number;
  meanIC: number;
  brierScore: number;
  priorWeightPct: number;
  calibratedWeightPct: number;
  weightDeltaPct: number;
  statusNote: string;
}

export interface BrokerAlphaRecord {
  brokerNo: number;
  brokerName: string;
  location: string;
  sessionsAnalyzed: number;
  accumulationEvents: number;
  hitRatePct: number;
  avgPost1dReturnPct: number;
  avgPost5dReturnPct: number;
  avgPost20dReturnPct: number;
  netFlowCrores: number;
  consistencyScore: number;
  topAccumulatedTickers: string[];
}

export interface CalibrationHistoryEntry {
  cycleId: string;
  trigger: 'STARTUP' | 'SCHEDULED' | 'MANUAL';
  asOfDate: string;
  executedAt: string;
  evaluatedPredictions: number;
  horizon: LearningHorizon;
  overallBrier: number;
  overallHitRatePct: number;
  topPerformingSignal: string;
  weightsSnapshot: Record<SignalFamilyId, number>;
}

export interface TickerIntelligenceSignal {
  symbol: string;
  name: string;
  sector: string;
  ltp: number;
  changePercent: number;
  regimeId: string;
  regimeConfidencePct: number;
  smartMoneyScore: number;
  sentimentScore: number;
  qualityScore: number;
  liquidityScore: number;
  macroSensitivityScore: number;
  compositeConvictionPct: number;
  adtv20dNpr: number;
  realizedVolAnnualPct: number;
  lastCalibratedDate: string;
}

export interface MacroLiquidityTelemetry {
  stance: 'ACCOMMODATIVE' | 'NEUTRAL' | 'TIGHTENING';
  usdNprSell: number | null;
  nrbDocumentsCount: number;
  exchangeNoticesCount: number;
  nepseIndex: number;
  nepseChangePercent: number;
  realizedMarketVol20dPct: number;
  marketBreadthRatio: number;
  summaryNote: string;
}

export interface LearningLedgerState {
  asOfDate: string;
  lastCalibratedAt: string;
  nextScheduledAt: string;
  totalCyclesRun: number;
  trackedSessionsCount: number;
  floorsheetSessionsAnalyzed: number;
  horizon: LearningHorizon;
  overallRegimeBrier: number;
  overallDirectionalHitRatePct: number;
  systemicStressLevel: 'LOW' | 'MODERATE' | 'ELEVATED' | 'CRITICAL';
  systemicStressScore: number;
  macroTelemetry: MacroLiquidityTelemetry;
  factorMetrics: SignalPerformanceMetric[];
  brokerAlphaLeaderboard: BrokerAlphaRecord[];
  calibrationHistory: CalibrationHistoryEntry[];
  topConvictionSignals: TickerIntelligenceSignal[];
  bottomRiskSignals: TickerIntelligenceSignal[];
}

export interface PortfolioPositionInput {
  symbol: string;
  shares: number;
  avgCostNpr: number;
}

export interface IntelligencePortfolioInput {
  id: string;
  name: string;
  source: 'DEMAT' | 'WATCHLIST' | 'CUSTOM';
  cashNpr: number;
  positions: PortfolioPositionInput[];
}

export interface RiskMandatePolicy {
  maxSingleStockPct: number;
  maxSectorPct: number;
  minLiquidityAdtvMultiple: number;
  maxPortfolioVaR95Pct: number;
  circuitLockAlertThreshold: number;
}

export interface FactorExposureMetric {
  factorId: SignalFamilyId | 'IDIOSYNCRATIC';
  label: string;
  portfolioLoading: number;
  riskContributionPct: number;
  varianceShareNpr: number;
  interpretation: string;
}

export interface PositionRiskBreakdown {
  symbol: string;
  name: string;
  sector: string;
  shares: number;
  ltp: number;
  marketValueNpr: number;
  weightPct: number;
  betaToNepse: number;
  annualVolPct: number;
  mctrPct: number;
  componentRiskPct: number;
  adtv20dNpr: number;
  daysToLiquidate: number;
  regimeId: string;
  compositeConvictionPct: number;
  liquidityFlag: 'LIQUID' | 'TIGHT' | 'ILLIQUID';
}

export interface HiddenCorrelationPair {
  symbolA: string;
  symbolB: string;
  sectorA: string;
  sectorB: string;
  correlation: number;
  combinedWeightPct: number;
  warningNote: string;
}

export interface SectorAllocationRisk {
  sector: string;
  weightPct: number;
  marketValueNpr: number;
  riskSharePct: number;
  avgBeta: number;
}

export interface FactorRiskDecompositionPayload {
  computedAt: string;
  asOfDate: string;
  lookbackDays?: number;
  totalPortfolioValueNpr: number;
  investedValueNpr: number;
  cashNpr: number;
  cashWeightPct: number;
  totalAnnualVolPct: number;
  portfolioBetaToNepse: number;
  diversificationRatio: number;
  var95DailyPct: number;
  var95DailyNpr: number;
  var99DailyPct: number;
  var99DailyNpr: number;
  cvar99DailyPct: number;
  cvar99DailyNpr: number;
  daysToLiquidate90Pct: number;
  effectiveHoldingsCount: number;
  factorExposures: FactorExposureMetric[];
  positionRisks: PositionRiskBreakdown[];
  sectorAllocations: SectorAllocationRisk[];
  hiddenCorrelations: HiddenCorrelationPair[];
  unmappedSymbols: string[];
}

export interface StressSimulationRequest {
  portfolio: IntelligencePortfolioInput;
  presetId: StressScenarioPresetId;
  horizonDays: number;
  pathsCount: number;
  projectionMode?: ProjectionMode;
  lookbackDays?: number;
  studentTDof?: number;
  customMarketShockPct?: number;
  customRateShockBps?: number;
  customLiquidityFreezePct?: number;
}

export interface StressPathPercentilePoint {
  day: number;
  p5ReturnPct: number;
  p25ReturnPct: number;
  p50ReturnPct: number;
  p75ReturnPct: number;
  p95ReturnPct: number;
}

export interface StressPositionImpact {
  symbol: string;
  sector: string;
  currentValueNpr: number;
  stressedP5ValueNpr: number;
  expectedDrawdownPct: number;
  worstPathDrawdownPct: number;
  circuitLockProbabilityPct: number;
  estimatedRecoverySessions: number;
}

export interface StressScenarioMeta {
  id: StressScenarioPresetId;
  title: string;
  category: 'NRB_POLICY' | 'LIQUIDITY_SHOCK' | 'SECTOR_EVENT' | 'HISTORICAL_REPLAY' | 'CUSTOM';
  description: string;
  marketShockPct: number;
  rateShockBps: number;
  liquidityHaircutPct: number;
  volMultiplier: number;
}

export interface StressSimulationResult {
  computedAt: string;
  asOfDate: string;
  projectionMode?: ProjectionMode;
  lookbackDays?: number;
  studentTDof?: number;
  scenario: StressScenarioMeta;
  horizonDays: number;
  pathsCount: number;
  startingNavNpr: number;
  shockedMedianNavNpr: number;
  shockedP5NavNpr: number;
  shockedP95NavNpr: number;
  expectedReturnPct: number;
  var95HorizonPct: number;
  var95HorizonNpr: number;
  var99HorizonPct: number;
  var99HorizonNpr: number;
  cvar99HorizonPct: number;
  cvar99HorizonNpr: number;
  circuitLockFrequencyPct: number;
  circuitLockedSymbols: string[];
  stressedDaysToLiquidate: number;
  percentilePaths: StressPathPercentilePoint[];
  positionImpacts: StressPositionImpact[];
  sectorImpacts: Array<{
    sector: string;
    currentWeightPct: number;
    avgDrawdownPct: number;
    nprImpact: number;
  }>;
}

export interface PreTradeCheckRequest {
  portfolio: IntelligencePortfolioInput;
  mandate: RiskMandatePolicy;
  order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    quantity: number;
    limitPrice?: number;
    cgtHorizon: 'SHORT_TERM' | 'LONG_TERM';
  };
}

export interface PreTradeRuleEvaluation {
  ruleId: string;
  ruleName: string;
  status: 'PASS' | 'WARNING' | 'BREACH';
  currentValueLabel: string;
  projectedValueLabel: string;
  limitLabel: string;
  explanation: string;
}

export interface PreTradeComplianceResult {
  checkedAt: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  executionPriceNpr: number;
  grossAmountNpr: number;
  brokerCommissionNpr: number;
  sebonFeeNpr: number;
  dpChargeNpr: number;
  estimatedCgtNpr: number;
  totalChargesNpr: number;
  netCashImpactNpr: number;
  overallStatus: 'PASS' | 'WARNING' | 'BREACH';
  beforeVar95Npr: number;
  afterVar95Npr: number;
  var95DeltaNpr: number;
  beforeMaxSinglePct: number;
  afterMaxSinglePct: number;
  beforeMaxSectorPct: number;
  afterMaxSectorPct: number;
  orderDaysOfAdtv: number;
  rules: PreTradeRuleEvaluation[];
}

export interface ContagionNode {
  id: string;
  label: string;
  nodeType: 'PORTFOLIO' | 'SECTOR' | 'STOCK' | 'PERSON' | 'BROKER' | 'MACRO';
  weightOrScore: number;
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'RISK';
  subtitle: string;
}

export interface ContagionEdge {
  source: string;
  target: string;
  edgeType: 'HOLDING' | 'DIRECTOR_INTERLOCK' | 'BROKER_SYNDICATE' | 'CORRELATION' | 'MACRO_CHANNEL';
  label: string;
  strength: number;
}

export interface ContagionGraphPayload {
  asOfDate: string;
  focusSymbol: string | null;
  nodes: ContagionNode[];
  edges: ContagionEdge[];
  keyContagionPathways: Array<{
    title: string;
    severity: 'LOW' | 'MODERATE' | 'HIGH';
    chain: string[];
    explanation: string;
  }>;
}

export interface IntelligenceBrainQueryResponse {
  summary: string;
  confidenceScore: number;
  regimeContext: string;
  calibrationNote: string;
  contagionFindings: Array<{
    pathway: string;
    severity: 'LOW' | 'MODERATE' | 'HIGH';
    evidence: string;
  }>;
  riskRecommendations: string[];
  referencedSymbols: string[];
}

export interface RiskMonteCarloSnapshot {
  id: string;
  label: string;
  portfolioName: string;
  projectionMode: ProjectionMode;
  presetId: StressScenarioPresetId;
  lookbackDays: number;
  studentTDof: number;
  horizonDays: number;
  pathsCount: number;
  marketShockPct: number;
  rateShockBps: number;
  liquidityFreezePct: number;
  startingNavNpr: number;
  medianNavNpr: number;
  var95HorizonPct: number;
  cvar99HorizonPct: number;
  expectedReturnPct: number;
  circuitLockFreqPct: number;
  percentilePaths: StressPathPercentilePoint[];
  savedAtIso: string;
}
