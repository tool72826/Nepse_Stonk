import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Plus,
  Trash2,
  Cloud,
  Globe,
  Edit3,
  Check
} from 'lucide-react';
import type { NepseStock } from '../../data/nepseData';
import type {
  ContagionGraphPayload,
  DeepDiveContent,
  FactorRiskDecompositionPayload,
  IntelligencePortfolioInput,
  MarketGuideAnswerPayload,
  PreTradeComplianceResult,
  ProcessedMarketBriefingPayload,
  RiskMandatePolicy,
  StressScenarioPresetId,
  StressSimulationResult
} from '../../types/intelligenceCore';
import {
  askMarketGuide,
  buildWatchlistPortfolioInput,
  checkPreTradeCompliance,
  computePortfolioRisk,
  fetchContagionGraph,
  fetchProcessedMarketBriefing,
  formatNprCompact,
  loadDematPortfolioInput,
  loadRiskMandateLocal,
  loadSavedCustomPortfolio,
  runStressSimulation,
  saveCustomPortfolioLocal,
  saveRiskMandateLocal,
  triggerDataFinderSweep
} from '../../services/intelligenceCoreService';
import {
  auth,
  loadIntelligencePortfoliosFromCloud,
  loadRiskMandateFromCloud,
  saveIntelligencePortfolioToCloud,
  saveRiskMandateToCloud,
  signInWithGoogleWorkspace,
  subscribeAuthUser,
  syncVerifiedMarketBriefingsToCloud
} from '../../lib/firebase';
import { MarketBriefingsPanel } from './MarketBriefingsPanel';
import { RiskFactorMatrixPanel } from './RiskFactorMatrixPanel';
import { StressMonteCarloPanel } from './StressMonteCarloPanel';
import { PreTradeCompliancePanel } from './PreTradeCompliancePanel';
import { ContagionBrainPanel } from './ContagionBrainPanel';
import { GuidedDeepDiveDrawer } from './GuidedDeepDiveDrawer';

interface Props {
  stocks: NepseStock[];
  watchlistSymbols: string[];
  onInspectTicker: (symbol: string) => void;
  onOpenChart: (symbol: string) => void;
  onOpenBroker: (brokerNo: number) => void;
  onOpenRiskOs?: () => void;
}

type PulseSubTab = 'briefings' | 'risk' | 'stress' | 'compliance' | 'connections';
type PortfolioSourceMode = 'DEMAT' | 'WATCHLIST' | 'CUSTOM';

