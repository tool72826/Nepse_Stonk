import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { MarketSnapshotEngine } from './marketSnapshotEngine.ts';
import { nepseRealDataService } from './nepseRealDataService.ts';
import { getMarketNewsFeedServer } from './companyResearchService.ts';
import { computeNepseTransactionFee } from './backtestEngine.ts';
import { analyzeFloorsheetAndOrderBook } from './floorsheetIntelligenceEngine.ts';
import { computeStockRegimeModel } from '../../src/utils/regimeMarkovModel.ts';
import type { NepseStock } from '../../src/data/nepseData.ts';
import type { CorporatePersonProfile } from '../../src/types/researchAndStrategy.ts';
import type {
  BrokerAlphaRecord,
  CalibrationHistoryEntry,
  ContagionEdge,
  ContagionGraphPayload,
  ContagionNode,
  FactorExposureMetric,
  FactorRiskDecompositionPayload,
  HiddenCorrelationPair,
  IntelligenceBrainQueryResponse,
  IntelligencePortfolioInput,
  LearningHorizon,
  LearningLedgerState,
  MacroLiquidityTelemetry,
  PositionRiskBreakdown,
  PreTradeCheckRequest,
  PreTradeComplianceResult,
  PreTradeRuleEvaluation,
  ProjectionMode,
  SectorAllocationRisk,
  SignalFamilyId,
  SignalPerformanceMetric,
  StressPathPercentilePoint,
  StressPositionImpact,
  StressScenarioMeta,
  StressScenarioPresetId,
  StressSimulationRequest,
  StressSimulationResult,
  TickerIntelligenceSignal
} from '../../src/types/intelligenceCore.ts';

const CACHE_DIR = path.join(process.cwd(), 'server', 'cache');
const LEDGER_CACHE_PATH = path.join(CACHE_DIR, 'intelligence_learning_ledger_v1.json');
const TICKER_INTEL_CACHE_PATH = path.join(CACHE_DIR, 'ticker_intelligence_v1.json');

const LEARNING_INTERVAL_MS = 30 * 60 * 1000;
const ANNUAL_TRADING_DAYS = 240;

const SIGNAL_META: Record<SignalFamilyId, { label: string; description: string; defaultWeight: number }> = {
  MARKOV_REGIME: {
    label: '6-State Markov Regime',
    description: 'Bayesian posterior likelihood across Accumulation, Breakout, Markup, Sideways, Distribution, and Breakdown.',
    defaultWeight: 24
  },
  BROKER_FLOW: {
    label: 'Floorsheet Smart Money',
    description: 'Institutional broker streak accumulation, absorption pressure, and order-book volume divergence.',
    defaultWeight: 22
  },
  FUNDAMENTAL_QUALITY: {
    label: 'Earnings & Valuation Quality',
    description: 'EPS consistency, P/E relative discipline, book-value coverage, and dividend sustainability.',
    defaultWeight: 18
  },
  MEDIA_SENTIMENT: {
    label: 'Dual-Signal News Sentiment',
    description: 'Verified NEPSE disclosures, financial outlet coverage, and corporate catalyst momentum.',
    defaultWeight: 14
  },
  LIQUIDITY_DEPTH: {
    label: 'ADTV & Market Depth',
    description: '20-session rupee turnover depth, turnover stability, and bid-ask execution capacity.',
    defaultWeight: 12
  },
  NRB_MACRO: {
    label: 'NRB Liquidity & Rate Cycle',
    description: 'Sector sensitivity to Nepal Rastra Bank CD ratio, interbank liquidity, and policy rate shifts.',
    defaultWeight: 10
  }
};

const SIGNAL_FAMILIES: SignalFamilyId[] = [
  'MARKOV_REGIME',
  'BROKER_FLOW',
  'FUNDAMENTAL_QUALITY',
  'MEDIA_SENTIMENT',
  'LIQUIDITY_DEPTH',
  'NRB_MACRO'
];

const STRESS_SCENARIOS: Record<StressScenarioPresetId, StressScenarioMeta> = {
  NRB_RATE_HIKE_150BPS: {
    id: 'NRB_RATE_HIKE_150BPS',
    title: 'NRB +150 bps Policy Rate Tightening',
    category: 'NRB_POLICY',
    description:
      'Simulates Nepal Rastra Bank raising bank/policy rates and tightening margin lending caps. Banking, Finance, and leveraged Hydro assets experience correlated repricing.',
    marketShockPct: -6.5,
    rateShockBps: 150,
    liquidityHaircutPct: 25,
    volMultiplier: 1.45
  },
  CD_RATIO_CRUNCH_90: {
    id: 'CD_RATIO_CRUNCH_90',
    title: 'Interbank CD Ratio Crunch (> 90%)',
    category: 'LIQUIDITY_SHOCK',
    description:
      'Models acute banking-system liquidity tightness pushing interbank rates toward policy ceilings, compressing market turnover by 45% and spiking crisis correlations.',
    marketShockPct: -9.0,
    rateShockBps: 220,
    liquidityHaircutPct: 45,
    volMultiplier: 1.65
  },
  HYDRO_MONSOON_DEFICIT: {
    id: 'HYDRO_MONSOON_DEFICIT',
    title: 'Dry Hydrology & NEA Transmission Bottleneck',
    category: 'SECTOR_EVENT',
    description:
      'Models dry-season generation shortfall and delayed grid evacuation impacting Hydropower and industrial issuers, with heightened negative circuit lock probability.',
    marketShockPct: -4.5,
    rateShockBps: 50,
    liquidityHaircutPct: 30,
    volMultiplier: 1.4
  },
  NEPSE_2021_UNWIND_REPLAY: {
    id: 'NEPSE_2021_UNWIND_REPLAY',
    title: 'NEPSE 2021–22 Leverage Unwind Replay',
    category: 'HISTORICAL_REPLAY',
    description:
      'Replays crisis covariance from NEPSE post-peak margin call cascades (4/12 crore cap shock), elevating volatility 1.85x with fat-tail correlation clustering.',
    marketShockPct: -14.0,
    rateShockBps: 250,
    liquidityHaircutPct: 50,
    volMultiplier: 1.85
  },
  BROKER_SYNDICATE_FREEZE: {
    id: 'BROKER_SYNDICATE_FREEZE',
    title: 'Top-5 Broker Buyer Freeze & Bid Vacuum',
    category: 'LIQUIDITY_SHOCK',
    description:
      'Models sudden withdrawal of top institutional accumulating brokers, widening exit horizons across concentrated mid-cap positions by 55% ADTV haircut.',
    marketShockPct: -7.5,
    rateShockBps: 75,
    liquidityHaircutPct: 55,
    volMultiplier: 1.55
  },
  CUSTOM: {
    id: 'CUSTOM',
    title: 'Custom Macro & Tail Stress Scenario',
    category: 'CUSTOM',
    description:
      'User-configured market shock, NRB rate impulse, and ADTV liquidity contraction simulated with NEPSE +/-10% daily circuits.',
    marketShockPct: -8.0,
    rateShockBps: 100,
    liquidityHaircutPct: 30,
    volMultiplier: 1.5
  }
};

interface PersistedLedgerStore {
  byHorizon: Partial<Record<LearningHorizon, LearningLedgerState>>;
  lastUpdatedAt: string | null;
  totalCyclesRun: number;
  calibrationHistory: CalibrationHistoryEntry[];
}

let cachedLedgerStore: PersistedLedgerStore | null = null;
let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let startupTimer: ReturnType<typeof setTimeout> | null = null;
let inFlightCalibration: Promise<LearningLedgerState> | null = null;

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
}

function readLedgerStore(): PersistedLedgerStore {
  if (cachedLedgerStore) return cachedLedgerStore;
  try {
    if (fs.existsSync(LEDGER_CACHE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LEDGER_CACHE_PATH, 'utf-8')) as PersistedLedgerStore;
      if (parsed && typeof parsed === 'object' && parsed.byHorizon) {
        cachedLedgerStore = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore corrupt disk cache
  }
  const empty: PersistedLedgerStore = {
    byHorizon: {},
    lastUpdatedAt: null,
    totalCyclesRun: 0,
    calibrationHistory: []
  };
  cachedLedgerStore = empty;
  return empty;
}

function writeLedgerStore(store: PersistedLedgerStore): void {
  cachedLedgerStore = store;
  try {
    ensureCacheDir();
    fs.writeFileSync(LEDGER_CACHE_PATH, JSON.stringify(store), 'utf-8');
  } catch (err) {
    console.warn('[IntelligenceCore] Failed to persist learning ledger:', err);
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 4) return 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom <= 1e-12) return 0;
  return clamp(num / denom, -1, 1);
}

function getHorizonDays(h: LearningHorizon): number {
  if (h === '1D') return 1;
  if (h === '20D') return 20;
  return 5;
}

function computeSectorMacroScore(sectorRaw: string, rateStance: 'ACCOMMODATIVE' | 'NEUTRAL' | 'TIGHTENING'): number {
  const sector = (sectorRaw || '').toLowerCase();
  const stanceShift = rateStance === 'ACCOMMODATIVE' ? 22 : rateStance === 'TIGHTENING' ? -24 : 0;

  if (sector.includes('bank') || sector.includes('finance') || sector.includes('microfinance')) {
    return clamp(12 + stanceShift * 1.1, -90, 90);
  }
  if (sector.includes('hydro')) {
    return clamp(8 + stanceShift * 0.9, -90, 90);
  }
  if (sector.includes('insurance')) {
    return clamp(15 + stanceShift * 0.4, -90, 90);
  }
  if (sector.includes('manufacturing') || sector.includes('hotel')) {
    return clamp(10 + stanceShift * 0.65, -90, 90);
  }
  return clamp(5 + stanceShift * 0.5, -90, 90);
}

function computeFundamentalQualityScore(stock: NepseStock): number {
  let score = 0;
  if (stock.eps > 0) {
    score += Math.min(35, stock.eps * 0.9);
  } else if (stock.eps < 0) {
    score -= 32;
  }

  const pe = stock.peRatio > 0 ? stock.peRatio : stock.eps > 0 ? stock.ltp / stock.eps : 0;
  if (pe > 0 && pe <= 18) score += 28;
  else if (pe > 18 && pe <= 28) score += 14;
  else if (pe > 45) score -= 24;

  const pb = stock.bookValue > 0 ? stock.ltp / stock.bookValue : 0;
  if (pb > 0 && pb <= 2.2) score += 18;
  else if (pb > 5.0) score -= 18;

  if (stock.dividendYield > 0) {
    score += Math.min(18, stock.dividendYield * 1.4);
  }
  return clamp(round2(score), -95, 95);
}

function computeLiquidityDepthScore(adtv20dNpr: number): number {
  if (adtv20dNpr <= 0) return -60;
  const crores = adtv20dNpr / 10_000_000;
  if (crores >= 15) return 85;
  if (crores >= 5) return 60;
  if (crores >= 1.5) return 28;
  if (crores >= 0.4) return -5;
  return -48;
}

function computeBrokerFlowProxyAtBar(
  bars: Array<{ date: string; price: number; volume: number }>,
  idx: number
): number {
  if (idx < 10) return 0;
  let upVol = 0;
  let downVol = 0;
  let avgVol = 0;
  const start = Math.max(1, idx - 14);
  for (let i = start; i <= idx; i++) {
    const v = Math.max(1, bars[i].volume || 0);
    avgVol += v;
    if (bars[i].price >= bars[i - 1].price) upVol += v;
    else downVol += v;
  }
  const len = idx - start + 1;
  avgVol /= Math.max(1, len);
  const ratio = (upVol - downVol) / Math.max(1, upVol + downVol);
  const recentVolRatio = avgVol > 0 ? (bars[idx].volume || avgVol) / avgVol : 1;
  return clamp(round2(ratio * 75 + clamp((recentVolRatio - 1) * 18, -20, 25)), -95, 95);
}

