import React, { useMemo } from 'react';
import { NepseStock, MarketSummary, NEPSE_SECTORS, NepseSector } from '../../data/nepseData';
import { LayoutMode, MetricMode } from './layoutCalculator';
import { computeStock30DayVolatility } from '../../utils/volatilityCalculator';
import { TrendingUp, TrendingDown, Compass, Glasses, Flame, RotateCw } from 'lucide-react';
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
  cameraPreset?: 'iso' | 'top' | 'eye' | 'drone';
  autoRotate?: boolean;
  xrStereoMode?: boolean;
  visualTheme?: 'cyber' | 'himalayan' | 'slate';
  volatilityHeatmapOverlay?: boolean;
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
  cameraPreset = 'iso',
  autoRotate = false,
  xrStereoMode = false,
  visualTheme = 'cyber',
  volatilityHeatmapOverlay = false,
}) => {
  const isHimalayan = visualTheme === 'himalayan';

  const getMetricNumeric = (stock: NepseStock): number => {
    switch (metricMode) {
      case 'market_cap':
        return stock.marketCapCrores;
      case 'turnover':
        return stock.turnover;
      case 'volume':
        return stock.volume;
      case 'change_percent':
        return Math.abs(stock.changePercent);
      default:
        return stock.marketCapCrores;
    }
  };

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
        return Math.min(100, Math.max(12, (stock.marketCapCrores / 16000) * 100));
      case 'turnover':
        return Math.min(100, Math.max(12, (stock.turnover / 250000000) * 100));
      case 'volume':
        return Math.min(100, Math.max(12, (stock.volume / 800000) * 100));
      case 'change_percent':
        return Math.min(100, Math.max(12, (Math.abs(stock.changePercent) / 5.0) * 100));
      default:
        return 50;
    }
  };

  const filteredStocks = useMemo(() => {
    const base = selectedSector ? stocks.filter((s) => s.sector === selectedSector) : stocks;
    return [...base].sort((a, b) => getMetricNumeric(b) - getMetricNumeric(a));
  }, [stocks, selectedSector, metricMode]);

  // Group by sector for sector_city mode
  const sectorGroups = useMemo(() => {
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

  // Camera perspective & Explode transform on the spatial grid
  const perspectiveTransform = useMemo(() => {
    const gapBoost = 1 + explodedView * 0.14;
    if (cameraPreset === 'top') {
      return `scale(${0.98 * (1 - explodedView * 0.04)})`;
    }
    if (cameraPreset === 'eye') {
      return `perspective(1100px) rotateX(12deg) scale(${gapBoost > 1 ? 1.01 : 0.99})`;
    }
    if (cameraPreset === 'drone') {
      return `perspective(1400px) rotateX(6deg) rotateZ(-0.6deg) scale(0.96)`;
    }
    return `perspective(1200px) rotateX(3deg)`;
  }, [cameraPreset, explodedView]);

  const rootBg = isHimalayan
    ? 'bg-gradient-to-b from-[#0f1d32] via-[#132640] to-[#0a1525]'
    : 'bg-[#040711]';

  const renderStockGrid = (list: NepseStock[]) => {
    if (layoutMode === 'treemap') {
      return (
        <div
          className="flex flex-wrap transition-all duration-300"
          style={{ gap: `${8 + explodedView * 14}px` }}
        >
          {list.slice(0, 140).map((stock) => {
            const pct = getMetricProgress(stock);
            const flexBasis = Math.max(150, Math.round(140 + pct * 1.8));
            const vol = volatilityHeatmapOverlay ? computeStock30DayVolatility(stock) : null;
            return (
              <div key={stock.symbol} style={{ flex: `1 1 ${flexBasis}px` }}>
                <StockCard
                  stock={stock}
                  isSelected={selectedStock?.symbol === stock.symbol}
                  onClick={() => handleBlockClick(stock)}
                  metricValue={getMetricValue(stock)}
                  metricProgress={pct}
                  sectorColor={NEPSE_SECTORS[stock.sector]?.color || '#3b82f6'}
                  volatilityColor={vol?.colorHex}
                  volatilityLabel={vol ? `${vol.stdDev30D.toFixed(1)}% σ` : undefined}
                  isHimalayan={isHimalayan}
                  compact={pct < 30}
                />
              </div>
            );
          })}
        </div>
      );
    }

    if (layoutMode === 'matrix') {
      return (
        <div
          className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 transition-all duration-300"
          style={{ gap: `${6 + explodedView * 12}px` }}
        >
          {list.map((stock) => {
            const isPos = stock.changePercent >= 0;
            const vol = volatilityHeatmapOverlay ? computeStock30DayVolatility(stock) : null;
            const isSel = selectedStock?.symbol === stock.symbol;
            return (
              <button
                type="button"
                key={stock.symbol}
                onClick={() => handleBlockClick(stock)}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  isSel
                    ? 'ring-2 ring-sky-400 border-sky-400 bg-stone-900 scale-[1.03]'
                    : isHimalayan
                    ? 'bg-slate-900/80 border-slate-700/70 hover:border-sky-400/50'
                    : 'bg-stone-900/80 border-stone-800 hover:border-stone-600'
                }`}
                style={{
                  borderTop: `3px solid ${vol ? vol.colorHex : isPos ? '#10b981' : '#f43f5e'}`,
                  transform: explodedView > 0 ? `translateY(-${Math.round(explodedView * (isPos ? 6 : 1))}px)` : undefined
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-xs text-white">{stock.symbol}</span>
                  <span className={`font-mono text-[10px] font-bold ${isPos ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {isPos ? '+' : ''}{stock.changePercent.toFixed(1)}%
                  </span>
                </div>
                <div className="text-[11px] font-mono text-stone-300 mt-1 tabular-nums">रू {stock.ltp.toFixed(1)}</div>
                <div className="text-[9px] font-mono text-stone-500 mt-0.5 truncate">{getMetricValue(stock)}</div>
              </button>
            );
          })}
        </div>
      );
    }

    if (layoutMode === 'amphitheater') {
      const tiers = [
        { label: 'Tier I · Exchange Heavyweights', items: list.slice(0, 8) },
        { label: 'Tier II · Mid-Cap Liquidity Leaders', items: list.slice(8, 28) },
        { label: 'Tier III · Broad Market Floor', items: list.slice(28) }
      ].filter((t) => t.items.length > 0);

      return (
        <div className="space-y-5">
          {tiers.map((tier, idx) => (
            <div
              key={tier.label}
              className={`rounded-2xl border p-4 transition-all ${
                isHimalayan ? 'bg-slate-900/75 border-slate-700/80' : 'bg-stone-950/85 border-stone-800'
              }`}
              style={{
                marginInline: `${idx === 0 ? 36 : idx === 1 ? 16 : 0}px`,
                transform: explodedView > 0 ? `translateY(-${idx * explodedView * 8}px)` : undefined
              }}
            >
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-400 mb-3 flex items-center justify-between">
                <span>{tier.label}</span>
                <span className="text-stone-400">{tier.items.length} equities</span>
              </div>
              <div
                className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                style={{ gap: `${12 + explodedView * 14}px` }}
              >
                {tier.items.map((stock) => {
                  const vol = volatilityHeatmapOverlay ? computeStock30DayVolatility(stock) : null;
                  return (
                    <StockCard
                      key={stock.symbol}
                      stock={stock}
                      isSelected={selectedStock?.symbol === stock.symbol}
                      onClick={() => handleBlockClick(stock)}
                      metricValue={getMetricValue(stock)}
                      metricProgress={getMetricProgress(stock)}
                      sectorColor={NEPSE_SECTORS[stock.sector]?.color || '#3b82f6'}
                      volatilityColor={vol?.colorHex}
                      volatilityLabel={vol ? `${vol.stdDev30D.toFixed(1)}% σ` : undefined}
                      isHimalayan={isHimalayan}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (layoutMode === 'factor_space') {
      const leaders = list.filter((s) => s.changePercent >= 0 && s.volume >= 20_000);
      const pressured = list.filter((s) => s.changePercent < 0 && s.volume >= 20_000);
      const illiquid = list.filter((s) => s.volume < 20_000);
      const quadrants = [
        { title: 'Positive Momentum · High Liquidity', accent: 'border-emerald-500/40', items: leaders },
        { title: 'Sell Pressure · High Liquidity', accent: 'border-rose-500/40', items: pressured },
        { title: 'Low-Volume / Illiquid Float', accent: 'border-amber-500/40', items: illiquid }
      ].filter((q) => q.items.length > 0);

      return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {quadrants.map((q) => (
            <div
              key={q.title}
              className={`rounded-2xl border p-4 ${q.accent} ${
                isHimalayan ? 'bg-slate-900/75' : 'bg-stone-950/85'
              }`}
            >
              <div className="text-xs font-mono font-bold text-white mb-3 flex items-center justify-between">
                <span>{q.title}</span>
                <span className="text-stone-400">({q.items.length})</span>
              </div>
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {q.items.slice(0, 40).map((stock) => {
                  const vol = volatilityHeatmapOverlay ? computeStock30DayVolatility(stock) : null;
                  return (
                    <StockCard
                      key={stock.symbol}
                      stock={stock}
                      isSelected={selectedStock?.symbol === stock.symbol}
                      onClick={() => handleBlockClick(stock)}
                      metricValue={getMetricValue(stock)}
                      metricProgress={getMetricProgress(stock)}
                      sectorColor={NEPSE_SECTORS[stock.sector]?.color || '#3b82f6'}
                      volatilityColor={vol?.colorHex}
                      volatilityLabel={vol ? `${vol.stdDev30D.toFixed(1)}% σ` : undefined}
                      isHimalayan={isHimalayan}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    }

    // Default sector_city
    return (
      <div className="space-y-6">
        {(Object.keys(sectorGroups) as NepseSector[]).map((sector) => {
          const sectorStocks = sectorGroups[sector] || [];
          const meta = NEPSE_SECTORS[sector];
          return (
            <div
              key={sector}
              className={`border rounded-2xl p-4 sm:p-5 shadow-xl transition-all ${
                isHimalayan ? 'bg-slate-900/80 border-slate-700/80' : 'bg-stone-950/80 border-stone-800/80'
              }`}
              style={{
                borderTop: `3px solid ${meta?.color || '#3b82f6'}`,
                marginBottom: `${explodedView * 16}px`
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
                  <span className="text-xs font-mono text-stone-400">({sectorStocks.length} equities)</span>
                </div>
              </div>

              <div
                className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                style={{ gap: `${12 + explodedView * 14}px` }}
              >
                {sectorStocks.map((stock) => {
                  const vol = volatilityHeatmapOverlay ? computeStock30DayVolatility(stock) : null;
                  return (
                    <StockCard
                      key={stock.symbol}
                      stock={stock}
                      isSelected={selectedStock?.symbol === stock.symbol}
                      onClick={() => handleBlockClick(stock)}
                      metricValue={getMetricValue(stock)}
                      metricProgress={getMetricProgress(stock)}
                      sectorColor={meta?.color || '#3b82f6'}
                      volatilityColor={vol?.colorHex}
                      volatilityLabel={vol ? `${vol.stdDev30D.toFixed(1)}% σ` : undefined}
                      isHimalayan={isHimalayan}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div
      className={`w-full h-full overflow-y-auto no-scrollbar p-4 sm:p-6 pt-16 pb-36 text-stone-100 flex flex-col items-center select-none transition-colors duration-300 ${rootBg}`}
    >
      {/* Active View Telemetry Strip */}
      <div
        className={`w-full max-w-6xl mb-4 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-xs text-stone-300 backdrop-blur-md ${
          isHimalayan ? 'bg-slate-900/85 border-slate-700/80' : 'bg-stone-900/80 border-stone-800'
        }`}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-2 h-2 rounded-full bg-sky-400" />
          <span className="font-mono font-bold text-white uppercase tracking-wider">
            Spatial Market Floor
          </span>
          <span className="text-stone-500">·</span>
          <span className="text-stone-400 font-mono">
            {filteredStocks.length} equities {selectedSector ? `in ${selectedSector}` : 'across NEPSE'}
          </span>
          {xrStereoMode && (
            <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 font-mono text-[10px] flex items-center gap-1">
              <Glasses className="w-3 h-3" /> XR Stereo Active
            </span>
          )}
          {volatilityHeatmapOverlay && (
            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-mono text-[10px] flex items-center gap-1">
              <Flame className="w-3 h-3" /> 30D Volatility Heatmap
            </span>
          )}
          {autoRotate && (
            <span className="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 font-mono text-[10px] flex items-center gap-1">
              <RotateCw className="w-3 h-3 animate-spin" /> Orbit
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-stone-400">
          <span>Layout: <strong className="text-sky-300 uppercase">{layoutMode.replace('_', ' ')}</strong></span>
          <span>•</span>
          <span>Scale: <strong className="text-emerald-300 uppercase">{metricMode.replace('_', ' ')}</strong></span>
          <span className="hidden md:inline">•</span>
          <span className="hidden md:inline-flex items-center gap-1">
            <Compass className="w-3 h-3 text-purple-400" />
            <strong className="text-purple-300 uppercase">{cameraPreset}</strong>
          </span>
        </div>
      </div>

      {/* Central NEPSE Market Monument Banner */}
      <div
        className={`w-full max-w-6xl mb-6 border rounded-2xl p-5 shadow-2xl relative overflow-hidden ${
          isHimalayan
            ? 'bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-slate-700/90'
            : 'bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 border-stone-800/90'
        }`}
      >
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
              <span
                className={`font-mono font-bold text-base flex items-center gap-1 ${
                  marketSummary.nepseChange >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {marketSummary.nepseChange >= 0 ? (
                  <TrendingUp className="w-4 h-4" />
                ) : (
                  <TrendingDown className="w-4 h-4" />
                )}
                {marketSummary.nepseChange >= 0 ? '+' : ''}
                {marketSummary.nepseChange.toFixed(2)} ({marketSummary.nepseChangePercent >= 0 ? '+' : ''}
                {marketSummary.nepseChangePercent.toFixed(2)}%)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs font-mono">
            <div className="bg-stone-900/80 px-3.5 py-2 rounded-xl border border-stone-800">
              <div className="text-[10px] text-stone-400 uppercase">Sensitive Index</div>
              <div className="font-bold text-white mt-0.5">
                {marketSummary.sensitiveIndex.toFixed(2)} ({marketSummary.sensitiveChangePercent >= 0 ? '+' : ''}
                {marketSummary.sensitiveChangePercent}%)
              </div>
            </div>

            <div className="bg-stone-900/80 px-3.5 py-2 rounded-xl border border-stone-800">
              <div className="text-[10px] text-stone-400 uppercase">Total Turnover</div>
              <div className="font-bold text-stone-200 mt-0.5">रू {marketSummary.turnoverArba.toFixed(2)} Arba</div>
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

      {/* Main Spatial Floor Blocks (responds to Layout, Metric, Explode, Camera, Theme, Stereo, Volatility) */}
      <div
        className={`w-full max-w-6xl transition-transform duration-300 origin-top ${
          xrStereoMode ? 'grid grid-cols-2 gap-4' : ''
        }`}
        style={{ transform: perspectiveTransform }}
      >
        {xrStereoMode ? (
          <>
            <div className="border border-sky-500/30 rounded-2xl p-2 bg-black/20">
              <div className="text-[10px] font-mono text-sky-400 uppercase px-2 pb-1">Left Eye Viewport</div>
              {renderStockGrid(filteredStocks)}
            </div>
            <div className="border border-sky-500/30 rounded-2xl p-2 bg-black/20">
              <div className="text-[10px] font-mono text-sky-400 uppercase px-2 pb-1">Right Eye Viewport</div>
              {renderStockGrid(filteredStocks)}
            </div>
          </>
        ) : (
          renderStockGrid(filteredStocks)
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
  volatilityColor?: string;
  volatilityLabel?: string;
  isHimalayan?: boolean;
  compact?: boolean;
}

const StockCard: React.FC<CardProps> = ({
  stock,
  isSelected,
  onClick,
  metricValue,
  metricProgress,
  sectorColor,
  volatilityColor,
  volatilityLabel,
  isHimalayan = false,
  compact = false,
}) => {
  const isPositive = stock.changePercent >= 0;
  const accentBorder = volatilityColor || (isPositive ? '#10b981' : '#f43f5e');

  return (
    <div
      onClick={onClick}
      className={`group relative ${compact ? 'p-3' : 'p-4'} rounded-xl border transition-all duration-200 cursor-pointer overflow-hidden flex flex-col justify-between ${
        isSelected
          ? 'bg-stone-900 border-sky-400 ring-2 ring-sky-500/40 shadow-xl scale-[1.02]'
          : isHimalayan
          ? 'bg-slate-900/75 hover:bg-slate-800/90 border-slate-700/80 hover:border-sky-400/50 shadow-md'
          : 'bg-stone-900/60 hover:bg-stone-850/90 border-stone-800 hover:border-stone-700 shadow-md hover:shadow-lg'
      }`}
      style={{
        borderLeft: `4px solid ${accentBorder}`,
      }}
    >
      <div>
        <div className="flex items-center justify-between mb-1.5 gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display font-black text-lg tracking-tight text-white group-hover:text-sky-300 transition-colors">
              {stock.symbol}
            </span>
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded truncate"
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
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-bold flex items-center gap-0.5 shrink-0 ${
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

        <div className="text-xs text-stone-400 truncate mb-2">{stock.name}</div>
      </div>

      <div className="mt-1 pt-2 border-t border-stone-800/60">
        <div className="flex items-baseline justify-between mb-1">
          <span className="text-[11px] font-mono text-stone-400">
            {volatilityLabel ? `Vol ${volatilityLabel}` : 'LTP'}
          </span>
          <span className="text-base font-bold font-mono text-white">
            रू {stock.ltp.toFixed(1)}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-mono text-stone-400">
            <span>Scale</span>
            <span className="text-stone-300 font-semibold">{metricValue}</span>
          </div>
          <div className="w-full h-1.5 bg-stone-800 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${metricProgress}%`, backgroundColor: accentBorder }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
