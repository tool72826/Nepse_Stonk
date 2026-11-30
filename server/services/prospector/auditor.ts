/**
 * COVERAGE AUDITOR (Phase 1) — the kill-criteria judge.
 * ------------------------------------------------------------------
 * Phase 1's build-plan kill criteria, measured honestly from the
 * store, not from anyone's claims:
 *
 *   A. floorsheet history ≥ 2 years   (span of ingested trading days)
 *   B. parse coverage  ≥ 95%         (weighted valid/total rows)
 *
 * Plus health metrics the next phases will need: trading-day
 * completeness vs the era-aware calendar, broker-code coverage,
 * event corpus inventory, quarantine reasons, and (since the OHLCV
 * archive collector) daily-bar coverage and its two validation
 * tiers. Every number is computed from manifests and parsed files on
 * disk — the audit can be re-run by anyone and produce the same
 * verdict.
 */

import { daysBetween, TradingCalendar } from './calendar';
import { loadDayManifests, loadOhlcvDayManifests, readJson, readJsonl, parsedFloorsheetDates, parsedOhlcvDates, writeJson } from './store';
import { cachedHolidays } from './announcements';
import type { CorporateEvent } from '../engine-core/contracts';

export interface AuditReport {
  generatedAt: string;
  floorsheet: {
    daysIngested: number;
    archiveDaysAvailable: number | null;
    backfillProgress: number | null;
    firstDay: string | null;
    lastDay: string | null;
    historyYears: number | null;
    rowsValid: number;
    rowsTotal: number;
    parseCoverage: number;
    brokerCodeCoverage: number;
    brokerSampleDays: number;
    brokerSampleRows: number;
    expectedTradingDays: number;
    tradingDayCompleteness: number;
    worstDays: Array<{ date: string; coverage: number; rows: number; reasons?: Record<string, number> }>;
    topRejectReasons: Record<string, number>;
  };
  /** Daily OHLCV archive coverage (close-tier store, close-tier manifests). */
  ohlcv: {
    daysIngested: number;
    firstDay: string | null;
    lastDay: string | null;
    historyYears: number | null;
    rowsValid: number;
    rowsTotal: number;
    parseCoverage: number;
    strictValid: number;
    strictCoverage: number;
    symbolsSeen: number;
    expectedTradingDays: number;
    tradingDayCompleteness: number;
    topRejectReasons: Record<string, number>;
    strictDefectReasons: Record<string, number>;
    worstDays: Array<{ date: string; coverage: number; rows: number; reasons?: Record<string, number> }>;
  } | null;
  events: {
    total: number;
    byType: Record<string, number>;
    bySymbolCount: number;
    quarantineReasons: Record<string, number>;
  } | null;
  killCriteria: {
    historyYears: number | null;
    parseCoverage: number;
    historyThresholdYears: number;
    coverageThreshold: number;
    verdict: 'PASS' | 'FAIL' | 'NOT_ENOUGH_DATA';
    verdictDetail: string;
  };
}

export const HISTORY_THRESHOLD_YEARS = 2;
export const COVERAGE_THRESHOLD = 0.95;

export function runAudit(): AuditReport {
  const report = computeAudit();
  writeJson('audit/phase1-audit.json', report); // every audit run persists its own verdict
  return report;
}

