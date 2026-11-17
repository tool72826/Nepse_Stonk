export interface NepseStock {
  symbol: string;
  name: string;
  sector: NepseSector;
  ltp: number; // Last traded price (NPR)
  change: number; // NPR change
  changePercent: number; // % change
  high: number;
  low: number;
  open: number;
  previousClose: number;
  volume: number; // shares
  turnover: number; // in NPR
  marketCapCrores: number; // in Crores NPR (1 Arba = 100 Crores)
  peRatio: number;
  eps: number;
  bookValue: number;
  dividendYield: number;
  high52w: number;
  low52w: number;
  historicalPrices: { date: string; price: number }[];
  quarterlyFinancials: { quarter: string; revenue: number; net_income: number }[];
  description: string;
  keyInsights: string[];
}

export type NepseSector =
  | 'Commercial Banks'
  | 'Development Banks'
  | 'Finance'
  | 'Hydropower'
  | 'Microfinance'
  | 'Life Insurance'
  | 'Non-Life Insurance'
  | 'Manufacturing & Processing'
  | 'Hotels & Tourism'
  | 'Investment'
  | 'Mutual Funds'
  | 'Trading'
  | 'Others';

export interface SectorMeta {
  name: NepseSector;
  shortName: string;
  color: string;
  icon: string;
  weight: number;
  avgChange: number;
}

export const NEPSE_SECTORS: Record<NepseSector, SectorMeta> = {
  'Commercial Banks': {
    name: 'Commercial Banks',
    shortName: 'Banks',
    color: '#3b82f6',
    icon: 'Building2',
    weight: 0.35,
    avgChange: 0,
  },
  'Development Banks': {
    name: 'Development Banks',
    shortName: 'Dev. Banks',
    color: '#0284c7',
    icon: 'Landmark',
    weight: 0.08,
    avgChange: 0,
  },
  'Finance': {
    name: 'Finance',
    shortName: 'Finance',
    color: '#14b8a6',
    icon: 'TrendingUp',
    weight: 0.04,
    avgChange: 0,
  },
  'Hydropower': {
    name: 'Hydropower',
    shortName: 'Hydro',
    color: '#06b6d4',
    icon: 'Zap',
    weight: 0.22,
    avgChange: 0,
  },
  'Microfinance': {
    name: 'Microfinance',
    shortName: 'Micro',
    color: '#8b5cf6',
    icon: 'Users',
    weight: 0.09,
    avgChange: 0,
  },
  'Life Insurance': {
    name: 'Life Insurance',
    shortName: 'Life Ins.',
    color: '#ec4899',
    icon: 'HeartHandshake',
    weight: 0.07,
    avgChange: 0,
  },
  'Non-Life Insurance': {
    name: 'Non-Life Insurance',
    shortName: 'Non-Life',
    color: '#f43f5e',
    icon: 'Shield',
    weight: 0.05,
    avgChange: 0,
  },
  'Manufacturing & Processing': {
    name: 'Manufacturing & Processing',
    shortName: 'Manufact.',
    color: '#f59e0b',
    icon: 'Factory',
    weight: 0.04,
    avgChange: 0,
  },
  'Hotels & Tourism': {
    name: 'Hotels & Tourism',
    shortName: 'Tourism',
    color: '#10b981',
    icon: 'Palmtree',
    weight: 0.025,
    avgChange: 0,
  },
  'Investment': {
    name: 'Investment',
    shortName: 'Invest',
    color: '#6366f1',
    icon: 'Briefcase',
    weight: 0.025,
    avgChange: 0,
  },
  'Mutual Funds': {
    name: 'Mutual Funds',
    shortName: 'Funds',
    color: '#a855f7',
    icon: 'PieChart',
    weight: 0.015,
    avgChange: 0,
  },
  'Trading': {
    name: 'Trading',
    shortName: 'Trading',
    color: '#eab308',
    icon: 'ShoppingBag',
    weight: 0.005,
    avgChange: 0,
  },
  'Others': {
    name: 'Others',
    shortName: 'Others',
    color: '#94a3b8',
    icon: 'Radio',
    weight: 0.01,
    avgChange: 0,
  },
};

// Synchronized dynamically from /api/market/snapshot/current (no hardcoded mock securities)
export const NEPSE_STOCKS: NepseStock[] = [];

export interface MarketSummary {
  nepseIndex: number;
  nepseChange: number;
  nepseChangePercent: number;
  sensitiveIndex: number;
  sensitiveChange: number;
  sensitiveChangePercent: number;
  turnoverArba: number;
  totalSharesTraded: number;
  totalTransactions: number;
  marketStatus: 'OPEN' | 'CLOSED';
  lastUpdated: string;
}

export const INITIAL_MARKET_SUMMARY: MarketSummary = {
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
};
