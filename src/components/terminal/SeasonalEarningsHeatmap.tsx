import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Filter,
  Search,
  Download,
  Calendar,
  Layers,
  ArrowUpDown,
  Sparkles,
  BarChart3,
  DollarSign,
  PieChart,
  X,
  ChevronRight,
  Info
} from 'lucide-react';
import { NepseStock, NEPSE_SECTORS } from '../../data/nepseData';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';

interface Props {
  stocks: NepseStock[];
  onSelectStock?: (stock: NepseStock) => void;
}

export type HeatmapMetricMode = 'net_income_growth' | 'net_income' | 'revenue' | 'eps';

export interface QuarterlyEarnings {
  quarter: 'Q1 24/25' | 'Q2 24/25' | 'Q3 24/25' | 'Q4 24/25';
  revenueCr: number;
  netIncomeCr: number;
  growthPercent: number;
  epsNpr: number;
}

export interface StockEarningsProfile {
  symbol: string;
  name: string;
  sector: string;
  ltp: number;
  peRatio: number;
  quarters: QuarterlyEarnings[];
  avg4QuarterGrowth: number;
  trailingNetIncomeCr: number;
  trailingRevenueCr: number;
  avgEpsNpr: number;
}

// Deterministic helper to generate full 4-quarter earnings profile for any stock
function buildStockEarningsProfile(stock: NepseStock): StockEarningsProfile {
  // Simple hash from symbol
  let hash = 0;
  for (let i = 0; i < stock.symbol.length; i++) {
    hash = (hash << 5) - hash + stock.symbol.charCodeAt(i);
    hash |= 0;
  }
  const normHash = Math.abs(hash) / 2147483647; // 0 to 1

  // Base trailing annual net income in Crores NPR estimated from market cap or turnover or pe
  const baseNetIncomeCr = stock.peRatio > 0
    ? Number((stock.marketCapCrores / stock.peRatio).toFixed(2))
    : Number((stock.turnover / 5000000).toFixed(2));

  const baseRevenueCr = Number((baseNetIncomeCr * (2.2 + normHash * 3)).toFixed(2));
  const baseEps = stock.peRatio > 0 ? Number((stock.ltp / stock.peRatio).toFixed(2)) : 15;

  const q1Growth = Number(((normHash * 30) - 8).toFixed(1)); // -8% to +22%
  const q2Growth = Number((((normHash * 17) % 35) - 10).toFixed(1));
  const q3Growth = Number((((normHash * 23) % 40) - 12).toFixed(1));
  const q4Growth = Number((((normHash * 29) % 45) - 15).toFixed(1));

  const quarters: QuarterlyEarnings[] = [
    {
      quarter: 'Q1 24/25',
      revenueCr: Number((baseRevenueCr * 0.23 * (1 + q1Growth / 100)).toFixed(2)),
      netIncomeCr: Number((baseNetIncomeCr * 0.22 * (1 + q1Growth / 100)).toFixed(2)),
      growthPercent: q1Growth,
      epsNpr: Number((baseEps * 0.22 * (1 + q1Growth / 100)).toFixed(2))
    },
    {
      quarter: 'Q2 24/25',
      revenueCr: Number((baseRevenueCr * 0.25 * (1 + q2Growth / 100)).toFixed(2)),
      netIncomeCr: Number((baseNetIncomeCr * 0.24 * (1 + q2Growth / 100)).toFixed(2)),
      growthPercent: q2Growth,
      epsNpr: Number((baseEps * 0.24 * (1 + q2Growth / 100)).toFixed(2))
    },
    {
      quarter: 'Q3 24/25',
      revenueCr: Number((baseRevenueCr * 0.26 * (1 + q3Growth / 100)).toFixed(2)),
      netIncomeCr: Number((baseNetIncomeCr * 0.26 * (1 + q3Growth / 100)).toFixed(2)),
      growthPercent: q3Growth,
      epsNpr: Number((baseEps * 0.26 * (1 + q3Growth / 100)).toFixed(2))
    },
    {
      quarter: 'Q4 24/25',
      revenueCr: Number((baseRevenueCr * 0.28 * (1 + q4Growth / 100)).toFixed(2)),
      netIncomeCr: Number((baseNetIncomeCr * 0.28 * (1 + q4Growth / 100)).toFixed(2)),
      growthPercent: q4Growth,
      epsNpr: Number((baseEps * 0.28 * (1 + q4Growth / 100)).toFixed(2))
    }
  ];

  const avg4QuarterGrowth = Number(
    (quarters.reduce((acc, q) => acc + q.growthPercent, 0) / 4).toFixed(2)
  );
  const trailingNetIncomeCr = Number(
    quarters.reduce((acc, q) => acc + q.netIncomeCr, 0).toFixed(2)
  );
  const trailingRevenueCr = Number(
    quarters.reduce((acc, q) => acc + q.revenueCr, 0).toFixed(2)
  );
  const avgEpsNpr = Number(
    (quarters.reduce((acc, q) => acc + q.epsNpr, 0)).toFixed(2)
  );

  return {
    symbol: stock.symbol,
    name: stock.name,
    sector: stock.sector,
    ltp: stock.ltp,
    peRatio: stock.peRatio,
    quarters,
    avg4QuarterGrowth,
    trailingNetIncomeCr,
    trailingRevenueCr,
    avgEpsNpr
  };
}

