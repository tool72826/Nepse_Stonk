export interface NepseFloorSheetTrade {
  tradeId: number;
  time: string;
  symbol: string;
  buyerBroker: number;
  sellerBroker: number;
  quantity: number;
  rate: number;
  amount: number;
}

export interface NepseBroker {
  brokerNo: number;
  name: string;
  location: string;
  status: 'Active' | 'Clearing Member';
}

// Populated dynamically by backend sync (/api/market/floorsheet)
export const NEPSE_BROKERS: Record<number, NepseBroker> = {};
export const RECENT_FLOORSHEET_TRADES: NepseFloorSheetTrade[] = [];

export interface BrokerPerformance {
  brokerNo: number;
  name: string;
  buyTurnover: number;
  sellTurnover: number;
  totalTurnover: number;
  netTurnover: number;
  topBoughtSymbols: string[];
  topSoldSymbols: string[];
  tradeCount: number;
}

export function computeBrokerAnalytics(
  trades: NepseFloorSheetTrade[] = [],
  brokers: Record<number, NepseBroker> = NEPSE_BROKERS
): BrokerPerformance[] {
  const map: Record<
    number,
    {
      buyTurnover: number;
      sellTurnover: number;
      trades: number;
      buys: Record<string, number>;
      sells: Record<string, number>;
    }
  > = {};

  for (const t of trades) {
    if (t.buyerBroker > 0) {
      if (!map[t.buyerBroker]) {
        map[t.buyerBroker] = { buyTurnover: 0, sellTurnover: 0, trades: 0, buys: {}, sells: {} };
      }
      map[t.buyerBroker].buyTurnover += t.amount;
      map[t.buyerBroker].trades += 1;
      map[t.buyerBroker].buys[t.symbol] = (map[t.buyerBroker].buys[t.symbol] || 0) + t.amount;
    }

    if (t.sellerBroker > 0) {
      if (!map[t.sellerBroker]) {
        map[t.sellerBroker] = { buyTurnover: 0, sellTurnover: 0, trades: 0, buys: {}, sells: {} };
      }
      map[t.sellerBroker].sellTurnover += t.amount;
      map[t.sellerBroker].trades += 1;
      map[t.sellerBroker].sells[t.symbol] = (map[t.sellerBroker].sells[t.symbol] || 0) + t.amount;
    }
  }

  const list: BrokerPerformance[] = Object.keys(map).map((k) => {
    const bNo = Number(k);
    const data = map[bNo];
    const brokerMeta = brokers[bNo] || { name: `Broker #${bNo}`, location: 'Nepal' };

    const topBought = Object.entries(data.buys)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([sym]) => sym);

    const topSold = Object.entries(data.sells)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([sym]) => sym);

    return {
      brokerNo: bNo,
      name: brokerMeta.name,
      buyTurnover: data.buyTurnover,
      sellTurnover: data.sellTurnover,
      totalTurnover: data.buyTurnover + data.sellTurnover,
      netTurnover: data.buyTurnover - data.sellTurnover,
      topBoughtSymbols: topBought,
      topSoldSymbols: topSold,
      tradeCount: data.trades,
    };
  });

  return list.sort((a, b) => b.totalTurnover - a.totalTurnover);
}

export interface BrokerClusterItem {
  brokerNo: number;
  name: string;
  shares: number;
  amount: number;
  tradeCount: number;
  percent: number;
}

export interface StockBrokerActivity {
  symbol: string;
  totalBuyShares: number;
  totalBuyAmount: number;
  totalSellShares: number;
  totalSellAmount: number;
  netAmount: number;
  netShares: number;
  sentiment: 'ACCUMULATION' | 'DISTRIBUTION' | 'NEUTRAL';
  topBuyers: BrokerClusterItem[];
  topSellers: BrokerClusterItem[];
  matchedDirectTrades: NepseFloorSheetTrade[];
  brokersMaskedIntraday: boolean;
}

