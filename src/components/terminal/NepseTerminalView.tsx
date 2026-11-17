import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Search,
  ArrowUpDown,
  Filter,
  Sparkles,
  Network,
  ChevronRight,
  ExternalLink,
  Layers,
  Building2,
  DollarSign,
  BarChart3,
  Users,
  PanelRightClose,
  PanelRight,
  ShieldCheck,
  CheckCircle2,
  History,
  Zap,
  Activity,
  RotateCw,
  Bookmark,
  X
} from 'lucide-react';
import { NepseStock, NepseSector, NEPSE_SECTORS, MarketSummary, getNepseScheduleNpt } from '../../data/nepseData';
import {
  computeBrokerAnalytics,
  NepseFloorSheetTrade,
  BrokerPerformance,
  getStockBrokerActivity,
  StockBrokerActivity
} from '../../data/floorsheetData';
import {
  useFloorsheetData,
  useMarketSnapshot,
  useLiveChartPulse,
  useStreamTelemetry
} from '../../services/marketDataService';
import { getDirectConnections, RELATIONSHIP_TYPES } from '../../data/relationshipData';
import { NepseRelationship2DMatrix } from '../brain/NepseRelationship2DMatrix';
import { BrokerFloorAlertTicker } from './BrokerFloorAlertTicker';
import { NepseBrokerIntelligence } from './NepseBrokerIntelligence';
import { NepseOrderBook } from './NepseOrderBook';
import { NepseHistoryTimeline } from './NepseHistoryTimeline';
import { NepseStockHistoryModal } from './NepseStockHistoryModal';
import { SeasonalEarningsHeatmap } from './SeasonalEarningsHeatmap';
import { VolatilityVoltmeter, computeStockVolatility } from './VolatilityVoltmeter';
import { NepseFinancialNewsFeed } from './NepseFinancialNewsFeed';
import { SectorRotationMonitor } from './SectorRotationMonitor';
import { WatchlistTray } from './WatchlistTray';

interface Props {
  stocks: NepseStock[];
  marketSummary: MarketSummary;
  onSelectStock: (stock: NepseStock) => void;
  activeDrawerSymbol?: string | null;
  watchlistSymbols: string[];
  onToggleWatchlist: (symbol: string) => void;
  onClearWatchlist: () => void;
  onExploreRelationships?: (symbol: string) => void;
  onRunAgent?: (symbol: string) => void;
}

type TerminalTab = 'screener' | 'floorsheet' | 'broker_flow' | 'relationships' | 'movers' | 'history' | 'earnings_heatmap' | 'volatility_voltmeter' | 'sector_rotation';

