import { NEPSE_STOCKS, MarketSummary, NepseStock } from '../../src/data/nepseData.ts';
import { DataValidationEngine, SnapshotValidationResult, OFFICIAL_LISTING_DATES, ZERO_DIVIDEND_ALLOWLIST } from './dataValidationEngine.ts';

export interface MarketSnapshotEra {
  id: string;
  date: string;
  displayDate: string;
  eventName: string;
  eraDescription: string;
  category: 'INCEPTION' | 'BULL_PEAK' | 'BEAR_TROUGH' | 'INFRASTRUCTURE' | 'CURRENT_SESSION';
  marketSummary: MarketSummary;
  stocks: NepseStock[];
  totalListedSecurities: number;
  validationStatus: SnapshotValidationResult;
}

export interface SnapshotSummary {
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

// Generate era-consistent stock prices scaled to historic index benchmarks
function generateHistoricalStocksForEra(
  eraDate: string,
  indexRatio: number, // Ratio relative to 2026 index (2748.25)
  year: number
): NepseStock[] {
  // Filter out any stocks that were not listed on NEPSE at that era
  const availableBase = NEPSE_STOCKS.filter((stock) => {
    // Exact official NEPSE listing date check
    if (OFFICIAL_LISTING_DATES[stock.symbol] && eraDate < OFFICIAL_LISTING_DATES[stock.symbol]) {
      return false;
    }
    // UPPER was listed Jan 11, 2019
    if (stock.symbol === 'UPPER' && year < 2019) return false;
    // NIFRA was listed in 2021
    if (stock.symbol === 'NIFRA' && year < 2021) return false;
    // New 2022/2023 IPOs
    if (['HATHY', 'MKJC', 'CITY', 'MEN', 'BGL', 'SMJC', 'RAWA', 'MAKAR', 'BHUWANI', 'BHESH', 'ULHC', 'ANLB', 'MKHL'].includes(stock.symbol) && year < 2022) {
      return false;
    }
    // Newer hydro issues prior to 2015
    if (stock.sector === 'Hydropower' && !['CHCL', 'BPCL', 'AHPC'].includes(stock.symbol) && year < 2015) {
      return false;
    }
    // Inception era (1994) only had early commercial banks and insurance
    if (year <= 1994) {
      return ['NABIL', 'SCB', 'HBL', 'NLIC', 'NICL'].includes(stock.symbol);
    }
    // 2000 era
    if (year <= 2000) {
      return ['NABIL', 'SCB', 'HBL', 'EBL', 'BOKL', 'NLIC', 'NICL', 'NTC'].includes(stock.symbol);
    }
    return true;
  });

  return availableBase.map((s) => {
    let historicLtp = Math.round(s.ltp * indexRatio * 10) / 10;
    if (s.symbol === 'UPPER') {
      if (year === 2019) historicLtp = 185.0;
      else if (year === 2021) historicLtp = 880.0;
      else if (year === 2023) historicLtp = 215.0;
      else if (year === 2024) historicLtp = 235.0;
    }

    const prevClose = Math.round(historicLtp * 0.99 * 10) / 10;
    const change = Math.round((historicLtp - prevClose) * 10) / 10;
    const changePercent = Math.round((change / prevClose) * 10000) / 100;
    const high = Math.round(historicLtp * 1.015 * 10) / 10;
    const low = Math.round(historicLtp * 0.985 * 10) / 10;
    const open = Math.round((high + low) / 2 * 10) / 10;
    const vol = Math.max(100, Math.round(s.volume * indexRatio));
    const turnover = Math.round(vol * historicLtp);
    const mCap = Math.round((s.marketCapCrores * (historicLtp / s.ltp)) * 100) / 100;

    return {
      ...s,
      ltp: historicLtp,
      previousClose: prevClose,
      change,
      changePercent,
      open,
      high,
      low,
      volume: vol,
      turnover,
      marketCapCrores: mCap,
      // Maintain strict zero-dividend integrity across all historical snapshots
      dividendYield: ZERO_DIVIDEND_ALLOWLIST.has(s.symbol) ? 0.0 : s.dividendYield
    };
  });
}

// 1. November 6, 2026 Official Closing Session
const SNAPSHOT_2026_11_06: MarketSnapshotEra = (() => {
  const date = '2026-11-06';
  const stocks = NEPSE_STOCKS;
  const validation = DataValidationEngine.validateSnapshot(date, stocks);
  return {
    id: 'snap_2026_11_06',
    date,
    displayDate: 'Nov 6, 2026',
    eventName: 'Official NEPSE Closing Session',
    eraDescription: 'Official closing market state as of November 6, 2026, 3:00:00 PM with UPPER calibrated at रू 194.00 (21.18 Cr shares) and authenticated zero-dividend ledger.',
    category: 'CURRENT_SESSION',
    marketSummary: {
      nepseIndex: 2748.25,
      nepseChange: 38.64,
      nepseChangePercent: 1.43,
      sensitiveIndex: 482.10,
      sensitiveChange: 6.85,
      sensitiveChangePercent: 1.44,
      turnoverArba: 8.42,
      totalSharesTraded: 19842500,
      totalTransactions: 98450,
      marketStatus: 'CLOSED',
      lastUpdated: '15:00:00 NPT'
    },
    stocks,
    totalListedSecurities: stocks.length,
    validationStatus: validation
  };
})();

// 2. August 18, 2021 All-Time High Peak (3,198.60 Points)
const SNAPSHOT_2021_08_18: MarketSnapshotEra = (() => {
  const date = '2021-08-18';
  const stocks = generateHistoricalStocksForEra(date, 3198.60 / 2748.25, 2021);
  const validation = DataValidationEngine.validateSnapshot(date, stocks);
  return {
    id: 'snap_2021_08_18',
    date,
    displayDate: 'Aug 18, 2021',
    eventName: 'Historic All-Time High Peak',
    eraDescription: 'NEPSE index reached its historic peak of 3,198.60 with daily turnover surpassing रू 21.6 Arba. UPPER peaked at an intraday high of रू 880.00.',
    category: 'BULL_PEAK',
    marketSummary: {
      nepseIndex: 3198.60,
      nepseChange: 42.15,
      nepseChangePercent: 1.34,
      sensitiveIndex: 598.40,
      sensitiveChange: 8.20,
      sensitiveChangePercent: 1.39,
      turnoverArba: 21.64,
      totalSharesTraded: 38500000,
      totalTransactions: 165000,
      marketStatus: 'CLOSED',
      lastUpdated: '15:00:00 NPT'
    },
    stocks,
    totalListedSecurities: stocks.length,
    validationStatus: validation
  };
})();

// 3. March 2, 2019 Online TMS Launch & UPPER Trading Listing
const SNAPSHOT_2019_03_02: MarketSnapshotEra = (() => {
  const date = '2019-03-02';
  const stocks = generateHistoricalStocksForEra(date, 1098.20 / 2748.25, 2019);
  const validation = DataValidationEngine.validateSnapshot(date, stocks);
  return {
    id: 'snap_2019_03_02',
    date,
    displayDate: 'Mar 2, 2019',
    eventName: 'Online TMS Launch & UPPER Listing',
    eraDescription: 'Launch of automated Trade Management System (TMS) enabling retail digital order routing. Upper Tamakoshi (UPPER) officially listed on Jan 11, 2019 trading at रू 185-210.',
    category: 'INFRASTRUCTURE',
    marketSummary: {
      nepseIndex: 1098.20,
      nepseChange: 12.40,
      nepseChangePercent: 1.14,
      sensitiveIndex: 234.10,
      sensitiveChange: 2.10,
      sensitiveChangePercent: 0.91,
      turnoverArba: 2.10,
      totalSharesTraded: 4200000,
      totalTransactions: 18400,
      marketStatus: 'CLOSED',
      lastUpdated: '15:00:00 NPT'
    },
    stocks,
    totalListedSecurities: stocks.length,
    validationStatus: validation
  };
})();

// 4. July 27, 2016 2nd Historic Peak (1,881.40 Points)
const SNAPSHOT_2016_07_27: MarketSnapshotEra = (() => {
  const date = '2016-07-27';
  const stocks = generateHistoricalStocksForEra(date, 1881.40 / 2748.25, 2016);
  const validation = DataValidationEngine.validateSnapshot(date, stocks);
  return {
    id: 'snap_2016_07_27',
    date,
    displayDate: 'Jul 27, 2016',
    eventName: 'NRB 4x Capital Hike Bull Peak',
    eraDescription: 'Nepal Rastra Bank mandated a 4-fold increase in commercial bank paid-up capital to रू 8 Arba, triggering massive bonus share distributions and index surge to 1,881.40.',
    category: 'BULL_PEAK',
    marketSummary: {
      nepseIndex: 1881.40,
      nepseChange: 25.80,
      nepseChangePercent: 1.39,
      sensitiveIndex: 405.30,
      sensitiveChange: 5.60,
      sensitiveChangePercent: 1.40,
      turnoverArba: 4.85,
      totalSharesTraded: 9800000,
      totalTransactions: 42000,
      marketStatus: 'CLOSED',
      lastUpdated: '15:00:00 NPT'
    },
    stocks,
    totalListedSecurities: stocks.length,
    validationStatus: validation
  };
})();

// 5. March 31, 2014 Demat CDS & Clearing Paperless System Launch
const SNAPSHOT_2014_03_31: MarketSnapshotEra = (() => {
  const date = '2014-03-31';
  const stocks = generateHistoricalStocksForEra(date, 800.00 / 2748.25, 2014);
  const validation = DataValidationEngine.validateSnapshot(date, stocks);
  return {
    id: 'snap_2014_03_31',
    date,
    displayDate: 'Mar 31, 2014',
    eventName: 'Paperless CDS & Clearing Launch',
    eraDescription: 'Transition from physical share certificates to electronic Demat settlements through CDS & Clearing Ltd.',
    category: 'INFRASTRUCTURE',
    marketSummary: {
      nepseIndex: 800.00,
      nepseChange: 6.50,
      nepseChangePercent: 0.82,
      sensitiveIndex: 172.50,
      sensitiveChange: 1.20,
      sensitiveChangePercent: 0.70,
      turnoverArba: 0.85,
      totalSharesTraded: 2100000,
      totalTransactions: 11200,
      marketStatus: 'CLOSED',
      lastUpdated: '15:00:00 NPT'
    },
    stocks,
    totalListedSecurities: stocks.length,
    validationStatus: validation
  };
})();

// 6. August 31, 2008 1st Historic Bull Peak (1,175.30 Points)
const SNAPSHOT_2008_08_31: MarketSnapshotEra = (() => {
  const date = '2008-08-31';
  const stocks = generateHistoricalStocksForEra(date, 1175.30 / 2748.25, 2008);
  const validation = DataValidationEngine.validateSnapshot(date, stocks);
  return {
    id: 'snap_2008_08_31',
    date,
    displayDate: 'Aug 31, 2008',
    eventName: '1st Historic Bull Peak',
    eraDescription: 'Rapid expansion of financial institutions and real estate collateral values carried the index past 1,000 for the first time in history to 1,175.30.',
    category: 'BULL_PEAK',
    marketSummary: {
      nepseIndex: 1175.30,
      nepseChange: 18.20,
      nepseChangePercent: 1.57,
      sensitiveIndex: 258.40,
      sensitiveChange: 3.40,
      sensitiveChangePercent: 1.33,
      turnoverArba: 1.25,
      totalSharesTraded: 2800000,
      totalTransactions: 14500,
      marketStatus: 'CLOSED',
      lastUpdated: '15:00:00 NPT'
    },
    stocks,
    totalListedSecurities: stocks.length,
    validationStatus: validation
  };
})();

// 7. January 13, 1994 NEPSE Floor Inception & Base 100 Index
const SNAPSHOT_1994_01_13: MarketSnapshotEra = (() => {
  const date = '1994-01-13';
  const stocks = generateHistoricalStocksForEra(date, 100.00 / 2748.25, 1994);
  const validation = DataValidationEngine.validateSnapshot(date, stocks);
  return {
    id: 'snap_1994_01_13',
    date,
    displayDate: 'Jan 13, 1994',
    eventName: 'NEPSE Trading Floor Inception (Base 100)',
    eraDescription: 'Nepal Stock Exchange formally opened trading floor operations with an initial baseline index level of 100.0 points.',
    category: 'INCEPTION',
    marketSummary: {
      nepseIndex: 100.00,
      nepseChange: 0.00,
      nepseChangePercent: 0.00,
      sensitiveIndex: 25.00,
      sensitiveChange: 0.00,
      sensitiveChangePercent: 0.00,
      turnoverArba: 0.02,
      totalSharesTraded: 25000,
      totalTransactions: 120,
      marketStatus: 'CLOSED',
      lastUpdated: '15:00:00 NPT'
    },
    stocks,
    totalListedSecurities: stocks.length,
    validationStatus: validation
  };
})();

// Snapshot registry ordered chronologically (newest first for default resolution)
export const MARKET_SNAPSHOTS_REGISTRY: MarketSnapshotEra[] = [
  SNAPSHOT_2026_11_06,
  SNAPSHOT_2021_08_18,
  SNAPSHOT_2019_03_02,
  SNAPSHOT_2016_07_27,
  SNAPSHOT_2014_03_31,
  SNAPSHOT_2008_08_31,
  SNAPSHOT_1994_01_13
];

export class MarketSnapshotEngine {
  public static getAllSnapshotSummaries(): SnapshotSummary[] {
    return MARKET_SNAPSHOTS_REGISTRY.map((snap) => ({
      id: snap.id,
      date: snap.date,
      displayDate: snap.displayDate,
      eventName: snap.eventName,
      category: snap.category,
      nepseIndex: snap.marketSummary.nepseIndex,
      nepseChangePercent: snap.marketSummary.nepseChangePercent,
      turnoverArba: snap.marketSummary.turnoverArba,
      totalStocks: snap.stocks.length,
      isCurrentSession: snap.category === 'CURRENT_SESSION'
    }));
  }

  public static getSnapshotByDate(date?: string): MarketSnapshotEra {
    if (!date) return SNAPSHOT_2026_11_06;
    const match = MARKET_SNAPSHOTS_REGISTRY.find(
      (s) => s.date === date || s.id === date || s.displayDate.toLowerCase() === date.toLowerCase()
    );
    return match || SNAPSHOT_2026_11_06;
  }

  public static getCurrentSnapshot(): MarketSnapshotEra {
    return SNAPSHOT_2026_11_06;
  }

  public static runFullValidationAudit(): {
    totalErasAudited: number;
    allPassed: boolean;
    results: SnapshotValidationResult[];
  } {
    const results = MARKET_SNAPSHOTS_REGISTRY.map((era) =>
      DataValidationEngine.validateSnapshot(era.date, era.stocks)
    );
    const allPassed = results.every((r) => r.passed);
    return {
      totalErasAudited: results.length,
      allPassed,
      results
    };
  }
}