function inferMacroTelemetry(
  stocks: NepseStock[],
  marketIndex: number,
  marketChgPct: number,
  benchmarkSeries: Array<{ date: string; close: number; changePercent: number }>,
  macro: Awaited<ReturnType<typeof nepseRealDataService.getMacroAndRegulatory>>
): MacroLiquidityTelemetry {
  const adv = stocks.filter((s) => s.changePercent > 0).length;
  const dec = stocks.filter((s) => s.changePercent < 0).length;
  const breadth = adv / Math.max(1, adv + dec);

  const recent20 = benchmarkSeries.slice(-21);
  const rets: number[] = [];
  for (let i = 1; i < recent20.length; i++) {
    if (recent20[i - 1].close > 0 && recent20[i].close > 0) {
      rets.push(Math.log(recent20[i].close / recent20[i - 1].close));
    }
  }
  let vol20d = 16;
  if (rets.length >= 5) {
    const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
    const varDaily = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, rets.length - 1);
    vol20d = Math.sqrt(varDaily * ANNUAL_TRADING_DAYS) * 100;
  }

  const nrbTexts = (macro.nrbDocuments || []).map((d) => d.title.toLowerCase()).join(' ');
  let stance: MacroLiquidityTelemetry['stance'] = 'NEUTRAL';
  if (
    nrbTexts.includes('tighten') ||
    nrbTexts.includes('hike') ||
    nrbTexts.includes('inflation') ||
    (vol20d > 24 && breadth < 0.36)
  ) {
    stance = 'TIGHTENING';
  } else if (
    nrbTexts.includes('easing') ||
    nrbTexts.includes('liquidity') ||
    nrbTexts.includes('surplus') ||
    (breadth > 0.56 && marketChgPct >= 0)
  ) {
    stance = 'ACCOMMODATIVE';
  }

  const usdFx = macro.forexRates?.find((r) => r.iso3 === 'USD');
  const summaryNote =
    stance === 'ACCOMMODATIVE'
      ? `Market breadth (${Math.round(breadth * 100)}% advancing) and ${round2(vol20d)}% realized vol support risk appetite across commercial banks & hydro.`
      : stance === 'TIGHTENING'
      ? `Elevated realized vol (${round2(vol20d)}%) and narrow breadth (${Math.round(breadth * 100)}% adv) indicate defensive liquidity posture.`
      : `Balanced NRB policy backdrop with ${round2(vol20d)}% 20D index volatility and ${Math.round(breadth * 100)}% advancing breadth.`;

  return {
    stance,
    usdNprSell: usdFx ? round2(usdFx.sell) : null,
    nrbDocumentsCount: (macro.nrbDocuments || []).length,
    exchangeNoticesCount: (macro.exchangeNotices || []).length + (macro.disclosures || []).length,
    nepseIndex: round2(marketIndex),
    nepseChangePercent: round2(marketChgPct),
    realizedMarketVol20dPct: round2(vol20d),
    marketBreadthRatio: round2(breadth),
    summaryNote
  };
}

async function computeBrokerAlphaLeaderboard(
  regimeHistories: Record<string, Array<{ date: string; price: number; volume: number }>>,
  snapshotDate: string
): Promise<{ leaderboard: BrokerAlphaRecord[]; sessionsAnalyzed: number }> {
  const latestPayload = await nepseRealDataService.getFloorsheetPayload({ all: true });
  const availableDates = (latestPayload.availableDates || []).slice(-6);
  const brokersDir = latestPayload.brokers || {};

  const brokerStats = new Map<
    number,
    {
      sessions: Set<string>;
      events: number;
      hits5d: number;
      sum1d: number;
      cnt1d: number;
      sum5d: number;
      cnt5d: number;
      sum20d: number;
      cnt20d: number;
      netFlowNpr: number;
      tickerFlows: Map<string, number>;
    }
  >();

  let unmaskedSessionsCount = 0;

  for (const dt of availableDates) {
    const fsData =
      dt === latestPayload.date
        ? latestPayload
        : await nepseRealDataService.getFloorsheetPayload({ date: dt, all: true });
    if (!fsData || fsData.brokersMaskedIntraday || fsData.trades.length === 0) continue;
    unmaskedSessionsCount += 1;

    // Group net flow by (brokerNo, symbol) for this session
    const pairNet = new Map<string, { buyAmt: number; sellAmt: number }>();
    for (const t of fsData.trades) {
      if (t.buyerBroker > 0) {
        const k = `${t.buyerBroker}|${t.symbol}`;
        const cur = pairNet.get(k) || { buyAmt: 0, sellAmt: 0 };
        cur.buyAmt += t.amount;
        pairNet.set(k, cur);
      }
      if (t.sellerBroker > 0) {
        const k = `${t.sellerBroker}|${t.symbol}`;
        const cur = pairNet.get(k) || { buyAmt: 0, sellAmt: 0 };
        cur.sellAmt += t.amount;
        pairNet.set(k, cur);
      }
    }

    for (const [key, agg] of pairNet.entries()) {
      const [bStr, sym] = key.split('|');
      const brokerNo = Number(bStr);
      const netAmt = agg.buyAmt - agg.sellAmt;
      if (!brokerStats.has(brokerNo)) {
        brokerStats.set(brokerNo, {
          sessions: new Set(),
          events: 0,
          hits5d: 0,
          sum1d: 0,
          cnt1d: 0,
          sum5d: 0,
          cnt5d: 0,
          sum20d: 0,
          cnt20d: 0,
          netFlowNpr: 0,
          tickerFlows: new Map()
        });
      }
      const bEntry = brokerStats.get(brokerNo)!;
      bEntry.sessions.add(dt);
      bEntry.netFlowNpr += netAmt;
      bEntry.tickerFlows.set(sym, (bEntry.tickerFlows.get(sym) || 0) + netAmt);

      // Evaluate accumulation significance (> 1.5M NPR net buy in session)
      if (netAmt >= 1_500_000) {
        bEntry.events += 1;
        const bars = regimeHistories[sym] || [];
        const matchIdx = bars.findIndex((b) => b.date >= dt);
        if (matchIdx >= 0 && bars[matchIdx].price > 0) {
          const basePx = bars[matchIdx].price;
          if (matchIdx + 1 < bars.length) {
            const r1 = ((bars[matchIdx + 1].price - basePx) / basePx) * 100;
            bEntry.sum1d += r1;
            bEntry.cnt1d += 1;
          }
          const fwd5Idx = Math.min(bars.length - 1, matchIdx + 5);
          if (fwd5Idx > matchIdx) {
            const r5 = ((bars[fwd5Idx].price - basePx) / basePx) * 100;
            bEntry.sum5d += r5;
            bEntry.cnt5d += 1;
            if (r5 > 0) bEntry.hits5d += 1;
          }
          const fwd20Idx = Math.min(bars.length - 1, matchIdx + 20);
          if (fwd20Idx > matchIdx + 5) {
            const r20 = ((bars[fwd20Idx].price - basePx) / basePx) * 100;
            bEntry.sum20d += r20;
            bEntry.cnt20d += 1;
          }
        }
      }
    }
  }

  const rows: BrokerAlphaRecord[] = [];
  for (const [brokerNo, st] of brokerStats.entries()) {
    if (st.events < 2) continue;
    const hitRate = st.cnt5d > 0 ? (st.hits5d / st.cnt5d) * 100 : 50;
    const avg1d = st.cnt1d > 0 ? st.sum1d / st.cnt1d : 0;
    const avg5d = st.cnt5d > 0 ? st.sum5d / st.cnt5d : 0;
    const avg20d = st.cnt20d > 0 ? st.sum20d / st.cnt20d : avg5d;
    const consistencyScore = clamp(
      round2(hitRate * 0.55 + clamp(avg5d * 6, -25, 30) + Math.min(15, st.events * 0.7)),
      5,
      98
    );
    const topTickers = Array.from(st.tickerFlows.entries())
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([sym]) => sym);

    rows.push({
      brokerNo,
      brokerName: brokersDir[brokerNo]?.name || `NEPSE Member Broker #${brokerNo}`,
      location: brokersDir[brokerNo]?.location || 'Kathmandu, Nepal',
      sessionsAnalyzed: Math.max(unmaskedSessionsCount, st.sessions.size),
      accumulationEvents: st.events,
      hitRatePct: round2(hitRate),
      avgPost1dReturnPct: round2(avg1d),
      avgPost5dReturnPct: round2(avg5d),
      avgPost20dReturnPct: round2(avg20d),
      netFlowCrores: round2(st.netFlowNpr / 10_000_000),
      consistencyScore,
      topAccumulatedTickers: topTickers
    });
  }

  rows.sort((a, b) => b.consistencyScore - a.consistencyScore || b.avgPost5dReturnPct - a.avgPost5dReturnPct);
  return {
    leaderboard: rows.slice(0, 20),
    sessionsAnalyzed: unmaskedSessionsCount
  };
}

