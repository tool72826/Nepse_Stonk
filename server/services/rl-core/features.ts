/**
 * RL CORE — FEATURES & DISCRETIZER
 * ------------------------------------------------------------------
 * Point-in-time state construction for the portfolio MDP. Every value
 * at decision day t is computed strictly from bars dated <= t — the
 * same causality discipline the honest validation engine applies.
 *
 * Six features, deliberately few and economically interpretable:
 *   marketMom20   20d equal-weight momentum of the eligible universe
 *   marketVol20   20d annualized equal-weight return volatility
 *   breadth       fraction of eligible symbols above their SMA20
 *   leaderMom10   10d momentum of the top-quartile 20d momentum leaders
 *   turnoverTrend aggregate turnover vs trailing 20d mean
 *   exposure      the agent's own invested fraction (endogenous)
 *
 * The discretizer freezes its only data-fit threshold (vol20 median)
 * on the TRAIN window only; test-period states are bucketed with
 * train-era statistics, never test-era ones.
 */

import type { RlMarketData, RlDailyBar } from './bars.ts';
import type {
  RlDiscretizerSpec,
  RlPortfolioConfig,
  RlStateBuckets,
  RlWeightingSchemeId
} from '../../../src/types/rlCore.ts';

export const ANNUAL_TRADING_DAYS = 240;
/** Decision cadence: one RL step = 2 trading sessions (decide t, execute t+1 close, accrue t+1 -> t+2). */
export const OBSERVATIONS_PER_YEAR = ANNUAL_TRADING_DAYS / 2;

export interface RlUniverseMember {
  symbol: string;
  price: number;
  turnover20: number;
  mom20Pct: number;
  mom10Pct: number;
  vol20AnnPct: number;
  sma20: number;
}

export interface RlDayFeatures {
  dateIdx: number;
  date: string;
  valid: boolean;
  raw: {
    marketMom20Pct: number;
    marketVol20AnnPct: number;
    breadthFrac: number;
    leaderMom10Pct: number;
    turnoverTrendRatio: number;
  };
  /** Top-K by 20d ADTV, survivorship-aware (only symbols with data <= t). */
  universe: RlUniverseMember[];
}

interface SymbolRollingState {
  bars: Array<{ dateIdx: number; bar: RlDailyBar }>;
  cursor: number;
  closeWindow: number[]; // last 21 closes
  retWindow: number[]; // last 20 daily returns
  sma20: number;
  turnover20: number;
  mom20Pct: number;
  mom10Pct: number;
  vol20AnnPct: number;
  barsCount: number;
  lastClose: number;
}

/**
 * Rolling per-symbol analytics + daily market features in one causal pass.
 * Complexity O(total bars); a 15-year / ~600k-row panel computes in well
 * under a second.
 */
