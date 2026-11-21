import type { PriceAdjustmentMode } from '../utils/priceAdjuster';

export type EditorialSentiment = 'BULLISH' | 'BEARISH' | 'NEUTRAL';

export type NewsCategory =
  | 'MARKET_POLICY'
  | 'CORPORATE_EARNINGS'
  | 'PROJECTS_CAPEX'
  | 'DIVIDEND_AGM'
  | 'IPO_RIGHTS'
  | 'SECTOR_TREND'
  | 'REGULATORY';

export interface EditorialNewsArticle {
  id: string;
  title: string;
  summary: string;
  outletName: string;
  category: NewsCategory;
  sentiment: EditorialSentiment;
  publishedAt: string;
  symbols: string[];
  bodyParagraphs: string[];
  takeaways: string[];
  sourceLabel?: string;
}

export type ProjectStage =
  | 'Under Construction'
  | 'PPA / License Signed'
  | 'Commissioning'
  | 'Board Approved'
  | 'Expansion Planned'
  | 'Operational';

export interface CompanyFutureProject {
  name: string;
  category: string;
  stage: ProjectStage;
  capacityOrScale: string;
  targetTimeline: string;
  investmentNote: string;
  investorImpact: string;
}

export interface CompanySituationReport {
  headline: string;
  statusBadge: string;
  summaryParagraphs: string[];
  financialHighlights: Array<{
    label: string;
    value: string;
    note: string;
  }>;
  keyStrengths: string[];
  keyRisks: string[];
}

export interface AgmVideoSummary {
  id: string;
  symbol: string;
  companyName: string;
  title: string;
  fiscalYear: string;
  meetingDate: string;
  videoId: string | null;
  channelName: string;
  durationLabel: string;
  isEmbedVerified: boolean;
  embedCheckNote: string;
  summaryText: string;
  keyResolutions: string[];
  dividendAndCapital: string[];
  managementQaHighlights: string[];
  operationalOutlook: string[];
  sourceLabel: string;
}

export type VettingVerdict =
  | 'VERIFIED'
  | 'PARTIALLY_CORROBORATED'
  | 'NEEDS_CAUTION'
  | 'UNVERIFIED_RUMOR';

export interface VettedClaimCheck {
  claim: string;
  status: 'CORROBORATED' | 'UNVERIFIED' | 'CONTRADICTED';
  matchedNoticeOrFiling: string;
}

export interface VettedVideoBriefing {
  id: string;
  title: string;
  channelName: string;
  channelTier: 'Official / Exchange' | 'Established Financial Media' | 'Independent Analyst';
  publishedAt: string;
  videoId: string | null;
  durationLabel: string;
  symbols: string[];
  isEmbedVerified: boolean;
  embedCheckNote: string;
  verdict: VettingVerdict;
  trustScore: number;
  vettingRationale: string;
  summaryBullets: string[];
  claimChecks: VettedClaimCheck[];
  corroboratingNotices: string[];
}

export type PublicationKind =
  | 'OFFICIAL_NOTICE'
  | 'NEWSLETTER'
  | 'AGM_CALL'
  | 'REGULATORY_CIRCULAR';

export interface CorporatePublication {
  id: string;
  kind: PublicationKind;
  issuerOrOutlet: string;
  publishedAt: string;
  referenceCode: string;
  title: string;
  summary: string;
  bulletPoints: string[];
  fullTextParagraphs: string[];
  symbols: string[];
}

export type PersonRoleCategory = 'BOARD' | 'EXECUTIVE' | 'PROMOTER';

export interface InterlockingCompanyLink {
  symbol: string;
  companyName: string;
  role: string;
}

export interface CorporatePersonProfile {
  id: string;
  fullName: string;
  roleTitle: string;
  category: PersonRoleCategory;
  tenureLabel: string;
  ownershipPct: number | null;
  backgroundSummary: string;
  governanceNote: string;
  interlockingCompanies: InterlockingCompanyLink[];
}

export interface CompanyDossier {
  symbol: string;
  companyName: string;
  sector: string;
  researchedAt: string;
  isWebGrounded: boolean;
  groundingOutlets: string[];
  currentSituation: CompanySituationReport;
  futureProjects: CompanyFutureProject[];
  companyNews: EditorialNewsArticle[];
  agmBriefings?: AgmVideoSummary[];
  vettedVideos?: VettedVideoBriefing[];
  publications?: CorporatePublication[];
  keyPeople?: CorporatePersonProfile[];
}

export interface MarketNewsFeedPayload {
  researchedAt: string;
  isWebGrounded: boolean;
  outlets: string[];
  articles: EditorialNewsArticle[];
  agmBriefings: AgmVideoSummary[];
  vettedVideos: VettedVideoBriefing[];
  publications: CorporatePublication[];
}

export type StrategyMetricKey =
  | 'CLOSE'
  | 'SMA_10'
  | 'SMA_20'
  | 'SMA_50'
  | 'SMA_200'
  | 'EMA_9'
  | 'EMA_20'
  | 'EMA_50'
  | 'VWAP'
  | 'BB_UPPER'
  | 'BB_LOWER'
  | 'SUPERTREND'
  | 'RSI_14'
  | 'MACD_LINE'
  | 'MACD_SIGNAL'
  | 'MACD_HIST'
  | 'VOLUME_RATIO_20'
  | 'PCT_FROM_52W_HIGH'
  | 'REGIME_CODE'
  | 'REGIME_BULL_PROB';