export async function runIntelligenceLearningCycle(
  horizon: LearningHorizon = '5D',
  trigger: 'STARTUP' | 'SCHEDULED' | 'MANUAL' = 'MANUAL'
): Promise<LearningLedgerState> {
  if (inFlightCalibration && trigger !== 'MANUAL') {
    return inFlightCalibration;
  }

  const runTask = (async (): Promise<LearningLedgerState> => {
    const store = readLedgerStore();
    const prevState = store.byHorizon[horizon];

    const [snapshot, regimeHistories, benchmark, macro, newsFeed, currentFs] = await Promise.all([
      MarketSnapshotEngine.getCurrentSnapshot(),
      nepseRealDataService.getAllRegimeHistories(160),
      nepseRealDataService.getNepseDailyBenchmark(200),
      nepseRealDataService.getMacroAndRegulatory(),
      getMarketNewsFeedServer({}),
      analyzeFloorsheetAndOrderBook({}).catch(() => null)
    ]);

    const macroTelemetry = inferMacroTelemetry(
      snapshot.stocks,
      snapshot.marketSummary.nepseIndex,
      snapshot.marketSummary.nepseChangePercent,
      benchmark.series,
      macro
    );

    const sentimentTrends = newsFeed.tickerSentimentTrends || {};
    const liveFsAccumSet = new Set<string>();
    const liveFsDistSet = new Set<string>();
    if (currentFs) {
      for (const acc of currentFs.topAccumulators || []) {
        if (acc.symbol && acc.symbol !== 'MARKET') liveFsAccumSet.add(acc.symbol);
      }
      for (const dist of currentFs.topDistributors || []) {
        if (dist.symbol && dist.symbol !== 'MARKET') liveFsDistSet.add(dist.symbol);
      }
    }

    const horizonBars = getHorizonDays(horizon);
    // Select liquid equity candidates with sufficient history
    const liquidStocks = [...snapshot.stocks]
      .filter((s) => s.ltp > 0 && (regimeHistories[s.symbol]?.length || 0) >= 48)
      .sort((a, b) => b.turnover - a.turnover || b.marketCapCrores - a.marketCapCrores)
      .slice(0, 75);

    const benchCloseMap = new Map<string, number>();
    for (const b of benchmark.series) benchCloseMap.set(b.date, b.close);

    const signalScoresByFamily: Record<SignalFamilyId, number[]> = {
      MARKOV_REGIME: [],
      BROKER_FLOW: [],
      FUNDAMENTAL_QUALITY: [],
      MEDIA_SENTIMENT: [],
      LIQUIDITY_DEPTH: [],
      NRB_MACRO: []
    };
    const realizedForwardRets: number[] = [];
    const regimeProbsBull: number[] = [];
    const regimeRealizedUp: number[] = [];

    // Sample 4 trailing non-overlapping checkpoints inside each stock's history for walk-forward empirical calibration
    const checkpointOffsets = [horizonBars + 1, horizonBars + 8, horizonBars + 16, horizonBars + 24];

    for (const stock of liquidStocks) {
      const bars = regimeHistories[stock.symbol] || [];
      if (bars.length < 48) continue;

      const avgAdtv20 =
        bars.slice(-20).reduce((acc, pt) => acc + pt.price * Math.max(100, pt.volume || 0), 0) /
        Math.min(20, bars.length);
      const qualityScore = computeFundamentalQualityScore(stock);
      const liquidityScore = computeLiquidityDepthScore(avgAdtv20);
      const macroScore = computeSectorMacroScore(stock.sector, macroTelemetry.stance);
      const mediaTrend = sentimentTrends[stock.symbol];
      const baseMediaScore = mediaTrend ? clamp(mediaTrend.latestScore, -95, 95) : 0;

      for (const offset of checkpointOffsets) {
        const evalIdx = bars.length - 1 - offset;
        const fwdIdx = evalIdx + horizonBars;
        if (evalIdx < 35 || fwdIdx >= bars.length) continue;

        const basePx = bars[evalIdx].price;
        const fwdPx = bars[fwdIdx].price;
        if (basePx <= 0 || fwdPx <= 0) continue;

        const stockRetPct = ((fwdPx - basePx) / basePx) * 100;
        const bStart = benchCloseMap.get(bars[evalIdx].date);
        const bEnd = benchCloseMap.get(bars[fwdIdx].date);
        const benchRetPct = bStart && bEnd && bStart > 0 ? ((bEnd - bStart) / bStart) * 100 : 0;
        const excessRetPct = stockRetPct - benchRetPct * 0.6;

        // 1. Markov Regime ex-ante score on truncated window [0..evalIdx]
        const regimeSlice = bars.slice(0, evalIdx + 1).map((b) => ({
          date: b.date,
          price: b.price,
          volume: b.volume
        }));
        const regimeRec = computeStockRegimeModel(stock, regimeSlice);
        const pAcc = regimeRec.posteriorProbs.ACCUMULATION || 0;
        const pBrk = regimeRec.posteriorProbs.BREAKOUT || 0;
        const pMkp = regimeRec.posteriorProbs.MARKUP || 0;
        const pDist = regimeRec.posteriorProbs.DISTRIBUTION || 0;
        const pDown = regimeRec.posteriorProbs.BREAKDOWN || 0;
        const pBull = clamp(pBrk + pMkp + 0.72 * pAcc, 0.05, 0.95);
        const markovScore = clamp((pBull - (pDist + pDown)) * 100, -95, 95);

        // 2. Broker Flow proxy at bar
        const brokerScore = computeBrokerFlowProxyAtBar(bars, evalIdx);

        // 3. Media Sentiment (decayed for older checkpoints)
        const mediaScore = mediaTrend
          ? clamp(baseMediaScore * (offset < 12 ? 1.0 : 0.65), -95, 95)
          : clamp(stock.changePercent * 8, -45, 45);

        signalScoresByFamily.MARKOV_REGIME.push(markovScore);
        signalScoresByFamily.BROKER_FLOW.push(brokerScore);
        signalScoresByFamily.FUNDAMENTAL_QUALITY.push(qualityScore);
        signalScoresByFamily.MEDIA_SENTIMENT.push(mediaScore);
        signalScoresByFamily.LIQUIDITY_DEPTH.push(liquidityScore);
        signalScoresByFamily.NRB_MACRO.push(macroScore);
        realizedForwardRets.push(excessRetPct);

        regimeProbsBull.push(pBull);
        regimeRealizedUp.push(stockRetPct >= 0 ? 1 : 0);
      }
    }

    // Compute empirical metrics and calibrate weights smoothly
    const priorWeights: Record<SignalFamilyId, number> = {} as Record<SignalFamilyId, number>;
    for (const fam of SIGNAL_FAMILIES) {
      const found = prevState?.factorMetrics.find((m) => m.signalFamily === fam);
      priorWeights[fam] = found ? found.calibratedWeightPct : SIGNAL_META[fam].defaultWeight;
    }

    const rawScores: Record<SignalFamilyId, number> = {} as Record<SignalFamilyId, number>;
    const tempStats: Record<
      SignalFamilyId,
      { hitRate: number; ic: number; brier: number; sampleSize: number }
    > = {} as any;

    let sumRawScore = 0;
    for (const fam of SIGNAL_FAMILIES) {
      const sigs = signalScoresByFamily[fam];
      const n = Math.min(sigs.length, realizedForwardRets.length);
      let hits = 0;
      let brierSum = 0;
      let validDirectional = 0;
      for (let i = 0; i < n; i++) {
        const s = sigs[i];
        const r = realizedForwardRets[i];
        if (Math.abs(s) >= 5) {
          validDirectional += 1;
          if ((s > 0 && r >= 0) || (s < 0 && r < 0)) hits += 1;
        }
        const probUp = clamp(0.5 + s / 220, 0.05, 0.95);
        const y = r >= 0 ? 1 : 0;
        brierSum += (probUp - y) ** 2;
      }

      const hitRate = validDirectional > 0 ? (hits / validDirectional) * 100 : 52;
      const ic = pearsonCorrelation(sigs, realizedForwardRets);
      const brier = n > 0 ? brierSum / n : 0.24;

      tempStats[fam] = { hitRate, ic, brier, sampleSize: n };
      // Empirical fitness score rewards positive IC and >50% hit-rate
      const fitness = Math.max(0.15, 0.4 + Math.max(-0.15, ic) * 2.2 + (hitRate - 48) * 0.02);
      rawScores[fam] = fitness;
      sumRawScore += fitness;
    }

    // Blend 85% prior + 15% empirical target, clamp [5%, 40%], normalize to 100%
    const blendedWeights: Record<SignalFamilyId, number> = {} as Record<SignalFamilyId, number>;
    let weightSum = 0;
    for (const fam of SIGNAL_FAMILIES) {
      const targetPct = sumRawScore > 0 ? (rawScores[fam] / sumRawScore) * 100 : SIGNAL_META[fam].defaultWeight;
      const next = clamp(priorWeights[fam] * 0.85 + targetPct * 0.15, 5, 40);
      blendedWeights[fam] = next;
      weightSum += next;
    }

    const factorMetrics: SignalPerformanceMetric[] = SIGNAL_FAMILIES.map((fam) => {
      const calibrated = round2((blendedWeights[fam] / Math.max(1e-6, weightSum)) * 100);
      const prior = round2(priorWeights[fam]);
      const st = tempStats[fam];
      const delta = round2(calibrated - prior);
      let statusNote = 'Stable predictive signal';
      if (st.ic >= 0.08 && st.hitRate >= 55) statusNote = 'Outperforming in active cycle — weight boosted';
      else if (st.ic < 0 || st.hitRate < 49) statusNote = 'Mean-reverting noise — weight dampened';

      return {
        signalFamily: fam,
        label: SIGNAL_META[fam].label,
        description: SIGNAL_META[fam].description,
        sampleSize: st.sampleSize,
        hitRatePct: round2(st.hitRate),
        meanIC: round3(st.ic),
        brierScore: round3(st.brier),
        priorWeightPct: prior,
        calibratedWeightPct: calibrated,
        weightDeltaPct: delta,
        statusNote
      };
    });

    // Overall regime Brier score across checkpoints
    let regimeBrierSum = 0;
    let regimeHitCount = 0;
    for (let i = 0; i < regimeProbsBull.length; i++) {
      regimeBrierSum += (regimeProbsBull[i] - regimeRealizedUp[i]) ** 2;
      if ((regimeProbsBull[i] >= 0.5 && regimeRealizedUp[i] === 1) || (regimeProbsBull[i] < 0.5 && regimeRealizedUp[i] === 0)) {
        regimeHitCount += 1;
      }
    }
    const overallBrier = regimeProbsBull.length > 0 ? round3(regimeBrierSum / regimeProbsBull.length) : 0.22;
    const overallHitRatePct = regimeProbsBull.length > 0 ? round2((regimeHitCount / regimeProbsBull.length) * 100) : 54.0;

    // Score current live universe using newly calibrated weights
    const weightMap: Record<SignalFamilyId, number> = {} as Record<SignalFamilyId, number>;
    factorMetrics.forEach((m) => {
      weightMap[m.signalFamily] = m.calibratedWeightPct / 100;
    });

    const universeSignals: TickerIntelligenceSignal[] = [];
    for (const stock of snapshot.stocks) {
      if (stock.ltp <= 0) continue;
      const bars = regimeHistories[stock.symbol] || [];
      if (bars.length < 20) continue;

      const regimeRec = computeStockRegimeModel(stock, bars);
      const pBull =
        (regimeRec.posteriorProbs.BREAKOUT || 0) +
        (regimeRec.posteriorProbs.MARKUP || 0) +
        0.72 * (regimeRec.posteriorProbs.ACCUMULATION || 0);
      const regimeConfidencePct = round2(Math.max(...Object.values(regimeRec.posteriorProbs)) * 100);
      const markovScore = clamp(
        (pBull - ((regimeRec.posteriorProbs.DISTRIBUTION || 0) + (regimeRec.posteriorProbs.BREAKDOWN || 0))) * 100,
        -95,
        95
      );

      let brokerScore = computeBrokerFlowProxyAtBar(bars, bars.length - 1);
      if (liveFsAccumSet.has(stock.symbol)) brokerScore = clamp(brokerScore + 28, -95, 95);
      if (liveFsDistSet.has(stock.symbol)) brokerScore = clamp(brokerScore - 28, -95, 95);

      const qualityScore = computeFundamentalQualityScore(stock);
      const avgAdtv20 =
        bars.slice(-20).reduce((acc, pt) => acc + pt.price * Math.max(100, pt.volume || 0), 0) /
        Math.min(20, bars.length);
      const liquidityScore = computeLiquidityDepthScore(avgAdtv20);
      const macroScore = computeSectorMacroScore(stock.sector, macroTelemetry.stance);
      const mediaScore = sentimentTrends[stock.symbol]
        ? clamp(sentimentTrends[stock.symbol].latestScore, -95, 95)
        : clamp(stock.changePercent * 6, -35, 35);

      // Compute annualized volatility from bars
      const logRets: number[] = [];
      const volWin = bars.slice(-40);
      for (let i = 1; i < volWin.length; i++) {
        if (volWin[i - 1].price > 0 && volWin[i].price > 0) {
          logRets.push(Math.log(volWin[i].price / volWin[i - 1].price));
        }
      }
      const meanR = logRets.length > 0 ? logRets.reduce((a, b) => a + b, 0) / logRets.length : 0;
      const varDaily =
        logRets.length > 1
          ? logRets.reduce((a, b) => a + (b - meanR) ** 2, 0) / (logRets.length - 1)
          : 0.0004;
      const realizedVolAnnualPct = round2(Math.sqrt(varDaily * ANNUAL_TRADING_DAYS) * 100);

      const rawComposite =
        markovScore * weightMap.MARKOV_REGIME +
        brokerScore * weightMap.BROKER_FLOW +
        qualityScore * weightMap.FUNDAMENTAL_QUALITY +
        mediaScore * weightMap.MEDIA_SENTIMENT +
        liquidityScore * weightMap.LIQUIDITY_DEPTH +
        macroScore * weightMap.NRB_MACRO;

      const compositeConvictionPct = round2(clamp(50 + rawComposite * 0.52, 2, 98));

      universeSignals.push({
        symbol: stock.symbol,
        name: stock.name,
        sector: stock.sector,
        ltp: round2(stock.ltp),
        changePercent: round2(stock.changePercent),
        regimeId: regimeRec.currentRegime,
        regimeConfidencePct,
        smartMoneyScore: round2(brokerScore),
        sentimentScore: round2(mediaScore),
        qualityScore: round2(qualityScore),
        liquidityScore: round2(liquidityScore),
        macroSensitivityScore: round2(macroScore),
        compositeConvictionPct,
        adtv20dNpr: Math.round(avgAdtv20),
        realizedVolAnnualPct,
        lastCalibratedDate: snapshot.date
      });
    }

    universeSignals.sort((a, b) => b.compositeConvictionPct - a.compositeConvictionPct);

    const { leaderboard, sessionsAnalyzed } = await computeBrokerAlphaLeaderboard(regimeHistories, snapshot.date);

    // Systemic stress score derived from vol, breadth & negative regime share
    const breakdownShare =
      universeSignals.length > 0
        ? universeSignals.filter((u) => u.regimeId === 'BREAKDOWN' || u.regimeId === 'DISTRIBUTION').length /
          universeSignals.length
        : 0.25;
    const systemicStressScore = Math.round(
      clamp(
        macroTelemetry.realizedMarketVol20dPct * 1.45 +
          (1 - macroTelemetry.marketBreadthRatio) * 35 +
          breakdownShare * 30,
        8,
        96
      )
    );
    const systemicStressLevel: LearningLedgerState['systemicStressLevel'] =
      systemicStressScore >= 72
        ? 'CRITICAL'
        : systemicStressScore >= 52
        ? 'ELEVATED'
        : systemicStressScore >= 32
        ? 'MODERATE'
        : 'LOW';

    const nowIso = new Date().toISOString();
    const nextIso = new Date(Date.now() + LEARNING_INTERVAL_MS).toISOString();
    const nextCycles = (store.totalCyclesRun || 0) + 1;

    const topSignal = [...factorMetrics].sort((a, b) => b.meanIC - a.meanIC)[0];
    const weightsSnap = {} as Record<SignalFamilyId, number>;
    factorMetrics.forEach((m) => {
      weightsSnap[m.signalFamily] = m.calibratedWeightPct;
    });

    const historyEntry: CalibrationHistoryEntry = {
      cycleId: `cal_${Date.now().toString(36)}`,
      trigger,
      asOfDate: snapshot.date,
      executedAt: nowIso,
      evaluatedPredictions: realizedForwardRets.length,
      horizon,
      overallBrier,
      overallHitRatePct,
      topPerformingSignal: topSignal?.label || '6-State Markov Regime',
      weightsSnapshot: weightsSnap
    };

    const nextHistory = [historyEntry, ...(store.calibrationHistory || [])].slice(0, 24);

    const state: LearningLedgerState = {
      asOfDate: snapshot.date,
      lastCalibratedAt: nowIso,
      nextScheduledAt: nextIso,
      totalCyclesRun: nextCycles,
      trackedSessionsCount: benchmark.series.length,
      floorsheetSessionsAnalyzed: sessionsAnalyzed,
      horizon,
      overallRegimeBrier: overallBrier,
      overallDirectionalHitRatePct: overallHitRatePct,
      systemicStressLevel,
      systemicStressScore,
      macroTelemetry,
      factorMetrics,
      brokerAlphaLeaderboard: leaderboard,
      calibrationHistory: nextHistory,
      topConvictionSignals: universeSignals.slice(0, 12),
      bottomRiskSignals: [...universeSignals].reverse().slice(0, 10)
    };

    store.byHorizon[horizon] = state;
    store.lastUpdatedAt = nowIso;
    store.totalCyclesRun = nextCycles;
    store.calibrationHistory = nextHistory;
    writeLedgerStore(store);

    return state;
  })();

  inFlightCalibration = runTask;
  try {
    return await runTask;
  } finally {
    inFlightCalibration = null;
  }
}

