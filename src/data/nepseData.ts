import { EXTENDED_NEPSE_STOCKS } from './nepseUniverseExtended';
import { EXTENDED_NEPSE_STOCKS_2 } from './nepseUniverseExtended2';
import { EXTENDED_NEPSE_STOCKS_3 } from './nepseUniverseExtended3';
import { EXTENDED_NEPSE_STOCKS_4 } from './nepseUniverseExtended4';
import { EXTENDED_NEPSE_STOCKS_5 } from './nepseUniverseExtended5';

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
  color: string; // Hex color for 3D accent
  icon: string;
  weight: number; // Relative sector market weight
  avgChange: number;
}

export const NEPSE_SECTORS: Record<NepseSector, SectorMeta> = {
  'Commercial Banks': {
    name: 'Commercial Banks',
    shortName: 'Banks',
    color: '#3b82f6', // Sapphire blue
    icon: 'Building2',
    weight: 0.35,
    avgChange: 1.45,
  },
  'Development Banks': {
    name: 'Development Banks',
    shortName: 'Dev. Banks',
    color: '#0284c7', // Sky
    icon: 'Landmark',
    weight: 0.08,
    avgChange: 0.95,
  },
  'Finance': {
    name: 'Finance',
    shortName: 'Finance',
    color: '#14b8a6', // Teal
    icon: 'TrendingUp',
    weight: 0.04,
    avgChange: -0.45,
  },
  'Hydropower': {
    name: 'Hydropower',
    shortName: 'Hydro',
    color: '#06b6d4', // Cyan
    icon: 'Zap',
    weight: 0.22,
    avgChange: 2.18,
  },
  'Microfinance': {
    name: 'Microfinance',
    shortName: 'Micro',
    color: '#8b5cf6', // Violet
    icon: 'Users',
    weight: 0.09,
    avgChange: -0.65,
  },
  'Life Insurance': {
    name: 'Life Insurance',
    shortName: 'Life Ins.',
    color: '#ec4899', // Pink
    icon: 'HeartHandshake',
    weight: 0.07,
    avgChange: 0.82,
  },
  'Non-Life Insurance': {
    name: 'Non-Life Insurance',
    shortName: 'Non-Life',
    color: '#f43f5e', // Rose
    icon: 'Shield',
    weight: 0.05,
    avgChange: -0.34,
  },
  'Manufacturing & Processing': {
    name: 'Manufacturing & Processing',
    shortName: 'Manufact.',
    color: '#f59e0b', // Amber
    icon: 'Factory',
    weight: 0.04,
    avgChange: 3.12,
  },
  'Hotels & Tourism': {
    name: 'Hotels & Tourism',
    shortName: 'Tourism',
    color: '#10b981', // Emerald
    icon: 'Palmtree',
    weight: 0.025,
    avgChange: 1.05,
  },
  'Investment': {
    name: 'Investment',
    shortName: 'Invest',
    color: '#6366f1', // Indigo
    icon: 'Briefcase',
    weight: 0.025,
    avgChange: 0.40,
  },
  'Mutual Funds': {
    name: 'Mutual Funds',
    shortName: 'Funds',
    color: '#a855f7', // Purple
    icon: 'PieChart',
    weight: 0.015,
    avgChange: 0.12,
  },
  'Trading': {
    name: 'Trading',
    shortName: 'Trading',
    color: '#eab308', // Yellow
    icon: 'ShoppingBag',
    weight: 0.005,
    avgChange: 1.85,
  },
  'Others': {
    name: 'Others',
    shortName: 'Others',
    color: '#94a3b8', // Slate
    icon: 'Radio',
    weight: 0.01,
    avgChange: 0.20,
  },
};

