import { useState, useEffect, useCallback } from 'react';
import { INITIAL_MARKET_SUMMARY, NepseStock, MarketSummary } from '../data/nepseData';
import type { NepseFloorSheetTrade, NepseBroker } from '../data/floorsheetData';
import type { HistoricalPricePoint, CorporateAction, MultiYearFinancial, NepseIndexMilestone } from '../data/nepseHistoryData';

export interface SnapshotMetadata {
  id: string;
  date: string;
  displayDate: string;
  eventName: string;
  category: string;
  nepseIndex: number;
  nepseChangePercent: number;
  turnoverArba: number;
  totalStocks: number;
  isCurrentSession: boolean;
  source?: string;
}

export interface MarketSnapshotPayload {
  id: string;
  date: string;
  displayDate: string;
  eventName: string;
  eraDescription: string;
  category: string;
  marketSummary: MarketSummary;
  stocks: NepseStock[];
  totalListedSecurities: number;
  indices?: any[];
  syncMeta?: {
    lastSyncedAt: string | null;
    sourceLabel: string;
  };
  validationStatus?: {
    passed: boolean;
    violations: any[];
  };
}

export interface RealDisclosureItem {
  id: string;
  symbol: string;
  title: string;
  body: string;
  publishedAt: string;
  source: string;
  category: string;
  documentUrl?: string;
}

export interface MacroRegulatoryPayload {
  asOfDate: string | null;
  forexDate: string | null;
  forexRates: Array<{ iso3: string; name: string; unit: number; buy: number; sell: number }>;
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

export interface FloorsheetPayload {
  date: string;
  availableDates: string[];
  totalTradesInSession: number;
  trades: NepseFloorSheetTrade[];
  brokers: Record<number, NepseBroker>;
}

export interface SyncStatus {
  initialized: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  activeDate: string | null;
  lastError: string | null;
  totalStocks: number;
  totalFloorsheetTrades: number;
  totalBrokers: number;
}

type Listener = () => void;

class CentralMarketDataService {
  private activeSnapshot: MarketSnapshotPayload = {
    id: 'pending_sync',
    date: '',
    displayDate: 'Syncing...',
    eventName: 'Synchronizing NEPSE Market Feeds',
    eraDescription: 'Loading real NEPSE closing quotes, financials, and floorsheet prints.',
    category: 'CURRENT_SESSION',
    marketSummary: INITIAL_MARKET_SUMMARY,
    stocks: [],
    totalListedSecurities: 0,
    validationStatus: { passed: true, violations: [] }
  };

  private availableSnapshots: SnapshotMetadata[] = [];
  private history30dMap: Record<string, Array<{ date: string; price: number }>> = {};
  private macroRegulatory: MacroRegulatoryPayload | null = null;
  private floorsheetPayload: FloorsheetPayload = {
    date: '',
    availableDates: [],
    totalTradesInSession: 0,
    trades: [],
    brokers: {}
  };
  private indexHistory: {
    seriesAllTime: Array<{ date: string; index: number; volumeArba: number }>;
    series5Y: Array<{ date: string; index: number; volumeArba: number }>;
    milestones: NepseIndexMilestone[];
  } = { seriesAllTime: [], series5Y: [], milestones: [] };

  private syncStatus: SyncStatus = {
    initialized: false,
    isSyncing: true,
    lastSyncedAt: null,
    activeDate: null,
    lastError: null,
    totalStocks: 0,
    totalFloorsheetTrades: 0,
    totalBrokers: 0
  };

  private isBootstrapping = true;
  private errorMessage: string | null = null;
  private listeners: Set<Listener> = new Set();

  constructor() {
    void this.bootstrapAll();
  }