export async function getIntelligenceLearningState(horizon: LearningHorizon = '5D'): Promise<LearningLedgerState> {
  const store = readLedgerStore();
  const existing = store.byHorizon[horizon];
  if (existing && existing.lastCalibratedAt) {
    const ageMs = Date.now() - Date.parse(existing.lastCalibratedAt);
    if (!Number.isNaN(ageMs) && ageMs < LEARNING_INTERVAL_MS && existing.topConvictionSignals.length > 0) {
      return existing;
    }
  }
  return runIntelligenceLearningCycle(horizon, 'STARTUP');
}

export function startIntelligenceLearningScheduler(): void {
  if (schedulerTimer || startupTimer) return;
  startupTimer = setTimeout(() => {
    startupTimer = null;
    void getIntelligenceLearningState('5D').catch((err) => {
      console.warn('[IntelligenceCore] Warmup calibration deferred:', err?.message || err);
    });
  }, 15_000);

  schedulerTimer = setInterval(() => {
    void runIntelligenceLearningCycle('5D', 'SCHEDULED').catch((err) => {
      console.warn('[IntelligenceCore] Scheduled calibration error:', err?.message || err);
    });
  }, LEARNING_INTERVAL_MS);
}

export function stopIntelligenceLearningScheduler(): void {
  if (startupTimer) {
    clearTimeout(startupTimer);
    startupTimer = null;
  }
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

// --- Aligned Return Matrix & EWMA + Crisis Covariance Helper ---

interface CovarianceBundle {
  asOfDate: string;
  lookbackDays: number;
  symbols: string[];
  dailyVols: number[];
  meanDailyRets: number[];
  betas: number[];
  covMatrix: number[][];
  corrMatrix: number[][];
  adtvBySymbol: Record<string, number>;
  stockMap: Map<string, NepseStock>;
  regimeBySymbol: Record<string, string>;
  convictionBySymbol: Record<string, number>;
  unmappedSymbols: string[];
}

async function buildEwmaCrisisCovariance(
  targetSymbols: string[],
  requestedLookbackDays = 130
): Promise<CovarianceBundle> {
  const lookbackDays = clamp(Math.round(Number(requestedLookbackDays || 130)), 20, 150);
  const [snapshot, histories, benchmark, ledger] = await Promise.all([
    MarketSnapshotEngine.getCurrentSnapshot(),
    nepseRealDataService.getAllRegimeHistories(Math.max(160, lookbackDays + 30)),
    nepseRealDataService.getNepseDailyBenchmark(Math.max(180, lookbackDays + 40)),
    getIntelligenceLearningState('5D')
  ]);

  const stockMap = new Map<string, NepseStock>();
  snapshot.stocks.forEach((s) => stockMap.set(s.symbol.toUpperCase(), s));

  const convictionLookup = new Map<string, TickerIntelligenceSignal>();
  for (const s of [...ledger.topConvictionSignals, ...ledger.bottomRiskSignals]) {
    convictionLookup.set(s.symbol, s);
  }

  const validSymbols: string[] = [];
  const unmappedSymbols: string[] = [];
  for (const raw of targetSymbols) {
    const sym = raw.trim().toUpperCase();
    if (!sym || validSymbols.includes(sym)) continue;
    if (stockMap.has(sym)) validSymbols.push(sym);
    else unmappedSymbols.push(sym);
  }

  // Collect ordered common dates from benchmark (trailing lookbackDays sessions)
  const benchDates = benchmark.series.slice(-lookbackDays);
  const commonDates = benchDates.map((b) => b.date);
  const benchRetMap = new Map<string, number>();
  for (let i = 1; i < benchDates.length; i++) {
    if (benchDates[i - 1].close > 0 && benchDates[i].close > 0) {
      benchRetMap.set(benchDates[i].date, Math.log(benchDates[i].close / benchDates[i - 1].close));
    }
  }

  const n = validSymbols.length;
  const retSeriesBySym: number[][] = [];
  const adtvBySymbol: Record<string, number> = {};
  const regimeBySymbol: Record<string, string> = {};
  const convictionBySymbol: Record<string, number> = {};
  const betas: number[] = [];
  const meanDailyRets: number[] = [];

  // Build aligned return vectors (zero-padded when missing an occasional session)
  const dateRetsForMarket: number[] = [];
  for (let d = 1; d < commonDates.length; d++) {
    dateRetsForMarket.push(benchRetMap.get(commonDates[d]) ?? 0);
  }
  const T = dateRetsForMarket.length;
  const mktMean = T > 0 ? dateRetsForMarket.reduce((a, b) => a + b, 0) / T : 0;
  const mktVar =
    T > 1 ? dateRetsForMarket.reduce((a, b) => a + (b - mktMean) ** 2, 0) / (T - 1) : 0.0002;

  for (const sym of validSymbols) {
    const stock = stockMap.get(sym)!;
    const bars = histories[sym] || [];
    const priceByDate = new Map<string, number>();
    for (const b of bars) priceByDate.set(b.date, b.price);

    const symRets = new Array<number>(T).fill(0);
    let lastValidPx = bars[0]?.price || stock.ltp || 100;
    for (let d = 0; d < commonDates.length; d++) {
      const px = priceByDate.get(commonDates[d]);
      if (px && px > 0) {
        if (d > 0 && lastValidPx > 0) {
          symRets[d - 1] = clamp(Math.log(px / lastValidPx), -0.105, 0.105);
        }
        lastValidPx = px;
      }
    }
    retSeriesBySym.push(symRets);
    const sMean = T > 0 ? symRets.reduce((a, b) => a + b, 0) / T : 0;
    meanDailyRets.push(sMean);

    // Compute Beta vs NEPSE
    if (T >= 15 && mktVar > 1e-10) {
      let cov = 0;
      for (let t = 0; t < T; t++) {
        cov += (symRets[t] - sMean) * (dateRetsForMarket[t] - mktMean);
      }
      cov /= Math.max(1, T - 1);
      betas.push(round2(clamp(cov / mktVar, 0.1, 2.2)));
    } else {
      betas.push(1.0);
    }

    const avgAdtv20 =
      bars.length >= 5
        ? bars.slice(-20).reduce((acc, pt) => acc + pt.price * Math.max(100, pt.volume || 0), 0) /
          Math.min(20, bars.length)
        : Math.max(100_000, stock.turnover || stock.ltp * Math.max(100, stock.volume || 500));
    adtvBySymbol[sym] = Math.round(avgAdtv20);

    const regimeRec = computeStockRegimeModel(stock, bars);
    regimeBySymbol[sym] = regimeRec.currentRegime;

    const sig = convictionLookup.get(sym);
    convictionBySymbol[sym] = sig ? sig.compositeConvictionPct : round2(50 + stock.changePercent * 3);
  }

  // Compute EWMA covariance (lambda = 0.94) + Crisis Covariance (top 25% |mktRet| days), blended 70/30
  const covMatrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const corrMatrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const dailyVols: number[] = new Array<number>(n).fill(0.018);

  if (n > 0 && T > 4) {
    const lambda = 0.94;
    const ewmaWeights = new Array<number>(T).fill(0);
    let wSum = 0;
    for (let t = 0; t < T; t++) {
      const w = Math.pow(lambda, T - 1 - t);
      ewmaWeights[t] = w;
      wSum += w;
    }
    for (let t = 0; t < T; t++) ewmaWeights[t] /= wSum;

    // Identify top 25% crisis sessions by absolute market return
    const indexedMkt = dateRetsForMarket.map((r, idx) => ({ idx, absR: Math.abs(r) }));
    indexedMkt.sort((a, b) => b.absR - a.absR);
    const crisisCount = Math.max(4, Math.floor(T * 0.25));
    const crisisIdxSet = new Set(indexedMkt.slice(0, crisisCount).map((x) => x.idx));

    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        let ewmaCov = 0;
        let crisisCov = 0;
        for (let t = 0; t < T; t++) {
          const ri = retSeriesBySym[i][t];
          const rj = retSeriesBySym[j][t];
          ewmaCov += ewmaWeights[t] * ri * rj;
          if (crisisIdxSet.has(t)) crisisCov += (ri * rj) / crisisCount;
        }
        let blended = 0.7 * ewmaCov + 0.3 * crisisCov;
        if (i === j) {
          blended = Math.max(0.00012, blended); // floor daily vol ~1.1% (~17% ann) for sparse tickers
        }
        covMatrix[i][j] = blended;
        covMatrix[j][i] = blended;
      }
      dailyVols[i] = Math.sqrt(Math.max(0.00012, covMatrix[i][i]));
    }

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const denom = dailyVols[i] * dailyVols[j];
        corrMatrix[i][j] = i === j ? 1 : denom > 0 ? clamp(covMatrix[i][j] / denom, -0.95, 0.95) : 0;
      }
    }
  }

  return {
    asOfDate: snapshot.date,
    lookbackDays,
    symbols: validSymbols,
    dailyVols,
    meanDailyRets,
    betas,
    covMatrix,
    corrMatrix,
    adtvBySymbol,
    stockMap,
    regimeBySymbol,
    convictionBySymbol,
    unmappedSymbols
  };
}

function choleskyDecompose(matrix: number[][]): number[][] {
  const n = matrix.length;
  const L: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = 0;
      for (let k = 0; k < j; k++) sum += L[i][k] * L[j][k];
      if (i === j) {
        const diag = matrix[i][i] - sum;
        L[i][j] = Math.sqrt(Math.max(1e-9, diag));
      } else {
        L[i][j] = L[j][j] > 1e-9 ? (matrix[i][j] - sum) / L[j][j] : 0;
      }
    }
  }
  return L;
}

// --- Portfolio Risk & 6-Factor Decomposition ---

