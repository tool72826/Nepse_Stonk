import React, { useState, useRef } from 'react';
import { Search, Sparkles, TrendingUp, TrendingDown, Layers, FileText, Network, BarChart3, Calendar, ChevronDown, ShieldCheck, Zap, Cpu, ShieldAlert, RefreshCw, X } from 'lucide-react';
import { MarketSummary, NepseStock, getNepseScheduleNpt } from '../../data/nepseData';
import { SnapshotMetadata, MacroRegulatoryPayload, SyncStatus } from '../../services/marketDataService';
import { useClickOutside, useEscapeToClose } from '../../hooks/useOverlayDismiss';

interface Props {
  marketSummary: MarketSummary;
  tickerQuery: string;
  setTickerQuery: (q: string) => void;
  onSearchSelect: (symbol: string) => void;
  stocks: NepseStock[];
  activeView: 'terminal' | 'xr' | 'brain' | 'agent' | 'report';
  setActiveView: (v: 'terminal' | 'xr' | 'brain' | 'agent' | 'report') => void;
  hasReport: boolean;
  isAgentRunning: boolean;
  onOpenBrainQueryModal: () => void;
  asOfDate?: string;
  activeSnapshotDate?: string;
  snapshotsCatalog?: SnapshotMetadata[];
  onSelectSnapshot?: (date: string) => void;
  isCurrentSession?: boolean;
  macroRegulatory?: MacroRegulatoryPayload | null;
  onSyncData?: () => void;
  isSyncing?: boolean;
  syncStatus?: SyncStatus;
  onOpenBrokerRadar?: () => void;
  onOpenStressTest?: () => void;
  onOpenRegulatoryRadar?: () => void;
  onOpenExecutionSandbox?: () => void;
}

type HeaderMenu = 'era' | 'search' | 'inst' | null;

