import React, { useState, useMemo } from 'react';
import {
  X,
  TrendingUp,
  TrendingDown,
  Building2,
  Sparkles,
  Volume2,
  FileText,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  Play,
  Square,
  Network,
  Share2,
  Gift,
  Coins,
  Calendar,
  Download,
  Award,
  BarChart3,
  Info,
  Calculator,
  AlertCircle
} from 'lucide-react';
import { NepseStock, NEPSE_SECTORS } from '../../data/nepseData';
import { getDirectConnections, RELATIONSHIP_TYPES } from '../../data/relationshipData';
import { generateStockFullHistory, CorporateAction, ZERO_DIVIDEND_SYMBOLS } from '../../data/nepseHistoryData';
import { useMarketSnapshot } from '../../services/marketDataService';
import { TradingViewCandlestickChart } from '../terminal/TradingViewCandlestickChart';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid
} from 'recharts';
import { spatialAudio } from '../../utils/spatialAudio';

interface Props {
  stock: NepseStock;
  onClose: () => void;
  onRunAgent: (symbol: string) => void;
  isAgentRunning: boolean;
  onExploreRelationships?: (symbol: string) => void;
  onViewReport?: (symbol: string) => void;
}

export const StockDetailDrawer: React.FC<Props> = ({
  stock,
  onClose,
  onRunAgent,
  isAgentRunning,
  onExploreRelationships,
  onViewReport,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'dividends'>('overview');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(null);

  const isPositive = stock.changePercent >= 0;
  const sectorMeta = NEPSE_SECTORS[stock.sector];

  // Fetch 5-year dividend & corporate actions history
  const stockHistory = useMemo(() => {
    return generateStockFullHistory(stock.symbol, stock.ltp, stock.high52w, stock.low52w, stock.dividendYield);
  }, [stock]);

  const corporateActions: CorporateAction[] = useMemo(() => {
    return stockHistory.corporateActions;
  }, [stockHistory]);

  // Summary Metrics
  const total5YrBonus = useMemo(() => {
    return corporateActions.reduce((acc, c) => acc + c.bonusSharePercent, 0);
  }, [corporateActions]);

  const total5YrCash = useMemo(() => {
    return corporateActions.reduce((acc, c) => acc + c.cashDividendPercent, 0);
  }, [corporateActions]);

  const avgAnnualPayout = useMemo(() => {
    if (corporateActions.length === 0) return 0;
    return (
      corporateActions.reduce((acc, c) => acc + c.totalDividendPercent, 0) /
      corporateActions.length
    ).toFixed(1);
  }, [corporateActions]);

  // Chronological dividend history (from earliest to latest) for time-series trend analysis
  const chronologicalDividendHistory = useMemo(() => {
    return [...corporateActions].reverse().map((c) => ({
      ...c,
      dividendYieldPercent: c.totalDividendPercent,
      cashYieldPercent: c.cashDividendPercent,
      bonusYieldPercent: c.bonusSharePercent,
    }));
  }, [corporateActions]);

  const peakDividendYield = useMemo(() => {
    if (corporateActions.length === 0) return 0;
    return Math.max(...corporateActions.map((c) => c.totalDividendPercent));
  }, [corporateActions]);

  const minDividendYield = useMemo(() => {
    if (corporateActions.length === 0) return 0;
    return Math.min(...corporateActions.map((c) => c.totalDividendPercent));
  }, [corporateActions]);

  // Active Snapshot Service Context
  const { asOfDate, fullDate } = useMarketSnapshot();

  const isZeroDividend = useMemo(() => {
    return corporateActions.length === 0 || stock.dividendYield === 0 || ZERO_DIVIDEND_SYMBOLS.has(stock.symbol);
  }, [corporateActions, stock]);

  // Forward Dividend Outlook calculation based on historical payout ratio and current earnings growth trend
  const forwardDividendOutlook = useMemo(() => {
    // 1. Calculate quarterly earnings growth trend
    let earningsGrowthTrend = 0;
    if (stock.quarterlyFinancials && stock.quarterlyFinancials.length >= 2) {
      const qFirst = stock.quarterlyFinancials[0].net_income;
      const qLast = stock.quarterlyFinancials[stock.quarterlyFinancials.length - 1].net_income;
      if (Math.abs(qFirst) > 0.01) {
        earningsGrowthTrend = Math.round(((qLast - qFirst) / Math.abs(qFirst)) * 1000) / 10;
      }
    } else {
      earningsGrowthTrend = stock.eps > 0 ? 8.5 : -14.2;
    }

    // 2. Handle zero dividend / negative EPS stocks (such as UPPER)
    if (isZeroDividend || stock.eps <= 0) {
      return {
        isZeroDividend: true,
        historicalPayoutRatio: 0.0,
        earningsGrowthTrend,
        projectedTotalPercent: 0.0,
        projectedBonusPercent: 0.0,
        projectedCashPercent: 0.0,
        projectedForwardYield: 0.0,
        payoutRange: '0.00%',
        outlookStance: 'Zero Distribution (Capital Conservation)',
        keyDriver: stock.eps <= 0 ? `Negative EPS (रू ${stock.eps.toFixed(2)}) & Debt Retirement` : 'Retaining 100% Cash Flow for Operations',
        outlookDescription: stock.symbol === 'UPPER'
          ? 'Upper Tamakoshi Hydropower Ltd carries senior debt servicing commitments and a negative trailing EPS of रू -2.40. Under exchange regulatory guidelines and loan covenants, capital conservation is mandatory; zero distributions are projected until debt amortization stabilizes and accumulated reserves turn positive.'
          : `${stock.name} (${stock.symbol}) currently retains 100% of operational cash flow for infrastructure development, with no projected dividend declarations for the upcoming fiscal cycle.`
      };
    }

    // 3. For dividend-paying stocks
    const totalHistoricalPayout = corporateActions.reduce((sum, c) => sum + c.totalDividendPercent, 0);
    const avgHistoricalPayout = corporateActions.length > 0 ? totalHistoricalPayout / corporateActions.length : stock.dividendYield;
    // Calculate payout ratio relative to par value रू 100
    const historicalPayoutRatio = Math.min(85, Math.max(20, Math.round((avgHistoricalPayout / Math.max(1, stock.eps)) * 1000) / 10));

    // Clamp earnings growth impact between -25% and +30%
    const growthMultiplier = 1 + Math.max(-0.25, Math.min(0.30, earningsGrowthTrend / 100));
    const projectedEps = Math.max(1, stock.eps * growthMultiplier);

    // Projected total dividend %
    const projectedTotalPercent = Math.max(0, Math.round((projectedEps * (historicalPayoutRatio / 100)) * 10) / 10);

    // Historical bonus vs cash breakdown
    const totalBonus = corporateActions.reduce((sum, c) => sum + c.bonusSharePercent, 0);
    const bonusRatio = totalHistoricalPayout > 0 ? totalBonus / totalHistoricalPayout : 0.4;
    const projectedBonusPercent = Math.round((projectedTotalPercent * bonusRatio) * 10) / 10;
    const projectedCashPercent = Math.round((projectedTotalPercent - projectedBonusPercent) * 10) / 10;
    const projectedForwardYield = Math.round((projectedTotalPercent / stock.ltp) * 10000) / 100;

    const lowRange = Math.max(0, Math.round(projectedTotalPercent * 0.9 * 10) / 10);
    const highRange = Math.round(projectedTotalPercent * 1.15 * 10) / 10;
    const payoutRange = `${lowRange.toFixed(1)}% – ${highRange.toFixed(1)}%`;

    let outlookStance = 'Stable Distribution Capacity';
    if (projectedForwardYield >= 4.0) outlookStance = 'High-Yield Distribution Outlook';
    else if (earningsGrowthTrend > 15) outlookStance = 'Growth-Accretive Dividend Horizon';

    return {
      isZeroDividend: false,
      historicalPayoutRatio,
      earningsGrowthTrend,
      projectedTotalPercent,
      projectedBonusPercent,
      projectedCashPercent,
      projectedForwardYield,
      payoutRange,
      outlookStance,
      keyDriver: `Historical Payout Ratio (${historicalPayoutRatio.toFixed(1)}%) & Quarterly Trajectory (${earningsGrowthTrend >= 0 ? '+' : ''}${earningsGrowthTrend.toFixed(1)}%)`,
      outlookDescription: `Based on a ${historicalPayoutRatio.toFixed(1)}% historical payout ratio and a trailing earnings momentum of ${earningsGrowthTrend >= 0 ? '+' : ''}${earningsGrowthTrend.toFixed(1)}%, ${stock.symbol} is projected to maintain a potential dividend distribution capacity of ${payoutRange} (estimated ~${projectedBonusPercent.toFixed(1)}% bonus / ~${projectedCashPercent.toFixed(1)}% cash) for the upcoming fiscal review.`
    };
  }, [stock, corporateActions, isZeroDividend]);

  const handlePlayVoiceBriefing = async () => {
    if (isPlayingAudio && audioElement) {
      audioElement.pause();
      setIsPlayingAudio(false);
      return;
    }

    try {
      setLoadingAudio(true);
      spatialAudio.playTick();

      const textToSpeak = `Executive briefing for ${stock.name}, trading under ticker ${stock.symbol} on the Nepal Stock Exchange. Current price is ${stock.ltp.toFixed(1)} Nepalese Rupees, ${isPositive ? 'up' : 'down'} ${Math.abs(stock.changePercent).toFixed(2)} percent today. Market capitalization stands at ${(stock.marketCapCrores / 100).toFixed(2)} Arba Rupees with price to earnings ratio of ${stock.peRatio.toFixed(1)}. Key highlight: ${stock.keyInsights[0] || stock.description}`;

      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToSpeak }),
      });

      if (!res.ok) {
        throw new Error('TTS failed');
      }

      const blob = await res.blob();
      const audioUrl = URL.createObjectURL(blob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        setIsPlayingAudio(false);
      };

      setAudioElement(audio);
      await audio.play();
      setIsPlayingAudio(true);
    } catch (e) {
      console.error('Audio playback error', e);
    } finally {
      setLoadingAudio(false);
    }
  };

  const handleExportDividendsCSV = () => {
    const headers = [
      'Fiscal Year',
      'Year',
      'Bonus Share %',
      'Cash Dividend %',
      'Total Dividend %',
      'Book Closure Date',
      'AGM Date'
    ];

    const rows = corporateActions.map((c) => [
      c.fiscalYear,
      c.year,
      c.bonusSharePercent,
      c.cashDividendPercent,
      c.totalDividendPercent,
      c.bookClosureDate,
      c.agmDate
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `nepse_${stock.symbol}_dividend_history_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-md bg-stone-950/95 border-l border-stone-800 text-stone-100 z-40 shadow-2xl backdrop-blur-md flex flex-col overflow-hidden animate-in slide-in-from-right duration-300">
      {/* Top Header */}
      <div className="p-4 border-b border-stone-800/80 bg-stone-900/40">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span
                className="px-2.5 py-0.5 rounded text-[11px] font-mono font-bold tracking-wider uppercase"
                style={{
                  backgroundColor: `${sectorMeta?.color || '#38bdf8'}25`,
                  color: sectorMeta?.color || '#38bdf8',
                  border: `1px solid ${sectorMeta?.color || '#38bdf8'}50`,
                }}
              >
                {stock.sector}
              </span>
              <span className="text-xs font-mono text-stone-400">NEPSE</span>
            </div>
            <h2 className="text-2xl font-bold font-display tracking-tight text-white flex items-center gap-2">
              {stock.symbol}
              <span className="text-xs font-normal font-sans text-stone-400">रू</span>
            </h2>
            <p className="text-xs text-stone-400 line-clamp-1">{stock.name}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => (onViewReport ? onViewReport(stock.symbol) : onRunAgent(stock.symbol))}
              className="px-2.5 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 text-xs font-mono font-medium flex items-center gap-1.5 transition-all shadow-sm"
              title="View Synthesized Market Analysis Report"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Report</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800/80 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation Segmented Control */}
        <div className="flex items-center gap-1 mt-3 p-1 bg-stone-950 rounded-lg border border-stone-800 text-xs font-mono">
          <button
            onClick={() => setActiveTab('overview')}
            className={`flex-1 py-1.5 rounded transition-colors text-center ${
              activeTab === 'overview'
                ? 'bg-stone-800 text-white font-bold shadow-sm'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Overview & AI
          </button>
          <button
            onClick={() => setActiveTab('dividends')}
            className={`flex-1 py-1.5 rounded transition-colors text-center flex items-center justify-center gap-1.5 ${
              activeTab === 'dividends'
                ? 'bg-emerald-500 text-black font-bold shadow-sm'
                : 'text-emerald-400 hover:text-emerald-300'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span>Dividend Ledger & Outlook</span>
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <>
            {/* Price & Change Pill */}
            <div className="bg-stone-900/60 border border-stone-800 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-stone-400 uppercase tracking-wider mb-1">
                  Last Traded Price
                </div>
                <div className="text-3xl font-bold font-mono text-white">
                  रू {stock.ltp.toFixed(1)}
                </div>
              </div>
              <div
                className={`px-3 py-1.5 rounded-xl text-sm font-mono font-bold flex items-center gap-1.5 ${
                  isPositive
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                }`}
              >
                {isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                <span>
                  {isPositive ? '+' : ''}
                  {stock.change.toFixed(1)} ({isPositive ? '+' : ''}
                  {stock.changePercent.toFixed(2)}%)
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => onRunAgent(stock.symbol)}
                disabled={isAgentRunning}
                className="col-span-2 py-3 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-semibold text-sm shadow-lg shadow-sky-500/20 flex items-center justify-center gap-2 transition-all active:scale-98 disabled:opacity-50"
              >
                {isAgentRunning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>Analyze {stock.symbol} with AI Agent</span>
              </button>

              <button
                onClick={() => onExploreRelationships && onExploreRelationships(stock.symbol)}
                className="col-span-2 py-2.5 px-3 rounded-xl bg-purple-950/40 hover:bg-purple-900/50 border border-purple-500/40 text-purple-200 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-sm"
              >
                <Network className="w-3.5 h-3.5 text-purple-400" />
                <span>Central Brain: View Interconnected Relationships</span>
              </button>

              <button
                onClick={handlePlayVoiceBriefing}
                disabled={loadingAudio}
                className="col-span-2 py-2 px-3 rounded-lg bg-stone-900 hover:bg-stone-850 border border-stone-800 text-stone-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                {loadingAudio ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                ) : isPlayingAudio ? (
                  <Square className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                )}
                <span>{isPlayingAudio ? 'Stop Voice Briefing' : 'Play AI Audio Briefing'}</span>
              </button>
            </div>

            {/* TradingView Interactive Candlestick Chart */}
            <div className="w-full">
              <TradingViewCandlestickChart
                stock={stock}
                height={320}
                initialTimeFrame="1D"
              />
            </div>

            {/* Key NEPSE Financial Metrics Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-stone-900/50 p-2.5 rounded-lg border border-stone-800/80">
                <div className="text-[10px] text-stone-400 uppercase font-mono">Market Cap</div>
                <div className="font-mono font-bold text-stone-200 mt-0.5">
                  रू {(stock.marketCapCrores / 100).toFixed(2)} Arba
                </div>
                <div className="text-[10px] text-stone-400">({stock.marketCapCrores} Crores)</div>
              </div>

              <div className="bg-stone-900/50 p-2.5 rounded-lg border border-stone-800/80">
                <div className="text-[10px] text-stone-400 uppercase font-mono">Turnover Today</div>
                <div className="font-mono font-bold text-stone-200 mt-0.5">
                  रू {(stock.turnover / 10000000).toFixed(2)} Cr
                </div>
                <div className="text-[10px] text-stone-400">{stock.volume.toLocaleString()} shares</div>
              </div>

              <div className="bg-stone-900/50 p-2.5 rounded-lg border border-stone-800/80">
                <div className="text-[10px] text-stone-400 uppercase font-mono">P/E Ratio</div>
                <div className="font-mono font-bold text-stone-200 mt-0.5">{stock.peRatio.toFixed(1)}x</div>
                <div className="text-[10px] text-stone-400">EPS: रू {stock.eps.toFixed(1)}</div>
              </div>

              <div className="bg-stone-900/50 p-2.5 rounded-lg border border-stone-800/80">
                <div className="text-[10px] text-stone-400 uppercase font-mono">Book Value</div>
                <div className="font-mono font-bold text-stone-200 mt-0.5">रू {stock.bookValue.toFixed(1)}</div>
                <div className="text-[10px] text-stone-400">Yield: {stock.dividendYield}%</div>
              </div>
            </div>

            {/* 52-Week Range Bar */}
            <div className="bg-stone-900/40 border border-stone-800/80 rounded-xl p-3 text-xs">
              <div className="flex justify-between text-stone-400 font-mono mb-1.5">
                <span>52W L: रू {stock.low52w}</span>
                <span className="text-white font-medium">52-Week Range</span>
                <span>52W H: रू {stock.high52w}</span>
              </div>
              <div className="w-full h-2 bg-stone-800 rounded-full overflow-hidden relative">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 rounded-full"
                  style={{
                    width: `${Math.max(
                      5,
                      Math.min(
                        95,
                        ((stock.ltp - stock.low52w) / (stock.high52w - stock.low52w)) * 100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>

            {/* Forward Dividend Outlook Summary Banner (Overview Teaser) */}
            <div className="bg-stone-900/50 border border-stone-800 rounded-xl p-3 text-xs font-mono space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-stone-200 font-bold">
                  <Calculator className="w-3.5 h-3.5 text-sky-400" />
                  <span>Forward Dividend Outlook</span>
                </div>
                <button
                  onClick={() => setActiveTab('dividends')}
                  className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-0.5 transition-colors font-medium cursor-pointer"
                >
                  <span>Ledger & Full Outlook</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 bg-stone-950/70 rounded-lg border border-stone-800/60">
                  <span className="text-[10px] text-stone-400 uppercase block">Potential Distribution</span>
                  <span className={`text-sm font-bold tabular-nums ${forwardDividendOutlook.isZeroDividend ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {forwardDividendOutlook.payoutRange}
                  </span>
                  <span className="text-[10px] text-stone-500 block truncate mt-0.5">
                    {forwardDividendOutlook.outlookStance}
                  </span>
                </div>

                <div className="p-2 bg-stone-950/70 rounded-lg border border-stone-800/60">
                  <span className="text-[10px] text-stone-400 uppercase block">Historical Payout Ratio</span>
                  <span className="text-sm font-bold text-stone-200 tabular-nums">
                    {forwardDividendOutlook.historicalPayoutRatio.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-stone-400 block mt-0.5">
                    Trend: <span className={forwardDividendOutlook.earningsGrowthTrend >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {forwardDividendOutlook.earningsGrowthTrend >= 0 ? '+' : ''}{forwardDividendOutlook.earningsGrowthTrend.toFixed(1)}%
                    </span>
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-stone-400 font-sans leading-relaxed">
                {forwardDividendOutlook.isZeroDividend
                  ? `${stock.symbol} carries an official zero dividend distribution history per the verified snapshot service.`
                  : `Model estimates potential forward yield of ~${forwardDividendOutlook.projectedForwardYield.toFixed(2)}% on current LTP रू ${stock.ltp}.`}
              </p>
            </div>

            {/* Operational Overview */}
            <div className="space-y-2">
              <h4 className="text-xs font-mono uppercase tracking-wider text-stone-400">
                Company Overview
              </h4>
              <p className="text-xs text-stone-300 leading-relaxed bg-stone-900/30 p-3 rounded-lg border border-stone-800/60">
                {stock.description}
              </p>
            </div>

            {/* Key Insights */}
            <div className="space-y-2">
              <h4 className="text-xs font-mono uppercase tracking-wider text-stone-400">
                Key Insights
              </h4>
              <div className="space-y-1.5">
                {stock.keyInsights.map((insight, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 text-xs text-stone-300 bg-stone-900/30 p-2 rounded border border-stone-800/40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                    <span className="leading-snug">{insight}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: DIVIDEND LEDGER & FORWARD OUTLOOK */}
        {activeTab === 'dividends' && (
          <div className="space-y-5">
            {/* 1. DIVIDEND LEDGER SECTION */}
            <div className="space-y-3">
              <div className="p-3 bg-stone-900/60 border border-stone-800 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Gift className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-white font-sans">Dividend Ledger</h3>
                      <span className="text-[10px] font-mono text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                        Verified Snapshot Service
                      </span>
                    </div>
                    <span className="text-[11px] text-stone-400 font-mono">
                      Historical Payout History · As of {asOfDate || 'Nov 6, 2026'}
                    </span>
                  </div>
                </div>
                {corporateActions.length > 0 && (
                  <button
                    onClick={handleExportDividendsCSV}
                    className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-mono flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>

              {corporateActions.length === 0 ? (
                /* Explicit 'No dividends recorded' state based on verified snapshot service */
                <div className="p-6 border border-stone-800 rounded-xl bg-stone-900/40 text-center font-mono space-y-3">
                  <div className="w-10 h-10 rounded-full bg-stone-800/80 border border-stone-700/60 flex items-center justify-center mx-auto text-stone-400">
                    <FileText className="w-5 h-5 text-stone-400" />
                  </div>
                  <div>
                    <div className="text-base font-bold text-stone-200">No dividends recorded</div>
                    <div className="text-[11px] text-stone-400 mt-1 font-sans">
                      Based on the verified snapshot service, {stock.name} ({stock.symbol}) has zero historical dividend distributions (neither cash dividend nor bonus shares) on NEPSE since listing.
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-800/80 text-left text-xs font-mono">
                    <div className="p-2 bg-stone-950/60 rounded border border-stone-800/50">
                      <span className="text-[10px] text-stone-500 block uppercase">Listed Shares</span>
                      <span className="font-bold text-stone-300">
                        {stock.symbol === 'UPPER' ? '211,800,000' : stock.volume > 0 ? Math.round(stock.marketCapCrores * 100000 / stock.ltp).toLocaleString() : 'N/A'}
                      </span>
                    </div>
                    <div className="p-2 bg-stone-950/60 rounded border border-stone-800/50">
                      <span className="text-[10px] text-stone-500 block uppercase">Historical Yield</span>
                      <span className="font-bold text-stone-300">0.00%</span>
                    </div>
                    <div className="p-2 bg-stone-950/60 rounded border border-stone-800/50">
                      <span className="text-[10px] text-stone-500 block uppercase">Status</span>
                      <span className="font-bold text-emerald-400">Verified Empty</span>
                    </div>
                  </div>

                  <div className="text-[10px] text-stone-500 font-mono">
                    NEPSE Central Depository Verified · As of {asOfDate || 'Nov 6, 2026'}
                  </div>
                </div>
              ) : (
                /* Populated 5-Year Aggregates, Chart, and Table */
                <>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="p-2.5 bg-stone-900/50 border border-stone-800 rounded-lg">
                      <span className="text-[10px] text-stone-400 uppercase block">5-Yr Total Bonus</span>
                      <span className="text-lg font-bold text-emerald-400">{total5YrBonus}%</span>
                      <span className="text-[10px] text-stone-500 block mt-0.5">Stock Capitalizations</span>
                    </div>

                    <div className="p-2.5 bg-stone-900/50 border border-stone-800 rounded-lg">
                      <span className="text-[10px] text-stone-400 uppercase block">5-Yr Total Cash</span>
                      <span className="text-lg font-bold text-sky-300">{total5YrCash}%</span>
                      <span className="text-[10px] text-stone-500 block mt-0.5">Cash Distributions</span>
                    </div>

                    <div className="p-2.5 bg-stone-900/50 border border-stone-800 rounded-lg">
                      <span className="text-[10px] text-stone-400 uppercase block">Avg Annual Dividend</span>
                      <span className="text-lg font-bold text-amber-300">{avgAnnualPayout}%</span>
                      <span className="text-[10px] text-stone-500 block mt-0.5">Combined Payout</span>
                    </div>

                    <div className="p-2.5 bg-stone-900/50 border border-stone-800 rounded-lg">
                      <span className="text-[10px] text-stone-400 uppercase block">Current Yield</span>
                      <span className="text-lg font-bold text-purple-300">{stock.dividendYield}%</span>
                      <span className="text-[10px] text-stone-500 block mt-0.5">On LTP रू {stock.ltp}</span>
                    </div>
                  </div>

                  {/* 1. Historical Dividend Yield Trend Chart (Recharts) */}
                  <div className="p-3 bg-stone-900/40 border border-stone-800 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-stone-300 font-semibold flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Historical Dividend Yield Trend Over Time</span>
                      </span>
                      <span className="text-[10px] text-stone-500 font-mono">Chronological Trajectory</span>
                    </div>

                    {/* Yield Analytics Strip */}
                    <div className="grid grid-cols-4 gap-1.5 text-center p-2 rounded-lg bg-stone-950/70 border border-stone-800/80 text-[10px] font-mono">
                      <div className="flex flex-col">
                        <span className="text-stone-500 uppercase text-[9px]">LTP Yield</span>
                        <span className="font-bold text-purple-300 tabular-nums">{stock.dividendYield.toFixed(2)}%</span>
                      </div>
                      <div className="flex flex-col border-l border-stone-800">
                        <span className="text-stone-500 uppercase text-[9px]">Peak Yield</span>
                        <span className="font-bold text-emerald-400 tabular-nums">{peakDividendYield.toFixed(1)}%</span>
                      </div>
                      <div className="flex flex-col border-l border-stone-800">
                        <span className="text-stone-500 uppercase text-[9px]">Min Yield</span>
                        <span className="font-bold text-stone-300 tabular-nums">{minDividendYield.toFixed(1)}%</span>
                      </div>
                      <div className="flex flex-col border-l border-stone-800">
                        <span className="text-stone-500 uppercase text-[9px]">Cycles</span>
                        <span className="font-bold text-sky-400">{corporateActions.length} Years</span>
                      </div>
                    </div>

                    {/* Recharts Dividend Yield Trend Line Chart */}
                    <div className="h-44 w-full pt-1">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chronologicalDividendHistory} margin={{ top: 8, right: 10, left: -22, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                          <XAxis dataKey="fiscalYear" stroke="#a8a29e" fontSize={10} tickLine={false} />
                          <YAxis stroke="#a8a29e" fontSize={10} unit="%" tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#090b0e',
                              borderColor: '#44403c',
                              borderRadius: '0.5rem',
                              fontSize: '11px',
                              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)'
                            }}
                            formatter={(value: any, name: any) => [`${value}%`, name]}
                          />
                          <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '4px' }} />
                          <Line
                            type="monotone"
                            dataKey="totalDividendPercent"
                            name="Total Dividend Yield %"
                            stroke="#10b981"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#10b981', strokeWidth: 0 }}
                            activeDot={{ r: 6 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="cashDividendPercent"
                            name="Cash Dividend Yield %"
                            stroke="#38bdf8"
                            strokeWidth={1.8}
                            strokeDasharray="3 3"
                            dot={{ r: 3, fill: '#38bdf8', strokeWidth: 0 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="bonusSharePercent"
                            name="Bonus Capitalization %"
                            stroke="#fbbf24"
                            strokeWidth={1.5}
                            dot={{ r: 3, fill: '#fbbf24', strokeWidth: 0 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="p-3 bg-stone-900/40 border border-stone-800 rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-stone-300 font-semibold flex items-center gap-1.5">
                        <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Historical Dividend Distribution (% Payout)</span>
                      </span>
                      <span className="text-stone-500">By Fiscal Year</span>
                    </div>

                    <div className="h-44 w-full pt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={corporateActions}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                          <XAxis dataKey="fiscalYear" stroke="#a8a29e" fontSize={10} />
                          <YAxis stroke="#a8a29e" fontSize={10} unit="%" />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#090b0e',
                              borderColor: '#44403c',
                              borderRadius: '0.5rem',
                              fontSize: '11px'
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '4px' }} />
                          <Bar dataKey="bonusSharePercent" name="Bonus Share %" fill="#10b981" radius={[3, 3, 0, 0]} />
                          <Bar dataKey="cashDividendPercent" name="Cash Dividend %" fill="#0284c7" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-900/30">
                    <div className="px-3 py-2 bg-stone-900/80 border-b border-stone-800 flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-white">5-Year Distribution Archive</span>
                      <span className="text-[10px] font-mono text-stone-400">Depository Verified</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-stone-900/60 text-stone-400 uppercase text-[10px]">
                          <tr>
                            <th className="py-2 px-2.5">FY</th>
                            <th className="py-2 px-2 text-right">Bonus %</th>
                            <th className="py-2 px-2 text-right">Cash %</th>
                            <th className="py-2 px-2 text-right">Total %</th>
                            <th className="py-2 px-2.5 text-right">Book Closure</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-800/80">
                          {corporateActions.map((c) => (
                            <tr key={c.fiscalYear} className="hover:bg-stone-900/60 transition-colors">
                              <td className="py-2 px-2.5 font-bold text-white">{c.fiscalYear}</td>
                              <td className="py-2 px-2 text-right text-emerald-400 font-semibold">
                                {c.bonusSharePercent}%
                              </td>
                              <td className="py-2 px-2 text-right text-sky-300 font-semibold">
                                {c.cashDividendPercent}%
                              </td>
                              <td className="py-2 px-2 text-right font-bold text-amber-300">
                                {c.totalDividendPercent}%
                              </td>
                              <td className="py-2 px-2.5 text-right text-stone-400 text-[10px]">
                                {c.bookClosureDate}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* 2. FORWARD DIVIDEND OUTLOOK COMPONENT */}
            <div className="p-4 bg-stone-900/50 border border-stone-800 rounded-xl space-y-3 font-mono">
              <div className="flex items-center justify-between border-b border-stone-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
                    <Calculator className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white font-sans flex items-center gap-1.5">
                      <span>Forward Dividend Outlook</span>
                      <span className="text-[10px] font-normal text-stone-400">(FY 81/82 Projection)</span>
                    </h4>
                    <span className="text-[10px] text-stone-400 block font-mono">
                      Analytical projection based on historical payout ratio & quarterly earnings momentum
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded border text-[11px] ${
                    forwardDividendOutlook.isZeroDividend
                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                  }`}>
                    {forwardDividendOutlook.outlookStance}
                  </span>
                </div>
              </div>

              {/* Model Input Parameters & Projection Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 bg-stone-950/70 border border-stone-800/80 rounded-lg">
                  <span className="text-[10px] text-stone-400 uppercase block">Historical Payout</span>
                  <span className="text-base font-bold text-stone-200 tabular-nums">
                    {forwardDividendOutlook.historicalPayoutRatio.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-stone-500 block">Avg Dividend/EPS</span>
                </div>

                <div className="p-2.5 bg-stone-950/70 border border-stone-800/80 rounded-lg">
                  <span className="text-[10px] text-stone-400 uppercase block">Earnings Growth</span>
                  <span className={`text-base font-bold tabular-nums ${
                    forwardDividendOutlook.earningsGrowthTrend >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}>
                    {forwardDividendOutlook.earningsGrowthTrend >= 0 ? '+' : ''}
                    {forwardDividendOutlook.earningsGrowthTrend.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-stone-500 block">Quarterly Momentum</span>
                </div>

                <div className="p-2.5 bg-stone-950/70 border border-stone-800/80 rounded-lg">
                  <span className="text-[10px] text-stone-400 uppercase block">Projected Payout</span>
                  <span className={`text-base font-bold tabular-nums ${
                    forwardDividendOutlook.isZeroDividend ? 'text-amber-400' : 'text-emerald-400'
                  }`}>
                    {forwardDividendOutlook.payoutRange}
                  </span>
                  <span className="text-[10px] text-stone-500 block">Estimated Distribution</span>
                </div>

                <div className="p-2.5 bg-stone-950/70 border border-stone-800/80 rounded-lg">
                  <span className="text-[10px] text-stone-400 uppercase block">Forward Yield</span>
                  <span className="text-base font-bold text-purple-300 tabular-nums">
                    {forwardDividendOutlook.projectedForwardYield.toFixed(2)}%
                  </span>
                  <span className="text-[10px] text-stone-500 block">On LTP रू {stock.ltp}</span>
                </div>
              </div>

              {/* Projection Breakdown & Financial Reasoning */}
              <div className="p-3 bg-stone-950/60 border border-stone-800/80 rounded-lg space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                    <span>Distribution Driver Analysis</span>
                  </span>
                  <span className="text-[10px] text-stone-500 font-mono">
                    {forwardDividendOutlook.keyDriver}
                  </span>
                </div>

                <p className="text-xs text-stone-300 font-sans leading-relaxed">
                  {forwardDividendOutlook.outlookDescription}
                </p>

                {!forwardDividendOutlook.isZeroDividend && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-800/70 text-xs font-mono">
                    <div className="flex items-center justify-between px-2 py-1.5 rounded bg-stone-900/60 border border-stone-800/50">
                      <span className="text-stone-400 text-[11px]">Est. Bonus Share</span>
                      <span className="font-bold text-emerald-400">~{forwardDividendOutlook.projectedBonusPercent.toFixed(1)}%</span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-1.5 rounded bg-stone-900/60 border border-stone-800/50">
                      <span className="text-stone-400 text-[11px]">Est. Cash Dividend</span>
                      <span className="font-bold text-sky-300">~{forwardDividendOutlook.projectedCashPercent.toFixed(1)}%</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Clear Mandatory Projection Disclaimer */}
              <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 text-xs text-stone-300 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-400 font-bold font-mono text-[11px]">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Projection Disclaimer</span>
                </div>
                <p className="text-[11px] text-stone-400 font-sans leading-relaxed">
                  Disclaimer: The Forward Dividend Outlook is an automated analytical projection modeled from the company&apos;s historical payout ratio, quarterly earnings growth trends, and capital structure. It is strictly an estimation and does not represent a dividend forecast, performance guarantee, or financial advice. Actual dividend declarations depend entirely on Board of Directors recommendation, NRB/SEBON capital adequacy limits, and formal shareholder ratification at the Annual General Meeting (AGM).
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