export type RuleOperator = 'CROSS_ABOVE' | 'CROSS_BELOW' | 'GT' | 'LT';

export interface StrategyRuleNode {
  id: string;
  label: string;
  leftMetric: StrategyMetricKey;
  operator: RuleOperator;
  rightType: 'METRIC' | 'VALUE';
  rightMetric?: StrategyMetricKey;
  rightValue?: number;
}

export interface StrategyRiskConfig {
  initialCapital: number;
  positionSizePct: number;
  stopLossPct: number;
  takeProfitPct: number;
  trailingStopPct: number;
  maxHoldingDays: number;
  slippageBps: number;
  applyNepseFees: boolean;
}

export interface StrategyBlueprint {
  id?: string;
  name: string;
  symbol: string;
  adjustmentMode: PriceAdjustmentMode;
  lookbackBars: number;
  entryCombinator: 'AND' | 'OR';
  exitCombinator: 'AND' | 'OR';
  entryRules: StrategyRuleNode[];
  exitRules: StrategyRuleNode[];
  riskConfig: StrategyRiskConfig;
}

export interface BacktestTradeRecord {
  id: number;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  shares: number;
  holdingDays: number;
  exitReason: 'RULE_EXIT' | 'STOP_LOSS' | 'TAKE_PROFIT' | 'TRAILING_STOP' | 'MAX_HOLD' | 'END_OF_SERIES';
  grossPnlNpr: number;
  feesNpr: number;
  cgtNpr: number;
  netPnlNpr: number;
  returnPct: number;
}

export interface BacktestEquityPoint {
  date: string;
  strategyEquity: number;
  buyHoldEquity: number;
  benchmarkEquity: number | null;
  drawdownPct: number;
  close: number;
  regimeLabel: string;
}

export interface BacktestCandleBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface BacktestSummaryMetrics {
  finalEquityNpr: number;
  netReturnPct: number;
  buyHoldReturnPct: number;
  benchmarkReturnPct: number | null;
  alphaVsBuyHoldPct: number;
  cagrPct: number;
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number;
  maxDrawdownPct: number;
  winRatePct: number;
  profitFactor: number;
  expectancyNpr: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  avgHoldingDays: number;
  exposurePct: number;
  totalFeesPaidNpr: number;
  totalCgtPaidNpr: number;
}

export interface BacktestResultPayload {
  symbol: string;
  strategyName: string;
  computedAt: string;
  barsEvaluated: number;
  startDate: string;
  endDate: string;
  metrics: BacktestSummaryMetrics;
  equityCurve: BacktestEquityPoint[];
  candles: BacktestCandleBar[];
  trades: BacktestTradeRecord[];
  diagnosticVerdict: string;
}

export type WalkForwardObjective = 'SHARPE' | 'RETURN' | 'PROFIT_FACTOR' | 'CALMAR';
export type WalkForwardMode = 'ROLLING' | 'ANCHORED';

export interface WalkForwardConfig {
  foldCount: number;
  inSampleRatio: number;
  mode: WalkForwardMode;
  objective: WalkForwardObjective;
  stopLossCandidates: number[];
  takeProfitCandidates: number[];
  entryThresholdCandidates: number[];
  sweepTargetRuleIndex: number;
}

export interface WalkForwardFoldResult {
  foldIndex: number;
  isStartDate: string;
  isEndDate: string;
  oosStartDate: string;
  oosEndDate: string;
  selectedParams: {
    stopLossPct: number;
    takeProfitPct: number;
    entryThreshold: number | null;
  };
  isReturnPct: number;
  isSharpe: number;
  oosReturnPct: number;
  oosSharpe: number;
  oosMaxDrawdownPct: number;
  oosTrades: number;
  oosWinRatePct: number;
  efficiencyPct: number;
}

export interface WalkForwardResultPayload {
  symbol: string;
  strategyName: string;
  computedAt: string;
  mode: WalkForwardMode;
  objective: WalkForwardObjective;
  foldsCount: number;
  combinationsTestedPerFold: number;
  summary: {
    stitchedOosReturnPct: number;
    stitchedOosCagrPct: number;
    stitchedOosSharpe: number;
    stitchedOosMaxDrawdownPct: number;
    avgInSampleReturnPct: number;
    avgOutOfSampleReturnPct: number;
    walkForwardEfficiencyPct: number;
    profitableFoldsCount: number;
    foldConsistencyPct: number;
    totalOosTrades: number;
    overfitRiskLabel: 'ROBUST' | 'MODERATE' | 'OVERFIT_WARNING';
    diagnosticVerdict: string;
  };
  folds: WalkForwardFoldResult[];
  stitchedCurve: Array<{
    date: string;
    oosEquity: number;
    buyHoldEquity: number;
    drawdownPct: number;
    foldIndex: number;
  }>;
}