export function buildRlFeatureSeries(
  market: RlMarketData,
  config: RlPortfolioConfig
): RlDayFeatures[] {
  const states = new Map<string, SymbolRollingState>();
  for (const [symbol, series] of market.seriesBySymbol) {
    states.set(symbol, {
      bars: series,
      cursor: 0,
      closeWindow: [],
      retWindow: [],
      sma20: 0,
      turnover20: 0,
      mom20Pct: 0,
      mom10Pct: 0,
      vol20AnnPct: 0,
      barsCount: 0,
      lastClose: 0
    });
  }

  const advanceTo = (st: SymbolRollingState, dateIdx: number): void => {
    while (st.cursor < st.bars.length && st.bars[st.cursor].dateIdx <= dateIdx) {
      const bar = st.bars[st.cursor].bar;
      if (bar.close > 0 && bar.volume > 0) {
        if (st.lastClose > 0) st.retWindow.push(bar.close / st.lastClose - 1);
        st.closeWindow.push(bar.close);
        if (st.closeWindow.length > 21) st.closeWindow.shift();
        if (st.retWindow.length > 20) st.retWindow.shift();
        st.barsCount++;
      }
      st.lastClose = bar.close;
      st.cursor++;
    }
    const n = st.closeWindow.length;
    st.sma20 = n >= 20 ? st.closeWindow.slice(-20).reduce((a, b) => a + b, 0) / 20 : 0;
    // Trailing 20d mean turnover (bars only, sparse-friendly via scan window).
    const tStart = Math.max(0, st.cursor - 20);
    let tSum = 0;
    let tCount = 0;
    for (let i = st.cursor - 1; i >= tStart; i--) {
      tSum += st.bars[i].bar.turnover;
      tCount++;
    }
    st.turnover20 = tCount > 0 ? tSum / tCount : 0;
    if (n >= 21) {
      st.mom20Pct = (st.closeWindow[n - 1] / st.closeWindow[n - 21] - 1) * 100;
    }
    if (n >= 11) {
      st.mom10Pct = (st.closeWindow[n - 1] / st.closeWindow[n - 11] - 1) * 100;
    }
    if (st.retWindow.length >= 10) {
      const rs = st.retWindow.slice(-20);
      const mean = rs.reduce((a, b) => a + b, 0) / rs.length;
      const varr = rs.reduce((a, r) => a + (r - mean) ** 2, 0) / Math.max(1, rs.length - 1);
      st.vol20AnnPct = Math.sqrt(varr * ANNUAL_TRADING_DAYS) * 100;
    }
  };

  const out: RlDayFeatures[] = [];
  let prevMarketRet: number | null = null;
  const marketRetWindow: number[] = [];
  const aggregateTurnoverWindow: number[] = [];
  // Fixed symbol iteration order (sorted): floating-point sums are
  // non-associative, so any other order would break reproducibility.
  const sortedSymbols = [...states.keys()].sort();

  for (let dateIdx = 0; dateIdx < market.dates.length; dateIdx++) {
    // Advance every symbol's rolling state to this session.
    for (const st of states.values()) advanceTo(st, dateIdx);

    const eligible: Array<{ symbol: string; st: SymbolRollingState }> = [];
    let aggregateTurnover = 0;
    for (const symbol of sortedSymbols) {
      const st = states.get(symbol);
      if (!st) continue;
      const bar = market.symbolAt(symbol, dateIdx);
      if (bar) aggregateTurnover += bar.turnover;
      if (
        st.barsCount >= config.minHistoryBars &&
        st.lastClose >= config.minPriceNpr &&
        st.turnover20 > 0
      ) {
        eligible.push({ symbol, st });
      }
    }

    // Equal-weight market return over symbols that traded today.
    let retSum = 0;
    let retCount = 0;
    for (const { st } of eligible) {
      const idx = st.cursor - 1;
      if (idx >= 1 && st.bars[idx].bar.close > 0 && st.bars[idx - 1].bar.close > 0) {
        retSum += st.bars[idx].bar.close / st.bars[idx - 1].bar.close - 1;
        retCount++;
      }
    }
    const marketRet = retCount > 0 ? retSum / retCount : prevMarketRet;
    if (marketRet !== null && Number.isFinite(marketRet)) {
      marketRetWindow.push(marketRet);
      if (marketRetWindow.length > 20) marketRetWindow.shift();
    }
    aggregateTurnoverWindow.push(aggregateTurnover);
    if (aggregateTurnoverWindow.length > 21) aggregateTurnoverWindow.shift();
    prevMarketRet = marketRet ?? null;

    const universe: RlUniverseMember[] = eligible
      .map(({ symbol, st }) => ({
        symbol,
        price: st.lastClose,
        turnover20: st.turnover20,
        mom20Pct: st.mom20Pct,
        mom10Pct: st.mom10Pct,
        vol20AnnPct: st.vol20AnnPct,
        sma20: st.sma20
      }))
      .sort((a, b) => {
        if (b.turnover20 !== a.turnover20) return b.turnover20 - a.turnover20;
        return a.symbol.localeCompare(b.symbol); // deterministic tie-break
      })
      .slice(0, config.universeSize);

    const valid = universe.length >= 3 && marketRetWindow.length >= 20;

    // Raw features.
    let marketMom20Pct = 0;
    const momVals: number[] = [];
    for (const { st } of eligible) {
      if (st.closeWindow.length >= 21) momVals.push(st.mom20Pct);
    }
    if (momVals.length > 0) marketMom20Pct = momVals.reduce((a, b) => a + b, 0) / momVals.length;

    const mRet = marketRetWindow.slice(-20);
    const mMean = mRet.reduce((a, b) => a + b, 0) / Math.max(1, mRet.length);
    const mVar =
      mRet.length > 1
        ? mRet.reduce((a, r) => a + (r - mMean) ** 2, 0) / (mRet.length - 1)
        : 0;
    const marketVol20AnnPct = Math.sqrt(mVar * ANNUAL_TRADING_DAYS) * 100;

    const eligibleStates = eligible.map(({ st }) => st);
    const aboveSma = eligibleStates.filter(
      (st) => st.sma20 > 0 && st.lastClose > st.sma20
    ).length;
    const breadthFrac = eligibleStates.length > 0 ? aboveSma / eligibleStates.length : 0.5;

    // Leader momentum: top-quartile 20d momentum names, mean 10d return.
    const sortedByMom = [...eligibleStates].sort((a, b) => b.mom20Pct - a.mom20Pct);
    const leaderCount = Math.max(3, Math.ceil(sortedByMom.length * 0.25));
    const leaders = sortedByMom.slice(0, leaderCount);
    const leaderMom10Pct =
      leaders.length > 0
        ? leaders.reduce((a, st) => a + st.mom10Pct, 0) / leaders.length
        : 0;

    const tWindow = aggregateTurnoverWindow.slice(0, -1); // trailing 20d, excluding today
    const tMean = tWindow.length > 0 ? tWindow.reduce((a, b) => a + b, 0) / tWindow.length : 0;
    const turnoverTrendRatio = tMean > 0 ? aggregateTurnover / tMean : 1;

    out.push({
      dateIdx,
      date: market.dates[dateIdx],
      valid,
      raw: {
        marketMom20Pct: Math.round(marketMom20Pct * 100) / 100,
        marketVol20AnnPct: Math.round(marketVol20AnnPct * 100) / 100,
        breadthFrac: Math.round(breadthFrac * 10000) / 10000,
        leaderMom10Pct: Math.round(leaderMom10Pct * 100) / 100,
        turnoverTrendRatio: Math.round(turnoverTrendRatio * 1000) / 1000
      },
      universe
    });
  }

  return out;
}

