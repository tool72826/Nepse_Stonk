import { NepseStock, NEPSE_STOCKS } from './nepseData';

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

export const NEPSE_BROKERS: Record<number, NepseBroker> = {
  1: { brokerNo: 1, name: 'Kumari Securities Pvt. Ltd.', location: 'Dillibazar, Kathmandu', status: 'Active' },
  2: { brokerNo: 2, name: 'Pandit Securities Pvt. Ltd.', location: 'Kamaladi, Kathmandu', status: 'Active' },
  3: { brokerNo: 3, name: 'Kalika Securities Pvt. Ltd.', location: 'Putalisadak, Kathmandu', status: 'Active' },
  4: { brokerNo: 4, name: 'Opal Securities Investment Pvt. Ltd.', location: 'Putalisadak, Kathmandu', status: 'Active' },
  5: { brokerNo: 5, name: 'Market Securities Exchange Co.', location: 'New Road, Kathmandu', status: 'Active' },
  6: { brokerNo: 6, name: 'Premier Securities Co. Ltd.', location: 'Gairidhara, Kathmandu', status: 'Active' },
  7: { brokerNo: 7, name: 'JDM Executing Broker Pvt. Ltd.', location: 'Tripureshwor, Kathmandu', status: 'Active' },
  8: { brokerNo: 8, name: 'Ashutosh Brokerage & Securities', location: 'Kamaladi, Kathmandu', status: 'Active' },
  10: { brokerNo: 10, name: 'Pragyan Securities Pvt. Ltd.', location: 'Putalisadak, Kathmandu', status: 'Active' },
  11: { brokerNo: 11, name: 'Malla & Malla Stock Broking Co.', location: 'Tripureshwor, Kathmandu', status: 'Active' },
  13: { brokerNo: 13, name: 'Thrive Brokerage House Pvt. Ltd.', location: 'Putalisadak, Kathmandu', status: 'Active' },
  14: { brokerNo: 14, name: 'Nepal Filatex Ltd.', location: 'Kathmandu', status: 'Active' },
  16: { brokerNo: 16, name: 'Primo Securities Pvt. Ltd.', location: 'Kathmandu', status: 'Active' },
  17: { brokerNo: 17, name: 'ABC Securities Pvt. Ltd.', location: 'Indrachowk, Kathmandu', status: 'Active' },
  18: { brokerNo: 18, name: 'Sipan Securities Pvt. Ltd.', location: 'Baneshwor, Kathmandu', status: 'Active' },
  19: { brokerNo: 19, name: 'Nepal Stock House Pvt. Ltd.', location: 'New Road, Kathmandu', status: 'Active' },
  20: { brokerNo: 20, name: 'Siromani Securities Pvt. Ltd.', location: 'Putalisadak, Kathmandu', status: 'Active' },
  22: { brokerNo: 22, name: 'Siprabi Securities Pvt. Ltd.', location: 'New Baneshwor, Kathmandu', status: 'Active' },
  25: { brokerNo: 25, name: 'Sweta Securities Pvt. Ltd.', location: 'Bhotahiti, Kathmandu', status: 'Active' },
  28: { brokerNo: 28, name: 'Shree Krishna Securities Ltd.', location: 'Dillibazar, Kathmandu', status: 'Active' },
  32: { brokerNo: 32, name: 'Premier Securities Ltd.', location: 'Kathmandu', status: 'Active' },
  33: { brokerNo: 33, name: 'Dakshinkali Securities Ltd.', location: 'Sundhara, Kathmandu', status: 'Active' },
  34: { brokerNo: 34, name: 'Vision Securities Pvt. Ltd.', location: 'New Baneshwor, Kathmandu', status: 'Active' },
  38: { brokerNo: 38, name: 'Dipshikha Dhitopatra Karobar Co.', location: 'Tripureshwor, Kathmandu', status: 'Active' },
  42: { brokerNo: 42, name: 'Sani Securities Co. Ltd.', location: 'Gairidhara, Kathmandu', status: 'Active' },
  44: { brokerNo: 44, name: 'Dynamic Money Managers Securities', location: 'Anamnagar, Kathmandu', status: 'Active' },
  45: { brokerNo: 45, name: 'Imperial Securities Co. Pvt. Ltd.', location: 'Anamnagar, Kathmandu', status: 'Active' },
  49: { brokerNo: 49, name: 'Online Securities Ltd.', location: 'Putalisadak, Kathmandu', status: 'Active' },
  50: { brokerNo: 50, name: 'Crystal Kanchenjunga Securities', location: 'Putalisadak, Kathmandu', status: 'Active' },
  57: { brokerNo: 57, name: 'Aryatara Investment & Securities', location: 'Putalisadak, Kathmandu', status: 'Active' },
  58: { brokerNo: 58, name: 'Naasa Securities Co. Ltd.', location: 'Naxal, Kathmandu', status: 'Active' },
  59: { brokerNo: 59, name: 'Kohinoor Investment & Securities', location: 'Tripureshwor, Kathmandu', status: 'Active' }
};

