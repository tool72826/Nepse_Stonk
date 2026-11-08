import React, { useState } from 'react';
import { Search, Sparkles, TrendingUp, TrendingDown, Layers, FileText, Share2, Network, BarChart3, Calendar, ChevronDown, Check, ShieldCheck, Zap, Cpu, ShieldAlert } from 'lucide-react';
import { MarketSummary, NepseStock } from '../../data/nepseData';
import { SnapshotMetadata } from '../../services/marketDataService';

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
  onOpenBrokerRadar?: () => void;
  onOpenStressTest?: () => void;
  onOpenRegulatoryRadar?: () => void;
  onOpenExecutionSandbox?: () => void;
}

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
  onOpenBrokerRadar,
  onOpenStressTest,
  onOpenRegulatoryRadar,
  onOpenExecutionSandbox,
}) => {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showEraDropdown, setShowEraDropdown] = useState(false);
  const [showInstitutionalMenu, setShowInstitutionalMenu] = useState(false);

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
    setShowSuggestions(false);
  };

  return (
    <header className="fixed top-0 inset-x-0 z-30 pointer-events-auto px-4 py-3 bg-stone-950/80 backdrop-blur-md border-b border-stone-800/80 flex items-center justify-between select-none">
      {/* Brand & Market Stats */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 font-bold font-mono text-sm">
            XR
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display font-black text-lg tracking-wider uppercase text-white">
                NEPSE STONK
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 uppercase">
                XR BLOCKS
              </span>
            </div>
            <div className="text-[10px] font-mono text-stone-400 hidden sm:block">
              Kathmandu Spatial Floor
            </div>
          </div>
        </div>

        {/* Live Index Tickers */}
        <div className="hidden md:flex items-center gap-3 pl-4 border-l border-stone-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-mono uppercase text-stone-400">NEPSE Index</span>
            <div className="flex items-center gap-1 text-xs font-mono font-bold text-white tabular-nums">
              <span>{marketSummary.nepseIndex.toFixed(2)}</span>
              <span className="text-emerald-400 flex items-center text-[11px]">
                <TrendingUp className="w-3 h-3" /> +{marketSummary.nepseChangePercent.toFixed(2)}%
              </span>
            </div>
          </div>

          <div className="hidden lg:flex flex-col pl-3 border-l border-stone-800/60">
            <span className="text-[10px] font-mono uppercase text-stone-400">Sensitive</span>
            <div className="flex items-center gap-1 text-xs font-mono font-bold text-white tabular-nums">
              <span>{marketSummary.sensitiveIndex.toFixed(2)}</span>
              <span className="text-emerald-400 text-[11px]">+{marketSummary.sensitiveChangePercent.toFixed(2)}%</span>
            </div>
          </div>

          <div className="hidden xl:flex flex-col pl-3 border-l border-stone-800/60">
            <span className="text-[10px] font-mono uppercase text-stone-400">Turnover</span>
            <div className="text-xs font-mono font-bold text-stone-200 tabular-nums">
              रू {marketSummary.turnoverArba} Arba
            </div>
          </div>

          {/* As of Date & Historical Snapshot Selector */}
          <div className="relative flex items-center pl-3 border-l border-stone-800/60 text-xs font-mono">
            <button
              onClick={() => setShowEraDropdown(!showEraDropdown)}
              className="flex items-center gap-1.5 text-stone-300 hover:text-white transition-colors cursor-pointer select-none py-1 px-1.5 rounded hover:bg-stone-900"
              title="Navigate Historical NEPSE Market Snapshots (1994 - 2026)"
            >
              <Calendar className="w-3.5 h-3.5 text-sky-400" />
              <span>As of {asOfDate || 'Nov 6, 2026'}</span>
              <span className="text-stone-500">·</span>
              <span className="text-stone-400">15:00 NPT</span>
              <span className="text-stone-500">·</span>
              <span className={isCurrentSession ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {isCurrentSession ? 'Official Close' : 'Historical Era'}
              </span>
              <ChevronDown className="w-3 h-3 text-stone-500 ml-0.5" />
            </button>

            {/* Dropdown Menu for Historical Era Navigation */}
            {showEraDropdown && snapshotsCatalog && (
              <div className="absolute top-full left-0 mt-2 w-84 bg-stone-900 border border-stone-800 rounded-xl shadow-2xl py-1.5 z-50">
                <div className="px-3 py-1.5 border-b border-stone-800/80 text-[10px] font-mono text-stone-400 uppercase tracking-wider flex justify-between">
                  <span>NEPSE Verified Snapshot Eras</span>
                  <span>1994 - 2026</span>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {snapshotsCatalog.map((era) => {
                    const isSelected = activeSnapshotDate === era.date;
                    return (
                      <button
                        key={era.id}
                        onClick={() => {
                          if (onSelectSnapshot) onSelectSnapshot(era.date);
                          setShowEraDropdown(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs font-mono transition-colors flex items-center justify-between hover:bg-stone-800/70 border-b border-stone-850 last:border-b-0 ${
                          isSelected ? 'bg-sky-500/10 text-sky-300' : 'text-stone-200'
                        }`}
                      >
                        <div>
                          <div className="font-bold flex items-center gap-1.5">
                            <span>{era.displayDate}</span>
                            {era.isCurrentSession && (
                              <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">CURRENT</span>
                            )}
                          </div>
                          <div className="text-[10px] text-stone-400 truncate max-w-[200px]">{era.eventName}</div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="font-bold text-white">{era.nepseIndex.toFixed(2)}</div>
                          <div className="text-[10px] text-stone-400">{era.totalStocks} Stocks</div>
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
      <div className="relative w-48 sm:w-64 md:w-80">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute left-3 text-stone-400 pointer-events-none" />
          <input
            type="text"
            value={tickerQuery}
            onChange={(e) => {
              setTickerQuery(e.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            placeholder="Search stock (NABIL, CHCL, NICA...)"
            className="w-full bg-stone-900/90 border border-stone-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/50 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-stone-500 font-mono transition-all outline-none"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredStocks.length > 0) {
                handleSelect(filteredStocks[0].symbol);
              }
            }}
          />
        </div>

        {/* Dropdown Suggestions */}
        {showSuggestions && filteredStocks.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-stone-900 border border-stone-800 rounded-xl shadow-2xl overflow-hidden max-h-60 overflow-y-auto z-50">
            {filteredStocks.map((stock) => (
              <button
                key={stock.symbol}
                onClick={() => handleSelect(stock.symbol)}
                className="w-full px-3 py-2 text-left hover:bg-stone-800 flex items-center justify-between border-b border-stone-850 last:border-b-0 transition-colors"
              >
                <div>
                  <div className="font-mono font-bold text-xs text-white flex items-center gap-1.5">
                    {stock.symbol}
                    <span className="text-[10px] font-normal text-stone-400">({stock.sector})</span>
                  </div>
                  <div className="text-[11px] text-stone-400 truncate max-w-[180px]">{stock.name}</div>
                </div>
                <div className="text-right font-mono text-xs">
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
      <div className="flex items-center gap-1.5">
        <button
          onClick={onOpenBrainQueryModal}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gradient-to-r from-amber-500/20 to-sky-500/20 border border-sky-500/40 text-sky-300 hover:text-white flex items-center gap-1.5 transition-all shadow-sm"
          title="Open Central Brain Natural Language Query"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden md:inline">Ask Brain</span>
        </button>

        {/* Institutional Suite Dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowInstitutionalMenu(!showInstitutionalMenu)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-900 hover:bg-stone-850 text-cyan-300 hover:text-white border border-cyan-500/40 flex items-center gap-1.5 transition-all shadow-sm"
            title="Institutional Alpha & Risk Suite (Smart Money, VaR, Regulatory, Algo Execution)"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden lg:inline">Institutional Suite</span>
            <span className="lg:hidden">Inst</span>
            <ChevronDown className="w-3 h-3 text-cyan-400 ml-0.5" />
          </button>

          {showInstitutionalMenu && (
            <div className="absolute top-full right-0 mt-2 w-72 bg-stone-900 border border-stone-800 rounded-xl shadow-2xl py-1.5 z-50 animate-in fade-in duration-150 font-mono">
              <div className="px-3 py-1.5 border-b border-stone-850 text-[10px] text-stone-400 uppercase tracking-wider flex justify-between">
                <span>Institutional Portfolio Tools</span>
                <span className="text-cyan-400">PRO</span>
              </div>
              
              <button
                onClick={() => {
                  if (onOpenBrokerRadar) onOpenBrokerRadar();
                  setShowInstitutionalMenu(false);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/80 flex items-center gap-2.5 transition-colors border-b border-stone-850/60"
              >
                <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Zap className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">Floor-Sheet Syndicate Radar</div>
                  <div className="text-[10px] text-stone-400">Top 58 broker accumulation & block trades</div>
                </div>
              </button>

              <button
                onClick={() => {
                  if (onOpenStressTest) onOpenStressTest();
                  setShowInstitutionalMenu(false);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/80 flex items-center gap-2.5 transition-colors border-b border-stone-850/60"
              >
                <div className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">Macro Stress-Tester & VaR</div>
                  <div className="text-[10px] text-stone-400">NRB rate hike & seasonal hydrology model</div>
                </div>
              </button>

              <button
                onClick={() => {
                  if (onOpenRegulatoryRadar) onOpenRegulatoryRadar();
                  setShowInstitutionalMenu(false);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/80 flex items-center gap-2.5 transition-colors border-b border-stone-850/60"
              >
                <div className="w-7 h-7 rounded-lg bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">Regulatory & Lock-In Radar</div>
                  <div className="text-[10px] text-stone-400">CAR/NPL thresholds & 3-yr promoter expiries</div>
                </div>
              </button>

              <button
                onClick={() => {
                  if (onOpenExecutionSandbox) onOpenExecutionSandbox();
                  setShowInstitutionalMenu(false);
                }}
                className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/80 flex items-center gap-2.5 transition-colors"
              >
                <div className="w-7 h-7 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                  <Cpu className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">TMS Algorithmic Order Sandbox</div>
                  <div className="text-[10px] text-stone-400">TWAP, VWAP, Iceberg & Demat ledger</div>
                </div>
              </button>
            </div>
          )}
        </div>

        <button
          onClick={() => setActiveView('terminal')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all ${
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
          onClick={() => setActiveView('xr')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all ${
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
          onClick={() => setActiveView('brain')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all ${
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
          onClick={() => setActiveView('agent')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all relative ${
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
            onClick={() => setActiveView('report')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all ${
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
