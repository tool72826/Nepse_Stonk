import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  createChart,
  IChartApi,
  ColorType,
  CandlestickData,
  LineData,
  HistogramData,
  Time,
  CandlestickSeries,
  LineSeries,
  HistogramSeries,
  AreaSeries
} from 'lightweight-charts';
import { NepseStock } from '../../data/nepseData';
import { useStockDetail, useFloorsheetData } from '../../services/marketDataService';
import {
  Maximize2,
  Minimize2,
  Sliders,
  RefreshCw,
  Zap,
  Check,
  X
} from 'lucide-react';
import { useEscapeToClose, useClickOutside } from '../../hooks/useOverlayDismiss';

export type TimeFrame = '1M' | '5M' | '15M' | '1H' | '4H' | '1D' | '1W' | '1M_MONTH';
export type ChartStyle = 'Candlestick' | 'HeikinAshi' | 'Line' | 'Area';

export interface IndicatorConfig {
  sma20: boolean;
  sma50: boolean;
  ema20: boolean;
  bollingerBands: boolean;
  volume: boolean;
  rsi: boolean;
  macd: boolean;
  institutionalFlow: boolean;
}

interface Props {
  stock: NepseStock;
  height?: number;
  initialTimeFrame?: TimeFrame;
  onTimeFrameChange?: (tf: TimeFrame) => void;
}

interface RawCandle {
  time: Time;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function aggregateByBucket(
  daily: Array<{ date: string; open: number; high: number; low: number; close: number; volume: number }>,
  mode: 'DAILY' | 'WEEKLY' | 'MONTHLY'
): RawCandle[] {
  if (!daily || daily.length === 0) return [];
  if (mode === 'DAILY') {
    const seen = new Set<string>();
    const out: RawCandle[] = [];
    for (const pt of daily) {
      if (!pt.date || seen.has(pt.date)) continue;
      seen.add(pt.date);
      out.push({
        time: pt.date as Time,
        open: pt.open || pt.close,
        high: pt.high || pt.close,
        low: pt.low || pt.close,
        close: pt.close,
        volume: pt.volume || 0
      });
    }
    return out;
  }

  const buckets = new Map<string, RawCandle>();
  for (const pt of daily) {
    if (!pt.date) continue;
    let key = pt.date.slice(0, 7);
    if (mode === 'WEEKLY') {
      const d = new Date(`${pt.date}T00:00:00Z`);
      if (!isNaN(d.getTime())) {
        const day = d.getUTCDay();
        const monday = new Date(d);
        monday.setUTCDate(d.getUTCDate() - ((day + 6) % 7));
        key = monday.toISOString().slice(0, 10);
      }
    } else {
      key = `${pt.date.slice(0, 7)}-01`;
    }
    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        time: key as Time,
        open: pt.open || pt.close,
        high: pt.high || pt.close,
        low: pt.low || pt.close,
        close: pt.close,
        volume: pt.volume || 0
      });
    } else {
      existing.high = Math.max(existing.high, pt.high || pt.close);
      existing.low = Math.min(existing.low, pt.low || pt.close);
      existing.close = pt.close;
      existing.volume += pt.volume || 0;
    }
  }
  return Array.from(buckets.values());
}

function toHeikinAshi(candles: CandlestickData<Time>[]): CandlestickData<Time>[] {
  if (candles.length === 0) return candles;
  const out: CandlestickData<Time>[] = [];
  let prevHaOpen = candles[0].open;
  let prevHaClose = candles[0].close;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen = i === 0 ? (c.open + c.close) / 2 : (prevHaOpen + prevHaClose) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    out.push({
      time: c.time,
      open: Number(haOpen.toFixed(2)),
      high: Number(haHigh.toFixed(2)),
      low: Number(haLow.toFixed(2)),
      close: Number(haClose.toFixed(2))
    });
    prevHaOpen = haOpen;
    prevHaClose = haClose;
  }
  return out;
}

