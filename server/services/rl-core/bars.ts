/**
 * RL CORE — BARS
 * ------------------------------------------------------------------
 * The RL data layer. One rule, inherited from Phase 0: NOTHING enters
 * the feature layer without passing its contract.
 *
 *   1. loadRlMarketData      — PIT daily bars from the SQLite data lake
 *                              (daily_bars_pit), the production path.
 *   2. ingestNepseOpenDataArchive — contract-gated cold-start backfill
 *      from the socrateai-official/nepse-open-data community archive
 *      (ohlc_adjusted_stock/adj_YYYY-MM-DD.csv), the same upstream the
 *      prospector already trusts for floorsheets. Rows are validated
 *      with the engine-core DailyBar contract; quarantine, never drop.
 *      INSERT OR IGNORE: live lake rows always win over the archive.
 *
 * Zero dependencies. Server-only (node:fs, node:sqlite).
 */

import fs from 'fs';
import path from 'path';
import { getDataLakeDb } from '../nepseDataLake.ts';
import { validateDailyBar } from '../engine-core/contracts.ts';
import type { RlDataCoverage, RlIngestReport } from '../../../src/types/rlCore.ts';

export interface RlDailyBar {
  symbol: string;
  tradeDate: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  turnover: number;
  changePct: number;
}

/**
 * In-memory PIT market panel.
 * dates are the sorted distinct trading sessions; seriesBySymbol holds
 * per-symbol sparse bars keyed by dateIdx for O(1) point lookups.
 */
export interface RlMarketData {
  dates: string[];
  dateIndex: Map<string, number>;
  seriesBySymbol: Map<string, Array<{ dateIdx: number; bar: RlDailyBar }>>;
  symbolAt: (symbol: string, dateIdx: number) => RlDailyBar | null;
}

