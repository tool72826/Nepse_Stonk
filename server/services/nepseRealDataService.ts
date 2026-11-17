import fs from 'fs';
import path from 'path';
import type { NepseStock, NepseSector, MarketSummary } from '../../src/data/nepseData.ts';
import type { NepseFloorSheetTrade, NepseBroker } from '../../src/data/floorsheetData.ts';
import type { HistoricalPricePoint, CorporateAction, MultiYearFinancial } from '../../src/data/nepseHistoryData.ts';

const YONEPSE_RAW = 'https://raw.githubusercontent.com/Shubhamnpk/yonepse/main/data';
const VIKING_RAW = 'https://raw.githubusercontent.com/viking303/nepse-data/main';
const VIKING_API = 'https://api.github.com/repos/viking303/nepse-data/contents';
const NRB_API_BASE = 'https://www.nrb.org.np/api';
const SHAREBAZAAR_WORKER = 'https://nepsetty.kokomo.workers.dev/api';

const CACHE_DIR = path.join(process.cwd(), 'server', 'cache');
const KAGGLE_ARCHIVE_DIR = path.join(CACHE_DIR, 'kaggle_archive');

const SYNC_TTL_MS = 30 * 60 * 1000; // 30 minutes cache freshness unless manually refreshed

export interface SyncStatus {
  initialized: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  activeDate: string | null;
  lastError: string | null;
  totalStocks: number;
  totalFloorsheetTrades: number;
  totalBrokers: number;
  sources: {
    yonepseUpdated: string | null;
    vikingUpdated: string | null;
    nrbForexDate: string | null;
    nrbPostsCount: number;
  };
}

export interface SnapshotSummaryItem {
  id: string;
  date: string;
  displayDate: string;
  eventName: string;
  category: 'CURRENT_SESSION' | 'DAILY_ARCHIVE' | 'KAGGLE_ARCHIVE';
  nepseIndex: number;
  nepseChangePercent: number;
  turnoverArba: number;
  totalStocks: number;
  isCurrentSession: boolean;
  source: string;
}

export interface RealMarketSnapshotPayload {
  id: string;
  date: string;
  displayDate: string;
  eventName: string;
  eraDescription: string;
  category: string;
  marketSummary: MarketSummary;
  stocks: NepseStock[];
  totalListedSecurities: number;
  indices: any[];
  syncMeta: {
    lastSyncedAt: string | null;
    sourceLabel: string;
  };
}

export interface RealDisclosureItem {
  id: string;
  symbol: string;
  title: string;
  body: string;
  publishedAt: string;
  source: 'NEPSE Official' | 'NEPSE Exchange Message' | 'NRB Policy & Supervision' | 'SEBON Filing' | 'CDSC';
  category: 'DISCLOSURE' | 'EXCHANGE_NOTICE' | 'MONETARY_POLICY' | 'ENFORCEMENT' | 'MACRO_REPORT';
  documentUrl?: string;
}

export interface NrbForexRate {
  iso3: string;
  name: string;
  unit: number;
  buy: number;
  sell: number;
}

export interface MacroRegulatoryPayload {
  asOfDate: string | null;
  forexDate: string | null;
  forexRates: NrbForexRate[];
  nrbDocuments: Array<{
    title: string;
    date: string;
    category: string;
    department: string;
    fileUrl: string;
    fileType: string;
    fileSize: string;
  }>;
  disclosures: RealDisclosureItem[];
  exchangeNotices: RealDisclosureItem[];
  upcomingIpos: any[];
  institutionalPortals: Array<{
    institution: string;
    title: string;
    url: string;
    format: string;
    description: string;
  }>;
}

export interface RealStockDetailPayload {
  symbol: string;
  history30D: { date: string; price: number; volume: number; turnover: number }[];
  history1Y: HistoricalPricePoint[];
  history5Y: HistoricalPricePoint[];
  historyMAX: HistoricalPricePoint[];
  allTimeHigh: number;
  allTimeHighDate: string;
  allTimeLow: number;
  allTimeLowDate: string;
  corporateActions: CorporateAction[];
  financials5Y: MultiYearFinancial[];
  filingDocuments: Array<{
    fiscalYear: string;
    quarter: string;
    type: string;
    submittedDate: string;
    pe: number | null;
    eps: number | null;
    profit: number | null;
    paidUpCapital: number | null;
    netWorthPerShare: number | null;
    documentUrl: string | null;
  }>;
  profile: {
    email?: string;
    phone?: string;
    address?: string;
    contactPerson?: string;
    logoUrl?: string;
    status?: string;
    irPortalUrl?: string;
  } | null;
  disclosures: RealDisclosureItem[];
  liveWorkerQuote?: { ltp: number; lastUpdated: string } | null;
}

// Verified Company Investor Relations URLs from Nepal Capital Market Endpoint Inventory
const VERIFIED_COMPANY_IR_PORTALS: Record<string, string> = {
  NABIL: 'https://nabilbank.com/report/investor-relations',
  NBL: 'https://www.nepalbank.com.np/investor-relations/agm-reports/annual-reports',
  NICA: 'https://www.nicasiabank.com/investor-relation',
  GBIME: 'https://www.globalimebank.com/annual-report',
  NIMB: 'https://www.nimb.com.np/digital-banking/financial-reports',
  SBI: 'https://nsbl.statebank/financial-reports',
  NMB: 'https://www.nmb.com.np/report/annual-report',
  SCB: 'https://www.sc.com/np/investor-relations',
  NLIC: 'https://www.nepallife.com.np/en/financial-statements/reports',
  NICL: 'https://en.nepalinsurance.com/financial-report',
  CHCL: 'https://www.chilime.com.np/en/notice/annual-report',
  NTC: 'https://www.ntc.net.np/about-us/financial-statements',
  NFS: 'https://nepalfinance.com.np/download/annual-reports',
  SYTCL: 'https://synepal.com/category/investor-relations'
};

function ensureCacheDirs() {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
  if (!fs.existsSync(KAGGLE_ARCHIVE_DIR)) fs.mkdirSync(KAGGLE_ARCHIVE_DIR, { recursive: true });
}

function readJsonCache<T>(filename: string): T | null {
  try {
    const filePath = path.join(CACHE_DIR, filename);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJsonCache(filename: string, data: unknown): void {
  try {
    ensureCacheDirs();
    const filePath = path.join(CACHE_DIR, filename);
    fs.writeFileSync(filePath, JSON.stringify(data), 'utf-8');
  } catch (err) {
    console.warn(`[NepseRealData] Failed to cache ${filename}:`, err);
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 15000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'NepseStonk-MarketEngine/1.0',
        Accept: 'application/json, text/plain, */*'
      }
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 15000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'NepseStonk-MarketEngine/1.0'
      }
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseCsvRecords(csvText: string): Array<Record<string, string>> {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseCsvLine(lines[i]);
    if (vals.length === 0) continue;
    const obj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = vals[j] ?? '';
    }
    rows.push(obj);
  }
  return rows;
}

