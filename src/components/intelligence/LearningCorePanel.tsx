import React from 'react';
import {
  ArrowUpRight,
  ArrowDownRight,
  CandlestickChart,
  ExternalLink,
  RefreshCw,
  Award,
  AlertTriangle,
  History
} from 'lucide-react';
import type { LearningHorizon, LearningLedgerState } from '../../types/intelligenceCore';

interface Props {
  state: LearningLedgerState | null;
  horizon: LearningHorizon;
  onChangeHorizon: (h: LearningHorizon) => void;
  onTriggerCycle: () => void;
  isLoading: boolean;
  isCalibrating: boolean;
  onInspectTicker: (symbol: string) => void;
  onOpenChart: (symbol: string) => void;
  onOpenBroker: (brokerNo: number) => void;
}

export const LearningCorePanel: React.FC<Props> = ({
  state,
  horizon,
  onChangeHorizon,
  onTriggerCycle,
  isLoading,
  isCalibrating,
  onInspectTicker,
  onOpenChart,
  onOpenBroker
}) => {
  if (!state && isLoading) {
    return (
      <div className="bg-stone-900/60 border border-stone-800 rounded-lg p-8 text-center font-mono text-xs text-stone-400">
        Loading walk-forward calibration ledger and NEPSE signal weights...
      </div>
    );
  }

  if (!state) {
    return (
      <div className="bg-stone-900/60 border border-stone-800 rounded-lg p-8 text-center font-mono text-xs text-rose-400">
        Unable to load empirical calibration state. Trigger a learning cycle to rebuild ledger.
      </div>
    );
  }

  const horizonOptions: LearningHorizon[] = ['1D', '5D', '20D'];

  return (
    <div className="space-y-4">
      {/* Calibration Controls & Telemetry Header */}
      <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-sm font-semibold text-white">
              Walk-Forward Empirical Calibration Ledger
            </h2>
            <span className="text-xs font-mono text-stone-400">
              {state.trackedSessionsCount} sessions · {state.floorsheetSessionsAnalyzed} floorsheet days · {state.totalCyclesRun} cycles run
            </span>
          </div>
          <p className="text-xs text-stone-400">
            {state.macroTelemetry.summaryNote}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center bg-stone-950 border border-stone-800 rounded-md p-0.5">
            {horizonOptions.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onChangeHorizon(h)}
                className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  horizon === h
                    ? 'bg-sky-500/20 text-sky-300 font-semibold'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                {h} Horizon
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onTriggerCycle}
            disabled={isCalibrating}
            className="px-3 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-black text-xs font-mono font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isCalibrating ? 'animate-spin' : ''}`} />
            <span>{isCalibrating ? 'Calibrating...' : 'Run Calibration Cycle'}</span>
          </button>
        </div>
      </div>

      {/* Macro & Model Accuracy KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">Aggregate Hit Rate ({state.horizon})</div>
          <div className="mt-1 text-lg font-mono font-semibold text-emerald-400 tabular-nums">
            {state.overallDirectionalHitRatePct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-500 tabular-nums">
            Out-of-sample directional accuracy
          </div>
        </div>

        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">Calibrated Brier Score</div>
          <div className="mt-1 text-lg font-mono font-semibold text-white tabular-nums">
            {state.overallRegimeBrier.toFixed(4)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-500 tabular-nums">
            Lower indicates sharper calibration
          </div>
        </div>

        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">20D Realized Market Vol</div>
          <div className="mt-1 text-lg font-mono font-semibold text-amber-300 tabular-nums">
            {state.macroTelemetry.realizedMarketVol20dPct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-500 tabular-nums">
            Breadth ratio {(state.macroTelemetry.marketBreadthRatio * 100).toFixed(0)}%
          </div>
        </div>

        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">NRB Policy Stance</div>
          <div
            className={`mt-1 text-lg font-mono font-semibold ${
              state.macroTelemetry.stance === 'ACCOMMODATIVE'
                ? 'text-emerald-400'
                : state.macroTelemetry.stance === 'TIGHTENING'
                ? 'text-rose-400'
                : 'text-sky-300'
            }`}
          >
            {state.macroTelemetry.stance}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-500 tabular-nums">
            USD/NPR {state.macroTelemetry.usdNprSell ? state.macroTelemetry.usdNprSell.toFixed(2) : 'N/A'} · {state.macroTelemetry.nrbDocumentsCount} notices
          </div>
        </div>

        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">Systemic Stress Index</div>
          <div
            className={`mt-1 text-lg font-mono font-semibold tabular-nums ${
              state.systemicStressLevel === 'CRITICAL'
                ? 'text-rose-400'
                : state.systemicStressLevel === 'ELEVATED'
                ? 'text-amber-400'
                : state.systemicStressLevel === 'MODERATE'
                ? 'text-sky-300'
                : 'text-emerald-400'
            }`}
          >
            {state.systemicStressScore.toFixed(0)}/100 · {state.systemicStressLevel}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-500 tabular-nums">
            As of {state.asOfDate}
          </div>
        </div>
      </div>

      {/* 6-Signal Family Empirical Weight & IC Calibration Matrix */}
      <div className="bg-stone-900/70 border border-stone-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Signal Family Out-of-Sample Calibration &amp; Bounded Weight Allocation
            </h3>
            <p className="text-xs text-stone-400">
              Realized Rank Information Coefficient (IC), Brier score, and dynamically bounded model weights across NEPSE signals
            </p>
          </div>
          <span className="text-xs font-mono text-stone-400 tabular-nums">
            Last calibrated {new Date(state.lastCalibratedAt).toLocaleTimeString('en-US', { hour12: false })}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-800 text-[11px] font-mono text-stone-400 bg-stone-950/60">
                <th className="py-2.5 px-4 font-medium">Signal Family</th>
                <th className="py-2.5 px-3 font-medium text-right">Samples</th>
                <th className="py-2.5 px-3 font-medium text-right">Hit Rate</th>
                <th className="py-2.5 px-3 font-medium text-right">Mean IC</th>
                <th className="py-2.5 px-3 font-medium text-right">Brier</th>
                <th className="py-2.5 px-3 font-medium text-right">Prior Wt</th>
                <th className="py-2.5 px-3 font-medium text-right">Calibrated Wt</th>
                <th className="py-2.5 px-3 font-medium text-right">Delta</th>
                <th className="py-2.5 px-4 font-medium">Diagnostic Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70 text-xs">
              {state.factorMetrics.map((m) => (
                <tr key={m.signalFamily} className="hover:bg-stone-800/35 transition-colors">
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-stone-100">{m.label}</div>
                    <div className="text-[11px] text-stone-400 max-w-md">{m.description}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-300">
                    {m.sampleSize.toLocaleString()}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                      m.hitRatePct >= 54 ? 'text-emerald-400' : m.hitRatePct >= 50 ? 'text-sky-300' : 'text-amber-400'
                    }`}
                  >
                    {m.hitRatePct.toFixed(1)}%
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                      m.meanIC >= 0.04 ? 'text-emerald-400' : m.meanIC >= 0 ? 'text-stone-200' : 'text-rose-400'
                    }`}
                  >
                    {m.meanIC >= 0 ? '+' : ''}
                    {m.meanIC.toFixed(3)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-300">
                    {m.brierScore.toFixed(4)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-400">
                    {m.priorWeightPct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-white">
                    {m.calibratedWeightPct.toFixed(1)}%
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                      m.weightDeltaPct > 0.05
                        ? 'text-emerald-400'
                        : m.weightDeltaPct < -0.05
                        ? 'text-rose-400'
                        : 'text-stone-400'
                    }`}
                  >
                    {m.weightDeltaPct > 0 ? '+' : ''}
                    {m.weightDeltaPct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-[11px] text-stone-300 max-w-[260px]">
                    {m.statusNote}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top Conviction vs Tail Risk Universe Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Top Conviction */}
        <div className="bg-stone-900/70 border border-stone-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Highest Calibrated Conviction</h3>
            </div>
            <span className="text-[11px] font-mono text-stone-400">Composite Alpha Rank</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-800 text-[11px] font-mono text-stone-400 bg-stone-950/60">
                  <th className="py-2 px-3 font-medium">Ticker</th>
                  <th className="py-2 px-2 font-medium text-right">LTP</th>
                  <th className="py-2 px-2 font-medium text-right">Regime</th>
                  <th className="py-2 px-2 font-medium text-right">Smart Flow</th>
                  <th className="py-2 px-2 font-medium text-right">Score</th>
                  <th className="py-2 px-3 font-medium text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/70 text-xs">
                {state.topConvictionSignals.slice(0, 10).map((sig) => (
                  <tr key={sig.symbol} className="hover:bg-stone-800/35 transition-colors">
                    <td className="py-2 px-3">
                      <div className="font-mono font-semibold text-white">{sig.symbol}</div>
                      <div className="text-[10px] text-stone-400 truncate max-w-[140px]">{sig.sector}</div>
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      <div className="text-stone-100">{sig.ltp.toFixed(1)}</div>
                      <div className={`text-[10px] ${sig.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {sig.changePercent >= 0 ? '+' : ''}
                        {sig.changePercent.toFixed(2)}%
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right font-mono text-[11px] text-sky-300">
                      {sig.regimeId}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-400">
                      {sig.smartMoneyScore.toFixed(0)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-emerald-400">
                      {sig.compositeConvictionPct.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onInspectTicker(sig.symbol)}
                          title={`Inspect ${sig.symbol}`}
                          className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenChart(sig.symbol)}
                          title={`Open ${sig.symbol} Chart`}
                          className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-sky-300 cursor-pointer"
                        >
                          <CandlestickChart className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Highest Tail Risk / Weakest Signals */}
        <div className="bg-stone-900/70 border border-stone-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <h3 className="text-sm font-semibold text-white">Elevated Tail Risk &amp; Distribution Watch</h3>
            </div>
            <span className="text-[11px] font-mono text-stone-400">Lowest Calibrated Rank</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-800 text-[11px] font-mono text-stone-400 bg-stone-950/60">
                  <th className="py-2 px-3 font-medium">Ticker</th>
                  <th className="py-2 px-2 font-medium text-right">LTP</th>
                  <th className="py-2 px-2 font-medium text-right">Annual Vol</th>
                  <th className="py-2 px-2 font-medium text-right">Regime</th>
                  <th className="py-2 px-2 font-medium text-right">Score</th>
                  <th className="py-2 px-3 font-medium text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/70 text-xs">
                {state.bottomRiskSignals.slice(0, 10).map((sig) => (
                  <tr key={sig.symbol} className="hover:bg-stone-800/35 transition-colors">
                    <td className="py-2 px-3">
                      <div className="font-mono font-semibold text-white">{sig.symbol}</div>
                      <div className="text-[10px] text-stone-400 truncate max-w-[140px]">{sig.sector}</div>
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      <div className="text-stone-100">{sig.ltp.toFixed(1)}</div>
                      <div className={`text-[10px] ${sig.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {sig.changePercent >= 0 ? '+' : ''}
                        {sig.changePercent.toFixed(2)}%
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-amber-300">
                      {sig.realizedVolAnnualPct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-2 text-right font-mono text-[11px] text-rose-300">
                      {sig.regimeId}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-rose-400">
                      {sig.compositeConvictionPct.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onInspectTicker(sig.symbol)}
                          title={`Inspect ${sig.symbol}`}
                          className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
                        >
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenChart(sig.symbol)}
                          title={`Open ${sig.symbol} Chart`}
                          className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-sky-300 cursor-pointer"
                        >
                          <CandlestickChart className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Predictive NEPSE Broker Alpha Leaderboard + Calibration History Audit */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-stone-900/70 border border-stone-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Empirical NEPSE Broker Alpha Leaderboard
              </h3>
              <p className="text-xs text-stone-400">
                Clearing members ranked by post-accumulation 5D forward return edge and persistence across live floorsheet sessions
              </p>
            </div>
            <span className="text-[11px] font-mono text-stone-400">Click broker to inspect floorsheet</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-800 text-[11px] font-mono text-stone-400 bg-stone-950/60">
                  <th className="py-2 px-3 font-medium">Broker</th>
                  <th className="py-2 px-2 font-medium text-right">Events</th>
                  <th className="py-2 px-2 font-medium text-right">Hit Rate</th>
                  <th className="py-2 px-2 font-medium text-right">Post-5D Avg</th>
                  <th className="py-2 px-2 font-medium text-right">Net Flow</th>
                  <th className="py-2 px-3 font-medium">Top Accumulated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/70 text-xs">
                {state.brokerAlphaLeaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-4 text-center font-mono text-stone-500">
                      Insufficient multi-session floorsheet history for broker alpha ranking yet.
                    </td>
                  </tr>
                ) : (
                  state.brokerAlphaLeaderboard.slice(0, 12).map((b) => (
                    <tr
                      key={b.brokerNo}
                      onClick={() => onOpenBroker(b.brokerNo)}
                      className="hover:bg-stone-800/45 transition-colors cursor-pointer"
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-sky-300">#{b.brokerNo}</span>
                          <span className="text-stone-100 font-medium truncate max-w-[180px]">
                            {b.brokerName}
                          </span>
                          <ExternalLink className="w-3 h-3 text-stone-500 shrink-0" />
                        </div>
                        <div className="text-[10px] text-stone-400">{b.location}</div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-stone-300">
                        {b.accumulationEvents}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-400 font-medium">
                        {b.hitRatePct.toFixed(1)}%
                      </td>
                      <td
                        className={`py-2 px-2 text-right font-mono tabular-nums font-medium ${
                          b.avgPost5dReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {b.avgPost5dReturnPct >= 0 ? '+' : ''}
                        {b.avgPost5dReturnPct.toFixed(2)}%
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-stone-200">
                        रू {b.netFlowCrores.toFixed(2)} Cr
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-stone-300">
                        {b.topAccumulatedTickers.join(' · ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Calibration Cycle Audit Log */}
        <div className="bg-stone-900/70 border border-stone-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-800 flex items-center gap-2">
            <History className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">Calibration Cycle Audit Trail</h3>
          </div>
          <div className="divide-y divide-stone-800/70 max-h-[420px] overflow-y-auto">
            {state.calibrationHistory.slice(0, 12).map((entry) => (
              <div key={entry.cycleId} className="px-4 py-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between font-mono">
                  <span className="text-stone-200 font-semibold">
                    {entry.trigger} · {entry.horizon}
                  </span>
                  <span className="text-stone-400 tabular-nums">{entry.asOfDate}</span>
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-stone-400">
                  <span>
                    Hit <span className="text-emerald-400">{entry.overallHitRatePct.toFixed(1)}%</span> · Brier{' '}
                    <span className="text-stone-200">{entry.overallBrier.toFixed(4)}</span>
                  </span>
                  <span>{entry.evaluatedPredictions.toLocaleString()} evals</span>
                </div>
                <div className="text-[11px] text-sky-300 truncate">
                  Leader: {entry.topPerformingSignal}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