const BASE_NEPSE_STOCKS: NepseStock[] = [
  // Commercial Banks
  {
    symbol: 'NABIL',
    name: 'Nabil Bank Limited',
    sector: 'Commercial Banks',
    ltp: 584.0,
    change: 14.5,
    changePercent: 2.55,
    high: 590.0,
    low: 569.0,
    open: 570.0,
    previousClose: 569.5,
    volume: 284100,
    turnover: 164200000,
    marketCapCrores: 15820,
    peRatio: 16.2,
    eps: 36.1,
    bookValue: 228.4,
    dividendYield: 3.5,
    high52w: 648.0,
    low52w: 462.0,
    historicalPrices: [
      { date: "Jul '24", price: 512.0 },
      { date: "Aug '24", price: 545.0 },
      { date: "Sep '24", price: 565.0 },
      { date: "Oct '24", price: 584.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 8.42, net_income: 2.15 },
      { quarter: "Q2 24/25", revenue: 8.91, net_income: 2.38 },
      { quarter: "Q3 24/25", revenue: 9.15, net_income: 2.45 },
      { quarter: "Q4 24/25", revenue: 9.60, net_income: 2.70 }
    ],
    description: 'Premier private commercial bank in Nepal with expansive branch network and dominant retail deposit base.',
    keyInsights: [
      'Strong CAR (Capital Adequacy Ratio) of 12.8% exceeding regulatory baseline.',
      'Lowest non-performing loan (NPL) ratio among tier-1 private lenders at 1.48%.',
      'High non-interest fee income growth through digital remittance and trade finance.'
    ]
  },
  {
    symbol: 'GBIME',
    name: 'Global IME Bank Limited',
    sector: 'Commercial Banks',
    ltp: 218.4,
    change: 3.2,
    changePercent: 1.49,
    high: 221.0,
    low: 214.0,
    open: 215.2,
    previousClose: 215.2,
    volume: 512000,
    turnover: 111400000,
    marketCapCrores: 7890,
    peRatio: 13.8,
    eps: 15.8,
    bookValue: 164.2,
    dividendYield: 4.1,
    high52w: 245.0,
    low52w: 184.0,
    historicalPrices: [
      { date: "Jul '24", price: 194.0 },
      { date: "Aug '24", price: 206.0 },
      { date: "Sep '24", price: 214.0 },
      { date: "Oct '24", price: 218.4 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 11.2, net_income: 1.84 },
      { quarter: "Q2 24/25", revenue: 11.8, net_income: 1.96 },
      { quarter: "Q3 24/25", revenue: 12.1, net_income: 2.05 },
      { quarter: "Q4 24/25", revenue: 12.7, net_income: 2.24 }
    ],
    description: 'Largest commercial bank in Nepal by total asset size and branch footprint post-merger integration.',
    keyInsights: [
      'Over 350 branches nationwide ensuring steady low-cost CASA deposit mobilization.',
      'Synergy extraction from multiple bank consolidations starting to show operational efficiency.',
      'Slight provisioning headwinds on real-estate collateralized loans being mitigated.'
    ]
  },
  {
    symbol: 'NICA',
    name: 'NIC Asia Bank Limited',
    sector: 'Commercial Banks',
    ltp: 412.0,
    change: -5.0,
    changePercent: -1.20,
    high: 422.0,
    low: 409.0,
    open: 418.0,
    previousClose: 417.0,
    volume: 388000,
    turnover: 160300000,
    marketCapCrores: 6140,
    peRatio: 14.2,
    eps: 29.0,
    bookValue: 198.5,
    dividendYield: 2.8,
    high52w: 520.0,
    low52w: 380.0,
    historicalPrices: [
      { date: "Jul '24", price: 440.0 },
      { date: "Aug '24", price: 425.0 },
      { date: "Sep '24", price: 419.0 },
      { date: "Oct '24", price: 412.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 7.9, net_income: 1.25 },
      { quarter: "Q2 24/25", revenue: 8.2, net_income: 1.40 },
      { quarter: "Q3 24/25", revenue: 8.5, net_income: 1.55 },
      { quarter: "Q4 24/25", revenue: 8.8, net_income: 1.62 }
    ],
    description: 'Highly aggressive digital-first commercial bank catering to retail and MSME borrowing across rural corridors.',
    keyInsights: [
      'High digital transaction adoption through MoBank mobile platform.',
      'Regulatory scrutiny on capital adequacy buffer under NRB prompt corrective framework.',
      'Aggressive recovery drives underway to reclassify stressed loan accounts.'
    ]
  },
  {
    symbol: 'EBL',
    name: 'Everest Bank Limited',
    sector: 'Commercial Banks',
    ltp: 615.0,
    change: 18.0,
    changePercent: 3.02,
    high: 622.0,
    low: 597.0,
    open: 600.0,
    previousClose: 597.0,
    volume: 142000,
    turnover: 86800000,
    marketCapCrores: 7240,
    peRatio: 15.1,
    eps: 40.7,
    bookValue: 242.0,
    dividendYield: 4.8,
    high52w: 660.0,
    low52w: 510.0,
    historicalPrices: [
      { date: "Jul '24", price: 540.0 },
      { date: "Aug '24", price: 575.0 },
      { date: "Sep '24", price: 595.0 },
      { date: "Oct '24", price: 615.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 5.1, net_income: 1.15 },
      { quarter: "Q2 24/25", revenue: 5.4, net_income: 1.25 },
      { quarter: "Q3 24/25", revenue: 5.7, net_income: 1.35 },
      { quarter: "Q4 24/25", revenue: 6.0, net_income: 1.45 }
    ],
    description: 'Joint venture bank with Punjab National Bank India, known for pristine balance sheet and high cash payouts.',
    keyInsights: [
      'Consistent dividend track record combining cash dividends and bonus shares.',
      'NPL among the lowest in Nepal banking industry at 0.72%.',
      'High cross-border Nepal-India trade remittance market share.'
    ]
  },
  {
    symbol: 'SCB',
    name: 'Standard Chartered Bank Nepal',
    sector: 'Commercial Banks',
    ltp: 620.0,
    change: 8.0,
    changePercent: 1.31,
    high: 625.0,
    low: 610.0,
    open: 612.0,
    previousClose: 612.0,
    volume: 89000,
    turnover: 55100000,
    marketCapCrores: 5840,
    peRatio: 17.5,
    eps: 35.4,
    bookValue: 215.0,
    dividendYield: 4.0,
    high52w: 650.0,
    low52w: 520.0,
    historicalPrices: [
      { date: "Jul '24", price: 560.0 },
      { date: "Aug '24", price: 585.0 },
      { date: "Sep '24", price: 610.0 },
      { date: "Oct '24", price: 620.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 3.8, net_income: 0.88 },
      { quarter: "Q2 24/25", revenue: 4.0, net_income: 0.95 },
      { quarter: "Q3 24/25", revenue: 4.2, net_income: 1.02 },
      { quarter: "Q4 24/25", revenue: 4.5, net_income: 1.12 }
    ],
    description: 'Multinational banking brand with institutional and multinational client dominance in Nepal.',
    keyInsights: [
      'Zero international sovereign risk overhang with strong credit rating.',
      'High liquidity ratio and robust foreign exchange gain contribution.',
      'Conservative lending approach protecting against asset degradation.'
    ]
  },
  {
    symbol: 'SANIMA',
    name: 'Sanima Bank Limited',
    sector: 'Commercial Banks',
    ltp: 288.0,
    change: 4.5,
    changePercent: 1.59,
    high: 292.0,
    low: 282.0,
    open: 284.0,
    previousClose: 283.5,
    volume: 210000,
    turnover: 60200000,
    marketCapCrores: 3880,
    peRatio: 14.5,
    eps: 19.8,
    bookValue: 165.0,
    dividendYield: 3.5,
    high52w: 320.0,
    low52w: 245.0,
    historicalPrices: [
      { date: "Jul '24", price: 260.0 },
      { date: "Aug '24", price: 272.0 },
      { date: "Sep '24", price: 282.0 },
      { date: "Oct '24", price: 288.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 4.1, net_income: 0.65 },
      { quarter: "Q2 24/25", revenue: 4.3, net_income: 0.72 },
      { quarter: "Q3 24/25", revenue: 4.5, net_income: 0.78 },
      { quarter: "Q4 24/25", revenue: 4.8, net_income: 0.85 }
    ],
    description: 'Non-resident Nepali (NRN) promoted commercial bank known for solid corporate governance.',
    keyInsights: [
      'High efficiency metrics and modest cost of funds.',
      'Growing exposure to hydro generation project consortia financing.',
      'Steady historical distribution yield.'
    ]
  },

  // Hydropower
  {
    symbol: 'CHCL',
    name: 'Chilime Hydro power Co.',
    sector: 'Hydropower',
    ltp: 480.0,
    change: 18.0,
    changePercent: 3.90,
    high: 486.0,
    low: 461.0,
    open: 462.0,
    previousClose: 462.0,
    volume: 320000,
    turnover: 152800000,
    marketCapCrores: 3840,
    peRatio: 22.4,
    eps: 21.4,
    bookValue: 182.0,
    dividendYield: 3.2,
    high52w: 540.0,
    low52w: 395.0,
    historicalPrices: [
      { date: "Jul '24", price: 415.0 },
      { date: "Aug '24", price: 442.0 },
      { date: "Sep '24", price: 460.0 },
      { date: "Oct '24", price: 480.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 1.10, net_income: 0.48 },
      { quarter: "Q2 24/25", revenue: 0.85, net_income: 0.35 },
      { quarter: "Q3 24/25", revenue: 0.72, net_income: 0.28 },
      { quarter: "Q4 24/25", revenue: 1.25, net_income: 0.58 }
    ],
    description: 'Pioneer subsidiary of Nepal Electricity Authority (NEA) holding equity in Rasuwagadhi and Sanjen hydels.',
    keyInsights: [
      'Rasuwagadhi (111 MW) and Sanjen (42.5 MW) grid connectivity accelerating dividend streams.',
      'Debt-free parent plant providing strong and predictable cash dividends year over year.',
      'Beneficiary of Nepal-India-Bangladesh cross-border power transmission agreements.'
    ]
  },
  {
    symbol: 'UPPER',
    name: 'Upper Tamakoshi Hydropower Ltd',
    sector: 'Hydropower',
    ltp: 194.0,
    change: 1.0,
    changePercent: 0.52,
    high: 195.80,
    low: 193.00,
    open: 193.20,
    previousClose: 193.00,
    volume: 56404,
    turnover: 10942376,
    marketCapCrores: 4108.92,
    peRatio: 0.0,
    eps: -2.4,
    bookValue: 92.0,
    dividendYield: 0.0,
    high52w: 242.60,
    low52w: 170.50,
    historicalPrices: [
      { date: "Jul '24", price: 182.0 },
      { date: "Aug '24", price: 188.0 },
      { date: "Sep '24", price: 191.0 },
      { date: "Nov '26", price: 194.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 2.8, net_income: 0.12 },
      { quarter: "Q2 24/25", revenue: 1.9, net_income: -0.15 },
      { quarter: "Q3 24/25", revenue: 1.2, net_income: -0.42 },
      { quarter: "Q4 24/25", revenue: 3.1, net_income: 0.28 }
    ],
    description: 'National pride 456 MW peaking run-of-river project, the single largest operational plant in Nepal, listed Jan 11, 2019 with 211,800,000 listed shares and zero historical dividend distributions.',
    keyInsights: [
      'Official NEPSE LTP रू 194.00 as of Nov 6, 2026 (Day: 193.00 - 195.80, 52W: 170.50 - 242.60).',
      '211,800,000 total listed shares with paid-up capital of रू 21.18 Arba and Market Cap of रू 41.089 Arba.',
      'Zero historical dividend distributions (neither cash nor bonus shares) since NEPSE listing.',
      'Sole off-taker Nepal Electricity Authority (NEA) holds 41% controlling stake.'
    ]
  },
  {
    symbol: 'SHPC',
    name: 'Sanima Mai Hydropower',
    sector: 'Hydropower',
    ltp: 342.0,
    change: 7.0,
    changePercent: 2.09,
    high: 347.0,
    low: 334.0,
    open: 335.0,
    previousClose: 335.0,
    volume: 185000,
    turnover: 63100000,
    marketCapCrores: 1080,
    peRatio: 18.2,
    eps: 18.8,
    bookValue: 148.0,
    dividendYield: 4.5,
    high52w: 385.0,
    low52w: 290.0,
    historicalPrices: [
      { date: "Jul '24", price: 305.0 },
      { date: "Aug '24", price: 320.0 },
      { date: "Sep '24", price: 332.0 },
      { date: "Oct '24", price: 342.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 0.45, net_income: 0.22 },
      { quarter: "Q2 24/25", revenue: 0.38, net_income: 0.17 },
      { quarter: "Q3 24/25", revenue: 0.32, net_income: 0.14 },
      { quarter: "Q4 24/25", revenue: 0.52, net_income: 0.28 }
    ],
    description: 'Proven private hydro developer managing Mai and Mai Cascade projects in Ilam district.',
    keyInsights: [
      'Consistent generation metrics with minimal sedimentation downtime.',
      'Equity stakes in upcoming pipeline hydro ventures in Eastern Nepal.',
      'Long-term PPA with NEA at stable escalated tariffs.'
    ]
  },
  {
    symbol: 'BPCL',
    name: 'Butwal Power Company Limited',
    sector: 'Hydropower',
    ltp: 392.0,
    change: -3.0,
    changePercent: -0.76,
    high: 398.0,
    low: 389.0,
    open: 395.0,
    previousClose: 395.0,
    volume: 120000,
    turnover: 47200000,
    marketCapCrores: 1340,
    peRatio: 26.5,
    eps: 14.8,
    bookValue: 218.0,
    dividendYield: 3.1,
    high52w: 440.0,
    low52w: 350.0,
    historicalPrices: [
      { date: "Jul '24", price: 375.0 },
      { date: "Aug '24", price: 388.0 },
      { date: "Sep '24", price: 396.0 },
      { date: "Oct '24", price: 392.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 0.58, net_income: 0.19 },
      { quarter: "Q2 24/25", revenue: 0.52, net_income: 0.16 },
      { quarter: "Q3 24/25", revenue: 0.48, net_income: 0.14 },
      { quarter: "Q4 24/25", revenue: 0.65, net_income: 0.24 }
    ],
    description: 'One of the oldest power utilities in Nepal with generation and distribution franchises.',
    keyInsights: [
      'Joint ventures with Chinese consortium for large storage hydro projects (Manang Marshyangdi).',
      'High book value backed by freehold land and independent distribution concessions.',
      'Stable cash flow cushion from Jhimruk and Andhikhola plants.'
    ]
  },

  // Manufacturing & Processing
  {
    symbol: 'SHIVM',
    name: 'Shivam Cements Limited',
    sector: 'Manufacturing & Processing',
    ltp: 540.0,
    change: 22.0,
    changePercent: 4.25,
    high: 548.0,
    low: 518.0,
    open: 520.0,
    previousClose: 518.0,
    volume: 460000,
    turnover: 245000000,
    marketCapCrores: 2810,
    peRatio: 31.0,
    eps: 17.4,
    bookValue: 198.0,
    dividendYield: 2.2,
    high52w: 620.0,
    low52w: 430.0,
    historicalPrices: [
      { date: "Jul '24", price: 460.0 },
      { date: "Aug '24", price: 490.0 },
      { date: "Sep '24", price: 515.0 },
      { date: "Oct '24", price: 540.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 2.8, net_income: 0.28 },
      { quarter: "Q2 24/25", revenue: 3.1, net_income: 0.35 },
      { quarter: "Q3 24/25", revenue: 3.4, net_income: 0.42 },
      { quarter: "Q4 24/25", revenue: 3.8, net_income: 0.49 }
    ],
    description: 'Top cement and clinker manufacturer in Nepal with self-owned high grade limestone mines in Makwanpur.',
    keyInsights: [
      'Surge in public infrastructure budgetary capital spending boosting bulk OPC cement demand.',
      'Cement and clinker export to northern Indian states providing foreign exchange revenue.',
      'Expansion into captive waste heat recovery power generation lowering energy expense.'
    ]
  },
  {
    symbol: 'HDL',
    name: 'Himalayan Distillery Limited',
    sector: 'Manufacturing & Processing',
    ltp: 1485.0,
    change: 35.0,
    changePercent: 2.41,
    high: 1510.0,
    low: 1445.0,
    open: 1450.0,
    previousClose: 1450.0,
    volume: 72000,
    turnover: 106500000,
    marketCapCrores: 3950,
    peRatio: 39.5,
    eps: 37.6,
    bookValue: 168.0,
    dividendYield: 2.8,
    high52w: 1920.0,
    low52w: 1280.0,
    historicalPrices: [
      { date: "Jul '24", price: 1350.0 },
      { date: "Aug '24", price: 1410.0 },
      { date: "Sep '24", price: 1445.0 },
      { date: "Oct '24", price: 1485.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 1.45, net_income: 0.32 },
      { quarter: "Q2 24/25", revenue: 1.62, net_income: 0.38 },
      { quarter: "Q3 24/25", revenue: 1.55, net_income: 0.34 },
      { quarter: "Q4 24/25", revenue: 1.78, net_income: 0.44 }
    ],
    description: 'Market leader in alcoholic beverages and spirits in Nepal producing flagship brands (Golden Oak, Royal Treasure).',
    keyInsights: [
      'High operating margin on premium grain spirits line.',
      'Festive season sales surge in Q1/Q2 providing high liquidity.',
      'Raw material molasses and grain supply security locked in through long-term farming partnerships.'
    ]
  },
  {
    symbol: 'UNL',
    name: 'Unilever Nepal Limited',
    sector: 'Manufacturing & Processing',
    ltp: 48500.0,
    change: 650.0,
    changePercent: 1.36,
    high: 49200.0,
    low: 47800.0,
    open: 48000.0,
    previousClose: 47850.0,
    volume: 1200,
    turnover: 58200000,
    marketCapCrores: 4460,
    peRatio: 48.0,
    eps: 1010.0,
    bookValue: 3450.0,
    dividendYield: 3.2,
    high52w: 52000.0,
    low52w: 39000.0,
    historicalPrices: [
      { date: "Jul '24", price: 42000.0 },
      { date: "Aug '24", price: 45000.0 },
      { date: "Sep '24", price: 47500.0 },
      { date: "Oct '24", price: 48500.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 2.15, net_income: 0.52 },
      { quarter: "Q2 24/25", revenue: 2.28, net_income: 0.58 },
      { quarter: "Q3 24/25", revenue: 2.34, net_income: 0.61 },
      { quarter: "Q4 24/25", revenue: 2.50, net_income: 0.68 }
    ],
    description: 'FMCG blue-chip giant in Nepal holding near-monopoly brand loyalty in soaps, shampoos, and detergents.',
    keyInsights: [
      'Highest stock price and dividend per share on the Nepal Stock Exchange.',
      'Unsurpassed return on equity (ROE > 40%) driven by zero debt balance sheet.',
      'Defensive consumer staple hedge during inflationary cycles.'
    ]
  },

  // Investment
  {
    symbol: 'CIT',
    name: 'Citizen Investment Trust',
    sector: 'Investment',
    ltp: 2280.0,
    change: 32.0,
    changePercent: 1.42,
    high: 2310.0,
    low: 2240.0,
    open: 2250.0,
    previousClose: 2248.0,
    volume: 64000,
    turnover: 145200000,
    marketCapCrores: 12100,
    peRatio: 42.0,
    eps: 54.3,
    bookValue: 260.0,
    dividendYield: 2.1,
    high52w: 2600.0,
    low52w: 1980.0,
    historicalPrices: [
      { date: "Jul '24", price: 2080.0 },
      { date: "Aug '24", price: 2150.0 },
      { date: "Sep '24", price: 2230.0 },
      { date: "Oct '24", price: 2280.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 0.82, net_income: 0.38 },
      { quarter: "Q2 24/25", revenue: 0.88, net_income: 0.42 },
      { quarter: "Q3 24/25", revenue: 0.92, net_income: 0.45 },
      { quarter: "Q4 24/25", revenue: 0.98, net_income: 0.49 }
    ],
    description: 'Statutory government-backed pension and mutual fund investment trustee managing over रू 200 Arba in assets.',
    keyInsights: [
      'Captive inflow from civil servants pension and gratuity schemes.',
      'Anchor equity investor in critical national infrastructure (Tamakoshi, Trishuli Hydro).',
      'Massive portfolio of sovereign debt instruments generating risk-free yield.'
    ]
  },
  {
    symbol: 'NIFRA',
    name: 'Nepal Infrastructure Bank',
    sector: 'Investment',
    ltp: 224.0,
    change: 1.8,
    changePercent: 0.81,
    high: 227.0,
    low: 221.0,
    open: 222.0,
    previousClose: 222.2,
    volume: 380000,
    turnover: 85100000,
    marketCapCrores: 4840,
    peRatio: 28.5,
    eps: 7.8,
    bookValue: 114.0,
    dividendYield: 1.8,
    high52w: 265.0,
    low52w: 198.0,
    historicalPrices: [
      { date: "Jul '24", price: 205.0 },
      { date: "Aug '24", price: 212.0 },
      { date: "Sep '24", price: 220.0 },
      { date: "Oct '24", price: 224.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 1.45, net_income: 0.38 },
      { quarter: "Q2 24/25", revenue: 1.52, net_income: 0.42 },
      { quarter: "Q3 24/25", revenue: 1.60, net_income: 0.46 },
      { quarter: "Q4 24/25", revenue: 1.68, net_income: 0.50 }
    ],
    description: 'Public-private infrastructure bank focused on financing long-gestation national transport and energy assets.',
    keyInsights: [
      'Huge paid-up capital of रू 21.6 Arba providing immense lending leverage.',
      'Expanding external commercial borrowing (ECB) approvals from global multilateral institutions.',
      'High percentage of investments in short-term treasury bills while projects ramp up.'
    ]
  },
  {
    symbol: 'HIDCL',
    name: 'Hydroelectricity Invest. & Dev. Co.',
    sector: 'Investment',
    ltp: 188.0,
    change: 4.2,
    changePercent: 2.29,
    high: 192.0,
    low: 183.0,
    open: 184.0,
    previousClose: 183.8,
    volume: 450000,
    turnover: 84600000,
    marketCapCrores: 4320,
    peRatio: 25.0,
    eps: 7.5,
    bookValue: 112.0,
    dividendYield: 2.4,
    high52w: 220.0,
    low52w: 165.0,
    historicalPrices: [
      { date: "Jul '24", price: 172.0 },
      { date: "Aug '24", price: 178.0 },
      { date: "Sep '24", price: 184.0 },
      { date: "Oct '24", price: 188.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 0.72, net_income: 0.35 },
      { quarter: "Q2 24/25", revenue: 0.76, net_income: 0.38 },
      { quarter: "Q3 24/25", revenue: 0.81, net_income: 0.41 },
      { quarter: "Q4 24/25", revenue: 0.86, net_income: 0.45 }
    ],
    description: 'State-promoted entity created specifically to invest equity and debt in hydro generation and transmission lines.',
    keyInsights: [
      'Direct partner in 1,061 MW Upper Arun and 635 MW Dudh Koshi storage hydro projects.',
      'Sovereign backing ensures low cost of capital and priority project allocations.',
      'Consistent dividend distribution from debt interest and dividend incomes.'
    ]
  },

  // Life Insurance
  {
    symbol: 'NLIC',
    name: 'Nepal Life Insurance Co. Ltd.',
    sector: 'Life Insurance',
    ltp: 685.0,
    change: 8.5,
    changePercent: 1.26,
    high: 694.0,
    low: 675.0,
    open: 676.0,
    previousClose: 676.5,
    volume: 175000,
    turnover: 119800000,
    marketCapCrores: 5620,
    peRatio: 36.5,
    eps: 18.7,
    bookValue: 142.0,
    dividendYield: 2.6,
    high52w: 780.0,
    low52w: 590.0,
    historicalPrices: [
      { date: "Jul '24", price: 620.0 },
      { date: "Aug '24", price: 650.0 },
      { date: "Sep '24", price: 672.0 },
      { date: "Oct '24", price: 685.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 10.5, net_income: 0.38 },
      { quarter: "Q2 24/25", revenue: 11.2, net_income: 0.42 },
      { quarter: "Q3 24/25", revenue: 11.8, net_income: 0.46 },
      { quarter: "Q4 24/25", revenue: 12.6, net_income: 0.52 }
    ],
    description: 'Market leader in life insurance in Nepal holding the largest life fund surpassing रू 180 Arba.',
    keyInsights: [
      'Over 28% market share of total life insurance first-year and renewal premiums.',
      'Huge life insurance fund yields recurring investment income from bank fixed deposits.',
      'Actuarial valuation surplus provides stability to future dividend capacity.'
    ]
  },
  {
    symbol: 'LICN',
    name: 'Life Insurance Co. Nepal Ltd.',
    sector: 'Life Insurance',
    ltp: 860.0,
    change: -4.0,
    changePercent: -0.46,
    high: 875.0,
    low: 855.0,
    open: 865.0,
    previousClose: 864.0,
    volume: 68000,
    turnover: 58500000,
    marketCapCrores: 2280,
    peRatio: 45.0,
    eps: 19.1,
    bookValue: 135.0,
    dividendYield: 1.5,
    high52w: 990.0,
    low52w: 760.0,
    historicalPrices: [
      { date: "Jul '24", price: 810.0 },
      { date: "Aug '24", price: 835.0 },
      { date: "Sep '24", price: 862.0 },
      { date: "Oct '24", price: 860.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 5.2, net_income: 0.18 },
      { quarter: "Q2 24/25", revenue: 5.5, net_income: 0.20 },
      { quarter: "Q3 24/25", revenue: 5.8, net_income: 0.22 },
      { quarter: "Q4 24/25", revenue: 6.2, net_income: 0.25 }
    ],
    description: 'Subsidiary of Life Insurance Corporation of India (LIC), trusted brand for endowment and term policies.',
    keyInsights: [
      'Backed by Indian insurance giant LIC ensuring top underwriting standards.',
      'High policy retention rate and low lapse ratios compared to peer group.',
      'Right share issuance completed to satisfy Insurance Board capital benchmark.'
    ]
  },

  // Non-Life Insurance
  {
    symbol: 'NIL',
    name: 'Neco Insurance Co. Ltd.',
    sector: 'Non-Life Insurance',
    ltp: 745.0,
    change: -6.0,
    changePercent: -0.80,
    high: 758.0,
    low: 740.0,
    open: 752.0,
    previousClose: 751.0,
    volume: 58000,
    turnover: 43200000,
    marketCapCrores: 1540,
    peRatio: 26.0,
    eps: 28.6,
    bookValue: 195.0,
    dividendYield: 2.8,
    high52w: 860.0,
    low52w: 660.0,
    historicalPrices: [
      { date: "Jul '24", price: 710.0 },
      { date: "Aug '24", price: 735.0 },
      { date: "Sep '24", price: 750.0 },
      { date: "Oct '24", price: 745.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 0.85, net_income: 0.14 },
      { quarter: "Q2 24/25", revenue: 0.92, net_income: 0.16 },
      { quarter: "Q3 24/25", revenue: 0.98, net_income: 0.18 },
      { quarter: "Q4 24/25", revenue: 1.05, net_income: 0.21 }
    ],
    description: 'Established general insurer providing motor, engineering, and property risk underwriting across Nepal.',
    keyInsights: [
      'Motor insurance claim digitization streamlining loss ratio.',
      'Mandatory hydro project engineering insurance contracts captured.',
      'Strong solvency ratio well above 2.0x regulatory mandate.'
    ]
  },

  // Microfinance
  {
    symbol: 'CBBL',
    name: 'Chhimek Laghubitta Bittiya Sanstha',
    sector: 'Microfinance',
    ltp: 890.0,
    change: -12.0,
    changePercent: -1.33,
    high: 910.0,
    low: 885.0,
    open: 902.0,
    previousClose: 902.0,
    volume: 110000,
    turnover: 98400000,
    marketCapCrores: 2640,
    peRatio: 19.5,
    eps: 45.6,
    bookValue: 245.0,
    dividendYield: 3.8,
    high52w: 1080.0,
    low52w: 780.0,
    historicalPrices: [
      { date: "Jul '24", price: 820.0 },
      { date: "Aug '24", price: 860.0 },
      { date: "Sep '24", price: 898.0 },
      { date: "Oct '24", price: 890.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 1.15, net_income: 0.29 },
      { quarter: "Q2 24/25", revenue: 1.24, net_income: 0.33 },
      { quarter: "Q3 24/25", revenue: 1.30, net_income: 0.36 },
      { quarter: "Q4 24/25", revenue: 1.40, net_income: 0.42 }
    ],
    description: 'Gold standard microfinance institution in Nepal with over 400,000 rural women entrepreneurs served.',
    keyInsights: [
      'Highest loan collection efficiency and lowest delinquency among microfinance peers.',
      'Self-funded micro-savings book insulating institution from commercial bank liquidity crunches.',
      'Historical 20%+ return on equity with generous shareholder rewards.'
    ]
  },
  {
    symbol: 'SKBBL',
    name: 'Sana Kisan Bikas Laghubitta',
    sector: 'Microfinance',
    ltp: 780.0,
    change: 5.0,
    changePercent: 0.65,
    high: 792.0,
    low: 772.0,
    open: 775.0,
    previousClose: 775.0,
    volume: 85000,
    turnover: 66300000,
    marketCapCrores: 2590,
    peRatio: 18.0,
    eps: 43.3,
    bookValue: 268.0,
    dividendYield: 4.0,
    high52w: 920.0,
    low52w: 690.0,
    historicalPrices: [
      { date: "Jul '24", price: 730.0 },
      { date: "Aug '24", price: 755.0 },
      { date: "Sep '24", price: 774.0 },
      { date: "Oct '24", price: 780.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 1.05, net_income: 0.32 },
      { quarter: "Q2 24/25", revenue: 1.12, net_income: 0.36 },
      { quarter: "Q3 24/25", revenue: 1.18, net_income: 0.39 },
      { quarter: "Q4 24/25", revenue: 1.25, net_income: 0.44 }
    ],
    description: 'Apex wholesale and retail agricultural micro-lender working directly with Small Farmers Cooperatives.',
    keyInsights: [
      'Exclusive channel for government agricultural subsidies and concessional farm mechanization loans.',
      'Completed merger with RMDC Microfinance expanding wholesale lending scale.',
      'Extremely high capital adequacy ratio and conservative provisioning.'
    ]
  },

  // Hotels & Tourism
  {
    symbol: 'TRH',
    name: 'Taragaon Regency Hotels Ltd.',
    sector: 'Hotels & Tourism',
    ltp: 920.0,
    change: 18.0,
    changePercent: 2.00,
    high: 935.0,
    low: 900.0,
    open: 902.0,
    previousClose: 902.0,
    volume: 48000,
    turnover: 44100000,
    marketCapCrores: 1730,
    peRatio: 38.0,
    eps: 24.2,
    bookValue: 185.0,
    dividendYield: 2.5,
    high52w: 1050.0,
    low52w: 780.0,
    historicalPrices: [
      { date: "Jul '24", price: 820.0 },
      { date: "Aug '24", price: 865.0 },
      { date: "Sep '24", price: 901.0 },
      { date: "Oct '24", price: 920.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 0.42, net_income: 0.11 },
      { quarter: "Q2 24/25", revenue: 0.55, net_income: 0.16 },
      { quarter: "Q3 24/25", revenue: 0.48, net_income: 0.13 },
      { quarter: "Q4 24/25", revenue: 0.62, net_income: 0.21 }
    ],
    description: 'Owner of the iconic Hyatt Regency Kathmandu set on 37 acres near the UNESCO World Heritage site Boudhanath.',
    keyInsights: [
      'International tourist arrival surge in Nepal surpassing 1 million visitors annually.',
      'High average room rate (ARR) and MICE conference booking revival.',
      'Zero long-term bank borrowing shielding company from monetary tightening.'
    ]
  },
  {
    symbol: 'OHL',
    name: 'Oriental Hotels Limited',
    sector: 'Hotels & Tourism',
    ltp: 620.0,
    change: 5.0,
    changePercent: 0.81,
    high: 628.0,
    low: 612.0,
    open: 615.0,
    previousClose: 615.0,
    volume: 35000,
    turnover: 21700000,
    marketCapCrores: 700,
    peRatio: 42.0,
    eps: 14.8,
    bookValue: 145.0,
    dividendYield: 1.8,
    high52w: 710.0,
    low52w: 520.0,
    historicalPrices: [
      { date: "Jul '24", price: 560.0 },
      { date: "Aug '24", price: 585.0 },
      { date: "Sep '24", price: 610.0 },
      { date: "Oct '24", price: 620.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 0.28, net_income: 0.04 },
      { quarter: "Q2 24/25", revenue: 0.35, net_income: 0.08 },
      { quarter: "Q3 24/25", revenue: 0.32, net_income: 0.06 },
      { quarter: "Q4 24/25", revenue: 0.42, net_income: 0.11 }
    ],
    description: 'Operating Radisson Hotel Kathmandu in Lazimpat, popular for diplomatic missions and casino operations.',
    keyInsights: [
      'Renovation of banquet facilities and guest rooms completed.',
      'Gaming and casino royalty lease revenue providing steady dollar-linked revenue.',
      'Direct beneficiary of business travelers and INGO delegates in Kathmandu.'
    ]
  },

  // Others
  {
    symbol: 'NTC',
    name: 'Nepal Doorsanchar Company (Nepal Telecom)',
    sector: 'Others',
    ltp: 910.0,
    change: 4.0,
    changePercent: 0.44,
    high: 918.0,
    low: 902.0,
    open: 905.0,
    previousClose: 906.0,
    volume: 165000,
    turnover: 150200000,
    marketCapCrores: 16380,
    peRatio: 22.0,
    eps: 41.3,
    bookValue: 560.0,
    dividendYield: 4.4,
    high52w: 1040.0,
    low52w: 830.0,
    historicalPrices: [
      { date: "Jul '24", price: 860.0 },
      { date: "Aug '24", price: 885.0 },
      { date: "Sep '24", price: 904.0 },
      { date: "Oct '24", price: 910.0 }
    ],
    quarterlyFinancials: [
      { quarter: "Q1 24/25", revenue: 9.8, net_income: 1.85 },
      { quarter: "Q2 24/25", revenue: 10.2, net_income: 1.95 },
      { quarter: "Q3 24/25", revenue: 10.6, net_income: 2.05 },
      { quarter: "Q4 24/25", revenue: 11.1, net_income: 2.25 }
    ],
    description: 'Government-owned telecommunications monopoly in Nepal with nationwide 4G/5G fiber optic infrastructure.',
    keyInsights: [
      'Massive 40%+ cash dividend policy maintained for over a decade.',
      'FTTH (Fiber to the Home) rapid expansion driving data consumption revenue.',
      'Immense treasury reserves of over रू 80 Arba in bank fixed deposits yielding steady finance income.'
    ]
  }
];