function buildRealSeries(
  rawCandlesInput: RawCandle[],
  stock: NepseStock,
  useHeikinAshi = false
): {
  candles: CandlestickData<Time>[];
  volumes: HistogramData<Time>[];
  sma20Data: LineData<Time>[];
  sma50Data: LineData<Time>[];
  ema20Data: LineData<Time>[];
  bollingerUpper: LineData<Time>[];
  bollingerLower: LineData<Time>[];
  rsiData: LineData<Time>[];
  macdData: HistogramData<Time>[];
  macdLineData: LineData<Time>[];
  macdSignalData: LineData<Time>[];
  instFlowData: HistogramData<Time>[];
} {
  const rawCandles = rawCandlesInput.length > 0
    ? rawCandlesInput
    : stock.ltp > 0
    ? [{
        time: new Date().toISOString().slice(0, 10) as Time,
        open: stock.open || stock.previousClose || stock.ltp,
        high: stock.high || stock.ltp,
        low: stock.low || stock.ltp,
        close: stock.ltp,
        volume: stock.volume || 0
      }]
    : [];

  const standardCandles: CandlestickData<Time>[] = rawCandles.map((c) => ({
    time: c.time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close
  }));
  const candles = useHeikinAshi ? toHeikinAshi(standardCandles) : standardCandles;

  const volumes: HistogramData<Time>[] = rawCandles.map((c) => ({
    time: c.time,
    value: c.volume,
    color: c.close >= c.open ? 'rgba(34, 197, 94, 0.45)' : 'rgba(239, 68, 68, 0.45)'
  }));

  const sma20Data: LineData<Time>[] = [];
  const sma50Data: LineData<Time>[] = [];
  const ema20Data: LineData<Time>[] = [];
  const bollingerUpper: LineData<Time>[] = [];
  const bollingerLower: LineData<Time>[] = [];
  const rsiData: LineData<Time>[] = [];
  const macdData: HistogramData<Time>[] = [];
  const macdLineData: LineData<Time>[] = [];
  const macdSignalData: LineData<Time>[] = [];
  const instFlowData: HistogramData<Time>[] = [];

  let ema20Prev = rawCandles[0]?.close || stock.ltp || 0;
  let ema12Prev = rawCandles[0]?.close || stock.ltp || 0;
  let ema26Prev = rawCandles[0]?.close || stock.ltp || 0;
  let signalPrev = 0;

  for (let i = 0; i < rawCandles.length; i++) {
    const c = rawCandles[i];

    if (i >= 19) {
      const slice20 = rawCandles.slice(i - 19, i + 1);
      const avg20 = slice20.reduce((acc, curr) => acc + curr.close, 0) / 20;
      sma20Data.push({ time: c.time, value: Number(avg20.toFixed(2)) });

      const variance = slice20.reduce((acc, curr) => acc + Math.pow(curr.close - avg20, 2), 0) / 20;
      const stdDev = Math.sqrt(variance);
      bollingerUpper.push({ time: c.time, value: Number((avg20 + stdDev * 2).toFixed(2)) });
      bollingerLower.push({ time: c.time, value: Number((avg20 - stdDev * 2).toFixed(2)) });
    }

    if (i >= 49) {
      const avg50 = rawCandles.slice(i - 49, i + 1).reduce((acc, curr) => acc + curr.close, 0) / 50;
      sma50Data.push({ time: c.time, value: Number(avg50.toFixed(2)) });
    }

    const k20 = 2 / 21;
    ema20Prev = c.close * k20 + ema20Prev * (1 - k20);
    ema20Data.push({ time: c.time, value: Number(ema20Prev.toFixed(2)) });

    ema12Prev = c.close * (2 / 13) + ema12Prev * (1 - 2 / 13);
    ema26Prev = c.close * (2 / 27) + ema26Prev * (1 - 2 / 27);
    const macdVal = ema12Prev - ema26Prev;
    signalPrev = macdVal * (2 / 10) + signalPrev * (1 - 2 / 10);
    if (i >= 25) {
      const hist = macdVal - signalPrev;
      macdLineData.push({ time: c.time, value: Number(macdVal.toFixed(2)) });
      macdSignalData.push({ time: c.time, value: Number(signalPrev.toFixed(2)) });
      macdData.push({
        time: c.time,
        value: Number(hist.toFixed(2)),
        color: hist >= 0 ? 'rgba(34, 197, 94, 0.7)' : 'rgba(239, 68, 68, 0.7)'
      });
    }

    if (i >= 14) {
      let gains = 0;
      let losses = 0;
      for (let j = i - 13; j <= i; j++) {
        const diff = rawCandles[j].close - rawCandles[j - 1].close;
        if (diff >= 0) gains += diff;
        else losses += Math.abs(diff);
      }
      const avgGain = gains / 14;
      const avgLoss = losses / 14;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      const rsi = 100 - 100 / (1 + rs);
      rsiData.push({ time: c.time, value: Number(rsi.toFixed(1)) });
    }

    // Real session money-flow proxy from close vs open weighted by actual share volume
    const delta = c.close - c.open;
    const flowLakhs = Number((((delta / (c.open || 1)) * c.volume * c.close) / 100000).toFixed(2));
    instFlowData.push({
      time: c.time,
      value: flowLakhs,
      color: flowLakhs >= 0 ? '#10b981' : '#f43f5e'
    });
  }

  return {
    candles,
    volumes,
    sma20Data,
    sma50Data,
    ema20Data,
    bollingerUpper,
    bollingerLower,
    rsiData,
    macdData,
    macdLineData,
    macdSignalData,
    instFlowData
  };
}

