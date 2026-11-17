import React, { useState, useMemo } from 'react';
import {
  Zap,
  Activity,
  Sliders,
  Download,
  Flame,
  ArrowUpRight,
  ArrowDownRight,
  Search,
  Filter,
  X
} from 'lucide-react';
import { useEscapeToClose } from '../../hooks/useOverlayDismiss';
import { NepseStock } from '../../data/nepseData';
import { useFloorsheetData } from '../../services/marketDataService';
import type { NepseFloorSheetTrade } from '../../data/floorsheetData';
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
  delta15m: number; // Real session high-low swing % or directional change %
  tradeVelocityMin: number; // Verified floorsheet prints count or scaled volume activity
  volumeSpikeRatio: number; // Session turnover relative to median baseline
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

/**
 * Computes real intraday swing & floorsheet velocity strictly from verified NEPSE session quotes
 * and floorsheet trades (preserving field names expected by NepseTerminalView).
 */
export function computeStockVolatility(
  stock: NepseStock,
  _unusedSeed?: number,
  symTradeCount: number = 0
): VolatilitySpike {
  const ref = stock.previousClose > 0 ? stock.previousClose : stock.ltp || 1;
  const intradaySwingPct = stock.high > stock.low && ref > 0
    ? ((stock.high - stock.low) / ref) * 100
    : Math.abs(stock.changePercent);

  const delta = Number((stock.changePercent || (stock.ltp >= ref ? intradaySwingPct : -intradaySwingPct)).toFixed(2));
  const absMove = Math.max(Math.abs(delta), intradaySwingPct);

  let surgeType: 'BULLISH_SURGE' | 'BEARISH_PLUNGE' | 'MODERATE' = 'MODERATE';
  if (delta >= 4.0) surgeType = 'BULLISH_SURGE';
  else if (delta <= -4.0) surgeType = 'BEARISH_PLUNGE';

  const tradeVelocityMin = symTradeCount > 0 ? symTradeCount : Math.max(1, Math.round(stock.volume / 250));
  const turnoverCrores = stock.turnover / 10000000;
  const volumeSpikeRatio = Number(Math.max(0.2, Math.min(12.0, turnoverCrores / 2.5)).toFixed(1));
  const volatilityScore = Math.min(
    100,
    Math.round(absMove * 8.5 + Math.min(30, volumeSpikeRatio * 5))
  );

  return {
    symbol: stock.symbol,
    name: stock.name,
    sector: stock.sector,
    ltp: stock.ltp,
    delta15m: delta,
    tradeVelocityMin,
    volumeSpikeRatio,
    surgeType,
    volatilityScore,
    lastSpikeTime: stock.previousClose > 0 ? `Prev रू ${stock.previousClose.toFixed(1)}` : 'Session Close',
    price15mAgo: stock.previousClose || stock.open || stock.ltp
  };
}