/**
 * Computes institutional broker buy/sell clustering strictly from recorded session floorsheet prints.
 * Guards against NEPSE intraday masked broker IDs (0) until post-close reconciliation.
 */
export function getStockBrokerActivity(
  symbol: string,
  trades: NepseFloorSheetTrade[] = [],
  brokers: Record<number, NepseBroker> = NEPSE_BROKERS
): StockBrokerActivity {
  const sym = symbol.trim().toUpperCase();
  const directTrades = trades.filter((t) => t.symbol === sym);

  if (directTrades.length === 0) {
    return {
      symbol: sym,
      totalBuyShares: 0,
      totalBuyAmount: 0,
      totalSellShares: 0,
      totalSellAmount: 0,
      netAmount: 0,
      netShares: 0,
      sentiment: 'NEUTRAL',
      topBuyers: [],
      topSellers: [],
      matchedDirectTrades: [],
      brokersMaskedIntraday: false
    };
  }

  const buyMap: Record<number, { shares: number; amount: number; count: number }> = {};
  const sellMap: Record<number, { shares: number; amount: number; count: number }> = {};

  let totalBuyShares = 0;
  let totalBuyAmount = 0;
  let totalSellShares = 0;
  let totalSellAmount = 0;
  let hasMaskedPrint = false;

  for (const t of directTrades) {
    if (t.buyerBroker > 0) {
      if (!buyMap[t.buyerBroker]) buyMap[t.buyerBroker] = { shares: 0, amount: 0, count: 0 };
      buyMap[t.buyerBroker].shares += t.quantity;
      buyMap[t.buyerBroker].amount += t.amount;
      buyMap[t.buyerBroker].count += 1;
      totalBuyShares += t.quantity;
      totalBuyAmount += t.amount;
    } else {
      hasMaskedPrint = true;
    }

    if (t.sellerBroker > 0) {
      if (!sellMap[t.sellerBroker]) sellMap[t.sellerBroker] = { shares: 0, amount: 0, count: 0 };
      sellMap[t.sellerBroker].shares += t.quantity;
      sellMap[t.sellerBroker].amount += t.amount;
      sellMap[t.sellerBroker].count += 1;
      totalSellShares += t.quantity;
      totalSellAmount += t.amount;
    } else {
      hasMaskedPrint = true;
    }
  }

  const topBuyers: BrokerClusterItem[] = Object.entries(buyMap)
    .map(([bNoStr, data]) => {
      const bNo = Number(bNoStr);
      return {
        brokerNo: bNo,
        name: brokers[bNo]?.name || `Broker #${bNo}`,
        shares: data.shares,
        amount: data.amount,
        tradeCount: data.count,
        percent: totalBuyAmount > 0 ? (data.amount / totalBuyAmount) * 100 : 0
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const topSellers: BrokerClusterItem[] = Object.entries(sellMap)
    .map(([bNoStr, data]) => {
      const bNo = Number(bNoStr);
      return {
        brokerNo: bNo,
        name: brokers[bNo]?.name || `Broker #${bNo}`,
        shares: data.shares,
        amount: data.amount,
        tradeCount: data.count,
        percent: totalSellAmount > 0 ? (data.amount / totalSellAmount) * 100 : 0
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const netAmount = totalBuyAmount - totalSellAmount;
  const sentiment =
    netAmount > 100000 ? 'ACCUMULATION' : netAmount < -100000 ? 'DISTRIBUTION' : 'NEUTRAL';

  const brokersMaskedIntraday = hasMaskedPrint && topBuyers.length === 0 && topSellers.length === 0;

  return {
    symbol: sym,
    totalBuyShares,
    totalBuyAmount,
    totalSellShares,
    totalSellAmount,
    netAmount,
    netShares: totalBuyShares - totalSellShares,
    sentiment,
    topBuyers,
    topSellers,
    matchedDirectTrades: directTrades,
    brokersMaskedIntraday
  };
}