function computeAudit(): AuditReport {
  const manifests = loadDayManifests();
  const dates = parsedFloorsheetDates();
  const listing = readJson<{ days?: Array<{ date: string }> }>('manifests/archive-listing.json');
  const archiveDaysAvailable = listing?.days?.length ?? null;

  let rowsValid = 0;
  let rowsTotal = 0;
  let brokerRows = 0;
  const rejectReasons: Record<string, number> = {};
  const worstDays: AuditReport['floorsheet']['worstDays'] = [];

  for (const d of dates) {
    const m = manifests[d];
    if (m) {
      rowsValid += m.rowsValid;
      rowsTotal += m.rowsTotal;
      for (const [r, n] of Object.entries(m.topRejectReasons ?? {})) {
        rejectReasons[r] = (rejectReasons[r] ?? 0) + n;
      }
      if (m.coverage < 0.999) {
        worstDays.push({ date: d, coverage: m.coverage, rows: m.rowsTotal, reasons: m.topRejectReasons });
      }
    }
  }
  worstDays.sort((a, b) => a.coverage - b.coverage);

  // Broker-code coverage: sample from parsed rows (every day up to 60 days,
  // otherwise a stride sample across the span).
  let brokerChecked = 0;
  let brokerOk = 0;
  const sampleDates = dates.length > 60 ? dates.filter((_, i) => i % Math.ceil(dates.length / 60) === 0) : dates;
  for (const d of sampleDates) {
    for (const row of readJsonl<{ buyerBroker?: number | null; sellerBroker?: number | null }>(`parsed/floorsheet/${d}.jsonl`)) {
      brokerChecked++;
      if (row.buyerBroker != null && row.sellerBroker != null) brokerOk++;
    }
  }
  const brokerCodeCoverage = brokerChecked === 0 ? 0 : brokerOk / brokerChecked;
  const brokerSampleDays = sampleDates.length;

  const firstDay = dates[0] ?? null;
  const lastDay = dates[dates.length - 1] ?? null;
  const historyDays = firstDay && lastDay ? daysBetween(firstDay, lastDay) : 0;
  const historyYears = historyDays > 0 ? historyDays / 365.25 : null;

  // Trading-day completeness vs the era-aware calendar.
  const calendar = new TradingCalendar(cachedHolidays());
  const expectedTradingDays = firstDay && lastDay ? calendar.expectedTradingDayCount(firstDay, lastDay) : 0;
  const tradingDayCompleteness = expectedTradingDays === 0 ? 0 : dates.length / expectedTradingDays;

  const parseCoverage = rowsTotal === 0 ? 0 : rowsValid / rowsTotal;

  /* ---- daily OHLCV archive coverage ---- */
  let ohlcv: AuditReport['ohlcv'] = null;
  const ohlcvDates = parsedOhlcvDates();
  if (ohlcvDates.length > 0) {
    const om = loadOhlcvDayManifests();
    let oRowsValid = 0;
    let oRowsTotal = 0;
    let oStrictValid = 0;
    const oReject: Record<string, number> = {};
    const oStrictDefects: Record<string, number> = {};
    const oWorst: Array<{ date: string; coverage: number; rows: number; reasons?: Record<string, number> }> = [];
    const oSymbols = new Set<string>();

    for (const d of ohlcvDates) {
      const m = om[d];
      if (!m) continue;
      oRowsValid += m.rowsValid;
      oRowsTotal += m.rowsTotal;
      oStrictValid += m.strictValid;
      for (const [r, n] of Object.entries(m.topRejectReasons ?? {})) oReject[r] = (oReject[r] ?? 0) + n;
      for (const [r, n] of Object.entries(m.strictDefectReasons ?? {})) oStrictDefects[r] = (oStrictDefects[r] ?? 0) + n;
      if (m.coverage < 0.999) oWorst.push({ date: d, coverage: m.coverage, rows: m.rowsTotal, reasons: m.topRejectReasons });
    }
    oWorst.sort((a, b) => a.coverage - b.coverage);

    // Distinct symbols across a stride sample of parsed days.
    const oSample = ohlcvDates.length > 40 ? ohlcvDates.filter((_, i) => i % Math.ceil(ohlcvDates.length / 40) === 0) : ohlcvDates;
    for (const d of oSample) {
      for (const row of readJsonl<{ symbol?: string }>(`parsed/ohlcv/${d}.jsonl`)) {
        if (row.symbol) oSymbols.add(row.symbol);
      }
    }

    const oFirst = ohlcvDates[0];
    const oLast = ohlcvDates[ohlcvDates.length - 1];
    const oHistoryDays = daysBetween(oFirst, oLast);
    const oExpected = calendar.expectedTradingDayCount(oFirst, oLast);
    ohlcv = {
      daysIngested: ohlcvDates.length,
      firstDay: oFirst,
      lastDay: oLast,
      historyYears: oHistoryDays > 0 ? oHistoryDays / 365.25 : null,
      rowsValid: oRowsValid,
      rowsTotal: oRowsTotal,
      parseCoverage: oRowsTotal === 0 ? 0 : oRowsValid / oRowsTotal,
      strictValid: oStrictValid,
      strictCoverage: oRowsTotal === 0 ? 0 : oStrictValid / oRowsTotal,
      symbolsSeen: oSymbols.size,
      expectedTradingDays: oExpected,
      tradingDayCompleteness: oExpected === 0 ? 0 : ohlcvDates.length / oExpected,
      topRejectReasons: Object.fromEntries(Object.entries(oReject).sort((a, b) => b[1] - a[1]).slice(0, 10)),
      strictDefectReasons: Object.fromEntries(Object.entries(oStrictDefects).sort((a, b) => b[1] - a[1]).slice(0, 10)),
      worstDays: oWorst.slice(0, 10),
    };
  }

  // Events inventory.
  let events: AuditReport['events'] = null;
  try {
    const evts = readJsonl<CorporateEvent>('parsed/events/events.jsonl');
    if (evts.length > 0) {
      const byType: Record<string, number> = {};
      const bySymbol = new Set<string>();
      for (const e of evts) {
        byType[e.type] = (byType[e.type] ?? 0) + 1;
        if (e.symbol) bySymbol.add(e.symbol);
      }
      events = { total: evts.length, byType, bySymbolCount: bySymbol.size, quarantineReasons: {} };
    }
  } catch {
    events = null;
  }

  const verdict =
    dates.length < 5
      ? 'NOT_ENOUGH_DATA'
      : (historyYears ?? 0) >= HISTORY_THRESHOLD_YEARS && parseCoverage >= COVERAGE_THRESHOLD
        ? 'PASS'
        : 'FAIL';

  const verdictDetail =
    verdict === 'NOT_ENOUGH_DATA'
      ? `only ${dates.length} day(s) ingested — run the floorsheet backfill first`
      : verdict === 'PASS'
        ? `history ${(historyYears ?? 0).toFixed(2)}y ≥ ${HISTORY_THRESHOLD_YEARS}y and coverage ${(parseCoverage * 100).toFixed(2)}% ≥ 95%`
        : `history ${(historyYears ?? 0).toFixed(2)}y (need ≥${HISTORY_THRESHOLD_YEARS}y), coverage ${(parseCoverage * 100).toFixed(2)}% (need ≥95%)`;

  return {
    generatedAt: new Date().toISOString(),
    floorsheet: {
      daysIngested: dates.length,
      archiveDaysAvailable,
      backfillProgress: archiveDaysAvailable ? dates.length / archiveDaysAvailable : null,
      firstDay,
      lastDay,
      historyYears,
      rowsValid,
      rowsTotal,
      parseCoverage,
      brokerCodeCoverage,
      brokerSampleDays,
      brokerSampleRows: brokerChecked,
      expectedTradingDays,
      tradingDayCompleteness,
      worstDays: worstDays.slice(0, 10),
      topRejectReasons: Object.fromEntries(Object.entries(rejectReasons).sort((a, b) => b[1] - a[1]).slice(0, 10)),
    },
    ohlcv,
    events,
    killCriteria: {
      historyYears,
      parseCoverage,
      historyThresholdYears: HISTORY_THRESHOLD_YEARS,
      coverageThreshold: COVERAGE_THRESHOLD,
      verdict,
      verdictDetail,
    },
  };
}

