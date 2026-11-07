import { useState, useEffect } from 'react';
import { NEPSE_STOCKS, INITIAL_MARKET_SUMMARY, NepseStock, MarketSummary } from '../data/nepseData';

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
  validationStatus?: {
    passed: boolean;
    violations: any[];
  };
}

type SnapshotListener = (snapshot: MarketSnapshotPayload) => void;

class CentralMarketDataService {
  private activeSnapshot: MarketSnapshotPayload;
  private availableSnapshots: SnapshotMetadata[] = [];
  private listeners: Set<SnapshotListener> = new Set();
  private isLoadedFromBackend: boolean = false;

  constructor() {
    // Initial synchronous baseline: November 6, 2026 Official Closing Session
    this.activeSnapshot = {
      id: 'snap_2026_11_06',
      date: '2026-11-06',
      displayDate: 'Nov 6, 2026',
      eventName: 'Official NEPSE Closing Session',
      eraDescription: 'Official closing market state as of November 6, 2026, 3:00:00 PM with UPPER calibrated at रू 194.00 (21.18 Cr shares) and authenticated zero-dividend ledger.',
      category: 'CURRENT_SESSION',
      marketSummary: INITIAL_MARKET_SUMMARY,
      stocks: NEPSE_STOCKS,
      totalListedSecurities: NEPSE_STOCKS.length,
      validationStatus: {
        passed: true,
        violations: []
      }
    };

    // Asynchronously hydrate snapshots catalog from the backend API
    this.initCatalog();
  }

  private async initCatalog() {
    try {
      const res = await fetch('/api/market/snapshots');
      if (res.ok) {
        const data = await res.json();
        if (data.snapshots && Array.isArray(data.snapshots)) {
          this.availableSnapshots = data.snapshots;
          this.isLoadedFromBackend = true;
          this.notify();
        }
      }
    } catch {
      // Fallback historical catalog if offline or during SSR
      this.availableSnapshots = [
        {
          id: 'snap_2026_11_06',
          date: '2026-11-06',
          displayDate: 'Nov 6, 2026',
          eventName: 'Official NEPSE Closing Session',
          category: 'CURRENT_SESSION',
          nepseIndex: 2748.25,
          nepseChangePercent: 1.43,
          turnoverArba: 8.42,
          totalStocks: NEPSE_STOCKS.length,
          isCurrentSession: true
        },
        {
          id: 'snap_2021_08_18',
          date: '2021-08-18',
          displayDate: 'Aug 18, 2021',
          eventName: 'Historic All-Time High Peak',
          category: 'BULL_PEAK',
          nepseIndex: 3198.60,
          nepseChangePercent: 1.34,
          turnoverArba: 21.64,
          totalStocks: 210,
          isCurrentSession: false
        },
        {
          id: 'snap_2019_03_02',
          date: '2019-03-02',
          displayDate: 'Mar 2, 2019',
          eventName: 'Online TMS Launch & UPPER Listing',
          category: 'INFRASTRUCTURE',
          nepseIndex: 1098.20,
          nepseChangePercent: 1.14,
          turnoverArba: 2.10,
          totalStocks: 185,
          isCurrentSession: false
        },
        {
          id: 'snap_2016_07_27',
          date: '2016-07-27',
          displayDate: 'Jul 27, 2016',
          eventName: 'NRB 4x Capital Hike Bull Peak',
          category: 'BULL_PEAK',
          nepseIndex: 1881.40,
          nepseChangePercent: 1.39,
          turnoverArba: 4.85,
          totalStocks: 160,
          isCurrentSession: false
        },
        {
          id: 'snap_2014_03_31',
          date: '2014-03-31',
          displayDate: 'Mar 31, 2014',
          eventName: 'Paperless CDS & Clearing Launch',
          category: 'INFRASTRUCTURE',
          nepseIndex: 800.00,
          nepseChangePercent: 0.82,
          turnoverArba: 0.85,
          totalStocks: 140,
          isCurrentSession: false
        },
        {
          id: 'snap_2008_08_31',
          date: '2008-08-31',
          displayDate: 'Aug 31, 2008',
          eventName: '1st Historic Bull Peak',
          category: 'BULL_PEAK',
          nepseIndex: 1175.30,
          nepseChangePercent: 1.57,
          turnoverArba: 1.25,
          totalStocks: 95,
          isCurrentSession: false
        },
        {
          id: 'snap_1994_01_13',
          date: '1994-01-13',
          displayDate: 'Jan 13, 1994',
          eventName: 'NEPSE Trading Floor Inception (Base 100)',
          category: 'INCEPTION',
          nepseIndex: 100.00,
          nepseChangePercent: 0.00,
          turnoverArba: 0.02,
          totalStocks: 8,
          isCurrentSession: false
        }
      ];
    }
  }

  public getActiveSnapshot(): MarketSnapshotPayload {
    return this.activeSnapshot;
  }

  public getAvailableSnapshots(): SnapshotMetadata[] {
    return this.availableSnapshots;
  }

  public async loadSnapshot(dateOrId: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/market/snapshot?date=${encodeURIComponent(dateOrId)}`);
      if (res.ok) {
        const payload: MarketSnapshotPayload = await res.json();
        this.activeSnapshot = payload;
        this.notify();
        return true;
      }
    } catch (e) {
      console.warn(`[MarketDataService] Backend fetch failed for snapshot ${dateOrId}, keeping current:`, e);
    }
    return false;
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.activeSnapshot);
      } catch (err) {
        console.error('[MarketDataService] Listener error:', err);
      }
    }
  }
}

export const marketDataService = new CentralMarketDataService();

/**
 * React hook to consume the active market state snapshot and available historical eras.
 */
export function useMarketSnapshot() {
  const [snapshot, setSnapshot] = useState<MarketSnapshotPayload>(() =>
    marketDataService.getActiveSnapshot()
  );
  const [snapshotsCatalog, setSnapshotsCatalog] = useState<SnapshotMetadata[]>(() =>
    marketDataService.getAvailableSnapshots()
  );
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = marketDataService.subscribe((updated) => {
      setSnapshot(updated);
      setSnapshotsCatalog(marketDataService.getAvailableSnapshots());
    });
    return unsubscribe;
  }, []);

  const selectSnapshot = async (dateOrId: string) => {
    setIsLoading(true);
    try {
      await marketDataService.loadSnapshot(dateOrId);
    } finally {
      setIsLoading(false);
    }
  };

  return {
    snapshot,
    stocks: snapshot.stocks,
    marketSummary: snapshot.marketSummary,
    asOfDate: snapshot.displayDate,
    fullDate: snapshot.date,
    eventName: snapshot.eventName,
    isCurrentSession: snapshot.category === 'CURRENT_SESSION',
    snapshotsCatalog,
    selectSnapshot,
    isLoading
  };
}