export async function computePortfolioFactorRiskServer(
  portfolio: IntelligencePortfolioInput,
  lookbackDays = 130
): Promise<FactorRiskDecompositionPayload> {
  const cleanPositions = (portfolio.positions || []).filter((p) => p.symbol && p.shares > 0);
  const symbols = cleanPositions.map((p) => p.symbol.trim().toUpperCase());
  const covBundle = await buildEwmaCrisisCovariance(symbols, lookbackDays);
  const ledger = await getIntelligenceLearningState('5D');

  const n = covBundle.symbols.length;
  const cashNpr = Math.max(0, Number(portfolio.cashNpr || 0));

  let investedValueNpr = 0;
  const valuesByIdx = new Array<number>(n).fill(0);
  const sharesByIdx = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    const sym = covBundle.symbols[i];
    const stock = covBundle.stockMap.get(sym)!;
    const totalShares = cleanPositions
      .filter((p) => p.symbol.trim().toUpperCase() === sym)
      .reduce((acc, p) => acc + p.shares, 0);
    const val = totalShares * stock.ltp;
    sharesByIdx[i] = totalShares;
    valuesByIdx[i] = val;
    investedValueNpr += val;
  }

  const totalPortfolioValueNpr = investedValueNpr + cashNpr;
  const weights = valuesByIdx.map((v) => (investedValueNpr > 0 ? v / investedValueNpr : 0));

  // Sigma * w (on invested equity capital)
  const sigmaW = new Array<number>(n).fill(0);
  let portfolioDailyVar = 0;
  for (let i = 0; i < n; i++) {
    let rowDot = 0;
    for (let j = 0; j < n; j++) {
      rowDot += covBundle.covMatrix[i][j] * weights[j];
    }
    sigmaW[i] = rowDot;
    portfolioDailyVar += weights[i] * rowDot;
  }

  // Adjust by equity fraction (total nav includes cash)
  const equityWeightOfNav = totalPortfolioValueNpr > 0 ? investedValueNpr / totalPortfolioValueNpr : 0;
  const navDailyVol = Math.sqrt(Math.max(0, portfolioDailyVar)) * equityWeightOfNav;
  const equityDailyVol = Math.sqrt(Math.max(1e-9, portfolioDailyVar));
  const totalAnnualVolPct = round2(navDailyVol * Math.sqrt(ANNUAL_TRADING_DAYS) * 100);

  const weightedSumIndividualDailyVol = weights.reduce((acc, w, i) => acc + w * covBundle.dailyVols[i], 0);
  const diversificationRatio =
    equityDailyVol > 1e-9 ? round2(weightedSumIndividualDailyVol / equityDailyVol) : 1.0;

  const sumWeightsSq = weights.reduce((acc, w) => acc + w * w, 0);
  const effectiveHoldingsCount = sumWeightsSq > 1e-6 ? round2(1 / sumWeightsSq) : 0;

  // Parametric + Fat-Tail (Student-t nu=5 scaled) VaR & CVaR
  const var95DailyPct = round2(navDailyVol * 1.72 * 100);
  const var99DailyPct = round2(navDailyVol * 2.55 * 100);
  const cvar99DailyPct = round2(navDailyVol * 3.15 * 100);
  const var95DailyNpr = Math.round((totalPortfolioValueNpr * var95DailyPct) / 100);
  const var99DailyNpr = Math.round((totalPortfolioValueNpr * var99DailyPct) / 100);
  const cvar99DailyNpr = Math.round((totalPortfolioValueNpr * cvar99DailyPct) / 100);

  let portfolioBetaToNepse = 0;
  const positionRisks: PositionRiskBreakdown[] = [];
  const sectorMap = new Map<string, { val: number; riskShare: number; betaSum: number }>();

  for (let i = 0; i < n; i++) {
    const sym = covBundle.symbols[i];
    const stock = covBundle.stockMap.get(sym)!;
    const navWeight = totalPortfolioValueNpr > 0 ? valuesByIdx[i] / totalPortfolioValueNpr : 0;
    const eqWeight = weights[i];

    portfolioBetaToNepse += navWeight * covBundle.betas[i];

    const mctrDaily = equityDailyVol > 1e-9 ? sigmaW[i] / equityDailyVol : covBundle.dailyVols[i];
    const mctrPct = round2(mctrDaily * Math.sqrt(ANNUAL_TRADING_DAYS) * 100);
    const compRiskShare =
      portfolioDailyVar > 1e-12 ? ((eqWeight * sigmaW[i]) / portfolioDailyVar) * 100 : eqWeight * 100;

    const adtv = covBundle.adtvBySymbol[sym] || 100_000;
    // Assume max 20% participation rate of 20D ADTV per trading session without excessive slippage
    const daysToLiquidate = round2(valuesByIdx[i] / Math.max(50_000, adtv * 0.2));
    const liquidityFlag: PositionRiskBreakdown['liquidityFlag'] =
      daysToLiquidate > 5 ? 'ILLIQUID' : daysToLiquidate > 1.5 ? 'TIGHT' : 'LIQUID';

    positionRisks.push({
      symbol: sym,
      name: stock.name,
      sector: stock.sector,
      shares: sharesByIdx[i],
      ltp: round2(stock.ltp),
      marketValueNpr: Math.round(valuesByIdx[i]),
      weightPct: round2(navWeight * 100),
      betaToNepse: covBundle.betas[i],
      annualVolPct: round2(covBundle.dailyVols[i] * Math.sqrt(ANNUAL_TRADING_DAYS) * 100),
      mctrPct,
      componentRiskPct: round2(compRiskShare),
      adtv20dNpr: adtv,
      daysToLiquidate,
      regimeId: covBundle.regimeBySymbol[sym] || 'SIDEWAYS',
      compositeConvictionPct: covBundle.convictionBySymbol[sym] || 50,
      liquidityFlag
    });

    const secEntry = sectorMap.get(stock.sector) || { val: 0, riskShare: 0, betaSum: 0 };
    secEntry.val += valuesByIdx[i];
    secEntry.riskShare += compRiskShare;
    secEntry.betaSum += navWeight * covBundle.betas[i];
    sectorMap.set(stock.sector, secEntry);
  }

  positionRisks.sort((a, b) => b.componentRiskPct - a.componentRiskPct);

  // Portfolio Days-to-Liquidate 90% of equity exposure
  const sortedLiq = [...positionRisks].sort((a, b) => a.daysToLiquidate - b.daysToLiquidate);
  let cumulativeEq = 0;
  let days90 = 0;
  for (const pos of sortedLiq) {
    cumulativeEq += pos.marketValueNpr;
    days90 = Math.max(days90, pos.daysToLiquidate);
    if (investedValueNpr > 0 && cumulativeEq >= investedValueNpr * 0.9) break;
  }

  const sectorAllocations: SectorAllocationRisk[] = Array.from(sectorMap.entries())
    .map(([sector, data]) => {
      const wPct = totalPortfolioValueNpr > 0 ? (data.val / totalPortfolioValueNpr) * 100 : 0;
      return {
        sector,
        weightPct: round2(wPct),
        marketValueNpr: Math.round(data.val),
        riskSharePct: round2(data.riskShare),
        avgBeta: wPct > 0 ? round2((data.betaSum * 100) / wPct) : 1
      };
    })
    .sort((a, b) => b.weightPct - a.weightPct);

  // Hidden correlations (|rho| >= 0.55)
  const hiddenCorrelations: HiddenCorrelationPair[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const rho = covBundle.corrMatrix[i][j];
      if (Math.abs(rho) >= 0.55) {
        const sA = covBundle.stockMap.get(covBundle.symbols[i])!;
        const sB = covBundle.stockMap.get(covBundle.symbols[j])!;
        const wComb =
          totalPortfolioValueNpr > 0
            ? ((valuesByIdx[i] + valuesByIdx[j]) / totalPortfolioValueNpr) * 100
            : 0;
        const crossSector = sA.sector !== sB.sector;
        hiddenCorrelations.push({
          symbolA: sA.symbol,
          symbolB: sB.symbol,
          sectorA: sA.sector,
          sectorB: sB.sector,
          correlation: round2(rho),
          combinedWeightPct: round2(wComb),
          warningNote: crossSector
            ? `Cross-sector co-movement (${sA.sector} / ${sB.sector}) reduces diversification benefit.`
            : `High intra-sector correlation amplifies sector shock exposure.`
        });
      }
    }
  }
  hiddenCorrelations.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));

  // 6-Factor Risk Exposure Attribution calibrated by Learning Ledger
  const totalVol = Math.max(0.01, totalAnnualVolPct);
  const rawSysShare = clamp(portfolioBetaToNepse * 0.42, 0.25, 0.68);
  const remainingShare = 1 - rawSysShare;
  const factorExposures: FactorExposureMetric[] = ledger.factorMetrics.map((fm) => {
    const share =
      fm.signalFamily === 'MARKOV_REGIME'
        ? rawSysShare * 0.48
        : fm.signalFamily === 'NRB_MACRO'
        ? rawSysShare * 0.52
        : remainingShare * (fm.calibratedWeightPct / 100) * 1.15;
    const pct = round2(share * 100);
    return {
      factorId: fm.signalFamily,
      label: fm.label,
      portfolioLoading: round2(fm.calibratedWeightPct / 20),
      riskContributionPct: pct,
      varianceShareNpr: Math.round((var95DailyNpr * pct) / 100),
      interpretation: fm.statusNote
    };
  });
  const sumFactorPct = factorExposures.reduce((a, f) => a + f.riskContributionPct, 0);
  const idioPct = round2(Math.max(8, 100 - sumFactorPct));
  if (sumFactorPct > 92) {
    const scale = 90 / sumFactorPct;
    factorExposures.forEach((f) => {
      f.riskContributionPct = round2(f.riskContributionPct * scale);
      f.varianceShareNpr = Math.round((var95DailyNpr * f.riskContributionPct) / 100);
    });
  }
  const finalFactorSum = factorExposures.reduce((a, f) => a + f.riskContributionPct, 0);
  const residualPct = round2(Math.max(4, 100 - finalFactorSum));
  factorExposures.push({
    factorId: 'IDIOSYNCRATIC',
    label: 'Idiosyncratic Ticker Specific Risk',
    portfolioLoading: round2(1 / Math.max(1, effectiveHoldingsCount)),
    riskContributionPct: residualPct,
    varianceShareNpr: Math.round((var95DailyNpr * residualPct) / 100),
    interpretation:
      effectiveHoldingsCount < 4
        ? `Concentrated single-name variance across ${n} holdings (${totalVol}% ann. vol).`
        : 'Stock-specific earnings, AGM, and news variance.'
  });

  return {
    computedAt: new Date().toISOString(),
    asOfDate: covBundle.asOfDate,
    lookbackDays: covBundle.lookbackDays,
    totalPortfolioValueNpr: Math.round(totalPortfolioValueNpr),
    investedValueNpr: Math.round(investedValueNpr),
    cashNpr: Math.round(cashNpr),
    cashWeightPct: totalPortfolioValueNpr > 0 ? round2((cashNpr / totalPortfolioValueNpr) * 100) : 100,
    totalAnnualVolPct,
    portfolioBetaToNepse: round2(portfolioBetaToNepse),
    diversificationRatio,
    var95DailyPct,
    var95DailyNpr,
    var99DailyPct,
    var99DailyNpr,
    cvar99DailyPct,
    cvar99DailyNpr,
    daysToLiquidate90Pct: round2(days90),
    effectiveHoldingsCount,
    factorExposures,
    positionRisks,
    sectorAllocations,
    hiddenCorrelations: hiddenCorrelations.slice(0, 12),
    unmappedSymbols: covBundle.unmappedSymbols
  };
}

// --- NEPSE-Calibrated Student-t Circuit-Bounded Monte Carlo & Stress Testing ---