export function buildRlMarketData(dates: string[], rows: RlDailyBar[]): RlMarketData {
  const sortedDates = [...dates].sort();
  const dateIndex = new Map<string, number>();
  sortedDates.forEach((d, i) => dateIndex.set(d, i));

  const seriesBySymbol = new Map<string, Array<{ dateIdx: number; bar: RlDailyBar }>>();
  for (const bar of rows) {
    const idx = dateIndex.get(bar.tradeDate);
    if (idx === undefined) continue; // row outside window
    let series = seriesBySymbol.get(bar.symbol);
    if (!series) {
      series = [];
      seriesBySymbol.set(bar.symbol, series);
    }
    series.push({ dateIdx: idx, bar });
  }
  for (const series of seriesBySymbol.values()) {
    series.sort((a, b) => a.dateIdx - b.dateIdx);
  }

  // Sparse per-symbol lookup with carry-forward cache for repeated hits.
  const cursorBySymbol = new Map<string, number>();
  const symbolAt = (symbol: string, dateIdx: number): RlDailyBar | null => {
    const series = seriesBySymbol.get(symbol);
    if (!series || series.length === 0) return null;
    // Series is scanned in non-decreasing dateIdx order across calls in
    // practice; fall back to binary search when the cursor jumps backwards.
    let i = cursorBySymbol.get(symbol) ?? 0;
    if (i >= series.length || series[i].dateIdx > dateIdx) {
      let lo = 0;
      let hi = series.length - 1;
      i = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (series[mid].dateIdx <= dateIdx) {
          i = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
    } else {
      while (i + 1 < series.length && series[i + 1].dateIdx <= dateIdx) i++;
    }
    cursorBySymbol.set(symbol, i);
    const hit = series[i];
    return hit && hit.dateIdx === dateIdx ? hit.bar : null;
  };

  return { dates: sortedDates, dateIndex, seriesBySymbol, symbolAt };
}

/** Load the PIT bar panel from the data lake over [from, to] (inclusive). */
export function loadRlMarketData(from: string, to: string): RlMarketData {
  const db = getDataLakeDb();
  const dateRows = db
    .prepare(
      `SELECT DISTINCT trade_date AS d FROM daily_bars_pit
       WHERE trade_date >= ? AND trade_date <= ? ORDER BY trade_date`
    )
    .all(from, to) as Array<{ d: string }>;
  const dates = dateRows.map((r) => r.d);
  if (dates.length === 0) {
    throw new Error(
      `No daily_bars_pit sessions between ${from} and ${to}. Run "bun scripts/rl-cli.ts ingest-archive --dir <path>" first or wait for the live lake sync to accumulate history.`
    );
  }

  const barRows = db
    .prepare(
      `SELECT symbol, trade_date, open, high, low, close, volume, turnover, change_pct
       FROM daily_bars_pit WHERE trade_date >= ? AND trade_date <= ?
       ORDER BY trade_date, symbol`
    )
    .all(from, to) as Array<{
    symbol: string;
    trade_date: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    turnover: number;
    change_pct: number;
  }>;

  const rows: RlDailyBar[] = barRows.map((r) => ({
    symbol: r.symbol,
    tradeDate: r.trade_date,
    open: Number(r.open),
    high: Number(r.high),
    low: Number(r.low),
    close: Number(r.close),
    volume: Number(r.volume),
    turnover: Number(r.turnover),
    changePct: Number(r.change_pct)
  }));

  return buildRlMarketData(dates, rows);
}

/** Coverage snapshot of the bar panel (drives /api/rl/status). */
export function getRlDataCoverage(): RlDataCoverage {
  const db = getDataLakeDb();
  const agg = db
    .prepare(
      `SELECT COUNT(DISTINCT trade_date) AS days, COUNT(*) AS rows, COUNT(DISTINCT symbol) AS syms,
              MIN(trade_date) AS first, MAX(trade_date) AS last
       FROM daily_bars_pit`
    )
    .get() as { days: number; rows: number; syms: number; first: string | null; last: string | null };
  return {
    barDays: agg.days || 0,
    barRows: agg.rows || 0,
    symbols: agg.syms || 0,
    firstDate: agg.first || null,
    lastDate: agg.last || null
  };
}

/* ------------------------------------------------------------------ */
/* Community archive ingestion (cold-start backfill)                    */
/* ------------------------------------------------------------------ */

const ARCHIVE_CSV_RE = /^adj_(\d{4}-\d{2}-\d{2})\.csv$/;

interface ArchiveRow {
  symbol: string;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function parseArchiveCsv(text: string, fileName: string): { rows: ArchiveRow[]; malformed: number } {
  const rows: ArchiveRow[] = [];
  let malformed = 0;
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('date,') || trimmed === 'date,close,open,high,low,volume,symbol') {
      continue; // canonical archive header, expected in every file
    }
    const parts = trimmed.split(',');
    if (parts.length < 7) {
      malformed++;
      continue;
    }
    const [date, close, open, high, low, volume, symbol] = parts;
    const num = (s: string): number => {
      const n = Number(s);
      return Number.isFinite(n) ? n : NaN;
    };
    const row: ArchiveRow = {
      symbol: symbol.trim().toUpperCase(),
      date: date.trim(),
      open: num(open),
      high: num(high),
      low: num(low),
      close: num(close),
      volume: num(volume)
    };
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
      row.symbol.length === 0 ||
      [row.open, row.high, row.low, row.close, row.volume].some((v) => !Number.isFinite(v))
    ) {
      malformed++;
      continue;
    }
    rows.push(row);
  }
  if (rows.length === 0 && malformed > 0) {
    throw new Error(`Archive file ${fileName} parsed to zero rows (${malformed} malformed lines).`);
  }
  return { rows, malformed };
}

/**
 * Contract-gated backfill of the community OHLC archive into daily_bars_pit.
 *
 * - CSV grammar: date,close,open,high,low,volume,symbol
 * - turnover is approximated as close x volume (the archive lacks value);
 *   INSERT OR IGNORE keeps authoritative live-lake turnover untouched.
 * - change_pct is derived from the symbol's prior ingested close;
 *   circuit_hit is flagged at the +/-9.4% NEPSE circuit thresholds.
 * - Every row must pass the engine-core DailyBar contract; rejects are
 *   quarantined with reasons and reported, never silently dropped.
 */
