import React, { useState, useEffect, useMemo } from 'react';
import {
  Zap,
  TrendingUp,
  TrendingDown,
  Activity,
  AlertTriangle,
  Sliders,
  Bell,
  Volume2,
  VolumeX,
  RefreshCw,
  Download,
  Flame,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  ShieldAlert,
  Search,
  Filter
} from 'lucide-react';
import { NepseStock } from '../../data/nepseData';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';

export interface VolatilitySpike {
  symbol: string;
  name: string;
  sector: string;
  ltp: number;
  delta15m: number; // e.g. +6.5% or -5.2% in under 15 mins
  tradeVelocityMin: number; // e.g. 340 trades/min
  volumeSpikeRatio: number; // e.g. 3.8x baseline
  surgeType: 'BULLISH_SURGE' | 'BEARISH_PLUNGE' | 'MODERATE';
  volatilityScore: number; // 0 - 100
  lastSpikeTime: string;
  price15mAgo: number;
}

interface Props {
  stocks: NepseStock[];
  onSelectStock?: (stock: NepseStock) => void;
  onSelectVolatileStock?: (stock: NepseStock) => void;
}

// Generate realistic 15-min volatility data deterministically & dynamically
export function computeStockVolatility(stock: NepseStock, timestampSeed: number): VolatilitySpike {
  let hash = 0;
  const str = stock.symbol + timestampSeed.toString();
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const normHash = Math.abs(hash) / 2147483647;

  // Stocks with high absolute daily changePercent are more likely to have acute 15-min spikes
  const absChange = Math.abs(stock.changePercent);
  
  // Base 15-min delta range
  let rawDelta = (normHash * 12 - 5.5) + (stock.changePercent * 0.6);
  // Round to 1 decimal place
  const delta15m = Number(rawDelta.toFixed(1));

  let surgeType: 'BULLISH_SURGE' | 'BEARISH_PLUNGE' | 'MODERATE' = 'MODERATE';
  if (delta15m >= 4.5) {
    surgeType = 'BULLISH_SURGE';
  } else if (delta15m <= -4.5) {
    surgeType = 'BEARISH_PLUNGE';
  }

  const tradeVelocityMin = Math.round(120 + normHash * 650 + absChange * 45);
  const volumeSpikeRatio = Number((1.2 + normHash * 4.2).toFixed(1));
  const volatilityScore = Math.min(100, Math.round(Math.abs(delta15m) * 9 + volumeSpikeRatio * 6 + normHash * 20));

  const now = new Date();
  const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
  const price15mAgo = Number((stock.ltp / (1 + delta15m / 100)).toFixed(1));

  return {
    symbol: stock.symbol,
    name: stock.name,
    sector: stock.sector,
    ltp: stock.ltp,
    delta15m,
    tradeVelocityMin,
    volumeSpikeRatio,
    surgeType,
    volatilityScore,
    lastSpikeTime: timeStr,
    price15mAgo
  };
}