export const TradingViewCandlestickChart: React.FC<Props> = ({
  stock,
  height = 450,
  initialTimeFrame = '1D',
  onTimeFrameChange
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const indicatorsMenuRef = useRef<HTMLDivElement>(null);

  const [timeframe, setTimeframe] = useState<TimeFrame>(initialTimeFrame);
  const [chartStyle, setChartStyle] = useState<ChartStyle>('Candlestick');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showIndicatorsMenu, setShowIndicatorsMenu] = useState<boolean>(false);

  useClickOutside(indicatorsMenuRef, showIndicatorsMenu, () => setShowIndicatorsMenu(false));
  useEscapeToClose(isFullscreen, () => setIsFullscreen(false));
  useEscapeToClose(showIndicatorsMenu, () => setShowIndicatorsMenu(false));

  const { detail, isLoading } = useStockDetail(stock.symbol, false);
  const { trades, date: sessionDate } = useFloorsheetData();

  const [indicators, setIndicators] = useState<IndicatorConfig>({
    sma20: true,
    sma50: false,
    ema20: true,
    bollingerBands: false,
    volume: true,
    rsi: false,
    macd: false,
    institutionalFlow: true
  });

  const [hoverDetail, setHoverDetail] = useState<{
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    change: number;
    changePct: number;
    timeStr: string;
  } | null>(null);

  const data = useMemo(() => {
    const isWeekly = timeframe === '1W';
    const isMonthly = timeframe === '1M_MONTH';
    const useHeikin = chartStyle === 'HeikinAshi';

    if (timeframe === '1M' || timeframe === '5M' || timeframe === '15M') {
      // 1. Prefer official NEPSE intraday bars if available for active/latest session
      if (detail?.intradayBars && detail.intradayBars.length >= 2) {
        const intradayBars: RawCandle[] = [];
        let lastUnix = 0;
        for (const bar of detail.intradayBars) {
          let unixSec = Number(bar.time);
          if (!Number.isFinite(unixSec) || unixSec <= 0) {
            const parsed = Date.parse(String(bar.time));
            unixSec = Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0;
          }
          if (unixSec <= 0 || !Number.isFinite(bar.close) || bar.close <= 0) continue;
          if (unixSec <= lastUnix) unixSec = lastUnix + 60;
          lastUnix = unixSec;
          intradayBars.push({
            time: unixSec as Time,
            open: bar.open > 0 ? bar.open : bar.close,
            high: bar.high > 0 ? bar.high : bar.close,
            low: bar.low > 0 ? bar.low : bar.close,
            close: bar.close,
            volume: bar.volume || 0
          });
        }
        if (intradayBars.length >= 2) {
          return buildRealSeries(intradayBars, stock, useHeikin);
        }
      }

      // 2. Fallback: Build intraday execution tape candles from real floorsheet prints
      const symTrades = trades
        .filter((t) => t.symbol === stock.symbol)
        .sort((a, b) => a.tradeId - b.tradeId);

      if (symTrades.length >= 3) {
        const bucketCount = Math.min(45, Math.max(5, Math.floor(symTrades.length / 2)));
        const chunkSize = Math.max(1, Math.ceil(symTrades.length / bucketCount));
        const dateBase = sessionDate || new Date().toISOString().slice(0, 10);
        const bars: RawCandle[] = [];
        let prevTime = 0;

        for (let idx = 0; idx < symTrades.length; idx += chunkSize) {
          const slice = symTrades.slice(idx, idx + chunkSize);
          const firstTimeStr = (slice[0].time || '11:00:00').trim();
          const hms = firstTimeStr.length === 5 ? `${firstTimeStr}:00` : firstTimeStr.slice(0, 8);
          let unixSec = Math.floor(Date.parse(`${dateBase}T${hms}+05:45`) / 1000);
          if (!Number.isFinite(unixSec) || unixSec <= 0) {
            unixSec = Math.floor(Date.now() / 1000) - (bucketCount - bars.length) * 300;
          }
          if (unixSec <= prevTime) unixSec = prevTime + 60;
          prevTime = unixSec;

          const open = slice[0].rate;
          const close = slice[slice.length - 1].rate;
          const high = Math.max(...slice.map((s) => s.rate));
          const low = Math.min(...slice.map((s) => s.rate));
          const volume = slice.reduce((acc, s) => acc + s.quantity, 0);
          bars.push({
            time: unixSec as Time,
            open,
            high,
            low,
            close,
            volume
          });
        }
        return buildRealSeries(bars, stock, useHeikin);
      }
    }

    const dailySource =
      isMonthly || isWeekly
        ? detail?.historyMAX?.length
          ? detail.historyMAX
          : detail?.history5Y || []
        : timeframe === '4H' || timeframe === '1H'
        ? detail?.history1Y || []
        : detail?.history5Y?.length
        ? detail.history5Y
        : detail?.history1Y || [];

    const aggregated = aggregateByBucket(
      dailySource,
      isMonthly ? 'MONTHLY' : isWeekly ? 'WEEKLY' : 'DAILY'
    );
    return buildRealSeries(aggregated, stock, useHeikin);
  }, [detail, trades, sessionDate, stock, timeframe, chartStyle]);

  useEffect(() => {
    if (initialTimeFrame) setTimeframe(initialTimeFrame);
  }, [initialTimeFrame]);

  const handleTimeframeSelect = (tf: TimeFrame) => {
    setTimeframe(tf);
    if (onTimeFrameChange) onTimeFrameChange(tf);
  };

  const toggleIndicator = (key: keyof IndicatorConfig) => {
    setIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    if (!chartContainerRef.current) return;

    chartContainerRef.current.innerHTML = '';

    const chart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#090a0f' },
        textColor: '#94a3b8'
      },
      grid: {
        vertLines: { color: 'rgba(30, 41, 59, 0.5)' },
        horzLines: { color: 'rgba(30, 41, 59, 0.5)' }
      },
      crosshair: {
        mode: 1,
        vertLine: {
          color: '#38bdf8',
          width: 1,
          style: 3,
          labelBackgroundColor: '#0f172a'
        },
        horzLine: {
          color: '#38bdf8',
          width: 1,
          style: 3,
          labelBackgroundColor: '#0f172a'
        }
      },
      rightPriceScale: {
        borderColor: '#1e293b',
        scaleMargins: {
          top: 0.1,
          bottom: indicators.volume || indicators.institutionalFlow ? 0.25 : 0.1
        }
      },
      timeScale: {
        borderColor: '#1e293b',
        timeVisible: true,
        secondsVisible: false
      }
    });

    chartRef.current = chart;

    let mainSeries: any;
    if (chartStyle === 'Candlestick' || chartStyle === 'HeikinAshi') {
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#22c55e',
        downColor: '#ef4444',
        borderVisible: false,
        wickUpColor: '#22c55e',
        wickDownColor: '#ef4444'
      });
      mainSeries.setData(data.candles);
    } else if (chartStyle === 'Line') {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#38bdf8',
        lineWidth: 2
      });
      const lineData: LineData<Time>[] = data.candles.map((c) => ({ time: c.time, value: c.close }));
      mainSeries.setData(lineData);
    } else {
      mainSeries = chart.addSeries(AreaSeries, {
        topColor: 'rgba(56, 189, 248, 0.4)',
        bottomColor: 'rgba(56, 189, 248, 0.0)',
        lineColor: '#38bdf8',
        lineWidth: 2
      });
      const areaData: LineData<Time>[] = data.candles.map((c) => ({ time: c.time, value: c.close }));
      mainSeries.setData(areaData);
    }

    if (indicators.sma20 && data.sma20Data.length > 0) {
      const sma20Series = chart.addSeries(LineSeries, {
        color: '#f59e0b',
        lineWidth: 1,
        title: 'SMA 20'
      });
      sma20Series.setData(data.sma20Data);
    }

    if (indicators.sma50 && data.sma50Data.length > 0) {
      const sma50Series = chart.addSeries(LineSeries, {
        color: '#a855f7',
        lineWidth: 1,
        title: 'SMA 50'
      });
      sma50Series.setData(data.sma50Data);
    }

    if (indicators.ema20 && data.ema20Data.length > 0) {
      const ema20Series = chart.addSeries(LineSeries, {
        color: '#06b6d4',
        lineWidth: 1,
        title: 'EMA 20'
      });
      ema20Series.setData(data.ema20Data);
    }

    if (indicators.bollingerBands && data.bollingerUpper.length > 0) {
      const bbUpperSeries = chart.addSeries(LineSeries, {
        color: 'rgba(56, 189, 248, 0.6)',
        lineWidth: 1,
        lineStyle: 2,
        title: 'BB Upper'
      });
      bbUpperSeries.setData(data.bollingerUpper);

      const bbLowerSeries = chart.addSeries(LineSeries, {
        color: 'rgba(56, 189, 248, 0.6)',
        lineWidth: 1,
        lineStyle: 2,
        title: 'BB Lower'
      });
      bbLowerSeries.setData(data.bollingerLower);
    }

    if (indicators.volume && data.volumes.length > 0) {
      const volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume'
      });
      chart.priceScale('volume').applyOptions({
        scaleMargins: { top: indicators.rsi || indicators.macd ? 0.62 : 0.75, bottom: indicators.rsi || indicators.macd ? 0.22 : 0 }
      });
      volumeSeries.setData(data.volumes);
    }

    if (indicators.rsi && data.rsiData.length > 0) {
      const rsiSeries = chart.addSeries(LineSeries, {
        color: '#c084fc',
        lineWidth: 2,
        priceScaleId: 'rsi',
        title: 'RSI(14)'
      });
      chart.priceScale('rsi').applyOptions({
        scaleMargins: { top: 0.78, bottom: 0.02 }
      });
      rsiSeries.setData(data.rsiData);
    }

    if (indicators.macd && data.macdData.length > 0) {
      const macdHist = chart.addSeries(HistogramSeries, {
        priceScaleId: 'macd'
      });
      const macdLine = chart.addSeries(LineSeries, {
        color: '#38bdf8',
        lineWidth: 2,
        priceScaleId: 'macd',
        title: 'MACD'
      });
      const signalLine = chart.addSeries(LineSeries, {
        color: '#f59e0b',
        lineWidth: 2,
        priceScaleId: 'macd',
        title: 'Signal'
      });
      chart.priceScale('macd').applyOptions({
        scaleMargins: { top: 0.8, bottom: 0.02 }
      });
      macdHist.setData(data.macdData);
      macdLine.setData(data.macdLineData);
      signalLine.setData(data.macdSignalData);
    }

    if (indicators.institutionalFlow && !indicators.volume && !indicators.rsi && !indicators.macd && data.instFlowData.length > 0) {
      const instSeries = chart.addSeries(HistogramSeries, {
        priceScaleId: 'instFlow'
      });
      chart.priceScale('instFlow').applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 }
      });
      instSeries.setData(data.instFlowData);
    }

    if (data.candles.length > 0) {
      const lastCandle = data.candles[data.candles.length - 1];
      const lastVol = data.volumes[data.volumes.length - 1]?.value || 0;
      const change = lastCandle.close - lastCandle.open;
      const changePct = lastCandle.open > 0 ? Number(((change / lastCandle.open) * 100).toFixed(2)) : 0;
      setHoverDetail({
        open: lastCandle.open,
        high: lastCandle.high,
        low: lastCandle.low,
        close: lastCandle.close,
        volume: lastVol,
        change,
        changePct,
        timeStr: String(lastCandle.time)
      });
    }

    chart.subscribeCrosshairMove((param) => {
      if (param.time && param.seriesData.has(mainSeries)) {
        const bar: any = param.seriesData.get(mainSeries);
        if (bar) {
          const open = bar.open ?? bar.value ?? stock.ltp;
          const high = bar.high ?? bar.value ?? stock.ltp;
          const low = bar.low ?? bar.value ?? stock.ltp;
          const close = bar.close ?? bar.value ?? stock.ltp;
          const change = close - open;
          const changePct = open > 0 ? Number(((change / open) * 100).toFixed(2)) : 0;
          const matchedVol = data.volumes.find((v) => v.time === param.time)?.value ?? stock.volume;
          setHoverDetail({
            open,
            high,
            low,
            close,
            volume: matchedVol,
            change,
            changePct,
            timeStr: String(param.time)
          });
        }
      }
    });

    chart.timeScale().fitContent();

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth
        });
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [data, height, chartStyle, indicators, stock]);

  const timeframesList: { label: string; value: TimeFrame; subtitle: string }[] = [
    { label: 'Tape', value: '5M', subtitle: 'Floorsheet Execution Tape' },
    { label: '1H', value: '1H', subtitle: '1Y Daily OHLCV' },
    { label: '1D', value: '1D', subtitle: 'Multi-Year Daily OHLCV' },
    { label: '1W', value: '1W', subtitle: 'Weekly Aggregated' },
    { label: '1M', value: '1M_MONTH', subtitle: 'Monthly Aggregated' }
  ];

  return (
    <div
      className={`relative bg-slate-950 border border-slate-800 rounded-xl overflow-hidden font-mono text-slate-200 flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-50 p-4 rounded-none border-none' : ''
      }`}
    >
      {/* Top Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-900/90 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 font-bold text-white text-sm">
            <span>{stock.symbol}</span>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-normal">
              {stock.sector}
            </span>
          </div>

          {hoverDetail && (
            <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-slate-300 border-l border-slate-800 pl-3 tabular-nums">
              <span>O <strong className="text-white">{hoverDetail.open.toFixed(1)}</strong></span>
              <span>H <strong className="text-emerald-400">{hoverDetail.high.toFixed(1)}</strong></span>
              <span>L <strong className="text-rose-400">{hoverDetail.low.toFixed(1)}</strong></span>
              <span>C <strong className={hoverDetail.change >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{hoverDetail.close.toFixed(1)}</strong></span>
              <span className={`font-bold ${hoverDetail.change >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {hoverDetail.change >= 0 ? '+' : ''}{hoverDetail.change.toFixed(1)} ({hoverDetail.changePct >= 0 ? '+' : ''}{hoverDetail.changePct}%)
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-0.5 bg-slate-950 rounded-lg border border-slate-800">
            {timeframesList.map((tf) => (
              <button
                key={tf.value}
                onClick={() => handleTimeframeSelect(tf.value)}
                className={`px-2 py-1 rounded text-[11px] font-bold transition-all whitespace-nowrap shrink-0 ${
                  timeframe === tf.value
                    ? 'bg-sky-500 text-black shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
                title={tf.subtitle}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-950 rounded-lg border border-slate-800 text-[11px]">
            {([
              { value: 'Candlestick', label: 'Candle' },
              { value: 'HeikinAshi', label: 'Heikin' },
              { value: 'Line', label: 'Line' },
              { value: 'Area', label: 'Area' }
            ] as const).map((style) => (
              <button
                key={style.value}
                onClick={() => setChartStyle(style.value)}
                className={`px-2 py-1 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  chartStyle === style.value ? 'bg-slate-800 text-sky-400 font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {style.label}
              </button>
            ))}
          </div>

          <div className="relative" ref={indicatorsMenuRef}>
            <button
              onClick={() => setShowIndicatorsMenu(!showIndicatorsMenu)}
              className={`px-2.5 py-1 rounded text-[11px] font-bold border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showIndicatorsMenu
                  ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              <span>Indicators</span>
            </button>

            {showIndicatorsMenu && (
              <div className="absolute right-0 mt-2 w-60 bg-slate-900 border border-slate-800 rounded-lg shadow-2xl p-2 z-50 text-xs space-y-1">
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase border-b border-slate-800 flex items-center justify-between">
                  <span>Technical Overlays</span>
                  <button
                    onClick={() => setShowIndicatorsMenu(false)}
                    aria-label="Close technical indicators menu"
                    className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {[
                  { key: 'sma20', label: 'SMA 20 (Simple Moving Avg)', color: 'text-amber-400' },
                  { key: 'sma50', label: 'SMA 50 (Simple Moving Avg)', color: 'text-purple-400' },
                  { key: 'ema20', label: 'EMA 20 (Exponential Avg)', color: 'text-cyan-400' },
                  { key: 'bollingerBands', label: 'Bollinger Bands (20, 2)', color: 'text-sky-400' },
                  { key: 'volume', label: 'Real Volume Sub-Chart', color: 'text-emerald-400' },
                  { key: 'rsi', label: 'RSI (14) Momentum Pane', color: 'text-purple-300' },
                  { key: 'macd', label: 'MACD (12, 26, 9) Histogram', color: 'text-sky-300' },
                  { key: 'institutionalFlow', label: 'Volume-Weighted Flow Layer', color: 'text-emerald-400' }
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => toggleIndicator(item.key as keyof IndicatorConfig)}
                    className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className={item.color}>{item.label}</span>
                    {indicators[item.key as keyof IndicatorConfig] && (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => chartRef.current?.timeScale().fitContent()}
            className="p-1.5 rounded bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white"
            title="Fit Chart to Content"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 rounded bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white"
            title="Toggle Fullscreen Chart"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Sub-header Banner */}
      {indicators.institutionalFlow && (
        <div className="px-3 py-1.5 bg-slate-950 border-b border-slate-800/80 flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-slate-300">REAL HISTORICAL OHLCV FEED:</span>
            <span className="text-emerald-400 font-bold">
              {isLoading ? 'Loading archive...' : `${data.candles.length} Verified Bars (${timeframe})`}
            </span>
          </div>
          <div className="hidden md:flex items-center gap-3 text-[10px] text-slate-400">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Bullish Close
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> Bearish Close
            </span>
          </div>
        </div>
      )}

      {/* Main TradingView Canvas */}
      <div
        ref={chartContainerRef}
        className="w-full flex-1 min-h-[350px] relative"
        style={{ height: isFullscreen ? 'calc(100vh - 120px)' : `${height}px` }}
      />

      {/* Footer Status Bar */}
      <div className="px-3 py-1.5 bg-slate-950 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500">
        <div className="flex items-center gap-3">
          <span>Synced NEPSE OHLCV &amp; Floorsheet History</span>
          <span>•</span>
          <span>Timezone: NPT (+5:45)</span>
          <span>•</span>
          <span>Bars: {data.candles.length}</span>
        </div>
        <div className="flex items-center gap-2">
          <span>TradingView Lightweight Charts</span>
        </div>
      </div>
    </div>
  );
};
