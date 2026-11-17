import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
  ReferenceLine
} from 'recharts';
import {
  SlidersHorizontal,
  Layers,
  ArrowUpRight,
  TrendingUp,
  Scale,
  Sparkles,
  Info,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { NepseStock } from '../../data/nepseData';
import { computeStock30DayVolatility } from '../../utils/volatilityCalculator';
import { useLiveChartPulse } from '../../services/marketDataService';

export type ScatterMetricKey = 'peRatio' | 'dividendYield' | 'marketCapArba' | 'stdDev30D' | 'eps' | 'changePercent';

interface MetricConfig {
  key: ScatterMetricKey;
  label: string;
  shortLabel: string;
  unit: string;
  format: (val: number) => string;
  getValue: (stock: NepseStock) => number;
}

const METRICS: Record<ScatterMetricKey, MetricConfig> = {
  peRatio: {
    key: 'peRatio',
    label: 'Price to Earnings (P/E Ratio)',
    shortLabel: 'P/E Ratio',
    unit: 'x',
    format: (val) => `${val.toFixed(1)}x`,
    getValue: (s) => (s.peRatio > 0 ? s.peRatio : s.eps > 0 ? Number((s.ltp / s.eps).toFixed(1)) : 0)
  },
  dividendYield: {
    key: 'dividendYield',
    label: 'Dividend Yield',
    shortLabel: 'Div Yield',
    unit: '%',
    format: (val) => `${val.toFixed(2)}%`,
    getValue: (s) => s.dividendYield
  },
  marketCapArba: {
    key: 'marketCapArba',
    label: 'Market Capitalization',
    shortLabel: 'Market Cap',
    unit: 'Arba',
    format: (val) => `रू ${val.toFixed(2)} Arba`,
    getValue: (s) => Math.round((s.marketCapCrores / 100) * 100) / 100
  },
  stdDev30D: {
    key: 'stdDev30D',
    label: '30-Day Volatility (Std Dev)',
    shortLabel: '30D Volatility',
    unit: '%',
    format: (val) => `${val.toFixed(1)}%`,
    getValue: (s) => computeStock30DayVolatility(s).stdDev30D
  },
  eps: {
    key: 'eps',
    label: 'Earnings Per Share (EPS)',
    shortLabel: 'EPS',
    unit: 'रू',
    format: (val) => `रू ${val.toFixed(2)}`,
    getValue: (s) => s.eps
  },
  changePercent: {
    key: 'changePercent',
    label: 'Daily Price Change',
    shortLabel: 'Price Change',
    unit: '%',
    format: (val) => `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`,
    getValue: (s) => s.changePercent
  }
};

interface Props {
  stock: NepseStock;
  allStocks?: NepseStock[];
  onSelectStock?: (stock: NepseStock) => void;
}

export const PeerComparisonScatterPlot: React.FC<Props> = ({
  stock,
  allStocks: propAllStocks,
  onSelectStock
}) => {
  const { pulsedStocks: snapshotStocks } = useLiveChartPulse(10_000);
  const allStocks = propAllStocks && propAllStocks.length > 0 ? propAllStocks : snapshotStocks;

  const [xMetricKey, setXMetricKey] = useState<ScatterMetricKey>('peRatio');
  const [yMetricKey, setYMetricKey] = useState<ScatterMetricKey>('dividendYield');
  const [scope, setScope] = useState<'sector' | 'all'>('sector');
  const [selectedPeer, setSelectedPeer] = useState<NepseStock | null>(null);

  const xConfig = METRICS[xMetricKey];
  const yConfig = METRICS[yMetricKey];

  // Filter peers based on sector or entire universe
  const peers = useMemo(() => {
    if (scope === 'sector') {
      const sectorList = allStocks.filter((s) => s.sector === stock.sector);
      return sectorList.length > 0 ? sectorList : [stock];
    }
    return allStocks.length > 0 ? allStocks : [stock];
  }, [allStocks, stock, scope]);

  // Construct scatter plot data
  const scatterData = useMemo(() => {
    return peers.map((p) => {
      const xVal = xConfig.getValue(p);
      const yVal = yConfig.getValue(p);
      const zVal = Math.max(10, Math.round(p.marketCapCrores / 10));
      const vol = computeStock30DayVolatility(p);
      const isCurrent = p.symbol === stock.symbol;
      const isSelected = selectedPeer?.symbol === p.symbol;

      return {
        symbol: p.symbol,
        name: p.name,
        sector: p.sector,
        ltp: p.ltp,
        changePercent: p.changePercent,
        x: xVal,
        y: yVal,
        z: zVal,
        peRatio: p.peRatio,
        dividendYield: p.dividendYield,
        marketCapCrores: p.marketCapCrores,
        eps: p.eps,
        volatility: vol.stdDev30D,
        riskTier: vol.riskTier,
        isCurrent,
        isSelected,
        stockRef: p
      };
    });
  }, [peers, xConfig, yConfig, stock.symbol, selectedPeer]);

  // Compute sector medians for quadrant reference lines
  const { medianX, medianY, avgX, avgY } = useMemo(() => {
    if (scatterData.length === 0) return { medianX: 0, medianY: 0, avgX: 0, avgY: 0 };
    const xVals = scatterData.map((d) => d.x).sort((a, b) => a - b);
    const yVals = scatterData.map((d) => d.y).sort((a, b) => a - b);
    const midX = xVals[Math.floor(xVals.length / 2)];
    const midY = yVals[Math.floor(yVals.length / 2)];
    const meanX = xVals.reduce((a, b) => a + b, 0) / xVals.length;
    const meanY = yVals.reduce((a, b) => a + b, 0) / yVals.length;

    return {
      medianX: Math.round(midX * 10) / 10,
      medianY: Math.round(midY * 10) / 10,
      avgX: Math.round(meanX * 10) / 10,
      avgY: Math.round(meanY * 10) / 10
    };
  }, [scatterData]);

  // Active inspected entity in the preview card
  const activeInspection = selectedPeer || stock;
  const activeVol = useMemo(() => computeStock30DayVolatility(activeInspection), [activeInspection]);

  return (
    <div className="p-3.5 bg-stone-900/50 border border-stone-800 rounded-xl space-y-3 font-mono text-xs">
      {/* Header & Metric Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-800 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Scale className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white font-sans flex items-center gap-1.5">
              <span>Interactive Peer Scatter Matrix</span>
              <span className="text-[10px] font-normal text-stone-400">({stock.sector})</span>
            </h4>
            <span className="text-[10px] text-stone-400 block font-mono">
              Compare {peers.length} peers across P/E, Dividend Yield &amp; Market Cap
            </span>
          </div>
        </div>

        {/* Scope Toggle */}
        <div className="flex items-center gap-1 self-start sm:self-auto p-0.5 bg-stone-950 rounded-lg border border-stone-800 text-[10px]">
          <button
            onClick={() => setScope('sector')}
            className={`px-2 py-1 rounded transition-colors ${
              scope === 'sector'
                ? 'bg-stone-800 text-emerald-400 font-bold shadow-xs'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            {stock.sector} ({allStocks.filter((s) => s.sector === stock.sector).length})
          </button>
          <button
            onClick={() => setScope('all')}
            className={`px-2 py-1 rounded transition-colors ${
              scope === 'all'
                ? 'bg-stone-800 text-sky-400 font-bold shadow-xs'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            All NEPSE
          </button>
        </div>
      </div>

      {/* Axis Selectors Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-stone-950/80 p-2 rounded-lg border border-stone-800/80">
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-stone-500 uppercase tracking-wider font-bold w-12 shrink-0">
            X-Axis:
          </span>
          <select
            value={xMetricKey}
            onChange={(e) => setXMetricKey(e.target.value as ScatterMetricKey)}
            className="flex-1 bg-stone-900 border border-stone-700/80 text-stone-200 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="peRatio">P/E Ratio (Valuation Multiplier)</option>
            <option value="dividendYield">Dividend Yield (%)</option>
            <option value="marketCapArba">Market Capitalization (रू Arba)</option>
            <option value="stdDev30D">30-Day Volatility / Std Dev (%)</option>
            <option value="eps">Earnings Per Share (रू)</option>
            <option value="changePercent">Daily Price Change (%)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] text-stone-500 uppercase tracking-wider font-bold w-12 shrink-0">
            Y-Axis:
          </span>
          <select
            value={yMetricKey}
            onChange={(e) => setYMetricKey(e.target.value as ScatterMetricKey)}
            className="flex-1 bg-stone-900 border border-stone-700/80 text-stone-200 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="dividendYield">Dividend Yield (%)</option>
            <option value="peRatio">P/E Ratio (Valuation Multiplier)</option>
            <option value="marketCapArba">Market Capitalization (रू Arba)</option>
            <option value="stdDev30D">30-Day Volatility / Std Dev (%)</option>
            <option value="eps">Earnings Per Share (रू)</option>
            <option value="changePercent">Daily Price Change (%)</option>
          </select>
        </div>
      </div>

      {/* Recharts Scatter Chart */}
      <div className="relative pt-1">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 16, bottom: 12, left: -14 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
              <XAxis
                dataKey="x"
                name={xConfig.shortLabel}
                unit={` ${xConfig.unit}`}
                stroke="#a8a29e"
                fontSize={10}
                tickLine={false}
              />
              <YAxis
                dataKey="y"
                name={yConfig.shortLabel}
                unit={` ${yConfig.unit}`}
                stroke="#a8a29e"
                fontSize={10}
                tickLine={false}
              />
              <ZAxis dataKey="z" range={[70, 420]} name="Market Cap" />
              <RechartsTooltip
                cursor={{ strokeDasharray: '3 3', stroke: '#52525b' }}
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-stone-950 border border-stone-700 rounded-lg p-2.5 shadow-2xl text-xs font-mono space-y-1 z-50">
                        <div className="flex items-center justify-between gap-3 border-b border-stone-800 pb-1">
                          <span className="font-bold text-white text-sm">{data.symbol}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                              data.isCurrent
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                : 'bg-stone-800 text-stone-300'
                            }`}
                          >
                            {data.isCurrent ? 'Target Stock' : data.sector}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-400 truncate max-w-[200px]">{data.name}</div>
                        <div className="pt-1 space-y-0.5 text-[11px]">
                          <div className="flex justify-between gap-3">
                            <span className="text-stone-500">{xConfig.shortLabel}:</span>
                            <span className="font-bold text-stone-200">{xConfig.format(data.x)}</span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-stone-500">{yConfig.shortLabel}:</span>
                            <span className="font-bold text-emerald-400">{yConfig.format(data.y)}</span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-stone-500">Market Cap:</span>
                            <span className="font-bold text-sky-300">
                              रू {(data.marketCapCrores / 100).toFixed(2)} Arba
                            </span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-stone-500">30D Volatility:</span>
                            <span className="font-bold text-amber-400">{data.volatility.toFixed(1)}%</span>
                          </div>
                        </div>
                        <div className="text-[9px] text-stone-500 pt-1 border-t border-stone-800/80">
                          Click bubble to inspect peer
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <ReferenceLine
                x={medianX}
                stroke="#52525b"
                strokeDasharray="4 4"
                label={{
                  value: `Median ${xConfig.shortLabel}: ${xConfig.format(medianX)}`,
                  fill: '#71717a',
                  fontSize: 9,
                  position: 'insideTopRight'
                }}
              />
              <ReferenceLine
                y={medianY}
                stroke="#52525b"
                strokeDasharray="4 4"
                label={{
                  value: `Median ${yConfig.shortLabel}: ${yConfig.format(medianY)}`,
                  fill: '#71717a',
                  fontSize: 9,
                  position: 'insideBottomRight'
                }}
              />
              <Scatter
                data={scatterData}
                isAnimationActive={false}
                onClick={(entry: any) => {
                  if (entry && entry.stockRef) {
                    setSelectedPeer(entry.stockRef);
                  }
                }}
                className="cursor-pointer"
              >
                {scatterData.map((entry, index) => {
                  let fill = '#38bdf8'; // Sky blue default for peers
                  let stroke = '#0284c7';
                  let strokeWidth = 1;

                  if (entry.isCurrent) {
                    fill = '#10b981'; // Emerald for target stock
                    stroke = '#34d399';
                    strokeWidth = 2.5;
                  } else if (entry.isSelected) {
                    fill = '#f59e0b'; // Gold for selected peer
                    stroke = '#fbbf24';
                    strokeWidth = 2.5;
                  } else if (entry.dividendYield === 0) {
                    fill = '#78716c'; // Stone for zero dividend
                    stroke = '#57534e';
                  }

                  return (
                    <Cell
                      key={`scatter-cell-${index}`}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                    />
                  );
                })}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>

        {/* Legend strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[10px] text-stone-400 font-mono border-t border-stone-800/80">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-400/50" />
              <span className="font-bold text-white">{stock.symbol} (Target)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
              <span>Sector Peers</span>
            </span>
            {selectedPeer && (
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-amber-400/50" />
                <span className="font-bold text-amber-300">{selectedPeer.symbol} (Selected)</span>
              </span>
            )}
          </div>
          <div className="text-stone-500">
            Bubble size reflects Market Capitalization
          </div>
        </div>
      </div>

      {/* Selected Peer Inspector Card */}
      <div className="p-3 bg-stone-950/80 border border-stone-800 rounded-lg space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-white">{activeInspection.symbol}</span>
            <span className="text-[11px] text-stone-400 truncate max-w-[180px]">{activeInspection.name}</span>
            {activeInspection.symbol === stock.symbol ? (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 uppercase font-bold">
                Inspected Stock
              </span>
            ) : (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/30 uppercase font-bold">
                Sector Peer
              </span>
            )}
          </div>

          {activeInspection.symbol !== stock.symbol && onSelectStock && (
            <button
              onClick={() => onSelectStock(activeInspection)}
              className="px-2.5 py-1 rounded bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 text-[10px] font-bold flex items-center gap-1 transition-all"
            >
              <span>Switch to {activeInspection.symbol}</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Metric Comparison Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
          <div className="p-1.5 bg-stone-900/60 rounded border border-stone-800/60">
            <span className="text-[9px] text-stone-500 block uppercase">P/E Ratio</span>
            <span className="font-bold text-stone-200">
              {activeInspection.peRatio > 0 ? `${activeInspection.peRatio.toFixed(1)}x` : 'N/A'}
            </span>
          </div>

          <div className="p-1.5 bg-stone-900/60 rounded border border-stone-800/60">
            <span className="text-[9px] text-stone-500 block uppercase">Dividend Yield</span>
            <span className={`font-bold ${activeInspection.dividendYield > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
              {activeInspection.dividendYield.toFixed(2)}%
            </span>
          </div>

          <div className="p-1.5 bg-stone-900/60 rounded border border-stone-800/60">
            <span className="text-[9px] text-stone-500 block uppercase">Market Cap</span>
            <span className="font-bold text-sky-300">
              रू {(activeInspection.marketCapCrores / 100).toFixed(2)} Arba
            </span>
          </div>

          <div className="p-1.5 bg-stone-900/60 rounded border border-stone-800/60">
            <span className="text-[9px] text-stone-500 block uppercase">30D Volatility</span>
            <span className={`font-bold ${activeVol.riskTier === 'HIGH' || activeVol.riskTier === 'EXTREME' ? 'text-rose-400' : 'text-emerald-400'}`}>
              {activeVol.stdDev30D.toFixed(1)}% ({activeVol.riskTier})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