export function generateEcosystemFloorSheetTrades(stocks: NepseStock[]): NepseFloorSheetTrade[] {
  const activeBrokerIds = [58, 45, 28, 34, 49, 57, 17, 38, 50, 42, 1, 2, 3, 5, 6, 7, 8, 10, 11, 13, 16, 18, 19, 20, 22, 25, 32, 33, 44, 59];
  const trades: NepseFloorSheetTrade[] = [];
  let tradeIdBase = 202611060001;

  stocks.forEach((stock, idx) => {
    let hash = 0;
    for (let i = 0; i < stock.symbol.length; i++) {
      hash = (hash << 5) - hash + stock.symbol.charCodeAt(i);
      hash |= 0;
    }
    const absHash = Math.abs(hash);
    const numTrades = 2 + (absHash % 3); // 2 to 4 trades per stock

    for (let t = 0; t < numTrades; t++) {
      const buyerBroker = activeBrokerIds[(absHash + t * 3) % activeBrokerIds.length];
      let sellerBroker = activeBrokerIds[(absHash + t * 5 + 1) % activeBrokerIds.length];
      if (sellerBroker === buyerBroker) {
        sellerBroker = activeBrokerIds[(absHash + t * 5 + 2) % activeBrokerIds.length];
      }

      const qty = Math.round((100 + (absHash % 50) * 80 + t * 250) / 10) * 10;
      const rate = Number((stock.ltp * (0.995 + ((absHash + t * 7) % 15) * 0.001)).toFixed(1));
      const amount = Math.round(qty * rate);

      const hour = 11 + Math.floor((idx * 2 + t) % 4);
      const min = (idx * 7 + t * 14) % 60;
      const sec = (absHash + t * 19) % 60;
      const timeStr = `${hour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;

      trades.push({
        tradeId: tradeIdBase++,
        time: timeStr,
        symbol: stock.symbol,
        buyerBroker,
        sellerBroker,
        quantity: qty,
        rate,
        amount
      });
    }
  });

  return trades.sort((a, b) => b.time.localeCompare(a.time));
}

// Master RECENT_FLOORSHEET_TRADES generated dynamically across ALL ecosystem stocks
export const RECENT_FLOORSHEET_TRADES: NepseFloorSheetTrade[] = generateEcosystemFloorSheetTrades(NEPSE_STOCKS);

export interface BrokerPerformance {
  brokerNo: number;
  name: string;
  buyTurnover: number;
  sellTurnover: number;
  totalTurnover: number;
  netTurnover: number; // positive = net accumulator, negative = net distributor
  topBoughtSymbols: string[];
  topSoldSymbols: string[];
  tradeCount: number;
}

export function computeBrokerAnalytics(trades: NepseFloorSheetTrade[] = RECENT_FLOORSHEET_TRADES): BrokerPerformance[] {
  const map: Record<number, { buyTurnover: number; sellTurnover: number; trades: number; buys: Record<string, number>; sells: Record<string, number> }> = {};

  for (const t of trades) {
    // Buyer
    if (!map[t.buyerBroker]) {
      map[t.buyerBroker] = { buyTurnover: 0, sellTurnover: 0, trades: 0, buys: {}, sells: {} };
    }
    map[t.buyerBroker].buyTurnover += t.amount;
    map[t.buyerBroker].trades += 1;
    map[t.buyerBroker].buys[t.symbol] = (map[t.buyerBroker].buys[t.symbol] || 0) + t.amount;

    // Seller
    if (!map[t.sellerBroker]) {
      map[t.sellerBroker] = { buyTurnover: 0, sellTurnover: 0, trades: 0, buys: {}, sells: {} };
    }
    map[t.sellerBroker].sellTurnover += t.amount;
    map[t.sellerBroker].trades += 1;
    map[t.sellerBroker].sells[t.symbol] = (map[t.sellerBroker].sells[t.symbol] || 0) + t.amount;
  }

  const list: BrokerPerformance[] = Object.keys(map).map((k) => {
    const bNo = Number(k);
    const data = map[bNo];
    const brokerMeta = NEPSE_BROKERS[bNo] || { name: `Broker #${bNo}`, location: 'Kathmandu' };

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
}

export function getStockBrokerActivity(
  symbol: string,
  trades: NepseFloorSheetTrade[] = RECENT_FLOORSHEET_TRADES
): StockBrokerActivity {
  const sym = symbol.toUpperCase();
  const directTrades = trades.filter((t) => t.symbol === sym);

  if (directTrades.length > 0) {
    const buyMap: Record<number, { shares: number; amount: number; count: number }> = {};
    const sellMap: Record<number, { shares: number; amount: number; count: number }> = {};

    let totalBuyShares = 0;
    let totalBuyAmount = 0;
    let totalSellShares = 0;
    let totalSellAmount = 0;

    for (const t of directTrades) {
      if (!buyMap[t.buyerBroker]) buyMap[t.buyerBroker] = { shares: 0, amount: 0, count: 0 };
      buyMap[t.buyerBroker].shares += t.quantity;
      buyMap[t.buyerBroker].amount += t.amount;
      buyMap[t.buyerBroker].count += 1;
      totalBuyShares += t.quantity;
      totalBuyAmount += t.amount;

      if (!sellMap[t.sellerBroker]) sellMap[t.sellerBroker] = { shares: 0, amount: 0, count: 0 };
      sellMap[t.sellerBroker].shares += t.quantity;
      sellMap[t.sellerBroker].amount += t.amount;
      sellMap[t.sellerBroker].count += 1;
      totalSellShares += t.quantity;
      totalSellAmount += t.amount;
    }

    const topBuyers: BrokerClusterItem[] = Object.entries(buyMap)
      .map(([bNoStr, data]) => {
        const bNo = Number(bNoStr);
        return {
          brokerNo: bNo,
          name: NEPSE_BROKERS[bNo]?.name || `Broker #${bNo}`,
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
          name: NEPSE_BROKERS[bNo]?.name || `Broker #${bNo}`,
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
      matchedDirectTrades: directTrades
    };
  }

  // Fallback synthetic calculation
  const hash = sym.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const activeBrokerIds = [58, 45, 28, 34, 49, 57, 17, 38, 50, 42];
  
  const buyerId1 = activeBrokerIds[hash % activeBrokerIds.length];
  const buyerId2 = activeBrokerIds[(hash + 3) % activeBrokerIds.length];
  const sellerId1 = activeBrokerIds[(hash + 5) % activeBrokerIds.length];
  const sellerId2 = activeBrokerIds[(hash + 7) % activeBrokerIds.length];

  const baseVol = 5000 + (hash % 12000);
  const buyShares1 = Math.round(baseVol * 0.58);
  const buyShares2 = Math.round(baseVol * 0.42);
  const sellShares1 = Math.round(baseVol * 0.52);
  const sellShares2 = Math.round(baseVol * 0.48);

  const estimatedPrice = 150 + (hash % 850);
  const buyAmt1 = buyShares1 * estimatedPrice;
  const buyAmt2 = buyShares2 * estimatedPrice;
  const sellAmt1 = sellShares1 * estimatedPrice;
  const sellAmt2 = sellShares2 * estimatedPrice;

  const totalBuyAmt = buyAmt1 + buyAmt2;
  const totalSellAmt = sellAmt1 + sellAmt2;
  const netAmt = totalBuyAmt - totalSellAmt;

  const topBuyers: BrokerClusterItem[] = [
    {
      brokerNo: buyerId1,
      name: NEPSE_BROKERS[buyerId1]?.name || `Broker #${buyerId1}`,
      shares: buyShares1,
      amount: buyAmt1,
      tradeCount: 4 + (hash % 6),
      percent: 58.0
    },
    {
      brokerNo: buyerId2,
      name: NEPSE_BROKERS[buyerId2]?.name || `Broker #${buyerId2}`,
      shares: buyShares2,
      amount: buyAmt2,
      tradeCount: 2 + (hash % 4),
      percent: 42.0
    }
  ];

  const topSellers: BrokerClusterItem[] = [
    {
      brokerNo: sellerId1,
      name: NEPSE_BROKERS[sellerId1]?.name || `Broker #${sellerId1}`,
      shares: sellShares1,
      amount: sellAmt1,
      tradeCount: 3 + (hash % 5),
      percent: 52.0
    },
    {
      brokerNo: sellerId2,
      name: NEPSE_BROKERS[sellerId2]?.name || `Broker #${sellerId2}`,
      shares: sellShares2,
      amount: sellAmt2,
      tradeCount: 2 + (hash % 3),
      percent: 48.0
    }
  ];

  const syntheticTrades: NepseFloorSheetTrade[] = [
    {
      tradeId: 2026110600 + (hash % 900),
      time: '14:48:12',
      symbol: sym,
      buyerBroker: buyerId1,
      sellerBroker: sellerId1,
      quantity: Math.round(buyShares1 * 0.7),
      rate: estimatedPrice,
      amount: Math.round(buyShares1 * 0.7 * estimatedPrice)
    },
    {
      tradeId: 2026110600 + (hash % 900) + 1,
      time: '14:32:05',
      symbol: sym,
      buyerBroker: buyerId2,
      sellerBroker: sellerId2,
      quantity: Math.round(buyShares2 * 0.8),
      rate: estimatedPrice,
      amount: Math.round(buyShares2 * 0.8 * estimatedPrice)
    }
  ];

  return {
    symbol: sym,
    totalBuyShares: buyShares1 + buyShares2,
    totalBuyAmount: totalBuyAmt,
    totalSellShares: sellShares1 + sellShares2,
    totalSellAmount: totalSellAmt,
    netAmount: netAmt,
    netShares: (buyShares1 + buyShares2) - (sellShares1 + sellShares2),
    sentiment: netAmt >= 0 ? 'ACCUMULATION' : 'DISTRIBUTION',
    topBuyers,
    topSellers,
    matchedDirectTrades: syntheticTrades
  };
}
