import React from 'react';
import {
  CloudRain,
  Droplets,
  Flame,
  RefreshCw,
  ShieldAlert,
  Activity,
  CandlestickChart,
  ArrowRight,
  Mountain
} from 'lucide-react';
import type {
  CommonDataLanguagePayload,
  StressScenarioPresetId
} from '../../types/intelligenceCore';
import { formatNprCompact } from '../../services/intelligenceCoreService';

interface Props {
  commonData: CommonDataLanguagePayload | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onRefreshExogenous?: () => void;
  isRefreshingExogenous?: boolean;
  onRunClimateStress: (presetId: StressScenarioPresetId) => void;
  onInspectTicker: (symbol: string) => void;
  onOpenChart: (symbol: string) => void;
}

function gradeColor(grade: string): string {
  switch (grade) {
    case 'HIGH':
      return 'text-rose-400';
    case 'ELEVATED':
      return 'text-amber-300';
    case 'MODERATE':
      return 'text-sky-300';
    default:
      return 'text-emerald-400';
  }
}

function basinRegimeLabel(regime: string): { label: string; tone: string } {
  switch (regime) {
    case 'FLOOD_ALERT':
      return { label: 'Flood / Runoff Alert', tone: 'text-rose-400' };
    case 'DROUGHT_DEFICIT':
      return { label: 'Low-Flow Deficit', tone: 'text-amber-300' };
    case 'SURPLUS_GENERATION':
      return { label: 'Surplus Inflow', tone: 'text-emerald-400' };
    default:
      return { label: 'Normal Flow', tone: 'text-stone-300' };
  }
}

