/**
 * SOURCE REGISTRY (Phase 1) — data, not code.
 * ------------------------------------------------------------------
 * Every dataset the engine consumes is registered here with its
 * transport, tier and refresh policy. The registry is the
 * Prospector's memory of what it owns; the auditor checks the
 * store against this list, so "we should collect X" can never
 * silently become "we never collected X".
 *
 * Tiers:
 *   T0 official-exchange   — authoritative, contract-enforced
 *   T1 community-archive    — free historical depth, contract-enforced
 *   T2 secondary-media     — cross-validation / backfill, grammar-gated
 */

export type SourceKind =
  | 'floorsheet-history'
  | 'floorsheet-live'
  | 'daily-ohlcv'
  | 'index-ohlcv'
  | 'event-calendar'
  | 'exchange-messages'
  | 'trading-calendar'
  | 'security-registry';

export interface SourceSpec {
  id: string;
  kind: SourceKind;
  tier: 'T0' | 'T1' | 'T2';
  label: string;
  origin: string;
  transport: 'official-json-api' | 'github-csv-archive' | 'html-listing';
  /** Coverage window actually verified by Phase 1 probes (live, not claims). */
  verifiedDepth: string;
  refresh: 'per-run' | 'daily' | 'on-demand';
  notes: string;
}