  public async bootstrapAll(): Promise<void> {
    this.isBootstrapping = true;
    this.errorMessage = null;
    this.notify();

    try {
      const [currentRes, snapsRes, histRes, fsRes, macroRes, statusRes] = await Promise.all([
        fetch('/api/market/snapshot/current'),
        fetch('/api/market/snapshots'),
        fetch('/api/market/histories/30d'),
        fetch('/api/market/floorsheet?limit=2500'),
        fetch('/api/market/macro-regulatory'),
        fetch('/api/market/status')
      ]);

      if (currentRes.ok) {
        const snap = (await currentRes.json()) as MarketSnapshotPayload;
        if (snap && Array.isArray(snap.stocks)) {
          this.activeSnapshot = snap;
        }
      } else {
        throw new Error(`Failed to fetch current NEPSE snapshot (${currentRes.status})`);
      }

      if (snapsRes.ok) {
        const data = await snapsRes.json();
        if (Array.isArray(data.snapshots)) {
          this.availableSnapshots = data.snapshots;
        }
      }

      if (histRes.ok) {
        const data = await histRes.json();
        if (data?.histories) {
          this.history30dMap = data.histories;
        }
      }

      if (fsRes.ok) {
        const data = (await fsRes.json()) as FloorsheetPayload;
        if (data && Array.isArray(data.trades)) {
          this.floorsheetPayload = data;
        }
      }

      if (macroRes.ok) {
        this.macroRegulatory = (await macroRes.json()) as MacroRegulatoryPayload;
      }

      if (statusRes.ok) {
        this.syncStatus = (await statusRes.json()) as SyncStatus;
      }
    } catch (err: any) {
      console.error('[MarketDataService] Bootstrap error:', err);
      this.errorMessage = err?.message || 'Unable to reach NEPSE backend sync service.';
    } finally {
      this.isBootstrapping = false;
      this.notify();
    }
  }

  public async manualSync(): Promise<boolean> {
    this.syncStatus = { ...this.syncStatus, isSyncing: true };
    this.errorMessage = null;
    this.notify();
    try {
      const res = await fetch('/api/market/sync', { method: 'POST' });
      if (!res.ok) throw new Error(`Upstream sync returned HTTP ${res.status}`);
      await this.bootstrapAll();
      return true;
    } catch (err: any) {
      this.errorMessage = err?.message || 'Manual NEPSE sync failed.';
      this.syncStatus = { ...this.syncStatus, isSyncing: false, lastError: this.errorMessage };
      this.notify();
      return false;
    }
  }

  public async loadSnapshot(dateOrId: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/market/snapshot?date=${encodeURIComponent(dateOrId)}`);
      if (res.ok) {
        const payload = (await res.json()) as MarketSnapshotPayload;
        this.activeSnapshot = payload;
        this.notify();
        return true;
      }
    } catch (e) {
      console.warn(`[MarketDataService] Failed to load snapshot ${dateOrId}:`, e);
    }
    return false;
  }

  public async loadFloorsheet(params?: {
    date?: string;
    symbol?: string;
    broker?: number;
    limit?: number;
  }): Promise<FloorsheetPayload> {
    const qs = new URLSearchParams();
    if (params?.date) qs.set('date', params.date);
    if (params?.symbol) qs.set('symbol', params.symbol);
    if (params?.broker) qs.set('broker', String(params.broker));
    if (params?.limit) qs.set('limit', String(params.limit));

    const res = await fetch(`/api/market/floorsheet?${qs.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as FloorsheetPayload;
      if (!params?.date && !params?.symbol && !params?.broker) {
        this.floorsheetPayload = data;
        this.notify();
      }
      return data;
    }
    return this.floorsheetPayload;
  }

  public async fetchStockDetail(symbol: string, live = false): Promise<RealStockDetailPayload | null> {
    try {
      const res = await fetch(`/api/market/stock/${encodeURIComponent(symbol)}${live ? '?live=true' : ''}`);
      if (res.ok) {
        return (await res.json()) as RealStockDetailPayload;
      }
    } catch (e) {
      console.warn(`[MarketDataService] Stock detail fetch failed for ${symbol}:`, e);
    }
    return null;
  }

  public async loadIndexHistory() {
    if (this.indexHistory.seriesAllTime.length > 0) return this.indexHistory;
    try {
      const res = await fetch('/api/market/index-history');
      if (res.ok) {
        this.indexHistory = await res.json();
        this.notify();
      }
    } catch (e) {
      console.warn('[MarketDataService] Index history fetch failed:', e);
    }
    return this.indexHistory;
  }