export const NepseTerminalView: React.FC<Props> = ({
  stocks,
  marketSummary,
  onSelectStock,
  activeDrawerSymbol = null,
  watchlistSymbols,
  onToggleWatchlist,
  onClearWatchlist,
  onExploreRelationships,
  onRunAgent,
}) => {
  const [activeTab, setActiveTab] = useState<TerminalTab>('screener');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSector, setSelectedSector] = useState<string>('ALL');
  const [sortField, setSortField] = useState<
    'turnover' | 'changePercent' | 'ltp' | 'volume' | 'marketCapCrores' | 'symbol' | 'name' | 'sector'
  >('turnover');
  const [sortAsc, setSortAsc] = useState(false);

  const [historyModalStock, setHistoryModalStock] = useState<NepseStock | null>(null);

  const { syncStatus } = useMarketSnapshot();
  const streamTelemetry = useStreamTelemetry();
  const [chartPulseMs, setChartPulseMs] = useState<number>(10_000);
  const { pulsedStocks } = useLiveChartPulse(chartPulseMs);
  const effectiveChartStocks = pulsedStocks.length > 0 ? pulsedStocks : stocks;
  const schedule = syncStatus.schedule || getNepseScheduleNpt();
  const isMarketLive = Boolean(syncStatus.isLiveSession) || marketSummary.marketStatus === 'OPEN';

  const {
    trades: floorsheetTrades,
    brokers: floorsheetBrokers,
    date: floorsheetDate,
    availableDates: floorsheetDates,
    brokersMaskedIntraday: fsBrokersMasked,
    loadFloorsheet
  } = useFloorsheetData();

  // Side-panel stock selection, mode & visibility
  const [selectedPanelStock, setSelectedPanelStock] = useState<NepseStock | null>(() => stocks[0] || null);
  React.useEffect(() => {
    if (!selectedPanelStock && stocks.length > 0) {
      setSelectedPanelStock(stocks[0]);
    } else if (selectedPanelStock && stocks.length > 0) {
      const updated = stocks.find((s) => s.symbol === selectedPanelStock.symbol);
      if (updated && updated !== selectedPanelStock) {
        setSelectedPanelStock(updated);
      }
    }
  }, [stocks, selectedPanelStock]);

  const [showBrokerPanel, setShowBrokerPanel] = useState(true);
  const [panelMode, setPanelMode] = useState<'broker_activity' | 'order_book' | 'news_feed'>('broker_activity');

  // Floorsheet specific filters & pagination
  const [fsSymbolFilter, setFsSymbolFilter] = useState('');
  const [fsBrokerFilter, setFsBrokerFilter] = useState<string>('ALL');
  const [fsPage, setFsPage] = useState(0);
  const [fsLiveAuto, setFsLiveAuto] = useState(false);
  const FS_PAGE_SIZE = 100;

  React.useEffect(() => {
    setFsPage(0);
  }, [fsSymbolFilter, fsBrokerFilter, floorsheetDate]);

  React.useEffect(() => {
    if (activeTab !== 'floorsheet' || !fsLiveAuto) return;
    // Unified WS/SSE backend pulse delivers real-time floorsheet deltas automatically; only fallback-poll cache if disconnected
    if (streamTelemetry.status === 'LIVE') return;
    const pull = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadFloorsheet({
        symbol: fsSymbolFilter.trim().toUpperCase() || undefined,
        limit: 2500,
        live: false
      });
    };
    pull();
    const timer = setInterval(pull, 5000);
    return () => clearInterval(timer);
  }, [activeTab, fsLiveAuto, fsSymbolFilter, loadFloorsheet, streamTelemetry.status]);

  // Broker analytics strictly from real floorsheet trades
  const brokerAnalytics: BrokerPerformance[] = useMemo(() => {
    return computeBrokerAnalytics(floorsheetTrades, floorsheetBrokers);
  }, [floorsheetTrades, floorsheetBrokers]);

  // Selected Stock's Broker Activity
  const stockBrokerActivity: StockBrokerActivity = useMemo(() => {
    const sym = selectedPanelStock?.symbol || stocks[0]?.symbol || '';
    return getStockBrokerActivity(sym, floorsheetTrades, floorsheetBrokers);
  }, [selectedPanelStock, stocks, floorsheetTrades, floorsheetBrokers]);

  // Selected Stock's Direct Central Brain Ties
  const directConnections = useMemo(() => {
    if (!selectedPanelStock) return [];
    const res = getDirectConnections(`stock_${selectedPanelStock.symbol}`);
    return res ? res.edges : [];
  }, [selectedPanelStock]);

  // Filtered & Sorted Stocks
  const filteredStocks = useMemo(() => {
    return stocks
      .filter((s) => {
        const matchesSearch =
          s.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesSector =
          selectedSector === 'ALL' || s.sector === selectedSector;
        return matchesSearch && matchesSector;
      })
      .sort((a, b) => {
        const factor = sortAsc ? 1 : -1;
        if (sortField === 'symbol' || sortField === 'name' || sortField === 'sector') {
          return a[sortField].localeCompare(b[sortField]) * factor;
        }
        return ((a[sortField] as number) - (b[sortField] as number)) * factor;
      });
  }, [stocks, searchQuery, selectedSector, sortField, sortAsc]);

  // Floorsheet trades filtered
  const filteredTrades = useMemo(() => {
    return floorsheetTrades.filter((t) => {
      const matchSym = fsSymbolFilter
        ? t.symbol.toLowerCase().includes(fsSymbolFilter.toLowerCase())
        : true;
      const matchBroker =
        fsBrokerFilter === 'ALL'
          ? true
          : t.buyerBroker === Number(fsBrokerFilter) ||
            t.sellerBroker === Number(fsBrokerFilter);
      return matchSym && matchBroker;
    });
  }, [floorsheetTrades, fsSymbolFilter, fsBrokerFilter]);

  // Movers calculation
  const topGainers = useMemo(
    () => [...stocks].sort((a, b) => b.changePercent - a.changePercent).slice(0, 8),
    [stocks]
  );
  const topLosers = useMemo(
    () => [...stocks].sort((a, b) => a.changePercent - b.changePercent).slice(0, 8),
    [stocks]
  );
  const turnoverLeaders = useMemo(
    () => [...stocks].sort((a, b) => b.turnover - a.turnover).slice(0, 8),
    [stocks]
  );

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const sectorList = ['ALL', ...Object.keys(NEPSE_SECTORS)];
  const watchlistSet = useMemo(() => new Set(watchlistSymbols), [watchlistSymbols]);

  return (
    <div className="w-full min-h-full bg-[#090b0e] text-stone-200 font-sans pb-16">
      {/* Top High-Density Market Tape Banner */}
      <div className="border-b border-stone-800/80 bg-stone-950/70 px-4 py-2.5 backdrop-blur flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-6 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-stone-400">NEPSE Index</span>
            <span className="font-mono tabular-nums font-bold text-white text-sm">
              {marketSummary.nepseIndex.toFixed(2)}
            </span>
            <span
              className={`font-mono tabular-nums font-semibold flex items-center text-xs ${
                marketSummary.nepseChange >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {marketSummary.nepseChange >= 0 ? '+' : ''}
              {marketSummary.nepseChange.toFixed(2)} ({marketSummary.nepseChangePercent.toFixed(2)}%)
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-stone-400 border-l border-stone-800 pl-6">
            <span>Turnover</span>
            <span className="font-mono tabular-nums text-stone-100 font-medium">
              रू {marketSummary.turnoverArba.toFixed(2)} Arba
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-stone-400 border-l border-stone-800 pl-6">
            <span>Market Breadth</span>
            <span className="font-mono tabular-nums text-emerald-400 font-medium">
              {stocks.filter((s) => s.change > 0).length} Up
            </span>
            <span className="text-stone-600">/</span>
            <span className="font-mono tabular-nums text-rose-400 font-medium">
              {stocks.filter((s) => s.change < 0).length} Down
            </span>
            <span className="text-stone-600">/</span>
            <span className="font-mono tabular-nums text-stone-400 font-medium">
              {stocks.filter((s) => s.change === 0).length} Unch.
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-stone-400 border-l border-stone-800 pl-6">
            <span>Listed Universe</span>
            <span className="font-mono tabular-nums text-sky-400 font-semibold">
              {stocks.length} Companies
            </span>
            <span className="text-stone-500">·</span>
            <span>{Object.keys(NEPSE_SECTORS).length} Sectors</span>
          </div>

          <button
            onClick={() => setActiveTab('volatility_voltmeter')}
            className="hidden xl:flex items-center gap-2 border-l border-stone-800 pl-6 hover:opacity-80 transition-opacity text-left"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-stone-400">Volatility Voltmeter</span>
            <span className="font-mono tabular-nums font-bold text-amber-400 text-xs px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/30">
              LIVE SCANNER
            </span>
          </button>
        </div>

        {/* Quick Search */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
          <input
            type="text"
            placeholder={`Search ${stocks.length} stocks...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-900/90 border border-stone-700/80 rounded-md text-white placeholder-stone-400 focus:outline-none focus:border-sky-500 font-mono"
          />
        </div>
      </div>

      {/* Real-Time Broker Floor Alert Ticker */}
      <BrokerFloorAlertTicker />

      {/* Main Terminal Container */}
      <div className="max-w-[1780px] mx-auto px-4 pt-4">
        {/* Navigation Tabs (Interactive Segmented Control) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-3 mb-4">
          <div className="flex items-center gap-1.5 p-1 bg-stone-950 border border-stone-800 rounded-lg overflow-x-auto">
            <button
              onClick={() => setActiveTab('screener')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'screener'
                  ? 'bg-stone-800 text-white shadow-sm font-semibold'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Stock Screener ({filteredStocks.length})
            </button>
            <button
              onClick={() => setActiveTab('floorsheet')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'floorsheet'
                  ? 'bg-stone-800 text-white shadow-sm font-semibold'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Live Floor Sheet ({filteredTrades.length} Trades)
            </button>
            <button
              onClick={() => setActiveTab('broker_flow')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'broker_flow'
                  ? 'bg-stone-800 text-white shadow-sm font-semibold'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Broker Money Flow
            </button>
            <button
              onClick={() => setActiveTab('relationships')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'relationships'
                  ? 'bg-sky-500 text-black shadow-sm font-bold'
                  : 'text-sky-400 hover:text-sky-300'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>Relationship Matrix</span>
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'history'
                  ? 'bg-amber-500 text-black shadow-sm font-bold'
                  : 'text-amber-400 hover:text-amber-300'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>NEPSE All-Time History (33 Yrs)</span>
            </button>
            <button
              onClick={() => setActiveTab('earnings_heatmap')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'earnings_heatmap'
                  ? 'bg-emerald-500 text-black shadow-sm font-bold'
                  : 'text-emerald-400 hover:text-emerald-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Seasonal Earnings Heatmap</span>
            </button>
            <button
              onClick={() => setActiveTab('volatility_voltmeter')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'volatility_voltmeter'
                  ? 'bg-amber-500 text-black shadow-sm font-bold'
                  : 'text-amber-400 hover:text-amber-300'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Volatility Voltmeter</span>
            </button>
            <button
              onClick={() => setActiveTab('sector_rotation')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'sector_rotation'
                  ? 'bg-purple-500 text-white shadow-sm font-bold'
                  : 'text-purple-400 hover:text-purple-300'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Sector Rotation Monitor</span>
            </button>
            <button
              onClick={() => setActiveTab('movers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'movers'
                  ? 'bg-stone-800 text-white shadow-sm font-semibold'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Market Movers
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-stone-400">
            {activeTab === 'screener' && (
              <button
                onClick={() => setShowBrokerPanel(!showBrokerPanel)}
                className="px-2.5 py-1 rounded bg-stone-900 border border-stone-800 hover:border-stone-700 text-stone-300 hover:text-white flex items-center gap-1.5 transition-colors font-mono"
              >
                {showBrokerPanel ? (
                  <>
                    <PanelRightClose className="w-3.5 h-3.5 text-sky-400" />
                    <span>Hide Broker Panel</span>
                  </>
                ) : (
                  <>
                    <PanelRight className="w-3.5 h-3.5 text-sky-400" />
                    <span>Show Broker Panel</span>
                  </>
                )}
              </button>
            )}
            <select
              aria-label="Terminal Recharts pulse cadence"
              value={chartPulseMs}
              onChange={(e) => setChartPulseMs(Number(e.target.value))}
              className="hidden sm:block bg-stone-900 border border-stone-800 rounded px-2 py-1 text-[11px] font-mono text-sky-300 outline-none cursor-pointer"
            >
              <option value={5000}>Charts: 5s pulse</option>
              <option value={10000}>Charts: 10s pulse</option>
              <option value={15000}>Charts: 15s pulse</option>
            </select>
            <div className="hidden sm:flex items-center gap-2">
              <span>Trading Hours:</span>
              <span className={`font-mono font-semibold ${isMarketLive ? 'text-emerald-400' : 'text-amber-400'}`}>
                {isMarketLive ? 'LIVE Continuous Matching' : 'Market Closed'}
              </span>
              <span className="text-stone-600">·</span>
              <span className="font-mono text-stone-400">{schedule.tradingDaysLabel} {schedule.hoursLabel}</span>
            </div>
          </div>
        </div>

        {/* TAB 1: 100+ STOCK SCREENER WITH WATCHLIST TRAY & BROKER FLOOR ACTIVITY SIDE-PANEL */}
        {activeTab === 'screener' && (
          <div className="space-y-3">
            {/* Dedicated Selected Tickers Watchlist Tray */}
            <WatchlistTray
              stocks={stocks}
              watchlistSymbols={watchlistSymbols}
              activeInspectorSymbol={showBrokerPanel && selectedPanelStock ? selectedPanelStock.symbol : null}
              activeDrawerSymbol={activeDrawerSymbol}
              onToggleWatchlist={onToggleWatchlist}
              onClearWatchlist={onClearWatchlist}
              onFocusInspector={(stk) => {
                setSelectedPanelStock(stk);
                setShowBrokerPanel(true);
              }}
              onInspectDrawer={(stk) => {
                setSelectedPanelStock(stk);
                onSelectStock(stk);
              }}
            />

            {/* Sector Filters Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-thin">
              <span className="text-xs text-stone-400 shrink-0 mr-1 flex items-center gap-1">
                <Filter className="w-3 h-3" /> Sectors:
              </span>
              {sectorList.map((sec) => {
                const isSelected = selectedSector === sec;
                const count =
                  sec === 'ALL'
                    ? stocks.length
                    : stocks.filter((s) => s.sector === sec).length;
                return (
                  <button
                    key={sec}
                    onClick={() => setSelectedSector(sec)}
                    className={`whitespace-nowrap shrink-0 px-2.5 py-1 text-xs rounded transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/50 font-semibold'
                        : 'bg-stone-900/60 text-stone-400 hover:text-stone-200 border border-stone-800/80'
                    }`}
                  >
                    {sec} <span className="font-mono text-[10px] text-stone-400">({count})</span>
                  </button>
                );
              })}
            </div>

            {/* Split Screen: Left Table + Right Broker Activity Side-Panel */}
            <div className="flex flex-col xl:flex-row gap-4 items-start">
              {/* Left High-Density Stock Table */}
              <div className="flex-1 w-full min-w-0 border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80 shadow-md">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-900/80 text-stone-400 uppercase text-[11px] font-mono tracking-wider border-b border-stone-800">
                      <tr>
                        <th className="py-2.5 px-2.5 text-center w-9" title="Pin ticker to Watchlist">
                          Pin
                        </th>
                        <th
                          className="py-2.5 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleSort('symbol')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Symbol</span>
                            <ArrowUpDown className={`w-3 h-3 ${sortField === 'symbol' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2.5 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleSort('name')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Company Name</span>
                            <ArrowUpDown className={`w-3 h-3 ${sortField === 'name' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2.5 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleSort('sector')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Sector</span>
                            <ArrowUpDown className={`w-3 h-3 ${sortField === 'sector' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2.5 px-3 text-right cursor-pointer hover:text-white"
                          onClick={() => handleSort('ltp')}
                        >
                          <div className="flex items-center justify-end gap-1">
                            <span>LTP (रू)</span>
                            <ArrowUpDown className="w-3 h-3" />
                          </div>
                        </th>
                        <th
                          className="py-2.5 px-3 text-right cursor-pointer hover:text-white"
                          onClick={() => handleSort('changePercent')}
                        >
                          <div className="flex items-center justify-end gap-1">
                            <span>Change %</span>
                            <ArrowUpDown className="w-3 h-3" />
                          </div>
                        </th>
                        <th className="py-2.5 px-3 text-right">Day High/Low</th>
                        <th className="py-2.5 px-3 text-center min-w-[120px]">52-Week Range</th>
                        <th
                          className="py-2.5 px-3 text-right cursor-pointer hover:text-white"
                          onClick={() => handleSort('volume')}
                        >
                          <div className="flex items-center justify-end gap-1">
                            <span>Volume</span>
                            <ArrowUpDown className="w-3 h-3" />
                          </div>
                        </th>
                        <th
                          className="py-2.5 px-3 text-right cursor-pointer hover:text-white"
                          onClick={() => handleSort('turnover')}
                        >
                          <div className="flex items-center justify-end gap-1">
                            <span>Turnover</span>
                            <ArrowUpDown className="w-3 h-3" />
                          </div>
                        </th>
                        <th className="py-2.5 px-3 text-right">P/E</th>
                        <th className="py-2.5 px-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900">
                      {filteredStocks.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-12 text-center text-stone-400 font-sans">
                            No stocks found matching &quot;{searchQuery}&quot; in sector &quot;{selectedSector}&quot;
                          </td>
                        </tr>
                      ) : (
                        filteredStocks.map((stock) => {
                          const isPos = stock.changePercent >= 0;
                          const isPanelActive = showBrokerPanel && selectedPanelStock?.symbol === stock.symbol;
                          const isPinned = watchlistSet.has(stock.symbol);
                          const range52wPercent = Math.min(
                            100,
                            Math.max(
                              0,
                              ((stock.ltp - stock.low52w) / (stock.high52w - stock.low52w || 1)) * 100
                            )
                          );

                          // Volatility pulse calculation
                          const vol = computeStockVolatility(stock, 1);
                          const isBullishSurge = vol.surgeType === 'BULLISH_SURGE';
                          const isBearishPlunge = vol.surgeType === 'BEARISH_PLUNGE';

                          let pulseRowClass = '';
                          if (isBullishSurge) {
                            pulseRowClass = 'bg-emerald-950/35 text-emerald-200';
                          } else if (isBearishPlunge) {
                            pulseRowClass = 'bg-rose-950/35 text-rose-200';
                          } else if (isPanelActive) {
                            pulseRowClass = 'bg-sky-950/35 ring-1 ring-inset ring-sky-500/40';
                          } else {
                            pulseRowClass = 'hover:bg-stone-900/60';
                          }

                          return (
                            <tr
                              key={stock.symbol}
                              onClick={() => {
                                setSelectedPanelStock(stock);
                                setShowBrokerPanel(true);
                              }}
                              className={`transition-colors cursor-pointer group ${pulseRowClass}`}
                            >
                              <td className="py-2.5 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => onToggleWatchlist(stock.symbol)}
                                  aria-label={isPinned ? `Unpin ${stock.symbol} from watchlist` : `Pin ${stock.symbol} to watchlist`}
                                  title={isPinned ? 'Remove from Watchlist' : 'Pin to Watchlist'}
                                  className={`p-1 rounded transition-colors cursor-pointer ${
                                    isPinned
                                      ? 'text-amber-400 bg-amber-500/15'
                                      : 'text-stone-500 hover:text-amber-300 hover:bg-stone-800/80'
                                  }`}
                                >
                                  <Bookmark className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-400' : ''}`} />
                                </button>
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-white text-sm">
                                <div className="flex items-center gap-1.5">
                                  <span>{stock.symbol}</span>
                                  {isBullishSurge && (
                                    <span className="inline-flex items-center px-1 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-500/30 text-emerald-300 border border-emerald-400/50 gap-0.5">
                                      <Zap className="w-2.5 h-2.5" />
                                      <span>+{vol.delta15m}%</span>
                                    </span>
                                  )}
                                  {isBearishPlunge && (
                                    <span className="inline-flex items-center px-1 py-0.5 rounded text-[9px] font-mono font-bold bg-rose-500/30 text-rose-300 border border-rose-400/50 animate-pulse gap-0.5">
                                      <Zap className="w-2.5 h-2.5" />
                                      <span>{vol.delta15m}%</span>
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-stone-300 font-medium max-w-[190px] truncate">
                                {stock.name}
                              </td>
                              <td className="py-2.5 px-3 text-stone-400 text-[11px] whitespace-nowrap">
                                {stock.sector}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-stone-100 text-sm">
                                {stock.ltp.toLocaleString('en-US', { minimumFractionDigits: 1 })}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                                  isPos ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {isPos ? '+' : ''}
                                {stock.change.toFixed(1)} ({isPos ? '+' : ''}
                                {stock.changePercent.toFixed(2)}%)
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-400 text-[11px]">
                                {stock.high.toFixed(1)} / {stock.low.toFixed(1)}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="w-full flex items-center gap-1 text-[10px] font-mono tabular-nums text-stone-400">
                                  <span>{stock.low52w}</span>
                                  <div className="flex-1 h-1.5 bg-stone-800 rounded-full relative overflow-hidden">
                                    <div
                                      className="h-full bg-sky-500 rounded-full"
                                      style={{ width: `${range52wPercent}%` }}
                                    />
                                  </div>
                                  <span>{stock.high52w}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-300">
                                {stock.volume.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-200 font-medium whitespace-nowrap">
                                {stock.turnover >= 10000000
                                  ? `${(stock.turnover / 10000000).toFixed(2)} Cr`
                                  : `${(stock.turnover / 100000).toFixed(1)} L`}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-400">
                                {(() => {
                                  const effectivePe = stock.peRatio > 0 ? stock.peRatio : stock.eps > 0 ? stock.ltp / stock.eps : 0;
                                  return effectivePe > 0 ? `${effectivePe.toFixed(1)}x` : 'N/A';
                                })()}
                              </td>
                              <td className="py-2.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => onSelectStock(stock)}
                                    className="px-2 py-0.5 text-[11px] rounded bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors"
                                  >
                                    Inspect
                                  </button>
                                  <button
                                    onClick={() => setHistoryModalStock(stock)}
                                    className="px-2 py-0.5 text-[11px] rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 transition-colors font-mono flex items-center gap-1"
                                    title="View Full Historical Charts & Dividends"
                                  >
                                    <History className="w-3 h-3" />
                                    <span>History</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right Side-Panel: SINGLE-STOCK FLOOR INSPECTOR */}
              {showBrokerPanel && selectedPanelStock && (
                <div className="w-full xl:w-[410px] shrink-0 border border-stone-800 rounded-lg p-4 bg-stone-950/90 shadow-xl space-y-4">
                  {/* Clear Inspector Context Header */}
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-800">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-wider text-stone-400">
                        Single-Stock Floor Inspector
                      </div>
                      <div className="text-xs font-mono font-bold text-white">
                        {selectedPanelStock.symbol} · {panelMode === 'broker_activity' ? 'Broker Flow' : panelMode === 'order_book' ? 'Order Book' : 'News'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(selectedPanelStock.symbol)}
                        className={`px-2 py-1 rounded text-[11px] font-mono flex items-center gap-1 border transition-colors cursor-pointer ${
                          watchlistSet.has(selectedPanelStock.symbol)
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-stone-900 hover:bg-stone-800 text-stone-300 border-stone-800'
                        }`}
                        title={watchlistSet.has(selectedPanelStock.symbol) ? 'Remove from Watchlist' : 'Pin to Watchlist'}
                      >
                        <Bookmark className={`w-3 h-3 ${watchlistSet.has(selectedPanelStock.symbol) ? 'fill-amber-400 text-amber-400' : ''}`} />
                        <span>{watchlistSet.has(selectedPanelStock.symbol) ? 'Pinned' : 'Pin'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBrokerPanel(false)}
                        aria-label="Close floor inspector panel"
                        title="Hide Inspector Panel"
                        className="p-1 rounded bg-stone-900 hover:bg-stone-800 text-stone-400 hover:text-white border border-stone-800 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Mode Selector Toggle */}
                  <div className="flex items-center gap-1 p-1 bg-stone-900 rounded-lg border border-stone-800 text-[11px] font-mono">
                    <button
                      onClick={() => setPanelMode('broker_activity')}
                      className={`flex-1 py-1.5 rounded transition-colors text-center ${
                        panelMode === 'broker_activity'
                          ? 'bg-sky-500 text-black font-bold shadow-sm'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      Broker Activity
                    </button>
                    <button
                      onClick={() => setPanelMode('order_book')}
                      className={`flex-1 py-1.5 rounded transition-colors text-center ${
                        panelMode === 'order_book'
                          ? 'bg-emerald-500 text-black font-bold shadow-sm'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      Order Book
                    </button>
                    <button
                      onClick={() => setPanelMode('news_feed')}
                      className={`flex-1 py-1.5 rounded transition-colors text-center ${
                        panelMode === 'news_feed'
                          ? 'bg-amber-500 text-black font-bold shadow-sm'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      News Feed
                    </button>
                  </div>

                  {/* Panel Header with Selected Stock Summary */}
                  <div className="border-b border-stone-800 pb-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-sky-400" />
                        <span className="font-mono text-base font-bold text-white">
                          {selectedPanelStock.symbol}
                        </span>
                        <span className="text-[11px] text-stone-400">· {selectedPanelStock.sector}</span>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                          stockBrokerActivity.sentiment === 'ACCUMULATION'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : stockBrokerActivity.sentiment === 'DISTRIBUTION'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : 'bg-stone-800 text-stone-300'
                        }`}
                      >
                        {stockBrokerActivity.sentiment === 'ACCUMULATION'
                          ? 'NET ACCUMULATION'
                          : stockBrokerActivity.sentiment === 'DISTRIBUTION'
                          ? 'NET DISTRIBUTION'
                          : 'BALANCED FLOW'}
                      </span>
                    </div>

                    <div className="text-xs text-stone-300 truncate mb-2">
                      {selectedPanelStock.name}
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2 bg-stone-900/60 rounded border border-stone-800/80 text-xs font-mono">
                      <div>
                        <span className="text-[10px] text-stone-400">LTP / Change</span>
                        <div className="font-bold text-white text-sm">
                          रू {selectedPanelStock.ltp.toFixed(1)}{' '}
                          <span
                            className={`text-xs ${
                              selectedPanelStock.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            ({selectedPanelStock.changePercent >= 0 ? '+' : ''}
                            {selectedPanelStock.changePercent.toFixed(2)}%)
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-stone-400 font-mono">Net Turnover</span>
                        <div
                          className={`font-bold text-sm tabular-nums ${
                            stockBrokerActivity.netAmount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {stockBrokerActivity.netAmount >= 0 ? '+' : ''}रू{' '}
                          {(stockBrokerActivity.netAmount / 100000).toFixed(1)} Lakhs
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Panel Mode Content */}
                  {panelMode === 'news_feed' ? (
                    <NepseFinancialNewsFeed
                      selectedStock={selectedPanelStock}
                      onSelectStock={(s) => {
                        setSelectedPanelStock(s);
                        onSelectStock(s);
                      }}
                      stocks={stocks}
                    />
                  ) : panelMode === 'order_book' ? (
                    <NepseOrderBook stock={selectedPanelStock} />
                  ) : (
                    <>
                      {stockBrokerActivity.brokersMaskedIntraday ? (
                        <div className="p-3 bg-stone-900/50 border border-amber-500/30 rounded-lg text-[11px] font-mono text-amber-300 leading-relaxed">
                          NEPSE masks buyer/seller broker IDs during active intraday trading hours. Broker accumulation clusters populate automatically once NEPSE publishes unmasked floorsheet settlements (~15:15 NPT).
                        </div>
                      ) : (
                        <>
                          {/* Top Buying Broker Clusters */}
                          <div>
                            <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-stone-800/80">
                              <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                                <TrendingUp className="w-3.5 h-3.5" />
                                <span>Top Buying Broker Clusters</span>
                              </span>
                              <span className="text-[10px] font-mono text-stone-400">
                                {stockBrokerActivity.totalBuyShares.toLocaleString()} shares
                              </span>
                            </div>
                            <div className="space-y-2">
                              {stockBrokerActivity.topBuyers.map((b) => (
                                <div
                                  key={b.brokerNo}
                                  className="p-2 bg-stone-900/40 rounded border border-stone-800/60 text-xs font-mono space-y-1"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-emerald-400">Broker #{b.brokerNo}</span>
                                    <span className="text-stone-300">
                                      रू {(b.amount / 100000).toFixed(1)} L ({b.shares.toLocaleString()} sh)
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-[11px] text-stone-400 font-sans">
                                    <span className="truncate max-w-[210px]">{b.name}</span>
                                    <span className="font-mono text-emerald-300 font-bold">{b.percent.toFixed(0)}%</span>
                                  </div>
                                  <div className="w-full h-1 bg-stone-800 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-500 rounded-full"
                                      style={{ width: `${b.percent}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Top Selling Broker Clusters */}
                          <div>
                            <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-stone-800/80">
                              <span className="text-xs font-semibold text-rose-400 flex items-center gap-1.5">
                                <TrendingDown className="w-3.5 h-3.5" />
                                <span>Top Selling Broker Clusters</span>
                              </span>
                              <span className="text-[10px] font-mono text-stone-400">
                                {stockBrokerActivity.totalSellShares.toLocaleString()} shares
                              </span>
                            </div>
                            <div className="space-y-2">
                              {stockBrokerActivity.topSellers.map((b) => (
                                <div
                                  key={b.brokerNo}
                                  className="p-2 bg-stone-900/40 rounded border border-stone-800/60 text-xs font-mono space-y-1"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-rose-400">Broker #{b.brokerNo}</span>
                                    <span className="text-stone-300">
                                      रू {(b.amount / 100000).toFixed(1)} L ({b.shares.toLocaleString()} sh)
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-[11px] text-stone-400 font-sans">
                                    <span className="truncate max-w-[210px]">{b.name}</span>
                                    <span className="font-mono text-rose-300 font-bold">{b.percent.toFixed(0)}%</span>
                                  </div>
                                  <div className="w-full h-1 bg-stone-800 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-rose-500 rounded-full"
                                      style={{ width: `${b.percent}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {/* Matched Direct Trades */}
                      {stockBrokerActivity.matchedDirectTrades.length > 0 && (
                        <div>
                          <span className="text-xs font-semibold text-white block mb-1.5">
                            Matched Direct Trade Executions
                          </span>
                          <div className="space-y-1.5 max-h-36 overflow-y-auto no-scrollbar font-mono text-xs">
                            {stockBrokerActivity.matchedDirectTrades.map((t) => (
                              <div
                                key={t.tradeId}
                                className="p-1.5 bg-stone-900/30 rounded border border-stone-800/60 flex items-center justify-between text-[11px]"
                              >
                                <span className="text-stone-400">{t.time}</span>
                                <span>
                                  {t.buyerBroker > 0 && t.sellerBroker > 0 ? (
                                    <>
                                      <span className="text-emerald-400 font-bold">#{t.buyerBroker}</span> &rarr;{' '}
                                      <span className="text-rose-400 font-bold">#{t.sellerBroker}</span>
                                    </>
                                  ) : (
                                    <span className="text-amber-300 font-bold">LIVE MATCH</span>
                                  )}
                                </span>
                                <span className="text-stone-200">
                                  {t.quantity.toLocaleString()} @ {t.rate.toFixed(1)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Central Brain 2D Direct Ties */}
                      {directConnections.length > 0 && (
                        <div className="pt-2 border-t border-stone-800/80">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-semibold text-sky-400 flex items-center gap-1.5">
                              <Network className="w-3.5 h-3.5" />
                              <span>Central Brain Verified Ties</span>
                            </span>
                            <span className="text-[10px] text-stone-400 font-mono">
                              {directConnections.length} Nexus Links
                            </span>
                          </div>
                          <div className="space-y-1 max-h-32 overflow-y-auto no-scrollbar">
                            {directConnections.slice(0, 3).map(({ neighbor, edge }) => (
                              <div
                                key={edge.id}
                                className="p-1.5 bg-stone-900/40 rounded text-xs flex items-center justify-between"
                              >
                                <span className="font-semibold text-stone-200 truncate max-w-[170px]">
                                  {neighbor.label}
                                </span>
                                <span className="text-[10px] font-mono text-sky-300 px-1 py-0.5 rounded bg-sky-950/60 border border-sky-800/60">
                                  {edge.label}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* Action Buttons */}
                  <div className="pt-2 border-t border-stone-800/80 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => onSelectStock(selectedPanelStock)}
                      className="py-1.5 px-2 rounded bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs transition-colors shadow-sm"
                    >
                      Inspect Stock
                    </button>
                    {onExploreRelationships && (
                      <button
                        onClick={() => onExploreRelationships(selectedPanelStock.symbol)}
                        className="py-1.5 px-2 rounded bg-stone-900 hover:bg-stone-800 text-sky-300 border border-sky-500/40 text-xs transition-colors flex items-center justify-center gap-1 font-mono"
                      >
                        <Network className="w-3.5 h-3.5" />
                        <span>2D Graph</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: LIVE FLOOR SHEET */}
        {activeTab === 'floorsheet' && (
          <div className="space-y-4">
            {/* Filter controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-stone-950 border border-stone-800 rounded-lg">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-stone-400">Filter Symbol:</span>
                  <input
                    type="text"
                    placeholder="e.g. NABIL, UPPER"
                    value={fsSymbolFilter}
                    onChange={(e) => setFsSymbolFilter(e.target.value)}
                    className="px-2.5 py-1 bg-stone-900 border border-stone-700 rounded text-white text-xs w-36 uppercase focus:outline-none focus:border-sky-500 font-mono"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-stone-400">Filter Broker:</span>
                  <select
                    value={fsBrokerFilter}
                    onChange={(e) => setFsBrokerFilter(e.target.value)}
                    className="px-2.5 py-1 bg-stone-900 border border-stone-700 rounded text-white text-xs focus:outline-none focus:border-sky-500"
                  >
                    <option value="ALL">All Brokers ({Object.keys(floorsheetBrokers).length})</option>
                    {Object.values(floorsheetBrokers).map((b) => (
                      <option key={b.brokerNo} value={b.brokerNo}>
                        #{b.brokerNo} - {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                {floorsheetDates.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-stone-400">Session:</span>
                    <select
                      value={floorsheetDate}
                      onChange={(e) => void loadFloorsheet({ date: e.target.value, limit: 2500 })}
                      className="px-2.5 py-1 bg-stone-900 border border-stone-700 rounded text-sky-300 text-xs focus:outline-none focus:border-sky-500 font-mono"
                    >
                      {floorsheetDates.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap text-xs text-stone-400 font-mono">
                <button
                  type="button"
                  onClick={() => setFsLiveAuto((v) => !v)}
                  className={`px-2.5 py-1 rounded border text-[11px] font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                    fsLiveAuto
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-stone-900 border-stone-700 text-stone-300 hover:text-white'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${fsLiveAuto ? 'bg-emerald-400 animate-pulse' : 'bg-stone-500'}`} />
                  <span>{fsLiveAuto ? 'Live Tape ON (2s)' : 'Live Tape OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadFloorsheet({ symbol: fsSymbolFilter.trim().toUpperCase() || undefined, limit: 2500, live: true })}
                  className="px-2.5 py-1 rounded bg-stone-900 border border-stone-700 hover:border-sky-500/60 text-sky-300 text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Pull Latest</span>
                </button>
                <span>
                  Page {fsPage + 1}/{Math.max(1, Math.ceil(filteredTrades.length / FS_PAGE_SIZE))} · {filteredTrades.length} trades ({floorsheetDate || 'Active Session'})
                </span>
              </div>
            </div>

            {fsBrokersMasked && (
              <div className="px-3.5 py-2 rounded-lg bg-amber-950/30 border border-amber-500/30 text-amber-300 text-xs font-mono">
                Intraday live prints stream with NEPSE masked clearing counterparties until official post-close settlement reconciliation (~15:15 NPT).
              </div>
            )}

            {/* Floorsheet Ledger Table */}
            <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80 shadow-md">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-900/80 text-stone-400 uppercase text-[11px] font-mono tracking-wider border-b border-stone-800">
                    <tr>
                      <th className="py-2.5 px-3">Trade ID</th>
                      <th className="py-2.5 px-3">Time (NPT)</th>
                      <th className="py-2.5 px-3">Symbol</th>
                      <th className="py-2.5 px-3 text-right">Buyer Broker</th>
                      <th className="py-2.5 px-3 text-right">Seller Broker</th>
                      <th className="py-2.5 px-3 text-right">Quantity</th>
                      <th className="py-2.5 px-3 text-right">Rate (रू)</th>
                      <th className="py-2.5 px-3 text-right">Total Amount (रू)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900 font-mono">
                    {filteredTrades
                      .slice(fsPage * FS_PAGE_SIZE, (fsPage + 1) * FS_PAGE_SIZE)
                      .map((t) => {
                        const buyer = floorsheetBrokers[t.buyerBroker];
                        const seller = floorsheetBrokers[t.sellerBroker];
                        return (
                          <tr key={t.tradeId} className="hover:bg-stone-900/50 transition-colors">
                            <td className="py-2 px-3 text-stone-400 text-[11px]">#{t.tradeId}</td>
                            <td className="py-2 px-3 text-stone-400">{t.time}</td>
                            <td className="py-2 px-3 font-bold text-white font-sans">{t.symbol}</td>
                            <td className="py-2 px-3 text-right">
                              {t.buyerBroker > 0 ? (
                                <>
                                  <span className="text-emerald-400 font-bold">#{t.buyerBroker}</span>{' '}
                                  <span className="text-stone-400 text-[11px] font-sans">
                                    ({buyer ? buyer.name.split(' ')[0] : 'Broker'})
                                  </span>
                                </>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                                  LIVE MATCH
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right">
                              {t.sellerBroker > 0 ? (
                                <>
                                  <span className="text-rose-400 font-bold">#{t.sellerBroker}</span>{' '}
                                  <span className="text-stone-400 text-[11px] font-sans">
                                    ({seller ? seller.name.split(' ')[0] : 'Broker'})
                                  </span>
                                </>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                                  LIVE MATCH
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right text-stone-200">
                              {t.quantity.toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-right text-stone-100 font-semibold">
                              {t.rate.toFixed(1)}
                            </td>
                            <td className="py-2 px-3 text-right text-sky-300 font-bold">
                              रू {t.amount.toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              {filteredTrades.length > FS_PAGE_SIZE && (
                <div className="px-4 py-2.5 bg-stone-900/70 border-t border-stone-800 flex items-center justify-between text-xs font-mono">
                  <button
                    type="button"
                    disabled={fsPage === 0}
                    onClick={() => setFsPage((p) => Math.max(0, p - 1))}
                    className="px-3 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 disabled:opacity-40 hover:border-sky-500 cursor-pointer"
                  >
                    Previous 100
                  </button>
                  <span className="text-stone-400">
                    Showing {fsPage * FS_PAGE_SIZE + 1}–{Math.min((fsPage + 1) * FS_PAGE_SIZE, filteredTrades.length)} of {filteredTrades.length}
                  </span>
                  <button
                    type="button"
                    disabled={(fsPage + 1) * FS_PAGE_SIZE >= filteredTrades.length}
                    onClick={() => setFsPage((p) => p + 1)}
                    className="px-3 py-1 rounded bg-stone-900 border border-stone-700 text-stone-200 disabled:opacity-40 hover:border-sky-500 cursor-pointer"
                  >
                    Next 100
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: BROKER MONEY FLOW ANALYTICS */}
        {activeTab === 'broker_flow' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Net Accumulators */}
              <div className="border border-stone-800 rounded-lg p-4 bg-stone-950/80">
                <div className="flex items-center justify-between pb-3 border-b border-stone-800 mb-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    <h3 className="font-semibold text-white text-sm">Top Net Accumulators (Buyers)</h3>
                  </div>
                  <span className="text-xs text-stone-400 font-mono">By Net Buy Volume</span>
                </div>
                <div className="space-y-3">
                  {brokerAnalytics
                    .filter((b) => b.netTurnover > 0)
                    .slice(0, 6)
                    .map((b) => (
                      <div
                        key={b.brokerNo}
                        className="p-3 bg-stone-900/60 border border-stone-800/80 rounded-md flex items-center justify-between"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-emerald-400 text-sm">
                              #{b.brokerNo}
                            </span>
                            <span className="font-medium text-stone-200 text-xs">{b.name}</span>
                          </div>
                          <div className="text-[11px] text-stone-400 mt-1 flex items-center gap-2">
                            <span>Top Accumulations:</span>
                            <span className="font-mono text-stone-300">
                              {b.topBoughtSymbols.join(', ') || 'N/A'}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono tabular-nums text-emerald-400 font-bold text-sm">
                            +रू {(b.netTurnover / 100000).toFixed(1)} L
                          </div>
                          <div className="text-[10px] text-stone-400 font-mono">
                            Total: रू {(b.totalTurnover / 100000).toFixed(1)} L
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Net Distributors */}
              <div className="border border-stone-800 rounded-lg p-4 bg-stone-950/80">
                <div className="flex items-center justify-between pb-3 border-b border-stone-800 mb-3">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="w-4 h-4 text-rose-400" />
                    <h3 className="font-semibold text-white text-sm">Top Net Distributors (Sellers)</h3>
                  </div>
                  <span className="text-xs text-stone-400 font-mono">By Net Sell Volume</span>
                </div>
                <div className="space-y-3">
                  {brokerAnalytics
                    .filter((b) => b.netTurnover < 0)
                    .slice(0, 6)
                    .map((b) => (
                      <div
                        key={b.brokerNo}
                        className="p-3 bg-stone-900/60 border border-stone-800/80 rounded-md flex items-center justify-between"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-rose-400 text-sm">
                              #{b.brokerNo}
                            </span>
                            <span className="font-medium text-stone-200 text-xs">{b.name}</span>
                          </div>
                          <div className="text-[11px] text-stone-400 mt-1 flex items-center gap-2">
                            <span>Top Sold:</span>
                            <span className="font-mono text-stone-300">
                              {b.topSoldSymbols.join(', ') || 'N/A'}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono tabular-nums text-rose-400 font-bold text-sm">
                            -रू {(Math.abs(b.netTurnover) / 100000).toFixed(1)} L
                          </div>
                          <div className="text-[10px] text-stone-400 font-mono">
                            Total: रू {(b.totalTurnover / 100000).toFixed(1)} L
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {/* Complete Broker Market Share Table */}
            <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80 shadow-md">
              <div className="px-4 py-3 border-b border-stone-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Active Broker Desks Turnover Leaderboard
                </h3>
                <span className="text-xs text-stone-400 font-mono">
                  Market Dominance Breakdown
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-stone-900/80 text-stone-400 uppercase text-[11px] border-b border-stone-800">
                    <tr>
                      <th className="py-2.5 px-3">Broker #</th>
                      <th className="py-2.5 px-3 font-sans">Broker Desk Name</th>
                      <th className="py-2.5 px-3 text-right">Trades Count</th>
                      <th className="py-2.5 px-3 text-right">Buy Turnover (रू)</th>
                      <th className="py-2.5 px-3 text-right">Sell Turnover (रू)</th>
                      <th className="py-2.5 px-3 text-right">Total Volume (रू)</th>
                      <th className="py-2.5 px-3 text-right">Net Stance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900">
                    {brokerAnalytics.map((b) => (
                      <tr key={b.brokerNo} className="hover:bg-stone-900/50">
                        <td className="py-2.5 px-3 font-bold text-sky-400">#{b.brokerNo}</td>
                        <td className="py-2.5 px-3 font-sans font-medium text-stone-200">
                          {b.name}
                        </td>
                        <td className="py-2.5 px-3 text-right text-stone-400">{b.tradeCount}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-400">
                          रू {(b.buyTurnover / 100000).toFixed(1)} L
                        </td>
                        <td className="py-2.5 px-3 text-right text-rose-400">
                          रू {(b.sellTurnover / 100000).toFixed(1)} L
                        </td>
                        <td className="py-2.5 px-3 text-right text-white font-semibold">
                          रू {(b.totalTurnover / 100000).toFixed(1)} L
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold ${
                            b.netTurnover >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {b.netTurnover >= 0 ? 'NET BUYER' : 'NET SELLER'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: 2D RELATIONSHIP MATRIX (CENTRAL BRAIN 2D VIEW) */}
        {activeTab === 'relationships' && (
          <div className="space-y-4">
            <NepseRelationship2DMatrix
              initialSelectedId={
                selectedPanelStock ? `stock_${selectedPanelStock.symbol}` : 'stock_NABIL'
              }
              onSelectStock={(sym) => {
                const s = stocks.find((x) => x.symbol === sym);
                if (s) {
                  setSelectedPanelStock(s);
                  onSelectStock(s);
                }
              }}
            />
          </div>
        )}

        {/* TAB 5: TOP MOVERS */}
        {activeTab === 'movers' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Top Gainers */}
            <div className="border border-stone-800 rounded-lg p-4 bg-stone-950/80">
              <div className="flex items-center justify-between pb-3 border-b border-stone-800 mb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-semibold text-white text-sm">Top Gainers</h3>
                </div>
                <span className="text-xs text-stone-400 font-mono">By % Change</span>
              </div>
              <div className="space-y-2">
                {topGainers.map((s) => (
                  <div
                    key={s.symbol}
                    onClick={() => {
                      setSelectedPanelStock(s);
                      onSelectStock(s);
                    }}
                    className="p-2.5 bg-stone-900/50 hover:bg-stone-900 border border-stone-800/80 rounded flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div>
                      <div className="font-mono font-bold text-white text-sm">{s.symbol}</div>
                      <div className="text-[11px] text-stone-400 truncate max-w-[140px]">{s.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono tabular-nums text-white text-sm">{s.ltp.toFixed(1)}</div>
                      <div className="font-mono tabular-nums text-emerald-400 font-bold text-xs">
                        +{s.changePercent.toFixed(2)}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Losers */}
            <div className="border border-stone-800 rounded-lg p-4 bg-stone-950/80">
              <div className="flex items-center justify-between pb-3 border-b border-stone-800 mb-3">
                <div className="flex items-center gap-2">
                  <TrendingDown className="w-4 h-4 text-rose-400" />
                  <h3 className="font-semibold text-white text-sm">Top Losers</h3>
                </div>
                <span className="text-xs text-stone-400 font-mono">By % Change</span>
              </div>
              <div className="space-y-2">
                {topLosers.map((s) => (
                  <div
                    key={s.symbol}
                    onClick={() => {
                      setSelectedPanelStock(s);
                      onSelectStock(s);
                    }}
                    className="p-2.5 bg-stone-900/50 hover:bg-stone-900 border border-stone-800/80 rounded flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div>
                      <div className="font-mono font-bold text-white text-sm">{s.symbol}</div>
                      <div className="text-[11px] text-stone-400 truncate max-w-[140px]">{s.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono tabular-nums text-white text-sm">{s.ltp.toFixed(1)}</div>
                      <div className="font-mono tabular-nums text-rose-400 font-bold text-xs">
                        {s.changePercent.toFixed(2)}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Turnover Leaders */}
            <div className="border border-stone-800 rounded-lg p-4 bg-stone-950/80">
              <div className="flex items-center justify-between pb-3 border-b border-stone-800 mb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-sky-400" />
                  <h3 className="font-semibold text-white text-sm">Turnover Leaders</h3>
                </div>
                <span className="text-xs text-stone-400 font-mono">Total Rupee Value</span>
              </div>
              <div className="space-y-2">
                {turnoverLeaders.map((s) => (
                  <div
                    key={s.symbol}
                    onClick={() => {
                      setSelectedPanelStock(s);
                      onSelectStock(s);
                    }}
                    className="p-2.5 bg-stone-900/50 hover:bg-stone-900 border border-stone-800/80 rounded flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div>
                      <div className="font-mono font-bold text-white text-sm">{s.symbol}</div>
                      <div className="text-[11px] text-stone-400 truncate max-w-[140px]">{s.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono tabular-nums text-sky-300 font-bold text-sm">
                        रू {(s.turnover / 10000000).toFixed(2)} Cr
                      </div>
                      <div className="font-mono tabular-nums text-stone-400 text-xs">
                        {s.volume.toLocaleString()} shares
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: NEPSE 32-YEAR BENCHMARK HISTORY */}
        {activeTab === 'history' && <NepseHistoryTimeline />}

        {/* TAB 7: SEASONAL EARNINGS HEATMAP (4 QUARTERS) */}
        {activeTab === 'earnings_heatmap' && (
          <SeasonalEarningsHeatmap stocks={effectiveChartStocks} onSelectStock={onSelectStock} />
        )}

        {/* TAB 8: VOLATILITY VOLTMETER (REAL-TIME SURGE SCANNER) */}
        {activeTab === 'volatility_voltmeter' && (
          <VolatilityVoltmeter
            stocks={effectiveChartStocks}
            onSelectStock={onSelectStock}
            onSelectVolatileStock={(s) => {
              setSelectedPanelStock(s);
              onSelectStock(s);
            }}
          />
        )}

        {/* TAB 9: SECTOR ROTATION & CAPITAL FLOW MONITOR */}
        {activeTab === 'sector_rotation' && (
          <SectorRotationMonitor
            stocks={effectiveChartStocks}
            onSelectSector={(sec) => {
              setSelectedSector(sec);
              setActiveTab('screener');
            }}
            onSelectStock={onSelectStock}
          />
        )}
      </div>

      {/* Stock History & Corporate Actions Modal */}
      {historyModalStock && (
        <NepseStockHistoryModal
          stock={historyModalStock}
          onClose={() => setHistoryModalStock(null)}
        />
      )}
    </div>
  );
};
