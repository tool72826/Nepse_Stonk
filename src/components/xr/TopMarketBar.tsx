import React, { useState, useRef } from 'react';
import {
  Search,
  TrendingUp,
  TrendingDown,
  FileText,
  BarChart3,
  RefreshCw,
  X,
  Home,
  CandlestickChart,
  Layers,
  History,
  Newspaper,
  GitBranch,
  Cpu,
  ShieldAlert
} from 'lucide-react';
import { MarketSummary, NepseStock, getNepseScheduleNpt } from '../../data/nepseData';
import { MacroRegulatoryPayload, SyncStatus } from '../../services/marketDataService';
import { useClickOutside, useEscapeToClose } from '../../hooks/useOverlayDismiss';

export type AppNavSection =
  | 'home'
  | 'technical_chart'
  | 'brokers'
  | 'analytics'
  | 'news'
  | 'strategy_lab'
  | 'intelligence'
  | 'risk_os'
  | 'history'
  | 'report';

interface Props {
  marketSummary: MarketSummary;
  tickerQuery: string;
  setTickerQuery: (q: string) => void;
  onSearchSelect: (symbol: string) => void;
  stocks: NepseStock[];
  activeSection: AppNavSection;
  onSelectSection: (section: AppNavSection) => void;
  hasReport: boolean;
  macroRegulatory?: MacroRegulatoryPayload | null;
  onSyncData?: () => void;
  isSyncing?: boolean;
  syncStatus?: SyncStatus;
}