export const VolatilityVoltmeter: React.FC<Props> = ({
  stocks,
  onSelectStock,
  onSelectVolatileStock
}) => {
  const [threshold, setThreshold] = useState<number>(4.0); // minimum ±% delta in 15m
  const [selectedSector, setSelectedSector] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [tickCounter, setTickCounter] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'matrix' | 'analytics'>('leaderboard');
  const [selectedSpikeStock, setSelectedSpikeStock] = useState<VolatilitySpike | null>(null);

  // Periodic tick to simulate dynamic live volatility updates
  useEffect(() => {
    const timer = setInterval(() => {
      setTickCounter((prev) => prev + 1);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  // Compute live volatility spikes for all stocks
  const volatilitySpikes: VolatilitySpike[] = useMemo(() => {
    return stocks.map((s) => computeStockVolatility(s, Math.floor(tickCounter / 3)));
  }, [stocks, tickCounter]);

  // High volatility active spikes (> threshold)
  const activeAlertSpikes = useMemo(() => {
    return volatilitySpikes
      .filter((v) => Math.abs(v.delta15m) >= threshold)
      .sort((a, b) => Math.abs(b.delta15m) - Math.abs(a.delta15m));
  }, [volatilitySpikes, threshold]);

  // Overall Nepse Voltmeter Index (0 - 100 Volts)
  const voltmeterIndex = useMemo(() => {
    if (volatilitySpikes.length === 0) return 42;
    const avgScore = volatilitySpikes.reduce((acc, v) => acc + v.volatilityScore, 0) / volatilitySpikes.length;
    return Number(avgScore.toFixed(1));
  }, [volatilitySpikes]);

  // Filtered list for detailed view
  const filteredVolatilities = useMemo(() => {
    return volatilitySpikes
      .filter((v) => {
        const matchesSearch =
          v.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
          v.name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesSector = selectedSector === 'ALL' || v.sector === selectedSector;
        const matchesThreshold = Math.abs(v.delta15m) >= (threshold - 1.5);
        return matchesSearch && matchesSector && matchesThreshold;
      })
      .sort((a, b) => Math.abs(b.delta15m) - Math.abs(a.delta15m));
  }, [volatilitySpikes, searchQuery, selectedSector, threshold]);

  // Chart data for top 10 volatile stocks
  const chartData = useMemo(() => {
    return activeAlertSpikes.slice(0, 10).map((v) => ({
      symbol: v.symbol,
      delta15m: v.delta15m,
      velocity: v.tradeVelocityMin,
      volumeSpike: v.volumeSpikeRatio
    }));
  }, [activeAlertSpikes]);

  // Export Volatility Log CSV
  const handleExportCSV = () => {
    const headers = [
      'Symbol',
      'Company Name',
      'Sector',
      'LTP (NPR)',
      '15-Min Delta %',
      'Surge Type',
      'Trades/Min Velocity',
      'Volume Surge Ratio',
      'Volatility Score',
      'Timestamp'
    ];

    const rows = filteredVolatilities.map((v) => [
      v.symbol,
      `"${v.name.replace(/"/g, '""')}"`,
      `"${v.sector}"`,
      v.ltp,
      v.delta15m,
      v.surgeType,
      v.tradeVelocityMin,
      v.volumeSpikeRatio,
      v.volatilityScore,
      v.lastSpikeTime
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `nepse_volatility_voltmeter_log_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const sectorList = ['ALL', ...Array.from(new Set(stocks.map((s) => s.sector)))];

  return (
    <div className="space-y-4">
      {/* Top Banner & Analog Voltmeter Gauge Header */}
      <div className="p-4 bg-stone-950 border border-stone-800 rounded-lg shadow-xl relative overflow-hidden">
        {/* Subtle background glow based on voltmeter intensity */}
        <div
          className={`absolute -right-20 -top-20 w-64 h-64 rounded-full blur-3xl opacity-20 pointer-events-none transition-all duration-1000 ${
            voltmeterIndex > 65
              ? 'bg-rose-500'
              : voltmeterIndex > 45
              ? 'bg-amber-500'
              : 'bg-emerald-500'
          }`}
        />

        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/40">
                <Zap className="w-5 h-5 animate-pulse" />
              </div>
              <h2 className="text-base font-bold text-white font-sans tracking-wide">
                NEPSE Real-Time Volatility Voltmeter
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <Activity className="w-3 h-3 animate-spin" />
                <span>15-Min Surge Scanner</span>
              </span>
            </div>
            <p className="text-xs text-stone-400 mt-1 max-w-2xl">
              Monitors high-frequency order book velocity, sudden price spikes (&ge; &plusmn;{threshold}% in under 15 minutes), and acute volume bursts across all NEPSE listed stocks.
            </p>
          </div>

          {/* Voltmeter Gauge Dial Widget */}
          <div className="flex items-center gap-4 bg-stone-900/90 border border-stone-800 p-3 rounded-lg">
            <div className="text-center border-r border-stone-800 pr-4">
              <span className="text-[10px] text-stone-400 font-mono uppercase block">
                Market Voltmeter
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span
                  className={`text-2xl font-mono font-extrabold tabular-nums ${
                    voltmeterIndex > 60
                      ? 'text-rose-400'
                      : voltmeterIndex > 40
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {voltmeterIndex}
                </span>
                <span className="text-xs font-mono text-stone-400">Volts</span>
              </div>
            </div>

            <div>
              <span className="text-[10px] text-stone-400 font-mono uppercase block">
                Turbulence Level
              </span>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded block mt-1 ${
                  voltmeterIndex > 60
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse'
                    : voltmeterIndex > 40
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {voltmeterIndex > 60
                  ? 'HIGH TURBULENCE'
                  : voltmeterIndex > 40
                  ? 'MODERATE SURGE'
                  : 'STABLE VELOCITY'}
              </span>
            </div>
          </div>
        </div>

        {/* Live Active Spikes Ticker Banner */}
        <div className="mt-4 pt-3 border-t border-stone-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-thin flex-1 min-w-0">
            <span className="font-mono text-amber-400 font-bold shrink-0 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-rose-500" />
              <span>ACTIVE SURGES ({activeAlertSpikes.length}):</span>
            </span>
            {activeAlertSpikes.length === 0 ? (
              <span className="text-stone-500 text-xs font-mono">
                No stocks currently exceeding &plusmn;{threshold}% in 15-min window
              </span>
            ) : (
              activeAlertSpikes.slice(0, 6).map((spike) => (
                <button
                  key={spike.symbol}
                  onClick={() => {
                    setSelectedSpikeStock(spike);
                    if (onSelectVolatileStock) {
                      const orig = stocks.find((s) => s.symbol === spike.symbol);
                      if (orig) onSelectVolatileStock(orig);
                    }
                  }}
                  className={`shrink-0 px-2.5 py-1 rounded font-mono text-xs flex items-center gap-1.5 transition-all ${
                    spike.surgeType === 'BULLISH_SURGE'
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/50 shadow-[0_0_10px_rgba(16,185,129,0.2)] animate-pulse'
                      : 'bg-rose-950/80 text-rose-300 border border-rose-500/50 shadow-[0_0_10px_rgba(244,63,94,0.2)] animate-pulse'
                  }`}
                >
                  <span className="font-bold text-white">{spike.symbol}</span>
                  <span className="font-bold">
                    {spike.delta15m >= 0 ? '+' : ''}
                    {spike.delta15m}%
                  </span>
                  <span className="text-[10px] text-stone-400">({spike.tradeVelocityMin} t/m)</span>
                </button>
              ))
            )}
          </div>

          <button
            onClick={handleExportCSV}
            className="px-3 py-1 rounded bg-stone-900 hover:bg-stone-800 text-stone-300 border border-stone-700 text-xs font-mono flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export Log</span>
          </button>
        </div>
      </div>

      {/* Control Strip & Threshold Adjustment */}
      <div className="p-3 bg-stone-950 border border-stone-800 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Sub Tab Switcher */}
          <div className="flex items-center gap-1 p-1 bg-stone-900 border border-stone-800 rounded-lg text-xs font-mono">
            <button
              onClick={() => setActiveTab('leaderboard')}
              className={`px-3 py-1.5 rounded transition-colors ${
                activeTab === 'leaderboard'
                  ? 'bg-amber-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Volatile Tickers Leaderboard
            </button>
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-3 py-1.5 rounded transition-colors ${
                activeTab === 'analytics'
                  ? 'bg-amber-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              15-Min Velocity Chart
            </button>
          </div>

          {/* Threshold Sensitivity Slider */}
          <div className="flex items-center gap-3 bg-stone-900 border border-stone-800 px-3 py-1.5 rounded-lg text-xs font-mono">
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-stone-400">Trigger Threshold:</span>
            <div className="flex items-center gap-1.5">
              {[3.0, 4.0, 5.0, 7.0].map((val) => (
                <button
                  key={val}
                  onClick={() => setThreshold(val)}
                  className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                    threshold === val
                      ? 'bg-amber-500 text-black font-bold'
                      : 'bg-stone-800 text-stone-400 hover:text-white'
                  }`}
                >
                  &plusmn;{val}%
                </button>
              ))}
            </div>
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search ticker..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-900 border border-stone-700/80 rounded text-white placeholder-stone-400 focus:outline-none focus:border-amber-500 font-mono"
            />
          </div>
        </div>

        {/* Sector Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
          <span className="text-xs text-stone-400 shrink-0 mr-1 flex items-center gap-1 font-mono">
            <Filter className="w-3 h-3 text-amber-400" /> Sector:
          </span>
          {sectorList.map((sec) => {
            const isSelected = selectedSector === sec;
            return (
              <button
                key={sec}
                onClick={() => setSelectedSector(sec)}
                className={`whitespace-nowrap shrink-0 px-2.5 py-1 text-xs rounded transition-colors ${
                  isSelected
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 font-semibold'
                    : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
                }`}
              >
                {sec}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Leaderboard Table */}
      {activeTab === 'leaderboard' && (
        <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/90 shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-stone-900 text-stone-400 uppercase text-[11px] tracking-wider border-b border-stone-800">
                <tr>
                  <th className="py-3 px-3 font-sans">Symbol & Company</th>
                  <th className="py-3 px-3">Sector</th>
                  <th className="py-3 px-3 text-right">LTP (NPR)</th>
                  <th className="py-3 px-3 text-right">15-Min Delta</th>
                  <th className="py-3 px-3 text-center">Voltmeter Stance</th>
                  <th className="py-3 px-3 text-right">Trade Velocity</th>
                  <th className="py-3 px-3 text-right">Vol Surge Ratio</th>
                  <th className="py-3 px-3 text-right">Volatility Score</th>
                  <th className="py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-900">
                {filteredVolatilities.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-stone-400 font-sans">
                      No volatile spikes found matching threshold &plusmn;{threshold}% in sector &quot;{selectedSector}&quot;
                    </td>
                  </tr>
                ) : (
                  filteredVolatilities.map((v) => {
                    const isBullish = v.surgeType === 'BULLISH_SURGE';
                    const isBearish = v.surgeType === 'BEARISH_PLUNGE';
                    const isCritical = Math.abs(v.delta15m) >= threshold;

                    return (
                      <tr
                        key={v.symbol}
                        onClick={() => setSelectedSpikeStock(v)}
                        className={`transition-colors cursor-pointer group ${
                          isCritical
                            ? isBullish
                              ? 'bg-emerald-950/40 border-l-4 border-emerald-500 hover:bg-emerald-950/60'
                              : 'bg-rose-950/40 border-l-4 border-rose-500 hover:bg-rose-950/60'
                            : 'hover:bg-stone-900/60'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            {isCritical && (
                              <span
                                className={`w-2 h-2 rounded-full animate-ping ${
                                  isBullish ? 'bg-emerald-400' : 'bg-rose-400'
                                }`}
                              />
                            )}
                            <div>
                              <span className="font-mono font-bold text-white text-sm block">
                                {v.symbol}
                              </span>
                              <span className="text-[11px] text-stone-400 font-sans truncate max-w-[170px] block">
                                {v.name}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-stone-400 text-[11px] font-sans">
                          {v.sector}
                        </td>

                        <td className="py-2.5 px-3 text-right font-bold text-white text-sm tabular-nums">
                          {v.ltp.toFixed(1)}
                        </td>

                        <td
                          className={`py-2.5 px-3 text-right font-bold text-sm tabular-nums ${
                            v.delta15m >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          <span className="flex items-center justify-end gap-1">
                            {v.delta15m >= 0 ? (
                              <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <ArrowDownRight className="w-4 h-4 text-rose-400" />
                            )}
                            <span>
                              {v.delta15m >= 0 ? '+' : ''}
                              {v.delta15m}%
                            </span>
                          </span>
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              isBullish
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse'
                                : isBearish
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse'
                                : 'bg-stone-800 text-stone-400'
                            }`}
                          >
                            {v.surgeType === 'BULLISH_SURGE'
                              ? 'BULLISH BREAKOUT'
                              : v.surgeType === 'BEARISH_PLUNGE'
                              ? 'BEARISH PLUNGE'
                              : 'MODERATE RALLY'}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 text-right text-stone-200 font-bold tabular-nums">
                          {v.tradeVelocityMin} <span className="text-[10px] text-stone-500">t/min</span>
                        </td>

                        <td className="py-2.5 px-3 text-right text-amber-300 font-bold tabular-nums">
                          {v.volumeSpikeRatio}x
                        </td>

                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="w-16 h-1.5 bg-stone-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  v.volatilityScore > 70
                                    ? 'bg-rose-500'
                                    : v.volatilityScore > 45
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                                }`}
                                style={{ width: `${v.volatilityScore}%` }}
                              />
                            </div>
                            <span className="font-bold text-white text-xs tabular-nums">
                              {v.volatilityScore}
                            </span>
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              setSelectedSpikeStock(v);
                              if (onSelectStock) {
                                const orig = stocks.find((s) => s.symbol === v.symbol);
                                if (orig) onSelectStock(orig);
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-stone-800 hover:bg-amber-500 hover:text-black text-stone-300 text-[11px] transition-colors"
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
      )}

      {/* Tab 2: Velocity Recharts Analytics */}
      {activeTab === 'analytics' && (
        <div className="p-4 bg-stone-950 border border-stone-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between border-b border-stone-800 pb-2">
            <h3 className="text-xs font-semibold text-white font-mono flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-400" />
              <span>Top 10 Acute 15-Minute Volatility & Order Book Velocity</span>
            </h3>
            <span className="text-stone-400 text-xs font-mono">Live Stream</span>
          </div>

          <div className="h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="symbol" stroke="#a8a29e" fontSize={11} />
                <YAxis yAxisId="left" stroke="#10b981" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#f59e0b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090b0e',
                    borderColor: '#44403c',
                    borderRadius: '0.5rem',
                    fontSize: '12px'
                  }}
                />
                <Bar yAxisId="left" dataKey="delta15m" name="15-Min Delta %" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="velocity" name="Trades / Min Velocity" stroke="#f59e0b" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Stock Spike Breakdown Modal */}
      {selectedSpikeStock && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-stone-950 border border-stone-800 rounded-xl w-full max-w-xl shadow-2xl p-6 space-y-4 text-stone-200">
            <div className="flex items-start justify-between border-b border-stone-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-mono font-bold text-white">
                    {selectedSpikeStock.symbol}
                  </span>
                  <span className="px-2 py-0.5 rounded text-xs bg-stone-900 border border-stone-800 text-stone-300 font-mono">
                    {selectedSpikeStock.sector}
                  </span>
                </div>
                <div className="text-xs text-stone-400 mt-1">{selectedSpikeStock.name}</div>
              </div>
              <button
                onClick={() => setSelectedSpikeStock(null)}
                className="px-2.5 py-1 rounded bg-stone-900 hover:bg-stone-800 text-stone-400 hover:text-white transition-colors text-xs font-mono"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-stone-900/60 rounded-lg border border-stone-800 font-mono">
              <div>
                <span className="text-[10px] text-stone-400 uppercase">15-Min Price Delta</span>
                <div
                  className={`text-xl font-bold ${
                    selectedSpikeStock.delta15m >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {selectedSpikeStock.delta15m >= 0 ? '+' : ''}
                  {selectedSpikeStock.delta15m}%
                </div>
                <div className="text-[11px] text-stone-500 mt-0.5">
                  15m ago: रू {selectedSpikeStock.price15mAgo} &rarr; Now: रू {selectedSpikeStock.ltp}
                </div>
              </div>

              <div>
                <span className="text-[10px] text-stone-400 uppercase">Order Book Velocity</span>
                <div className="text-xl font-bold text-white">
                  {selectedSpikeStock.tradeVelocityMin} <span className="text-xs text-stone-400 font-normal">t/min</span>
                </div>
                <div className="text-[11px] text-amber-400 mt-0.5 font-bold">
                  {selectedSpikeStock.volumeSpikeRatio}x Volume Surge
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              {onSelectStock && (
                <button
                  onClick={() => {
                    const orig = stocks.find((s) => s.symbol === selectedSpikeStock.symbol);
                    if (orig) onSelectStock(orig);
                    setSelectedSpikeStock(null);
                  }}
                  className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition-colors"
                >
                  Inspect in Terminal
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
