import { NepseStock } from '../data/nepseData';
import { NepseFloorSheetTrade, NepseBroker } from '../data/floorsheetData';
import { marketDataService } from './marketDataService';

export interface BlockTradeAlert {
  tradeId: number;
  time: string;
  symbol: string;
  buyerBroker: number;
  buyerName: string;
  sellerBroker: number;
  sellerName: string;
  quantity: number;
  rate: number;
  amount: number;
  vwapDeviationPercent: number;
  sentiment: 'BULLISH_BLOCK' | 'BEARISH_BLOCK' | 'NEUTRAL_CROSS';
}

export interface BrokerSyndicateSummary {
  brokerNo: number;
  name: string;
  location: string;
  totalTurnover: number;
  buyTurnover: number;
  sellTurnover: number;
  netTurnover: number;
  accumulatingTickers: string[];
  distributingTickers: string[];
  blockTradeCount: number;
  marketSharePercent: number;
}

export interface StockSmartMoneyProfile {
  symbol: string;
  smartMoneyRatio: number;
  sentiment:
    | 'HEAVY ACCUMULATION'
    | 'MILD ACCUMULATION'
    | 'NEUTRAL'
    | 'MILD DISTRIBUTION'
    | 'AGGRESSIVE DISTRIBUTION';
  institutionalNetTurnover: number;
  institutionalBuyVolume: number;
  institutionalSellVolume: number;
  topAccumulatingBrokers: Array<{ brokerNo: number; name: string; netAmount: number; sharePercent: number }>;
  topDistributingBrokers: Array<{ brokerNo: number; name: string; netAmount: number; sharePercent: number }>;
  blockTrades: BlockTradeAlert[];
  institutionalConcentrationHHI: number;
  totalDailyVolume: number;
}