/* ------------------------------------------------------------------ */
/* Discretizer                                                          */
/* ------------------------------------------------------------------ */

export const RL_STATE_FEATURES = [
  'marketMom20',
  'marketVol20',
  'breadth',
  'leaderMom10',
  'turnoverTrend',
  'exposure'
] as const;

export interface RlDiscretizer {
  spec: RlDiscretizerSpec;
  bucketize(day: RlDayFeatures, exposureFrac: number): { buckets: RlStateBuckets; stateKey: string };
  statesPossible(): number;
}

const TURNOVER_TREND_THRESHOLD = 0.9;
const MOM_BAND = 3.0; // +/- 3% over 20d
const BREADTH_LOW = 0.4;
const BREADTH_HIGH = 0.6;
const EXPOSURE_LOW = 0.35;
const EXPOSURE_HIGH = 0.7;

/** Fit the single data-calibrated threshold on the train window, then freeze. */
export function fitRlDiscretizer(trainFeatures: RlDayFeatures[]): RlDiscretizer {
  const vols = trainFeatures
    .filter((d) => d.valid)
    .map((d) => d.raw.marketVol20AnnPct)
    .sort((a, b) => a - b);
  const volMedian = vols.length > 0 ? vols[Math.floor(vols.length / 2)] : 30;
  return discretizerFromSpec({
    vol20MedianAnnPct: Math.round(volMedian * 100) / 100,
    turnoverTrendRatioThreshold: TURNOVER_TREND_THRESHOLD,
    legend: []
  });
}

