import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  TrendingUp,
  TrendingDown,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Search,
  Filter,
  Activity,
  Zap,
  BookOpen,
  Radio,
  RefreshCw
} from 'lucide-react';
import { useEscapeToClose } from '../../hooks/useOverlayDismiss';
import { NepseStock } from '../../data/nepseData';
import type { NepseFloorSheetTrade } from '../../data/floorsheetData';
import { useFloorsheetData, useOrderBook } from '../../services/marketDataService';
import { getInstitutionalSmartMoneyOverview } from '../../services/institutionalSmartMoney';
import { useAdaptiveNepseStream } from '../../../client/useAdaptiveNepseStream';
import type { OrderBookSnapshot } from '../../../types/marketStream';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  stocks: NepseStock[];
  watchlistSymbols?: string[];
  onSelectStock: (symbol: string) => void;
}

type RadarTab = 'orderbook' | 'syndicates' | 'blocks' | 'rankings';

function formatNptClock(iso: string | null): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso.slice(0, 19);
  return (
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kathmandu',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(new Date(parsed)) + ' NPT'
  );
}

export const BrokerFloorSheetRadar: React.FC<Props> = ({
  isOpen,
  onClose,
  stocks,
  watchlistSymbols = [],
  onSelectStock
}) => {
  const { trades: restTrades, brokers, date: sessionDate, brokersMaskedIntraday } = useFloorsheetData();

  const monitoredSymbols = useMemo(() => {
    const topTurnover = stocks.slice(0, 4).map((s) => s.symbol);
    return Array.from(new Set([...watchlistSymbols, ...topTurnover, 'NABIL', 'NICA'])).slice(0, 6);
  }, [stocks, watchlistSymbols]);

  const [selectedDepthSymbol, setSelectedDepthSymbol] = useState<string>(monitoredSymbols[0] || 'NABIL');
  const [symbolSearchQuery, setSymbolSearchQuery] = useState('');
  const [tapeOnlySelectedSymbol, setTapeOnlySelectedSymbol] = useState(false);

  const subscribedList = useMemo(
    () => (isOpen ? Array.from(new Set([selectedDepthSymbol, ...monitoredSymbols])) : []),
    [isOpen, selectedDepthSymbol, monitoredSymbols]
  );

  const {
    status: streamStatus,
    mode: streamMode,
    lastUpdated: streamLastUpdated,
    isLiveSession: streamLiveSession,
    brokersMaskedIntraday: streamMasked,
    floorsheet: streamFloorsheet,
    orderBooks: streamOrderBooks,
    stocks: streamStocks,
    schedule: streamSchedule,
    refreshSnapshotNow
  } = useAdaptiveNepseStream({
    subscribeSymbols: subscribedList,
    pulseIntervalMs: 5_000
  });

  // Ensure depth is immediately populated even if selected symbol wasn't in initial snapshot cache
  const { orderBook: directOrderBook, isLoading: orderBookLoading, refresh: refreshOrderBook } = useOrderBook(
    selectedDepthSymbol,
    isOpen
  );

  const [activeTab, setActiveTab] = useState<RadarTab>('orderbook');
  const [brokerSearch, setBrokerSearch] = useState('');
  const [blockFilter, setBlockFilter] = useState<'ALL' | 'BULLISH' | 'BEARISH'>('ALL');

  useEscapeToClose(isOpen, onClose);

  useEffect(() => {
    if (!selectedDepthSymbol && monitoredSymbols.length > 0) {
      setSelectedDepthSymbol(monitoredSymbols[0]);
    }
  }, [monitoredSymbols, selectedDepthSymbol]);

  // Merge live stream floorsheet entries cleanly with full REST session history (zero duplicate contractIds)
  const mergedTrades = useMemo<NepseFloorSheetTrade[]>(() => {
    const byId = new Map<number, NepseFloorSheetTrade>();
    for (const entry of streamFloorsheet) {
      byId.set(entry.contractId, {
        tradeId: entry.contractId,
        time: entry.time,
        symbol: entry.symbol,
        buyerBroker: entry.buyerBroker,
        sellerBroker: entry.sellerBroker,
        quantity: entry.quantity,
        rate: entry.rate,
        amount: entry.amount
      });
    }
    for (const t of restTrades) {
      if (!byId.has(t.tradeId)) {
        byId.set(t.tradeId, t);
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.tradeId - a.tradeId);
  }, [streamFloorsheet, restTrades]);

  const effectiveStocks = useMemo<NepseStock[]>(() => {
    if (streamStocks.length === 0) return stocks;
    const bySym = new Map<string, NepseStock>(stocks.map((s) => [s.symbol, s]));
    for (const sq of streamStocks) {
      const existing = bySym.get(sq.symbol);
      if (existing) {
        bySym.set(sq.symbol, {
          ...existing,
          ltp: sq.ltp,
          change: sq.change,
          changePercent: sq.changePercent,
          high: sq.high,
          low: sq.low,
          open: sq.open,
          previousClose: sq.previousClose,
          volume: sq.volume,
          turnover: sq.turnover
        });
      }
    }
    return Array.from(bySym.values());
  }, [stocks, streamStocks]);

  const overview = useMemo(
    () => getInstitutionalSmartMoneyOverview(effectiveStocks, mergedTrades, brokers),
    [effectiveStocks, mergedTrades, brokers]
  );

  const activeOrderBook = useMemo<OrderBookSnapshot | null>(() => {
    const pushed = streamOrderBooks[selectedDepthSymbol];
    if (pushed) return pushed;
    if (!directOrderBook) return null;
    const bestBid = directOrderBook.buys[0]?.price || 0;
    const bestAsk = directOrderBook.sells[0]?.price || 0;
    const spread = bestAsk > 0 && bestBid > 0 ? Math.round((bestAsk - bestBid) * 100) / 100 : 0;
    const spreadPercent = bestBid > 0 && spread > 0 ? Math.round((spread / bestBid) * 10000) / 100 : 0;
    const tot = directOrderBook.totalBuyQty + directOrderBook.totalSellQty;
    return {
      ...directOrderBook,
      spread,
      spreadPercent,
      buyImbalancePercent: tot > 0 ? Math.round((directOrderBook.totalBuyQty / tot) * 1000) / 10 : 50
    };
  }, [streamOrderBooks, directOrderBook, selectedDepthSymbol]);

  const activeQuote = useMemo(
    () => effectiveStocks.find((s) => s.symbol === selectedDepthSymbol),
    [effectiveStocks, selectedDepthSymbol]
  );

  const symbolTapeTrades = useMemo(() => {
    const source = tapeOnlySelectedSymbol
      ? mergedTrades.filter((t) => t.symbol === selectedDepthSymbol)
      : mergedTrades;
    return source.slice(0, 60);
  }, [mergedTrades, tapeOnlySelectedSymbol, selectedDepthSymbol]);

  const matchingSymbols = useMemo(() => {
    const q = symbolSearchQuery.trim().toUpperCase();
    if (!q) return [];
    return effectiveStocks
      .filter((s) => s.symbol.includes(q) || s.name.toUpperCase().includes(q))
      .slice(0, 6);
  }, [effectiveStocks, symbolSearchQuery]);

  if (!isOpen) return null;

  const isMasked = streamMasked || brokersMaskedIntraday;

  const filteredBrokers = overview.brokerSummaries.filter(
    (b) =>
      b.name.toLowerCase().includes(brokerSearch.toLowerCase()) ||
      b.brokerNo.toString().includes(brokerSearch) ||
      b.accumulatingTickers.some((t) => t.toLowerCase().includes(brokerSearch.toLowerCase()))
  );

  const filteredBlocks = overview.recentBlockTrades.filter((b) => {
    if (blockFilter === 'BULLISH') return b.sentiment === 'BULLISH_BLOCK';
    if (blockFilter === 'BEARISH') return b.sentiment === 'BEARISH_BLOCK';
    return true;
  });

  const bestBid = activeOrderBook?.buys[0]?.price || 0;
  const bestAsk = activeOrderBook?.sells[0]?.price || 0;
  const maxLevelQty = Math.max(
    1,
    ...(activeOrderBook?.buys.map((b) => b.quantity) || [0]),
    ...(activeOrderBook?.sells.map((s) => s.quantity) || [0])
  );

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
        <div className="shrink-0 sticky top-0 z-10 px-5 py-4 border-b border-stone-800 flex items-center justify-between gap-3 bg-stone-950/95 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold font-display uppercase tracking-wider text-white">
                  Institutional Order Book &amp; Floor-Sheet Radar
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 tabular-nums">
                  {sessionDate ? `SESSION ${sessionDate}` : 'REAL FLOORSHEET'}
                </span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded border inline-flex items-center gap-1 tabular-nums ${
                    streamStatus === 'LIVE'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : streamStatus === 'MARKET_CLOSED'
                      ? 'bg-stone-800 border-stone-700 text-stone-300'
                      : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                  }`}
                >
                  <Radio className="w-3 h-3" />
                  <span>{streamMode} · {streamStatus}</span>
                </span>
              </div>
              <p className="text-xs text-stone-400 font-mono truncate">
                {streamSchedule?.statusNote || 'Mon–Fri 11:00–15:00 NPT (Sat & Sun Closed)'} · Synced {formatNptClock(streamLastUpdated)} · {mergedTrades.length.toLocaleString()} prints
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden lg:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-stone-950 border border-stone-800 text-xs font-mono">
              <div className="flex items-center gap-1.5">
                <span className="text-stone-400">SMI:</span>
                <span
                  className={`font-bold tabular-nums ${
                    overview.marketSmartMoneyIndex >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {overview.marketSmartMoneyIndex >= 0 ? '+' : ''}
                  {overview.marketSmartMoneyIndex.toFixed(2)}
                </span>
              </div>
              <span className="text-stone-700">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-stone-400">Blocks:</span>
                <span className="font-bold text-amber-300 tabular-nums">{overview.recentBlockTrades.length}</span>
              </div>
            </div>

            <button
              onClick={() => {
                void refreshSnapshotNow();
                void refreshOrderBook();
              }}
              title="Refresh cached snapshot & order book"
              className="p-1.5 rounded-lg text-stone-400 hover:text-amber-300 hover:bg-stone-800 transition-colors border border-stone-800"
            >
              <RefreshCw className={`w-4 h-4 ${orderBookLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={onClose}
              aria-label="Close Institutional Radar"
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-stone-800/80 bg-stone-900/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono overflow-x-auto">
            <button
              onClick={() => setActiveTab('orderbook')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                activeTab === 'orderbook'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-semibold'
                  : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Order Book &amp; Live Tape</span>
            </button>
            <button
              onClick={() => setActiveTab('syndicates')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                activeTab === 'syndicates'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-semibold'
                  : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Broker Net Positioning ({filteredBrokers.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('blocks')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                activeTab === 'blocks'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-semibold'
                  : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Block Trade Feed ({overview.recentBlockTrades.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('rankings')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                activeTab === 'rankings'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-semibold'
                  : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Accumulation Leaders</span>
            </button>
          </div>

          {activeTab === 'orderbook' && (
            <div className="relative w-52 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-stone-500 pointer-events-none" />
              <input
                type="text"
                placeholder="Inspect ticker depth (e.g. NABIL)..."
                value={symbolSearchQuery}
                onChange={(e) => setSymbolSearchQuery(e.target.value)}
                className="w-full bg-stone-950 border border-stone-800 rounded-lg pl-8 pr-2.5 py-1 text-xs font-mono text-white placeholder-stone-500 outline-none focus:border-amber-500/60"
              />
              {matchingSymbols.length > 0 && (
                <div className="absolute left-0 right-0 top-8 z-20 bg-stone-950 border border-stone-700 rounded-lg shadow-xl overflow-hidden">
                  {matchingSymbols.map((m) => (
                    <button
                      key={m.symbol}
                      onClick={() => {
                        setSelectedDepthSymbol(m.symbol);
                        setSymbolSearchQuery('');
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs font-mono hover:bg-stone-800 flex items-center justify-between"
                    >
                      <span className="font-bold text-white">{m.symbol}</span>
                      <span className="text-stone-400 tabular-nums">रू {m.ltp.toFixed(1)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'syndicates' && (
            <div className="relative w-48 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-stone-500 pointer-events-none" />
              <input
                type="text"
                placeholder="Search broker # or name..."
                value={brokerSearch}
                onChange={(e) => setBrokerSearch(e.target.value)}
                className="w-full bg-stone-950 border border-stone-800 rounded-lg pl-8 pr-2.5 py-1 text-xs font-mono text-white placeholder-stone-500 outline-none focus:border-amber-500/60"
              />
            </div>
          )}

          {activeTab === 'blocks' && (
            <div className="flex items-center gap-1.5 text-xs font-mono">
              <Filter className="w-3.5 h-3.5 text-stone-500" />
              {(['ALL', 'BULLISH', 'BEARISH'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setBlockFilter(f)}
                  className={`px-2 py-0.5 rounded text-[11px] border ${
                    blockFilter === f
                      ? 'bg-stone-800 text-white border-stone-600'
                      : 'text-stone-400 border-transparent hover:text-stone-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isMasked && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-950/30 border border-amber-800/40 text-xs font-mono text-amber-200/90 flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Intraday NEPSE feed masks buyer &amp; seller broker IDs while Mon–Fri market is open; Top-5 official order book depth streams live &amp; full broker attribution settles post-close.
              </span>
            </div>
          )}

          {/* TAB 0: LIVE ORDER BOOK & FLOORSHEET TAPE */}
          {activeTab === 'orderbook' && (
            <div className="space-y-4">
              {/* Monitored Watchlist & Active Leaders Strip */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {monitoredSymbols.map((sym) => {
                  const q = effectiveStocks.find((s) => s.symbol === sym);
                  const ob = streamOrderBooks[sym];
                  const isSel = sym === selectedDepthSymbol;
                  const chgPct = q?.changePercent ?? 0;
                  return (
                    <button
                      key={sym}
                      onClick={() => setSelectedDepthSymbol(sym)}
                      className={`px-3 py-2 rounded-xl border text-left transition-all shrink-0 min-w-[135px] ${
                        isSel
                          ? 'bg-amber-500/15 border-amber-500/50 text-white'
                          : 'bg-stone-950/70 border-stone-800 hover:border-stone-700 text-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <span className="font-bold">{sym}</span>
                        <span className={`tabular-nums text-[11px] font-semibold ${chgPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {chgPct >= 0 ? '+' : ''}{chgPct.toFixed(2)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-stone-400 mt-0.5 tabular-nums">
                        <span className="text-stone-200">रू {(ob?.ltp || q?.ltp || 0).toFixed(1)}</span>
                        {ob && ob.isLiveDepth ? (
                          <span className="text-[10px] text-amber-300">B {ob.buyImbalancePercent.toFixed(0)}%</span>
                        ) : (
                          <span className="text-[10px] text-stone-500">Top-5</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Official Top-5 Order Book Ladder */}
                <div className="lg:col-span-6 p-4 rounded-xl bg-stone-950/80 border border-stone-800 space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-stone-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            onSelectStock(selectedDepthSymbol);
                            onClose();
                          }}
                          className="text-base font-bold font-mono text-sky-400 hover:underline"
                        >
                          {selectedDepthSymbol}
                        </button>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-900 border border-stone-700 text-stone-300">
                          {activeOrderBook?.isLiveDepth ? 'LIVE MARKETDEPTH' : activeOrderBook?.marketStatus || (streamLiveSession ? 'OPEN' : 'CLOSED')}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-stone-400">
                        {activeQuote?.name || activeOrderBook?.source || 'Official NEPSE Top-5 Bid/Ask Book'}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-base font-bold text-white">
                        रू {(activeOrderBook?.ltp || activeQuote?.ltp || 0).toFixed(2)}
                      </div>
                      <div className="text-[11px] text-stone-400">
                        Spread: {activeOrderBook?.spread ? `रू ${activeOrderBook.spread.toFixed(2)} (${activeOrderBook.spreadPercent.toFixed(2)}%)` : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Best Bid/Ask & Imbalance Meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-emerald-400">
                        Bid Vol {(activeOrderBook?.totalBuyQty || 0).toLocaleString()} ({(activeOrderBook?.buyImbalancePercent ?? 50).toFixed(1)}%)
                      </span>
                      <span className="text-stone-400">
                        {bestBid > 0 && bestAsk > 0 ? `${bestBid.toFixed(1)} × ${bestAsk.toFixed(1)}` : 'Top-5 Book'}
                      </span>
                      <span className="text-rose-400">
                        Ask Vol {(activeOrderBook?.totalSellQty || 0).toLocaleString()} ({(100 - (activeOrderBook?.buyImbalancePercent ?? 50)).toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-rose-500/30 overflow-hidden flex">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${activeOrderBook?.buyImbalancePercent ?? 50}%` }}
                      />
                    </div>
                  </div>

                  {/* Bid / Ask Table */}
                  {activeOrderBook && (activeOrderBook.buys.length > 0 || activeOrderBook.sells.length > 0) ? (
                    <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                      <div className="border border-emerald-900/40 rounded-lg overflow-hidden bg-stone-900/40">
                        <div className="grid grid-cols-3 px-2 py-1.5 bg-emerald-950/30 text-[10px] text-emerald-300 uppercase">
                          <span>Ord</span>
                          <span className="text-right">Qty</span>
                          <span className="text-right">Bid (रू)</span>
                        </div>
                        <div className="divide-y divide-stone-800/60">
                          {activeOrderBook.buys.map((lvl, idx) => (
                            <div key={idx} className="relative grid grid-cols-3 px-2 py-1.5 tabular-nums">
                              <div
                                className="absolute inset-y-0 right-0 bg-emerald-500/10 pointer-events-none"
                                style={{ width: `${Math.min(100, (lvl.quantity / maxLevelQty) * 100)}%` }}
                              />
                              <span className="relative text-stone-400">{lvl.orders}</span>
                              <span className="relative text-right text-stone-200">{lvl.quantity.toLocaleString()}</span>
                              <span className="relative text-right font-bold text-emerald-400">{lvl.price.toFixed(1)}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="border border-rose-900/40 rounded-lg overflow-hidden bg-stone-900/40">
                        <div className="grid grid-cols-3 px-2 py-1.5 bg-rose-950/30 text-[10px] text-rose-300 uppercase">
                          <span>Ask (रू)</span>
                          <span className="text-right">Qty</span>
                          <span className="text-right">Ord</span>
                        </div>
                        <div className="divide-y divide-stone-800/60">
                          {activeOrderBook.sells.map((lvl, idx) => (
                            <div key={idx} className="relative grid grid-cols-3 px-2 py-1.5 tabular-nums">
                              <div
                                className="absolute inset-y-0 left-0 bg-rose-500/10 pointer-events-none"
                                style={{ width: `${Math.min(100, (lvl.quantity / maxLevelQty) * 100)}%` }}
                              />
                              <span className="relative font-bold text-rose-400">{lvl.price.toFixed(1)}</span>
                              <span className="relative text-right text-stone-200">{lvl.quantity.toLocaleString()}</span>
                              <span className="relative text-right text-stone-400">{lvl.orders}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-8 px-4 text-center rounded-lg border border-stone-800 bg-stone-900/50 text-xs font-mono text-stone-400">
                      {orderBookLoading
                        ? `Fetching NEPSE Top-5 depth for ${selectedDepthSymbol}...`
                        : 'Exchange Top-5 order book queues clear outside Mon–Fri 11:00–15:00 NPT continuous trading; last session quotes remain active.'}
                    </div>
                  )}

                  {/* Session Quote Fundamentals Strip */}
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-stone-800 text-[11px] font-mono tabular-nums">
                    <div>
                      <div className="text-stone-500 uppercase text-[10px]">Open</div>
                      <div className="text-stone-200 font-semibold">रू {(activeOrderBook?.open || activeQuote?.open || 0).toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-stone-500 uppercase text-[10px]">High / Low</div>
                      <div className="text-stone-200 font-semibold">
                        {(activeOrderBook?.high || activeQuote?.high || 0).toFixed(0)} / {(activeOrderBook?.low || activeQuote?.low || 0).toFixed(0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-stone-500 uppercase text-[10px]">52W Range</div>
                      <div className="text-stone-200 font-semibold">
                        {(activeOrderBook?.low52w || activeQuote?.low52w || 0).toFixed(0)}–{(activeOrderBook?.high52w || activeQuote?.high52w || 0).toFixed(0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-stone-500 uppercase text-[10px]">Volume</div>
                      <div className="text-amber-300 font-semibold">
                        {(activeOrderBook?.volume || activeQuote?.volume || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Floorsheet Print Tape */}
                <div className="lg:col-span-6 p-4 rounded-xl bg-stone-950/80 border border-stone-800 flex flex-col max-h-[460px]">
                  <div className="flex items-center justify-between gap-2 border-b border-stone-800 pb-2.5 mb-2">
                    <div>
                      <h3 className="text-xs font-bold font-mono uppercase tracking-wider text-white">
                        Live Floorsheet Print Tape ({symbolTapeTrades.length} shown)
                      </h3>
                      <p className="text-[11px] font-mono text-stone-400">
                        Idempotent contractId delta merge · Zero duplicate prints
                      </p>
                    </div>
                    <button
                      onClick={() => setTapeOnlySelectedSymbol((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                        tapeOnlySelectedSymbol
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                          : 'bg-stone-900 border-stone-700 text-stone-300 hover:text-white'
                      }`}
                    >
                      {tapeOnlySelectedSymbol ? `Filter: ${selectedDepthSymbol}` : 'All Tickers'}
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto">
                    <table className="w-full text-left text-[11px] font-mono">
                      <thead className="sticky top-0 bg-stone-950 text-stone-400 uppercase border-b border-stone-800">
                        <tr>
                          <th className="py-1.5 pr-2">Time</th>
                          <th className="py-1.5 px-1.5">Symbol</th>
                          <th className="py-1.5 px-1.5">B → S</th>
                          <th className="py-1.5 px-1.5 text-right">Qty</th>
                          <th className="py-1.5 px-1.5 text-right">Rate</th>
                          <th className="py-1.5 pl-1.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-800/60 tabular-nums">
                        {symbolTapeTrades.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-stone-500">
                              No matching floorsheet prints in active sample.
                            </td>
                          </tr>
                        ) : (
                          symbolTapeTrades.map((t) => (
                            <tr key={t.tradeId} className="hover:bg-stone-900/80">
                              <td className="py-1.5 pr-2 text-stone-400 whitespace-nowrap">{t.time}</td>
                              <td className="py-1.5 px-1.5">
                                <button
                                  onClick={() => setSelectedDepthSymbol(t.symbol)}
                                  className="font-bold text-sky-400 hover:underline"
                                >
                                  {t.symbol}
                                </button>
                              </td>
                              <td className="py-1.5 px-1.5 text-stone-300 whitespace-nowrap">
                                {t.buyerBroker > 0 || t.sellerBroker > 0 ? (
                                  <span>
                                    <span className="text-emerald-400">{t.buyerBroker}</span>
                                    <span className="text-stone-600">→</span>
                                    <span className="text-rose-400">{t.sellerBroker}</span>
                                  </span>
                                ) : (
                                  <span className="text-amber-300/80 text-[10px]">LIVE</span>
                                )}
                              </td>
                              <td className="py-1.5 px-1.5 text-right text-stone-200">{t.quantity.toLocaleString()}</td>
                              <td className="py-1.5 px-1.5 text-right text-white font-semibold">{t.rate.toFixed(1)}</td>
                              <td className="py-1.5 pl-1.5 text-right text-amber-300">
                                {t.amount >= 100000 ? `${(t.amount / 100000).toFixed(2)}L` : Math.round(t.amount).toLocaleString()}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab !== 'orderbook' && mergedTrades.length === 0 ? (
            <div className="py-16 text-center text-stone-400 text-xs font-mono border border-stone-800 rounded-xl bg-stone-950/50">
              No floorsheet prints synchronized yet for this session. Trigger Sync in the top bar or open Floorsheet tab to switch date.
            </div>
          ) : (
            <>
              {/* TAB 1: BROKER SYNDICATES */}
              {activeTab === 'syndicates' && (
                <div className="overflow-x-auto border border-stone-800/80 rounded-xl bg-stone-950/50">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-stone-950/90 border-b border-stone-800 text-[11px] text-stone-400 uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3">Broker</th>
                        <th className="py-2.5 px-3">Location</th>
                        <th className="py-2.5 px-3 text-right">Total Vol (NPR)</th>
                        <th className="py-2.5 px-3 text-right">Net Flow</th>
                        <th className="py-2.5 px-3 text-right">Market Share</th>
                        <th className="py-2.5 px-3">Top Accumulating Stocks</th>
                        <th className="py-2.5 px-3 text-center">Blocks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800/70">
                      {filteredBrokers.map((b) => {
                        const isAccumulating = b.netTurnover >= 0;
                        return (
                          <tr key={b.brokerNo} className="hover:bg-stone-800/40 transition-colors">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className="w-8 h-5 rounded bg-stone-800 border border-stone-700/70 text-amber-300 font-bold flex items-center justify-center text-[10px]">
                                  #{b.brokerNo}
                                </span>
                                <span className="font-semibold text-stone-200">{b.name}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-stone-400 whitespace-nowrap">{b.location}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums text-white font-medium">
                              रू {(b.totalTurnover / 100000).toFixed(1)} L
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                              <span
                                className={`font-bold flex items-center justify-end gap-1 ${
                                  isAccumulating ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {isAccumulating ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                                रू {Math.abs(b.netTurnover / 100000).toFixed(1)} L
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums text-stone-300">
                              {b.marketSharePercent.toFixed(1)}%
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {b.accumulatingTickers.length > 0 ? (
                                  b.accumulatingTickers.map((sym) => (
                                    <button
                                      key={sym}
                                      onClick={() => {
                                        onSelectStock(sym);
                                        onClose();
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-sky-300 font-bold hover:text-white border border-stone-700/60 text-[10px] transition-colors"
                                    >
                                      {sym}
                                    </button>
                                  ))
                                ) : (
                                  <span className="text-stone-500 text-[11px]">—</span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center tabular-nums">
                              {b.blockTradeCount > 0 ? (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold text-[10px]">
                                  {b.blockTradeCount}
                                </span>
                              ) : (
                                <span className="text-stone-600">0</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 2: BLOCK TRADES */}
              {activeTab === 'blocks' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredBlocks.length === 0 ? (
                    <div className="col-span-full py-12 text-center text-stone-400 text-xs font-mono">
                      No block prints exceeding threshold in the current filter.
                    </div>
                  ) : (
                    filteredBlocks.map((bt) => {
                      const isBullish = bt.sentiment === 'BULLISH_BLOCK';
                      return (
                        <div
                          key={bt.tradeId}
                          className="p-3 rounded-xl bg-stone-950/70 border border-stone-800 hover:border-stone-700 transition-all flex flex-col justify-between gap-2"
                        >
                          <div className="flex items-center justify-between">
                            <button
                              onClick={() => {
                                onSelectStock(bt.symbol);
                                onClose();
                              }}
                              className="font-bold font-mono text-sm text-sky-400 hover:underline flex items-center gap-1"
                            >
                              <span>{bt.symbol}</span>
                              <span className="text-[10px] text-stone-500">#{bt.tradeId}</span>
                            </button>
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold border ${
                                isBullish
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                              }`}
                            >
                              {isBullish ? 'BULLISH BLOCK' : 'BEARISH BLOCK'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs font-mono py-1 border-y border-stone-800">
                            <div>
                              <div className="text-[10px] text-stone-400 uppercase">Quantity</div>
                              <div className="font-bold text-white tabular-nums">{bt.quantity.toLocaleString()} Shares</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-stone-400 uppercase">Rate (NPR)</div>
                              <div className="font-bold text-stone-200 tabular-nums">रू {bt.rate.toFixed(1)}</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-stone-400 uppercase">Gross Amount</div>
                              <div className="font-bold text-amber-300 tabular-nums">
                                रू {(bt.amount / 100000).toFixed(2)} Lakhs
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-stone-400 uppercase">LTP Spread</div>
                              <div
                                className={`font-bold tabular-nums ${
                                  bt.vwapDeviationPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {bt.vwapDeviationPercent >= 0 ? '+' : ''}
                                {bt.vwapDeviationPercent}%
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[11px] font-mono text-stone-400 pt-0.5">
                            {bt.buyerBroker > 0 && bt.sellerBroker > 0 ? (
                              <div className="flex items-center gap-1">
                                <span className="text-emerald-400 font-semibold">B#{bt.buyerBroker}</span>
                                <span className="text-stone-600">→</span>
                                <span className="text-rose-400 font-semibold">S#{bt.sellerBroker}</span>
                              </div>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-semibold text-[10px]">
                                LIVE MATCH
                              </span>
                            )}
                            <span className="text-stone-500">{bt.time}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 3: SMART MONEY RANKINGS */}
              {activeTab === 'rankings' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="p-4 rounded-xl bg-stone-950/70 border border-emerald-900/40">
                    <div className="flex items-center gap-2 mb-3">
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-xs font-bold font-mono uppercase text-emerald-300 tracking-wider">
                        Institutional Accumulation Leaders (High SMR)
                      </h3>
                    </div>
                    <div className="space-y-2">
                      {overview.topAccumulatedStocks.map((item, idx) => (
                        <div
                          key={item.symbol}
                          onClick={() => {
                            onSelectStock(item.symbol);
                            onClose();
                          }}
                          className="p-2.5 rounded-lg bg-stone-900 border border-stone-800 hover:border-emerald-500/50 flex items-center justify-between cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-stone-500 font-bold w-4">#{idx + 1}</span>
                            <div>
                              <div className="font-mono font-bold text-xs text-white">{item.symbol}</div>
                              <div className="text-[10px] text-stone-400">{item.sector}</div>
                            </div>
                          </div>
                          <div className="text-right font-mono text-xs">
                            <div className="text-emerald-400 font-bold tabular-nums">SMR +{item.smr.toFixed(2)}</div>
                            <div className="text-[10px] text-stone-400 tabular-nums">
                              Net +रू {(Math.abs(item.netFlow) / 100000).toFixed(1)} L
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-stone-950/70 border border-rose-900/40">
                    <div className="flex items-center gap-2 mb-3">
                      <TrendingDown className="w-4 h-4 text-rose-400" />
                      <h3 className="text-xs font-bold font-mono uppercase text-rose-300 tracking-wider">
                        Institutional Distribution Warning (Low SMR)
                      </h3>
                    </div>
                    <div className="space-y-2">
                      {overview.topDistributedStocks.map((item, idx) => (
                        <div
                          key={item.symbol}
                          onClick={() => {
                            onSelectStock(item.symbol);
                            onClose();
                          }}
                          className="p-2.5 rounded-lg bg-stone-900 border border-stone-800 hover:border-rose-500/50 flex items-center justify-between cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-stone-500 font-bold w-4">#{idx + 1}</span>
                            <div>
                              <div className="font-mono font-bold text-xs text-white">{item.symbol}</div>
                              <div className="text-[10px] text-stone-400">{item.sector}</div>
                            </div>
                          </div>
                          <div className="text-right font-mono text-xs">
                            <div className="text-rose-400 font-bold tabular-nums">SMR {item.smr.toFixed(2)}</div>
                            <div className="text-[10px] text-stone-400 tabular-nums">
                              Net -रू {(Math.abs(item.netFlow) / 100000).toFixed(1)} L
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
