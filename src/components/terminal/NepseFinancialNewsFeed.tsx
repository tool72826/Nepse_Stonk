import React, { useState, useMemo } from 'react';
import {
  Newspaper,
  ShieldAlert,
  Building2,
  ExternalLink,
  Search,
  Filter,
  RefreshCw,
  Clock,
  TrendingUp,
  TrendingDown,
  Download,
  AlertCircle,
  FileText,
  CheckCircle2,
  Tag
} from 'lucide-react';
import { NepseStock } from '../../data/nepseData';

export interface NepseNewsItem {
  id: string;
  title: string;
  summary: string;
  source: 'NEPSE Official' | 'SEBON' | 'Nepal Rastra Bank (NRB)' | 'ShareSansar' | 'Merolagani' | 'Bizpati' | 'Nepalipaisa';
  category: 'REGULATORY' | 'DIVIDEND_AGM' | 'FINANCIALS' | 'RIGHTS_IPO' | 'MARKET_POLICY';
  symbols: string[];
  sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  publishedAt: string; // e.g. "12 mins ago"
  timestamp: string; // ISO date
  officialNoticeUrl?: string;
  isUrgent?: boolean;
}

const INITIAL_NEPSE_NEWS: NepseNewsItem[] = [
  {
    id: 'news-1',
    title: 'SEBON Issues Revised Guidelines on Margin Trading & Broker Credit Limits',
    summary: 'Securities Board of Nepal (SEBON) approves revised margin lending framework allowing top-tier brokers to extend up to 70% financing on blue-chip commercial bank equities.',
    source: 'SEBON',
    category: 'REGULATORY',
    symbols: ['NABIL', 'GBIME', 'NICA', 'EBL'],
    sentiment: 'BULLISH',
    publishedAt: '8 mins ago',
    timestamp: '2026-11-06T08:32:00Z',
    isUrgent: true,
    officialNoticeUrl: 'https://sebon.gov.np/notices'
  },
  {
    id: 'news-2',
    title: 'Nepal Rastra Bank (NRB) Maintains Working Capital Loan Limits at 25%',
    summary: 'Central bank releases quarterly monetary policy review statement keeping single-borrower limits intact while easing liquidity requirements for merchant banks.',
    source: 'Nepal Rastra Bank (NRB)',
    category: 'MARKET_POLICY',
    symbols: ['NABIL', 'CIT', 'HIDCL'],
    sentiment: 'NEUTRAL',
    publishedAt: '24 mins ago',
    timestamp: '2026-11-06T08:16:00Z',
    isUrgent: false,
    officialNoticeUrl: 'https://nrb.org.np/notices'
  },
  {
    id: 'news-3',
    title: 'Nepal Telecom (NTC) Board Proposes 40% Cash Dividend for FY 80/81',
    summary: 'Board of Directors of Nepal Doorsanchar Company Limited (NTC) announces 40% cash dividend distribution subject to upcoming 17th Annual General Meeting approval.',
    source: 'NEPSE Official',
    category: 'DIVIDEND_AGM',
    symbols: ['NTC'],
    sentiment: 'BULLISH',
    publishedAt: '42 mins ago',
    timestamp: '2026-11-06T07:58:00Z',
    isUrgent: true,
    officialNoticeUrl: 'https://nepalstock.com.np/notices'
  },
  {
    id: 'news-4',
    title: 'Upper Tamakoshi Hydropower (UPPER) Submits Q4 Financial Audited Statement',
    summary: 'UPPER records NPR 1.84 Arba revenue surge driven by peak monsoon generation across all 6 turbines of 456 MW plant.',
    source: 'ShareSansar',
    category: 'FINANCIALS',
    symbols: ['UPPER'],
    sentiment: 'BULLISH',
    publishedAt: '1 hr ago',
    timestamp: '2026-11-06T07:30:00Z',
    isUrgent: false
  },
  {
    id: 'news-5',
    title: 'Shivam Cements (SHIVM) Announces Book Closure Date for 14.25% Dividend',
    summary: 'SHIVM sets book closure date for November 18, 2026 for its combined 10% bonus share and 4.25% cash dividend distribution.',
    source: 'Merolagani',
    category: 'DIVIDEND_AGM',
    symbols: ['SHIVM'],
    sentiment: 'BULLISH',
    publishedAt: '2 hrs ago',
    timestamp: '2026-11-06T06:45:00Z',
    isUrgent: false
  },
  {
    id: 'news-6',
    title: 'NEPSE Index Crosses 2,740 Level as Institutional Floor Sheet Turnover Hits 8 Arba',
    summary: 'Broker #58 (Naasa) and Broker #49 (Online) record combined net accumulation over NPR 45 Crores in commercial banking equities.',
    source: 'Bizpati',
    category: 'MARKET_POLICY',
    symbols: ['NABIL', 'NICA', 'EBL', 'GBIME'],
    sentiment: 'BULLISH',
    publishedAt: '3 hrs ago',
    timestamp: '2026-11-06T05:20:00Z',
    isUrgent: false
  },
  {
    id: 'news-7',
    title: 'Himalayan Distillery (HDL) Approves 15% Bonus Shares in 23rd AGM',
    summary: 'Shareholders endorse 15% bonus share issuance and election of new independent directors for the 2026-2029 term.',
    source: 'Nepalipaisa',
    category: 'DIVIDEND_AGM',
    symbols: ['HDL'],
    sentiment: 'BULLISH',
    publishedAt: '4 hrs ago',
    timestamp: '2026-11-06T04:10:00Z',
    isUrgent: false
  },
  {
    id: 'news-8',
    title: 'CDSC Implements Instant T+2 Automated Clearing Settlement System',
    summary: 'CDS & Clearing Limited announces full electronic automation for EDIS transfers eliminating manual clearance delays.',
    source: 'NEPSE Official',
    category: 'REGULATORY',
    symbols: ['CIT', 'HIDCL', 'NABIL'],
    sentiment: 'BULLISH',
    publishedAt: '5 hrs ago',
    timestamp: '2026-11-06T03:00:00Z',
    isUrgent: false
  }
];

