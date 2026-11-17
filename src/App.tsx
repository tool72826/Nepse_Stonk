import React, { useState, useRef, useEffect, useMemo } from 'react';
import { NepseXrBlocksScene } from './components/xr/NepseXrBlocksScene';
import { BottomControlDock } from './components/xr/BottomControlDock';
import { TopMarketBar } from './components/xr/TopMarketBar';
import { StockDetailDrawer } from './components/xr/StockDetailDrawer';
import { LandingView } from './LandingView';
import ReportTemplate from './ReportTemplate';
import { AgentTimeline, TimelineEvent } from './components/AgentTimeline';
import { NepseStock, MarketSummary } from './data/nepseData';
import { useMarketSnapshot } from './services/marketDataService';
import { LayoutMode, MetricMode } from './components/xr/layoutCalculator';
import { Loader2, ArrowLeft, Info, Sparkles, RefreshCw } from 'lucide-react';
import { spatialAudio } from './utils/spatialAudio';
import { CentralBrainGraph } from './components/brain/CentralBrainGraph';
import { CentralBrainQueryModal } from './components/brain/CentralBrainQueryModal';
import { NepseTerminalView } from './components/terminal/NepseTerminalView';
import { BrokerFloorSheetRadar } from './components/institutional/BrokerFloorSheetRadar';
import { MacroStressTestModal } from './components/institutional/MacroStressTestModal';
import { RegulatoryRadarModal } from './components/institutional/RegulatoryRadarModal';
import { ExecutionSandboxModal } from './components/institutional/ExecutionSandboxModal';
import { MarketAlertsModal } from './components/xr/MarketAlertsModal';
import {
  ReportData,
  DocumentFinding,
  DeepInsight,
  synthesizeReportForStock,
  synthesizeReportForSymbol
} from './services/reportSynthesisService';
import { auth, syncWatchlistToCloud } from './lib/firebase';

export type { ReportData, DocumentFinding, DeepInsight };

