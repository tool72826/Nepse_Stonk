/**
 * DAILY OHLCV ARCHIVE COLLECTOR (Phase 1)
 * ------------------------------------------------------------------
 * Ingests the multi-year daily OHLC CSV archive
 * (github.com/socrateai-official/nepse-open-data — verified live
 * 2026-11-30: per-date files `unadj_YYYY-MM-DD.csv` from 2007-01-02
 * to present, header `date,close,open,high,low,volume,symbol`)
 * into the raw landing zone, gating every row through the DailyBar
 * CLOSE TIER before it may enter the parsed store.
 *
 * WHY THE CLOSE TIER (not the strict DailyBar contract):
 * the archive has NO turnover column — turnover is simply absent at
 * the source, so the strict contract's "volume > 0 but turnover = 0"
 * rule would quarantine every traded row. This mirrors the Phase 2
 * Data Floor (engine-core/datafloor.ts), which accepts close-tier
 * rows and counts strict-tier defects honestly instead of hiding
 * them. Rules mirrored (never imported — datafloor pulls bun:sqlite):
 *   symbol grammar · ISO date · not-a-Saturday · close > 0 ·
 *   close inside [low, high] · high >= low.
 * The manifest records BOTH tiers per day: rowsValid (close tier)
 * plus strictValid and top strict defect reasons.
 *
 * RECONCILIATION: each row's `date` column must equal the file's
 * date (rows that disagree are quarantined — the archive is keyed by
 * file date, so a mismatch means the row does not belong to this day).
 *
 * ADJUSTED SERIES: ohlc_adjusted_stock/ exists but its adjustment
 * basis is undocumented, so it is NOT collected here (raw
 * observations only — never claim an adjusted series without
 * provenance). See sources.ts for the registered-but-not-collected
 * adjusted and index variants.
 *
 * Resume-safe: days already in the manifest are skipped unless
 * --force. One manifest entry per day keeps the audit honest.
 */

import { validateDailyBar, isIsoDate, type DailyBar } from '../engine-core/contracts';
import type { CollectorReport, Holiday } from './types';
import { TradingCalendar, nptDateString, dayOfWeek } from './calendar';
import { cachedHolidays } from './announcements';
import {
  ohlcvParsedPath,
  ohlcvRawPath,
  loadOhlcvDayManifests,
  saveOhlcvDayManifest,
  readJson,
  readText,
  writeJson,
  writeText,
  writeJsonl,
} from './store';

const ARCHIVE_OWNER = 'socrateai-official';
const ARCHIVE_REPO = 'nepse-open-data';
const ARCHIVE_DIR = 'ohlc_unadjusted_stock';
const RAW_BASE = `https://raw.githubusercontent.com/${ARCHIVE_OWNER}/${ARCHIVE_REPO}/main/${ARCHIVE_DIR}`;
const TREES_URL = `https://api.github.com/repos/${ARCHIVE_OWNER}/${ARCHIVE_REPO}/git/trees/main?recursive=1`;
/** First file in the archive (verified via directory listing: unadj_2007-01-02.csv). */
export const OHLCV_ARCHIVE_START = '2007-01-01';
const LISTING_CACHE_PATH = 'manifests/ohlcv-listing.json';
const LISTING_TTL_MS = 24 * 3600_000;