export const SOURCES: SourceSpec[] = [
  {
    id: 'nepse-floorsheet-archive',
    kind: 'floorsheet-history',
    tier: 'T1',
    label: 'NEPSE floorsheet daily CSV archive',
    origin: 'github.com/socrateai-official/nepse-open-data (floorsheet/)',
    transport: 'github-csv-archive',
    verifiedDepth: '2024-01-01 → 2026-11-26 (actively updated; 2026-11-27 trading day absent at probe time 2026-11-30 — observed gap, official live tape cannot backfill it)',
    refresh: 'per-run',
    notes:
      'One CSV per trading day: transaction,symbol,buyer,seller,quantity,rate,amount,date. ' +
      'Broker codes present. License: open (repo LICENSE). Every row passes the ' +
      'FloorsheetTrade contract before entering the store.',
  },
  {
    id: 'nepse-floorsheet-live',
    kind: 'floorsheet-live',
    tier: 'T0',
    label: 'NEPSE official floorsheet tape',
    origin: 'nepalstock.com /api/nots/nepse-data/floorsheet (WASM-Salter POST)',
    transport: 'official-json-api',
    verifiedDepth: 'today, full pagination (totalElements observed ~30-60k rows/day; re-verified live 2026-11-30 with 3.5k rows intraday)',
    refresh: 'daily',
    notes:
      'Broker IDs unmask after close — collect after ~15:30 NPT. Full pagination at ' +
      'size=500. Overwrites archive days when both exist (official wins).',
  },
  {
    id: 'nepse-ohlcv-archive',
    kind: 'daily-ohlcv',
    tier: 'T1',
    label: 'NEPSE daily OHLCV CSV archive (unadjusted)',
    origin: 'github.com/socrateai-official/nepse-open-data (ohlc_unadjusted_stock/)',
    transport: 'github-csv-archive',
    verifiedDepth: '2007-01-02 → 2026-11-26 (per-date unadj_YYYY-MM-DD.csv; spot-verified 2010-10-27 and 2026-11-26 on 2026-11-30)',
    refresh: 'per-run',
    notes:
      'Per-date CSV: date,close,open,high,low,volume,symbol. UNADJUSTED raw observations. ' +
      'No turnover column — rows enter through the DailyBar CLOSE TIER (mirrors engine-core ' +
      'datafloor.ts); strict-tier defects (turnover absent) are counted in the manifest, ' +
      'never hidden. Collector: ohlc-archive.ts.',
  },
  {
    id: 'nepse-ohlcv-archive-adjusted',
    kind: 'daily-ohlcv',
    tier: 'T1',
    label: 'NEPSE daily OHLCV CSV archive (adjusted)',
    origin: 'github.com/socrateai-official/nepse-open-data (ohlc_adjusted_stock/)',
    transport: 'github-csv-archive',
    verifiedDepth: 'files exist (adj_YYYY-MM-DD.csv, same header); adjustment basis UNDOCUMENTED — not verified, not collected',
    refresh: 'on-demand',
    notes:
      'REGISTERED BUT NOT COLLECTED: an adjusted series must never be ingested without ' +
      'knowing its adjustment basis and provenance. Reconcile against corporate-actions ' +
      'evidence first, then collect if the basis checks out.',
  },
  {
    id: 'nepse-index-ohlcv-archive',
    kind: 'index-ohlcv',
    tier: 'T1',
    label: 'NEPSE index OHLCV CSV archive',
    origin: 'github.com/socrateai-official/nepse-open-data (ohlc_index/)',
    transport: 'github-csv-archive',
    verifiedDepth: 'directory listing observed: adj_YYYY-MM-DD.csv from 2003-07-17 onward; per-file schema NOT yet inspected',
    refresh: 'on-demand',
    notes:
      'REGISTERED BUT NOT COLLECTED: naming and coverage verified at listing level only; ' +
      'inspect the file schema and reconcile with the official index-history API before ' +
      'building a collector. Official /api/nots/index/history is the T0 alternative.',
  },
  {
    id: 'nepse-company-news',
    kind: 'event-calendar',
    tier: 'T0',
    label: 'NEPSE company news corpus (the event calendar)',
    origin: 'nepalstock.com /api/nots/news/media/company-news',
    transport: 'official-json-api',
    verifiedDepth: '2019-12-16 → present (9,190 rows, 358 symbols at probe time)',
    refresh: 'per-run',
    notes:
      'newsBody is a deterministic key-value block (AGM Date, Book Close Date, Cash ' +
      'Dividend, Bonus Shares, Right Shares, Fiscal Year). Extracted by the ' +
      'deterministic grammar in extract-events.ts — zero LLM, zero randomness, ' +
      'versioned grammar, backtest-reproducible.',
  },
  {
    id: 'nepse-exchange-messages',
    kind: 'exchange-messages',
    tier: 'T0',
    label: 'NEPSE exchange disclosure messages (price adjustments)',
    origin: 'nepalstock.com /api/nots/news/companies/disclosure',
    transport: 'official-json-api',
    verifiedDepth: 'active window only (rolling; ~7 active rows at probe time)',
    refresh: 'per-run',
    notes:
      'Ex-bonus / ex-rights price adjustments — the true ex-date feed. Format: ' +
      '"Price Adjusted - SYM|Adjusted Price for … Rs. NNN for X % of Bonus Share."',
  },
  {
    id: 'nepse-holidays',
    kind: 'trading-calendar',
    tier: 'T0',
    label: 'NEPSE official holiday calendar',
    origin: 'nepalstock.com /api/nots/holiday/list?year=YYYY',
    transport: 'official-json-api',
    verifiedDepth: '2007 → 2027 (re-verified live 2026-11-30: 41 holidays in 2026, incl. Tihar 08-12 Nov, Chhath 15-16 Nov)',
    refresh: 'per-run',
    notes: 'Feeds the era-aware trading calendar (weekday rule + holidays).',
  },
  {
    id: 'sharesansar-announcements',
    kind: 'event-calendar',
    tier: 'T2',
    label: 'Sharesansar company announcements (HTML listing)',
    origin: 'sharesansar.com /announcement (cursor-paginated HTML)',
    transport: 'html-listing',
    verifiedDepth: 'listing verified live; full pagination untested',
    refresh: 'on-demand',
    notes:
      'Registered but NOT collected in Phase 1: NEPSE official company-news is ' +
      'strictly superior (per-symbol, structured KV bodies). Keep for ' +
      'cross-validation of event dates before Phase 2 backtests. Requires a ' +
      'Bikram-Sambat date converter for event dates in titles (deterministic ' +
      'calendar math, no LLM).',
  },
  {
    id: 'nepse-security-registry',
    kind: 'security-registry',
    tier: 'T0',
    label: 'NEPSE company registry',
    origin: 'nepalstock.com /api/nots/company/list',
    transport: 'official-json-api',
    verifiedDepth: '652 securities (re-verified live 2026-11-30)',
    refresh: 'per-run',
    notes: 'Symbol -> securityId -> companyName/sector. Symbol dictionary for the extractor.',
  },
];

export function sourceById(id: string): SourceSpec | undefined {
  return SOURCES.find((s) => s.id === id);
}