export function getInstitutionalSmartMoneyOverview(
  stocks: NepseStock[],
  tradesParam?: NepseFloorSheetTrade[],
  brokersParam?: Record<number, NepseBroker>
): {
  brokerSummaries: BrokerSyndicateSummary[];
  recentBlockTrades: BlockTradeAlert[];
  topAccumulatedStocks: Array<{ symbol: string; smr: number; netFlow: number; sector: string }>;
  topDistributedStocks: Array<{ symbol: string; smr: number; netFlow: number; sector: string }>;
  marketSmartMoneyIndex: number;
} {
  const fs = marketDataService.getFloorsheetPayload();
  const allTrades = tradesParam || fs.trades || [];
  const brokers = brokersParam || fs.brokers || {};

  const stockMap = new Map<string, NepseStock>();
  stocks.forEach((s) => stockMap.set(s.symbol, s));

  const totalMarketTurnover = allTrades.reduce((acc, t) => acc + t.amount, 0);
  const brokerMap = new Map<
    number,
    {
      buyAmt: number;
      sellAmt: number;
      buys: Map<string, number>;
      sells: Map<string, number>;
      blockCount: number;
    }
  >();
  const blockTrades: BlockTradeAlert[] = [];

  allTrades.forEach((t) => {
    const stock = stockMap.get(t.symbol);
    const ltp = stock ? stock.ltp : t.rate;
    const vwapDev = ltp > 0 ? Number((((t.rate - ltp) / ltp) * 100).toFixed(2)) : 0;

    if (t.buyerBroker > 0) {
      if (!brokerMap.has(t.buyerBroker)) {
        brokerMap.set(t.buyerBroker, {
          buyAmt: 0,
          sellAmt: 0,
          buys: new Map(),
          sells: new Map(),
          blockCount: 0
        });
      }
      const bEntry = brokerMap.get(t.buyerBroker)!;
      bEntry.buyAmt += t.amount;
      bEntry.buys.set(t.symbol, (bEntry.buys.get(t.symbol) || 0) + t.amount);
    }

    if (t.sellerBroker > 0) {
      if (!brokerMap.has(t.sellerBroker)) {
        brokerMap.set(t.sellerBroker, {
          buyAmt: 0,
          sellAmt: 0,
          buys: new Map(),
          sells: new Map(),
          blockCount: 0
        });
      }
      const sEntry = brokerMap.get(t.sellerBroker)!;
      sEntry.sellAmt += t.amount;
      sEntry.sells.set(t.symbol, (sEntry.sells.get(t.symbol) || 0) + t.amount);
    }

    if (t.quantity >= 3000 || t.amount >= 1500000) {
      const bEntry = brokerMap.get(t.buyerBroker);
      const sEntry = brokerMap.get(t.sellerBroker);
      if (bEntry) bEntry.blockCount += 1;
      if (sEntry) sEntry.blockCount += 1;

      const sentiment: BlockTradeAlert['sentiment'] =
        t.rate >= ltp ? 'BULLISH_BLOCK' : 'BEARISH_BLOCK';

      blockTrades.push({
        tradeId: t.tradeId,
        time: t.time,
        symbol: t.symbol,
        buyerBroker: t.buyerBroker,
        buyerName: brokers[t.buyerBroker]?.name || `Broker #${t.buyerBroker}`,
        sellerBroker: t.sellerBroker,
        sellerName: brokers[t.sellerBroker]?.name || `Broker #${t.sellerBroker}`,
        quantity: t.quantity,
        rate: t.rate,
        amount: t.amount,
        vwapDeviationPercent: vwapDev,
        sentiment
      });
    }
  });

  const brokerSummaries: BrokerSyndicateSummary[] = [];
  brokerMap.forEach((data, brokerNo) => {
    const meta = brokers[brokerNo] || { name: `Broker #${brokerNo}`, location: 'Nepal' };
    const totalTurnover = data.buyAmt + data.sellAmt;
    const netTurnover = data.buyAmt - data.sellAmt;

    const accumulatingTickers = Array.from(data.buys.entries())
      .filter(([sym, amt]) => amt > (data.sells.get(sym) || 0))
      .sort((a, b) => b[1] - a[1])
      .map(([sym]) => sym)
      .slice(0, 4);

    const distributingTickers = Array.from(data.sells.entries())
      .filter(([sym, amt]) => amt > (data.buys.get(sym) || 0))
      .sort((a, b) => b[1] - a[1])
      .map(([sym]) => sym)
      .slice(0, 4);

    brokerSummaries.push({
      brokerNo,
      name: meta.name,
      location: meta.location || 'Nepal',
      totalTurnover,
      buyTurnover: data.buyAmt,
      sellTurnover: data.sellAmt,
      netTurnover,
      accumulatingTickers,
      distributingTickers,
      blockTradeCount: data.blockCount,
      marketSharePercent: totalMarketTurnover > 0 ? (totalTurnover / totalMarketTurnover) * 100 : 0
    });
  });

  brokerSummaries.sort((a, b) => b.totalTurnover - a.totalTurnover);

  // Rank only actively printed stocks in the floorsheet
  const activeSymbols = Array.from(new Set(allTrades.map((t) => t.symbol)));
  const stockSmrList = activeSymbols
    .map((sym) => {
      const s = stockMap.get(sym);
      const profile = getStockSmartMoneyProfile(sym, stocks, allTrades, brokers);
      return {
        symbol: sym,
        smr: profile.smartMoneyRatio,
        netFlow: profile.institutionalNetTurnover,
        sector: s?.sector || 'Others'
      };
    })
    .filter((item) => item.netFlow !== 0);

  const topAccumulatedStocks = [...stockSmrList].sort((a, b) => b.smr - a.smr).slice(0, 6);
  const topDistributedStocks = [...stockSmrList].sort((a, b) => a.smr - b.smr).slice(0, 6);

  const marketSmartMoneyIndex =
    stockSmrList.length > 0
      ? Number((stockSmrList.reduce((acc, s) => acc + s.smr, 0) / stockSmrList.length).toFixed(2))
      : 0;

  return {
    brokerSummaries,
    recentBlockTrades: blockTrades.slice(0, 40),
    topAccumulatedStocks,
    topDistributedStocks,
    marketSmartMoneyIndex
  };
}

