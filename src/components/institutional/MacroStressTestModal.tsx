import React, { useState, useMemo } from 'react';
import {
  X,
  ShieldAlert,
  TrendingDown,
  BarChart2,
  AlertTriangle,
  Sliders,
  RotateCcw,
  Plus,
  Trash2,
  Info
} from 'lucide-react';
import { useEscapeToClose } from '../../hooks/useOverlayDismiss';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { NepseStock } from '../../data/nepseData';
import {
  computePortfolioRiskReport,
  DEFAULT_INSTITUTIONAL_PORTFOLIO,
  PortfolioRiskReport
} from '../../services/portfolioRiskEngine';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  stocks: NepseStock[];
  initialSymbol?: string;
}

export const MacroStressTestModal: React.FC<Props> = ({
  isOpen,
  onClose,
  stocks,
  initialSymbol
}) => {
  const [positions, setPositions] = useState<Array<{ symbol: string; shares: number }>>(() => {
    if (initialSymbol) {
      const exists = DEFAULT_INSTITUTIONAL_PORTFOLIO.some((p) => p.symbol === initialSymbol);
      if (!exists) {
        return [{ symbol: initialSymbol, shares: 10000 }, ...DEFAULT_INSTITUTIONAL_PORTFOLIO];
      }
    }
    return DEFAULT_INSTITUTIONAL_PORTFOLIO;
  });

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('nrb_rate_hike');
  const [newSymbol, setNewSymbol] = useState('');
  const [newShares, setNewShares] = useState('5000');

  useEscapeToClose(isOpen, onClose);

  const report: PortfolioRiskReport = useMemo(() => {
    return computePortfolioRiskReport(positions, stocks);
  }, [positions, stocks]);

  if (!isOpen) return null;

  const handleShareChange = (symbol: string, val: number) => {
    const safeVal = Math.max(0, val);
    setPositions((prev) =>
      prev.map((p) => (p.symbol === symbol ? { ...p, shares: safeVal } : p)).filter((p) => p.shares > 0)
    );
  };

  const handleRemovePosition = (symbol: string) => {
    setPositions((prev) => prev.filter((p) => p.symbol !== symbol));
  };

  const handleAddPosition = () => {
    const sym = newSymbol.trim().toUpperCase();
    const qty = parseInt(newShares, 10);
    if (!sym || isNaN(qty) || qty <= 0) return;

    setPositions((prev) => {
      const existing = prev.find((p) => p.symbol === sym);
      if (existing) {
        return prev.map((p) => (p.symbol === sym ? { ...p, shares: p.shares + qty } : p));
      }
      return [...prev, { symbol: sym, shares: qty }];
    });
    setNewSymbol('');
  };

  const handleResetDefault = () => {
    setPositions(DEFAULT_INSTITUTIONAL_PORTFOLIO);
  };

  const activeScenario = report.stressTestResults.find((s) => s.scenarioId === selectedScenarioId) || report.stressTestResults[0];

  const chartData = report.stressTestResults.map((s) => ({
    name: s.scenarioName.split('(')[0].trim(),
    lossPercent: s.projectedLossPercent,
    lossAmount: Math.round(s.projectedLossAmount / 100000), // in Lakhs
    scenarioId: s.scenarioId,
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl max-h-[92vh] bg-stone-900 border border-stone-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-stone-100 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 sticky top-0 z-10 px-5 py-4 border-b border-stone-800 flex items-center justify-between bg-stone-950/95 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold font-display uppercase tracking-wider text-white">
                  Multi-Asset Risk Engine & Macro Stress-Tester
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300">
                  VAR 95/99% · NEPAL SCENARIOS
                </span>
              </div>
              <p className="text-xs text-stone-400 font-mono">
                Value-at-Risk, Expected Shortfall, and simulated NRB policy & seasonal hydrology energy shocks
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleResetDefault}
              className="px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-750 text-stone-300 text-xs font-mono flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Portfolio</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Grid */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: PORTFOLIO ALLOCATION & VAR KPIS (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Portfolio Summary Card */}
            <div className="p-4 rounded-xl bg-stone-950 border border-stone-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-stone-400 uppercase tracking-wider">Total Portfolio Value</span>
                <span className="text-xs font-mono font-bold text-sky-400">
                  Beta: {report.portfolioBeta} · Sharpe: {report.sharpeRatio}
                </span>
              </div>
              <div className="text-2xl font-mono font-bold text-white tabular-nums">
                रू {(report.totalMarketValue / 10000000).toFixed(2)} Crore
              </div>

              {/* VaR & CVaR Grid */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-850 text-xs font-mono">
                <div className="p-2 rounded bg-stone-900/80 border border-stone-800">
                  <div className="text-[10px] text-stone-400 uppercase">1-Day VaR (95%)</div>
                  <div className="font-bold text-amber-400 tabular-nums">
                    -रू {(report.var95_1Day.amount / 100000).toFixed(1)} L ({report.var95_1Day.percent}%)
                  </div>
                </div>
                <div className="p-2 rounded bg-stone-900/80 border border-stone-800">
                  <div className="text-[10px] text-stone-400 uppercase">1-Day VaR (99%)</div>
                  <div className="font-bold text-rose-400 tabular-nums">
                    -रू {(report.var99_1Day.amount / 100000).toFixed(1)} L ({report.var99_1Day.percent}%)
                  </div>
                </div>
                <div className="p-2 rounded bg-stone-900/80 border border-stone-800">
                  <div className="text-[10px] text-stone-400 uppercase">10-Day VaR (95%)</div>
                  <div className="font-bold text-amber-300 tabular-nums">
                    -रू {(report.var95_10Day.amount / 100000).toFixed(1)} L ({report.var95_10Day.percent}%)
                  </div>
                </div>
                <div className="p-2 rounded bg-stone-900/80 border border-stone-800">
                  <div className="text-[10px] text-stone-400 uppercase">Expected Shortfall (CVaR)</div>
                  <div className="font-bold text-rose-500 tabular-nums">
                    -रू {(report.cvar95_1Day.amount / 100000).toFixed(1)} L ({report.cvar95_1Day.percent}%)
                  </div>
                </div>
              </div>
            </div>

            {/* Position Holdings Editor */}
            <div className="p-4 rounded-xl bg-stone-950 border border-stone-800 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-bold uppercase tracking-wider text-stone-300">
                  Holdings ({positions.length} Assets)
                </span>
                <span className="text-stone-500 text-[11px]">Adjust shares to re-test</span>
              </div>

              {/* Add position */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Ticker (e.g. UPPER)"
                  value={newSymbol}
                  onChange={(e) => setNewSymbol(e.target.value)}
                  className="w-28 bg-stone-900 border border-stone-800 rounded px-2 py-1 text-xs font-mono text-white placeholder-stone-500 outline-none uppercase"
                />
                <input
                  type="number"
                  placeholder="Shares"
                  value={newShares}
                  onChange={(e) => setNewShares(e.target.value)}
                  className="w-24 bg-stone-900 border border-stone-800 rounded px-2 py-1 text-xs font-mono text-white placeholder-stone-500 outline-none"
                />
                <button
                  onClick={handleAddPosition}
                  className="px-2.5 py-1 rounded bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 border border-sky-500/40 text-xs font-mono font-bold flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {/* Position list */}
              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1 font-mono text-xs">
                {positions.map((p) => {
                  const stock = stocks.find((s) => s.symbol === p.symbol);
                  const price = stock ? stock.ltp : 0;
                  const value = p.shares * price;
                  return (
                    <div
                      key={p.symbol}
                      className="p-2 rounded bg-stone-900/60 border border-stone-850 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-16">
                        <div className="font-bold text-white">{p.symbol}</div>
                        <div className="text-[10px] text-stone-500 tabular-nums">रू {price.toFixed(1)}</div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={p.shares}
                          onChange={(e) => handleShareChange(p.symbol, parseInt(e.target.value, 10) || 0)}
                          className="w-20 bg-stone-950 border border-stone-800 rounded px-1.5 py-0.5 text-right font-mono text-xs text-white"
                        />
                        <span className="text-[10px] text-stone-400 w-16 text-right tabular-nums">
                          रू {(value / 100000).toFixed(1)}L
                        </span>
                        <button
                          onClick={() => handleRemovePosition(p.symbol)}
                          className="text-stone-600 hover:text-rose-400 p-0.5 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: NEPAL MACRO STRESS-TEST SCENARIOS (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Scenario Comparative Chart */}
            <div className="p-4 rounded-xl bg-stone-950 border border-stone-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-stone-300 font-bold">
                  Projected Downside Across Scenarios (% Loss)
                </span>
                <span className="text-[11px] font-mono text-stone-500">Click bar or tab to inspect details</span>
              </div>

              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#a8a29e', fontSize: 10, fontFamily: 'monospace' }}
                      interval={0}
                      angle={-10}
                      textAnchor="end"
                    />
                    <YAxis
                      tick={{ fill: '#a8a29e', fontSize: 10, fontFamily: 'monospace' }}
                      tickFormatter={(v) => `-${v}%`}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="p-2 rounded bg-stone-900 border border-stone-700 text-xs font-mono text-white shadow-xl">
                              <div className="font-bold">{data.name}</div>
                              <div className="text-rose-400 font-semibold">
                                Loss: -{data.lossPercent}% (-रू {data.lossAmount} Lakhs)
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar
                      dataKey="lossPercent"
                      onClick={(e: any) => {
                        if (e && e.scenarioId) setSelectedScenarioId(e.scenarioId);
                      }}
                      className="cursor-pointer"
                    >
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.scenarioId}
                          fill={entry.scenarioId === selectedScenarioId ? '#f43f5e' : '#78716c'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Detailed Selected Scenario Breakdown */}
            <div className="p-4 rounded-xl bg-stone-950 border border-stone-800 space-y-3">
              {/* Scenario Selector Pills */}
              <div className="flex items-center gap-1.5 flex-wrap pb-2 border-b border-stone-850">
                {report.stressTestResults.map((s) => (
                  <button
                    key={s.scenarioId}
                    onClick={() => setSelectedScenarioId(s.scenarioId)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-all border ${
                      selectedScenarioId === s.scenarioId
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 font-bold'
                        : 'bg-stone-900 text-stone-400 hover:text-stone-200 border-stone-800'
                    }`}
                  >
                    {s.scenarioName.split('(')[0].trim()}
                  </button>
                ))}
              </div>

              {/* Active Scenario Card */}
              <div className="space-y-3 text-xs font-mono">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-white text-sm">{activeScenario.scenarioName}</h3>
                    <p className="text-[11px] text-stone-400">{activeScenario.riskRating} Rating</p>
                  </div>
                  <div className="text-right">
                    <div className="text-rose-400 font-bold text-base tabular-nums">
                      -रू {(activeScenario.projectedLossAmount / 100000).toFixed(1)} Lakhs
                    </div>
                    <div className="text-stone-400 text-[10px] tabular-nums">
                      -{activeScenario.projectedLossPercent}% Portfolio Drawdown
                    </div>
                  </div>
                </div>

                {/* Resilience score meter */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-stone-400">Portfolio Resilience Score</span>
                    <span className="font-bold text-white tabular-nums">{activeScenario.resilienceScore} / 100</span>
                  </div>
                  <div className="h-1.5 w-full bg-stone-850 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        activeScenario.resilienceScore >= 70
                          ? 'bg-emerald-500'
                          : activeScenario.resilienceScore >= 45
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${activeScenario.resilienceScore}%` }}
                    />
                  </div>
                </div>

                {/* Vulnerabilities */}
                <div className="p-3 rounded-lg bg-stone-900 border border-stone-800 space-y-1.5">
                  <div className="font-bold text-amber-300 flex items-center gap-1.5 text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Identified Macro Vulnerabilities</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-stone-300 text-[11px]">
                    {activeScenario.keyVulnerabilities.map((v, i) => (
                      <li key={i}>{v}</li>
                    ))}
                  </ul>
                </div>

                {/* Hedging recommendation */}
                <div className="p-3 rounded-lg bg-sky-950/40 border border-sky-800/40 space-y-1">
                  <div className="font-bold text-sky-300 flex items-center gap-1.5 text-[11px]">
                    <Info className="w-3.5 h-3.5 text-sky-400" />
                    <span>Recommended Institutional Hedge</span>
                  </div>
                  <p className="text-stone-300 text-[11px]">{activeScenario.recommendedHedge}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
