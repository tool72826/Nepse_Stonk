/**
 * RL CORE — PORTFOLIO ENVIRONMENT
 * ------------------------------------------------------------------
 * The NEPSE long-only portfolio allocation MDP.
 *
 * TIMELINE (the honest part):
 *   step t (end of session t): the agent observes state s_t built ONLY
 *   from bars dated <= t, and picks action a_t = (exposure, scheme).
 *   The rebalance EXECUTES at the closing price of session t+1 (you
 *   cannot trade at a close you have not seen), paying date-aware NEPSE
 *   commission + SEBON + DP fees and CGT on realized gains (with
 *   per-symbol average cost basis and oldest-tranche holding period).
 *   The new weights then accrue the close(t+1) -> close(t+2) return.
 *   The next decision point is t+2. One RL step = 2 NEPSE sessions.
 *
 * REWARD: log NAV growth over the step, minus a drawdown penalty
 *   lambda * deepening(drawdown). Costs live inside the NAV, so the
 *   agent literally pays for its own turnover — no free churn.
 *
 * PORTFOLIO MECHANICS: integer shares, no shorting, no leverage,
 * suspended symbols carried at last known price, dust trades skipped
 * (below one share or the minimum-commission threshold).
 */

import type { RlMarketData } from './bars.ts';
import {
  type RlDayFeatures,
  type RlDiscretizer,
  type RlActionDefinition,
  targetWeightsForAction
} from './features.ts';
import { computeDateAwareNepseCost } from '../honestValidationEngine.ts';
import type { RlPortfolioConfig } from '../../../src/types/rlCore.ts';

/** Skip rebalance legs whose notional is below this (dust guard ~ min commission territory). */
const DUST_TRADE_NPR = 60;

interface HoldingState {
  qty: number;
  avgCostNpr: number;
  /** Date index of the oldest tranche currently held (CGT long/short classification). */
  firstBuyDateIdx: number;
}

export interface RlStepRecord {
  decisionDate: string;
  execDate: string;
  actionId: number;
  actionLabel: string;
  reward: number;
  navBeforeFees: number;
  navAfter: number;
  investedPct: number;
  turnoverNpr: number;
  feesNpr: number;
  cgtNpr: number;
  stateKey: string;
}

export class NepsePortfolioRlEnv {
  private readonly market: RlMarketData;
  private readonly features: RlDayFeatures[];
  private readonly discretizer: RlDiscretizer;
  private readonly actions: RlActionDefinition[];
  private readonly config: RlPortfolioConfig;

  private cursor = 0;
  private endIdx = 0;
  private cash = 0;
  private holdings = new Map<string, HoldingState>();
  private peakNav = 0;
  private nav = 0;
  private ddFrac = 0;
  private lastPriceBySymbol = new Map<string, number>();
  /** Decision steps since the last executed rebalance (cooldown governor). */
  private stepsSinceRebalance = Number.MAX_SAFE_INTEGER;

  public readonly stepRecords: RlStepRecord[] = [];

  constructor(params: {
    market: RlMarketData;
    features: RlDayFeatures[];
    discretizer: RlDiscretizer;
    actions: RlActionDefinition[];
    config: RlPortfolioConfig;
  }) {
    this.market = params.market;
    this.features = params.features;
    this.discretizer = params.discretizer;
    this.actions = params.actions;
    this.config = params.config;
  }

  /** First decision index with a valid state inside [startIdx, endIdx]. */
  private firstValidIdx(startIdx: number): number {
    for (let i = startIdx; i < this.features.length; i++) {
      if (this.features[i].valid) return i;
    }
    return -1;
  }

  reset(startIdx: number, endIdx: number): string | null {
    const firstIdx = this.firstValidIdx(startIdx);
    if (firstIdx < 0 || firstIdx + 2 > endIdx) {
      throw new Error(
        `RL window too short: no two consecutive valid decision days in [${startIdx}, ${endIdx}].`
      );
    }
    this.cursor = firstIdx;
    this.endIdx = endIdx;
    this.cash = this.config.initialCapitalNpr;
    this.holdings = new Map();
    this.peakNav = this.cash;
    this.nav = this.cash;
    this.ddFrac = 0;
    this.stepRecords.length = 0;
    this.lastPriceBySymbol = new Map();
    this.stepsSinceRebalance = Number.MAX_SAFE_INTEGER;
    return this.buildStateKey(this.cursor);
  }

  private priceAt(symbol: string, dateIdx: number): number {
    const bar = this.market.symbolAt(symbol, dateIdx);
    if (bar && bar.close > 0) {
      this.lastPriceBySymbol.set(symbol, bar.close);
      return bar.close;
    }
    return this.lastPriceBySymbol.get(symbol) ?? 0;
  }

  private investedValue(dateIdx: number): number {
    let v = 0;
    for (const [symbol, h] of this.holdings) {
      if (h.qty > 0) v += h.qty * this.priceAt(symbol, dateIdx);
    }
    return v;
  }

