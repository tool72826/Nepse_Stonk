import { NepseStock } from '../data/nepseData';

export interface SparklinePoint {
  day: number;
  date: string;
  fullDate: string;
  price: number;
  changeFromBase: number;
}

export interface SparklineSummary {
  points: SparklinePoint[];
  startPrice: number;
  endPrice: number;
  netChange: number;
  netChangePercent: number;
  high: number;
  low: number;
  isPositive: boolean;
  startDate: string;
  endDate: string;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' });
}

/**
 * Builds a SparklineSummary strictly from real recorded trading day closing prices
 * returned by /api/market/histories/30d or /api/market/stock/:symbol (zero Brownian synthesis).
 */
export function buildSparklineFromRealSeries(
  series: Array<{ date: string; price: number }>,
  stock?: NepseStock
): SparklineSummary {
  const valid = (series || []).filter((p) => p && p.price > 0);
  const rawPoints =
    valid.length > 0
      ? valid
      : stock && stock.ltp > 0
      ? [{ date: 'Latest', price: stock.ltp }]
      : [];

  if (rawPoints.length === 0) {
    return {
      points: [],
      startPrice: 0,
      endPrice: 0,
      netChange: 0,
      netChangePercent: 0,
      high: 0,
      low: 0,
      isPositive: true,
      startDate: '—',
      endDate: '—'
    };
  }

  const startPrice = rawPoints[0].price;
  const endPrice = rawPoints[rawPoints.length - 1].price;
  const points: SparklinePoint[] = rawPoints.map((pt, i) => {
    const changeFromBase =
      startPrice > 0 ? Math.round(((pt.price - startPrice) / startPrice) * 10000) / 100 : 0;
    return {
      day: i + 1,
      date: formatShortDate(pt.date),
      fullDate: pt.date,
      price: pt.price,
      changeFromBase
    };
  });

  const prices = points.map((p) => p.price);
  const high = Math.max(...prices);
  const low = Math.min(...prices);
  const netChange = Math.round((endPrice - startPrice) * 100) / 100;
  const netChangePercent =
    startPrice > 0 ? Math.round(((endPrice - startPrice) / startPrice) * 10000) / 100 : 0;

  return {
    points,
    startPrice,
    endPrice,
    netChange,
    netChangePercent,
    high,
    low,
    isPositive: netChange >= 0,
    startDate: points[0].date,
    endDate: points[points.length - 1].date
  };
}

export function generate30DayPriceHistory(
  stock: NepseStock,
  realSeries?: Array<{ date: string; price: number }>
): SparklineSummary {
  if (realSeries && realSeries.length > 0) {
    return buildSparklineFromRealSeries(realSeries, stock);
  }
  return buildSparklineFromRealSeries(stock.historicalPrices || [], stock);
}