const CSV_HEADER = 'date,close,open,high,low,volume,symbol';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function githubHeaders(): Record<string, string> {
  const h: Record<string, string> = {
    'User-Agent': 'nepse-prospector/1.0 (market research; contact: repo owner)',
    Accept: 'application/vnd.github+json',
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

export interface OhlcvDayFile {
  date: string;
  path: string;
  size: number;
}

interface ListingCache {
  fetchedAt: string;
  via: 'github-trees' | 'head-probe';
  days: OhlcvDayFile[];
}

/** Per-day OHLC manifest — richer than DayManifest: two validation tiers. */
export interface OhlcvDayManifest {
  date: string;
  rowsTotal: number;
  rowsValid: number;        // close-tier valid
  rowsQuarantined: number;
  coverage: number;          // rowsValid / rowsTotal
  strictValid: number;       // full Phase 0 DailyBar contract
  strictDefectReasons?: Record<string, number>;
  symbols: number;
  bytes: number;
  fetchedAt: string;         // ISO
  topRejectReasons?: Record<string, number>;
}

interface ListingCache {
  fetchedAt: string;
  via: 'github-trees' | 'head-probe';
  days: OhlcvDayFile[];
  /** Probe window for head-probe listings — the cache is only reusable
   *  for a requested window it fully covers (a partial probe must never
   *  mask older days as "absent"). Absent for github-trees listings,
   *  which are complete. */
  window?: { from: string; to: string };
}

/**
 * List unadj_YYYY-MM-DD.csv files in the archive. Strategy chain:
 *   1. fresh local cache (24h TTL, window-aware — see ListingCache);
 *   2. GitHub git/trees API (complete listing; rate-limits unauthenticated
 *      IPs — observed 403 from a shared IP on 2026-11-30);
 *   3. windowed HEAD-probe of the raw CDN for candidate trading days
 *      (era-aware calendar; Fastly CDN, effectively unrate-limited).
 * The HEAD probe only scans the requested window — the 19-year
 * archive makes a full unwindowed probe slow (~4.9k trading days),
 * so pass --from/--to to bound it. (jsDelivr's flat listing API was
 * tried and rejects this repository: 403, too many files.)
 */
export async function listOhlcvDays(
  today: string,
  holidays: Holiday[] = [],
  window: { from?: string; to?: string } = {}
): Promise<OhlcvDayFile[]> {
  const cache = readJson<ListingCache>(LISTING_CACHE_PATH);
  if (cache && Date.now() - Date.parse(cache.fetchedAt) < LISTING_TTL_MS && cache.days.length > 0) {
    const complete = cache.via === 'github-trees' || cache.window === undefined;
    const covers =
      complete ||
      ((!window.from || window.from >= cache.window!.from) && (!window.to || window.to <= cache.window!.to));
    if (covers) {
      return cache.days;
    }
  }

  // 2. GitHub trees API (full listing when it works)
  try {
    const res = await fetch(TREES_URL, { headers: githubHeaders(), signal: AbortSignal.timeout(20_000) });
    if (res.ok) {
      const data = (await res.json()) as { tree?: Array<{ path: string; type: string; size?: number }> };
      const days: OhlcvDayFile[] = [];
      for (const node of data.tree ?? []) {
        const m = node.path.match(/^ohlc_unadjusted_stock\/unadj_(\d{4}-\d{2}-\d{2})\.csv$/);
        if (m) days.push({ date: m[1], path: node.path, size: node.size ?? 0 });
      }
      if (days.length > 0) {
        days.sort((a, b) => (a.date < b.date ? -1 : 1));
        writeJson(LISTING_CACHE_PATH, { fetchedAt: new Date().toISOString(), via: 'github-trees', days } satisfies ListingCache);
        return days;
      }
    }
  } catch {
    /* fall through to HEAD probing */
  }

  // 3. Windowed HEAD-probe of the CDN.
  const calendar = new TradingCalendar(holidays);
  const from = window.from && window.from > OHLCV_ARCHIVE_START ? window.from : OHLCV_ARCHIVE_START;
  const to = window.to && window.to < today ? window.to : today;
  const candidates = calendar.tradingDaysBetween(from, to);
  const days: OhlcvDayFile[] = [];
  for (const d of candidates) {
    const url = `${RAW_BASE}/unadj_${d}.csv`;
    try {
      const res = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': 'nepse-prospector/1.0' }, signal: AbortSignal.timeout(10_000) });
      if (res.ok) {
        const size = Number(res.headers.get('content-length') ?? 0);
        days.push({ date: d, path: `${ARCHIVE_DIR}/unadj_${d}.csv`, size });
      }
    } catch {
      /* network hiccup: treat as absent; a later --force run can retry */
    }
    await sleep(60); // polite CDN spacing
  }
  if (days.length > 0) {
    writeJson(LISTING_CACHE_PATH, { fetchedAt: new Date().toISOString(), via: 'head-probe', days, window: { from, to } } satisfies ListingCache);
  }
  return days;
}

export interface OhlcvArchiveOptions {
  from?: string;   // YYYY-MM-DD
  to?: string;     // YYYY-MM-DD
  limit?: number;  // cap on downloads per run
  force?: boolean; // re-download days already in the manifest
  delayMs?: number;
  today?: string;  // NPT today (injected for determinism in tests)
  holidays?: Holiday[];
}

/** Close-tier bar validation — mirrors engine-core/datafloor.ts's
 *  validateDailyBarClose (not imported: that module needs bun:sqlite). */
export function validateDailyBarCloseTier(raw: unknown): { ok: boolean; errors: string[] } {
  const r = raw as Record<string, unknown>;
  const errs: string[] = [];
  const symbol = typeof r.symbol === 'string' ? r.symbol.trim().toUpperCase() : '';
  if (!symbol || !/^[A-Z0-9][A-Z0-9\/\-]{0,19}$/.test(symbol)) errs.push(`bad symbol grammar: ${r.symbol}`);
  const businessDate = typeof r.businessDate === 'string' ? r.businessDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(businessDate)) errs.push(`bad businessDate: ${businessDate}`);
  else if (dayOfWeek(businessDate) === 6) errs.push('businessDate is a Saturday');
  const close = Number(r.close);
  const high = r.high == null ? null : Number(r.high);
  const low = r.low == null ? null : Number(r.low);
  if (!Number.isFinite(close) || close <= 0) errs.push(`bad close: ${r.close}`);
  if (high != null && low != null) {
    if (high < low) errs.push(`high < low: ${high} < ${low}`);
    if (Number.isFinite(close) && close > high) errs.push('close > high');
    if (Number.isFinite(close) && close < low) errs.push('close < low');
  }
  return { ok: errs.length === 0, errors: errs };
}

function parseOhlcvDay(csv: string, fileNameDate: string): { rows: unknown[]; badHeader: boolean } {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return { rows: [], badHeader: false };
  const header = lines[0].trim().toLowerCase().replace(/\s+/g, '');
  if (header !== CSV_HEADER) return { rows: [], badHeader: true };

  const rows: unknown[] = [];
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (c.length !== 7) {
      rows.push({ __malformed: true, raw: line });
      continue;
    }
    const rowDate = (c[0] ?? '').trim().slice(0, 10);
    const close = Number(c[1]);
    const open = Number(c[2]);
    const high = Number(c[3]);
    const low = Number(c[4]);
    const volume = Number(c[5]);
    rows.push({
      symbol: c[6].trim().toUpperCase(),
      businessDate: isIsoDate(rowDate) ? rowDate : fileNameDate,
      close,
      open,
      high,
      low,
      volume: Number.isFinite(volume) ? Math.trunc(volume) : NaN,
      __rowDateMismatch: isIsoDate(rowDate) && rowDate !== fileNameDate,
    });
  }
  return { rows, badHeader: false };
}