export const ClimateAndEventRiskPanel: React.FC<Props> = ({
  commonData,
  isLoading,
  error,
  onRetry,
  onRefreshExogenous,
  isRefreshingExogenous = false,
  onRunClimateStress,
  onInspectTicker,
  onOpenChart
}) => {
  if (error && !commonData) {
    return (
      <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-6 space-y-3">
        <div className="text-sm font-semibold text-rose-400">Climate &amp; Event Attribution Unavailable</div>
        <p className="text-xs font-mono text-stone-400">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-black text-xs font-mono font-semibold cursor-pointer"
        >
          Retry Climate Risk Engine
        </button>
      </div>
    );
  }

  if (!commonData && isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-24 bg-stone-900/60 border border-stone-800 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-stone-900/60 border border-stone-800 rounded-lg p-6 flex items-center justify-center text-xs font-mono text-stone-400">
          Syncing Open-Meteo Nepal river hydrology, USGS seismic telemetry &amp; Common Data Language attribution...
        </div>
      </div>
    );
  }

  if (!commonData) {
    return (
      <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-8 text-center text-xs font-mono text-stone-400">
        Select or enter portfolio holdings on the left panel to compute Physical Climate &amp; Event Exposure.
      </div>
    );
  }

  const cs = commonData.climateSummary;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold">
              <CloudRain className="w-4 h-4 shrink-0" />
              <span>Common Data Language · Physical Climate &amp; Disaster Risk</span>
            </span>
            <span className="text-stone-600" aria-hidden="true">·</span>
            <span className="text-stone-400 tabular-nums">As of {commonData.asOfDate}</span>
          </div>
          <p className="text-xs text-stone-300">
            Dominant Portfolio Risk Channel: <strong className="text-white">{cs.dominantRiskDriver}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRefreshExogenous && (
            <button
              type="button"
              onClick={onRefreshExogenous}
              disabled={isRefreshingExogenous}
              className="px-2.5 py-1.5 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-stone-200 text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingExogenous ? 'animate-spin text-sky-400' : ''}`} />
              <span>Sync Nepal Feeds</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onRunClimateStress(cs.recommendedStressPresetId)}
            className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-black font-mono font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Stress Test Climate Scenario</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4 Institutional Climate KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">Climate Risk Grade</div>
          <div className={`mt-1 text-lg font-mono font-semibold tabular-nums ${gradeColor(cs.overallClimateRiskGrade)}`}>
            {cs.overallClimateRiskGrade}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-400 tabular-nums">
            Physical {cs.portfolioPhysicalRiskScore}/100 · Policy {cs.portfolioTransitionRiskScore}/100
          </div>
        </div>

        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">Climate &amp; Hazard Value-at-Risk</div>
          <div className="mt-1 text-lg font-mono font-semibold text-rose-400 tabular-nums">
            -{cs.climateVarAtRiskPct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-400 tabular-nums">
            Est. {formatNprCompact(-cs.climateVarAtRiskNpr)} adverse exposure
          </div>
        </div>

        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">Hydrology-Sensitive Weight</div>
          <div className="mt-1 text-lg font-mono font-semibold text-sky-300 tabular-nums">
            {cs.hydrologyExposedWeightPct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-400 tabular-nums">
            Basin Vulnerability {cs.portfolioHydrologyRiskScore}/100
          </div>
        </div>

        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5">
          <div className="text-[11px] font-mono text-stone-400">Disaster &amp; Rate Sensitivity</div>
          <div className="mt-1 text-lg font-mono font-semibold text-amber-300 tabular-nums">
            {cs.portfolioDisasterRiskScore}/100
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-stone-400 tabular-nums">
            Ins. {cs.insuranceClaimExposedWeightPct.toFixed(0)}% · Rate {cs.rateTransitionExposedWeightPct.toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Live Nepal River Basin Hydrology & Disaster Monitor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 bg-stone-900/70 border border-stone-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-800">
            <div className="flex items-center gap-2">
              <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
              <h3 className="text-sm font-semibold text-white">
                Nepal River Basin Hydrology &amp; Precipitation Monitor
              </h3>
            </div>
            <span className="text-[11px] font-mono text-stone-400">Open-Meteo + GloFAS</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {cs.activeBasinAlerts.map((basin) => {
              const status = basinRegimeLabel(basin.hydrologyRegime);
              return (
                <div
                  key={basin.basinId}
                  className="bg-stone-950/75 border border-stone-800 rounded-md p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{basin.basinName}</div>
                      <div className="text-[10px] font-mono text-stone-400">{basin.regionLabel}</div>
                    </div>
                    <span className={`text-[10px] font-mono font-semibold whitespace-nowrap shrink-0 ${status.tone}`}>
                      {status.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-stone-300 tabular-nums">
                    <span>
                      Flow <strong className="text-white">{basin.riverDischargeM3s}</strong> m³/s
                    </span>
                    <span className="text-stone-600" aria-hidden="true">·</span>
                    <span className={basin.dischargeAnomalyPct < -15 ? 'text-amber-300' : basin.dischargeAnomalyPct > 35 ? 'text-rose-400' : 'text-emerald-400'}>
                      {basin.dischargeAnomalyPct >= 0 ? '+' : ''}{basin.dischargeAnomalyPct}% vs 30D
                    </span>
                    <span className="text-stone-600" aria-hidden="true">·</span>
                    <span>{basin.rain7dForecastMm}mm 7D rain</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {basin.representativeSymbols.slice(0, 4).map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => onInspectTicker(sym)}
                        className="px-1.5 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-800 text-[10px] font-mono text-sky-300 cursor-pointer"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Active Hazard & Macro Calendar Events */}
        <div className="xl:col-span-5 bg-stone-900/70 border border-stone-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-800">
            <div className="flex items-center gap-2">
              <Mountain className="w-4 h-4 text-amber-400 shrink-0" />
              <h3 className="text-sm font-semibold text-white">Active Nepal Hazards &amp; Macro Drivers</h3>
            </div>
            <span className="text-[11px] font-mono text-stone-400">{cs.activeWorldEvents.length} tracked</span>
          </div>

          <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
            {cs.activeWorldEvents.map((ev) => (
              <div
                key={ev.id}
                className="bg-stone-950/70 border border-stone-800/90 rounded-md p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="text-stone-400 truncate">
                    {ev.sourceName} · {ev.effectiveWindow}
                  </span>
                  <span
                    className={`font-semibold whitespace-nowrap shrink-0 ${
                      ev.directionImpact === 'ADVERSE'
                        ? 'text-rose-400'
                        : ev.directionImpact === 'FAVORABLE'
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {ev.severity}
                  </span>
                </div>
                <div className="text-xs font-semibold text-white leading-snug">{ev.title}</div>
                <p className="text-[11px] text-stone-300 leading-relaxed">{ev.plainSummary}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-mono text-stone-400">
                  <span className="text-sky-300 tabular-nums">{ev.metricValue}</span>
                  <div className="flex items-center gap-1">
                    {ev.affectedSymbols.slice(0, 3).map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => onInspectTicker(sym)}
                        className="px-1.5 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-200 cursor-pointer"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Common Data Language Per-Asset Climate & Policy Attribution Table */}
      <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-semibold text-white">
              Unified Common Data Language — Holding Climate &amp; Policy Attribution
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRunClimateStress('SEVERE_MONSOON_FLOOD')}
              className="px-2.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-[11px] font-mono text-rose-300 cursor-pointer"
            >
              Simulate Monsoon Flood
            </button>
            <button
              type="button"
              onClick={() => onRunClimateStress('DRY_HYDROLOGY_DROUGHT')}
              className="px-2.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-[11px] font-mono text-amber-300 cursor-pointer"
            >
              Simulate Dry Drought
            </button>
            <button
              type="button"
              onClick={() => onRunClimateStress('SEISMIC_INFRASTRUCTURE_SHOCK')}
              className="px-2.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-[11px] font-mono text-sky-300 cursor-pointer"
            >
              Simulate Seismic Shock
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-stone-800 text-[11px] text-stone-400">
                <th className="py-2 pr-3 font-medium">Ticker / Sector</th>
                <th className="py-2 px-2 text-right font-medium">Weight</th>
                <th className="py-2 px-2 text-right font-medium">Beta</th>
                <th className="py-2 px-2 text-right font-medium">Physical Climate</th>
                <th className="py-2 px-2 text-right font-medium">Hydrology</th>
                <th className="py-2 px-2 text-right font-medium">Rate / Policy</th>
                <th className="py-2 px-2 text-right font-medium">Climate Shock Est.</th>
                <th className="py-2 px-2 text-right font-medium">Exit Days</th>
                <th className="py-2 pl-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {commonData.assets.map((asset) => (
                <tr key={asset.symbol} className="hover:bg-stone-950/60 transition-colors">
                  <td className="py-2 pr-3">
                    <div className="font-semibold text-white">{asset.symbol}</div>
                    <div className="text-[10px] text-stone-400 truncate max-w-[180px]">{asset.sector}</div>
                  </td>
                  <td className="py-2 px-2 text-right text-stone-200">{asset.weightPct.toFixed(1)}%</td>
                  <td className="py-2 px-2 text-right text-stone-300">{asset.betaToNepse.toFixed(2)}</td>
                  <td
                    className={`py-2 px-2 text-right font-semibold ${
                      asset.physicalClimateRiskScore >= 65
                        ? 'text-rose-400'
                        : asset.physicalClimateRiskScore >= 45
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                    }`}
                  >
                    {asset.physicalClimateRiskScore}/100
                  </td>
                  <td className="py-2 px-2 text-right text-sky-300">{asset.hydrologyVulnerabilityScore}/100</td>
                  <td className="py-2 px-2 text-right text-amber-300">{asset.transitionPolicyRiskScore}/100</td>
                  <td className="py-2 px-2 text-right text-rose-400">
                    {asset.estimatedClimateStressLossPct.toFixed(1)}%
                  </td>
                  <td className="py-2 px-2 text-right text-stone-300">{asset.daysToLiquidate.toFixed(1)}d</td>
                  <td className="py-2 pl-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onInspectTicker(asset.symbol)}
                        title={`Inspect ${asset.symbol}`}
                        className="p-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-sky-300 cursor-pointer"
                      >
                        <Activity className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenChart(asset.symbol)}
                        title={`Open ${asset.symbol} chart`}
                        className="p-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-stone-300 cursor-pointer"
                      >
                        <CandlestickChart className="w-3 h-3" />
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
  );
};
