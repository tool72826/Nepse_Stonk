import React from 'react';
import { NepseStock, MarketSummary, NEPSE_SECTORS, NepseSector } from '../../data/nepseData';
import { LayoutMode, MetricMode } from './layoutCalculator';
import { TrendingUp, TrendingDown, Building2, BarChart2, CheckCircle2, AlertCircle } from 'lucide-react';
import { spatialAudio } from '../../utils/spatialAudio';

interface Props {
  stocks: NepseStock[];
  selectedSector: string | null;
  layoutMode: LayoutMode;
  metricMode: MetricMode;
  selectedStock: NepseStock | null;
  onSelectStock: (stock: NepseStock | null) => void;
  marketSummary: MarketSummary;
  explodedView: number;
}

export const NepseSpatialFloor2D: React.FC<Props> = ({
  stocks,
  selectedSector,
  layoutMode,
  metricMode,
  selectedStock,
  onSelectStock,
  marketSummary,
  explodedView,
}) => {
  const filteredStocks = selectedSector
    ? stocks.filter((s) => s.sector === selectedSector)
    : stocks;

  const getMetricValue = (stock: NepseStock) => {
    switch (metricMode) {
      case 'market_cap':
        return `रू ${(stock.marketCapCrores / 100).toFixed(1)} Arba`;
      case 'turnover':
        return `रू ${(stock.turnover / 10000000).toFixed(1)} Cr`;
      case 'volume':
        return `${(stock.volume / 1000).toFixed(0)}k sh`;
      case 'change_percent':
        return `${stock.changePercent >= 0 ? '+' : ''}${stock.changePercent.toFixed(2)}%`;
      default:
        return '';
    }
  };

  const getMetricProgress = (stock: NepseStock) => {
    switch (metricMode) {
      case 'market_cap':
        return Math.min(100, Math.max(15, (stock.marketCapCrores / 16000) * 100));
      case 'turnover':
        return Math.min(100, Math.max(15, (stock.turnover / 250000000) * 100));
      case 'volume':
        return Math.min(100, Math.max(15, (stock.volume / 800000) * 100));
      case 'change_percent':
        return Math.min(100, Math.max(15, (Math.abs(stock.changePercent) / 5.0) * 100));
      default:
        return 50;
    }
  };

  // Group by sector for sector_city mode
  const sectorGroups = React.useMemo(() => {
    const groups: { [key in NepseSector]?: NepseStock[] } = {};
    for (const stock of filteredStocks) {
      if (!groups[stock.sector]) {
        groups[stock.sector] = [];
      }
      groups[stock.sector]!.push(stock);
    }
    return groups;
  }, [filteredStocks]);

  const handleBlockClick = (stock: NepseStock) => {
    onSelectStock(stock);
    spatialAudio.playSelect(stock.changePercent >= 0);
  };

  return (
    <div className="absolute inset-0 w-full h-full overflow-y-auto no-scrollbar p-4 sm:p-6 pb-32 bg-[#040711] text-stone-100 flex flex-col items-center select-none">
      {/* Fallback Notice Banner */}
      <div className="w-full max-w-6xl mb-4 flex items-center justify-between px-4 py-2.5 rounded-xl bg-stone-900/80 border border-stone-800 text-xs text-stone-300 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-sky-400" />
          <span className="font-mono font-bold text-white uppercase tracking-wider">
            Spatial Floor Active
          </span>
          <span className="text-stone-500 hidden sm:inline">|</span>
          <span className="text-stone-400 hidden sm:inline">
            Interactive spatial blocks floor (running with full real-time analysis)
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-stone-400">
          <span>Mode: <strong className="text-sky-300 uppercase">{layoutMode.replace('_', ' ')}</strong></span>
          <span>•</span>
          <span>Metric: <strong className="text-emerald-300 uppercase">{metricMode.replace('_', ' ')}</strong></span>
        </div>
      </div>

      {/* Central NEPSE Market Monument Banner */}
      <div className="w-full max-w-6xl mb-6 bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 border border-stone-800/90 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-sky-500 via-emerald-400 to-amber-500" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-sky-400 uppercase tracking-wider mb-1">
              <span>Nepal Stock Exchange (NEPSE)</span>
              <span>•</span>
              <span>Kathmandu Floor</span>
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-black font-mono text-white tracking-tight">
                {marketSummary.nepseIndex.toFixed(2)}
              </span>
              <span className="text-emerald-400 font-mono font-bold text-base flex items-center gap-1">
                <TrendingUp className="w-4 h-4" />
                +{marketSummary.nepseChange.toFixed(2)} (+{marketSummary.nepseChangePercent.toFixed(2)}%)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs font-mono">
            <div className="bg-stone-900/80 px-3.5 py-2 rounded-xl border border-stone-800">
              <div className="text-[10px] text-stone-400 uppercase">Sensitive Index</div>
              <div className="font-bold text-white mt-0.5">{marketSummary.sensitiveIndex.toFixed(2)} (+{marketSummary.sensitiveChangePercent}%)</div>
            </div>

            <div className="bg-stone-900/80 px-3.5 py-2 rounded-xl border border-stone-800">
              <div className="text-[10px] text-stone-400 uppercase">Total Turnover</div>
              <div className="font-bold text-stone-200 mt-0.5">रू {marketSummary.turnoverArba} Arba</div>
            </div>

            <div className="bg-stone-900/80 px-3.5 py-2 rounded-xl border border-stone-800">
              <div className="text-[10px] text-stone-400 uppercase">Status</div>
              <div className="font-bold text-emerald-400 mt-0.5 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{marketSummary.marketStatus}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Blocks View */}
      <div
        className="w-full max-w-6xl transition-all duration-300"
        style={{
          gap: `${16 + explodedView * 24}px`,
        }}
      >
        {layoutMode === 'sector_city' ? (
          /* Sector City Layout: Grouped by Sectors */
          <div className="space-y-6">
            {(Object.keys(sectorGroups) as NepseSector[]).map((sector) => {
              const sectorStocks = sectorGroups[sector] || [];
              const meta = NEPSE_SECTORS[sector];
              return (
                <div
                  key={sector}
                  className="bg-stone-950/80 border border-stone-800/80 rounded-2xl p-4 sm:p-5 shadow-xl"
                  style={{
                    borderTop: `3px solid ${meta?.color || '#3b82f6'}`,
                  }}
                >
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-stone-800/60">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: meta?.color || '#3b82f6' }}
                      />
                      <h3 className="font-bold font-mono text-sm uppercase tracking-wider text-white">
                        {sector}
                      </h3>
                      <span className="text-xs font-mono text-stone-400">
                        ({sectorStocks.length} equities)
                      </span>
                    </div>
                    <span className="text-xs font-mono text-stone-400">
                      Sector Avg: <span className={meta?.avgChange >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                        {meta?.avgChange >= 0 ? '+' : ''}{meta?.avgChange}%
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
                    {sectorStocks.map((stock) => (
                      <StockCard
                        key={stock.symbol}
                        stock={stock}
                        isSelected={selectedStock?.symbol === stock.symbol}
                        onClick={() => handleBlockClick(stock)}
                        metricValue={getMetricValue(stock)}
                        metricProgress={getMetricProgress(stock)}
                        sectorColor={meta?.color || '#3b82f6'}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Treemap, Matrix, or Amphitheater Layouts */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {filteredStocks.map((stock) => {
              const meta = NEPSE_SECTORS[stock.sector];
              return (
                <StockCard
                  key={stock.symbol}
                  stock={stock}
                  isSelected={selectedStock?.symbol === stock.symbol}
                  onClick={() => handleBlockClick(stock)}
                  metricValue={getMetricValue(stock)}
                  metricProgress={getMetricProgress(stock)}
                  sectorColor={meta?.color || '#3b82f6'}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

interface CardProps {
  stock: NepseStock;
  isSelected: boolean;
  onClick: () => void;
  metricValue: string;
  metricProgress: number;
  sectorColor: string;
}

const StockCard: React.FC<CardProps> = ({
  stock,
  isSelected,
  onClick,
  metricValue,
  metricProgress,
  sectorColor,
}) => {
  const isPositive = stock.changePercent >= 0;

  return (
    <div
      onClick={onClick}
      className={`group relative p-4 rounded-xl border transition-all duration-200 cursor-pointer overflow-hidden flex flex-col justify-between ${
        isSelected
          ? 'bg-stone-900 border-sky-400 ring-2 ring-sky-500/40 shadow-xl scale-[1.02]'
          : 'bg-stone-900/60 hover:bg-stone-850/90 border-stone-800 hover:border-stone-700 shadow-md hover:shadow-lg'
      }`}
      style={{
        borderLeft: `4px solid ${isPositive ? '#10b981' : '#f43f5e'}`,
      }}
    >
      {/* Top Header */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-2">
            <span className="font-display font-black text-xl tracking-tight text-white group-hover:text-sky-300 transition-colors">
              {stock.symbol}
            </span>
            <span
              className="text-[10px] font-mono px-1.5 py-0.2 rounded"
              style={{
                backgroundColor: `${sectorColor}20`,
                color: sectorColor,
                border: `1px solid ${sectorColor}40`,
              }}
            >
              {stock.sector.split(' ')[0]}
            </span>
          </div>

          <div
            className={`px-2 py-0.5 rounded text-xs font-mono font-bold flex items-center gap-1 ${
              isPositive
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
            }`}
          >
            {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            <span>
              {isPositive ? '+' : ''}
              {stock.changePercent.toFixed(2)}%
            </span>
          </div>
        </div>

        <div className="text-xs text-stone-400 truncate mb-3">{stock.name}</div>
      </div>

      {/* Center Price & Metric Indicator */}
      <div className="mt-2 pt-2 border-t border-stone-800/60">
        <div className="flex items-baseline justify-between mb-1">
          <span className="text-xs font-mono text-stone-400">LTP</span>
          <span className="text-lg font-bold font-mono text-white">
            रू {stock.ltp.toFixed(1)}
          </span>
        </div>

        {/* Dynamic Metric Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-mono text-stone-400">
            <span>Scale</span>
            <span className="text-stone-300 font-semibold">{metricValue}</span>
          </div>
          <div className="w-full h-1.5 bg-stone-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isPositive ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
              style={{ width: `${metricProgress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