const RAW_NEPSE_STOCKS: NepseStock[] = [
  ...BASE_NEPSE_STOCKS,
  ...EXTENDED_NEPSE_STOCKS,
  ...EXTENDED_NEPSE_STOCKS_2,
  ...EXTENDED_NEPSE_STOCKS_3,
  ...EXTENDED_NEPSE_STOCKS_4,
  ...EXTENDED_NEPSE_STOCKS_5
];

// Official NEPSE Session Calibrations as of November 6, 2026, 3:00:00 PM
export const OFFICIAL_NEPSE_CALIBRATIONS: Record<string, Partial<NepseStock>> = {
  UPPER: {
    ltp: 194.0,
    change: 1.0,
    changePercent: 0.52,
    high: 195.80,
    low: 193.00,
    open: 193.20,
    previousClose: 193.00,
    volume: 56404,
    turnover: 10942376,
    marketCapCrores: 4108.92,
    dividendYield: 0.0,
    high52w: 242.60,
    low52w: 170.50
  },
  ACLBSL: {
    ltp: 817.5,
    change: -15.7,
    changePercent: -1.88,
    previousClose: 833.2,
    open: 830.0,
    high: 834.0,
    low: 815.0,
    volume: 3471
  },
  ADBL: {
    ltp: 337.4,
    change: 1.5,
    changePercent: 0.45,
    previousClose: 335.9,
    open: 336.0,
    high: 340.0,
    low: 335.0,
    volume: 27703
  },
  AHL: {
    ltp: 380.0,
    change: 0.0,
    changePercent: 0.0,
    previousClose: 380.0,
    open: 380.0,
    high: 384.0,
    low: 378.0,
    volume: 3562
  },
  BPCL: {
    ltp: 694.0,
    change: -12.0,
    changePercent: -1.70,
    previousClose: 706.0,
    open: 704.0,
    high: 708.0,
    low: 690.0,
    volume: 48867
  },
  BUNGAL: {
    ltp: 458.1,
    change: -2.9,
    changePercent: -0.63,
    previousClose: 461.0,
    open: 460.0,
    high: 464.0,
    low: 455.0,
    volume: 2846
  },
  CBBL: {
    ltp: 987.0,
    change: -2.8,
    changePercent: -0.28,
    previousClose: 989.8,
    open: 989.0,
    high: 994.0,
    low: 982.0,
    volume: 59602
  },
  CFCL: {
    ltp: 598.0,
    change: -7.0,
    changePercent: -1.16,
    previousClose: 605.0,
    open: 602.0,
    high: 606.0,
    low: 595.0,
    volume: 117127
  },
  CGH: {
    ltp: 728.0,
    change: 4.6,
    changePercent: 0.64,
    previousClose: 723.4,
    open: 724.0,
    high: 735.0,
    low: 720.0,
    volume: 14535
  },
  CHCL: {
    ltp: 338.0,
    change: 0.2,
    changePercent: 0.06,
    previousClose: 337.8,
    open: 337.8,
    high: 342.0,
    low: 336.0,
    volume: 30293
  }
};