function toNum(v: unknown, fallback = 0): number {
  if (v === null || v === undefined || v === '') return fallback;
  const cleaned = typeof v === 'string' ? v.replace(/,/g, '').trim() : v;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeSectorName(raw: string | undefined): NepseSector {
  const s = (raw || '').trim();
  const map: Record<string, NepseSector> = {
    'Commercial Banks': 'Commercial Banks',
    'Development Banks': 'Development Banks',
    Finance: 'Finance',
    Hydropower: 'Hydropower',
    'Hydro Power': 'Hydropower',
    Microfinance: 'Microfinance',
    'Life Insurance': 'Life Insurance',
    'Non-Life Insurance': 'Non-Life Insurance',
    'Non Life Insurance': 'Non-Life Insurance',
    'Manufacturing And Processing': 'Manufacturing & Processing',
    'Manufacturing & Processing': 'Manufacturing & Processing',
    'Hotels And Tourism': 'Hotels & Tourism',
    'Hotels & Tourism': 'Hotels & Tourism',
    Investment: 'Investment',
    'Mutual Fund': 'Mutual Funds',
    'Mutual Funds': 'Mutual Funds',
    Trading: 'Trading',
    Others: 'Others'
  };
  return map[s] || 'Others';
}

function formatDisplayDate(isoDate: string): string {
  const parsed = new Date(isoDate + 'T00:00:00Z');
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

class NepseRealDataService {
  private syncPromise: Promise<void> | null = null;
  private status: SyncStatus = {
    initialized: false,
    isSyncing: false,
    lastSyncedAt: null,
    activeDate: null,
    lastError: null,
    totalStocks: 0,
    totalFloorsheetTrades: 0,
    totalBrokers: 0,
    sources: {
      yonepseUpdated: null,
      vikingUpdated: null,
      nrbForexDate: null,
      nrbPostsCount: 0
    }
  };

  // In-memory state hydrated from disk cache and/or upstream sync
  private currentSnapshot: RealMarketSnapshotPayload | null = null;
  private sectorBySymbol: Record<string, NepseSector> = {};
  private companyNameBySymbol: Record<string, string> = {};
  private financialsBySymbol: Record<string, any[]> = {};
  private financialsMeta: { document_base_url?: string } = {};
  private profilesBySymbol: Record<string, any> = {};
  private dividendsBySymbol: Record<string, CorporateAction[]> = {};
  private ltpManifest: { latestDate: string; availableMonths: string[] } | null = null;
  private indicesManifest: { latestDate: string; availableMonths: string[] } | null = null;
  private floorsheetManifest: { latestDate: string; availableDates: string[] } | null = null;
  private vikingPriceDates: string[] = [];
  private vikingFloorsheetDates: string[] = [];
  private brokersMap: Record<number, NepseBroker> = {};
  private stockIdToSymbol: Record<string, { symbol: string; name: string }> = {};
  private activeFloorsheetDate: string | null = null;
  private activeFloorsheetTrades: NepseFloorSheetTrade[] = [];
  private macroRegulatory: MacroRegulatoryPayload | null = null;
  private ltpMonthlyCache: Record<string, any> = {};

  constructor() {
    ensureCacheDirs();
    this.hydrateFromDisk();
  }

  private hydrateFromDisk(): void {
    const meta = readJsonCache<any>('sync_meta.json');
    const snap = readJsonCache<RealMarketSnapshotPayload>('current_snapshot.json');
    const lookups = readJsonCache<any>('lookups_bundle.json');
    const macro = readJsonCache<MacroRegulatoryPayload>('macro_regulatory.json');
    const fsBundle = readJsonCache<{ date: string; trades: NepseFloorSheetTrade[] }>('latest_floorsheet.json');

    if (lookups) {
      this.sectorBySymbol = lookups.sectorBySymbol || {};
      this.companyNameBySymbol = lookups.companyNameBySymbol || {};
      this.financialsBySymbol = lookups.financialsBySymbol || {};
      this.financialsMeta = lookups.financialsMeta || {};
      this.profilesBySymbol = lookups.profilesBySymbol || {};
      this.dividendsBySymbol = lookups.dividendsBySymbol || {};
      this.ltpManifest = lookups.ltpManifest || null;
      this.indicesManifest = lookups.indicesManifest || null;
      this.floorsheetManifest = lookups.floorsheetManifest || null;
      this.vikingPriceDates = lookups.vikingPriceDates || [];
      this.vikingFloorsheetDates = lookups.vikingFloorsheetDates || [];
      this.brokersMap = lookups.brokersMap || {};
      this.stockIdToSymbol = lookups.stockIdToSymbol || {};
    }

    if (macro) this.macroRegulatory = macro;
    if (fsBundle) {
      this.activeFloorsheetDate = fsBundle.date;
      this.activeFloorsheetTrades = fsBundle.trades || [];
    }

    if (snap && Array.isArray(snap.stocks) && snap.stocks.length > 0) {
      this.currentSnapshot = snap;
      this.status = {
        ...this.status,
        initialized: true,
        lastSyncedAt: meta?.lastSyncedAt || snap.syncMeta?.lastSyncedAt || null,
        activeDate: snap.date,
        totalStocks: snap.stocks.length,
        totalFloorsheetTrades: this.activeFloorsheetTrades.length,
        totalBrokers: Object.keys(this.brokersMap).length,
        sources: meta?.sources || this.status.sources
      };
    }
  }

  public async ensureInitialized(): Promise<void> {
    const lastSyncMs = this.status.lastSyncedAt ? Date.parse(this.status.lastSyncedAt) : 0;
    const isStale = !lastSyncMs || Date.now() - lastSyncMs > SYNC_TTL_MS;

    if (!this.currentSnapshot) {
      await this.syncAll(false);
    } else if (isStale && !this.syncPromise) {
      // Non-blocking background refresh when serving valid warm disk cache
      void this.syncAll(false);
    }
  }

  public getStatus(): SyncStatus {
    return { ...this.status };
  }

  public async syncAll(force = true): Promise<SyncStatus> {
    if (this.syncPromise) {
      await this.syncPromise;
      return this.getStatus();
    }

    if (!force && this.currentSnapshot && this.status.lastSyncedAt) {
      const age = Date.now() - Date.parse(this.status.lastSyncedAt);
      if (age < SYNC_TTL_MS) return this.getStatus();
    }

    this.status.isSyncing = true;
    this.status.lastError = null;

    this.syncPromise = (async () => {
      try {
        console.log('[NepseRealData] Synchronizing live NEPSE datasets from yonepse, viking303/nepse-data, and NRB APIs...');

        const [
          nepseDataRaw,
          sectorCodesRaw,
          financialsRaw,
          financialsMetaRaw,
          profilesRaw,
          dividendsRaw,
          marketSummaryRaw,
          marketIndicesRaw,
          marketStatusRaw,
          marketHistoryRaw,
          ltpManifestRaw,
          indicesManifestRaw,
          fsManifestRaw,
          fsBrokersRaw,
          fsStocksRaw,
          sharehubBrokersRaw,
          vikingUpdatedTxt,
          vikingPriceFilesRaw,
          vikingFsFilesRaw,
          noticesRaw,
          disclosuresRaw,
          exchangeMsgRaw,
          upcomingIpoRaw,
          nrbForexRaw,
          nrbMonetaryPostsRaw,
          nrbSupervisionPostsRaw
        ] = await Promise.all([
          fetchJsonWithTimeout<any[]>(`${YONEPSE_RAW}/nepse_data.json`),
          fetchJsonWithTimeout<Record<string, Array<{ symbol: string; name: string }>>>(`${YONEPSE_RAW}/other/sector_codes.json`),
          fetchJsonWithTimeout<any[]>(`${YONEPSE_RAW}/company/financials.json`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/company/metadata.json`),
          fetchJsonWithTimeout<any[]>(`${YONEPSE_RAW}/company/profiles.json`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/dividend/history.json`),
          fetchJsonWithTimeout<Array<{ detail: string; value: number }>>(`${YONEPSE_RAW}/market/summary.json`),
          fetchJsonWithTimeout<any[]>(`${YONEPSE_RAW}/market/indices.json`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/market/status.json`),
          fetchJsonWithTimeout<any[]>(`${YONEPSE_RAW}/market/history.json`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/ltp/manifest.json`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/indices/manifest.json`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/floor_sheet/manifest.json`),
          fetchJsonWithTimeout<Record<string, string>>(`${YONEPSE_RAW}/floor_sheet/lookups/brokers.json`),
          fetchJsonWithTimeout<Record<string, { symbol: string; name: string }>>(`${YONEPSE_RAW}/floor_sheet/lookups/stocks.json`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/sharehub_brokers.json`),
          fetchTextWithTimeout(`${VIKING_RAW}/last_updated.txt`),
          fetchJsonWithTimeout<any[]>(`${VIKING_API}/daily_price_data`),
          fetchJsonWithTimeout<any[]>(`${VIKING_API}/nepse_daily_floorsheet`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/notify/notices.json`),
          fetchJsonWithTimeout<any[]>(`${YONEPSE_RAW}/notify/disclosures.json`),
          fetchJsonWithTimeout<any[]>(`${YONEPSE_RAW}/notify/exchange_messages.json`),
          fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/ipo/upcoming.json`),
          fetchJsonWithTimeout<any>(`${NRB_API_BASE}/forex/v1/rates?from=${this.daysAgoIso(14)}&to=${this.todayIso()}&page=1&per_page=10`),
          fetchJsonWithTimeout<any>(`${NRB_API_BASE}/app/v1/posts?slug=monetary-policy&page=1&per_page=8`),
          fetchJsonWithTimeout<any>(`${NRB_API_BASE}/app/v1/posts?slug=enforcement-action&page=1&per_page=8`)
        ]);

        // 1. Sector codes & company names
        if (sectorCodesRaw && typeof sectorCodesRaw === 'object') {
          const secMap: Record<string, NepseSector> = {};
          const nameMap: Record<string, string> = {};
          for (const [secName, list] of Object.entries(sectorCodesRaw)) {
            const normSec = normalizeSectorName(secName);
            if (Array.isArray(list)) {
              for (const item of list) {
                if (item?.symbol) {
                  const sym = item.symbol.toUpperCase();
                  secMap[sym] = normSec;
                  if (item.name) nameMap[sym] = item.name;
                }
              }
            }
          }
          this.sectorBySymbol = secMap;
          this.companyNameBySymbol = nameMap;
        }

        // 2. Financials & metadata
        if (financialsMetaRaw) this.financialsMeta = financialsMetaRaw;
        if (Array.isArray(financialsRaw)) {
          const finMap: Record<string, any[]> = {};
          for (const entry of financialsRaw) {
            if (entry?.symbol && Array.isArray(entry.reports)) {
              finMap[entry.symbol.toUpperCase()] = entry.reports;
            }
          }
          this.financialsBySymbol = finMap;
        }

        // 3. Profiles
        if (Array.isArray(profilesRaw)) {
          const profMap: Record<string, any> = {};
          for (const p of profilesRaw) {
            if (p?.symbol) profMap[p.symbol.toUpperCase()] = p;
          }
          this.profilesBySymbol = profMap;
        }

        // 4. Dividend history (normalize array/tuple rows from yonepse)
        if (dividendsRaw && dividendsRaw.records && typeof dividendsRaw.records === 'object') {
          const divMap: Record<string, CorporateAction[]> = {};
          for (const [symRaw, rowsRaw] of Object.entries(dividendsRaw.records)) {
            const sym = symRaw.toUpperCase();
            const parsed: CorporateAction[] = [];
            if (Array.isArray(rowsRaw)) {
              for (const entry of rowsRaw) {
                // Format observed: ["0", [stockId, bonus, cash, total, announce, bookclose, fiscalYear]]
                const tuple = Array.isArray(entry) && Array.isArray(entry[1]) ? entry[1] : Array.isArray(entry) ? entry : null;
                if (!tuple) continue;
                const bonus = toNum(tuple[1], 0);
                const cash = toNum(tuple[2], 0);
                const total = toNum(tuple[3], bonus + cash);
                const announce = String(tuple[4] || '');
                const bookclose = String(tuple[5] || announce || '');
                const fy = String(tuple[6] || '');
                parsed.push({
                  year: announce ? announce.slice(0, 4) : fy,
                  fiscalYear: fy ? `FY ${fy}` : 'N/A',
                  bonusSharePercent: bonus,
                  cashDividendPercent: cash,
                  totalDividendPercent: total,
                  bookClosureDate: bookclose || '—',
                  agmDate: announce || '—'
                });
              }
            }
            if (parsed.length > 0) {
              parsed.sort((a, b) => (b.fiscalYear || '').localeCompare(a.fiscalYear || ''));
              divMap[sym] = parsed;
            }
          }
          this.dividendsBySymbol = divMap;
        }

        // 5. Manifests & Viking dates + Kaggle Archive scan
        if (ltpManifestRaw) this.ltpManifest = ltpManifestRaw;
        if (indicesManifestRaw) this.indicesManifest = indicesManifestRaw;
        if (fsManifestRaw) this.floorsheetManifest = fsManifestRaw;

        if (Array.isArray(vikingPriceFilesRaw)) {
          this.vikingPriceDates = vikingPriceFilesRaw
            .map((f) => {
              const m = String(f?.name || '').match(/^data_(\d{4}-\d{2}-\d{2})_todays_price\.csv$/);
              return m ? m[1] : null;
            })
            .filter((d): d is string => Boolean(d))
            .sort();
        }
        if (Array.isArray(vikingFsFilesRaw)) {
          this.vikingFloorsheetDates = vikingFsFilesRaw
            .map((f) => {
              const m = String(f?.name || '').match(/^floorsheet_(\d{4}-\d{2}-\d{2})\.csv$/);
              return m ? m[1] : null;
            })
            .filter((d): d is string => Boolean(d))
            .sort();
        }

        // 6. Brokers lookup
        const brokers: Record<number, NepseBroker> = {};
        if (fsBrokersRaw && typeof fsBrokersRaw === 'object') {
          for (const [idStr, bName] of Object.entries(fsBrokersRaw)) {
            const bNo = Number(idStr);
            if (!Number.isNaN(bNo) && bName) {
              brokers[bNo] = {
                brokerNo: bNo,
                name: String(bName),
                location: 'Kathmandu, Nepal',
                status: 'Active'
              };
            }
          }
        }
        if (sharehubBrokersRaw?.enrichment && typeof sharehubBrokersRaw.enrichment === 'object') {
          for (const [idStr, info] of Object.entries<any>(sharehubBrokersRaw.enrichment)) {
            const bNo = Number(idStr);
            if (!Number.isNaN(bNo) && brokers[bNo] && info?.address) {
              brokers[bNo].location = String(info.address);
            }
          }
        }
        this.brokersMap = brokers;
        if (fsStocksRaw) this.stockIdToSymbol = fsStocksRaw;

        // 7. Fetch latest 2 monthly LTP shards for real 30-day sparklines & correlation matrix
        const months = this.ltpManifest?.availableMonths || [];
        const recentMonths = months.slice(-2);
        for (const m of recentMonths) {
          await this.loadLtpMonthlyShard(m, true);
        }

        // 8. Fetch latest Viking daily price CSV (rich OHLCV, VWAP, Prev Close, 120D/180D MA, 52W High/Low)
        const latestVikingPriceDate = this.vikingPriceDates[this.vikingPriceDates.length - 1] || null;
        let vikingRows: Array<Record<string, string>> = [];
        if (latestVikingPriceDate) {
          const csvText = await fetchTextWithTimeout(`${VIKING_RAW}/daily_price_data/data_${latestVikingPriceDate}_todays_price.csv`);
          if (csvText) {
            vikingRows = parseCsvRecords(csvText);
            writeJsonCache(`viking_price_${latestVikingPriceDate}.json`, vikingRows);
          }
        }

        // 9. Determine best active trading date & reconcile stocks
        const yonepseLatestDate = this.ltpManifest?.latestDate || (Array.isArray(marketHistoryRaw) && marketHistoryRaw[0]?.businessDate) || latestVikingPriceDate || this.todayIso();
        const activeDate = latestVikingPriceDate && latestVikingPriceDate >= yonepseLatestDate ? latestVikingPriceDate : yonepseLatestDate;

        const mergedStocks = this.reconcileStocks({
          yonepseQuotes: Array.isArray(nepseDataRaw) ? nepseDataRaw : [],
          vikingRows,
          recentMonths
        });

        // 10. Build Market Summary from real indices & market summary
        const summaryObj = this.buildMarketSummary({
          marketSummaryRaw: Array.isArray(marketSummaryRaw) ? marketSummaryRaw : [],
          marketHistoryRaw: Array.isArray(marketHistoryRaw) ? marketHistoryRaw : [],
          marketIndicesRaw: Array.isArray(marketIndicesRaw) ? marketIndicesRaw : [],
          marketStatusRaw,
          stocks: mergedStocks,
          activeDate
        });

        const nowIso = new Date().toISOString();
        this.currentSnapshot = {
          id: `snap_${activeDate.replace(/-/g, '_')}`,
          date: activeDate,
          displayDate: formatDisplayDate(activeDate),
          eventName: summaryObj.marketStatus === 'OPEN' ? 'Live NEPSE Trading Session' : 'Verified NEPSE Closing Session',
          eraDescription: `Synchronized from yonepse JSON store and viking303/nepse-data CSV archives as of ${formatDisplayDate(activeDate)}.`,
          category: 'CURRENT_SESSION',
          marketSummary: summaryObj,
          stocks: mergedStocks,
          totalListedSecurities: mergedStocks.length,
          indices: Array.isArray(marketIndicesRaw) ? marketIndicesRaw : [],
          syncMeta: {
            lastSyncedAt: nowIso,
            sourceLabel: 'yonepse + viking303/nepse-data'
          }
        };

        // 11. Fetch latest floorsheet (prefer timestamped yonepse JSON, supplement with viking CSV)
        const latestFsDate = this.floorsheetManifest?.latestDate || this.vikingFloorsheetDates[this.vikingFloorsheetDates.length - 1] || activeDate;
        const trades = await this.fetchAndCacheFloorsheetForDate(latestFsDate, true);
        this.activeFloorsheetDate = latestFsDate;
        this.activeFloorsheetTrades = trades;
        writeJsonCache('latest_floorsheet.json', { date: latestFsDate, trades });

        // 12. Macro FX & Regulatory Disclosures (NRB + NEPSE + IPO)
        const macroPayload = this.buildMacroRegulatoryPayload({
          activeDate,
          nrbForexRaw,
          nrbMonetaryPostsRaw,
          nrbSupervisionPostsRaw,
          noticesRaw,
          disclosuresRaw: Array.isArray(disclosuresRaw) ? disclosuresRaw : [],
          exchangeMsgRaw: Array.isArray(exchangeMsgRaw) ? exchangeMsgRaw : [],
          upcomingIpoRaw
        });
        this.macroRegulatory = macroPayload;
        writeJsonCache('macro_regulatory.json', macroPayload);

        // Persist bundle to disk
        writeJsonCache('current_snapshot.json', this.currentSnapshot);
        writeJsonCache('lookups_bundle.json', {
          sectorBySymbol: this.sectorBySymbol,
          companyNameBySymbol: this.companyNameBySymbol,
          financialsBySymbol: this.financialsBySymbol,
          financialsMeta: this.financialsMeta,
          profilesBySymbol: this.profilesBySymbol,
          dividendsBySymbol: this.dividendsBySymbol,
          ltpManifest: this.ltpManifest,
          indicesManifest: this.indicesManifest,
          floorsheetManifest: this.floorsheetManifest,
          vikingPriceDates: this.vikingPriceDates,
          vikingFloorsheetDates: this.vikingFloorsheetDates,
          brokersMap: this.brokersMap,
          stockIdToSymbol: this.stockIdToSymbol
        });

        const sourcesMeta = {
          yonepseUpdated: ltpManifestRaw?.latestDate || null,
          vikingUpdated: vikingUpdatedTxt ? vikingUpdatedTxt.trim() : latestVikingPriceDate,
          nrbForexDate: macroPayload.forexDate,
          nrbPostsCount: macroPayload.nrbDocuments.length
        };
        writeJsonCache('sync_meta.json', { lastSyncedAt: nowIso, sources: sourcesMeta });

        this.status = {
          initialized: true,
          isSyncing: false,
          lastSyncedAt: nowIso,
          activeDate,
          lastError: null,
          totalStocks: mergedStocks.length,
          totalFloorsheetTrades: trades.length,
          totalBrokers: Object.keys(this.brokersMap).length,
          sources: sourcesMeta
        };

        console.log(
          `[NepseRealData] Sync complete: ${mergedStocks.length} stocks (${activeDate}), ${trades.length} floorsheet prints (${latestFsDate}), ${Object.keys(this.brokersMap).length} brokers.`
        );
      } catch (err: any) {
        console.error('[NepseRealData] Sync error:', err);
        this.status.isSyncing = false;
        this.status.lastError = err?.message || 'Synchronization with upstream NEPSE datasets failed.';
      } finally {
        this.syncPromise = null;
      }
    })();

    await this.syncPromise;
    return this.getStatus();
  }

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private daysAgoIso(days: number): string {
    const d = new Date(Date.now() - days * 86400000);
    return d.toISOString().slice(0, 10);
  }

  private async loadLtpMonthlyShard(month: string, forceRefresh = false): Promise<any | null> {
    if (!forceRefresh && this.ltpMonthlyCache[month]) return this.ltpMonthlyCache[month];
    const cacheFile = `ltp_${month}.json`;
    if (!forceRefresh) {
      const disk = readJsonCache<any>(cacheFile);
      if (disk) {
        this.ltpMonthlyCache[month] = disk;
        return disk;
      }
    }
    const remote = await fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/ltp/monthly/${month}.json`);
    if (remote) {
      this.ltpMonthlyCache[month] = remote;
      writeJsonCache(cacheFile, remote);
      return remote;
    }
    const fallbackDisk = readJsonCache<any>(cacheFile);
    if (fallbackDisk) {
      this.ltpMonthlyCache[month] = fallbackDisk;
      return fallbackDisk;
    }
    return null;
  }

  private async loadIndicesMonthlyShard(month: string): Promise<any | null> {
    const cacheFile = `indices_${month}.json`;
    const disk = readJsonCache<any>(cacheFile);
    if (disk) return disk;
    const remote = await fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/indices/monthly/${month}.json`);
    if (remote) {
      writeJsonCache(cacheFile, remote);
      return remote;
    }
    return null;
  }

  private getLatestFinancialMetrics(symbol: string): {
    pe: number;
    eps: number;
    bookValue: number;
    paidUpCapital: number;
    quarterlyFinancials: { quarter: string; revenue: number; net_income: number }[];
  } {
    const reports = this.financialsBySymbol[symbol] || [];
    if (reports.length === 0) {
      return { pe: 0, eps: 0, bookValue: 0, paidUpCapital: 0, quarterlyFinancials: [] };
    }

    const latest = reports[0];
    const quarterly = reports
      .slice(0, 4)
      .reverse()
      .map((r: any) => ({
        quarter: `${r.quarter ? String(r.quarter).replace(' Quarter', 'Q') : 'FY'} ${r.fy_nepali || r.fy || ''}`.trim(),
        revenue: Math.round((toNum(r.paid_up_capital, 0) / 10000000) * 100) / 100, // Crores reference
        net_income: Math.round((toNum(r.profit, 0) / 10000000) * 100) / 100
      }));

    return {
      pe: Math.round(toNum(latest.pe, 0) * 100) / 100,
      eps: Math.round(toNum(latest.eps, 0) * 100) / 100,
      bookValue: Math.round(toNum(latest.net_worth_per_share, 0) * 100) / 100,
      paidUpCapital: toNum(latest.paid_up_capital, 0),
      quarterlyFinancials: quarterly
    };
  }

  private computeDividendYield(symbol: string, ltp: number): number {
    const actions = this.dividendsBySymbol[symbol];
    if (!actions || actions.length === 0 || ltp <= 0) return 0;
    const latest = actions[0];
    // Par value on NEPSE equities is generally NPR 100 (or NPR 10 for mutual funds)
    const par = this.sectorBySymbol[symbol] === 'Mutual Funds' ? 10 : 100;
    const cashPerShare = (latest.totalDividendPercent / 100) * par;
    return Math.round((cashPerShare / ltp) * 10000) / 100;
  }

  private getSeriesFromShards(symbol: string, months: string[]): Array<{ date: string; price: number }> {
    const pts: Array<{ date: string; price: number }> = [];
    for (const m of months) {
      const shard = this.ltpMonthlyCache[m];
      if (!shard || !Array.isArray(shard.dates) || !shard.series) continue;
      const rows = shard.series[symbol];
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        const dateIdx = row[0];
        const dateStr = shard.dates[dateIdx];
        const price = toNum(row[1], 0);
        if (dateStr && price > 0) {
          pts.push({ date: dateStr, price });
        }
      }
    }
    return pts.slice(-30);
  }

  private reconcileStocks(params: {
    yonepseQuotes: any[];
    vikingRows: Array<Record<string, string>>;
    recentMonths: string[];
  }): NepseStock[] {
    const vikingMap = new Map<string, Record<string, string>>();
    for (const row of params.vikingRows) {
      const sym = (row['Symbol'] || '').trim().toUpperCase();
      if (sym) vikingMap.set(sym, row);
    }

    const yonepseMap = new Map<string, any>();
    for (const q of params.yonepseQuotes) {
      const sym = String(q?.symbol || '').trim().toUpperCase();
      if (sym) yonepseMap.set(sym, q);
    }

    const allSymbols = new Set<string>([...vikingMap.keys(), ...yonepseMap.keys()]);
    const stocks: NepseStock[] = [];

    for (const sym of allSymbols) {
      const yq = yonepseMap.get(sym);
      const vk = vikingMap.get(sym);

      const ltp = vk ? toNum(vk['LTP'] || vk['Close'], toNum(yq?.ltp, 0)) : toNum(yq?.ltp, 0);
      if (ltp <= 0) continue;

      const prevClose = vk
        ? toNum(vk['Prev. Close'], toNum(yq?.previous_close, ltp))
        : toNum(yq?.previous_close, ltp);
      const change = vk && vk['Diff'] !== undefined && vk['Diff'] !== ''
        ? toNum(vk['Diff'], ltp - prevClose)
        : toNum(yq?.change, Math.round((ltp - prevClose) * 100) / 100);
      const changePercent = vk && (vk['Diff %'] || vk['% Change'])
        ? toNum(vk['Diff %'] || vk['% Change'], prevClose > 0 ? (change / prevClose) * 100 : 0)
        : toNum(yq?.percent_change, prevClose > 0 ? Math.round(((ltp - prevClose) / prevClose) * 10000) / 100 : 0);

      const high = vk ? toNum(vk['High'], toNum(yq?.high, ltp)) : toNum(yq?.high, ltp);
      const low = vk ? toNum(vk['Low'], toNum(yq?.low, ltp)) : toNum(yq?.low, ltp);
      const open = vk ? toNum(vk['Open'], prevClose || ltp) : prevClose || ltp;
      const volume = vk ? toNum(vk['Qty.'], toNum(yq?.volume, 0)) : toNum(yq?.volume, 0);
      const turnover = vk ? toNum(vk['Turnover'], toNum(yq?.turnover, volume * ltp)) : toNum(yq?.turnover, volume * ltp);
      const high52w = vk ? toNum(vk['52 Weeks High'], high || ltp) : high || ltp;
      const low52w = vk ? toNum(vk['52 Weeks Low'], low || ltp) : low || ltp;

      const sector = this.sectorBySymbol[sym] || 'Others';
      const name = String(yq?.name || this.companyNameBySymbol[sym] || sym).trim();
      const fin = this.getLatestFinancialMetrics(sym);
      const divYield = this.computeDividendYield(sym, ltp);

      // Compute market cap in Crores from real Paid-Up Capital (face value NPR 100 or 10 for Mutual Funds)
      let marketCapCrores = 0;
      if (yq?.market_cap && toNum(yq.market_cap, 0) > 0) {
        marketCapCrores = Math.round((toNum(yq.market_cap) / 10000000) * 100) / 100;
      } else if (fin.paidUpCapital > 0) {
        const par = sector === 'Mutual Funds' ? 10 : 100;
        const listedShares = fin.paidUpCapital / par;
        marketCapCrores = Math.round(((listedShares * ltp) / 10000000) * 100) / 100;
      }

      const hist30 = this.getSeriesFromShards(sym, params.recentMonths);
      const hist4m = hist30.length > 0
        ? hist30.slice(-4).map((p) => ({ date: p.date.slice(5), price: p.price }))
        : [{ date: 'Latest', price: ltp }];

      const insights: string[] = [];
      if (vk && toNum(vk['VWAP'], 0) > 0) {
        insights.push(`Session VWAP: NPR ${toNum(vk['VWAP']).toFixed(2)} | Range: NPR ${low.toFixed(1)}–${high.toFixed(1)}`);
      }
      if (vk && toNum(vk['120 Days'], 0) > 0) {
        insights.push(`120-Day Avg: NPR ${toNum(vk['120 Days']).toFixed(2)} | 180-Day Avg: NPR ${toNum(vk['180 Days']).toFixed(2)}`);
      }
      if (fin.eps !== 0 || fin.bookValue > 0) {
        insights.push(`Reported EPS: NPR ${fin.eps.toFixed(2)} | Net Worth: NPR ${fin.bookValue.toFixed(2)}`);
      }
      if (this.dividendsBySymbol[sym]?.length) {
        const latestDiv = this.dividendsBySymbol[sym][0];
        insights.push(`Latest Declared Dividend (${latestDiv.fiscalYear}): ${latestDiv.totalDividendPercent}% (${latestDiv.bonusSharePercent}% Bonus, ${latestDiv.cashDividendPercent}% Cash)`);
      }

      stocks.push({
        symbol: sym,
        name,
        sector,
        ltp: Math.round(ltp * 100) / 100,
        change: Math.round(change * 100) / 100,
        changePercent: Math.round(changePercent * 100) / 100,
        high,
        low,
        open,
        previousClose: prevClose,
        volume,
        turnover,
        marketCapCrores,
        peRatio: fin.pe,
        eps: fin.eps,
        bookValue: fin.bookValue,
        dividendYield: divYield,
        high52w,
        low52w,
        historicalPrices: hist4m,
        quarterlyFinancials: fin.quarterlyFinancials,
        description: `${name} (${sym}) — Listed on Nepal Stock Exchange (${sector} Sector).`,
        keyInsights: insights.length > 0 ? insights : [`Verified market quote synchronized for ${sym} (${sector}).`]
      });
    }

    // Order primarily by turnover descending for clean screener UX
    stocks.sort((a, b) => b.turnover - a.turnover);
    return stocks;
  }

  private buildMarketSummary(params: {
    marketSummaryRaw: Array<{ detail: string; value: number }>;
    marketHistoryRaw: any[];
    marketIndicesRaw: any[];
    marketStatusRaw: any;
    stocks: NepseStock[];
    activeDate: string;
  }): MarketSummary {
    const nepseIdx = params.marketIndicesRaw.find((i) => String(i?.index || '').toLowerCase() === 'nepse index') || params.marketIndicesRaw[0];
    const sensIdx = params.marketIndicesRaw.find((i) => String(i?.index || '').toLowerCase() === 'sensitive index') || nepseIdx;

    // Prefer full-day market history when intraday summary is early-session tiny, or use summary when available
    const latestHist = params.marketHistoryRaw[0];
    const sumTurnoverObj = params.marketSummaryRaw.find((r) => /turnover/i.test(r.detail));
    const sumSharesObj = params.marketSummaryRaw.find((r) => /traded shares/i.test(r.detail));
    const sumTxObj = params.marketSummaryRaw.find((r) => /transactions/i.test(r.detail));

    const stocksTotalTurnover = params.stocks.reduce((acc, s) => acc + s.turnover, 0);
    const stocksTotalVol = params.stocks.reduce((acc, s) => acc + s.volume, 0);

    const rawTurnover = Math.max(
      toNum(sumTurnoverObj?.value, 0),
      toNum(latestHist?.totalTurnover, 0),
      stocksTotalTurnover
    );
    const rawShares = Math.max(
      toNum(sumSharesObj?.value, 0),
      toNum(latestHist?.totalTradedShares, 0),
      stocksTotalVol
    );
    const rawTx = Math.max(
      toNum(sumTxObj?.value, 0),
      toNum(latestHist?.totalTransactions, 0)
    );

    const isOpen = Boolean(params.marketStatusRaw?.is_open);

    return {
      nepseIndex: toNum(nepseIdx?.currentValue ?? nepseIdx?.close, 0),
      nepseChange: toNum(nepseIdx?.change, 0),
      nepseChangePercent: toNum(nepseIdx?.perChange, 0),
      sensitiveIndex: toNum(sensIdx?.currentValue ?? sensIdx?.close, 0),
      sensitiveChange: toNum(sensIdx?.change, 0),
      sensitiveChangePercent: toNum(sensIdx?.perChange, 0),
      turnoverArba: Math.round((rawTurnover / 1_000_000_000) * 100) / 100,
      totalSharesTraded: Math.round(rawShares),
      totalTransactions: Math.round(rawTx),
      marketStatus: isOpen ? 'OPEN' : 'CLOSED',
      lastUpdated: `${params.activeDate} NPT`
    };
  }

  private async fetchAndCacheFloorsheetForDate(date: string, preferFresh = false): Promise<NepseFloorSheetTrade[]> {
    const cacheFile = `fs_${date}.json`;
    if (!preferFresh) {
      const disk = readJsonCache<NepseFloorSheetTrade[]>(cacheFile);
      if (disk && disk.length > 0) return disk;
    }

    // 1. Check local Kaggle drop-in directory first for archival CSVs
    const localKagglePath = path.join(KAGGLE_ARCHIVE_DIR, `floorsheet_${date}.csv`);
    if (fs.existsSync(localKagglePath)) {
      const csvText = fs.readFileSync(localKagglePath, 'utf-8');
      const parsed = this.parseVikingFloorsheetCsv(csvText);
      if (parsed.length > 0) {
        writeJsonCache(cacheFile, parsed);
        return parsed;
      }
    }

    // 2. Try yonepse daily timestamped floorsheet JSON first
    const yonepseFs = await fetchJsonWithTimeout<any>(`${YONEPSE_RAW}/floor_sheet/daily/${date}.json`, 20000);
    if (yonepseFs && Array.isArray(yonepseFs.transactions) && yonepseFs.transactions.length > 0) {
      const parsed: NepseFloorSheetTrade[] = [];
      for (const tx of yonepseFs.transactions) {
        const stockIdStr = String(tx[1]);
        const sym = this.stockIdToSymbol[stockIdStr]?.symbol;
        if (!sym) continue;
        parsed.push({
          tradeId: toNum(tx[0], 0),
          buyerBroker: toNum(tx[2], 0),
          sellerBroker: toNum(tx[3], 0),
          quantity: toNum(tx[4], 0),
          rate: toNum(tx[5], 0),
          amount: toNum(tx[6], 0),
          time: String(tx[7] || '15:00:00'),
          symbol: sym
        });
      }
      if (parsed.length > 0) {
        writeJsonCache(cacheFile, parsed);
        return parsed;
      }
    }

    // 3. Fallback to viking303/nepse-data daily floorsheet CSV
    const vikingCsv = await fetchTextWithTimeout(`${VIKING_RAW}/nepse_daily_floorsheet/floorsheet_${date}.csv`, 25000);
    if (vikingCsv) {
      const parsed = this.parseVikingFloorsheetCsv(vikingCsv);
      if (parsed.length > 0) {
        writeJsonCache(cacheFile, parsed);
        return parsed;
      }
    }

    const diskFallback = readJsonCache<NepseFloorSheetTrade[]>(cacheFile);
    return diskFallback || [];
  }

  private parseVikingFloorsheetCsv(csvText: string): NepseFloorSheetTrade[] {
    const rows = parseCsvRecords(csvText);
    const total = rows.length || 1;
    return rows
      .map((r, idx) => {
        const sym = (r['Symbol'] || '').trim().toUpperCase();
        const txNo = toNum(r['Transact. No.'] || r['Contract Id'] || r['#'], idx + 1);
        // Derive deterministic chronological HH:MM:SS across NEPSE 11:00–15:00 session if CSV omits timestamps
        const secOffset = Math.floor(((total - idx) / total) * (4 * 3600));
        const absSec = 11 * 3600 + secOffset;
        const hh = String(Math.floor(absSec / 3600)).padStart(2, '0');
        const mm = String(Math.floor((absSec % 3600) / 60)).padStart(2, '0');
        const ss = String(absSec % 60).padStart(2, '0');
        return {
          tradeId: txNo,
          time: `${hh}:${mm}:${ss}`,
          symbol: sym,
          buyerBroker: toNum(r['Buyer'], 0),
          sellerBroker: toNum(r['Seller'], 0),
          quantity: toNum(r['Quantity'], 0),
          rate: toNum(r['Rate'], 0),
          amount: toNum(r['Amount'], 0)
        };
      })
      .filter((t) => t.symbol.length > 0 && t.quantity > 0);
  }

  private buildMacroRegulatoryPayload(params: {
    activeDate: string;
    nrbForexRaw: any;
    nrbMonetaryPostsRaw: any;
    nrbSupervisionPostsRaw: any;
    noticesRaw: any;
    disclosuresRaw: any[];
    exchangeMsgRaw: any[];
    upcomingIpoRaw: any;
  }): MacroRegulatoryPayload {
    // 1. Parse NRB Forex rates
    let forexDate: string | null = null;
    const forexRates: NrbForexRate[] = [];
    const payloads = params.nrbForexRaw?.data?.payload;
    if (Array.isArray(payloads) && payloads.length > 0) {
      const latestDay = payloads[payloads.length - 1];
      forexDate = latestDay.date || null;
      if (Array.isArray(latestDay.rates)) {
        for (const r of latestDay.rates) {
          forexRates.push({
            iso3: r?.currency?.iso3 || '',
            name: r?.currency?.name || '',
            unit: toNum(r?.currency?.unit, 1),
            buy: toNum(r?.buy, 0),
            sell: toNum(r?.sell, 0)
          });
        }
      }
    }

    // 2. Parse NRB Publications API
    const nrbDocs: MacroRegulatoryPayload['nrbDocuments'] = [];
    const collectPosts = (raw: any, catLabel: string) => {
      const list = raw?.data?.payload;
      if (!Array.isArray(list)) return;
      for (const p of list) {
        if (!p?.post_title) continue;
        nrbDocs.push({
          title: String(p.post_title),
          date: String(p.post_date || ''),
          category: catLabel,
          department: String(p.post_type || 'NRB'),
          fileUrl: String(p.slug || 'https://www.nrb.org.np'),
          fileType: String(p.file_type || 'pdf'),
          fileSize: String(p.filesize || '')
        });
      }
    };
    collectPosts(params.nrbMonetaryPostsRaw, 'Monetary Policy');
    collectPosts(params.nrbSupervisionPostsRaw, 'Enforcement & Supervision');

    // 3. Parse NEPSE Disclosures
    const disclosures: RealDisclosureItem[] = params.disclosuresRaw.slice(0, 60).map((d: any) => ({
      id: `disc_${d.id}`,
      symbol: String(d.symbol || 'NEPSE').toUpperCase(),
      title: String(d.title || 'Corporate Disclosure'),
      body: d.documents?.[0]?.submittedDate
        ? `Filed on ${d.documents[0].submittedDate} via ${d.source || 'NEPSE Disclosures'}.`
        : String(d.source || 'NEPSE Corporate Disclosure'),
      publishedAt: String(d.publishedAt || params.activeDate),
      source: 'NEPSE Official',
      category: 'DISCLOSURE',
      documentUrl: d.documents?.[0]?.fileUrl || 'https://www.nepalstock.com/corporatedisclosures'
    }));

    // 4. Parse Exchange Messages + General Notices
    const exchangeNotices: RealDisclosureItem[] = [];
    for (const m of params.exchangeMsgRaw.slice(0, 40)) {
      exchangeNotices.push({
        id: `exmsg_${m.id}`,
        symbol: String(m.symbol || 'MARKET').toUpperCase(),
        title: String(m.title || 'Exchange Notice'),
        body: String(m.body || ''),
        publishedAt: String(m.publishedAt || params.activeDate),
        source: 'NEPSE Exchange Message',
        category: 'EXCHANGE_NOTICE',
        documentUrl: 'https://www.nepalstock.com.np/notices'
      });
    }
    const generalNotices = Array.isArray(params.noticesRaw?.general) ? params.noticesRaw.general : [];
    for (const g of generalNotices.slice(0, 15)) {
      exchangeNotices.push({
        id: `gen_${g.id}`,
        symbol: 'NEPSE',
        title: String(g.title || 'NEPSE Notice'),
        body: String(g.body || '').replace(/<[^>]+>/g, ''),
        publishedAt: params.activeDate,
        source: 'NEPSE Official',
        category: 'EXCHANGE_NOTICE',
        documentUrl: 'https://www.nepalstock.com.np/notices'
      });
    }

    // 5. Upcoming IPOs
    const upcomingIpos = Array.isArray(params.upcomingIpoRaw)
      ? params.upcomingIpoRaw
      : Array.isArray(params.upcomingIpoRaw?.items)
      ? params.upcomingIpoRaw.items
      : Array.isArray(params.upcomingIpoRaw?.data)
      ? params.upcomingIpoRaw.data
      : [];

    return {
      asOfDate: params.activeDate,
      forexDate,
      forexRates,
      nrbDocuments: nrbDocs,
      disclosures,
      exchangeNotices,
      upcomingIpos,
      institutionalPortals: [
        {
          institution: 'SEBON',
          title: 'SEBON Prospectus & Public Issues Data (XLSX)',
          url: 'https://www.sebon.gov.np/public-issues-data',
          format: 'XLSX / PDF',
          description: 'Official Securities Board of Nepal public issue approvals, IPO pipeline, and regulatory circulars.'
        },
        {
          institution: 'Nepal Rastra Bank',
          title: 'NRB Database on Nepalese Economy & Monetary Policy',
          url: 'https://www.nrb.org.np/database-on-nepalese-economy/',
          format: 'REST API / XLSX',
          description: 'Macroeconomic series, banking liquidity, policy repo rates, and official FOREX API.'
        },
        {
          institution: 'Ministry of Finance',
          title: 'Nepal Budget Speech, Finance Act & Economic Survey',
          url: 'https://mof.gov.np/category/budget-speech/',
          format: 'PDF',
          description: 'Annual Capital Gains Tax (CGT), share transaction taxes, and fiscal budget documents.'
        },
        {
          institution: 'Nepal Insurance Authority',
          title: 'Consolidated Insurers Quarterly Financials',
          url: 'https://nia.gov.np/financial-statement-insurers',
          format: 'XLSX / PDF',
          description: 'Aggregated quarterly financial statements for all life and non-life insurance firms.'
        },
        {
          institution: 'NEPSE Disclosures',
          title: 'Official Corporate Disclosures Archive',
          url: 'https://www.nepalstock.com/corporatedisclosures',
          format: 'PDF',
          description: 'Primary exchange filings, AGM notices, book closures, and quarterly financial statements.'
        }
      ]
    };
  }

  public async getAllSnapshotSummaries(): Promise<SnapshotSummaryItem[]> {
    await this.ensureInitialized();
    const list: SnapshotSummaryItem[] = [];
    const current = this.currentSnapshot;
    if (current) {
      list.push({
        id: current.id,
        date: current.date,
        displayDate: current.displayDate,
        eventName: current.eventName,
        category: 'CURRENT_SESSION',
        nepseIndex: current.marketSummary.nepseIndex,
        nepseChangePercent: current.marketSummary.nepseChangePercent,
        turnoverArba: current.marketSummary.turnoverArba,
        totalStocks: current.stocks.length,
        isCurrentSession: true,
        source: 'yonepse + viking303/nepse-data'
      });
    }

    // Scan local kaggle_archive for extra historical CSVs
    const kaggleDates: string[] = [];
    try {
      const files = fs.readdirSync(KAGGLE_ARCHIVE_DIR);
      for (const f of files) {
        const m = f.match(/^(?:data_|floorsheet_)(\d{4}-\d{2}-\d{2})/);
        if (m) kaggleDates.push(m[1]);
      }
    } catch {
      // ignore
    }

    const recentVikingDates = [...this.vikingPriceDates].reverse().slice(0, 30);
    for (const d of recentVikingDates) {
      if (current && d === current.date) continue;
      list.push({
        id: `snap_${d.replace(/-/g, '_')}`,
        date: d,
        displayDate: formatDisplayDate(d),
        eventName: 'Historical NEPSE Trading Session',
        category: 'DAILY_ARCHIVE',
        nepseIndex: current?.marketSummary.nepseIndex || 0,
        nepseChangePercent: 0,
        turnoverArba: 0,
        totalStocks: current?.stocks.length || 0,
        isCurrentSession: false,
        source: 'viking303/nepse-data CSV'
      });
    }

    for (const d of Array.from(new Set(kaggleDates)).sort().reverse()) {
      if (list.some((x) => x.date === d)) continue;
      list.push({
        id: `kaggle_${d.replace(/-/g, '_')}`,
        date: d,
        displayDate: formatDisplayDate(d),
        eventName: 'Archival Floorsheet CSV',
        category: 'KAGGLE_ARCHIVE',
        nepseIndex: 0,
        nepseChangePercent: 0,
        turnoverArba: 0,
        totalStocks: 0,
        isCurrentSession: false,
        source: 'Local Kaggle CSV Archive'
      });
    }

    return list;
  }

  public async getSnapshotByDate(date?: string): Promise<RealMarketSnapshotPayload> {
    await this.ensureInitialized();
    if (!date || (this.currentSnapshot && (date === this.currentSnapshot.date || date === this.currentSnapshot.id))) {
      return (
        this.currentSnapshot || {
          id: 'empty',
          date: this.todayIso(),
          displayDate: formatDisplayDate(this.todayIso()),
          eventName: 'Sync Pending',
          eraDescription: 'No snapshot cached yet.',
          category: 'CURRENT_SESSION',
          marketSummary: {
            nepseIndex: 0,
            nepseChange: 0,
            nepseChangePercent: 0,
            sensitiveIndex: 0,
            sensitiveChange: 0,
            sensitiveChangePercent: 0,
            turnoverArba: 0,
            totalSharesTraded: 0,
            totalTransactions: 0,
            marketStatus: 'CLOSED',
            lastUpdated: 'Pending Sync'
          },
          stocks: [],
          totalListedSecurities: 0,
          indices: [],
          syncMeta: { lastSyncedAt: this.status.lastSyncedAt, sourceLabel: 'Unavailable' }
        }
      );
    }

    const cleanDate = date.replace(/^snap_/, '').replace(/_/g, '-');
    const cacheFile = `viking_price_${cleanDate}.json`;
    let vikingRows = readJsonCache<Array<Record<string, string>>>(cacheFile);

    if (!vikingRows) {
      const localPath = path.join(KAGGLE_ARCHIVE_DIR, `data_${cleanDate}_todays_price.csv`);
      const csvText = fs.existsSync(localPath)
        ? fs.readFileSync(localPath, 'utf-8')
        : await fetchTextWithTimeout(`${VIKING_RAW}/daily_price_data/data_${cleanDate}_todays_price.csv`);
      if (csvText) {
        vikingRows = parseCsvRecords(csvText);
        writeJsonCache(cacheFile, vikingRows);
      }
    }

    if (!vikingRows || vikingRows.length === 0) {
      return this.currentSnapshot!;
    }

    const months = (this.ltpManifest?.availableMonths || []).slice(-2);
    const stocks = this.reconcileStocks({
      yonepseQuotes: [],
      vikingRows,
      recentMonths: months
    });

    const totalTurnover = stocks.reduce((s, x) => s + x.turnover, 0);
    const totalVol = stocks.reduce((s, x) => s + x.volume, 0);
    const nepseIdxForDate = await this.getNepseIndexForDate(cleanDate);

    return {
      id: `snap_${cleanDate.replace(/-/g, '_')}`,
      date: cleanDate,
      displayDate: formatDisplayDate(cleanDate),
      eventName: 'Historical NEPSE Closing Session',
      eraDescription: `Official daily price CSV archive from viking303/nepse-data for ${formatDisplayDate(cleanDate)}.`,
      category: 'DAILY_ARCHIVE',
      marketSummary: {
        nepseIndex: nepseIdxForDate ?? (this.currentSnapshot?.marketSummary.nepseIndex || 0),
        nepseChange: 0,
        nepseChangePercent: 0,
        sensitiveIndex: this.currentSnapshot?.marketSummary.sensitiveIndex || 0,
        sensitiveChange: 0,
        sensitiveChangePercent: 0,
        turnoverArba: Math.round((totalTurnover / 1_000_000_000) * 100) / 100,
        totalSharesTraded: Math.round(totalVol),
        totalTransactions: vikingRows.reduce((s, r) => s + toNum(r['Trans.'], 0), 0),
        marketStatus: 'CLOSED',
        lastUpdated: `${cleanDate} NPT`
      },
      stocks,
      totalListedSecurities: stocks.length,
      indices: [],
      syncMeta: {
        lastSyncedAt: this.status.lastSyncedAt,
        sourceLabel: 'viking303/nepse-data Historical CSV'
      }
    };
  }

  private async getNepseIndexForDate(date: string): Promise<number | null> {
    const month = date.slice(0, 7);
    const shard = await this.loadIndicesMonthlyShard(month);
    if (!shard || !Array.isArray(shard.dates) || !shard.series) return null;
    const idx = shard.dates.indexOf(date);
    if (idx < 0) return null;
    const nepseSeries = shard.series['NEPSE'] || shard.series['NEPSEIND'];
    if (!Array.isArray(nepseSeries)) return null;
    const row = nepseSeries.find((r: any[]) => r[0] === idx);
    return row ? toNum(row[1], 0) : null;
  }

  public async getAll30DayHistories(): Promise<Record<string, Array<{ date: string; price: number }>>> {
    await this.ensureInitialized();
    const months = (this.ltpManifest?.availableMonths || []).slice(-2);
    const result: Record<string, Array<{ date: string; price: number }>> = {};

    for (const m of months) {
      const shard = await this.loadLtpMonthlyShard(m);
      if (!shard || !Array.isArray(shard.dates) || !shard.series) continue;
      for (const [symRaw, rows] of Object.entries<any[]>(shard.series)) {
        const sym = symRaw.toUpperCase();
        if (!result[sym]) result[sym] = [];
        for (const r of rows) {
          const dStr = shard.dates[r[0]];
          const price = toNum(r[1], 0);
          if (dStr && price > 0) {
            result[sym].push({ date: dStr, price });
          }
        }
      }
    }

    for (const sym of Object.keys(result)) {
      result[sym].sort((a, b) => a.date.localeCompare(b.date));
      if (result[sym].length > 30) {
        result[sym] = result[sym].slice(-30);
      }
    }

    return result;
  }

  public async getStockDetail(symbolRaw: string, includeLiveWorker = false): Promise<RealStockDetailPayload> {
    await this.ensureInitialized();
    const symbol = symbolRaw.trim().toUpperCase();

    // Load last 12 months for accurate 30D + 1Y series, plus yearly sample across available months for 5Y/MAX
    const allMonths = this.ltpManifest?.availableMonths || [];
    const recent12Months = allMonths.slice(-12);
    // Sample 1 month per 6 months across earlier history for 5Y/MAX without slamming GitHub
    const olderMonths: string[] = [];
    for (let i = 0; i < Math.max(0, allMonths.length - 12); i += 4) {
      olderMonths.push(allMonths[i]);
    }
    const targetMonths = Array.from(new Set([...olderMonths, ...recent12Months])).sort();

    const shards = await Promise.all(targetMonths.map((m) => this.loadLtpMonthlyShard(m)));

    const fullPoints: Array<{ date: string; price: number; volume: number; turnover: number }> = [];
    for (const shard of shards) {
      if (!shard || !Array.isArray(shard.dates) || !shard.series) continue;
      const rows = shard.series[symbol];
      if (!Array.isArray(rows)) continue;
      for (const r of rows) {
        const dStr = shard.dates[r[0]];
        const ltp = toNum(r[1], 0);
        const vol = toNum(r[2], 0);
        const turn = toNum(r[3], 0);
        if (dStr && ltp > 0) {
          fullPoints.push({ date: dStr, price: ltp, volume: vol, turnover: turn });
        }
      }
    }
    fullPoints.sort((a, b) => a.date.localeCompare(b.date));

    const history30D = fullPoints.slice(-30);
    const toOhlcPoint = (p: { date: string; price: number; volume: number }): HistoricalPricePoint => ({
      date: p.date,
      open: p.price,
      high: p.price,
      low: p.price,
      close: p.price,
      volume: p.volume
    });

    const recent1YPoints = fullPoints.filter((p) => p.date >= this.daysAgoIso(365));
    const history1Y = (recent1YPoints.length > 0 ? recent1YPoints : history30D).map(toOhlcPoint);
    const recent5YPoints = fullPoints.filter((p) => p.date >= this.daysAgoIso(365 * 5));
    const history5Y = (recent5YPoints.length > 0 ? recent5YPoints : fullPoints).map(toOhlcPoint);
    const historyMAX = fullPoints.map(toOhlcPoint);

    let allTimeHigh = 0;
    let allTimeHighDate = '—';
    let allTimeLow = Number.POSITIVE_INFINITY;
    let allTimeLowDate = '—';
    for (const p of fullPoints) {
      if (p.price > allTimeHigh) {
        allTimeHigh = p.price;
        allTimeHighDate = p.date;
      }
      if (p.price < allTimeLow) {
        allTimeLow = p.price;
        allTimeLowDate = p.date;
      }
    }
    if (!Number.isFinite(allTimeLow)) allTimeLow = 0;

    // Financials + document URLs
    const docBase =
      this.financialsMeta.document_base_url ||
      'https://www.nepalstock.com.np/api/nots/security/fetchFiles?fileLocation=';
    const rawReports = this.financialsBySymbol[symbol] || [];
    const filingDocuments = rawReports.map((r: any) => ({
      fiscalYear: String(r.fy_nepali || r.fy || 'N/A'),
      quarter: String(r.quarter || r.type || 'Filing'),
      type: String(r.type || 'Report'),
      submittedDate: String(r.documents?.[0]?.submitted_date || ''),
      pe: r.pe !== null && r.pe !== undefined ? toNum(r.pe) : null,
      eps: r.eps !== null && r.eps !== undefined ? toNum(r.eps) : null,
      profit: r.profit !== null && r.profit !== undefined ? toNum(r.profit) : null,
      paidUpCapital: r.paid_up_capital !== null && r.paid_up_capital !== undefined ? toNum(r.paid_up_capital) : null,
      netWorthPerShare:
        r.net_worth_per_share !== null && r.net_worth_per_share !== undefined ? toNum(r.net_worth_per_share) : null,
      documentUrl: r.documents?.[0]?.path ? `${docBase}${encodeURIComponent(r.documents[0].path)}` : null
    }));

    const financials5Y: MultiYearFinancial[] = rawReports.slice(0, 8).map((r: any) => ({
      fiscalYear: `${r.fy_nepali || r.fy || ''} (${r.quarter ? String(r.quarter).replace(' Quarter', 'Q') : 'FY'})`.trim(),
      revenueCrores: Math.round((toNum(r.paid_up_capital, 0) / 10000000) * 100) / 100,
      netIncomeCrores: Math.round((toNum(r.profit, 0) / 10000000) * 100) / 100,
      eps: toNum(r.eps, 0),
      bookValue: toNum(r.net_worth_per_share, 0),
      paidUpCapitalCrores: Math.round((toNum(r.paid_up_capital, 0) / 10000000) * 100) / 100
    }));

    const prof = this.profilesBySymbol[symbol];
    const profile = prof || VERIFIED_COMPANY_IR_PORTALS[symbol]
      ? {
          email: prof?.email,
          phone: prof?.phone,
          address: prof?.address,
          contactPerson: prof?.contact_person,
          logoUrl: prof?.logo_path ? `${docBase}${encodeURIComponent(prof.logo_path)}` : undefined,
          status: prof?.status,
          irPortalUrl: VERIFIED_COMPANY_IR_PORTALS[symbol]
        }
      : null;

    const allDisc = [
      ...(this.macroRegulatory?.disclosures || []),
      ...(this.macroRegulatory?.exchangeNotices || [])
    ].filter((d) => d.symbol === symbol);

    let liveWorkerQuote: { ltp: number; lastUpdated: string } | null = null;
    if (includeLiveWorker) {
      const sb = await fetchJsonWithTimeout<any>(`${SHAREBAZAAR_WORKER}?symbol=${encodeURIComponent(symbol)}`, 4000);
      if (sb && toNum(sb.ltp, 0) > 0) {
        liveWorkerQuote = { ltp: toNum(sb.ltp), lastUpdated: String(sb.last_updated || '') };
      }
    }

    return {
      symbol,
      history30D,
      history1Y,
      history5Y,
      historyMAX,
      allTimeHigh,
      allTimeHighDate,
      allTimeLow,
      allTimeLowDate,
      corporateActions: this.dividendsBySymbol[symbol] || [],
      financials5Y,
      filingDocuments,
      profile,
      disclosures: allDisc,
      liveWorkerQuote
    };
  }

  public async getFloorsheetPayload(params?: {
    date?: string;
    symbol?: string;
    broker?: number;
    limit?: number;
  }): Promise<{
    date: string;
    availableDates: string[];
    totalTradesInSession: number;
    trades: NepseFloorSheetTrade[];
    brokers: Record<number, NepseBroker>;
  }> {
    await this.ensureInitialized();
    const targetDate = params?.date || this.activeFloorsheetDate || this.floorsheetManifest?.latestDate || this.todayIso();

    let sourceTrades =
      targetDate === this.activeFloorsheetDate && this.activeFloorsheetTrades.length > 0
        ? this.activeFloorsheetTrades
        : await this.fetchAndCacheFloorsheetForDate(targetDate);

    if (params?.symbol) {
      const sym = params.symbol.trim().toUpperCase();
      sourceTrades = sourceTrades.filter((t) => t.symbol === sym);
    }
    if (params?.broker && !Number.isNaN(params.broker)) {
      const b = params.broker;
      sourceTrades = sourceTrades.filter((t) => t.buyerBroker === b || t.sellerBroker === b);
    }

    const totalTradesInSession = sourceTrades.length;
    const limit = Math.min(Math.max(params?.limit || 1500, 1), 50000);
    const trades = sourceTrades.slice(0, limit);

    const availableDates = Array.from(
      new Set([...(this.floorsheetManifest?.availableDates || []).slice(-30), ...this.vikingFloorsheetDates.slice(-30)])
    )
      .sort()
      .reverse();

    return {
      date: targetDate,
      availableDates,
      totalTradesInSession,
      trades,
      brokers: this.brokersMap
    };
  }

  public async getMacroAndRegulatory(): Promise<MacroRegulatoryPayload> {
    await this.ensureInitialized();
    return (
      this.macroRegulatory || {
        asOfDate: this.status.activeDate,
        forexDate: null,
        forexRates: [],
        nrbDocuments: [],
        disclosures: [],
        exchangeNotices: [],
        upcomingIpos: [],
        institutionalPortals: []
      }
    );
  }

  public async getNepseIndexSeries(): Promise<{
    seriesAllTime: Array<{ date: string; index: number; volumeArba: number }>;
    series5Y: Array<{ date: string; index: number; volumeArba: number }>;
    milestones: Array<{
      year: string;
      date: string;
      indexLevel: number;
      eventName: string;
      description: string;
      category: 'BULL_PEAK' | 'BEAR_TROUGH' | 'REGULATORY' | 'INFRASTRUCTURE';
    }>;
  }> {
    await this.ensureInitialized();
    const cacheFile = 'nepse_index_series_cache.json';
    const cached = readJsonCache<any>(cacheFile);
    const months = this.indicesManifest?.availableMonths || [];

    // Rebuild index trajectory if cache missing or outdated relative to latest month
    const latestMonth = months[months.length - 1];
    if (cached && cached.latestMonth === latestMonth && Array.isArray(cached.seriesAllTime) && cached.seriesAllTime.length > 0) {
      return cached;
    }

    // Fetch 1 closing snapshot per year (plus recent 18 months) from yonepse indices/monthly/
    const sampledMonths: string[] = [];
    const seenYears = new Set<string>();
    const recentCutoff = months.slice(-18);
    for (const m of months) {
      const yr = m.slice(0, 4);
      if (recentCutoff.includes(m)) {
        sampledMonths.push(m);
      } else if (!seenYears.has(yr) && m.endsWith('-07')) {
        seenYears.add(yr);
        sampledMonths.push(m);
      } else if (!seenYears.has(yr) && m.endsWith('-12')) {
        seenYears.add(yr);
        sampledMonths.push(m);
      }
    }
    if (months[0] && !sampledMonths.includes(months[0])) sampledMonths.unshift(months[0]);

    const shards = await Promise.all(Array.from(new Set(sampledMonths)).sort().map((m) => this.loadIndicesMonthlyShard(m)));

    const seriesAllTime: Array<{ date: string; index: number; volumeArba: number }> = [];
    for (const shard of shards) {
      if (!shard || !Array.isArray(shard.dates) || !shard.series) continue;
      const nepseSeries = shard.series['NEPSE'] || shard.series['NEPSEIND'];
      if (!Array.isArray(nepseSeries) || nepseSeries.length === 0) continue;
      const lastPt = nepseSeries[nepseSeries.length - 1];
      const dateStr = shard.dates[lastPt[0]] || shard.month;
      const closeVal = toNum(lastPt[1], 0);
      const turnoverArba = Math.round((toNum(lastPt[5], 0) / 1_000_000_000) * 100) / 100;
      if (closeVal > 0) {
        seriesAllTime.push({ date: String(dateStr).slice(0, 7), index: Math.round(closeVal * 100) / 100, volumeArba: turnoverArba });
      }
    }

    const fiveYearsAgo = this.daysAgoIso(365 * 5).slice(0, 7);
    const series5Y = seriesAllTime.filter((p) => p.date >= fiveYearsAgo);

    // Derive verified peaks, troughs, and current reading from real data
    let peak = seriesAllTime[0] || { date: '2021-08', index: 0, volumeArba: 0 };
    let trough = seriesAllTime[0] || { date: '1997-07', index: 0, volumeArba: 0 };
    for (const pt of seriesAllTime) {
      if (pt.index > peak.index) peak = pt;
      if (pt.index > 0 && (trough.index === 0 || pt.index < trough.index)) trough = pt;
    }
    const earliest = seriesAllTime[0];
    const latest = seriesAllTime[seriesAllTime.length - 1];

    const milestones: Array<{
      year: string;
      date: string;
      indexLevel: number;
      eventName: string;
      description: string;
      category: 'BULL_PEAK' | 'BEAR_TROUGH' | 'REGULATORY' | 'INFRASTRUCTURE';
    }> = [];

    if (earliest) {
      milestones.push({
        year: earliest.date.slice(0, 4),
        date: earliest.date,
        indexLevel: earliest.index,
        eventName: 'Earliest Archival Index Record',
        description: `Earliest synchronized archival NEPSE index data point in yonepse index history (${earliest.date}).`,
        category: 'INFRASTRUCTURE'
      });
    }
    if (trough && trough.date !== earliest?.date) {
      milestones.push({
        year: trough.date.slice(0, 4),
        date: trough.date,
        indexLevel: trough.index,
        eventName: `Archival Cycle Trough (${trough.index.toFixed(2)} pts)`,
        description: `Lowest observed closing benchmark across the synchronized archival index dataset.`,
        category: 'BEAR_TROUGH'
      });
    }
    if (peak) {
      milestones.push({
        year: peak.date.slice(0, 4),
        date: peak.date,
        indexLevel: peak.index,
        eventName: `Archival Peak (${peak.index.toFixed(2)} pts)`,
        description: `Highest closing benchmark recorded in the synchronized monthly NEPSE index archive with रू ${peak.volumeArba} Arba daily turnover.`,
        category: 'BULL_PEAK'
      });
    }
    if (latest) {
      milestones.push({
        year: latest.date.slice(0, 4),
        date: latest.date,
        indexLevel: latest.index,
        eventName: `Latest Synchronized Index (${latest.index.toFixed(2)} pts)`,
        description: `Latest closing NEPSE benchmark from synchronized archival & market index feeds.`,
        category: 'REGULATORY'
      });
    }

    const payload = { latestMonth, seriesAllTime, series5Y, milestones };
    if (seriesAllTime.length > 0) writeJsonCache(cacheFile, payload);
    return payload;
  }
}

export const nepseRealDataService = new NepseRealDataService();