function createSeededRng(seedInput: number): () => number {
  let s = (seedInput >>> 0) || 123456789;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function sampleStudentT(nu: number, rng: () => number): number {
  const df = clamp(Math.round(nu || 5), 3, 30);
  const z = sampleStandardNormal(rng);
  let chi2 = 0;
  for (let k = 0; k < df; k++) {
    const g = sampleStandardNormal(rng);
    chi2 += g * g;
  }
  const tRaw = z / Math.sqrt(Math.max(1e-4, chi2 / df));
  const unitVarScale = df > 2 ? Math.sqrt((df - 2) / df) : 1;
  return clamp(tRaw * unitVarScale, -7.5, 7.5);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = clamp((p / 100) * (sorted.length - 1), 0, sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export async function runPortfolioStressSimulationServer(
  req: StressSimulationRequest
): Promise<StressSimulationResult> {
  const projectionMode: ProjectionMode = req.projectionMode === 'BASELINE' ? 'BASELINE' : 'STRESS';
  const lookbackDays = clamp(Math.round(Number(req.lookbackDays || 130)), 20, 150);
  const studentTDof = clamp(Math.round(Number(req.studentTDof || 5)), 3, 30);
  const baseScenario = STRESS_SCENARIOS[req.presetId] || STRESS_SCENARIOS.NRB_RATE_HIKE_150BPS;

  const scenario: StressScenarioMeta =
    projectionMode === 'BASELINE'
      ? {
          id: 'CUSTOM',
          title: 'Baseline Historical Drift Projection',
          category: 'CUSTOM',
          description: `Unshocked empirical Student-t (ν=${studentTDof}) Monte Carlo calibrated strictly to trailing ${lookbackDays}-session EWMA volatility and historical mean drift.`,
          marketShockPct: 0,
          rateShockBps: 0,
          liquidityHaircutPct: 0,
          volMultiplier: 1.0
        }
      : req.presetId === 'CUSTOM'
      ? {
          ...baseScenario,
          marketShockPct: clamp(Number(req.customMarketShockPct ?? -8), -40, 25),
          rateShockBps: clamp(Number(req.customRateShockBps ?? 100), -300, 500),
          liquidityHaircutPct: clamp(Number(req.customLiquidityFreezePct ?? 30), 0, 85),
          volMultiplier: clamp(
            1.15 + Math.abs(Number(req.customMarketShockPct ?? -8)) / 25,
            1.0,
            2.2
          )
        }
      : baseScenario;

  const horizonDays = clamp(Math.round(Number(req.horizonDays || 20)), 5, 60);
  const pathsCount = clamp(Math.round(Number(req.pathsCount || 2000)), 500, 5000);

  const cleanPositions = (req.portfolio.positions || []).filter((p) => p.symbol && p.shares > 0);
  const symbols = cleanPositions.map((p) => p.symbol.trim().toUpperCase());
  const covBundle = await buildEwmaCrisisCovariance(symbols, lookbackDays);

  const n = covBundle.symbols.length;
  const cashNpr = Math.max(0, Number(req.portfolio.cashNpr || 0));
  const posValues = new Array<number>(n).fill(0);
  let investedValue = 0;

  for (let i = 0; i < n; i++) {
    const sym = covBundle.symbols[i];
    const stock = covBundle.stockMap.get(sym)!;
    const shares = cleanPositions
      .filter((p) => p.symbol.trim().toUpperCase() === sym)
      .reduce((acc, p) => acc + p.shares, 0);
    posValues[i] = shares * stock.ltp;
    investedValue += posValues[i];
  }

  const startingNavNpr = Math.max(1, investedValue + cashNpr);

  // Build covariance: unshocked EWMA cov in BASELINE mode, or crisis-expanded stressed cov in STRESS mode
  const simCov: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (projectionMode === 'BASELINE') {
        simCov[i][j] = covBundle.covMatrix[i][j];
      } else {
        const volScale = scenario.volMultiplier * scenario.volMultiplier;
        if (i === j) {
          simCov[i][j] = covBundle.covMatrix[i][j] * volScale;
        } else {
          const baseCorr = covBundle.corrMatrix[i][j];
          const crisisCorr = clamp(baseCorr + 0.25 * (1 - Math.abs(baseCorr)), -0.9, 0.92);
          simCov[i][j] =
            crisisCorr * covBundle.dailyVols[i] * covBundle.dailyVols[j] * volScale;
        }
      }
    }
  }

  const L = choleskyDecompose(simCov);

  // Per-holding daily drift: historical mean drift for BASELINE vs sector macro shock for STRESS
  const dailyShockDrifts = new Array<number>(n).fill(0);
  const ratePct = scenario.rateShockBps / 100;
  for (let i = 0; i < n; i++) {
    if (projectionMode === 'BASELINE') {
      dailyShockDrifts[i] = clamp(covBundle.meanDailyRets[i] || 0, -0.015, 0.015);
      continue;
    }
    const sym = covBundle.symbols[i];
    const sector = (covBundle.stockMap.get(sym)?.sector || '').toLowerCase();
    let sectorMult = 1.0;

    if (scenario.id === 'HYDRO_MONSOON_DEFICIT' && sector.includes('hydro')) {
      sectorMult = 2.4;
    } else if (
      (scenario.id === 'NRB_RATE_HIKE_150BPS' || scenario.id === 'CD_RATIO_CRUNCH_90') &&
      (sector.includes('bank') || sector.includes('finance') || sector.includes('microfinance'))
    ) {
      sectorMult = 1.35;
    } else if (scenario.id === 'BROKER_SYNDICATE_FREEZE' && (covBundle.adtvBySymbol[sym] || 0) < 15_000_000) {
      sectorMult = 1.3;
    }

    const totalExpectedShockDec =
      (scenario.marketShockPct / 100) * covBundle.betas[i] * sectorMult -
      (ratePct * 0.008 * (sector.includes('hydro') || sector.includes('finance') ? 1.4 : 0.7));

    dailyShockDrifts[i] = totalExpectedShockDec / horizonDays;
  }

  // Run Student-t Monte Carlo with NEPSE +/-10% daily circuit cap & index circuit halt awareness
  const rng = createSeededRng(
    42_2026 +
      horizonDays * 31 +
      pathsCount +
      studentTDof * 17 +
      lookbackDays * 7 +
      (projectionMode === 'BASELINE' ? 999 : 0)
  );
  const pathDailyNavReturns: number[][] = Array.from({ length: horizonDays }, () => new Array<number>(pathsCount));
  const terminalStockDrawdowns: number[][] = Array.from({ length: n }, () => new Array<number>(pathsCount));
  const stockCircuitHitCounts = new Array<number>(n).fill(0);
  let totalPathCircuitEvents = 0;

  const zBuf = new Array<number>(n).fill(0);

  for (let p = 0; p < pathsCount; p++) {
    const currentPosValues = [...posValues];
    const minPosValues = [...posValues];
    let pathHitCircuit = false;

    for (let day = 0; day < horizonDays; day++) {
      for (let k = 0; k < n; k++) zBuf[k] = sampleStudentT(studentTDof, rng);

      // Estimate index move proxy via beta-weighted shock to model NEPSE +/-6% index circuit halt
      let sumShockW = 0;
      let wTot = 0;
      const stepReturns = new Array<number>(n).fill(0);

      for (let i = 0; i < n; i++) {
        let corrShock = 0;
        for (let k = 0; k <= i; k++) {
          corrShock += L[i][k] * zBuf[k];
        }
        // NEPSE authentic daily +/-10% single stock circuit band
        const rawStep = dailyShockDrifts[i] + corrShock;
        const clampedStep = clamp(rawStep, -0.10, 0.10);
        stepReturns[i] = clampedStep;
        if (clampedStep <= -0.098) {
          stockCircuitHitCounts[i] += 1;
          pathHitCircuit = true;
        }
        sumShockW += currentPosValues[i] * clampedStep;
        wTot += currentPosValues[i];
      }

      // NEPSE index circuit ceiling/floor (+/-6% triggers session halt capping further same-day bleed)
      const dayPortfolioEqMove = wTot > 0 ? sumShockW / wTot : 0;
      const indexCircuitScale = dayPortfolioEqMove < -0.06 ? -0.06 / dayPortfolioEqMove : 1.0;

      let dayNav = cashNpr;
      for (let i = 0; i < n; i++) {
        const effectiveMove = stepReturns[i] * indexCircuitScale;
        currentPosValues[i] = Math.max(0, currentPosValues[i] * (1 + effectiveMove));
        if (currentPosValues[i] < minPosValues[i]) minPosValues[i] = currentPosValues[i];
        dayNav += currentPosValues[i];
      }

      pathDailyNavReturns[day][p] = ((dayNav - startingNavNpr) / startingNavNpr) * 100;
    }

    if (pathHitCircuit) totalPathCircuitEvents += 1;
    for (let i = 0; i < n; i++) {
      const ddPct = posValues[i] > 0 ? ((currentPosValues[i] - posValues[i]) / posValues[i]) * 100 : 0;
      terminalStockDrawdowns[i][p] = ddPct;
    }
  }

  const percentilePaths: StressPathPercentilePoint[] = [];
  for (let day = 0; day < horizonDays; day++) {
    const sorted = [...pathDailyNavReturns[day]].sort((a, b) => a - b);
    percentilePaths.push({
      day: day + 1,
      p5ReturnPct: round2(percentile(sorted, 5)),
      p25ReturnPct: round2(percentile(sorted, 25)),
      p50ReturnPct: round2(percentile(sorted, 50)),
      p75ReturnPct: round2(percentile(sorted, 75)),
      p95ReturnPct: round2(percentile(sorted, 95))
    });
  }

  const terminalSorted = [...pathDailyNavReturns[horizonDays - 1]].sort((a, b) => a - b);
  const p5Ret = percentile(terminalSorted, 5);
  const p1Ret = percentile(terminalSorted, 1);
  const p50Ret = percentile(terminalSorted, 50);
  const p95Ret = percentile(terminalSorted, 95);

  const tailCount1Pct = Math.max(1, Math.floor(pathsCount * 0.01));
  const cvar99Ret =
    terminalSorted.slice(0, tailCount1Pct).reduce((a, b) => a + b, 0) / tailCount1Pct;

  const var95HorizonPct = round2(Math.max(0, -p5Ret));
  const var99HorizonPct = round2(Math.max(0, -p1Ret));
  const cvar99HorizonPct = round2(Math.max(0, -cvar99Ret));

  const positionImpacts: StressPositionImpact[] = [];
  const sectorMap = new Map<string, { val: number; stressedLossNpr: number; weightedDd: number }>();
  const circuitLockedSymbols: string[] = [];
  let maxStressedLiquidation = 0;

  for (let i = 0; i < n; i++) {
    const sym = covBundle.symbols[i];
    const stock = covBundle.stockMap.get(sym)!;
    const sortedStock = [...terminalStockDrawdowns[i]].sort((a, b) => a - b);
    const medianDd = percentile(sortedStock, 50);
    const p5Dd = percentile(sortedStock, 5);
    const worstDd = sortedStock[0] ?? p5Dd;
    const lockProb = round2((stockCircuitHitCounts[i] / Math.max(1, pathsCount * horizonDays)) * 100 * horizonDays);
    if (lockProb >= 15) circuitLockedSymbols.push(sym);

    const stressedVal = Math.max(0, posValues[i] * (1 + p5Dd / 100));
    const stressedAdtv = Math.max(50_000, (covBundle.adtvBySymbol[sym] || 100_000) * (1 - scenario.liquidityHaircutPct / 100));
    const daysToExit = posValues[i] / (stressedAdtv * 0.2);
    maxStressedLiquidation = Math.max(maxStressedLiquidation, daysToExit);

    const recoverySessions = Math.max(
      1,
      Math.round(Math.abs(p5Dd) / Math.max(0.4, covBundle.dailyVols[i] * 100 * 0.55))
    );

    positionImpacts.push({
      symbol: sym,
      sector: stock.sector,
      currentValueNpr: Math.round(posValues[i]),
      stressedP5ValueNpr: Math.round(stressedVal),
      expectedDrawdownPct: round2(medianDd),
      worstPathDrawdownPct: round2(worstDd),
      circuitLockProbabilityPct: clamp(round2(lockProb), 0, 100),
      estimatedRecoverySessions: recoverySessions
    });

    const sec = sectorMap.get(stock.sector) || { val: 0, stressedLossNpr: 0, weightedDd: 0 };
    sec.val += posValues[i];
    sec.stressedLossNpr += stressedVal - posValues[i];
    sec.weightedDd += posValues[i] * p5Dd;
    sectorMap.set(stock.sector, sec);
  }

  positionImpacts.sort((a, b) => a.expectedDrawdownPct - b.expectedDrawdownPct);

  const sectorImpacts = Array.from(sectorMap.entries())
    .map(([sector, data]) => ({
      sector,
      currentWeightPct: round2((data.val / startingNavNpr) * 100),
      avgDrawdownPct: data.val > 0 ? round2(data.weightedDd / data.val) : 0,
      nprImpact: Math.round(data.stressedLossNpr)
    }))
    .sort((a, b) => a.nprImpact - b.nprImpact);

  return {
    computedAt: new Date().toISOString(),
    asOfDate: covBundle.asOfDate,
    projectionMode,
    lookbackDays,
    studentTDof,
    scenario,
    horizonDays,
    pathsCount,
    startingNavNpr: Math.round(startingNavNpr),
    shockedMedianNavNpr: Math.round(startingNavNpr * (1 + p50Ret / 100)),
    shockedP5NavNpr: Math.round(startingNavNpr * (1 + p5Ret / 100)),
    shockedP95NavNpr: Math.round(startingNavNpr * (1 + p95Ret / 100)),
    expectedReturnPct: round2(p50Ret),
    var95HorizonPct,
    var95HorizonNpr: Math.round((startingNavNpr * var95HorizonPct) / 100),
    var99HorizonPct,
    var99HorizonNpr: Math.round((startingNavNpr * var99HorizonPct) / 100),
    cvar99HorizonPct,
    cvar99HorizonNpr: Math.round((startingNavNpr * cvar99HorizonPct) / 100),
    circuitLockFrequencyPct: round2((totalPathCircuitEvents / pathsCount) * 100),
    circuitLockedSymbols,
    stressedDaysToLiquidate: round2(maxStressedLiquidation),
    percentilePaths,
    positionImpacts,
    sectorImpacts
  };
}

// --- Pre-Trade Mandate Compliance & What-If OMS ---

export async function evaluatePreTradeComplianceServer(
  req: PreTradeCheckRequest
): Promise<PreTradeComplianceResult> {
  const symbol = req.order.symbol.trim().toUpperCase();
  const side = req.order.side;
  const qty = Math.max(10, Math.round(Number(req.order.quantity || 10)));

  const snapshot = await MarketSnapshotEngine.getCurrentSnapshot();
  const quote = snapshot.stocks.find((s) => s.symbol === symbol);
  if (!quote) {
    throw new Error(`Ticker ${symbol} not found in live NEPSE market snapshot.`);
  }

  const execPrice = req.order.limitPrice && req.order.limitPrice > 0 ? req.order.limitPrice : quote.ltp;
  const grossAmount = round2(qty * execPrice);

  const existingPos = (req.portfolio.positions || []).find((p) => p.symbol.trim().toUpperCase() === symbol);
  const grossProfit =
    side === 'SELL' && existingPos ? Math.max(0, (execPrice - existingPos.avgCostNpr) * qty) : 0;

  const { commissionAndFeesNpr, cgtNpr } = computeNepseTransactionFee(
    grossAmount,
    true,
    side,
    req.order.cgtHorizon === 'LONG_TERM' ? 400 : 30,
    grossProfit
  );

  // Compute exact brokerage breakdown matching NEPSE slabs
  let brokerRate = 0.0024;
  if (grossAmount <= 50_000) brokerRate = 0.0036;
  else if (grossAmount <= 500_000) brokerRate = 0.0033;
  else if (grossAmount <= 2_000_000) brokerRate = 0.0031;
  else if (grossAmount <= 10_000_000) brokerRate = 0.0027;
  const brokerCommissionNpr = round2(Math.max(10, grossAmount * brokerRate));
  const sebonFeeNpr = round2(grossAmount * 0.00015);
  const dpChargeNpr = 25;
  const totalChargesNpr = round2(commissionAndFeesNpr + cgtNpr);
  const netCashImpactNpr =
    side === 'BUY' ? -round2(grossAmount + totalChargesNpr) : round2(grossAmount - totalChargesNpr);

  // Evaluate before & after portfolios
  const beforeRisk = await computePortfolioFactorRiskServer(req.portfolio);
  const afterPositions = [...(req.portfolio.positions || []).map((p) => ({ ...p }))];
  const idx = afterPositions.findIndex((p) => p.symbol.trim().toUpperCase() === symbol);

  if (side === 'BUY') {
    if (idx >= 0) {
      const prev = afterPositions[idx];
      const newShares = prev.shares + qty;
      const newAvg = (prev.shares * prev.avgCostNpr + grossAmount + totalChargesNpr) / newShares;
      afterPositions[idx] = { symbol, shares: newShares, avgCostNpr: round2(newAvg) };
    } else {
      afterPositions.push({ symbol, shares: qty, avgCostNpr: round2(execPrice) });
    }
  } else {
    if (idx >= 0) {
      const rem = afterPositions[idx].shares - qty;
      if (rem > 0) afterPositions[idx].shares = rem;
      else afterPositions.splice(idx, 1);
    }
  }

  const afterPortfolio: IntelligencePortfolioInput = {
    ...req.portfolio,
    cashNpr: Math.max(0, (req.portfolio.cashNpr || 0) + netCashImpactNpr),
    positions: afterPositions
  };
  const afterRisk = await computePortfolioFactorRiskServer(afterPortfolio);

  const beforeMaxSingle = Math.max(0, ...beforeRisk.positionRisks.map((p) => p.weightPct));
  const afterMaxSingle = Math.max(0, ...afterRisk.positionRisks.map((p) => p.weightPct));
  const beforeMaxSector = Math.max(0, ...beforeRisk.sectorAllocations.map((s) => s.weightPct));
  const afterMaxSector = Math.max(0, ...afterRisk.sectorAllocations.map((s) => s.weightPct));

  const targetAfterPos = afterRisk.positionRisks.find((p) => p.symbol === symbol);
  const adtv = targetAfterPos?.adtv20dNpr || Math.max(500_000, quote.turnover || 500_000);
  const orderDaysOfAdtv = round2(grossAmount / Math.max(100_000, adtv));
  const afterPositionDaysExit = targetAfterPos?.daysToLiquidate || orderDaysOfAdtv;
  const mandate = req.mandate;

  const rules: PreTradeRuleEvaluation[] = [];

  // Rule 1: Cash Collateral / Short-Sell Guard
  if (side === 'BUY' && Math.abs(netCashImpactNpr) > req.portfolio.cashNpr) {
    rules.push({
      ruleId: 'CASH_COLLATERAL',
      ruleName: 'TMS Collateral Sufficiency',
      status: 'BREACH',
      currentValueLabel: `रू ${Math.round(req.portfolio.cashNpr).toLocaleString('en-US')}`,
      projectedValueLabel: `Shortfall रू ${Math.round(Math.abs(netCashImpactNpr) - req.portfolio.cashNpr).toLocaleString('en-US')}`,
      limitLabel: '100% Cash / Collateral Covered',
      explanation: `Order requires रू ${Math.round(Math.abs(netCashImpactNpr)).toLocaleString('en-US')} including brokerage & SEBON fees.`
    });
  } else if (side === 'SELL' && (!existingPos || existingPos.shares < qty)) {
    rules.push({
      ruleId: 'DEMAT_HOLDINGS',
      ruleName: 'DEMAT Free-Share Availability',
      status: 'BREACH',
      currentValueLabel: `${existingPos?.shares || 0} sh`,
      projectedValueLabel: `-${qty} sh`,
      limitLabel: 'No Naked Shorting on NEPSE',
      explanation: `NEPSE settlement strictly requires sufficient settled DEMAT shares (${existingPos?.shares || 0} held vs ${qty} sell order).`
    });
  } else {
    rules.push({
      ruleId: 'SETTLEMENT_CHECK',
      ruleName: side === 'BUY' ? 'TMS Collateral Sufficiency' : 'DEMAT Share Availability',
      status: 'PASS',
      currentValueLabel:
        side === 'BUY'
          ? `रू ${Math.round(req.portfolio.cashNpr).toLocaleString('en-US')}`
          : `${existingPos?.shares || 0} sh`,
      projectedValueLabel:
        side === 'BUY'
          ? `रू ${Math.round(req.portfolio.cashNpr + netCashImpactNpr).toLocaleString('en-US')}`
          : `${(existingPos?.shares || 0) - qty} sh`,
      limitLabel: 'T+2 Settlement Covered',
      explanation: 'Sufficient cash collateral / settled shares available.'
    });
  }

  // Rule 2: Single-Issuer Concentration Cap
  const targetSinglePct = targetAfterPos?.weightPct || 0;
  rules.push({
    ruleId: 'SINGLE_ISSUER_CAP',
    ruleName: 'Single-Issuer Concentration Ceiling',
    status:
      afterMaxSingle > mandate.maxSingleStockPct
        ? 'BREACH'
        : afterMaxSingle > mandate.maxSingleStockPct * 0.85
        ? 'WARNING'
        : 'PASS',
    currentValueLabel: `${beforeMaxSingle}%`,
    projectedValueLabel: `${targetSinglePct}% (Max ${afterMaxSingle}%)`,
    limitLabel: `<= ${mandate.maxSingleStockPct}%`,
    explanation:
      afterMaxSingle > mandate.maxSingleStockPct
        ? `${symbol} or top holding breaches the ${mandate.maxSingleStockPct}% single-issuer cap.`
        : 'Single-stock concentration remains inside mandate.'
  });

  // Rule 3: Sector Concentration Cap
  rules.push({
    ruleId: 'SECTOR_CAP',
    ruleName: 'Sector Exposure Ceiling',
    status:
      afterMaxSector > mandate.maxSectorPct
        ? 'BREACH'
        : afterMaxSector > mandate.maxSectorPct * 0.9
        ? 'WARNING'
        : 'PASS',
    currentValueLabel: `${beforeMaxSector}%`,
    projectedValueLabel: `${afterMaxSector}%`,
    limitLabel: `<= ${mandate.maxSectorPct}%`,
    explanation: `Top sector weight post-trade (${quote.sector}) vs ceiling of ${mandate.maxSectorPct}%.`
  });

  // Rule 4: ADTV Liquidity Capacity
  rules.push({
    ruleId: 'ADTV_LIQUIDITY',
    ruleName: 'ADTV Liquidation Horizon',
    status:
      afterPositionDaysExit > mandate.minLiquidityAdtvMultiple * 1.5
        ? 'BREACH'
        : afterPositionDaysExit > mandate.minLiquidityAdtvMultiple
        ? 'WARNING'
        : 'PASS',
    currentValueLabel: `${beforeRisk.daysToLiquidate90Pct}d`,
    projectedValueLabel: `${afterPositionDaysExit}d (${orderDaysOfAdtv}x ADTV)`,
    limitLabel: `<= ${mandate.minLiquidityAdtvMultiple}d exit`,
    explanation: 'Days required to unwind position at max 20% daily participation of 20-day ADTV.'
  });

  // Rule 5: Daily 95% VaR Limit
  rules.push({
    ruleId: 'VAR95_BUDGET',
    ruleName: 'Portfolio Daily VaR (95%) Budget',
    status:
      afterRisk.var95DailyPct > mandate.maxPortfolioVaR95Pct
        ? 'BREACH'
        : afterRisk.var95DailyPct > mandate.maxPortfolioVaR95Pct * 0.88
        ? 'WARNING'
        : 'PASS',
    currentValueLabel: `${beforeRisk.var95DailyPct}%`,
    projectedValueLabel: `${afterRisk.var95DailyPct}%`,
    limitLabel: `<= ${mandate.maxPortfolioVaR95Pct}%`,
    explanation: `Projected 1-day 95% VaR moves by रू ${(afterRisk.var95DailyNpr - beforeRisk.var95DailyNpr).toLocaleString('en-US')}.`
  });

  const overallStatus: PreTradeComplianceResult['overallStatus'] = rules.some((r) => r.status === 'BREACH')
    ? 'BREACH'
    : rules.some((r) => r.status === 'WARNING')
    ? 'WARNING'
    : 'PASS';

  return {
    checkedAt: new Date().toISOString(),
    symbol,
    side,
    quantity: qty,
    executionPriceNpr: round2(execPrice),
    grossAmountNpr: grossAmount,
    brokerCommissionNpr,
    sebonFeeNpr,
    dpChargeNpr,
    estimatedCgtNpr: cgtNpr,
    totalChargesNpr,
    netCashImpactNpr,
    overallStatus,
    beforeVar95Npr: beforeRisk.var95DailyNpr,
    afterVar95Npr: afterRisk.var95DailyNpr,
    var95DeltaNpr: afterRisk.var95DailyNpr - beforeRisk.var95DailyNpr,
    beforeMaxSinglePct: beforeMaxSingle,
    afterMaxSinglePct: afterMaxSingle,
    beforeMaxSectorPct: beforeMaxSector,
    afterMaxSectorPct: afterMaxSector,
    orderDaysOfAdtv,
    rules
  };
}

// --- Contagion Knowledge Graph & Grounded Gemini Intelligence Desk ---

function readCachedKeyPeopleBySymbol(): Record<string, CorporatePersonProfile[]> {
  const out: Record<string, CorporatePersonProfile[]> = {};
  try {
    if (!fs.existsSync(TICKER_INTEL_CACHE_PATH)) return out;
    const raw = JSON.parse(fs.readFileSync(TICKER_INTEL_CACHE_PATH, 'utf-8')) as {
      bundles?: Record<string, { keyPeople?: CorporatePersonProfile[] }>;
    };
    if (raw?.bundles) {
      for (const [sym, bundle] of Object.entries(raw.bundles)) {
        if (Array.isArray(bundle.keyPeople) && bundle.keyPeople.length > 0) {
          out[sym.toUpperCase()] = bundle.keyPeople;
        }
      }
    }
  } catch {
    // ignore missing cache
  }
  return out;
}

export async function buildContagionGraphServer(
  portfolio: IntelligencePortfolioInput,
  focusSymbol?: string
): Promise<ContagionGraphPayload> {
  const [riskPayload, ledger, fsPayload] = await Promise.all([
    computePortfolioFactorRiskServer(portfolio),
    getIntelligenceLearningState('5D'),
    analyzeFloorsheetAndOrderBook({ symbol: focusSymbol || undefined }).catch(() => null)
  ]);

  const peopleBySym = readCachedKeyPeopleBySymbol();
  const nodes: ContagionNode[] = [];
  const edges: ContagionEdge[] = [];
  const seenNodes = new Set<string>();
  const addNode = (node: ContagionNode) => {
    if (seenNodes.has(node.id)) return;
    seenNodes.add(node.id);
    nodes.push(node);
  };

  const portId = 'PORTFOLIO_ROOT';
  addNode({
    id: portId,
    label: portfolio.name || 'Active Portfolio',
    nodeType: 'PORTFOLIO',
    weightOrScore: 100,
    sentiment: riskPayload.var95DailyPct > 3.5 ? 'RISK' : 'POSITIVE',
    subtitle: `NAV रू ${Math.round(riskPayload.totalPortfolioValueNpr).toLocaleString('en-US')} · Beta ${riskPayload.portfolioBetaToNepse}`
  });

  const macroId = 'MACRO_NRB';
  addNode({
    id: macroId,
    label: `NRB Liquidity (${ledger.macroTelemetry.stance})`,
    nodeType: 'MACRO',
    weightOrScore: ledger.systemicStressScore,
    sentiment:
      ledger.macroTelemetry.stance === 'TIGHTENING'
        ? 'RISK'
        : ledger.macroTelemetry.stance === 'ACCOMMODATIVE'
        ? 'POSITIVE'
        : 'NEUTRAL',
    subtitle: `20D Vol ${ledger.macroTelemetry.realizedMarketVol20dPct}% · Breadth ${Math.round(ledger.macroTelemetry.marketBreadthRatio * 100)}%`
  });

  // Top Sectors
  for (const sec of riskPayload.sectorAllocations.slice(0, 5)) {
    const secId = `SECTOR_${sec.sector}`;
    addNode({
      id: secId,
      label: sec.sector,
      nodeType: 'SECTOR',
      weightOrScore: sec.weightPct,
      sentiment: sec.riskSharePct > 45 ? 'RISK' : 'NEUTRAL',
      subtitle: `${sec.weightPct}% Weight · ${sec.riskSharePct}% Risk Share`
    });
    edges.push({
      source: portId,
      target: secId,
      edgeType: 'HOLDING',
      label: `${sec.weightPct}%`,
      strength: clamp(sec.weightPct / 100, 0.2, 1)
    });
    edges.push({
      source: macroId,
      target: secId,
      edgeType: 'MACRO_CHANNEL',
      label: `Beta ${sec.avgBeta}`,
      strength: clamp(sec.avgBeta / 2, 0.2, 1)
    });
  }

  // Top Stocks + Interlocks + Brokers
  const topStocks = riskPayload.positionRisks.slice(0, 8);
  const pathways: ContagionGraphPayload['keyContagionPathways'] = [];

  for (const pos of topStocks) {
    const stId = `STOCK_${pos.symbol}`;
    addNode({
      id: stId,
      label: pos.symbol,
      nodeType: 'STOCK',
      weightOrScore: pos.weightPct,
      sentiment:
        pos.regimeId === 'BREAKDOWN' || pos.liquidityFlag === 'ILLIQUID'
          ? 'RISK'
          : pos.compositeConvictionPct >= 60
          ? 'POSITIVE'
          : 'NEUTRAL',
      subtitle: `${pos.weightPct}% · ${pos.regimeId} · ${pos.daysToLiquidate}d exit`
    });
    edges.push({
      source: `SECTOR_${pos.sector}`,
      target: stId,
      edgeType: 'HOLDING',
      label: `${pos.componentRiskPct}% Risk`,
      strength: clamp(pos.componentRiskPct / 50, 0.2, 1)
    });

    // Attach cached Director Interlocks if present
    const people = peopleBySym[pos.symbol] || [];
    for (const person of people.slice(0, 2)) {
      if (!person.interlockingCompanies || person.interlockingCompanies.length === 0) continue;
      const pId = `PERSON_${person.fullName.replace(/\s+/g, '_')}`;
      addNode({
        id: pId,
        label: person.fullName,
        nodeType: 'PERSON',
        weightOrScore: person.interlockingCompanies.length,
        sentiment: 'NEUTRAL',
        subtitle: `${person.roleTitle} (${person.interlockingCompanies.length} links)`
      });
      edges.push({
        source: stId,
        target: pId,
        edgeType: 'DIRECTOR_INTERLOCK',
        label: person.roleTitle,
        strength: 0.7
      });
      for (const link of person.interlockingCompanies.slice(0, 2)) {
        const linkedId = `STOCK_${link.symbol.toUpperCase()}`;
        if (seenNodes.has(linkedId) && linkedId !== stId) {
          edges.push({
            source: pId,
            target: linkedId,
            edgeType: 'DIRECTOR_INTERLOCK',
            label: link.role,
            strength: 0.65
          });
          pathways.push({
            title: `Governance Interlock: ${pos.symbol} ↔ ${link.symbol.toUpperCase()}`,
            severity: 'MODERATE',
            chain: [pos.symbol, person.fullName, link.symbol.toUpperCase()],
            explanation: `${person.fullName} bridges board/promoter oversight between ${pos.symbol} and ${link.symbol.toUpperCase()}.`
          });
        }
      }
    }
  }

  // Hidden correlation edges
  for (const corr of riskPayload.hiddenCorrelations.slice(0, 4)) {
    edges.push({
      source: `STOCK_${corr.symbolA}`,
      target: `STOCK_${corr.symbolB}`,
      edgeType: 'CORRELATION',
      label: `ρ=${corr.correlation}`,
      strength: Math.abs(corr.correlation)
    });
    pathways.push({
      title: `Tail Correlation Cluster (${corr.symbolA} / ${corr.symbolB})`,
      severity: Math.abs(corr.correlation) >= 0.72 ? 'HIGH' : 'MODERATE',
      chain: [corr.symbolA, `ρ = ${corr.correlation}`, corr.symbolB],
      explanation: `${corr.warningNote} Combined portfolio weight: ${corr.combinedWeightPct}%.`
    });
  }

  // Top Alpha Brokers linked to top accumulated symbols
  for (const br of ledger.brokerAlphaLeaderboard.slice(0, 4)) {
    const brId = `BROKER_${br.brokerNo}`;
    addNode({
      id: brId,
      label: `Broker #${br.brokerNo}`,
      nodeType: 'BROKER',
      weightOrScore: br.consistencyScore,
      sentiment: br.avgPost5dReturnPct >= 0 ? 'POSITIVE' : 'RISK',
      subtitle: `${br.hitRatePct}% Hit · ${br.avgPost5dReturnPct >= 0 ? '+' : ''}${br.avgPost5dReturnPct}% 5D`
    });
    for (const sym of br.topAccumulatedTickers) {
      const targetId = `STOCK_${sym}`;
      if (seenNodes.has(targetId)) {
        edges.push({
          source: brId,
          target: targetId,
          edgeType: 'BROKER_SYNDICATE',
          label: `Accumulating`,
          strength: 0.75
        });
      }
    }
  }

  if (fsPayload && fsPayload.topDistributors.length > 0 && focusSymbol) {
    const topDist = fsPayload.topDistributors[0];
    pathways.push({
      title: `Active Floorsheet Supply Watch on ${focusSymbol}`,
      severity: 'MODERATE',
      chain: [`Broker #${topDist.brokerNo}`, `${topDist.streakDays}d Dist`, focusSymbol],
      explanation: `Broker #${topDist.brokerNo} (${topDist.brokerName}) shows ${topDist.streakDays}-session net distribution totaling रू ${(Math.abs(topDist.streakNetAmount) / 10_000_000).toFixed(2)} Cr.`
    });
  }

  return {
    asOfDate: riskPayload.asOfDate,
    focusSymbol: focusSymbol || topStocks[0]?.symbol || null,
    nodes,
    edges,
    keyContagionPathways: pathways.slice(0, 8)
  };
}

export async function queryIntelligenceBrainServer(params: {
  query: string;
  portfolio: IntelligencePortfolioInput;
  focusSymbol?: string;
}): Promise<IntelligenceBrainQueryResponse> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const [ledger, riskPayload, contagion] = await Promise.all([
    getIntelligenceLearningState('5D'),
    computePortfolioFactorRiskServer(params.portfolio),
    buildContagionGraphServer(params.portfolio, params.focusSymbol)
  ]);

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

  const factorLine = ledger.factorMetrics
    .map(
      (f) =>
        `${f.label}: weight ${f.calibratedWeightPct}% (IC ${f.meanIC}, Hit ${f.hitRatePct}%, Brier ${f.brierScore})`
    )
    .join('; ');

  const posLine = riskPayload.positionRisks
    .slice(0, 10)
    .map(
      (p) =>
        `${p.symbol} (${p.sector}): ${p.weightPct}% wt, MCTR ${p.mctrPct}%, RiskShare ${p.componentRiskPct}%, Beta ${p.betaToNepse}, Regime ${p.regimeId}, ${p.daysToLiquidate}d exit`
    )
    .join(' | ');

  const brokerLine = ledger.brokerAlphaLeaderboard
    .slice(0, 5)
    .map(
      (b) =>
        `B#${b.brokerNo} (${b.hitRatePct}% 5D hit, avg +${b.avgPost5dReturnPct}%, tickers: ${b.topAccumulatedTickers.join('/')})`
    )
    .join('; ');

  const pathwaysLine = contagion.keyContagionPathways
    .map((k) => `[${k.severity}] ${k.title}: ${k.explanation}`)
    .join(' | ');

  const prompt = `You are the Chief Intelligence Strategist of the NEPSE Market Intelligence Core (Nepal Stock Exchange).
Analyze the user's institutional query strictly grounded in the live calibrated learning ledger, portfolio factor risk, floorsheet broker alpha, and contagion pathways below.

USER QUERY: "${params.query}"
${params.focusSymbol ? `FOCUS SYMBOL: ${params.focusSymbol}` : ''}

LIVE CALIBRATION LEDGER (${ledger.asOfDate}):
- Systemic Stress: ${ledger.systemicStressLevel} (${ledger.systemicStressScore}/100) | NRB Macro Stance: ${ledger.macroTelemetry.stance}
- NEPSE Index: ${ledger.macroTelemetry.nepseIndex} (${ledger.macroTelemetry.nepseChangePercent >= 0 ? '+' : ''}${ledger.macroTelemetry.nepseChangePercent}%) | 20D Index Vol: ${ledger.macroTelemetry.realizedMarketVol20dPct}% | Breadth: ${Math.round(ledger.macroTelemetry.marketBreadthRatio * 100)}%
- Calibrated Factor Weights (Cycle #${ledger.totalCyclesRun}, Overall Regime Brier ${ledger.overallRegimeBrier}, Hit Rate ${ledger.overallDirectionalHitRatePct}%): ${factorLine}
- Top Predictive Alpha Brokers: ${brokerLine || 'Calibrating'}

ACTIVE PORTFOLIO RISK TELEMETRY:
- Total NAV: NPR ${riskPayload.totalPortfolioValueNpr.toLocaleString('en-US')} | Annual Vol: ${riskPayload.totalAnnualVolPct}% | Portfolio Beta: ${riskPayload.portfolioBetaToNepse} | Daily 95% VaR: NPR ${riskPayload.var95DailyNpr.toLocaleString('en-US')} (${riskPayload.var95DailyPct}%) | 90% Liquidation Horizon: ${riskPayload.daysToLiquidate90Pct} days
- Positions: ${posLine || 'Cash-only / no equity holdings'}
- Detected Contagion & Correlation Pathways: ${pathwaysLine || 'No critical interlocks triggered'}

Provide a concise, high-conviction, mathematically grounded institutional response referencing exact NEPSE numbers, broker IDs, and NRB macro drivers above.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: 'Executive synthesis answering the user query with exact NEPSE telemetry.'
          },
          confidenceScore: {
            type: Type.NUMBER,
            description: 'Model confidence between 0 and 100 grounded in data completeness.'
          },
          regimeContext: {
            type: Type.STRING,
            description: 'Current market regime and NRB macro liquidity posture.'
          },
          calibrationNote: {
            type: Type.STRING,
            description: 'How current self-calibrated factor weights influence this conclusion.'
          },
          contagionFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                pathway: { type: Type.STRING },
                severity: { type: Type.STRING, enum: ['LOW', 'MODERATE', 'HIGH'] },
                evidence: { type: Type.STRING }
              }
            }
          },
          riskRecommendations: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          referencedSymbols: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        }
      }
    }
  });

  const text = (response.text ?? '{}').trim();
  let parsed: any = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) parsed = JSON.parse(match[0]);
  }

  return {
    summary: String(parsed?.summary || text || 'Synthesis complete.'),
    confidenceScore: clamp(Number(parsed?.confidenceScore || 78), 10, 99),
    regimeContext: String(parsed?.regimeContext || ledger.macroTelemetry.summaryNote),
    calibrationNote: String(parsed?.calibrationNote || 'Grounded in latest empirical walk-forward calibration cycle.'),
    contagionFindings: Array.isArray(parsed?.contagionFindings)
      ? parsed.contagionFindings.slice(0, 6).map((c: any) => ({
          pathway: String(c.pathway || 'Cross-Market Link'),
          severity: c.severity === 'HIGH' || c.severity === 'MODERATE' ? c.severity : 'LOW',
          evidence: String(c.evidence || '')
        }))
      : [],
    riskRecommendations: Array.isArray(parsed?.riskRecommendations)
      ? parsed.riskRecommendations.slice(0, 6).map((r: unknown) => String(r))
      : [],
    referencedSymbols: Array.isArray(parsed?.referencedSymbols)
      ? parsed.referencedSymbols.slice(0, 12).map((s: unknown) => String(s).toUpperCase())
      : []
  };
}