export default function App() {
  // Centralized NEPSE Market Snapshot Service State
  const {
    snapshot,
    stocks: activeSnapshotStocks,
    marketSummary: activeMarketSummary,
    asOfDate,
    fullDate,
    snapshotsCatalog,
    macroRegulatory,
    selectSnapshot,
    syncNow,
    syncStatus,
    isLoading,
    errorMessage,
    isCurrentSession
  } = useMarketSnapshot();

  const [stocks, setStocks] = useState<NepseStock[]>(activeSnapshotStocks);
  const [marketSummary, setMarketSummary] = useState<MarketSummary>(activeMarketSummary);
  const [selectedStock, setSelectedStock] = useState<NepseStock | null>(null);
  const [tickerQuery, setTickerQuery] = useState('');

  // Sync state whenever active snapshot changes
  useEffect(() => {
    setStocks(activeSnapshotStocks);
    setMarketSummary(activeMarketSummary);
  }, [activeSnapshotStocks, activeMarketSummary]);

  // 3D Scene Controls State
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('sector_city');
  const [metricMode, setMetricMode] = useState<MetricMode>('market_cap');
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const [explodedView, setExplodedView] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<'iso' | 'top' | 'eye' | 'drone'>('iso');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [xrStereoMode, setXrStereoMode] = useState(false);
  const [visualTheme, setVisualTheme] = useState<'cyber' | 'himalayan'>('cyber');
  const [volatilityHeatmapOverlay, setVolatilityHeatmapOverlay] = useState(false);
  const [isXrFullscreen, setIsXrFullscreen] = useState(false);

  // View Navigation
  const [activeView, setActiveView] = useState<'terminal' | 'xr' | 'brain' | 'agent' | 'report'>('terminal');
  const [showGuide, setShowGuide] = useState(false);
  const [brainQueryModalOpen, setBrainQueryModalOpen] = useState(false);
  const [selectedGraphEntityId, setSelectedGraphEntityId] = useState<string | null>(null);

  // Institutional Suite Modals State
  const [brokerRadarOpen, setBrokerRadarOpen] = useState(false);
  const [marketAlertsOpen, setMarketAlertsOpen] = useState(false);
  const [macroStressModalOpen, setMacroStressModalOpen] = useState(false);
  const [regulatoryRadarOpen, setRegulatoryRadarOpen] = useState(false);
  const [executionSandboxOpen, setExecutionSandboxOpen] = useState(false);
  const [institutionalTargetSymbol, setInstitutionalTargetSymbol] = useState<string>('NABIL');

  const xrContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsXrFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isXrFullscreen && !document.fullscreenElement) {
        setIsXrFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isXrFullscreen]);

  const toggleXrFullscreen = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore native fullscreen exit failure
      }
      setIsXrFullscreen(false);
      return;
    }

    if (isXrFullscreen) {
      setIsXrFullscreen(false);
      return;
    }

    const target = xrContainerRef.current || document.documentElement;
    if (target?.requestFullscreen) {
      try {
        await target.requestFullscreen();
        setIsXrFullscreen(true);
        return;
      } catch {
        // iFrame/sandbox may block native Fullscreen API; fall back cleanly to maximized theater mode
      }
    }
    setIsXrFullscreen(true);
  };

  const marketAlertCount = useMemo(() => {
    const surgeCount = stocks.filter((s) => Math.abs(s.changePercent) >= 2.5).length;
    const noticeCount =
      (macroRegulatory?.exchangeNotices?.length || 0) +
      (macroRegulatory?.disclosures?.length || 0) +
      (macroRegulatory?.nrbDocuments?.length || 0);
    return surgeCount + Math.min(8, noticeCount);
  }, [stocks, macroRegulatory]);

  const lastUpdatedLabel = useMemo(() => {
    const ts = syncStatus.lastLiveTickAt || syncStatus.lastSyncedAt;
    if (!ts) return null;
    const parsed = new Date(ts);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
  }, [syncStatus.lastLiveTickAt, syncStatus.lastSyncedAt]);

  // Persisted Selected Tickers Watchlist
  const [watchlistSymbols, setWatchlistSymbols] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('nepse_stonk_watchlist_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
        }
      }
    } catch {
      // ignore localStorage read errors
    }
    return ['NABIL', 'UPPER', 'SHIVM', 'CHCL'];
  });

  useEffect(() => {
    try {
      localStorage.setItem('nepse_stonk_watchlist_v1', JSON.stringify(watchlistSymbols));
    } catch {
      // ignore localStorage write errors
    }
    if (auth.currentUser?.emailVerified) {
      void syncWatchlistToCloud(watchlistSymbols);
    }
  }, [watchlistSymbols]);

  const toggleWatchlist = (symbol: string) => {
    const sym = symbol.trim().toUpperCase();
    if (!sym) return;
    setWatchlistSymbols((prev) =>
      prev.includes(sym) ? prev.filter((item) => item !== sym) : [sym, ...prev]
    );
  };

  const clearWatchlist = () => {
    setWatchlistSymbols([]);
  };

  // Agent State
  const [activeTicker, setActiveTicker] = useState('NABIL');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const eventIdRef = useRef(0);
  const [tokenCount, setTokenCount] = useState<number>(0);
  const [toolRuns, setToolRuns] = useState<number>(0);
  const [durationSecs, setDurationSecs] = useState<number>(0);
  const [startTime, setStartTime] = useState<number | null>(null);

  // Keep selectedStock updated when synchronized snapshot or date switches
  useEffect(() => {
    setSelectedStock((prev) => {
      if (!prev) return null;
      const latest = stocks.find((s) => s.symbol === prev.symbol);
      return latest || prev;
    });
  }, [stocks]);

  // Agent Duration Timer
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (running && startTime) {
      interval = setInterval(() => {
        setDurationSecs(Math.round((Date.now() - startTime) / 1000));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [running, startTime]);

  const pushEvent = (kind: TimelineEvent['kind'], label: string, detail?: string, toolName?: string, callId?: string) => {
    const now = Date.now();
    setEvents((prev) => {
      const newEvents = [...prev];
      if (newEvents.length > 0) {
        const lastIndex = newEvents.length - 1;
        if (!newEvents[lastIndex].endTime) {
          newEvents[lastIndex] = { ...newEvents[lastIndex], endTime: now };
        }
      }
      newEvents.push({ id: eventIdRef.current++, kind, label, detail, toolName, startTime: now, callId });
      return newEvents;
    });
  };

  const parseFinalText = (text: string) => {
    if (!text) return null;
    try {
      let foundData = null;
      const matches = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)\s*```/g)];
      for (let i = matches.length - 1; i >= 0; i--) {
        try {
          const parsed = JSON.parse(matches[i][1]);
          if (parsed && (parsed.verdict || parsed.findings || parsed.deep_insights)) {
            foundData = parsed;
            break;
          }
        } catch {
          // continue searching
        }
      }

      if (!foundData) {
        const firstBrace = text.indexOf('{');
        const lastBrace = text.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          try {
            const possibleJson = text.slice(firstBrace, lastBrace + 1);
            const parsed = JSON.parse(possibleJson);
            if (parsed && (parsed.verdict || parsed.findings || parsed.deep_insights)) {
              foundData = parsed;
            }
          } catch {
            const match = text.match(/\{\s*"verdict"[\s\S]*?\}\s*\}/);
            if (match) {
              try {
                const parsed = JSON.parse(match[0]);
                if (parsed && parsed.verdict) {
                  foundData = parsed;
                }
              } catch {
                // skip
              }
            }
          }
        }
      }
      return foundData;
    } catch {
      return null;
    }
  };

  // Generate synthesized NEPSE report strictly from real synchronized stock data
  const generateInstantNepseReport = (stock: NepseStock): ReportData => {
    return synthesizeReportForStock(stock, asOfDate);
  };

  const handleViewReport = (symbol: string) => {
    const sym = symbol.trim().toUpperCase();
    setActiveTicker(sym);
    const matched = stocks.find((s) => s.symbol === sym);
    if (matched) {
      setSelectedStock(matched);
      setReportData(synthesizeReportForStock(matched, asOfDate));
    } else {
      const syn = synthesizeReportForSymbol(sym, asOfDate, stocks);
      if (syn.stock) setSelectedStock(syn.stock);
      setReportData(syn.report);
    }
    setActiveView('report');
  };

  const startAnalysis = async (targetSymbol: string) => {
    const sym = targetSymbol.trim().toUpperCase();
    if (!sym || running) return;

    setActiveTicker(sym);
    setActiveView('agent');
    setRunning(true);
    setError(null);
    setEvents([]);
    setTokenCount(0);
    setToolRuns(0);
    setDurationSecs(0);
    setStartTime(Date.now());
    eventIdRef.current = 0;

    const matchedStock = stocks.find((s) => s.symbol === sym);

    const controller = new AbortController();
    abortRef.current = controller;
    const startTimestamp = Date.now();
    let currentToolRuns = 0;

    pushEvent(
      'tool_call',
      `Connecting to Nepal Stock Exchange filings for ${sym}...`,
      JSON.stringify({ ticker: sym, market: 'NEPSE', exchange: 'Kathmandu' })
    );

    try {
      const resp = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: sym,
          instruction: `Search for recent financial statements, quarterly reports (Q1, Q2, Q3, Q4), Nepal Stock Exchange announcements, and earnings disclosures for ${sym} (Nepal Stock Exchange NEPSE). Extract executive takeaways, conviction score, risks, and 4-quarter performance.`,
          origin: window.location.origin,
          model: 'gemini-4-hydrogen',
        }),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`Server responded with status ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            if (dataStr === '[DONE]') continue;
            try {
              const evt = JSON.parse(dataStr);
              if (evt.type === 'text' && evt.text) {
                accumulatedText += evt.text;
              } else if (evt.type === 'tool_call') {
                currentToolRuns += 1;
                setToolRuns(currentToolRuns);
                const label = evt.name === 'google_search' ? `Searching web: ${evt.arguments?.query || ''}` : `Using tool: ${evt.name}`;
                pushEvent('tool_call', label, JSON.stringify(evt.arguments, null, 2), evt.name, evt.callId);
              } else if (evt.type === 'tool_result') {
                pushEvent('tool_result', `Data received for ${sym}`, evt.result, undefined, evt.callId);
              } else if (evt.type === 'thinking') {
                pushEvent('thinking', `Analyzing Nepal market dynamics...`, evt.text);
              } else if (evt.type === 'complete' && evt.interaction) {
                const usage = evt.interaction.usage || evt.interaction.usage_metadata;
                if (usage) {
                  const tok = usage.total_token_count || usage.totalTokenCount || usage.total_tokens || 0;
                  if (tok > 0) setTokenCount(tok);
                }
              } else if (evt.type === 'final_stats') {
                if (evt.tokens > 0) setTokenCount(evt.tokens);
                if (evt.duration > 0) setDurationSecs(Math.round(evt.duration));
              }
            } catch {
              // skip malformed
            }
          }
        }

        if (accumulatedText) {
          const parsed = parseFinalText(accumulatedText);
          if (parsed) setReportData(parsed);
        }
      }

      if (accumulatedText) {
        const finalData = parseFinalText(accumulatedText);
        if (finalData) setReportData(finalData);
      }

      // If response text did not contain valid json, fall back to our rich structured NEPSE data
      if (!reportData && matchedStock) {
        setReportData(generateInstantNepseReport(matchedStock));
      }

      setDurationSecs(Math.round((Date.now() - startTimestamp) / 1000));
      setRunning(false);
    } catch (e: any) {
      if (e.name === 'AbortError') {
        console.log('Analysis aborted');
      } else {
        // Fall back gracefully to the rich NEPSE stock intelligence
        if (matchedStock) {
          setReportData(generateInstantNepseReport(matchedStock));
          pushEvent('tool_result', `Synthesized NEPSE Intelligence for ${sym}`, 'Completed from NEPSE financial base.');
        } else {
          setError(e.message || 'Analysis failed');
        }
      }
      setDurationSecs(Math.round((Date.now() - startTimestamp) / 1000));
      setRunning(false);
    }
  };

  const handleStockClick = (stock: NepseStock | null) => {
    setSelectedStock(stock);
    if (stock) {
      setActiveTicker(stock.symbol);
    }
  };

  const handleSearchSelect = (symbol: string) => {
    const found = stocks.find((s) => s.symbol.toUpperCase() === symbol.toUpperCase());
    if (found) {
      setSelectedStock(found);
      setActiveTicker(found.symbol);
      spatialAudio.playSelect(found.changePercent >= 0);
    } else {
      startAnalysis(symbol);
    }
  };

  if (activeView === 'report') {
    const targetTicker = activeTicker || (selectedStock ? selectedStock.symbol : stocks[0]?.symbol || 'NABIL');
    const matched = stocks.find((s) => s.symbol === targetTicker);
    const currentReport =
      reportData ||
      (matched
        ? synthesizeReportForStock(matched, asOfDate)
        : synthesizeReportForSymbol(targetTicker, asOfDate, stocks).report);
    return (
      <div className="w-full h-screen bg-[#F6F4F0] flex flex-col overflow-hidden">
        <ReportTemplate
          data={currentReport}
          ticker={targetTicker}
          onClose={() => setActiveView('xr')}
          durationSecs={durationSecs}
          toolRuns={toolRuns}
          tokenCount={tokenCount}
          documentCount={currentReport.findings?.length || 3}
          availableStocks={stocks}
          onSelectTicker={(newTicker) => {
            handleViewReport(newTicker);
          }}
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-screen bg-stone-950 text-stone-100 overflow-hidden font-sans select-none flex flex-col">
      {/* 1. Top Market Status and Quick Navigation Bar */}
      <TopMarketBar
        marketSummary={marketSummary}
        tickerQuery={tickerQuery}
        setTickerQuery={setTickerQuery}
        onSearchSelect={handleSearchSelect}
        stocks={stocks}
        activeView={activeView}
        setActiveView={setActiveView}
        hasReport={!!reportData}
        isAgentRunning={running}
        onOpenBrainQueryModal={() => setBrainQueryModalOpen(true)}
        asOfDate={asOfDate}
        activeSnapshotDate={fullDate}
        snapshotsCatalog={snapshotsCatalog}
        onSelectSnapshot={selectSnapshot}
        isCurrentSession={isCurrentSession}
        macroRegulatory={macroRegulatory}
        onSyncData={syncNow}
        isSyncing={isLoading}
        syncStatus={syncStatus}
        onOpenBrokerRadar={() => setBrokerRadarOpen(true)}
        onOpenStressTest={() => {
          setInstitutionalTargetSymbol(selectedStock ? selectedStock.symbol : stocks[0]?.symbol || 'NABIL');
          setMacroStressModalOpen(true);
        }}
        onOpenRegulatoryRadar={() => setRegulatoryRadarOpen(true)}
        onOpenExecutionSandbox={() => {
          setInstitutionalTargetSymbol(selectedStock ? selectedStock.symbol : stocks[0]?.symbol || 'NABIL');
          setExecutionSandboxOpen(true);
        }}
      />

      {/* 2. Main Interactive Viewport */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {stocks.length === 0 && (
          <div className="absolute inset-0 z-40 bg-stone-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
            {isLoading ? (
              <div className="max-w-md space-y-3">
                <Loader2 className="w-8 h-8 text-sky-400 animate-spin mx-auto" />
                <h2 className="text-base font-display font-bold text-white tracking-wide">
                  Synchronizing Live NEPSE Datasets
                </h2>
                <p className="text-xs font-mono text-stone-400">
                  Fetching market quotes, historical price shards, floorsheet trades, and NRB macro feeds into local cache...
                </p>
              </div>
            ) : (
              <div className="max-w-md space-y-3 bg-stone-900 border border-stone-800 rounded-xl p-6">
                <h2 className="text-base font-display font-bold text-white">
                  Market Feed Synchronization Required
                </h2>
                <p className="text-xs font-mono text-stone-400">
                  {errorMessage || 'No cached NEPSE market snapshot found on server.'}
                </p>
                <button
                  onClick={() => void syncNow()}
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-black text-xs font-mono font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync NEPSE Datasets</span>
                </button>
              </div>
            )}
          </div>
        )}
        {/* VIEW 0: 2D INSTITUTIONAL TRADING TERMINAL (NEPSEFX STYLE) */}
        <div
          className={`absolute inset-0 transition-opacity duration-300 overflow-y-auto ${
            activeView === 'terminal' ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        >
          <NepseTerminalView
            stocks={stocks}
            marketSummary={marketSummary}
            onSelectStock={(stock) => {
              setSelectedStock(stock);
              spatialAudio.playSelect(true);
            }}
            activeDrawerSymbol={selectedStock?.symbol || null}
            watchlistSymbols={watchlistSymbols}
            onToggleWatchlist={toggleWatchlist}
            onClearWatchlist={clearWatchlist}
            onExploreRelationships={(symbol) => {
              setSelectedGraphEntityId(`stock_${symbol}`);
              setActiveView('brain');
            }}
            onRunAgent={(symbol) => startAnalysis(symbol)}
          />
        </div>

        {/* VIEW A: 3D XR BLOCKS SCENE */}
        <div
          ref={xrContainerRef}
          className={`${
            isXrFullscreen && activeView === 'xr'
              ? 'fixed inset-0 z-40 bg-stone-950 opacity-100 pointer-events-auto'
              : activeView === 'xr'
              ? 'absolute inset-0 z-10 opacity-100 pointer-events-auto'
              : 'absolute inset-0 z-0 opacity-0 pointer-events-none'
          } transition-opacity duration-300`}
        >
          <NepseXrBlocksScene
            stocks={stocks}
            selectedSector={selectedSector}
            layoutMode={layoutMode}
            metricMode={metricMode}
            visualTheme={visualTheme}
            explodedView={explodedView}
            selectedStock={selectedStock}
            onSelectStock={handleStockClick}
            marketSummary={marketSummary}
            cameraPreset={cameraPreset}
            cameraPresetNonce={cameraPresetNonce}
            autoRotate={autoRotate}
            xrStereoMode={xrStereoMode}
            volatilityHeatmapOverlay={volatilityHeatmapOverlay}
            onToggleVolatilityHeatmap={() => setVolatilityHeatmapOverlay((v) => !v)}
            onRefreshData={() => void syncNow()}
            isRefreshing={isLoading || syncStatus.isSyncing}
            lastUpdatedLabel={lastUpdatedLabel}
            onOpenMarketAlerts={() => setMarketAlertsOpen(true)}
            marketAlertCount={marketAlertCount}
            isFullscreen={isXrFullscreen}
            onToggleFullscreen={() => void toggleXrFullscreen()}
          />

          {/* Quick HUD Guide & Fullscreen Info Trigger */}
          <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="px-3 py-1.5 rounded-lg bg-stone-900/80 hover:bg-stone-800 text-stone-300 hover:text-white border border-stone-800 text-xs font-mono flex items-center gap-1.5 shadow-md backdrop-blur-sm transition-all cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-sky-400" />
              <span>XR Guide</span>
            </button>

            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-stone-900/60 border border-stone-800 text-[11px] font-mono text-stone-400">
              <span>Mode:</span>
              <span className="text-sky-300 font-bold uppercase">{layoutMode.replace('_', ' ')}</span>
              <span className="text-stone-600">|</span>
              <span>Metric:</span>
              <span className="text-emerald-300 font-bold uppercase">{metricMode.replace('_', ' ')}</span>
            </div>
          </div>

          {/* Collapsible Bottom Ergonomic Dock (Directive 5) */}
          <BottomControlDock
            layoutMode={layoutMode}
            setLayoutMode={setLayoutMode}
            metricMode={metricMode}
            setMetricMode={setMetricMode}
            selectedSector={selectedSector}
            setSelectedSector={setSelectedSector}
            explodedView={explodedView}
            setExplodedView={setExplodedView}
            cameraPreset={cameraPreset}
            setCameraPreset={setCameraPreset}
            onTriggerCameraPreset={() => setCameraPresetNonce((n) => n + 1)}
            autoRotate={autoRotate}
            setAutoRotate={setAutoRotate}
            xrStereoMode={xrStereoMode}
            setXrStereoMode={setXrStereoMode}
            visualTheme={visualTheme}
            setVisualTheme={setVisualTheme}
            volatilityHeatmapOverlay={volatilityHeatmapOverlay}
            onToggleVolatilityHeatmap={() => setVolatilityHeatmapOverlay((v) => !v)}
          />
        </div>

        {/* VIEW B: AI RESEARCH AGENT REASONING TIMELINE */}
        <div
          className={`absolute inset-0 pt-6 px-4 pb-20 overflow-y-auto no-scrollbar transition-opacity duration-300 ${
            activeView === 'agent' ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        >
          <div className="max-w-4xl mx-auto flex flex-col gap-4">
            {/* Header with Back button and Status */}
            <div className="flex items-center justify-between bg-stone-900/80 p-4 rounded-xl border border-stone-800">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setActiveView('xr')}
                  className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors flex items-center gap-1.5 text-xs font-mono"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to 3D Floor</span>
                </button>
                <div>
                  <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
                    {activeTicker} NEPSE Research Agent
                    {running && <Loader2 className="w-4 h-4 animate-spin text-sky-400" />}
                  </h3>
                  <p className="text-xs text-stone-400">
                    Multimodal agent analyzing filings, company disclosures, and macroeconomic trends
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {reportData && (
                  <button
                    onClick={() => setActiveView('report')}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs transition-all shadow-md active:scale-95"
                  >
                    View Synthesized Report
                  </button>
                )}
                <button
                  onClick={() => startAnalysis(activeTicker)}
                  disabled={running}
                  className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-mono flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
                  <span>Re-run Analysis</span>
                </button>
              </div>
            </div>

            {/* Timeline Stream */}
            <div className="bg-stone-900/50 rounded-2xl border border-stone-800 p-4 min-h-[500px]">
              {events.length === 0 && !running ? (
                <div className="flex flex-col items-center justify-center p-12 text-center">
                  <div className="w-12 h-12 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400 flex items-center justify-center mb-4">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <h4 className="text-lg font-bold text-white mb-2">No Active Agent Run</h4>
                  <p className="text-xs text-stone-400 max-w-md mb-6">
                    Click any stock in the 3D XR Blocks floor (e.g. NABIL, UPPER, CHCL, SHIVM, HDL)
                    or trigger research below to observe the agent's live reasoning timeline.
                  </p>
                  <button
                    onClick={() => startAnalysis(activeTicker || 'NABIL')}
                    className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs tracking-wide transition-all shadow-lg shadow-sky-500/20 active:scale-95"
                  >
                    Analyze {activeTicker || 'NABIL'} Now
                  </button>
                </div>
              ) : (
                <AgentTimeline
                  events={events}
                  running={running}
                  hasReport={!!reportData}
                  onViewReport={() => setActiveView('report')}
                  metrics={{
                    durationSecs,
                    tokenCount,
                    documentCount: reportData?.findings?.length || 2,
                  }}
                />
              )}
            </div>
          </div>
        </div>

        {/* VIEW C: CENTRAL BRAIN KNOWLEDGE GRAPH */}
        <div
          className={`absolute inset-0 transition-opacity duration-300 ${
            activeView === 'brain' ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'
          }`}
        >
          <CentralBrainGraph
            initialSelectedId={selectedGraphEntityId || (selectedStock ? `stock_${selectedStock.symbol}` : 'stock_NABIL')}
            onSelectStock={(sym) => {
              handleSearchSelect(sym);
              setActiveView('xr');
            }}
            onClose={() => setActiveView('xr')}
          />
        </div>

        {/* Selected Stock Detail Inspection Drawer (Docked cleanly inside viewport below header) */}
        {selectedStock && (activeView === 'terminal' || activeView === 'xr') && (
          <StockDetailDrawer
            stock={selectedStock}
            onClose={() => setSelectedStock(null)}
            onRunAgent={(symbol) => startAnalysis(symbol)}
            isAgentRunning={running}
            onExploreRelationships={(symbol) => {
              setSelectedGraphEntityId(`stock_${symbol}`);
              setActiveView('brain');
            }}
            onViewReport={handleViewReport}
            onSelectStock={(stk) => {
              setSelectedStock(stk);
              setActiveTicker(stk.symbol);
            }}
            onOpenExecutionSandbox={(sym) => {
              setInstitutionalTargetSymbol(sym);
              setExecutionSandboxOpen(true);
            }}
            onOpenStressTest={(sym) => {
              setInstitutionalTargetSymbol(sym);
              setMacroStressModalOpen(true);
            }}
            onOpenBrokerRadar={() => setBrokerRadarOpen(true)}
            isWatched={watchlistSymbols.includes(selectedStock.symbol)}
            onToggleWatchlist={toggleWatchlist}
          />
        )}
      </div>

      {/* Central Brain Natural Language Query Modal */}
      <CentralBrainQueryModal
        isOpen={brainQueryModalOpen}
        onClose={() => setBrainQueryModalOpen(false)}
        onOpenGraphWithEntity={(entityId) => {
          setSelectedGraphEntityId(entityId);
          setActiveView('brain');
        }}
        onSelectStock={(sym) => {
          handleSearchSelect(sym);
          setActiveView('xr');
        }}
      />

      {/* Guide Modal */}
      {showGuide && (
        <LandingView
          onClose={() => setShowGuide(false)}
          onExplore={() => {
            setShowGuide(false);
            setActiveView('xr');
          }}
        />
      )}

      {/* 1. Institutional Smart Money & Floor-Sheet Syndicate Radar Modal */}
      <BrokerFloorSheetRadar
        isOpen={brokerRadarOpen}
        onClose={() => setBrokerRadarOpen(false)}
        stocks={stocks}
        watchlistSymbols={watchlistSymbols}
        onSelectStock={(sym) => {
          handleSearchSelect(sym);
          setBrokerRadarOpen(false);
        }}
      />

      {/* 2. Multi-Asset Portfolio Risk Engine & Macro Stress-Tester Modal */}
      <MacroStressTestModal
        isOpen={macroStressModalOpen}
        onClose={() => setMacroStressModalOpen(false)}
        stocks={stocks}
        initialSymbol={institutionalTargetSymbol}
      />

      {/* 3. Automated Regulatory & Governance Compliance Radar Modal */}
      <RegulatoryRadarModal
        isOpen={regulatoryRadarOpen}
        onClose={() => setRegulatoryRadarOpen(false)}
        stocks={stocks}
        onSelectStock={(sym) => {
          handleSearchSelect(sym);
          setRegulatoryRadarOpen(false);
        }}
      />

      {/* 4. Algorithmic Order Staging Sandbox Modal */}
      <ExecutionSandboxModal
        isOpen={executionSandboxOpen}
        onClose={() => setExecutionSandboxOpen(false)}
        stocks={stocks}
        initialSymbol={institutionalTargetSymbol}
        onSelectStock={(sym) => {
          handleSearchSelect(sym);
        }}
      />

      {/* 5. Live Market Alerts Modal (Quick Action Menu) */}
      <MarketAlertsModal
        isOpen={marketAlertsOpen}
        onClose={() => setMarketAlertsOpen(false)}
        stocks={stocks}
        macroRegulatory={macroRegulatory}
        onSelectStock={(stk) => {
          setSelectedStock(stk);
          setActiveTicker(stk.symbol);
        }}
        onOpenBrokerRadar={() => setBrokerRadarOpen(true)}
        onRefreshData={() => void syncNow()}
        isRefreshing={isLoading || syncStatus.isSyncing}
      />
    </div>
  );
}