const ZERO_DIVIDEND_TICKERS = new Set([
  'UPPER',
  'NIFRA',
  'MKJC',
  'NYADI',
  'CITY',
  'MEN',
  'BGL',
  'SMJC',
  'RAWA',
  'MAKAR',
  'BHUWANI',
  'BHESH',
  'ULHC',
  'ANLB',
  'MKHL',
  'HATHY'
]);

export const NEPSE_STOCKS: NepseStock[] = (() => {
  const stockMap = new Map<string, NepseStock>();
  for (const stock of RAW_NEPSE_STOCKS) {
    if (!stockMap.has(stock.symbol)) {
      stockMap.set(stock.symbol, stock);
    } else {
      // Merge records to keep the most comprehensive data
      const existing = stockMap.get(stock.symbol)!;
      stockMap.set(stock.symbol, {
        ...existing,
        ...stock,
        keyInsights:
          stock.keyInsights && stock.keyInsights.length > 0
            ? stock.keyInsights
            : existing.keyInsights,
        historicalPrices:
          stock.historicalPrices && stock.historicalPrices.length > 0
            ? stock.historicalPrices
            : existing.historicalPrices,
        quarterlyFinancials:
          stock.quarterlyFinancials && stock.quarterlyFinancials.length > 0
            ? stock.quarterlyFinancials
            : existing.quarterlyFinancials,
        description:
          stock.description && stock.description.length > (existing.description || '').length
            ? stock.description
            : existing.description
      });
    }
  }

  // Apply official NEPSE session calibrations
  for (const [sym, calib] of Object.entries(OFFICIAL_NEPSE_CALIBRATIONS)) {
    if (stockMap.has(sym)) {
      const current = stockMap.get(sym)!;
      stockMap.set(sym, {
        ...current,
        ...calib
      });
    }
  }

  // Enforce zero-dividend integrity and daily range consistency across all tickers
  for (const stock of stockMap.values()) {
    if (ZERO_DIVIDEND_TICKERS.has(stock.symbol)) {
      stock.dividendYield = 0.0;
    }
    if (stock.high !== undefined && stock.high < stock.ltp) {
      stock.high = stock.ltp;
    }
    if (stock.low !== undefined && stock.low > stock.ltp) {
      stock.low = stock.ltp;
    }
  }

  return Array.from(stockMap.values());
})();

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
  nepseIndex: 2748.25,
  nepseChange: 38.64,
  nepseChangePercent: 1.43,
  sensitiveIndex: 482.10,
  sensitiveChange: 6.85,
  sensitiveChangePercent: 1.44,
  turnoverArba: 8.42,
  totalSharesTraded: 19842500,
  totalTransactions: 98450,
  marketStatus: 'OPEN',
  lastUpdated: '14:45:00 NPT'
};