export async function collectOhlcvArchive(opts: OhlcvArchiveOptions = {}): Promise<CollectorReport> {
  const failures: string[] = [];
  let days: OhlcvDayFile[];
  try {
    days = await listOhlcvDays(opts.today ?? nptDateString(), opts.holidays ?? cachedHolidays(), { from: opts.from, to: opts.to });
  } catch (e) {
    return { ok: false, detail: `ohlcv archive listing failed: ${e}`, failures: [String(e)] };
  }

  const inWindow = days.filter(
    (d) => (!opts.from || d.date >= opts.from) && (!opts.to || d.date <= opts.to)
  );

  const manifests = loadOhlcvDayManifests();
  const pending = opts.force ? inWindow : inWindow.filter((d) => !manifests[d.date]);
  const capped = opts.limit !== undefined ? pending.slice(0, Math.max(0, opts.limit)) : pending;
  const skipped = inWindow.length - capped.length;

  let rowsValid = 0;
  let rowsTotal = 0;
  let ingested = 0;
  const delay = opts.delayMs ?? 600;

  for (const day of capped) {
    const fileName = `unadj_${day.date}.csv`;
    const relRaw = ohlcvRawPath(day.date);
    let csv: string | null = readText(relRaw);

    if (!csv || opts.force) {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const res = await fetch(`${RAW_BASE}/${fileName}`, {
            headers: { 'User-Agent': 'nepse-prospector/1.0', Accept: 'text/csv,*/*' },
            signal: AbortSignal.timeout(90_000),
          });
          if (res.ok) {
            csv = await res.text();
            writeText(relRaw, csv);
            break;
          }
          if (res.status === 404) {
            failures.push(`${day.date}: 404 (file vanished from archive)`);
            csv = null;
            break;
          }
          await sleep(500 * attempt);
        } catch (e) {
          if (attempt === 3) failures.push(`${day.date}: ${e}`);
          await sleep(500 * attempt);
        }
      }
      await sleep(delay);
    }

    if (!csv) continue;

    const { rows, badHeader } = parseOhlcvDay(csv, day.date);
    if (badHeader) {
      failures.push(`${day.date}: unexpected OHLC CSV header`);
      continue;
    }

    const closeValid: DailyBar[] = [];
    const rejectReasons: Record<string, number> = {};
    const strictDefectReasons: Record<string, number> = {};
    let strictValid = 0;
    let rowsQuarantined = 0;
    const symbolSet = new Set<string>();
    // Byte-identical duplicate rows AND conflicting duplicate symbol-days (the
    // community archive double-published whole days, e.g. 2026-04-06 and
    // 2026-04-10 — the two Mon-Fri transition days; second occurrences carry
    // corrections such as volume 0 -> 25 and fixed opens). Policy: keep the
    // LAST occurrence per (symbol, businessDate), quarantine and COUNT every
    // superseded copy. Never silently ingest two bars for one symbol-day.
    const seenRowKeys = new Set<string>();
    const symbolDayIndex = new Map<string, number>();

    for (const raw of rows) {
      if (raw && typeof raw === 'object' && (raw as { __malformed?: boolean }).__malformed) {
        rowsQuarantined++;
        rejectReasons['malformed CSV line (≠7 columns)'] = (rejectReasons['malformed CSV line (≠7 columns)'] ?? 0) + 1;
        continue;
      }
      const r = raw as Record<string, unknown>;
      if (r.__rowDateMismatch) {
        rowsQuarantined++;
        rejectReasons['row date ≠ file date'] = (rejectReasons['row date ≠ file date'] ?? 0) + 1;
        continue;
      }
      // Close tier gates entry into the parsed store.
      const closeTier = validateDailyBarCloseTier(r);
      if (!closeTier.ok) {
        rowsQuarantined++;
        for (const err of closeTier.errors) {
          const k = err.split(':')[0];
          rejectReasons[k] = (rejectReasons[k] ?? 0) + 1;
        }
        continue;
      }
      symbolSet.add(String(r.symbol));
      const rowKey = `${String(r.symbol)}|${String(r.businessDate)}|${r.close}|${r.open}|${r.high}|${r.low}|${r.volume}`;
      const symbolDayKey = `${String(r.symbol)}|${String(r.businessDate)}`;
      if (seenRowKeys.has(rowKey)) {
        rowsQuarantined++;
        rejectReasons['duplicate row (byte-identical in source file)'] =
          (rejectReasons['duplicate row (byte-identical in source file)'] ?? 0) + 1;
        continue;
      }
      seenRowKeys.add(rowKey);
      const priorIdx = symbolDayIndex.get(symbolDayKey);
      if (priorIdx !== undefined) {
        // Conflicting second publication for the same symbol-day: keep the LAST
        // occurrence (correction semantics), quarantine the superseded copy.
        rowsQuarantined++;
        rejectReasons['duplicate symbol-day (conflicting values — kept last)'] =
          (rejectReasons['duplicate symbol-day (conflicting values — kept last)'] ?? 0) + 1;
        closeValid.splice(priorIdx, 1);
        // Re-index after the splice.
        for (let i = priorIdx; i < closeValid.length; i++) {
          symbolDayIndex.set(`${closeValid[i].symbol}|${closeValid[i].businessDate}`, i);
        }
      }
      symbolDayIndex.set(symbolDayKey, closeValid.length);
      const strict = validateDailyBar(r);
      // Local, additive strict-tier accounting NOT in the shared contract: the
      // close tier does not compare open to [low, high], and source rows exist
      // that violate it (e.g. NRN/SEF/TAMOR/SHL on 2025-01/02). Counted as
      // defects; the row itself is still preserved (close tier governs entry).
      const openNum = Number(r.open);
      const highNum = Number(r.high);
      const lowNum = Number(r.low);
      const openOutsideRange =
        Number.isFinite(openNum) && openNum > 0 && Number.isFinite(highNum) && Number.isFinite(lowNum)
          ? openNum > highNum || openNum < lowNum
          : false;
      if (!strict.ok) {
        // Tolerated defects (e.g. turnover absent at source) are counted, never hidden.
        for (const err of strict.errors) {
          const k = err.split(':')[0];
          strictDefectReasons[k] = (strictDefectReasons[k] ?? 0) + 1;
        }
      } else if (openOutsideRange) {
        strictDefectReasons['open outside [low, high] (source data)'] =
          (strictDefectReasons['open outside [low, high] (source data)'] ?? 0) + 1;
      } else {
        strictValid++;
      }
      closeValid.push({
        symbol: String(r.symbol).trim().toUpperCase(),
        businessDate: String(r.businessDate).slice(0, 10),
        open: Number(r.open) > 0 ? Number(r.open) : null,
        high: Number(r.high),
        low: Number(r.low),
        close: Number(r.close),
        volume: Number(r.volume) || 0,
        turnover: 0, // turnover is absent at this source — never synthesized
      });
    }

    writeJsonl(ohlcvParsedPath(day.date), closeValid);

    const manifest: OhlcvDayManifest = {
      date: day.date,
      rowsTotal: rows.length,
      rowsValid: closeValid.length,
      rowsQuarantined,
      coverage: rows.length === 0 ? 0 : closeValid.length / rows.length,
      strictValid,
      strictDefectReasons: Object.keys(strictDefectReasons).length > 0 ? strictDefectReasons : undefined,
      symbols: symbolSet.size,
      bytes: Buffer.byteLength(csv),
      fetchedAt: new Date().toISOString(),
      topRejectReasons: Object.keys(rejectReasons).length > 0 ? rejectReasons : undefined,
    };
    saveOhlcvDayManifest(manifest);

    rowsValid += closeValid.length;
    rowsTotal += rows.length;
    ingested++;
  }

  const coverage = rowsTotal === 0 ? 0 : rowsValid / rowsTotal;
  return {
    ok: ingested > 0 || skipped > 0,
    detail:
      `ohlcv archive: ${ingested} days ingested, ${skipped} skipped (already present or beyond limit)/` +
      `${inWindow.length} in window${opts.from ? ` (${opts.from}→${opts.to ?? days[days.length - 1]?.date ?? '?'})` : ''}` +
      (failures.length > 0 ? `; ${failures.length} failures` : ''),
    daysIngested: ingested,
    daysSkipped: skipped,
    rowsValid,
    rowsQuarantined: rowsTotal - rowsValid,
    coverage,
    failures,
    extras: { archiveDaysAvailable: days.length, firstDay: days[0]?.date ?? null, lastDay: days[days.length - 1]?.date ?? null },
  };
}