  private navAt(dateIdx: number): number {
    return this.cash + this.investedValue(dateIdx);
  }

  buildStateKey(dateIdx: number): string | null {
    const day = this.features[dateIdx];
    if (!day || !day.valid) return null;
    const exposureFrac = this.nav > 0 ? this.investedValue(dateIdx) / this.nav : 0;
    return this.discretizer.bucketize(day, exposureFrac).stateKey;
  }

  isDone(): boolean {
    return this.cursor + 2 > this.endIdx;
  }

  get currentNav(): number {
    return this.nav;
  }

  get currentDateIdx(): number {
    return this.cursor;
  }

  /**
   * One MDP step. Executes the action chosen at the current decision day,
   * settles at t+1 close, accrues to t+2 close, and moves the decision
   * cursor to t+2.
   */
  step(actionId: number): { stateKey: string | null; reward: number; done: boolean } {
    if (this.isDone()) {
      return { stateKey: null, reward: 0, done: true };
    }
    const t = this.cursor;
    const execIdx = t + 1;
    const holdEndIdx = t + 2;
    const action = this.actions[actionId];
    if (!action) {
      throw new Error(`Unknown actionId ${actionId} (action space size ${this.actions.length}).`);
    }
    const day = this.features[t];
    const stateKeyBefore = this.buildStateKey(t) ?? '';

    // ---- 1. Mark NAV at execution close (pre-trade). ----
    const navExec = this.navAt(execIdx);

    // ---- 2. Rebalance to target weights at exec close. ----
    const targets = targetWeightsForAction(action, day.universe);
    const targetBySymbol = new Map(targets.map((w) => [w.symbol, w.weight]));

    // No-trade band: total weight drift below the band skips the rebalance.
    // This is the anti-churn governor — switching schemes or tiers inside
    // the band costs nothing and trades nothing.
    let totalDrift = 0;
    const symbolsForDrift = new Set<string>([...targetBySymbol.keys(), ...this.holdings.keys()]);
    for (const symbol of symbolsForDrift) {
      const price = this.priceAt(symbol, execIdx);
      const currentValue = price > 0 ? (this.holdings.get(symbol)?.qty ?? 0) * price : 0;
      const targetValue = (targetBySymbol.get(symbol) ?? 0) * navExec;
      totalDrift += Math.abs(targetValue - currentValue);
    }
    const bandFrac = Math.max(0, this.config.rebalanceBandPct) / 100;
    const cooldown = Math.max(0, Math.floor(this.config.minRebalanceIntervalSteps));
    const skipRebalance =
      (bandFrac > 0 && navExec > 0 && totalDrift < bandFrac * navExec) ||
      this.stepsSinceRebalance < cooldown;

    const symbolsTouched = new Set<string>([...targetBySymbol.keys(), ...this.holdings.keys()]);
    let turnoverNpr = 0;
    let feesNpr = 0;
    let cgtNpr = 0;
    const execDate = this.market.dates[execIdx];

    const sortedSymbols = [...symbolsTouched].sort(); // deterministic order
    for (const symbol of sortedSymbols) {
      if (skipRebalance) break; // hold the book inside the band
      const price = this.priceAt(symbol, execIdx);
      const h = this.holdings.get(symbol);
      const qty = h?.qty ?? 0;
      if (price <= 0) {
        continue; // never traded / suspended with no reference price: hold as-is
      }
      const currentValue = qty * price;
      const targetValue = (targetBySymbol.get(symbol) ?? 0) * navExec;
      const delta = targetValue - currentValue;

      if (delta > DUST_TRADE_NPR && delta >= price) {
        // BUY: integer shares, funded from cash.
        const shares = Math.floor(delta / price);
        if (shares > 0 && this.cash > DUST_TRADE_NPR) {
          const gross = shares * price;
          const cost = computeDateAwareNepseCost(
            gross,
            this.config.applyNepseFees,
            'BUY',
            execDate
          );
          const totalDebit = gross + cost.commissionAndFeesNpr;
          if (totalDebit <= this.cash) {
            this.cash -= totalDebit;
            const prevQty = qty;
            const prevAvg = h?.avgCostNpr ?? 0;
            const newQty = prevQty + shares;
            const newAvg = prevQty > 0 ? (prevQty * prevAvg + gross) / newQty : price;
            this.holdings.set(symbol, {
              qty: newQty,
              avgCostNpr: newAvg,
              firstBuyDateIdx: prevQty > 0 ? (h?.firstBuyDateIdx ?? execIdx) : execIdx
            });
            turnoverNpr += gross;
            feesNpr += cost.commissionAndFeesNpr;
          }
        }
      } else if (delta < -DUST_TRADE_NPR && qty > 0) {
        // SELL: integer shares toward target, CGT on realized P&L.
        const shares = Math.min(qty, Math.ceil(-delta / price));
        if (shares > 0) {
          const gross = shares * price;
          const avg = h?.avgCostNpr ?? price;
          const grossProfit = (price - avg) * shares;
          const holdingDays = Math.max(
            0,
            Math.round(
              (Date.parse(this.market.dates[execIdx]) - Date.parse(this.market.dates[h?.firstBuyDateIdx ?? execIdx])) /
                86_400_000
            )
          );
          const cost = computeDateAwareNepseCost(
            gross,
            this.config.applyNepseFees,
            'SELL',
            execDate,
            holdingDays,
            grossProfit
          );
          this.cash += gross - cost.commissionAndFeesNpr - cost.cgtNpr;
          const newQty = qty - shares;
          if (newQty > 0) {
            this.holdings.set(symbol, {
              qty: newQty,
              avgCostNpr: avg,
              firstBuyDateIdx: h?.firstBuyDateIdx ?? execIdx
            });
          } else {
            this.holdings.delete(symbol);
          }
          turnoverNpr += gross;
          feesNpr += cost.commissionAndFeesNpr;
          cgtNpr += cost.cgtNpr;
        }
      }
    }

    // ---- 3. Accrue one holding period: exec close -> next close. ----
    // Reward = log(navEnd / navExec): PRE-trade NAV as the base, so the
    // fee+CGT drag of this step's rebalance is charged to action a_t.
    // (Using the post-fee NAV as base would hide the cost of churn.)
    const navEnd = this.navAt(holdEndIdx);
    const grossLogReturn = navExec > 0 ? Math.log(navEnd / navExec) : 0;

    // ---- 4. Drawdown penalty on the deepening of the trough. ----
    if (navEnd > this.peakNav) this.peakNav = navEnd;
    const ddNew = this.peakNav > 0 ? Math.max(0, 1 - navEnd / this.peakNav) : 0;
    const ddDeepening = Math.max(0, ddNew - this.ddFrac);
    this.ddFrac = ddNew;

    const reward = grossLogReturn - this.config.drawdownPenaltyLambda * ddDeepening;

    this.nav = navEnd;
    this.cursor = holdEndIdx;
    this.stepsSinceRebalance = skipRebalance ? this.stepsSinceRebalance + 1 : 0;

    this.stepRecords.push({
      decisionDate: this.market.dates[t],
      execDate,
      actionId,
      actionLabel: action.label,
      reward,
      navBeforeFees: navExec,
      navAfter: navEnd,
      investedPct: navEnd > 0 ? (this.investedValue(holdEndIdx) / navEnd) * 100 : 0,
      turnoverNpr,
      feesNpr,
      cgtNpr,
      stateKey: stateKeyBefore
    });

    const nextKey = this.buildStateKey(this.cursor);
    return { stateKey: nextKey, reward, done: this.isDone() };
  }