export const IntelligenceCoreWorkspace: React.FC<Props> = ({
  stocks,
  watchlistSymbols,
  onInspectTicker,
  onOpenChart,
  onOpenBroker,
  onOpenRiskOs
}) => {
  const [activeTab, setActiveTab] = useState<PulseSubTab>('briefings');

  // Market Pulse & Verified Data Finder state
  const [briefing, setBriefing] = useState<ProcessedMarketBriefingPayload | null>(null);
  const [isLoadingBriefing, setIsLoadingBriefing] = useState(false);
  const [isSweepingWeb, setIsSweepingWeb] = useState(false);
  const [sweepNotice, setSweepNotice] = useState<string | null>(null);
  const [activeDeepDive, setActiveDeepDive] = useState<DeepDiveContent | null>(null);

  // Portfolio context state
  const [portfolioMode, setPortfolioMode] = useState<PortfolioSourceMode>('DEMAT');
  const [customPortfolio, setCustomPortfolio] = useState<IntelligencePortfolioInput>(() =>
    loadSavedCustomPortfolio(stocks)
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [newSymbol, setNewSymbol] = useState(() => stocks[0]?.symbol || 'NABIL');
  const [newShares, setNewShares] = useState(100);
  const [newAvgCost, setNewAvgCost] = useState<string>('');

  // Cloud Auth & Persistence state
  const [signedInVerified, setSignedInVerified] = useState<boolean>(() =>
    Boolean(auth.currentUser?.emailVerified)
  );
  const [cloudPortfolios, setCloudPortfolios] = useState<IntelligencePortfolioInput[]>([]);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);

  useEffect(() => {
    return subscribeAuthUser((user) => {
      setSignedInVerified(Boolean(user?.emailVerified));
    });
  }, []);

  useEffect(() => {
    if (!signedInVerified) {
      setCloudPortfolios([]);
      return;
    }
    void (async () => {
      try {
        const [savedList, savedMandate] = await Promise.all([
          loadIntelligencePortfoliosFromCloud(),
          loadRiskMandateFromCloud()
        ]);
        if (savedList.length > 0) setCloudPortfolios(savedList);
        if (savedMandate) {
          setMandate(savedMandate);
          saveRiskMandateLocal(savedMandate);
        }
      } catch {
        // non-blocking cloud read
      }
    })();
  }, [signedInVerified]);

  const dematPortfolio = useMemo(() => loadDematPortfolioInput(stocks), [stocks]);
  const watchlistPortfolio = useMemo(
    () => buildWatchlistPortfolioInput(watchlistSymbols, stocks, 1_000_000),
    [watchlistSymbols, stocks]
  );

  const activePortfolio: IntelligencePortfolioInput = useMemo(() => {
    if (portfolioMode === 'DEMAT') return dematPortfolio;
    if (portfolioMode === 'WATCHLIST') return watchlistPortfolio;
    return customPortfolio;
  }, [portfolioMode, dematPortfolio, watchlistPortfolio, customPortfolio]);

  // Portfolio Checkup state
  const [riskPayload, setRiskPayload] = useState<FactorRiskDecompositionPayload | null>(null);
  const [isLoadingRisk, setIsLoadingRisk] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);

  // Stress Lab state
  const [presetId, setPresetId] = useState<StressScenarioPresetId>('NRB_RATE_HIKE_150BPS');
  const [horizonDays, setHorizonDays] = useState(20);
  const [pathsCount, setPathsCount] = useState(1200);
  const [customMarketShockPct, setCustomMarketShockPct] = useState(-12);
  const [customRateShockBps, setCustomRateShockBps] = useState(150);
  const [customLiquidityFreezePct, setCustomLiquidityFreezePct] = useState(40);
  const [stressResult, setStressResult] = useState<StressSimulationResult | null>(null);
  const [isLoadingStress, setIsLoadingStress] = useState(false);
  const [stressError, setStressError] = useState<string | null>(null);

  // Order Safety Check state
  const [mandate, setMandate] = useState<RiskMandatePolicy>(() => loadRiskMandateLocal());
  const [orderSymbol, setOrderSymbol] = useState(() => stocks[0]?.symbol || 'NABIL');
  const [orderSide, setOrderSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderQuantity, setOrderQuantity] = useState(250);
  const [orderLimitPrice, setOrderLimitPrice] = useState('');
  const [cgtHorizon, setCgtHorizon] = useState<'SHORT_TERM' | 'LONG_TERM'>('SHORT_TERM');
  const [complianceResult, setComplianceResult] = useState<PreTradeComplianceResult | null>(null);
  const [isLoadingCompliance, setIsLoadingCompliance] = useState(false);
  const [complianceError, setComplianceError] = useState<string | null>(null);
  const [isSavingMandateCloud, setIsSavingMandateCloud] = useState(false);

  // Stock Connections & Market Guide state
  const [focusSymbol, setFocusSymbol] = useState('');
  const [contagionGraph, setContagionGraph] = useState<ContagionGraphPayload | null>(null);
  const [isLoadingGraph, setIsLoadingGraph] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [guideResult, setGuideResult] = useState<MarketGuideAnswerPayload | null>(null);
  const [isLoadingGuide, setIsLoadingGuide] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);

  useEffect(() => {
    if (stocks.length > 0 && !stocks.some((s) => s.symbol === orderSymbol)) {
      setOrderSymbol(stocks[0].symbol);
    }
    if (stocks.length > 0 && !stocks.some((s) => s.symbol === newSymbol)) {
      setNewSymbol(stocks[0].symbol);
    }
  }, [stocks, orderSymbol, newSymbol]);

  const loadProcessedBriefing = useCallback(async () => {
    setIsLoadingBriefing(true);
    try {
      const payload = await fetchProcessedMarketBriefing({
        portfolio: activePortfolio,
        focusSymbol: focusSymbol || undefined,
        horizon: '5D'
      });
      setBriefing(payload);
      if (auth.currentUser?.emailVerified && payload.discoveries?.length > 0) {
        void syncVerifiedMarketBriefingsToCloud(payload.discoveries).catch(() => {});
      }
    } catch {
      // handled cleanly by fallback UI
    } finally {
      setIsLoadingBriefing(false);
    }
  }, [activePortfolio, focusSymbol]);

  useEffect(() => {
    void loadProcessedBriefing();
  }, [loadProcessedBriefing]);

  const handleRunWebSweep = async (query?: string) => {
    setIsSweepingWeb(true);
    setSweepNotice(null);
    try {
      const sweepRes = await triggerDataFinderSweep({
        query: query || undefined,
        includeWebSearch: true
      });
      const updated = await fetchProcessedMarketBriefing({
        portfolio: activePortfolio,
        focusSymbol: focusSymbol || undefined,
        horizon: '5D'
      });
      setBriefing(updated);
      setSweepNotice(sweepRes.summary.lastSweepNote);
      if (auth.currentUser?.emailVerified && updated.discoveries?.length > 0) {
        void syncVerifiedMarketBriefingsToCloud(updated.discoveries).catch(() => {});
      }
    } catch (e: any) {
      setSweepNotice(e?.message || 'Unable to reach live web sources right now.');
    } finally {
      setIsSweepingWeb(false);
    }
  };

  const refreshRisk = useCallback(async () => {
    if (activePortfolio.positions.length === 0) return;
    setIsLoadingRisk(true);
    setRiskError(null);
    try {
      const res = await computePortfolioRisk(activePortfolio);
      setRiskPayload(res);
    } catch (e: any) {
      setRiskError(e?.message || 'Failed to compute portfolio checkup.');
    } finally {
      setIsLoadingRisk(false);
    }
  }, [activePortfolio]);

  const handleRunStress = useCallback(async () => {
    if (activePortfolio.positions.length === 0) return;
    setIsLoadingStress(true);
    setStressError(null);
    try {
      const res = await runStressSimulation({
        portfolio: activePortfolio,
        presetId,
        horizonDays,
        pathsCount,
        customMarketShockPct,
        customRateShockBps,
        customLiquidityFreezePct
      });
      setStressResult(res);
    } catch (e: any) {
      setStressError(e?.message || 'Stress simulation failed.');
    } finally {
      setIsLoadingStress(false);
    }
  }, [
    activePortfolio,
    presetId,
    horizonDays,
    pathsCount,
    customMarketShockPct,
    customRateShockBps,
    customLiquidityFreezePct
  ]);

  const handleRunPreTrade = useCallback(async () => {
    if (!orderSymbol) return;
    setIsLoadingCompliance(true);
    setComplianceError(null);
    try {
      const parsedLimit = Number(orderLimitPrice);
      const res = await checkPreTradeCompliance({
        portfolio: activePortfolio,
        mandate,
        order: {
          symbol: orderSymbol,
          side: orderSide,
          quantity: orderQuantity,
          limitPrice: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : undefined,
          cgtHorizon
        }
      });
      setComplianceResult(res);
    } catch (e: any) {
      setComplianceError(e?.message || 'Order safety check failed.');
    } finally {
      setIsLoadingCompliance(false);
    }
  }, [activePortfolio, mandate, orderSymbol, orderSide, orderQuantity, orderLimitPrice, cgtHorizon]);

  const refreshConnectionsGraph = useCallback(async () => {
    if (activePortfolio.positions.length === 0) return;
    setIsLoadingGraph(true);
    setGraphError(null);
    try {
      const res = await fetchContagionGraph(activePortfolio, focusSymbol || undefined);
      setContagionGraph(res);
    } catch (e: any) {
      setGraphError(e?.message || 'Failed to map stock connections.');
    } finally {
      setIsLoadingGraph(false);
    }
  }, [activePortfolio, focusSymbol]);

  const handleAskMarketGuide = async (query: string) => {
    setIsLoadingGuide(true);
    setGuideError(null);
    try {
      const res = await askMarketGuide({
        query,
        portfolio: activePortfolio,
        focusSymbol: focusSymbol || undefined
      });
      setGuideResult(res);
    } catch (e: any) {
      setGuideError(e?.message || 'Market Guide could not answer right now.');
    } finally {
      setIsLoadingGuide(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'risk') {
      void refreshRisk();
    } else if (activeTab === 'stress' && !stressResult) {
      void handleRunStress();
    } else if (activeTab === 'compliance' && !complianceResult) {
      void handleRunPreTrade();
    } else if (activeTab === 'connections') {
      void refreshConnectionsGraph();
    }
  }, [
    activeTab,
    refreshRisk,
    refreshConnectionsGraph,
    stressResult,
    complianceResult,
    handleRunStress,
    handleRunPreTrade
  ]);

  const updateCustomPortfolio = (next: IntelligencePortfolioInput) => {
    setCustomPortfolio(next);
    saveCustomPortfolioLocal(next);
  };

  const handleAddCustomPosition = () => {
    const sym = newSymbol.trim().toUpperCase();
    const stk = stocks.find((s) => s.symbol === sym);
    if (!stk || newShares <= 0) return;
    const cost = Number(newAvgCost) > 0 ? Number(newAvgCost) : stk.ltp;

    const existing = customPortfolio.positions.find((p) => p.symbol === sym);
    const nextPositions = existing
      ? customPortfolio.positions.map((p) =>
          p.symbol === sym
            ? { ...p, shares: p.shares + newShares, avgCostNpr: Math.round(cost * 100) / 100 }
            : p
        )
      : [
          ...customPortfolio.positions,
          { symbol: sym, shares: Math.round(newShares), avgCostNpr: Math.round(cost * 100) / 100 }
        ];

    updateCustomPortfolio({
      ...customPortfolio,
      source: 'CUSTOM',
      positions: nextPositions
    });
    setPortfolioMode('CUSTOM');
    setNewAvgCost('');
  };

  const handleRemoveCustomPosition = (sym: string) => {
    updateCustomPortfolio({
      ...customPortfolio,
      positions: customPortfolio.positions.filter((p) => p.symbol !== sym)
    });
  };

  const handleCloudSync = async () => {
    setCloudNotice(null);
    setIsSyncingCloud(true);
    try {
      if (!auth.currentUser?.emailVerified) {
        const user = await signInWithGoogleWorkspace();
        if (!user?.emailVerified) {
          setCloudNotice('Verified Google sign-in required for cloud portfolio sync.');
          return;
        }
      }
      await saveIntelligencePortfolioToCloud(activePortfolio);
      const updated = await loadIntelligencePortfoliosFromCloud();
      setCloudPortfolios(updated);
      setCloudNotice(`Saved "${activePortfolio.name}" to cloud workspace.`);
    } catch (e: any) {
      setCloudNotice(e?.message || 'Cloud sync failed.');
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleSaveMandateCloud = async () => {
    setIsSavingMandateCloud(true);
    try {
      await saveRiskMandateToCloud(mandate);
      setCloudNotice('Safety guardrails synced to cloud.');
    } finally {
      setIsSavingMandateCloud(false);
    }
  };

  const portfolioApproxNav = useMemo(() => {
    let nav = activePortfolio.cashNpr;
    for (const pos of activePortfolio.positions) {
      const stk = stocks.find((s) => s.symbol === pos.symbol);
      nav += pos.shares * (stk?.ltp || pos.avgCostNpr || 0);
    }
    return nav;
  }, [activePortfolio, stocks]);

  const subTabs: Array<{ id: PulseSubTab; label: string }> = [
    { id: 'briefings', label: '01. Market Briefings' },
    { id: 'risk', label: '02. Portfolio Checkup' },
    { id: 'stress', label: '03. Stress Lab' },
    { id: 'compliance', label: '04. Order Safety Check' },
    { id: 'connections', label: '05. Stock Connections' }
  ];

  return (
    <div className="space-y-4 pb-10">
      {/* Top Market Pulse Header (Processed Insights Only) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-3">
        <div>
          <h1 className="text-base font-display font-bold text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400" />
            <span>NEPSE Market Pulse &amp; Guided Deep-Dives</span>
          </h1>
          <p className="text-xs font-mono text-stone-400 mt-0.5">
            Verified capital market updates, plain-English stock connections &amp; portfolio stress tools
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono text-stone-300 flex-wrap">
          {briefing && (
            <>
              <span className="text-sky-300 font-semibold">{briefing.marketDirectionLabel}</span>
              <span className="text-stone-600">·</span>
              <span>As of {briefing.asOfDate}</span>
            </>
          )}
          <button
            type="button"
            onClick={() => void handleRunWebSweep()}
            disabled={isSweepingWeb}
            className="px-2.5 py-1 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className={`w-3.5 h-3.5 ${isSweepingWeb ? 'animate-spin' : ''}`} />
            <span>{isSweepingWeb ? 'Scanning Web...' : 'Scan Web for Updates'}</span>
          </button>
        </div>
      </div>

      {/* Portfolio Context & Builder Bar */}
      <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-stone-400 mr-1">Active Portfolio:</span>
            {(
              [
                { id: 'DEMAT', label: `TMS DEMAT (${dematPortfolio.positions.length})` },
                { id: 'WATCHLIST', label: `Watchlist (${watchlistPortfolio.positions.length})` },
                { id: 'CUSTOM', label: `Custom Book (${customPortfolio.positions.length})` }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPortfolioMode(opt.id)}
                className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  portfolioMode === opt.id
                    ? 'bg-sky-500/20 border border-sky-500/60 text-sky-300 font-semibold'
                    : 'bg-stone-950 border border-stone-800 text-stone-400 hover:text-stone-200'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {cloudPortfolios.length > 0 && (
              <select
                aria-label="Load saved cloud portfolio"
                value=""
                onChange={(e) => {
                  const chosen = cloudPortfolios.find((c) => c.id === e.target.value);
                  if (chosen) {
                    updateCustomPortfolio({ ...chosen, source: 'CUSTOM' });
                    setPortfolioMode('CUSTOM');
                  }
                }}
                className="bg-stone-950 border border-stone-800 rounded px-2 py-1 text-xs font-mono text-stone-300 outline-none"
              >
                <option value="">Load Cloud Book...</option>
                {cloudPortfolios.map((cp) => (
                  <option key={cp.id} value={cp.id}>
                    {cp.name} ({cp.positions.length})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap text-xs font-mono">
            <span className="text-stone-300 tabular-nums">
              Est. NAV <strong className="text-white">{formatNprCompact(portfolioApproxNav)}</strong> · Cash{' '}
              <span className="text-stone-400">{formatNprCompact(activePortfolio.cashNpr)}</span>
            </span>

            <button
              type="button"
              onClick={() => {
                setPortfolioMode('CUSTOM');
                setEditorOpen((v) => !v);
              }}
              className="px-2.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-stone-200 inline-flex items-center gap-1 cursor-pointer"
            >
              {editorOpen ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Edit3 className="w-3.5 h-3.5 text-sky-400" />}
              <span>{editorOpen ? 'Done Editing' : 'Edit Custom Book'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCloudSync()}
              disabled={isSyncingCloud}
              className="px-2.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-sky-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>{isSyncingCloud ? 'Syncing...' : signedInVerified ? 'Save Book' : 'Cloud Sync'}</span>
            </button>
          </div>
        </div>

        {cloudNotice && <div className="text-[11px] font-mono text-sky-300">{cloudNotice}</div>}

        {/* Inline Custom Book Editor */}
        {editorOpen && portfolioMode === 'CUSTOM' && (
          <div className="pt-3 border-t border-stone-800 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs items-end">
              <div>
                <label className="block text-[11px] font-mono text-stone-400 mb-1">Book Name</label>
                <input
                  type="text"
                  value={customPortfolio.name}
                  onChange={(e) =>
                    updateCustomPortfolio({ ...customPortfolio, name: e.target.value })
                  }
                  className="w-full bg-stone-950 border border-stone-800 rounded px-2.5 py-1.5 font-mono text-white outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-stone-400 mb-1">Cash Reserve (NPR)</label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={customPortfolio.cashNpr}
                  onChange={(e) =>
                    updateCustomPortfolio({
                      ...customPortfolio,
                      cashNpr: Math.max(0, Number(e.target.value) || 0)
                    })
                  }
                  className="w-full bg-stone-950 border border-stone-800 rounded px-2.5 py-1.5 font-mono text-white outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-stone-400 mb-1">Add Symbol</label>
                <select
                  value={newSymbol}
                  onChange={(e) => setNewSymbol(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-800 rounded px-2.5 py-1.5 font-mono text-white outline-none focus:border-sky-500"
                >
                  {stocks.slice(0, 120).map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} (रू {s.ltp.toFixed(1)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] font-mono text-stone-400 mb-1">Shares</label>
                  <input
                    type="number"
                    min={10}
                    step={10}
                    value={newShares}
                    onChange={(e) => setNewShares(Math.max(10, Number(e.target.value) || 10))}
                    className="w-full bg-stone-950 border border-stone-800 rounded px-2 py-1.5 font-mono text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-stone-400 mb-1">Avg Cost</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="LTP"
                    value={newAvgCost}
                    onChange={(e) => setNewAvgCost(e.target.value)}
                    className="w-full bg-stone-950 border border-stone-800 rounded px-2 py-1.5 font-mono text-white placeholder-stone-500 outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddCustomPosition}
                className="py-1.5 px-3 rounded bg-sky-500 hover:bg-sky-400 text-black font-mono font-semibold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Position</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {customPortfolio.positions.map((pos) => (
                <div
                  key={pos.symbol}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-stone-950 border border-stone-800 text-xs font-mono text-stone-200"
                >
                  <span className="font-semibold text-white">{pos.symbol}</span>
                  <span className="text-stone-400 tabular-nums">
                    {pos.shares.toLocaleString()} @ {pos.avgCostNpr.toFixed(1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomPosition(pos.symbol)}
                    aria-label={`Remove ${pos.symbol}`}
                    className="text-stone-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5 Sub-Workspace Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-stone-800 pb-2">
        {subTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                active
                  ? 'bg-sky-500/15 border-sky-500/50 text-sky-300 font-semibold'
                  : 'bg-stone-900/50 border-stone-800 text-stone-400 hover:text-stone-100 hover:border-stone-700'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Sub-Workspace Content */}
      {activeTab === 'briefings' && (
        <MarketBriefingsPanel
          briefing={briefing}
          isLoading={isLoadingBriefing}
          isSweeping={isSweepingWeb}
          sweepNotice={sweepNotice}
          onRunWebSweep={(q) => void handleRunWebSweep(q)}
          onInspectTicker={onInspectTicker}
          onOpenChart={onOpenChart}
          onOpenBroker={onOpenBroker}
          onOpenDeepDive={(dd) => setActiveDeepDive(dd)}
        />
      )}

      {activeTab === 'risk' && (
        <RiskFactorMatrixPanel
          risk={riskPayload}
          isLoading={isLoadingRisk}
          error={riskError}
          onRefreshRisk={() => void refreshRisk()}
          onInspectTicker={onInspectTicker}
          onOpenChart={onOpenChart}
        />
      )}

      {activeTab === 'stress' && (
        <StressMonteCarloPanel
          presetId={presetId}
          onChangePreset={setPresetId}
          horizonDays={horizonDays}
          onChangeHorizonDays={setHorizonDays}
          pathsCount={pathsCount}
          onChangePathsCount={setPathsCount}
          customMarketShockPct={customMarketShockPct}
          onChangeCustomMarketShockPct={setCustomMarketShockPct}
          customRateShockBps={customRateShockBps}
          onChangeCustomRateShockBps={setCustomRateShockBps}
          customLiquidityFreezePct={customLiquidityFreezePct}
          onChangeCustomLiquidityFreezePct={setCustomLiquidityFreezePct}
          result={stressResult}
          isLoading={isLoadingStress}
          error={stressError}
          onRunSimulation={() => void handleRunStress()}
          onInspectTicker={onInspectTicker}
        />
      )}

      {activeTab === 'compliance' && (
        <PreTradeCompliancePanel
          stocks={stocks}
          mandate={mandate}
          onUpdateMandate={(next) => {
            setMandate(next);
            saveRiskMandateLocal(next);
          }}
          onSaveMandateCloud={() => void handleSaveMandateCloud()}
          isCloudSignedIn={signedInVerified}
          isSavingMandateCloud={isSavingMandateCloud}
          orderSymbol={orderSymbol}
          onChangeOrderSymbol={setOrderSymbol}
          orderSide={orderSide}
          onChangeOrderSide={setOrderSide}
          orderQuantity={orderQuantity}
          onChangeOrderQuantity={setOrderQuantity}
          orderLimitPrice={orderLimitPrice}
          onChangeOrderLimitPrice={setOrderLimitPrice}
          cgtHorizon={cgtHorizon}
          onChangeCgtHorizon={setCgtHorizon}
          result={complianceResult}
          isLoading={isLoadingCompliance}
          error={complianceError}
          onRunCheck={() => void handleRunPreTrade()}
        />
      )}

      {activeTab === 'connections' && (
        <ContagionBrainPanel
          graph={contagionGraph}
          connections={briefing?.connections || []}
          isLoadingGraph={isLoadingGraph}
          graphError={graphError}
          focusSymbol={focusSymbol}
          onChangeFocusSymbol={setFocusSymbol}
          onReloadGraph={() => void refreshConnectionsGraph()}
          guideResult={guideResult}
          isLoadingGuide={isLoadingGuide}
          guideError={guideError}
          onAskGuide={(q) => void handleAskMarketGuide(q)}
          onInspectTicker={onInspectTicker}
          onOpenBroker={onOpenBroker}
          onOpenDeepDive={(dd) => setActiveDeepDive(dd)}
        />
      )}

      {/* Guided Deep-Dive Slide-Over Drawer */}
      <GuidedDeepDiveDrawer
        deepDive={activeDeepDive}
        onClose={() => setActiveDeepDive(null)}
        onInspectTicker={onInspectTicker}
        onOpenChart={onOpenChart}
        onOpenRiskOs={onOpenRiskOs}
      />
    </div>
  );
};