export function getStockSmartMoneyProfile(
  symbol: string,
  stocks: NepseStock[],
  tradesParam?: NepseFloorSheetTrade[],
  brokersParam?: Record<number, NepseBroker>
): StockSmartMoneyProfile {
  const sym = symbol.trim().toUpperCase();
  const fs = marketDataService.getFloorsheetPayload();
  const allTrades = tradesParam || fs.trades || [];
  const brokers = brokersParam || fs.brokers || {};
  const stock = stocks.find((s) => s.symbol === sym);
  const trades = allTrades.filter((t) => t.symbol === sym);

  const institutionalBrokers = new Set([58, 45, 34, 49, 57, 28, 17, 38, 42, 44]);

  let instBuyAmt = 0;
  let instSellAmt = 0;
  let instBuyVol = 0;
  let instSellVol = 0;
  let totalVol = 0;

  const buyerMap = new Map<number, { amt: number; vol: number }>();
  const sellerMap = new Map<number, { amt: number; vol: number }>();
  const blockTrades: BlockTradeAlert[] = [];

  trades.forEach((t) => {
    totalVol += t.quantity;
    const ltp = stock ? stock.ltp : t.rate;
    const vwapDev = ltp > 0 ? Number((((t.rate - ltp) / ltp) * 100).toFixed(2)) : 0;

    if (institutionalBrokers.has(t.buyerBroker)) {
      instBuyAmt += t.amount;
      instBuyVol += t.quantity;
    }
    if (institutionalBrokers.has(t.sellerBroker)) {
      instSellAmt += t.amount;
      instSellVol += t.quantity;
    }

    const bCurrent = buyerMap.get(t.buyerBroker) || { amt: 0, vol: 0 };
    bCurrent.amt += t.amount;
    bCurrent.vol += t.quantity;
    buyerMap.set(t.buyerBroker, bCurrent);

    const sCurrent = sellerMap.get(t.sellerBroker) || { amt: 0, vol: 0 };
    sCurrent.amt += t.amount;
    sCurrent.vol += t.quantity;
    sellerMap.set(t.sellerBroker, sCurrent);

    if (t.quantity >= 3000 || t.amount >= 1500000) {
      blockTrades.push({
        tradeId: t.tradeId,
        time: t.time,
        symbol: t.symbol,
        buyerBroker: t.buyerBroker,
        buyerName: brokers[t.buyerBroker]?.name || `Broker #${t.buyerBroker}`,
        sellerBroker: t.sellerBroker,
        sellerName: brokers[t.sellerBroker]?.name || `Broker #${t.sellerBroker}`,
        quantity: t.quantity,
        rate: t.rate,
        amount: t.amount,
        vwapDeviationPercent: vwapDev,
        sentiment: t.rate >= ltp ? 'BULLISH_BLOCK' : 'BEARISH_BLOCK'
      });
    }
  });

  const totalStockTurnover = trades.reduce((acc, t) => acc + t.amount, 0);
  let hhi = 0;
  if (totalStockTurnover > 0) {
    buyerMap.forEach((v) => {
      const share = (v.amt / totalStockTurnover) * 100;
      hhi += share * share;
    });
  }

  const totalInstTurnover = instBuyAmt + instSellAmt;
  const smr =
    totalInstTurnover > 0
      ? Number(((instBuyAmt - instSellAmt) / totalInstTurnover).toFixed(2))
      : 0;

  let sentiment: StockSmartMoneyProfile['sentiment'] = 'NEUTRAL';
  if (smr >= 0.45) sentiment = 'HEAVY ACCUMULATION';
  else if (smr >= 0.15) sentiment = 'MILD ACCUMULATION';
  else if (smr <= -0.45) sentiment = 'AGGRESSIVE DISTRIBUTION';
  else if (smr <= -0.15) sentiment = 'MILD DISTRIBUTION';

  const denom = totalStockTurnover || 1;
  const topAccumulatingBrokers = Array.from(buyerMap.entries())
    .map(([brokerNo, data]) => ({
      brokerNo,
      name: brokers[brokerNo]?.name || `Broker #${brokerNo}`,
      netAmount: data.amt - (sellerMap.get(brokerNo)?.amt || 0),
      sharePercent: Number(((data.amt / denom) * 100).toFixed(1))
    }))
    .filter((b) => b.netAmount > 0)
    .sort((a, b) => b.netAmount - a.netAmount)
    .slice(0, 3);

  const topDistributingBrokers = Array.from(sellerMap.entries())
    .map(([brokerNo, data]) => ({
      brokerNo,
      name: brokers[brokerNo]?.name || `Broker #${brokerNo}`,
      netAmount: data.amt - (buyerMap.get(brokerNo)?.amt || 0),
      sharePercent: Number(((data.amt / denom) * 100).toFixed(1))
    }))
    .filter((b) => b.netAmount > 0)
    .sort((a, b) => b.netAmount - a.netAmount)
    .slice(0, 3);

  return {
    symbol: sym,
    smartMoneyRatio: smr,
    sentiment,
    institutionalNetTurnover: instBuyAmt - instSellAmt,
    institutionalBuyVolume: instBuyVol,
    institutionalSellVolume: instSellVol,
    topAccumulatingBrokers,
    topDistributingBrokers,
    blockTrades,
    institutionalConcentrationHHI: Math.round(hhi),
    totalDailyVolume: totalVol || (stock ? stock.volume : 0)
  };
}