export const TopMarketBar: React.FC<Props> = ({
  marketSummary,
  tickerQuery,
  setTickerQuery,
  onSearchSelect,
  stocks,
  activeView,
  setActiveView,
  hasReport,
  isAgentRunning,
  onOpenBrainQueryModal,
  asOfDate,
  activeSnapshotDate,
  snapshotsCatalog,
  onSelectSnapshot,
  isCurrentSession = true,
  macroRegulatory,
  onSyncData,
  isSyncing = false,
  syncStatus,
  onOpenBrokerRadar,
  onOpenStressTest,
  onOpenRegulatoryRadar,
  onOpenExecutionSandbox,
}) => {
  const usdRate = macroRegulatory?.forexRates?.find((r) => r.iso3 === 'USD');
  const schedule = syncStatus?.schedule || getNepseScheduleNpt();
  const isLiveNow = isCurrentSession && (Boolean(syncStatus?.isLiveSession) || marketSummary.marketStatus === 'OPEN');
  const [openMenu, setOpenMenu] = useState<HeaderMenu>(null);

  const eraRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const instRef = useRef<HTMLDivElement>(null);

  useClickOutside(eraRef, openMenu === 'era', () => setOpenMenu(null));
  useClickOutside(searchRef, openMenu === 'search', () => setOpenMenu(null));
  useClickOutside(instRef, openMenu === 'inst', () => setOpenMenu(null));
  useEscapeToClose(openMenu !== null, () => setOpenMenu(null));

  const filteredStocks = tickerQuery.trim()
    ? stocks.filter(
        (s) =>
          s.symbol.toLowerCase().includes(tickerQuery.toLowerCase()) ||
          s.name.toLowerCase().includes(tickerQuery.toLowerCase())
      )
    : [];

  const handleSelect = (symbol: string) => {
    onSearchSelect(symbol);
    setTickerQuery('');
    setOpenMenu(null);
  };

  return (
    <header className="relative shrink-0 z-30 w-full pointer-events-auto px-4 py-2.5 bg-stone-950/95 backdrop-blur-md border-b border-stone-800/80 flex items-center justify-between gap-4 select-none">
      {/* Brand & Market Stats */}
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 font-bold font-mono text-xs">
            NS
          </div>
          <span className="font-display font-black text-base tracking-wider uppercase text-white whitespace-nowrap">
            NEPSE STONK
          </span>
        </div>

        {/* Live Index Tickers */}
        <div className="hidden md:flex items-center gap-3 pl-4 border-l border-stone-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-mono uppercase text-stone-400">NEPSE Index</span>
            <div className="flex items-center gap-1 text-xs font-mono font-bold text-white tabular-nums whitespace-nowrap">
              <span>{marketSummary.nepseIndex.toFixed(2)}</span>
              <span className={`flex items-center text-[11px] ${marketSummary.nepseChangePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {marketSummary.nepseChangePercent >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {marketSummary.nepseChangePercent >= 0 ? '+' : ''}
                {marketSummary.nepseChangePercent.toFixed(2)}%
              </span>
            </div>
          </div>

          <div className="hidden lg:flex flex-col pl-3 border-l border-stone-800/60">
            <span className="text-[10px] font-mono uppercase text-stone-400">Sensitive</span>
            <div className="flex items-center gap-1 text-xs font-mono font-bold text-white tabular-nums whitespace-nowrap">
              <span>{marketSummary.sensitiveIndex.toFixed(2)}</span>
              <span className={`text-[11px] ${marketSummary.sensitiveChangePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {marketSummary.sensitiveChangePercent >= 0 ? '+' : ''}
                {marketSummary.sensitiveChangePercent.toFixed(2)}%
              </span>
            </div>
          </div>

          {typeof marketSummary.floatIndex === 'number' && marketSummary.floatIndex > 0 && (
            <div className="hidden 2xl:flex flex-col pl-3 border-l border-stone-800/60">
              <span className="text-[10px] font-mono uppercase text-stone-400">Float</span>
              <div className="flex items-center gap-1 text-xs font-mono font-bold text-white tabular-nums whitespace-nowrap">
                <span>{marketSummary.floatIndex.toFixed(2)}</span>
                {typeof marketSummary.floatChangePercent === 'number' && (
                  <span className={`text-[11px] ${marketSummary.floatChangePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {marketSummary.floatChangePercent >= 0 ? '+' : ''}
                    {marketSummary.floatChangePercent.toFixed(2)}%
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="hidden xl:flex flex-col pl-3 border-l border-stone-800/60">
            <span className="text-[10px] font-mono uppercase text-stone-400">Turnover</span>
            <div className="text-xs font-mono font-bold text-stone-200 tabular-nums whitespace-nowrap">
              रू {marketSummary.turnoverArba.toFixed(2)} Arba
            </div>
          </div>

          {usdRate && (
            <div className="hidden 2xl:flex flex-col pl-3 border-l border-stone-800/60">
              <span className="text-[10px] font-mono uppercase text-stone-400">NRB USD/NPR</span>
              <div className="text-xs font-mono font-bold text-sky-300 tabular-nums whitespace-nowrap">
                {usdRate.sell.toFixed(2)}
              </div>
            </div>
          )}

          {/* Trading Date & Daily Archive Selector */}
          <div ref={eraRef} className="relative flex items-center gap-1.5 pl-3 border-l border-stone-800/60 text-xs font-mono">
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === 'era' ? null : 'era'))}
              className="flex items-center gap-1.5 text-stone-300 hover:text-white transition-colors cursor-pointer select-none py-1 px-1.5 rounded hover:bg-stone-900 whitespace-nowrap"
              title={`NEPSE Hours: ${schedule.tradingDaysLabel} ${schedule.hoursLabel} (${schedule.statusNote})`}
            >
              <Calendar className="w-3.5 h-3.5 text-sky-400" />
              <span>{asOfDate || 'Syncing...'}</span>
              <span className="text-stone-500">·</span>
              {isCurrentSession ? (
                <span className={`inline-flex items-center gap-1 font-semibold ${isLiveNow ? 'text-emerald-400' : 'text-stone-300'}`}>
                  {isLiveNow && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
                  {isLiveNow ? 'LIVE · Mon–Fri' : `CLOSED · ${schedule.tradingDaysLabel}`}
                </span>
              ) : (
                <span className="text-amber-400 font-semibold">Archive</span>
              )}
              <ChevronDown className="w-3 h-3 text-stone-500 ml-0.5" />
            </button>

            {onSyncData && (
              <button
                type="button"
                onClick={onSyncData}
                disabled={isSyncing}
                title="Refresh NEPSE quotes, floorsheet & NRB feeds from upstream"
                className="p-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-sky-300 transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-sky-400' : ''}`} />
              </button>
            )}

            {openMenu === 'era' && snapshotsCatalog && (
              <div className="absolute top-full left-0 mt-2 w-84 bg-stone-900 border border-stone-800 rounded-xl shadow-2xl py-1.5 z-50">
                <div className="px-3 py-1.5 border-b border-stone-800/80 text-[10px] font-mono text-stone-400 uppercase tracking-wider flex items-center justify-between gap-2">
                  <span>Synchronized Trading Sessions · {snapshotsCatalog.length} Dates</span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    aria-label="Close trading sessions dropdown"
                    className="p-0.5 rounded text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {snapshotsCatalog.map((era) => {
                    const isSelected = activeSnapshotDate === era.date;
                    return (
                      <button
                        type="button"
                        key={era.id}
                        onClick={() => {
                          if (onSelectSnapshot) onSelectSnapshot(era.date);
                          setOpenMenu(null);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs font-mono transition-colors flex items-center justify-between hover:bg-stone-800/70 border-b border-stone-850 last:border-b-0 cursor-pointer ${
                          isSelected ? 'bg-sky-500/10 text-sky-300' : 'text-stone-200'
                        }`}
                      >
                        <div>
                          <div className="font-bold flex items-center gap-1.5">
                            <span>{era.displayDate}</span>
                            {era.isCurrentSession && (
                              <span className="text-[10px] text-emerald-400 font-semibold">· Latest</span>
                            )}
                          </div>
                          <div className="text-[10px] text-stone-400 truncate max-w-[190px]">{era.source || era.eventName}</div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="font-bold text-white">{era.nepseIndex > 0 ? era.nepseIndex.toFixed(2) : 'CSV'}</div>
                          <div className="text-[10px] text-stone-400">{era.totalStocks > 0 ? `${era.totalStocks} Stocks` : 'Archive'}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Center Search Input with Instant Dropdown */}
      <div ref={searchRef} className="relative w-44 sm:w-56 md:w-72 shrink-0">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute left-3 text-stone-400 pointer-events-none" />
          <input
            type="text"
            value={tickerQuery}
            onChange={(e) => {
              setTickerQuery(e.target.value);
              setOpenMenu('search');
            }}
            onFocus={() => {
              if (tickerQuery.trim()) setOpenMenu('search');
            }}
            placeholder="Search stock (NABIL, CHCL...)"
            className="w-full bg-stone-900/90 border border-stone-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/50 rounded-xl pl-9 pr-7 py-1.5 text-xs text-white placeholder-stone-500 font-mono transition-all outline-none"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredStocks.length > 0) {
                handleSelect(filteredStocks[0].symbol);
              }
            }}
          />
          {tickerQuery && (
            <button
              type="button"
              onClick={() => {
                setTickerQuery('');
                setOpenMenu(null);
              }}
              aria-label="Clear stock search"
              className="absolute right-2 p-0.5 rounded text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Dropdown Suggestions */}
        {openMenu === 'search' && filteredStocks.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-stone-900 border border-stone-800 rounded-xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto z-50">
            <div className="sticky top-0 bg-stone-900/95 px-3 py-1.5 border-b border-stone-800 flex items-center justify-between text-[10px] font-mono text-stone-400">
              <span>Matching Stocks ({filteredStocks.length})</span>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                aria-label="Close search results"
                className="p-0.5 rounded text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {filteredStocks.map((stock) => (
              <button
                type="button"
                key={stock.symbol}
                onClick={() => handleSelect(stock.symbol)}
                className="w-full px-3 py-2 text-left hover:bg-stone-800 flex items-center justify-between border-b border-stone-850 last:border-b-0 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-mono font-bold text-xs text-white flex items-center gap-1.5">
                    <span>{stock.symbol}</span>
                    <span className="text-[10px] font-normal text-stone-400 truncate">· {stock.sector}</span>
                  </div>
                  <div className="text-[11px] text-stone-400 truncate max-w-[180px]">{stock.name}</div>
                </div>
                <div className="text-right font-mono text-xs tabular-nums shrink-0">
                  <div className="text-stone-200">रू {stock.ltp.toFixed(1)}</div>
                  <div
                    className={stock.changePercent >= 0 ? 'text-emerald-400 text-[10px]' : 'text-rose-400 text-[10px]'}
                  >
                    {stock.changePercent >= 0 ? '+' : ''}
                    {stock.changePercent.toFixed(2)}%
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* View Switchers: 3D Blocks vs Central Brain Graph vs Agent Timeline vs Research Report */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            onOpenBrainQueryModal();
          }}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gradient-to-r from-amber-500/20 to-sky-500/20 border border-sky-500/40 text-sky-300 hover:text-white flex items-center gap-1.5 transition-all shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
          title="Open Central Brain Natural Language Query"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden md:inline">Ask Brain</span>
        </button>

        {/* Institutional Suite Dropdown */}
        <div ref={instRef} className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((prev) => (prev === 'inst' ? null : 'inst'))}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-900 hover:bg-stone-850 text-cyan-300 hover:text-white border border-cyan-500/40 flex items-center gap-1.5 transition-all shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
            title="Institutional Alpha & Risk Suite (Smart Money, VaR, Regulatory, Algo Execution)"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden lg:inline">Institutional Suite</span>
            <span className="lg:hidden">Inst</span>
            <ChevronDown className="w-3 h-3 text-cyan-400 ml-0.5" />
          </button>

          {openMenu === 'inst' && (
            <div className="absolute top-full right-0 mt-2 w-72 bg-stone-900 border border-stone-800 rounded-xl shadow-2xl py-1.5 z-50 animate-in fade-in duration-150 font-mono">
              <div className="px-3 py-1.5 border-b border-stone-850 text-[10px] text-stone-400 uppercase tracking-wider flex items-center justify-between">
                <span>Institutional Portfolio Tools</span>
                <button
                  type="button"
                  onClick={() => setOpenMenu(null)}
                  aria-label="Close institutional menu"
                  className="p-0.5 rounded text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              
              <button
                type="button"
                onClick={() => {
                  if (onOpenBrokerRadar) onOpenBrokerRadar();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/80 flex items-center gap-2.5 transition-colors border-b border-stone-850/60 cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Zap className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">Floor-Sheet Syndicate Radar</div>
                  <div className="text-[10px] text-stone-400">Top 58 broker accumulation &amp; block trades</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onOpenStressTest) onOpenStressTest();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/80 flex items-center gap-2.5 transition-colors border-b border-stone-850/60 cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">Macro Stress-Tester &amp; VaR</div>
                  <div className="text-[10px] text-stone-400">NRB rate hike &amp; seasonal hydrology model</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onOpenRegulatoryRadar) onOpenRegulatoryRadar();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/80 flex items-center gap-2.5 transition-colors border-b border-stone-850/60 cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">Regulatory &amp; Lock-In Radar</div>
                  <div className="text-[10px] text-stone-400">CAR/NPL thresholds &amp; 3-yr promoter expiries</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onOpenExecutionSandbox) onOpenExecutionSandbox();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/80 flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                  <Cpu className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">TMS Algorithmic Order Sandbox</div>
                  <div className="text-[10px] text-stone-400">TWAP, VWAP, Iceberg &amp; Demat ledger</div>
                </div>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            setActiveView('terminal');
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeView === 'terminal'
              ? 'bg-sky-500 text-black border-sky-400 font-bold shadow-md'
              : 'bg-stone-900 text-stone-300 hover:text-white border-stone-800'
          }`}
          title="Institutional Trading Floor & Broker Sheet (NEPSEFX)"
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Terminal</span>
          <span className="sm:hidden">Term</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            setActiveView('xr');
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeView === 'xr'
              ? 'bg-sky-500 text-black border-sky-400 font-bold shadow-md'
              : 'bg-stone-900 text-stone-300 hover:text-white border-stone-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">3D XR Blocks</span>
          <span className="sm:hidden">3D</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            setActiveView('brain');
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeView === 'brain'
              ? 'bg-purple-500 text-black border-purple-400 font-bold shadow-md'
              : 'bg-stone-900 text-stone-300 hover:text-white border-stone-800'
          }`}
        >
          <Network className="w-3.5 h-3.5 text-purple-400" />
          <span className="hidden sm:inline">Relationship Graph</span>
          <span className="sm:hidden">Brain</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            setActiveView('agent');
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all relative whitespace-nowrap shrink-0 cursor-pointer ${
            activeView === 'agent'
              ? 'bg-sky-500 text-black border-sky-400 font-bold shadow-md'
              : 'bg-stone-900 text-stone-300 hover:text-white border-stone-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">AI Agent Timeline</span>
          <span className="sm:hidden">Agent</span>
          {isAgentRunning && (
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping absolute -top-1 -right-1" />
          )}
        </button>

        {hasReport && (
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setActiveView('report');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'report'
                ? 'bg-emerald-500 text-black border-emerald-400 font-bold shadow-md'
                : 'bg-stone-900 text-emerald-400 hover:text-emerald-300 border-stone-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Full Report</span>
            <span className="sm:hidden">Report</span>
          </button>
        )}
      </div>
    </header>
  );
};