/** Human-readable audit table for the CLI. */
export function formatAudit(a: AuditReport): string {
  const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
  const lines: string[] = [];
  lines.push('=== PHASE 1 KILL-CRITERIA AUDIT ===');
  lines.push(`floorsheet days ingested : ${a.floorsheet.daysIngested}${a.floorsheet.archiveDaysAvailable ? ` of ${a.floorsheet.archiveDaysAvailable} available in the archive (${((a.floorsheet.backfillProgress ?? 0) * 100).toFixed(1)}% backfill progress)` : ''}`);
  lines.push(`span                     : ${a.floorsheet.firstDay ?? '—'} → ${a.floorsheet.lastDay ?? '—'} (${(a.floorsheet.historyYears ?? 0).toFixed(2)} years)`);
  lines.push(`rows valid/total         : ${a.floorsheet.rowsValid.toLocaleString()} / ${a.floorsheet.rowsTotal.toLocaleString()} → parse coverage ${pct(a.floorsheet.parseCoverage)}`);
  lines.push(`broker-code coverage     : ${pct(a.floorsheet.brokerCodeCoverage)} (sampled ${a.floorsheet.brokerSampleRows.toLocaleString()} rows over ${a.floorsheet.brokerSampleDays} days)`);
  lines.push(`trading-day completeness : ${pct(a.floorsheet.tradingDayCompleteness)} (${a.floorsheet.daysIngested}/${a.floorsheet.expectedTradingDays} expected trading days)`);
  if (a.ohlcv) {
    const o = a.ohlcv;
    lines.push('--- daily OHLCV archive (unadjusted, close tier) ---');
    lines.push(`days ingested            : ${o.daysIngested}`);
    lines.push(`span                     : ${o.firstDay ?? '—'} → ${o.lastDay ?? '—'} (${(o.historyYears ?? 0).toFixed(2)} years)`);
    lines.push(`rows valid/total         : ${o.rowsValid.toLocaleString()} / ${o.rowsTotal.toLocaleString()} → close-tier coverage ${pct(o.parseCoverage)}`);
    lines.push(`strict DailyBar tier     : ${pct(o.strictCoverage)} (turnover absent at source — defects counted, not hidden)`);
    lines.push(`symbols seen (sampled)   : ${o.symbolsSeen}`);
    lines.push(`trading-day completeness : ${pct(o.tradingDayCompleteness)} (${o.daysIngested}/${o.expectedTradingDays} expected trading days)`);
    if (Object.keys(o.topRejectReasons).length > 0) {
      lines.push('top reject reasons       :');
      for (const [r, n] of Object.entries(o.topRejectReasons)) lines.push(`    ${String(n).padStart(7)}  ${r}`);
    }
    if (Object.keys(o.strictDefectReasons).length > 0) {
      lines.push('strict-tier defects      :');
      for (const [r, n] of Object.entries(o.strictDefectReasons)) lines.push(`    ${String(n).padStart(7)}  ${r}`);
    }
  } else {
    lines.push('daily OHLCV archive      : none collected yet (run: prospector-cli ohlcv)');
  }
  if (a.events) {
    lines.push(`events                   : ${a.events.total} across ${a.events.bySymbolCount} symbols`);
    for (const [t, n] of Object.entries(a.events.byType).sort((x, y) => y[1] - x[1]).slice(0, 12)) {
      lines.push(`    ${String(n).padStart(5)}  ${t}`);
    }
  } else {
    lines.push('events                   : none collected yet');
  }
  if (Object.keys(a.floorsheet.topRejectReasons).length > 0) {
    lines.push('top reject reasons       :');
    for (const [r, n] of Object.entries(a.floorsheet.topRejectReasons)) lines.push(`    ${String(n).padStart(7)}  ${r}`);
  }
  lines.push(`VERDICT                  : ${a.killCriteria.verdict} — ${a.killCriteria.verdictDetail}`);
  return lines.join('\n');
}