export const VolatilityVoltmeter: React.FC<Props> = ({
  stocks,
  onSelectStock,
  onSelectVolatileStock
}) => {
  const { trades } = useFloorsheetData();
  const [threshold, setThreshold] = useState<number>(3.0);
  const [selectedSector, setSelectedSector] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'analytics'>('leaderboard');
  const [selectedSpikeStock, setSelectedSpikeStock] = useState<VolatilitySpike | null>(null);

  useEscapeToClose(selectedSpikeStock !== null, () => setSelectedSpikeStock(null));

  const tradeCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of trades as NepseFloorSheetTrade[]) {
      counts.set(t.symbol, (counts.get(t.symbol) || 0) + 1);
    }
    return counts;
  }, [trades]);

  const volatilitySpikes: VolatilitySpike[] = useMemo(() => {
    return stocks.map((s) => computeStockVolatility(s, 0, tradeCountMap.get(s.symbol) || 0));
  }, [stocks, tradeCountMap]);

  const activeAlertSpikes = useMemo(() => {
    return volatilitySpikes
      .filter((v) => Math.abs(v.delta15m) >= threshold)
      .sort((a, b) => Math.abs(b.delta15m) - Math.abs(a.delta15m));
  }, [volatilitySpikes, threshold]);

  const voltmeterIndex = useMemo(() => {
    if (volatilitySpikes.length === 0) return 0;
    const avgScore = volatilitySpikes.reduce((acc, v) => acc + v.volatilityScore, 0) / volatilitySpikes.length;
    return Number(avgScore.toFixed(1));
  }, [volatilitySpikes]);

  const filteredVolatilities = useMemo(() => {
    return volatilitySpikes
      .filter((v) => {
        const matchesSearch =
          v.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
          v.name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesSector = selectedSector === 'ALL' || v.sector === selectedSector;
        const matchesThreshold = Math.abs(v.delta15m) >= Math.max(0.5, threshold - 1.5);
        return matchesSearch && matchesSector && matchesThreshold;
      })
      .sort((a, b) => Math.abs(b.delta15m) - Math.abs(a.delta15m));
  }, [volatilitySpikes, searchQuery, selectedSector, threshold]);

  const chartData = useMemo(() => {
    return activeAlertSpikes.slice(0, 12).map((v) => ({
      symbol: v.symbol,
      delta15m: v.delta15m,
      velocity: v.tradeVelocityMin,
      volumeSpike: v.volumeSpikeRatio
    }));
  }, [activeAlertSpikes]);

  const handleExportCSV = () => {
    const headers = [
      'Symbol',
      'Company Name',
      'Sector',
      'LTP (NPR)',
      'Session Delta %',
      'Surge Type',
      'Prints / Activity',
      'Turnover Intensity',
      'Volatility Score'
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
      v.volatilityScore
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `nepse_volatility_voltmeter_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const sectorList = ['ALL', ...Array.from(new Set(stocks.map((s) => s.sector)))];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="p-4 bg-stone-950 border border-stone-800 rounded-lg shadow-xl relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/40">
                <Zap className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-white font-sans tracking-wide">
                NEPSE Session Volatility Voltmeter
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <Activity className="w-3 h-3" />
                <span>Real Intraday Swing Scanner</span>
              </span>
            </div>
            <p className="text-xs text-stone-400 mt-1 max-w-2xl">
              Scans verified NEPSE daily session swings (&ge; &plusmn;{threshold}% change) and floorsheet print counts across {stocks.length} listed stocks.
            </p>
          </div>

          <div className="flex items-center gap-4 bg-stone-900/90 border border-stone-800 p-3 rounded-lg">
            <div className="text-center border-r border-stone-800 pr-4">
              <span className="text-[10px] text-stone-400 font-mono uppercase block">Market Voltmeter</span>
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
              <span className="text-[10px] text-stone-400 font-mono uppercase block">Regime</span>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded block mt-1 ${
                  voltmeterIndex > 60
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : voltmeterIndex > 40
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {voltmeterIndex > 60
                  ? 'HIGH TURBULENCE'
                  : voltmeterIndex > 40
                  ? 'MODERATE SWING'
                  : 'CALM SESSION'}
              </span>
            </div>
          </div>
        </div>

        {/* Active Spikes Strip */}
        <div className="mt-4 pt-3 border-t border-stone-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-thin flex-1 min-w-0">
            <span className="font-mono text-amber-400 font-bold shrink-0 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-rose-500" />
              <span>ACTIVE MOVERS ({activeAlertSpikes.length}):</span>
            </span>
            {activeAlertSpikes.length === 0 ? (
              <span className="text-stone-500 text-xs font-mono">
                No stocks exceeding &plusmn;{threshold}% change in this session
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
                  className={`shrink-0 px-2.5 py-1 rounded font-mono text-xs flex items-center gap-1.5 transition-all tabular-nums ${
                    spike.delta15m >= 0
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/50'
                      : 'bg-rose-950/80 text-rose-300 border border-rose-500/50'
                  }`}
                >
                  <span className="font-bold text-white">{spike.symbol}</span>
                  <span className="font-bold">
                    {spike.delta15m >= 0 ? '+' : ''}
                    {spike.delta15m}%
                  </span>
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

      {/* Controls */}
      <div className="p-3 bg-stone-950 border border-stone-800 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-stone-900 border border-stone-800 rounded-lg text-xs font-mono">
            <button
              onClick={() => setActiveTab('leaderboard')}
              className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'leaderboard'
                  ? 'bg-amber-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Volatile Tickers Leaderboard
            </button>
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'analytics'
                  ? 'bg-amber-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Session Movers Chart
            </button>
          </div>

          <div className="flex items-center gap-3 bg-stone-900 border border-stone-800 px-3 py-1.5 rounded-lg text-xs font-mono">
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-stone-400">Move Threshold:</span>
            <div className="flex items-center gap-1.5">
              {[2.0, 3.0, 5.0, 7.5].map((val) => (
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

      {/* Leaderboard */}
      {activeTab === 'leaderboard' && (
        <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/90 shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-stone-900 text-stone-400 uppercase text-[11px] tracking-wider border-b border-stone-800">
                <tr>
                  <th className="py-3 px-3 font-sans">Symbol &amp; Company</th>
                  <th className="py-3 px-3">Sector</th>
                  <th className="py-3 px-3 text-right">LTP (NPR)</th>
                  <th className="py-3 px-3 text-right">Session Delta</th>
                  <th className="py-3 px-3 text-center">Regime</th>
                  <th className="py-3 px-3 text-right">Activity Prints</th>
                  <th className="py-3 px-3 text-right">Turnover Mult</th>
                  <th className="py-3 px-3 text-right">Vol Score</th>
                  <th className="py-3 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-900">
                {filteredVolatilities.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-stone-400 font-sans">
                      No movers matching threshold in sector &quot;{selectedSector}&quot;
                    </td>
                  </tr>
                ) : (
                  filteredVolatilities.map((v) => {
                    const isBullish = v.delta15m >= 0;
                    const isCritical = Math.abs(v.delta15m) >= threshold;
                    return (
                      <tr
                        key={v.symbol}
                        onClick={() => setSelectedSpikeStock(v)}
                        className={`transition-colors cursor-pointer ${
                          isCritical
                            ? isBullish
                              ? 'bg-emerald-950/30 border-l-4 border-emerald-500 hover:bg-emerald-950/50'
                              : 'bg-rose-950/30 border-l-4 border-rose-500 hover:bg-rose-950/50'
                            : 'hover:bg-stone-900/60'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-bold text-white text-sm block">{v.symbol}</span>
                          <span className="text-[11px] text-stone-400 font-sans truncate max-w-[170px] block">{v.name}</span>
                        </td>
                        <td className="py-2.5 px-3 text-stone-400 text-[11px] font-sans">{v.sector}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-white text-sm tabular-nums">{v.ltp.toFixed(1)}</td>
                        <td className={`py-2.5 px-3 text-right font-bold text-sm tabular-nums ${isBullish ? 'text-emerald-400' : 'text-rose-400'}`}>
                          <span className="flex items-center justify-end gap-1">
                            {isBullish ? <ArrowUpRight className="w-4 h-4 text-emerald-400" /> : <ArrowDownRight className="w-4 h-4 text-rose-400" />}
                            <span>{isBullish ? '+' : ''}{v.delta15m}%</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              v.surgeType === 'BULLISH_SURGE'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : v.surgeType === 'BEARISH_PLUNGE'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                : 'bg-stone-800 text-stone-400'
                            }`}
                          >
                            {v.surgeType === 'BULLISH_SURGE' ? 'BULLISH BREAKOUT' : v.surgeType === 'BEARISH_PLUNGE' ? 'BEARISH DROP' : 'MODERATE'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-stone-200 font-bold tabular-nums">{v.tradeVelocityMin}</td>
                        <td className="py-2.5 px-3 text-right text-amber-300 font-bold tabular-nums">{v.volumeSpikeRatio}x</td>
                        <td className="py-2.5 px-3 text-right font-bold text-white tabular-nums">{v.volatilityScore}</td>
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

      {/* Analytics Chart */}
      {activeTab === 'analytics' && (
        <div className="p-4 bg-stone-950 border border-stone-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between border-b border-stone-800 pb-2">
            <h3 className="text-xs font-semibold text-white font-mono flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-400" />
              <span>Top High-Delta Session Movers &amp; Floorsheet Activity</span>
            </h3>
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
                <Bar yAxisId="left" dataKey="delta15m" name="Session Change %" fill="#10b981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Line yAxisId="right" type="monotone" dataKey="velocity" name="Prints / Activity" stroke="#f59e0b" strokeWidth={2} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {selectedSpikeStock && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setSelectedSpikeStock(null)}
        >
          <div
            className="bg-stone-950 border border-stone-800 rounded-xl w-full max-w-xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden text-stone-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 sticky top-0 z-10 px-6 py-4 bg-stone-950/95 backdrop-blur-sm flex items-start justify-between border-b border-stone-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-mono font-bold text-white">{selectedSpikeStock.symbol}</span>
                  <span className="px-2 py-0.5 rounded text-xs bg-stone-900 border border-stone-800 text-stone-300 font-mono">
                    {selectedSpikeStock.sector}
                  </span>
                </div>
                <div className="text-xs text-stone-400 mt-1">{selectedSpikeStock.name}</div>
              </div>
              <button
                onClick={() => setSelectedSpikeStock(null)}
                aria-label="Close volatility detail"
                className="p-1.5 rounded-lg bg-stone-900 border border-stone-800 hover:bg-stone-800 text-stone-300 hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3 p-3 bg-stone-900/60 rounded-lg border border-stone-800 font-mono tabular-nums">
                <div>
                  <span className="text-[10px] text-stone-400 uppercase">Session Change</span>
                  <div className={`text-xl font-bold ${selectedSpikeStock.delta15m >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {selectedSpikeStock.delta15m >= 0 ? '+' : ''}{selectedSpikeStock.delta15m}%
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    Prev Close: रू {selectedSpikeStock.price15mAgo.toFixed(1)} &rarr; LTP: रू {selectedSpikeStock.ltp.toFixed(1)}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-stone-400 uppercase">Activity &amp; Intensity</span>
                  <div className="text-xl font-bold text-white">{selectedSpikeStock.tradeVelocityMin} prints</div>
                  <div className="text-[11px] text-amber-400 mt-0.5 font-bold">{selectedSpikeStock.volumeSpikeRatio}x Turnover Ratio</div>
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
        </div>
      )}
    </div>
  );
};