/** Rebuild a frozen discretizer from an artifact's persisted spec. */
export function discretizerFromSpec(spec: RlDiscretizerSpec): RlDiscretizer {
  const volMedian = Number.isFinite(spec.vol20MedianAnnPct) ? spec.vol20MedianAnnPct : 30;
  const trendThreshold = Number.isFinite(spec.turnoverTrendRatioThreshold)
    ? spec.turnoverTrendRatioThreshold
    : TURNOVER_TREND_THRESHOLD;
  const legend: Array<{ feature: string; buckets: string[] }> =
    spec.legend && spec.legend.length > 0
      ? spec.legend
      : [
          { feature: 'marketMom20', buckets: [`Down (<-${MOM_BAND}%)`, `Flat (±${MOM_BAND}%)`, `Up (>+${MOM_BAND}%)`] },
          { feature: 'marketVol20', buckets: [`Low (< ${volMedian}% ann.)`, `High (>= ${volMedian}% ann.)`] },
          { feature: 'breadth', buckets: [`Weak (<${BREADTH_LOW * 100}%)`, `Mixed (${BREADTH_LOW * 100}-${BREADTH_HIGH * 100}%)`, `Strong (>${BREADTH_HIGH * 100}%)`] },
          { feature: 'leaderMom10', buckets: ['Negative', 'Positive'] },
          { feature: 'turnoverTrend', buckets: [`Drying (<${trendThreshold}x)`, `Rising (>=${trendThreshold}x)`] },
          { feature: 'exposure', buckets: [`Cash-heavy (<${EXPOSURE_LOW * 100}%)`, `Mid (${EXPOSURE_LOW * 100}-${EXPOSURE_HIGH * 100}%)`, `Invested (>${EXPOSURE_HIGH * 100}%)`] }
        ];
  const frozen: RlDiscretizerSpec = {
    vol20MedianAnnPct: volMedian,
    turnoverTrendRatioThreshold: trendThreshold,
    legend
  };

  const bucketize = (
    day: RlDayFeatures,
    exposureFrac: number
  ): { buckets: RlStateBuckets; stateKey: string } => {
    const buckets: RlStateBuckets = {
      marketMom20: day.raw.marketMom20Pct <= -MOM_BAND ? 0 : day.raw.marketMom20Pct >= MOM_BAND ? 2 : 1,
      marketVol20: day.raw.marketVol20AnnPct < frozen.vol20MedianAnnPct ? 0 : 1,
      breadth: day.raw.breadthFrac < BREADTH_LOW ? 0 : day.raw.breadthFrac > BREADTH_HIGH ? 2 : 1,
      leaderMom10: day.raw.leaderMom10Pct < 0 ? 0 : 1,
      turnoverTrend:
        day.raw.turnoverTrendRatio < frozen.turnoverTrendRatioThreshold ? 0 : 1,
      exposure: exposureFrac < EXPOSURE_LOW ? 0 : exposureFrac >= EXPOSURE_HIGH ? 2 : 1
    };
    // Exposure is diagnostic-only: the state key is a pure function of
    // market features, structurally preventing self-oscillating policies.
    const stateKey = `${buckets.marketMom20}${buckets.marketVol20}${buckets.breadth}${buckets.leaderMom10}${buckets.turnoverTrend}`;
    return { buckets, stateKey };
  };

  return {
    spec: frozen,
    bucketize,
    statesPossible: () => 3 * 2 * 3 * 2 * 2 // 72 market-feature states (exposure diagnostic-only)
  };
}

/* ------------------------------------------------------------------ */
/* Action space -> target weights                                       */
/* ------------------------------------------------------------------ */

export interface RlActionDefinition {
  actionId: number;
  scheme: RlWeightingSchemeId;
  exposureFrac: number;
  label: string;
}

export function buildRlActionSpace(config: RlPortfolioConfig): RlActionDefinition[] {
  const actions: RlActionDefinition[] = [];
  const schemeLabels: Record<RlWeightingSchemeId, string> = {
    EQUAL: 'Equal Weight',
    MOMENTUM: 'Momentum Tilt',
    LOW_VOL: 'Low Volatility Tilt'
  };
  config.weightingSchemes.forEach((scheme) => {
    config.exposureTiers.forEach((exposure) => {
      const pct = Math.round(exposure * 100);
      actions.push({
        actionId: actions.length,
        scheme,
        exposureFrac: exposure,
        label: `${pct}% Invested · ${schemeLabels[scheme]}`
      });
    });
  });
  return actions;
}

/** Map an action to target weights over the day's universe (sum <= 1, remainder cash). */
export function targetWeightsForAction(
  action: RlActionDefinition,
  universe: RlUniverseMember[]
): Array<{ symbol: string; weight: number }> {
  const n = universe.length;
  if (n === 0 || action.exposureFrac <= 0) return [];

  let scores: number[];
  if (action.scheme === 'MOMENTUM') {
    scores = universe.map((u) => Math.max(0.02, 1 + u.mom20Pct / 100));
  } else if (action.scheme === 'LOW_VOL') {
    scores = universe.map((u) => 1 / (Math.max(1, u.vol20AnnPct) / 100 + 0.01));
  } else {
    scores = universe.map(() => 1);
  }
  const scoreSum = scores.reduce((a, b) => a + b, 0);
  if (!(scoreSum > 0)) return [];

  return universe.map((u, i) => ({
    symbol: u.symbol,
    weight: (action.exposureFrac * scores[i]) / scoreSum
  }));
}