  /** Equal-weight buy & hold benchmark over the same window + cost physics. */
  runEqualWeightBuyHoldBenchmark(startIdx: number, endIdx: number): {
    finalNav: number;
    initialNav: number;
    entryDate: string;
    entryIdx: number;
  } {
    const firstIdx = this.firstValidIdx(startIdx);
    if (firstIdx < 0) {
      return { finalNav: this.config.initialCapitalNpr, initialNav: this.config.initialCapitalNpr, entryDate: '', entryIdx: -1 };
    }
    const entryIdx = firstIdx + 1; // same execution lag as the agent
    const day = this.features[firstIdx];
    const universe = day.universe;
    if (universe.length === 0) {
      return { finalNav: this.config.initialCapitalNpr, initialNav: this.config.initialCapitalNpr, entryDate: this.market.dates[entryIdx] ?? '', entryIdx };
    }

    const entryDate = this.market.dates[entryIdx];
    const perSymbolBudget = this.config.initialCapitalNpr / universe.length;
    const benchHoldings = new Map<string, { qty: number; avgCost: number }>();
    let cash = this.config.initialCapitalNpr;

    for (const u of universe) {
      const price = this.priceAt(u.symbol, entryIdx);
      if (price <= 0) continue;
      const shares = Math.floor(perSymbolBudget / price);
      if (shares <= 0) continue;
      const gross = shares * price;
      const cost = computeDateAwareNepseCost(gross, this.config.applyNepseFees, 'BUY', entryDate);
      const debit = gross + cost.commissionAndFeesNpr;
      if (debit > cash) continue;
      cash -= debit;
      benchHoldings.set(u.symbol, { qty: shares, avgCost: price });
    }

    let nav = cash;
    for (const [symbol, h] of benchHoldings) {
      const price = this.priceAt(symbol, endIdx);
      nav += h.qty * price;
    }
    return { finalNav: nav, initialNav: this.config.initialCapitalNpr, entryDate, entryIdx };
  }
}
