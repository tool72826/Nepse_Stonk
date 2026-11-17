import React, { useState, useMemo } from 'react';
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
  Zap
} from 'lucide-react';
import { useEscapeToClose } from '../../hooks/useOverlayDismiss';
import { NepseStock } from '../../data/nepseData';
import { useFloorsheetData } from '../../services/marketDataService';
import { getInstitutionalSmartMoneyOverview } from '../../services/institutionalSmartMoney';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  stocks: NepseStock[];
  onSelectStock: (symbol: string) => void;
}

export const BrokerFloorSheetRadar: React.FC<Props> = ({
  isOpen,
  onClose,
  stocks,
  onSelectStock
}) => {
  const { trades, brokers, date: sessionDate } = useFloorsheetData();
  const [activeTab, setActiveTab] = useState<'syndicates' | 'blocks' | 'rankings'>('syndicates');
  const [brokerSearch, setBrokerSearch] = useState('');
  const [blockFilter, setBlockFilter] = useState<'ALL' | 'BULLISH' | 'BEARISH'>('ALL');

  useEscapeToClose(isOpen, onClose);

  const overview = useMemo(
    () => getInstitutionalSmartMoneyOverview(stocks, trades, brokers),
    [stocks, trades, brokers]
  );

  if (!isOpen) return null;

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
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold font-display uppercase tracking-wider text-white">
                  Institutional Smart Money &amp; Floor-Sheet Radar
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                  {sessionDate ? `SESSION ${sessionDate}` : 'REAL FLOORSHEET'}
                </span>
              </div>
              <p className="text-xs text-stone-400 font-mono">
                Floor sheet accumulation, broker syndicate positioning &amp; verified block print scanner ({trades.length.toLocaleString()} prints)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-4 px-3 py-1.5 rounded-lg bg-stone-950 border border-stone-800 text-xs font-mono">
              <div className="flex items-center gap-1.5">
                <span className="text-stone-400">Smart Money Index:</span>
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
                <span className="text-stone-400">Tracked Blocks:</span>
                <span className="font-bold text-amber-300 tabular-nums">{overview.recentBlockTrades.length}</span>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-stone-800/80 bg-stone-900/90 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-mono">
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
          {trades.length === 0 ? (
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
                            <div className="flex items-center gap-1">
                              <span className="text-emerald-400 font-semibold">B#{bt.buyerBroker}</span>
                              <span className="text-stone-600">→</span>
                              <span className="text-rose-400 font-semibold">S#{bt.sellerBroker}</span>
                            </div>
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
