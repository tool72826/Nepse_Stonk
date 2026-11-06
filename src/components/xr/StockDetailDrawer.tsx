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
  BarChart3
} from 'lucide-react';
import { NepseStock, NEPSE_SECTORS } from '../../data/nepseData';
import { getDirectConnections, RELATIONSHIP_TYPES } from '../../data/relationshipData';
import { generateStockFullHistory, CorporateAction } from '../../data/nepseHistoryData';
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
}

export const StockDetailDrawer: React.FC<Props> = ({
  stock,
  onClose,
  onRunAgent,
  isAgentRunning,
  onExploreRelationships,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'dividends'>('overview');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(null);

  const isPositive = stock.changePercent >= 0;
  const sectorMeta = NEPSE_SECTORS[stock.sector];

  // Fetch 5-year dividend & corporate actions history
  const stockHistory = useMemo(() => {
    return generateStockFullHistory(stock.symbol, stock.ltp, stock.high52w, stock.low52w);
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

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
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
            <span>Dividend & Bonus (5Y)</span>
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

        {/* TAB 2: DIVIDEND & BONUS HISTORY (5 YEARS) */}
        {activeTab === 'dividends' && (
          <div className="space-y-4">
            {/* Header Summary Banner */}
            <div className="p-3 bg-stone-900/60 border border-stone-800 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold text-white font-sans">5-Year Dividend Track Record</h3>
                  <span className="text-[11px] text-stone-400 font-mono">
                    Bonus Share & Cash Dividends
                  </span>
                </div>
              </div>
              <button
                onClick={handleExportDividendsCSV}
                className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-mono flex items-center gap-1 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>

            {/* 5-Year Aggregates KPI Grid */}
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

            {/* Recharts Bar Chart: Bonus Shares vs Cash Dividend */}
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

            {/* 5-Year Historical Ledger Table */}
            <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-900/30">
              <div className="px-3 py-2 bg-stone-900/80 border-b border-stone-800 flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-white">5-Year Distribution Archive</span>
                <span className="text-[10px] font-mono text-stone-400">Full Records</span>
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
          </div>
        )}
      </div>
    </div>
  );
};