  public getActiveSnapshot(): MarketSnapshotPayload {
    return this.activeSnapshot;
  }

  public getAvailableSnapshots(): SnapshotMetadata[] {
    return this.availableSnapshots;
  }

  public getHistory30dMap(): Record<string, Array<{ date: string; price: number }>> {
    return this.history30dMap;
  }

  public getMacroRegulatory(): MacroRegulatoryPayload | null {
    return this.macroRegulatory;
  }

  public getFloorsheetPayload(): FloorsheetPayload {
    return this.floorsheetPayload;
  }

  public getSyncState() {
    return {
      isBootstrapping: this.isBootstrapping,
      syncStatus: this.syncStatus,
      errorMessage: this.errorMessage
    };
  }

  public getIndexHistorySnapshot() {
    return this.indexHistory;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[MarketDataService] Listener error:', err);
      }
    }
  }
}

export const marketDataService = new CentralMarketDataService();

export function useMarketSnapshot() {
  const [, setTick] = useState(0);
  const [isSelectingSnapshot, setIsSelectingSnapshot] = useState(false);

  useEffect(() => {
    return marketDataService.subscribe(() => setTick((t) => t + 1));
  }, []);

  const selectSnapshot = useCallback(async (dateOrId: string) => {
    setIsSelectingSnapshot(true);
    try {
      await marketDataService.loadSnapshot(dateOrId);
    } finally {
      setIsSelectingSnapshot(false);
    }
  }, []);

  const syncNow = useCallback(async () => {
    return marketDataService.manualSync();
  }, []);

  const snapshot = marketDataService.getActiveSnapshot();
  const { isBootstrapping, syncStatus, errorMessage } = marketDataService.getSyncState();

  return {
    snapshot,
    stocks: snapshot.stocks,
    marketSummary: snapshot.marketSummary,
    asOfDate: snapshot.displayDate,
    fullDate: snapshot.date,
    eventName: snapshot.eventName,
    isCurrentSession: snapshot.category === 'CURRENT_SESSION',
    snapshotsCatalog: marketDataService.getAvailableSnapshots(),
    history30dMap: marketDataService.getHistory30dMap(),
    macroRegulatory: marketDataService.getMacroRegulatory(),
    floorsheet: marketDataService.getFloorsheetPayload(),
    syncStatus,
    errorMessage,
    selectSnapshot,
    syncNow,
    isLoading: isBootstrapping || isSelectingSnapshot || syncStatus.isSyncing
  };
}

export function useFloorsheetData() {
  const [, setTick] = useState(0);
  useEffect(() => marketDataService.subscribe(() => setTick((t) => t + 1)), []);
  return {
    ...marketDataService.getFloorsheetPayload(),
    loadFloorsheet: marketDataService.loadFloorsheet.bind(marketDataService)
  };
}

export function useMacroRegulatory() {
  const [, setTick] = useState(0);
  useEffect(() => marketDataService.subscribe(() => setTick((t) => t + 1)), []);
  return marketDataService.getMacroRegulatory();
}

export function useStockDetail(symbol: string | null, live = false) {
  const [detail, setDetail] = useState<RealStockDetailPayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!symbol) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    marketDataService.fetchStockDetail(symbol, live).then((res) => {
      if (!cancelled) {
        setDetail(res);
        setIsLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [symbol, live]);

  return { detail, isLoading };
}

export function useNepseIndexHistory() {
  const [, setTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const unsub = marketDataService.subscribe(() => setTick((t) => t + 1));
    const current = marketDataService.getIndexHistorySnapshot();
    if (current.seriesAllTime.length === 0) {
      setIsLoading(true);
      marketDataService.loadIndexHistory().finally(() => setIsLoading(false));
    }
    return unsub;
  }, []);

  return {
    ...marketDataService.getIndexHistorySnapshot(),
    isLoading
  };
}