export function ingestNepseOpenDataArchive(params: {
  dir: string;
  from?: string;
  to?: string;
  force?: boolean;
}): RlIngestReport {
  const startedMs = Date.now();
  const dir = path.resolve(params.dir);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new Error(`Archive directory not found: ${dir}`);
  }

  const files = fs
    .readdirSync(dir)
    .map((name) => {
      const m = ARCHIVE_CSV_RE.exec(name);
      return m ? { name, date: m[1] } : null;
    })
    .filter((x): x is { name: string; date: string } => x !== null)
    .filter((x) => (!params.from || x.date >= params.from) && (!params.to || x.date <= params.to))
    .sort((a, b) => a.date.localeCompare(b.date));

  const db = getDataLakeDb();
  const upsertBar = db.prepare(
    `INSERT OR IGNORE INTO daily_bars_pit
       (symbol, trade_date, open, high, low, close, volume, turnover, change_pct, circuit_hit)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const markSession = db.prepare(
    `INSERT OR REPLACE INTO trading_calendar (session_date, is_trading_day, session_type, reason)
     VALUES (?, 1, 'REGULAR', 'NEPSE Open Data Archive Session')`
  );

  let daysIngested = 0;
  let rowsValid = 0;
  let rowsRejected = 0;
  let rowsSkippedExisting = 0;
  const quarantineSample: Array<{ symbol: string; date: string; errors: string[] }> = [];
  const prevCloseBySymbol = new Map<string, number>();
  const existingRows = !params.force
    ? (db
        .prepare(`SELECT symbol, trade_date FROM daily_bars_pit WHERE trade_date >= ? AND trade_date <= ?`)
        .all(
          params.from ?? files[0]?.date ?? '0000-01-01',
          params.to ?? files[files.length - 1]?.date ?? '9999-12-31'
        ) as Array<{ symbol: string; trade_date: string }>)
    : [];
  const existingKeys = new Set(existingRows.map((r) => `${r.symbol}|${r.trade_date}`));

  db.exec('BEGIN TRANSACTION');
  try {
    for (const file of files) {
      const text = fs.readFileSync(path.join(dir, file.name), 'utf8');
      let parsed: { rows: ArchiveRow[]; malformed: number };
      try {
        parsed = parseArchiveCsv(text, file.name);
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      if (parsed.malformed > 0) {
        quarantineSample.push({
          symbol: '(file)',
          date: file.date,
          errors: [`${parsed.malformed} malformed CSV lines quarantined in ${file.name}`]
        });
      }

      let dayRows = 0;
      for (const row of parsed.rows) {
        const key = `${row.symbol}|${row.date}`;
        const priorClose = prevCloseBySymbol.get(row.symbol);
        const changePct =
          priorClose && priorClose > 0 ? ((row.close - priorClose) / priorClose) * 100 : 0;
        const circuitHit =
          changePct >= 9.4 ? 'UPPER_CIRCUIT' : changePct <= -9.4 ? 'LOWER_CIRCUIT' : null;

        const validation = validateDailyBar({
          symbol: row.symbol,
          businessDate: row.date,
          open: row.open,
          high: row.high,
          low: row.low,
          close: row.close,
          volume: row.volume,
          // Archive lacks traded value; close x volume is the documented approximation.
          turnover: row.volume * row.close
        });

        // NOTE: 'in' guard instead of !validation.ok — the repo tsconfig runs
        // without strictNullChecks, under which boolean-literal discriminant
        // narrowing does not fire. Property presence narrows reliably.
        if ('errors' in validation) {
          rowsRejected++;
          if (quarantineSample.length < 25) {
            quarantineSample.push({ symbol: row.symbol, date: row.date, errors: validation.errors });
          }
          continue;
        }

        if (!params.force && existingKeys.has(key)) {
          rowsSkippedExisting++;
          // Still refresh the prior-close ledger so change_pct chains correctly.
          prevCloseBySymbol.set(row.symbol, row.close);
          continue;
        }

        upsertBar.run(
          validation.value.symbol,
          validation.value.businessDate,
          validation.value.open ?? validation.value.close,
          validation.value.high,
          validation.value.low,
          validation.value.close,
          validation.value.volume,
          validation.value.turnover,
          Math.round(changePct * 100) / 100,
          circuitHit
        );
        prevCloseBySymbol.set(row.symbol, row.close);
        rowsValid++;
        dayRows++;
      }

      if (dayRows > 0) {
        markSession.run(file.date);
        daysIngested++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    archiveDir: dir,
    from: files[0]?.date ?? params.from ?? '',
    to: files[files.length - 1]?.date ?? params.to ?? '',
    daysConsidered: files.length,
    daysIngested,
    rowsValid,
    rowsRejected,
    rowsSkippedExisting,
    quarantineSample,
    durationMs: Date.now() - startedMs
  };
}
