import React, { useEffect, useMemo, useState } from 'react';
import {
  Newspaper,
  Search,
  RefreshCw,
  Clock,
  TrendingUp,
  TrendingDown,
  Minus,
  Loader2,
  AlertCircle,
  Tag
} from 'lucide-react';
import type { NepseStock } from '../../data/nepseData';
import type { EditorialNewsArticle } from '../../types/researchAndStrategy';
import { fetchMarketNewsFeed } from '../../services/researchClient';
import { InAppArticleReader } from './InAppArticleReader';

interface Props {
  stocks: NepseStock[];
  onInspectTicker: (symbol: string) => void;
  onOpenChart: (symbol: string) => void;
}

const CATEGORY_TABS = [
  { id: 'ALL', label: 'All Coverage' },
  { id: 'PROJECTS_CAPEX', label: 'Projects & Capex' },
  { id: 'CORPORATE_EARNINGS', label: 'Earnings' },
  { id: 'MARKET_POLICY', label: 'NRB & Policy' },
  { id: 'DIVIDEND_AGM', label: 'Dividends & AGM' },
  { id: 'IPO_RIGHTS', label: 'IPO & Rights' },
  { id: 'REGULATORY', label: 'NEPSE Notices' }
];

export const NepseNewsWorkspace: React.FC<Props> = ({
  stocks,
  onInspectTicker,
  onOpenChart
}) => {
  const [articles, setArticles] = useState<EditorialNewsArticle[]>([]);
  const [outlets, setOutlets] = useState<string[]>([]);
  const [researchedAt, setResearchedAt] = useState<string | null>(null);
  const [isWebGrounded, setIsWebGrounded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedOutlet, setSelectedOutlet] = useState('ALL');
  const [selectedSentiment, setSelectedSentiment] = useState<'ALL' | 'BULLISH' | 'BEARISH' | 'NEUTRAL'>('ALL');
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);

  const loadFeed = async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    setErrorMsg(null);

    try {
      const data = await fetchMarketNewsFeed({ forceRefresh });
      setArticles(data.articles || []);
      setOutlets(data.outlets || []);
      setResearchedAt(data.researchedAt);
      setIsWebGrounded(data.isWebGrounded);
      if (data.articles?.length > 0) {
        setSelectedArticleId((prev) =>
          prev && data.articles.some((a) => a.id === prev) ? prev : data.articles[0].id
        );
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Unable to fetch financial news feed.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void loadFeed(false);
  }, []);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((a) => {
      if (selectedCategory !== 'ALL' && a.category !== selectedCategory) return false;
      if (selectedOutlet !== 'ALL' && a.outletName !== selectedOutlet) return false;
      if (selectedSentiment !== 'ALL' && a.sentiment !== selectedSentiment) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.outletName.toLowerCase().includes(q) ||
        a.symbols.some((s) => s.toLowerCase().includes(q)) ||
        a.bodyParagraphs.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [articles, searchQuery, selectedCategory, selectedOutlet, selectedSentiment]);

  const activeArticle = useMemo(() => {
    return (
      filteredArticles.find((a) => a.id === selectedArticleId) ||
      filteredArticles[0] ||
      articles.find((a) => a.id === selectedArticleId) ||
      null
    );
  }, [filteredArticles, selectedArticleId, articles]);

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-5 space-y-4 font-sans">
      {/* Header Control Bar */}
      <div className="p-4 rounded-xl bg-stone-950/90 border border-stone-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-sky-400">
            <Newspaper className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-display font-bold text-white tracking-wide">
                NEPSE Financial Newsroom &amp; Outlet Desk
              </h2>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono font-bold">
                100% In-App Reader · Zero External Redirects
              </span>
            </div>
            <p className="text-xs text-stone-400 font-mono">
              Coverage synthesized from ShareSansar, Merolagani, NepseAlpha, Bizmandu, Clickmandu, Kathmandu Post, NEPSE &amp; NRB
              {researchedAt ? ` · Updated ${researchedAt.slice(0, 16).replace('T', ' ')}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadFeed(true)}
          disabled={isRefreshing || isLoading}
          className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-black text-xs font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Researching Outlets...' : 'Refresh Outlet News'}</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="p-3 rounded-xl bg-stone-950/80 border border-stone-800 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search headlines, projects, outlets, or tickers (NABIL, UPPER, SHIVM...)"
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-stone-900 border border-stone-800 focus:border-sky-500 text-xs text-white placeholder-stone-500 font-mono outline-none"
            />
          </div>

          <select
            aria-label="Filter by news outlet"
            value={selectedOutlet}
            onChange={(e) => setSelectedOutlet(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-stone-900 border border-stone-800 text-xs font-mono text-stone-200 focus:border-sky-500 outline-none cursor-pointer"
          >
            <option value="ALL">All Outlets ({outlets.length})</option>
            {outlets.map((outlet) => (
              <option key={outlet} value={outlet}>
                {outlet}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by editorial sentiment"
            value={selectedSentiment}
            onChange={(e) => setSelectedSentiment(e.target.value as any)}
            className="px-3 py-1.5 rounded-lg bg-stone-900 border border-stone-800 text-xs font-mono text-stone-200 focus:border-sky-500 outline-none cursor-pointer"
          >
            <option value="ALL">All Sentiments</option>
            <option value="BULLISH">Bullish Bias</option>
            <option value="NEUTRAL">Neutral / Policy</option>
            <option value="BEARISH">Bearish / Risk</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs font-mono">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedCategory(tab.id)}
              className={`px-3 py-1 rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === tab.id
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/50 font-bold'
                  : 'bg-stone-900 text-stone-400 hover:text-stone-200 border-stone-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Reader Layout */}
      {isLoading ? (
        <div className="py-20 rounded-xl border border-stone-800 bg-stone-950/70 flex flex-col items-center justify-center gap-3 text-xs font-mono text-stone-400">
          <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
          <span>Gathering grounded coverage from Nepali financial outlets &amp; NEPSE disclosures...</span>
        </div>
      ) : errorMsg ? (
        <div className="p-8 rounded-xl border border-rose-500/30 bg-rose-950/20 text-center space-y-3">
          <AlertCircle className="w-6 h-6 text-rose-400 mx-auto" />
          <p className="text-xs font-mono text-rose-300">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadFeed(false)}
            className="px-4 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-xs font-mono text-white cursor-pointer"
          >
            Retry Loading Newsroom
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Feed List */}
          <div className="lg:col-span-5 rounded-xl border border-stone-800 bg-stone-950/85 overflow-hidden">
            <div className="px-4 py-2.5 bg-stone-900/80 border-b border-stone-800 flex items-center justify-between text-[11px] font-mono text-stone-400">
              <span>{filteredArticles.length} In-App Articles</span>
              <span>{isWebGrounded ? 'Web-Grounded + Filings' : 'Synchronized Filings'}</span>
            </div>

            {filteredArticles.length === 0 ? (
              <div className="p-8 text-center text-xs font-mono text-stone-400 space-y-2">
                <p>No articles match the selected outlet or search filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('ALL');
                    setSelectedOutlet('ALL');
                    setSelectedSentiment('ALL');
                  }}
                  className="px-3 py-1 rounded bg-stone-800 text-sky-300 hover:text-white cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="divide-y divide-stone-800/80 max-h-[760px] overflow-y-auto no-scrollbar">
                {filteredArticles.map((item) => {
                  const isSelected = activeArticle?.id === item.id;
                  const SentIcon =
                    item.sentiment === 'BULLISH'
                      ? TrendingUp
                      : item.sentiment === 'BEARISH'
                      ? TrendingDown
                      : Minus;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedArticleId(item.id)}
                      className={`w-full text-left p-3.5 space-y-2 transition-colors cursor-pointer block ${
                        isSelected
                          ? 'bg-sky-500/10 border-l-2 border-l-sky-400'
                          : 'hover:bg-stone-900/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="px-1.5 py-0.5 rounded bg-stone-900 border border-stone-700 text-sky-300 font-bold truncate">
                          {item.outletName}
                        </span>
                        <div className="flex items-center gap-2 shrink-0 text-stone-400 tabular-nums">
                          <SentIcon
                            className={`w-3.5 h-3.5 ${
                              item.sentiment === 'BULLISH'
                                ? 'text-emerald-400'
                                : item.sentiment === 'BEARISH'
                                ? 'text-rose-400'
                                : 'text-stone-500'
                            }`}
                          />
                          <Clock className="w-3 h-3" />
                          <span>{item.publishedAt}</span>
                        </div>
                      </div>

                      <h3 className="text-sm font-bold text-white leading-snug">{item.title}</h3>

                      <p className="text-xs text-stone-400 line-clamp-2 leading-relaxed">
                        {item.summary}
                      </p>

                      {item.symbols.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px] font-mono">
                          <Tag className="w-3 h-3 text-stone-500" />
                          {item.symbols.slice(0, 5).map((sym) => (
                            <span
                              key={sym}
                              className="px-1.5 py-0.5 rounded bg-stone-900 border border-stone-800 text-stone-300 font-bold"
                            >
                              {sym}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Full In-App Editorial Article Reader */}
          <div className="lg:col-span-7 rounded-xl border border-stone-800 bg-stone-950/90 min-h-[520px] max-h-[820px] overflow-y-auto p-4 sm:p-6 no-scrollbar">
            {activeArticle ? (
              <InAppArticleReader
                article={activeArticle}
                stocks={stocks}
                onInspectTicker={onInspectTicker}
                onOpenChart={onOpenChart}
              />
            ) : (
              <div className="py-24 text-center text-xs font-mono text-stone-500">
                Select any article on the left to read the full coverage inside the app.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