export const TopMarketBar: React.FC<Props> = ({
  marketSummary,
  tickerQuery,
  setTickerQuery,
  onSearchSelect,
  stocks,
  activeSection,
  onSelectSection,
  hasReport,
  onSyncData,
  isSyncing = false,
  syncStatus
}) => {
  const schedule = syncStatus?.schedule || getNepseScheduleNpt();
  const isLiveNow = Boolean(syncStatus?.isLiveSession) || marketSummary.marketStatus === 'OPEN';
  const [searchOpen, setSearchOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);

  useClickOutside(searchRef, searchOpen, () => setSearchOpen(false));
  useEscapeToClose(searchOpen, () => setSearchOpen(false));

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
    setSearchOpen(false);
  };

  const navItems: Array<{
    id: AppNavSection;
    label: string;
    shortLabel?: string;
    icon: React.FC<any>;
    title: string;
  }> = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      title: 'Stock Screener, Watchlist & Single-Stock Inspector'
    },
    {
      id: 'technical_chart',
      label: 'Technical Chart',
      shortLabel: 'Chart',
      icon: CandlestickChart,
      title: 'TradingView Interactive Technical Charting Desk'
    },
    {
      id: 'brokers',
      label: 'Brokers',
      icon: Layers,
      title: 'Live Floor Sheet & Broker Money Flow Analytics'
    },
    {
      id: 'analytics',
      label: 'Analytics',
      icon: BarChart3,
      title: 'Heatmap, Correlation, Volatility, Rotation & Movers'
    },
    {
      id: 'news',
      label: 'News',
      icon: Newspaper,
      title: 'In-App NEPSE Financial Newsroom & Outlet Coverage'
    },
    {
      id: 'strategy_lab',
      label: 'Strategy Lab',
      shortLabel: 'Strategy',
      icon: GitBranch,
      title: 'Blueprint Strategy Compiler, Backtest & Walk-Forward Engine'
    },
    {
      id: 'intelligence',
      label: 'Intelligence',
      shortLabel: 'Core',
      icon: Cpu,
      title: 'NEPSE Market Intelligence Core: Continuous Learning, Factor Risk, Stress Lab & Contagion'
    },
    {
      id: 'risk_os',
      label: 'Risk OS',
      shortLabel: 'Risk OS',
      icon: ShieldAlert,
      title: 'Multi-Factor Portfolio Risk Summary & NEPSE-Calibrated Monte Carlo Stress Testing'
    },
    {
      id: 'history',
      label: 'History',
      icon: History,
      title: '33-Year NEPSE All-Time Benchmark Archive'
    }
  ];

  return (
    <header className="relative shrink-0 z-30 w-full pointer-events-auto px-4 py-2 bg-stone-950/95 backdrop-blur-md border-b border-stone-800/80 flex items-center justify-between gap-3 select-none">
      {/* Left Zone: Brand & Compact NEPSE Market Telemetry */}
      <div className="flex items-center gap-3.5 min-w-0 shrink-0">
        <button
          type="button"
          onClick={() => onSelectSection('home')}
          className="flex items-center gap-2 shrink-0 cursor-pointer text-left"
        >
          <div className="w-7 h-7 rounded-md bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 font-bold font-mono text-xs">
            NS
          </div>
          <span className="font-display font-black text-sm sm:text-base tracking-wider uppercase text-white whitespace-nowrap">
            NEPSE STONK
          </span>
        </button>

        {/* Live Index & Session Status */}
        <div className="hidden lg:flex items-center gap-3 pl-3.5 border-l border-stone-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-mono uppercase text-stone-400">NEPSE Index</span>
            <div className="flex items-center gap-1 text-xs font-mono font-bold text-white tabular-nums whitespace-nowrap">
              <span>{marketSummary.nepseIndex.toFixed(2)}</span>
              <span
                className={`flex items-center text-[11px] ${
                  marketSummary.nepseChangePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {marketSummary.nepseChangePercent >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {marketSummary.nepseChangePercent >= 0 ? '+' : ''}
                {marketSummary.nepseChangePercent.toFixed(2)}%
              </span>
            </div>
          </div>

          <div className="hidden 2xl:flex flex-col pl-3 border-l border-stone-800/60">
            <span className="text-[10px] font-mono uppercase text-stone-400">Turnover</span>
            <div className="text-xs font-mono font-bold text-stone-200 tabular-nums whitespace-nowrap">
              रू {marketSummary.turnoverArba.toFixed(2)} Arba
            </div>
          </div>

          <div className="flex items-center gap-1.5 pl-3 border-l border-stone-800/60 text-xs font-mono whitespace-nowrap">
            <span className={`font-semibold ${isLiveNow ? 'text-emerald-400' : 'text-stone-300'}`}>
              {isLiveNow ? 'LIVE' : schedule.tradingDaysLabel}
            </span>
            {onSyncData && (
              <button
                type="button"
                onClick={onSyncData}
                disabled={isSyncing}
                aria-label="Refresh NEPSE data"
                title="Sync latest NEPSE market snapshot"
                className="p-1.5 rounded-md bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-sky-300 transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-sky-400' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Center Zone: Global Stock Search */}
      <div ref={searchRef} className="relative w-32 sm:w-44 xl:w-48 2xl:w-60 shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 absolute left-2.5 text-stone-400 pointer-events-none" />
          <input
            type="text"
            value={tickerQuery}
            onChange={(e) => {
              setTickerQuery(e.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => {
              if (tickerQuery.trim()) setSearchOpen(true);
            }}
            placeholder="Search symbol (NABIL...)"
            className="w-full bg-stone-900/90 border border-stone-800 focus:border-sky-500 rounded-md pl-8 pr-6 py-1.5 text-xs text-white placeholder-stone-500 font-mono transition-colors outline-none"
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
                setSearchOpen(false);
              }}
              aria-label="Clear stock search"
              className="absolute right-1.5 p-0.5 rounded text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {searchOpen && filteredStocks.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-stone-900 border border-stone-800 rounded-lg shadow-2xl overflow-hidden max-h-64 overflow-y-auto z-50">
            <div className="sticky top-0 bg-stone-900/95 px-3 py-1.5 border-b border-stone-800 flex items-center justify-between text-[10px] font-mono text-stone-400">
              <span>Matches ({filteredStocks.length})</span>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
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
                  <div className="text-[11px] text-stone-400 truncate max-w-[160px]">{stock.name}</div>
                </div>
                <div className="text-right font-mono text-xs tabular-nums shrink-0">
                  <div className="text-stone-200">रू {stock.ltp.toFixed(1)}</div>
                  <div
                    className={
                      stock.changePercent >= 0 ? 'text-emerald-400 text-[10px]' : 'text-rose-400 text-[10px]'
                    }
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

      {/* Right Zone: Primary Section Navigation */}
      <nav
        aria-label="Main Navigation"
        className="flex items-center justify-end gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSearchOpen(false);
                onSelectSection(item.id);
              }}
              title={item.title}
              aria-current={isActive ? 'page' : undefined}
              className={`px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                isActive
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/50 font-semibold'
                  : 'bg-transparent text-stone-400 hover:text-stone-100 hover:bg-stone-900 border-transparent'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-sky-400' : 'text-stone-400'}`} />
              {item.shortLabel ? (
                <>
                  <span className="hidden 2xl:inline">{item.label}</span>
                  <span className="2xl:hidden">{item.shortLabel}</span>
                </>
              ) : (
                <span className="hidden sm:inline">{item.label}</span>
              )}
            </button>
          );
        })}

        {hasReport && (
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              onSelectSection('report');
            }}
            aria-current={activeSection === 'report' ? 'page' : undefined}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'report'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-semibold'
                : 'bg-transparent text-emerald-400 hover:bg-stone-900 border-transparent'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">Full Report</span>
            <span className="xl:hidden">Report</span>
          </button>
        )}
      </nav>
    </header>
  );
};
