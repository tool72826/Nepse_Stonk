import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Cpu,
  AlertTriangle,
  Play,
  RotateCcw,
  CheckCircle,
  Clock,
  Wallet
} from 'lucide-react';
import { useEscapeToClose } from '../../hooks/useOverlayDismiss';
import { NepseStock } from '../../data/nepseData';
import {
  generateAlgorithmicOrderPlan,
  AlgoStrategy,
  AlgorithmicOrderPlan,
  createInitialDematAccount,
  CustodialDematAccount,
  SimulatedTradeExecution
} from '../../services/algorithmicExecutionEngine';
import { useOrderBook } from '../../services/marketDataService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  stocks: NepseStock[];
  initialSymbol?: string;
  onSelectStock: (symbol: string) => void;
}

export const ExecutionSandboxModal: React.FC<Props> = ({
  isOpen,
  onClose,
  stocks,
  initialSymbol,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol || stocks[0]?.symbol || 'NABIL');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [strategy, setStrategy] = useState<AlgoStrategy>('VWAP');
  const [quantity, setQuantity] = useState(10000);
  const [limitPrice, setLimitPrice] = useState<number>(0);
  const [account, setAccount] = useState<CustodialDematAccount>(() => createInitialDematAccount(stocks));
  const [activeTab, setActiveTab] = useState<'staging' | 'demat' | 'executions'>('staging');
  const [executing, setExecuting] = useState(false);
  const [executionMessage, setExecutionMessage] = useState<string | null>(null);

  useEscapeToClose(isOpen, onClose);
  const { orderBook } = useOrderBook(selectedSymbol, isOpen && activeTab === 'staging');

  // Hydrate initial custodial demat once stocks load if empty
  useEffect(() => {
    if (stocks.length > 0 && Object.keys(account.portfolioHoldings).length === 0 && account.executedTrades.length === 0) {
      setAccount(createInitialDematAccount(stocks));
    }
  }, [stocks, account.portfolioHoldings, account.executedTrades.length]);

  useEffect(() => {
    if (initialSymbol) {
      setSelectedSymbol(initialSymbol);
    } else if (stocks.length > 0 && !stocks.some((s) => s.symbol === selectedSymbol)) {
      setSelectedSymbol(stocks[0].symbol);
    }
  }, [initialSymbol, stocks, selectedSymbol]);

  const activeStock = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) || stocks[0],
    [stocks, selectedSymbol]
  );

  const plan: AlgorithmicOrderPlan | null = useMemo(() => {
    if (!activeStock) return null;
    return generateAlgorithmicOrderPlan(
      activeStock,
      side,
      strategy,
      quantity,
      limitPrice > 0 ? limitPrice : undefined,
      500,
      8
    );
  }, [activeStock, side, strategy, quantity, limitPrice]);

  if (!isOpen) return null;

  const handleExecutePlan = () => {
    if (!activeStock || !plan) return;
    setExecuting(true);
    setExecutionMessage('Staging paper TMS slice schedule...');

    setTimeout(() => {
      const execGross = plan.estimatedTotalGrossAmount;
      const commission = plan.estimatedBrokerCommission;
      const sebonFee = plan.estimatedSebonFee;
      const dpFee = plan.estimatedDpFee;
      const netCash = plan.estimatedNetCashOutflow;

      const newTrade: SimulatedTradeExecution = {
        executionId: `EX-${Date.now().toString().slice(-5)}`,
        orderId: plan.orderId,
        symbol: activeStock.symbol,
        side,
        strategy,
        executedQuantity: quantity,
        avgPrice: plan.expectedAvgExecutionPrice,
        grossAmount: execGross,
        commission,
        sebonFee,
        dpFee,
        netCashAmount: netCash,
        timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }) + ' NPT'
      };

      setAccount((prev) => {
        const nextCash = side === 'BUY' ? prev.cashBalance - netCash : prev.cashBalance + netCash;
        const currentHolding = prev.portfolioHoldings[activeStock.symbol] || {
          shares: 0,
          avgCost: 0,
          currentPrice: activeStock.ltp,
          marketValue: 0,
          unrealizedPnl: 0
        };

        let nextShares = currentHolding.shares;
        let nextAvgCost = currentHolding.avgCost;

        if (side === 'BUY') {
          const totalCost = currentHolding.shares * currentHolding.avgCost + execGross;
          nextShares = currentHolding.shares + quantity;
          nextAvgCost = Number((totalCost / nextShares).toFixed(1));
        } else {
          nextShares = Math.max(0, currentHolding.shares - quantity);
        }

        const nextMarketValue = nextShares * activeStock.ltp;
        const nextPnl = nextMarketValue - nextShares * nextAvgCost;

        return {
          cashBalance: nextCash,
          portfolioHoldings: {
            ...prev.portfolioHoldings,
            [activeStock.symbol]: {
              shares: nextShares,
              avgCost: nextAvgCost,
              currentPrice: activeStock.ltp,
              marketValue: nextMarketValue,
              unrealizedPnl: nextPnl
            }
          },
          executedTrades: [newTrade, ...prev.executedTrades]
        };
      });

      setExecuting(false);
      setExecutionMessage(
        `Staged paper ${strategy} execution of ${quantity.toLocaleString()} shares of ${activeStock.symbol} at NEPSE LTP!`
      );
      setActiveTab('demat');
    }, 600);
  };

  const handleResetSandbox = () => {
    setAccount(createInitialDematAccount(stocks));
    setExecutionMessage(null);
  };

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
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold font-display uppercase tracking-wider text-white">
                  Algorithmic Order Staging Sandbox &amp; TMS Estimator
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                  PAPER STAGING · LIVE NEPSE LTP
                </span>
              </div>
              <p className="text-xs text-stone-400 font-mono">
                Model institutional slice schedules, SEBON brokerage commission tiers, and liquidity slippage against live closing prices
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-stone-950 border border-stone-800 text-xs font-mono">
              <Wallet className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-stone-400">Demat Cash:</span>
              <span className="font-bold text-white tabular-nums">
                रू {(account.cashBalance / 100000).toFixed(2)} Lakhs
              </span>
            </div>

            <button
              onClick={handleResetSandbox}
              title="Reset Virtual Demat Account"
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-nav Tabs */}
        <div className="px-5 py-2.5 border-b border-stone-800/80 bg-stone-900/90 flex flex-wrap items-center gap-2 text-xs font-mono">
          <button
            onClick={() => setActiveTab('staging')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
              activeTab === 'staging'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Order Staging &amp; Slice Schedule</span>
          </button>
          <button
            onClick={() => setActiveTab('demat')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
              activeTab === 'demat'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Paper Demat Portfolio ({Object.keys(account.portfolioHoldings).length})</span>
          </button>
          <button
            onClick={() => setActiveTab('executions')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
              activeTab === 'executions'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Staged Trade Ledger ({account.executedTrades.length})</span>
          </button>
        </div>

        {/* Execution Alert Notification */}
        {executionMessage && (
          <div className="px-5 py-2 bg-emerald-950/40 border-b border-emerald-800/40 text-xs font-mono text-emerald-300 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>{executionMessage}</span>
            </div>
            <button onClick={() => setExecutionMessage(null)} className="text-stone-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {!activeStock || !plan ? (
            <div className="py-12 text-center text-stone-400 font-mono text-xs">
              Waiting for synchronized NEPSE stocks to stage orders...
            </div>
          ) : activeTab === 'staging' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* ORDER INPUT FORM */}
              <div className="lg:col-span-5 space-y-4">
                <div className="p-4 rounded-xl bg-stone-950 border border-stone-800 space-y-3 text-xs font-mono">
                  <div className="flex items-center justify-between border-b border-stone-800 pb-2">
                    <span className="font-bold text-white uppercase tracking-wider">Order Parameters</span>
                    <span className="text-stone-400">Mon–Fri 11:00–15:00 NPT</span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-stone-400 text-[11px]">Select Listed Ticker ({stocks.length})</label>
                    <select
                      value={selectedSymbol}
                      onChange={(e) => {
                        setSelectedSymbol(e.target.value);
                        setLimitPrice(0);
                      }}
                      className="w-full bg-stone-900 border border-stone-800 rounded-lg p-2 text-white font-bold text-xs outline-none focus:border-cyan-500"
                    >
                      {[...stocks]
                        .sort((a, b) => a.symbol.localeCompare(b.symbol))
                        .map((s) => (
                          <option key={s.symbol} value={s.symbol}>
                            {s.symbol} · {s.name} (LTP रू {s.ltp.toFixed(1)})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setSide('BUY')}
                      className={`py-2 rounded-lg font-bold border transition-all ${
                        side === 'BUY'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                          : 'bg-stone-900 text-stone-400 border-stone-800'
                      }`}
                    >
                      BUY
                    </button>
                    <button
                      onClick={() => setSide('SELL')}
                      className={`py-2 rounded-lg font-bold border transition-all ${
                        side === 'SELL'
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                          : 'bg-stone-900 text-stone-400 border-stone-800'
                      }`}
                    >
                      SELL
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="text-stone-400 text-[11px]">Execution Algorithm</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['VWAP', 'TWAP', 'ICEBERG', 'LIMIT', 'MARKET'] as AlgoStrategy[]).map((strat) => (
                        <button
                          key={strat}
                          onClick={() => setStrategy(strat)}
                          className={`py-1.5 rounded text-[11px] font-bold border transition-all ${
                            strategy === strat
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                              : 'bg-stone-900 text-stone-400 border-stone-800'
                          }`}
                        >
                          {strat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-stone-400 text-[11px]">Quantity (Shares)</label>
                      <input
                        type="number"
                        step="100"
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(10, parseInt(e.target.value, 10) || 10))}
                        className="w-full bg-stone-900 border border-stone-800 rounded-lg p-2 text-white font-bold tabular-nums outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-stone-400 text-[11px]">Target / Limit Price</label>
                      <input
                        type="number"
                        step="0.5"
                        placeholder={`LTP: ${activeStock.ltp}`}
                        value={limitPrice || ''}
                        onChange={(e) => setLimitPrice(parseFloat(e.target.value) || 0)}
                        className="w-full bg-stone-900 border border-stone-800 rounded-lg p-2 text-white font-bold tabular-nums outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    {[1000, 5000, 10000, 25000, 50000].map((q) => (
                      <button
                        key={q}
                        onClick={() => setQuantity(q)}
                        className="px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 text-[10px] text-stone-400 border border-stone-800"
                      >
                        {q >= 1000 ? `${q / 1000}k` : q}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const bestBid = orderBook?.buys?.[0];
                    const bestAsk = orderBook?.sells?.[0];
                    const spread = bestBid && bestAsk ? (bestAsk.price - bestBid.price).toFixed(1) : null;
                    return (
                      <div className="px-3 py-2 rounded-lg bg-stone-900/90 border border-stone-800 flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-3">
                          <span className="text-emerald-400 font-semibold tabular-nums">
                            Bid: {bestBid ? `रू ${bestBid.price.toFixed(1)} (${bestBid.quantity})` : '—'}
                          </span>
                          <span className="text-rose-400 font-semibold tabular-nums">
                            Ask: {bestAsk ? `रू ${bestAsk.price.toFixed(1)} (${bestAsk.quantity})` : '—'}
                          </span>
                        </div>
                        <span className="text-stone-400 tabular-nums">
                          {spread !== null ? `Spread: रू ${spread}` : orderBook?.marketStatus === 'OPEN' ? 'Depth Sync' : 'Market Closed'}
                        </span>
                      </div>
                    );
                  })()}

                  <button
                    onClick={handleExecutePlan}
                    disabled={executing}
                    className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 transition-all cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-black" />
                    <span>{executing ? 'Staging Algo Slices...' : `Stage Paper ${strategy} Order`}</span>
                  </button>
                </div>

                {plan.riskWarnings.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-800/40 space-y-1 text-xs font-mono">
                    <div className="font-bold text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Execution Alerts</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-amber-200/80 text-[11px]">
                      {plan.riskWarnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* SLICE TIMELINE & COST MATRIX */}
              <div className="lg:col-span-7 space-y-4 text-xs font-mono">
                <div className="p-4 rounded-xl bg-stone-950 border border-stone-800 space-y-3">
                  <div className="flex items-center justify-between border-b border-stone-800 pb-2">
                    <span className="font-bold text-white uppercase tracking-wider">
                      Execution Summary &amp; SEBON Fees ({strategy})
                    </span>
                    <span className="text-cyan-400 font-bold tabular-nums">Estimated Avg: रू {plan.expectedAvgExecutionPrice}</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-stone-300">
                    <div className="p-2.5 rounded bg-stone-900 border border-stone-800">
                      <div className="text-[10px] text-stone-400 uppercase">Gross Value</div>
                      <div className="font-bold text-white tabular-nums">
                        रू {(plan.estimatedTotalGrossAmount / 100000).toFixed(2)} L
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-stone-900 border border-stone-800">
                      <div className="text-[10px] text-stone-400 uppercase">Broker Commission</div>
                      <div className="font-bold text-amber-300 tabular-nums">
                        रू {plan.estimatedBrokerCommission.toLocaleString()}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-stone-900 border border-stone-800">
                      <div className="text-[10px] text-stone-400 uppercase">SEBON + DP Fee</div>
                      <div className="font-bold text-stone-300 tabular-nums">
                        रू {(plan.estimatedSebonFee + plan.estimatedDpFee).toFixed(1)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-stone-900 border border-stone-800">
                      <div className="text-[10px] text-stone-400 uppercase">Slippage Estimate</div>
                      <div className="font-bold text-rose-400 tabular-nums">
                        +{plan.totalEstimatedSlippageBps} bps
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-stone-950 border border-stone-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white uppercase tracking-wider">
                      Scheduled Slice Decomposition ({plan.slices.length} Slices)
                    </span>
                    <span className="text-stone-400 text-[11px]">{plan.executionTimeframe}</span>
                  </div>

                  <div className="overflow-x-auto border border-stone-800 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-900 border-b border-stone-800 text-[10px] text-stone-400 uppercase">
                        <tr>
                          <th className="py-2 px-2.5">#</th>
                          <th className="py-2 px-2.5">Time</th>
                          <th className="py-2 px-2.5 text-right">Target Qty</th>
                          <th className="py-2 px-2.5 text-right">Exp. Rate</th>
                          <th className="py-2 px-2.5 text-right">Slice Slippage</th>
                          <th className="py-2 px-2.5 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-800/70">
                        {plan.slices.map((slice) => (
                          <tr key={slice.sliceIndex} className="hover:bg-stone-900/50">
                            <td className="py-2 px-2.5 text-stone-500">#{slice.sliceIndex}</td>
                            <td className="py-2 px-2.5 font-bold text-stone-300">{slice.scheduledTime}</td>
                            <td className="py-2 px-2.5 text-right font-bold text-white tabular-nums">
                              {slice.targetQuantity.toLocaleString()}
                            </td>
                            <td className="py-2 px-2.5 text-right tabular-nums text-stone-200">
                              रू {slice.expectedExecutionPrice.toFixed(1)}
                            </td>
                            <td className="py-2 px-2.5 text-right tabular-nums text-amber-300">
                              +{slice.simulatedSlippageBps} bps
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                  slice.status === 'DISGUISED'
                                    ? 'bg-purple-500/10 text-purple-300 border-purple-500/30'
                                    : 'bg-stone-800 text-stone-400 border-stone-700'
                                }`}
                              >
                                {slice.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          ) : activeTab === 'demat' ? (
            <div className="space-y-4 font-mono text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-stone-950 border border-stone-800">
                  <div className="text-[10px] text-stone-400 uppercase">Available Cash Balance</div>
                  <div className="text-xl font-bold text-white tabular-nums mt-1">
                    रू {(account.cashBalance / 100000).toFixed(2)} Lakhs
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-stone-950 border border-stone-800">
                  <div className="text-[10px] text-stone-400 uppercase">Equity Portfolio Value</div>
                  <div className="text-xl font-bold text-cyan-400 tabular-nums mt-1">
                    रू{' '}
                    {(
                      Object.values(account.portfolioHoldings).reduce((acc, h) => acc + h.marketValue, 0) / 100000
                    ).toFixed(2)}{' '}
                    Lakhs
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-stone-950 border border-stone-800">
                  <div className="text-[10px] text-stone-400 uppercase">Unrealized P&amp;L</div>
                  {(() => {
                    const totalPnl = Object.values(account.portfolioHoldings).reduce(
                      (acc, h) => acc + h.unrealizedPnl,
                      0
                    );
                    return (
                      <div
                        className={`text-xl font-bold tabular-nums mt-1 ${
                          totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {totalPnl >= 0 ? '+' : ''}रू {(totalPnl / 100000).toFixed(2)} Lakhs
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="overflow-x-auto border border-stone-800/80 rounded-xl bg-stone-950/50">
                <table className="w-full text-left">
                  <thead className="bg-stone-950 border-b border-stone-800 text-[10px] text-stone-400 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Ticker</th>
                      <th className="py-2.5 px-3 text-right">Shares Held</th>
                      <th className="py-2.5 px-3 text-right">Avg Cost</th>
                      <th className="py-2.5 px-3 text-right">LTP</th>
                      <th className="py-2.5 px-3 text-right">Market Value</th>
                      <th className="py-2.5 px-3 text-right">Unrealized P&amp;L</th>
                      <th className="py-2.5 px-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/70">
                    {Object.entries(account.portfolioHoldings).map(([sym, h]) => (
                      <tr key={sym} className="hover:bg-stone-800/40">
                        <td className="py-2.5 px-3 font-bold text-white">{sym}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-white tabular-nums">
                          {h.shares.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right text-stone-300 tabular-nums">रू {h.avgCost.toFixed(1)}</td>
                        <td className="py-2.5 px-3 text-right text-stone-300 tabular-nums">रू {h.currentPrice.toFixed(1)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-white tabular-nums">
                          रू {(h.marketValue / 100000).toFixed(2)} L
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">
                          <span className={`font-bold ${h.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {h.unrealizedPnl >= 0 ? '+' : ''}रू {(h.unrealizedPnl / 100000).toFixed(2)} L
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            onClick={() => {
                              setSelectedSymbol(sym);
                              setSide('SELL');
                              setActiveTab('staging');
                            }}
                            className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] hover:bg-rose-500/30"
                          >
                            Sell Algo
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-3 font-mono text-xs">
              <div className="overflow-x-auto border border-stone-800/80 rounded-xl bg-stone-950/50">
                <table className="w-full text-left">
                  <thead className="bg-stone-950 border-b border-stone-800 text-[10px] text-stone-400 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Execution ID</th>
                      <th className="py-2.5 px-3">Timestamp</th>
                      <th className="py-2.5 px-3">Ticker</th>
                      <th className="py-2.5 px-3">Side</th>
                      <th className="py-2.5 px-3">Algorithm</th>
                      <th className="py-2.5 px-3 text-right">Shares</th>
                      <th className="py-2.5 px-3 text-right">Avg Rate</th>
                      <th className="py-2.5 px-3 text-right">Gross Amount</th>
                      <th className="py-2.5 px-3 text-right">Broker Fees</th>
                      <th className="py-2.5 px-3 text-right">Net Settlement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/70">
                    {account.executedTrades.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-stone-400">
                          No paper executions staged in this session yet.
                        </td>
                      </tr>
                    ) : (
                      account.executedTrades.map((t) => (
                        <tr key={t.executionId} className="hover:bg-stone-800/40">
                          <td className="py-2.5 px-3 text-stone-400">{t.executionId}</td>
                          <td className="py-2.5 px-3 text-stone-400">{t.timestamp}</td>
                          <td className="py-2.5 px-3 font-bold text-white">{t.symbol}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                t.side === 'BUY'
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                              }`}
                            >
                              {t.side}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-cyan-300">{t.strategy}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-white font-bold">
                            {t.executedQuantity.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-stone-200">रू {t.avgPrice.toFixed(1)}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-stone-200">
                            रू {(t.grossAmount / 100000).toFixed(2)} L
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-amber-300">
                            रू {t.commission.toFixed(0)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-white">
                            रू {(t.netCashAmount / 100000).toFixed(2)} L
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
