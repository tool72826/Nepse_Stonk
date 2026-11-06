import React, { useState, useEffect } from 'react';
import { NepseStock } from '../../data/nepseData';
import { RefreshCw, Layers, ArrowUpRight, ArrowDownRight, Calculator, Zap, Play, Pause, CheckCircle2, AlertCircle } from 'lucide-react';

interface Props {
  stock: NepseStock;
}

export interface OrderBookLevel {
  orders: number;
  quantity: number;
  price: number;
}

export const NepseOrderBook: React.FC<Props> = ({ stock }) => {
  const [bids, setBids] = useState<OrderBookLevel[]>([]);
  const [asks, setAsks] = useState<OrderBookLevel[]>([]);
  const [lastTickType, setLastTickType] = useState<'BUY' | 'SELL' | null>('BUY');
  const [isFlashing, setIsFlashing] = useState(false);
  const [tickSpeedMs, setTickSpeedMs] = useState<number>(2800);
  const [isTicksPaused, setIsTicksPaused] = useState<boolean>(false);

  // Simulated Quick Order Ticket State
  const [orderSide, setOrderSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderPrice, setOrderPrice] = useState<number>(stock.ltp);
  const [orderQty, setOrderQty] = useState<number>(500);
  const [orderSuccessMsg, setOrderSuccessMsg] = useState<string | null>(null);

  // Market Order Impact Calculator State
  const [impactQty, setImpactQty] = useState<number>(2500);
  const [showImpactModal, setShowImpactModal] = useState<boolean>(false);

  // Generate dynamic Level-2 order book depth around stock.ltp
  useEffect(() => {
    const generateDepth = () => {
      if (isTicksPaused) return;

      const ltp = stock.ltp;
      const step = ltp > 1000 ? 5 : ltp > 500 ? 1 : 0.5;

      const newBids: OrderBookLevel[] = [
        { orders: 8 + Math.floor(Math.random() * 12), quantity: 1200 + Math.floor(Math.random() * 3500), price: ltp - step },
        { orders: 5 + Math.floor(Math.random() * 10), quantity: 1800 + Math.floor(Math.random() * 4200), price: ltp - step * 2 },
        { orders: 12 + Math.floor(Math.random() * 15), quantity: 2500 + Math.floor(Math.random() * 5000), price: ltp - step * 3 },
        { orders: 4 + Math.floor(Math.random() * 8), quantity: 900 + Math.floor(Math.random() * 2800), price: ltp - step * 4 },
        { orders: 15 + Math.floor(Math.random() * 20), quantity: 3200 + Math.floor(Math.random() * 6000), price: ltp - step * 5 },
      ];

      const newAsks: OrderBookLevel[] = [
        { orders: 6 + Math.floor(Math.random() * 10), quantity: 1100 + Math.floor(Math.random() * 3200), price: ltp + step },
        { orders: 9 + Math.floor(Math.random() * 12), quantity: 1900 + Math.floor(Math.random() * 4100), price: ltp + step * 2 },
        { orders: 11 + Math.floor(Math.random() * 14), quantity: 2200 + Math.floor(Math.random() * 4800), price: ltp + step * 3 },
        { orders: 7 + Math.floor(Math.random() * 9), quantity: 1400 + Math.floor(Math.random() * 3100), price: ltp + step * 4 },
        { orders: 18 + Math.floor(Math.random() * 22), quantity: 4100 + Math.floor(Math.random() * 7000), price: ltp + step * 5 },
      ];

      setBids(newBids);
      setAsks(newAsks);
      setLastTickType(Math.random() > 0.48 ? 'BUY' : 'SELL');
      setIsFlashing(true);

      const timer = setTimeout(() => setIsFlashing(false), 600);
      return () => clearTimeout(timer);
    };

    generateDepth();
    const interval = setInterval(generateDepth, tickSpeedMs);
    return () => clearInterval(interval);
  }, [stock.symbol, stock.ltp, tickSpeedMs, isTicksPaused]);

  // Update order price default when stock changes
  useEffect(() => {
    setOrderPrice(stock.ltp);
  }, [stock.symbol, stock.ltp]);

  const totalBidQty = bids.reduce((acc, b) => acc + b.quantity, 0);
  const totalAskQty = asks.reduce((acc, a) => acc + a.quantity, 0);
  const totalQty = totalBidQty + totalAskQty || 1;
  const bidRatio = Math.round((totalBidQty / totalQty) * 100);
  const askRatio = 100 - bidRatio;

  const bestBid = bids[0]?.price || stock.ltp - 0.5;
  const bestAsk = asks[0]?.price || stock.ltp + 0.5;
  const spread = Math.max(0, bestAsk - bestBid);
  const spreadPercent = ((spread / stock.ltp) * 100).toFixed(2);

  const maxBidQty = Math.max(...bids.map((b) => b.quantity), 1);
  const maxAskQty = Math.max(...asks.map((a) => a.quantity), 1);

  // Calculate market impact of buying impactQty shares
  const computeMarketImpact = (targetQty: number, side: 'BUY' | 'SELL') => {
    const depthLevels = side === 'BUY' ? asks : bids;
    let remaining = targetQty;
    let totalCost = 0;
    let levelsConsumed = 0;

    for (const level of depthLevels) {
      levelsConsumed++;
      const taken = Math.min(remaining, level.quantity);
      totalCost += taken * level.price;
      remaining -= taken;
      if (remaining <= 0) break;
    }

    const filledQty = targetQty - Math.max(0, remaining);
    const avgPrice = filledQty > 0 ? totalCost / filledQty : side === 'BUY' ? bestAsk : bestBid;
    const basePrice = side === 'BUY' ? bestAsk : bestBid;
    const slippagePct = Math.max(0, ((avgPrice - basePrice) / basePrice) * 100);

    return {
      filledQty,
      unfilledQty: Math.max(0, remaining),
      avgPrice,
      totalCostLakhs: (totalCost / 100000).toFixed(2),
      slippagePct: slippagePct.toFixed(2),
      levelsConsumed
    };
  };

  const impactResult = computeMarketImpact(impactQty, orderSide);

  const handlePlaceSimulatedOrder = () => {
    if (orderSide === 'BUY') {
      // Add order to top bid or match ask
      setBids((prev) => [
        { orders: 1, quantity: orderQty, price: orderPrice },
        ...prev.slice(0, 4)
      ]);
    } else {
      setAsks((prev) => [
        { orders: 1, quantity: orderQty, price: orderPrice },
        ...prev.slice(0, 4)
      ]);
    }

    setOrderSuccessMsg(`⚡ Simulated ${orderSide} Order for ${orderQty} sh of ${stock.symbol} @ रू ${orderPrice} placed!`);
    setTimeout(() => setOrderSuccessMsg(null), 3500);
  };

  return (
    <div className="w-full bg-stone-950/90 border border-stone-800 rounded-lg p-3.5 space-y-3 font-mono shadow-lg text-stone-200">
      {/* Header & Speed Controls */}
      <div className="flex flex-wrap items-center justify-between pb-2 border-b border-stone-800 gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-sky-400" />
          <span className="font-bold text-white text-xs uppercase tracking-wider font-sans">
            Level-2 Depth of Market ({stock.symbol})
          </span>
        </div>

        {/* Speed Controls */}
        <div className="flex items-center gap-2 text-[10px]">
          <span className="text-stone-400">Spread:</span>
          <span className="text-stone-200 font-bold">
            रू {spread.toFixed(1)} ({spreadPercent}%)
          </span>

          <div className="flex items-center gap-1 bg-stone-900 p-0.5 rounded border border-stone-800 ml-1">
            <button
              onClick={() => setIsTicksPaused(!isTicksPaused)}
              className="p-1 text-stone-400 hover:text-white"
              title={isTicksPaused ? 'Resume Book Ticks' : 'Pause Book Ticks'}
            >
              {isTicksPaused ? <Play className="w-3 h-3 text-emerald-400" /> : <Pause className="w-3 h-3 text-amber-400" />}
            </button>
            <button
              onClick={() => setTickSpeedMs(tickSpeedMs === 2800 ? 1000 : tickSpeedMs === 1000 ? 5000 : 2800)}
              className="px-1.5 py-0.5 font-bold text-sky-400 hover:text-white rounded"
            >
              {tickSpeedMs === 1000 ? '1s' : tickSpeedMs === 2800 ? '2.8s' : '5s'}
            </button>
          </div>

          <RefreshCw className={`w-3 h-3 text-sky-400 ${isFlashing ? 'animate-spin' : ''}`} />
        </div>
      </div>

      {/* Bid vs Ask Cumulative Pressure Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] text-stone-400 font-sans">
          <span className="text-emerald-400 font-bold flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3" /> Buyers {bidRatio}% ({totalBidQty.toLocaleString()} shares)
          </span>
          <span className="text-rose-400 font-bold flex items-center gap-1">
            Sellers {askRatio}% ({totalAskQty.toLocaleString()} shares) <ArrowDownRight className="w-3 h-3" />
          </span>
        </div>
        <div className="w-full h-2 bg-stone-900 rounded-full flex overflow-hidden border border-stone-800">
          <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${bidRatio}%` }} />
          <div className="h-full bg-rose-500 transition-all duration-500" style={{ width: `${askRatio}%` }} />
        </div>
      </div>

      {/* Dual Column Depth Table (Click level to fill order ticket) */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        {/* BUY BIDS (LEFT) */}
        <div className="border border-emerald-950/60 bg-emerald-950/10 rounded p-2 space-y-1">
          <div className="flex items-center justify-between text-[10px] text-emerald-400/80 uppercase font-bold border-b border-emerald-900/40 pb-1">
            <span>Orders</span>
            <span>Qty</span>
            <span>Bid Price</span>
          </div>
          <div className="space-y-1">
            {bids.map((b, i) => {
              const widthPct = Math.min(100, Math.round((b.quantity / maxBidQty) * 100));
              return (
                <div
                  key={i}
                  onClick={() => {
                    setOrderSide('SELL');
                    setOrderPrice(b.price);
                    setOrderQty(b.quantity);
                  }}
                  className="relative flex items-center justify-between py-0.5 px-1 text-[11px] rounded overflow-hidden cursor-pointer hover:bg-emerald-500/20 transition-colors"
                  title="Click to Sell into this Bid"
                >
                  <div
                    className="absolute right-0 top-0 bottom-0 bg-emerald-500/15 transition-all duration-300 pointer-events-none"
                    style={{ width: `${widthPct}%` }}
                  />
                  <span className="text-stone-400 text-[10px] z-10">{b.orders}</span>
                  <span className="text-stone-200 z-10">{b.quantity.toLocaleString()}</span>
                  <span className="font-bold text-emerald-400 z-10">रू {b.price.toFixed(1)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* SELL ASKS (RIGHT) */}
        <div className="border border-rose-950/60 bg-rose-950/10 rounded p-2 space-y-1">
          <div className="flex items-center justify-between text-[10px] text-rose-400/80 uppercase font-bold border-b border-rose-900/40 pb-1">
            <span>Ask Price</span>
            <span>Qty</span>
            <span>Orders</span>
          </div>
          <div className="space-y-1">
            {asks.map((a, i) => {
              const widthPct = Math.min(100, Math.round((a.quantity / maxAskQty) * 100));
              return (
                <div
                  key={i}
                  onClick={() => {
                    setOrderSide('BUY');
                    setOrderPrice(a.price);
                    setOrderQty(a.quantity);
                  }}
                  className="relative flex items-center justify-between py-0.5 px-1 text-[11px] rounded overflow-hidden cursor-pointer hover:bg-rose-500/20 transition-colors"
                  title="Click to Buy from this Ask"
                >
                  <div
                    className="absolute left-0 top-0 bottom-0 bg-rose-500/15 transition-all duration-300 pointer-events-none"
                    style={{ width: `${widthPct}%` }}
                  />
                  <span className="font-bold text-rose-400 z-10">रू {a.price.toFixed(1)}</span>
                  <span className="text-stone-200 z-10">{a.quantity.toLocaleString()}</span>
                  <span className="text-stone-400 text-[10px] z-10">{a.orders}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick Action Buttons & Order Ticket Simulator */}
      <div className="p-2.5 bg-stone-900/80 border border-stone-800 rounded-md space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1 font-bold text-white text-[11px] uppercase">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Interactive Quick Execution Ticket</span>
          </div>
          <button
            onClick={() => setShowImpactModal(!showImpactModal)}
            className="text-[10px] text-sky-400 hover:text-sky-300 flex items-center gap-1 font-sans"
          >
            <Calculator className="w-3 h-3" />
            <span>Market Impact Calculator</span>
          </button>
        </div>

        {orderSuccessMsg && (
          <div className="p-1.5 rounded bg-emerald-950/60 border border-emerald-800/80 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 animate-in fade-in">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
            <span>{orderSuccessMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs font-mono">
          <div className="flex items-center gap-1 bg-stone-950 p-0.5 rounded border border-stone-800">
            <button
              onClick={() => setOrderSide('BUY')}
              className={`flex-1 py-1 rounded text-[10px] font-bold transition-colors ${
                orderSide === 'BUY' ? 'bg-emerald-500 text-black' : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              BUY
            </button>
            <button
              onClick={() => setOrderSide('SELL')}
              className={`flex-1 py-1 rounded text-[10px] font-bold transition-colors ${
                orderSide === 'SELL' ? 'bg-rose-500 text-black' : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              SELL
            </button>
          </div>

          <div>
            <input
              type="number"
              placeholder="Price (NPR)"
              value={orderPrice}
              onChange={(e) => setOrderPrice(Number(e.target.value))}
              className="w-full bg-stone-950 border border-stone-800 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-sky-500 font-mono"
            />
          </div>

          <div>
            <input
              type="number"
              placeholder="Quantity"
              value={orderQty}
              onChange={(e) => setOrderQty(Number(e.target.value))}
              className="w-full bg-stone-950 border border-stone-800 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-sky-500 font-mono"
            />
          </div>

          <button
            onClick={handlePlaceSimulatedOrder}
            className={`py-1 rounded font-bold text-xs font-sans transition-colors ${
              orderSide === 'BUY'
                ? 'bg-emerald-500 hover:bg-emerald-400 text-black'
                : 'bg-rose-500 hover:bg-rose-400 text-white'
            }`}
          >
            Submit {orderSide}
          </button>
        </div>
      </div>

      {/* Market Impact Calculator Modal / Section */}
      {showImpactModal && (
        <div className="p-3 bg-stone-900/90 border border-sky-800/60 rounded-md space-y-2 text-xs font-sans animate-in fade-in">
          <div className="flex items-center justify-between pb-1 border-b border-stone-800 font-mono text-[11px]">
            <span className="font-bold text-sky-400 flex items-center gap-1">
              <Calculator className="w-3.5 h-3.5" /> Market Liquidity Impact Calculator
            </span>
            <button onClick={() => setShowImpactModal(false)} className="text-stone-400 hover:text-white">
              ✕
            </button>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs">
            <span className="text-stone-400">Desired Order Size:</span>
            <input
              type="number"
              value={impactQty}
              onChange={(e) => setImpactQty(Number(e.target.value))}
              className="w-28 bg-stone-950 border border-stone-800 rounded px-2 py-1 text-white text-xs"
            />
            <span className="text-stone-400">shares of {stock.symbol}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs pt-1">
            <div className="p-2 bg-stone-950 rounded border border-stone-800">
              <span className="text-[10px] text-stone-400">Estimated Avg Price</span>
              <div className="font-bold text-white text-xs mt-0.5">रू {impactResult.avgPrice.toFixed(1)}</div>
            </div>
            <div className="p-2 bg-stone-950 rounded border border-stone-800">
              <span className="text-[10px] text-stone-400">Est. Outlay</span>
              <div className="font-bold text-emerald-400 text-xs mt-0.5">रू {impactResult.totalCostLakhs} Lakhs</div>
            </div>
            <div className="p-2 bg-stone-950 rounded border border-stone-800">
              <span className="text-[10px] text-stone-400">Market Slippage</span>
              <div className="font-bold text-amber-400 text-xs mt-0.5">+{impactResult.slippagePct}%</div>
            </div>
            <div className="p-2 bg-stone-950 rounded border border-stone-800">
              <span className="text-[10px] text-stone-400">Depth Levels</span>
              <div className="font-bold text-sky-400 text-xs mt-0.5">{impactResult.levelsConsumed} / 5 Levels</div>
            </div>
          </div>
        </div>
      )}

      {/* Footer Status */}
      <div className="flex items-center justify-between text-[10px] text-stone-400 pt-1 border-t border-stone-800/80">
        <span>Order Book Depth: Level-2 (5 Levels)</span>
        <span className="flex items-center gap-1 font-mono">
          Last Match:{' '}
          <span className={lastTickType === 'BUY' ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
            {lastTickType === 'BUY' ? '↑ BUY MATCH' : '↓ SELL MATCH'}
          </span>
        </span>
      </div>
    </div>
  );
};