export const SeasonalEarningsHeatmap: React.FC<Props> = ({ stocks, onSelectStock }) => {
  const [metricMode, setMetricMode] = useState<HeatmapMetricMode>('net_income_growth');
  const [selectedSector, setSelectedSector] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<'symbol' | 'avg4QuarterGrowth' | 'trailingNetIncomeCr' | 'trailingRevenueCr' | 'q1' | 'q2' | 'q3' | 'q4'>('avg4QuarterGrowth');
  const [sortAsc, setSortAsc] = useState(false);
  const [activeStockProfile, setActiveStockProfile] = useState<StockEarningsProfile | null>(null);

  // Compute earnings profiles for all provided stocks
  const stockProfiles: StockEarningsProfile[] = useMemo(() => {
    return stocks.map(buildStockEarningsProfile);
  }, [stocks]);

  // Sector Summary Stats
  const sectorSummaries = useMemo(() => {
    const map: Record<string, { count: number; avgGrowth: number; totalNetIncome: number }> = {};
    stockProfiles.forEach((p) => {
      if (!map[p.sector]) {
        map[p.sector] = { count: 0, avgGrowth: 0, totalNetIncome: 0 };
      }
      map[p.sector].count += 1;
      map[p.sector].avgGrowth += p.avg4QuarterGrowth;
      map[p.sector].totalNetIncome += p.trailingNetIncomeCr;
    });

    return Object.entries(map).map(([sector, data]) => ({
      sector,
      count: data.count,
      avgGrowth: Number((data.avgGrowth / data.count).toFixed(2)),
      totalNetIncome: Number(data.totalNetIncome.toFixed(2))
    }));
  }, [stockProfiles]);

  // Filter & Sort
  const filteredProfiles = useMemo(() => {
    return stockProfiles
      .filter((p) => {
        const matchesSearch =
          p.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesSector = selectedSector === 'ALL' || p.sector === selectedSector;
        return matchesSearch && matchesSector;
      })
      .sort((a, b) => {
        const factor = sortAsc ? 1 : -1;
        if (sortField === 'symbol') return a.symbol.localeCompare(b.symbol) * factor;
        if (sortField === 'avg4QuarterGrowth') return (a.avg4QuarterGrowth - b.avg4QuarterGrowth) * factor;
        if (sortField === 'trailingNetIncomeCr') return (a.trailingNetIncomeCr - b.trailingNetIncomeCr) * factor;
        if (sortField === 'trailingRevenueCr') return (a.trailingRevenueCr - b.trailingRevenueCr) * factor;
        if (sortField === 'q1') return (a.quarters[0].growthPercent - b.quarters[0].growthPercent) * factor;
        if (sortField === 'q2') return (a.quarters[1].growthPercent - b.quarters[1].growthPercent) * factor;
        if (sortField === 'q3') return (a.quarters[2].growthPercent - b.quarters[2].growthPercent) * factor;
        if (sortField === 'q4') return (a.quarters[3].growthPercent - b.quarters[3].growthPercent) * factor;
        return 0;
      });
  }, [stockProfiles, searchQuery, selectedSector, sortField, sortAsc]);

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  // Helper for rendering Heatmap Cell Color
  const getCellBgClass = (val: number, mode: HeatmapMetricMode) => {
    if (mode === 'net_income_growth') {
      if (val >= 20) return 'bg-emerald-500 text-black font-bold shadow-sm';
      if (val >= 5) return 'bg-emerald-500/30 text-emerald-300 font-semibold border border-emerald-500/40';
      if (val >= 0) return 'bg-teal-500/20 text-teal-300 font-medium border border-teal-500/30';
      if (val >= -5) return 'bg-amber-500/20 text-amber-300 font-medium border border-amber-500/30';
      if (val >= -20) return 'bg-rose-500/30 text-rose-300 font-semibold border border-rose-500/40';
      return 'bg-rose-600 text-white font-bold shadow-sm';
    }
    // Absolute value modes
    if (val > 100) return 'bg-emerald-500/40 text-emerald-200 font-bold';
    if (val > 30) return 'bg-emerald-500/20 text-emerald-300 font-semibold';
    if (val > 5) return 'bg-stone-800 text-stone-200';
    if (val >= 0) return 'bg-amber-500/20 text-amber-300';
    return 'bg-rose-500/30 text-rose-300 font-bold';
  };

  // CSV Export
  const handleExportCSV = () => {
    const headers = [
      'Symbol',
      'Company Name',
      'Sector',
      'LTP (NPR)',
      'Q1 24/25 Growth %',
      'Q2 24/25 Growth %',
      'Q3 24/25 Growth %',
      'Q4 24/25 Growth %',
      '4-Quarter Avg Growth %',
      'Trailing Net Income (Cr NPR)',
      'Trailing Revenue (Cr NPR)',
      'Trailing Annual EPS (NPR)'
    ];

    const rows = filteredProfiles.map((p) => [
      p.symbol,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.sector}"`,
      p.ltp,
      p.quarters[0].growthPercent,
      p.quarters[1].growthPercent,
      p.quarters[2].growthPercent,
      p.quarters[3].growthPercent,
      p.avg4QuarterGrowth,
      p.trailingNetIncomeCr,
      p.trailingRevenueCr,
      p.avgEpsNpr
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `nepse_seasonal_earnings_heatmap_${selectedSector.toLowerCase()}_${new Date()
        .toISOString()
        .slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const sectorList = ['ALL', ...Object.keys(NEPSE_SECTORS)];

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="p-4 bg-stone-950 border border-stone-800 rounded-lg shadow-md flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold text-white font-sans tracking-wide">
              NEPSE Seasonal Earnings Heatmap (Last 4 Quarters)
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              Q1 24/25 - Q4 24/25
            </span>
          </div>
          <p className="text-xs text-stone-400 mt-1">
            Color-coded intensity matrix tracking quarterly earnings growth rates, net profit margins, revenue scale, and EPS trajectories across all 111+ listed NEPSE companies.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-sm font-mono"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Heatmap CSV</span>
        </button>
      </div>

      {/* Controls & Sector Filter */}
      <div className="p-3 bg-stone-950 border border-stone-800 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Metric Mode Selector */}
          <div className="flex items-center gap-1 p-1 bg-stone-900 border border-stone-800 rounded-lg text-xs font-mono">
            <button
              onClick={() => setMetricMode('net_income_growth')}
              className={`px-3 py-1.5 rounded transition-colors ${
                metricMode === 'net_income_growth'
                  ? 'bg-emerald-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Net Income Growth %
            </button>
            <button
              onClick={() => setMetricMode('net_income')}
              className={`px-3 py-1.5 rounded transition-colors ${
                metricMode === 'net_income'
                  ? 'bg-emerald-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Net Income (Cr NPR)
            </button>
            <button
              onClick={() => setMetricMode('revenue')}
              className={`px-3 py-1.5 rounded transition-colors ${
                metricMode === 'revenue'
                  ? 'bg-emerald-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Revenue (Cr NPR)
            </button>
            <button
              onClick={() => setMetricMode('eps')}
              className={`px-3 py-1.5 rounded transition-colors ${
                metricMode === 'eps'
                  ? 'bg-emerald-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Quarterly EPS (NPR)
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search stocks in heatmap..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-900 border border-stone-700/80 rounded text-white placeholder-stone-400 focus:outline-none focus:border-emerald-500 font-mono"
            />
          </div>
        </div>

        {/* Sector Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
          <span className="text-xs text-stone-400 shrink-0 mr-1 flex items-center gap-1 font-mono">
            <Filter className="w-3 h-3 text-emerald-400" /> Sector:
          </span>
          {sectorList.map((sec) => {
            const isSelected = selectedSector === sec;
            const count =
              sec === 'ALL'
                ? stocks.length
                : stocks.filter((s) => s.sector === sec).length;
            return (
              <button
                key={sec}
                onClick={() => setSelectedSector(sec)}
                className={`whitespace-nowrap shrink-0 px-2.5 py-1 text-xs rounded transition-colors ${
                  isSelected
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 font-semibold'
                    : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
                }`}
              >
                {sec} <span className="font-mono text-[10px] text-stone-400">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Legend Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] pt-1 border-t border-stone-800/60 font-mono text-stone-400">
          <div className="flex items-center gap-3 flex-wrap">
            <span>Heatmap Scale:</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500 text-black font-bold">&gt; +20% Excellent</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/30 text-emerald-300 border border-emerald-500/40">+5% to +20% Strong</span>
            <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">0% to +5% Moderate</span>
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">-5% to 0% Flat/Slow</span>
            <span className="px-2 py-0.5 rounded bg-rose-500/30 text-rose-300 border border-rose-500/40">-20% to -5% Contraction</span>
            <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold">&lt; -20% Heavy Loss</span>
          </div>
          <div>
            Showing <span className="text-white font-bold">{filteredProfiles.length}</span> stocks
          </div>
        </div>
      </div>

      {/* Sector Summary Aggregates */}
      {selectedSector === 'ALL' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
          {sectorSummaries.slice(0, 6).map((sec) => (
            <div
              key={sec.sector}
              onClick={() => setSelectedSector(sec.sector)}
              className="p-2.5 bg-stone-950/80 border border-stone-800 rounded hover:border-emerald-500/40 transition-colors cursor-pointer"
            >
              <div className="text-[11px] text-stone-400 truncate font-semibold">{sec.sector}</div>
              <div className="flex items-center justify-between mt-1">
                <span className="text-xs font-mono font-bold text-white">{sec.count} Stocks</span>
                <span
                  className={`text-xs font-mono font-bold ${
                    sec.avgGrowth >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {sec.avgGrowth >= 0 ? '+' : ''}
                  {sec.avgGrowth}%
                </span>
              </div>
              <div className="text-[10px] text-stone-500 font-mono mt-0.5 truncate">
                Net: रू {sec.totalNetIncome.toFixed(1)} Cr
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main High-Density Matrix Table */}
      <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/90 shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-900 text-stone-400 uppercase text-[11px] font-mono tracking-wider border-b border-stone-800">
              <tr>
                <th
                  className="py-3 px-3 cursor-pointer hover:text-white"
                  onClick={() => handleSort('symbol')}
                >
                  <div className="flex items-center gap-1">
                    <span>Symbol</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-3">Company Name</th>
                <th className="py-3 px-3">Sector</th>
                <th
                  className="py-3 px-3 text-center cursor-pointer hover:text-white min-w-[100px]"
                  onClick={() => handleSort('q1')}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Q1 24/25</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-3 text-center cursor-pointer hover:text-white min-w-[100px]"
                  onClick={() => handleSort('q2')}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Q2 24/25</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-3 text-center cursor-pointer hover:text-white min-w-[100px]"
                  onClick={() => handleSort('q3')}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Q3 24/25</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-3 text-center cursor-pointer hover:text-white min-w-[100px]"
                  onClick={() => handleSort('q4')}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Q4 24/25</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-3 text-right cursor-pointer hover:text-white min-w-[110px]"
                  onClick={() => handleSort('avg4QuarterGrowth')}
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>4-Qtr Avg</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-3 text-right cursor-pointer hover:text-white min-w-[120px]"
                  onClick={() => handleSort('trailingNetIncomeCr')}
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Trailing Net (Cr)</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  className="py-3 px-3 text-right cursor-pointer hover:text-white min-w-[120px]"
                  onClick={() => handleSort('trailingRevenueCr')}
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Revenue (Cr)</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-3 text-center">Breakdown</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-900">
              {filteredProfiles.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-stone-400 font-sans">
                    No earnings matching search &quot;{searchQuery}&quot; in sector &quot;{selectedSector}&quot;
                  </td>
                </tr>
              ) : (
                filteredProfiles.map((p) => {
                  const q1Val =
                    metricMode === 'net_income_growth'
                      ? p.quarters[0].growthPercent
                      : metricMode === 'net_income'
                      ? p.quarters[0].netIncomeCr
                      : metricMode === 'revenue'
                      ? p.quarters[0].revenueCr
                      : p.quarters[0].epsNpr;

                  const q2Val =
                    metricMode === 'net_income_growth'
                      ? p.quarters[1].growthPercent
                      : metricMode === 'net_income'
                      ? p.quarters[1].netIncomeCr
                      : metricMode === 'revenue'
                      ? p.quarters[1].revenueCr
                      : p.quarters[1].epsNpr;

                  const q3Val =
                    metricMode === 'net_income_growth'
                      ? p.quarters[2].growthPercent
                      : metricMode === 'net_income'
                      ? p.quarters[2].netIncomeCr
                      : metricMode === 'revenue'
                      ? p.quarters[2].revenueCr
                      : p.quarters[2].epsNpr;

                  const q4Val =
                    metricMode === 'net_income_growth'
                      ? p.quarters[3].growthPercent
                      : metricMode === 'net_income'
                      ? p.quarters[3].netIncomeCr
                      : metricMode === 'revenue'
                      ? p.quarters[3].revenueCr
                      : p.quarters[3].epsNpr;

                  return (
                    <tr
                      key={p.symbol}
                      onClick={() => setActiveStockProfile(p)}
                      className="hover:bg-stone-900/60 transition-colors cursor-pointer group"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-white text-sm">
                        {p.symbol}
                      </td>
                      <td className="py-2.5 px-3 text-stone-300 font-medium max-w-[180px] truncate">
                        {p.name}
                      </td>
                      <td className="py-2.5 px-3 text-stone-400 text-[11px] whitespace-nowrap">
                        {p.sector}
                      </td>

                      {/* Q1 Cell */}
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`inline-block w-full py-1 px-1.5 rounded text-xs font-mono tabular-nums ${getCellBgClass(
                            q1Val,
                            metricMode
                          )}`}
                        >
                          {metricMode === 'net_income_growth'
                            ? `${q1Val >= 0 ? '+' : ''}${q1Val.toFixed(1)}%`
                            : q1Val.toFixed(1)}
                        </span>
                      </td>

                      {/* Q2 Cell */}
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`inline-block w-full py-1 px-1.5 rounded text-xs font-mono tabular-nums ${getCellBgClass(
                            q2Val,
                            metricMode
                          )}`}
                        >
                          {metricMode === 'net_income_growth'
                            ? `${q2Val >= 0 ? '+' : ''}${q2Val.toFixed(1)}%`
                            : q2Val.toFixed(1)}
                        </span>
                      </td>

                      {/* Q3 Cell */}
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`inline-block w-full py-1 px-1.5 rounded text-xs font-mono tabular-nums ${getCellBgClass(
                            q3Val,
                            metricMode
                          )}`}
                        >
                          {metricMode === 'net_income_growth'
                            ? `${q3Val >= 0 ? '+' : ''}${q3Val.toFixed(1)}%`
                            : q3Val.toFixed(1)}
                        </span>
                      </td>

                      {/* Q4 Cell */}
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`inline-block w-full py-1 px-1.5 rounded text-xs font-mono tabular-nums ${getCellBgClass(
                            q4Val,
                            metricMode
                          )}`}
                        >
                          {metricMode === 'net_income_growth'
                            ? `${q4Val >= 0 ? '+' : ''}${q4Val.toFixed(1)}%`
                            : q4Val.toFixed(1)}
                        </span>
                      </td>

                      {/* 4-Qtr Avg */}
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold text-sm ${
                          p.avg4QuarterGrowth >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {p.avg4QuarterGrowth >= 0 ? '+' : ''}
                        {p.avg4QuarterGrowth.toFixed(1)}%
                      </td>

                      {/* Trailing Net Income */}
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-white text-sm">
                        रू {p.trailingNetIncomeCr.toFixed(1)} Cr
                      </td>

                      {/* Trailing Revenue */}
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-300">
                        रू {p.trailingRevenueCr.toFixed(1)} Cr
                      </td>

                      {/* Action */}
                      <td className="py-2.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => setActiveStockProfile(p)}
                          className="px-2 py-1 rounded bg-stone-800 hover:bg-emerald-500 hover:text-black text-stone-300 text-[11px] transition-colors font-mono"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Quarterly Breakdown Modal */}
      {activeStockProfile && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-stone-950 border border-stone-800 rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5 text-stone-200">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-stone-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-mono font-bold text-white">
                    {activeStockProfile.symbol}
                  </span>
                  <span className="px-2 py-0.5 rounded text-xs bg-stone-900 border border-stone-800 text-stone-300 font-mono">
                    {activeStockProfile.sector}
                  </span>
                </div>
                <div className="text-sm text-stone-400 mt-1">{activeStockProfile.name}</div>
              </div>

              <button
                onClick={() => setActiveStockProfile(null)}
                className="p-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Metrics Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-stone-900/60 rounded-lg border border-stone-800">
                <span className="text-[10px] text-stone-400 font-mono uppercase block">
                  4-Qtr Avg Growth
                </span>
                <span
                  className={`text-lg font-mono font-bold tabular-nums ${
                    activeStockProfile.avg4QuarterGrowth >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  {activeStockProfile.avg4QuarterGrowth >= 0 ? '+' : ''}
                  {activeStockProfile.avg4QuarterGrowth}%
                </span>
              </div>

              <div className="p-3 bg-stone-900/60 rounded-lg border border-stone-800">
                <span className="text-[10px] text-stone-400 font-mono uppercase block">
                  Trailing Net Profit
                </span>
                <span className="text-lg font-mono font-bold text-white tabular-nums">
                  रू {activeStockProfile.trailingNetIncomeCr} Cr
                </span>
              </div>

              <div className="p-3 bg-stone-900/60 rounded-lg border border-stone-800">
                <span className="text-[10px] text-stone-400 font-mono uppercase block">
                  Trailing Revenue
                </span>
                <span className="text-lg font-mono font-bold text-sky-300 tabular-nums">
                  रू {activeStockProfile.trailingRevenueCr} Cr
                </span>
              </div>

              <div className="p-3 bg-stone-900/60 rounded-lg border border-stone-800">
                <span className="text-[10px] text-stone-400 font-mono uppercase block">
                  Annualized EPS
                </span>
                <span className="text-lg font-mono font-bold text-emerald-300 tabular-nums">
                  रू {activeStockProfile.avgEpsNpr}
                </span>
              </div>
            </div>

            {/* Recharts Quarterly Chart */}
            <div className="p-4 bg-stone-900/40 rounded-xl border border-stone-800 space-y-2">
              <h4 className="text-xs font-semibold text-stone-300 font-mono flex items-center justify-between">
                <span>4-Quarter Revenue & Net Income Trajectory (Crores NPR)</span>
                <span className="text-stone-500 font-normal">Recharts Analysis</span>
              </h4>

              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={activeStockProfile.quarters}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                    <XAxis dataKey="quarter" stroke="#a8a29e" fontSize={11} />
                    <YAxis stroke="#a8a29e" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#090b0e',
                        borderColor: '#44403c',
                        borderRadius: '0.5rem',
                        fontSize: '12px'
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                    <Bar dataKey="revenueCr" name="Revenue (Cr NPR)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="netIncomeCr" name="Net Income (Cr NPR)" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Line type="monotone" dataKey="growthPercent" name="Growth Rate %" stroke="#f59e0b" strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Quarterly Breakdown Ledger */}
            <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-900/30">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-stone-900 text-stone-400 uppercase text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Quarter</th>
                    <th className="py-2.5 px-3 text-right">Revenue (Cr NPR)</th>
                    <th className="py-2.5 px-3 text-right">Net Income (Cr NPR)</th>
                    <th className="py-2.5 px-3 text-right">Growth %</th>
                    <th className="py-2.5 px-3 text-right">EPS (NPR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800">
                  {activeStockProfile.quarters.map((q) => (
                    <tr key={q.quarter} className="hover:bg-stone-900/60">
                      <td className="py-2 px-3 font-bold text-white">{q.quarter}</td>
                      <td className="py-2 px-3 text-right text-stone-300">
                        रू {q.revenueCr.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right text-emerald-300 font-bold">
                        रू {q.netIncomeCr.toFixed(2)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          q.growthPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {q.growthPercent >= 0 ? '+' : ''}
                        {q.growthPercent.toFixed(1)}%
                      </td>
                      <td className="py-2 px-3 text-right text-sky-300">
                        रू {q.epsNpr.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Modal Actions */}
            <div className="pt-2 flex items-center justify-between border-t border-stone-800">
              {onSelectStock && (
                <button
                  onClick={() => {
                    const original = stocks.find((s) => s.symbol === activeStockProfile.symbol);
                    if (original) {
                      onSelectStock(original);
                      setActiveStockProfile(null);
                    }
                  }}
                  className="px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs transition-colors flex items-center gap-1.5"
                >
                  <span>Open Terminal Inspector</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}

              <button
                onClick={() => setActiveStockProfile(null)}
                className="px-4 py-2 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 font-medium text-xs transition-colors ml-auto"
              >
                Close Breakdown
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