interface Props {
  selectedStock?: NepseStock | null;
  onSelectStock?: (stock: NepseStock) => void;
  stocks?: NepseStock[];
}

export const NepseFinancialNewsFeed: React.FC<Props> = ({
  selectedStock,
  onSelectStock,
  stocks = []
}) => {
  const [newsList, setNewsList] = useState<NepseNewsItem[]>(INITIAL_NEPSE_NEWS);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [filterBySelectedStock, setFilterBySelectedStock] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      // Simulate live incoming news item
      const now = new Date();
      const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      const freshItem: NepseNewsItem = {
        id: `news-live-${Date.now()}`,
        title: `NEPSE Live Alert: High Volume Block Trade Detected in ${selectedStock?.symbol || 'NABIL'}`,
        summary: `Automated Floor Sheet feed detects cross-broker institutional order execution of 45,000 shares at NPR ${(selectedStock?.ltp || 540.0).toFixed(1)}.`,
        source: 'NEPSE Official',
        category: 'MARKET_POLICY',
        symbols: [selectedStock?.symbol || 'NABIL'],
        sentiment: 'BULLISH',
        publishedAt: 'Just now',
        timestamp: new Date().toISOString(),
        isUrgent: true
      };

      setNewsList((prev) => [freshItem, ...prev]);
      setIsRefreshing(false);
    }, 800);
  };

  // Filtered News Items
  const filteredNews = useMemo(() => {
    return newsList.filter((item) => {
      const matchesSearch =
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.symbols.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesSource = sourceFilter === 'ALL' || item.source === sourceFilter;
      const matchesCategory = categoryFilter === 'ALL' || item.category === categoryFilter;
      const matchesStockFilter =
        !filterBySelectedStock ||
        !selectedStock ||
        item.symbols.includes(selectedStock.symbol);

      return matchesSearch && matchesSource && matchesCategory && matchesStockFilter;
    });
  }, [newsList, searchQuery, sourceFilter, categoryFilter, filterBySelectedStock, selectedStock]);

  const handleExportCSV = () => {
    const headers = ['Title', 'Source', 'Category', 'Symbols', 'Sentiment', 'Published At', 'Summary'];
    const rows = filteredNews.map((n) => [
      `"${n.title.replace(/"/g, '""')}"`,
      `"${n.source}"`,
      n.category,
      `"${n.symbols.join(', ')}"`,
      n.sentiment,
      n.publishedAt,
      `"${n.summary.replace(/"/g, '""')}"`
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `nepse_financial_news_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-3 font-sans">
      {/* Header Banner */}
      <div className="flex items-center justify-between pb-2 border-b border-stone-800">
        <div className="flex items-center gap-2">
          <Newspaper className="w-4 h-4 text-sky-400" />
          <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider">
            NEPSE & Regulatory News Feed
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-1.5 rounded bg-stone-900 hover:bg-stone-800 text-stone-300 transition-colors"
            title="Refresh News Feed"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={handleExportCSV}
            className="p-1.5 rounded bg-stone-900 hover:bg-stone-800 text-stone-300 transition-colors"
            title="Export News CSV"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
          </button>
        </div>
      </div>

      {/* Selected Stock Filter Bar */}
      {selectedStock && (
        <div className="p-2 bg-stone-900/60 rounded border border-stone-800/80 flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-1.5 text-stone-300">
            <Building2 className="w-3.5 h-3.5 text-sky-400" />
            <span>Target Ticker:</span>
            <span className="font-bold text-white">{selectedStock.symbol}</span>
          </div>

          <button
            onClick={() => setFilterBySelectedStock(!filterBySelectedStock)}
            className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
              filterBySelectedStock
                ? 'bg-sky-500 text-black font-bold'
                : 'bg-stone-800 text-stone-400 hover:text-white'
            }`}
          >
            {filterBySelectedStock ? 'Showing Ticker News' : 'Filter by Ticker'}
          </button>
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search NEPSE disclosures & news..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-900 border border-stone-700/80 rounded text-white placeholder-stone-400 focus:outline-none focus:border-sky-500 font-mono"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-thin text-[11px] font-mono">
          <button
            onClick={() => setCategoryFilter('ALL')}
            className={`px-2 py-0.5 rounded shrink-0 transition-colors ${
              categoryFilter === 'ALL'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold'
                : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setCategoryFilter('REGULATORY')}
            className={`px-2 py-0.5 rounded shrink-0 transition-colors ${
              categoryFilter === 'REGULATORY'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold'
                : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
            }`}
          >
            Regulatory
          </button>
          <button
            onClick={() => setCategoryFilter('DIVIDEND_AGM')}
            className={`px-2 py-0.5 rounded shrink-0 transition-colors ${
              categoryFilter === 'DIVIDEND_AGM'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold'
                : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
            }`}
          >
            Dividends & AGM
          </button>
          <button
            onClick={() => setCategoryFilter('FINANCIALS')}
            className={`px-2 py-0.5 rounded shrink-0 transition-colors ${
              categoryFilter === 'FINANCIALS'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold'
                : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
            }`}
          >
            Financials
          </button>
        </div>
      </div>

      {/* News Stream List */}
      <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1 no-scrollbar">
        {filteredNews.length === 0 ? (
          <div className="py-8 text-center text-stone-400 text-xs font-mono">
            No disclosures or news matching criteria
          </div>
        ) : (
          filteredNews.map((news) => (
            <div
              key={news.id}
              className={`p-3 rounded-lg border transition-colors space-y-2 relative ${
                news.isUrgent
                  ? 'bg-stone-900/90 border-amber-500/50 shadow-sm'
                  : 'bg-stone-900/50 border-stone-800/80 hover:bg-stone-900'
              }`}
            >
              {/* Source & Timestamp Bar */}
              <div className="flex items-center justify-between text-[11px] font-mono">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-1.5 py-0.2 rounded font-bold uppercase ${
                      news.source === 'NEPSE Official'
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                        : news.source === 'SEBON' || news.source === 'Nepal Rastra Bank (NRB)'
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                        : 'bg-stone-800 text-stone-300'
                    }`}
                  >
                    {news.source}
                  </span>
                  {news.isUrgent && (
                    <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold animate-pulse">
                      URGENT
                    </span>
                  )}
                </div>

                <span className="text-stone-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{news.publishedAt}</span>
                </span>
              </div>

              {/* Headline */}
              <h4 className="text-xs font-bold text-white leading-snug font-sans">
                {news.title}
              </h4>

              {/* Brief Summary */}
              <p className="text-[11px] text-stone-300 leading-relaxed font-sans line-clamp-3">
                {news.summary}
              </p>

              {/* Footer: Symbols & Sentiment */}
              <div className="flex items-center justify-between pt-1 border-t border-stone-800/60 text-[11px] font-mono">
                <div className="flex items-center gap-1 flex-wrap">
                  <Tag className="w-3 h-3 text-stone-500" />
                  {news.symbols.map((sym) => (
                    <button
                      key={sym}
                      onClick={() => {
                        if (onSelectStock && stocks.length > 0) {
                          const found = stocks.find((s) => s.symbol === sym);
                          if (found) onSelectStock(found);
                        }
                      }}
                      className="px-1.5 py-0.2 rounded bg-stone-800 hover:bg-sky-500 hover:text-black text-sky-300 font-bold transition-colors"
                    >
                      {sym}
                    </button>
                  ))}
                </div>

                <span
                  className={`font-bold flex items-center gap-1 ${
                    news.sentiment === 'BULLISH'
                      ? 'text-emerald-400'
                      : news.sentiment === 'BEARISH'
                      ? 'text-rose-400'
                      : 'text-stone-400'
                  }`}
                >
                  {news.sentiment === 'BULLISH' ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : news.sentiment === 'BEARISH' ? (
                    <TrendingDown className="w-3 h-3" />
                  ) : null}
                  <span>{news.sentiment}</span>
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
