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
  Video,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  ScrollText,
  Sparkles
} from 'lucide-react';
import type { NepseStock } from '../../data/nepseData';
import type {
  AgmVideoSummary,
  CorporatePublication,
  EditorialNewsArticle,
  VettedVideoBriefing
} from '../../types/researchAndStrategy';
import { fetchMarketNewsFeed, vetTickerMedia } from '../../services/researchClient';
import { InAppArticleReader } from './InAppArticleReader';
import {
  AgmVideoSummaryReader,
  PublicationInAppReader,
  VERDICT_META,
  VettedYouTubeReader
} from './MediaIntelligenceReader';

interface Props {
  stocks: NepseStock[];
  onInspectTicker: (symbol: string) => void;
  onOpenChart: (symbol: string) => void;
}

type UnifiedFeedItem =
  | {
      kind: 'ARTICLE';
      id: string;
      title: string;
      summary: string;
      sourceLabel: string;
      dateLabel: string;
      symbols: string[];
      article: EditorialNewsArticle;
    }
  | {
      kind: 'AGM_VIDEO';
      id: string;
      title: string;
      summary: string;
      sourceLabel: string;
      dateLabel: string;
      symbols: string[];
      agm: AgmVideoSummary;
    }
  | {
      kind: 'VETTED_YOUTUBE';
      id: string;
      title: string;
      summary: string;
      sourceLabel: string;
      dateLabel: string;
      symbols: string[];
      video: VettedVideoBriefing;
    }
  | {
      kind: 'PUBLICATION';
      id: string;
      title: string;
      summary: string;
      sourceLabel: string;
      dateLabel: string;
      symbols: string[];
      publication: CorporatePublication;
    };

const CATEGORY_TABS = [
  { id: 'ALL', label: 'All Coverage' },
  { id: 'AGM_VIDEOS', label: 'AGM Videos & Summaries' },
  { id: 'VETTED_YOUTUBE', label: 'Vetted YouTube' },
  { id: 'NEWSLETTERS', label: 'Newsletters' },
  { id: 'OFFICIAL_NOTICES', label: 'Official Notices' },
  { id: 'PROJECTS_CAPEX', label: 'Projects & Capex' },
  { id: 'CORPORATE_EARNINGS', label: 'Earnings' },
  { id: 'MARKET_POLICY', label: 'NRB & Policy' }
] as const;

export const NepseNewsWorkspace: React.FC<Props> = ({
  stocks,
  onInspectTicker,
  onOpenChart
}) => {
  const [articles, setArticles] = useState<EditorialNewsArticle[]>([]);
  const [agmBriefings, setAgmBriefings] = useState<AgmVideoSummary[]>([]);
  const [vettedVideos, setVettedVideos] = useState<VettedVideoBriefing[]>([]);
  const [publications, setPublications] = useState<CorporatePublication[]>([]);
  const [outlets, setOutlets] = useState<string[]>([]);
  const [researchedAt, setResearchedAt] = useState<string | null>(null);
  const [isWebGrounded, setIsWebGrounded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isVettingTicker, setIsVettingTicker] = useState(false);
  const [vetTickerInput, setVetTickerInput] = useState('NABIL');
  const [vetStatusBanner, setVetStatusBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedOutlet, setSelectedOutlet] = useState('ALL');
  const [selectedSentiment, setSelectedSentiment] = useState<'ALL' | 'BULLISH' | 'BEARISH' | 'NEUTRAL'>('ALL');
  const [verifiedOnlyFilter, setVerifiedOnlyFilter] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const loadFeed = async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    setErrorMsg(null);

    try {
      const data = await fetchMarketNewsFeed({ forceRefresh });
      setArticles(data.articles || []);
      setAgmBriefings(data.agmBriefings || []);
      setVettedVideos(data.vettedVideos || []);
      setPublications(data.publications || []);
      setOutlets(data.outlets || []);
      setResearchedAt(data.researchedAt);
      setIsWebGrounded(data.isWebGrounded);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Unable to fetch financial news & media feed.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void loadFeed(false);
  }, []);

  const handleVetTickerMedia = async () => {
    const sym = vetTickerInput.trim().toUpperCase();
    if (!sym) return;
    setIsVettingTicker(true);
    setVetStatusBanner(null);
    setErrorMsg(null);
    try {
      const bundle = await vetTickerMedia(sym, true);
      setAgmBriefings((prev) => {
        const merged = [...(bundle.agmBriefings || []), ...prev];
        const seen = new Set<string>();
        return merged.filter((x) => {
          const k = x.title.toLowerCase();
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      });
      setVettedVideos((prev) => {
        const merged = [...(bundle.vettedVideos || []), ...prev];
        const seen = new Set<string>();
        return merged.filter((x) => {
          const k = x.title.toLowerCase();
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      });
      setPublications((prev) => {
        const merged = [...(bundle.publications || []), ...prev];
        const seen = new Set<string>();
        return merged.filter((x) => {
          const k = x.title.toLowerCase();
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      });

      const firstNewId =
        bundle.agmBriefings?.[0]?.id ||
        bundle.vettedVideos?.[0]?.id ||
        bundle.publications?.[0]?.id ||
        null;
      if (firstNewId) {
        setSelectedItemId(firstNewId);
      }
      setSearchQuery(sym);
      setVetStatusBanner(
        `Vetted ${sym}: ${bundle.agmBriefings.length} AGM brief(s), ${bundle.vettedVideos.length} YouTube check(s), ${bundle.publications.length} notice/newsletter(s).`
      );
    } catch (e: any) {
      setErrorMsg(e?.message || `Unable to discover & vet media for ${sym}.`);
    } finally {
      setIsVettingTicker(false);
    }
  };

  const allUnifiedItems = useMemo<UnifiedFeedItem[]>(() => {
    const items: UnifiedFeedItem[] = [];

    for (const agm of agmBriefings) {
      items.push({
        kind: 'AGM_VIDEO',
        id: agm.id,
        title: agm.title,
        summary: agm.summaryText || agm.keyResolutions[0] || `${agm.symbol} AGM resolutions & dividend brief.`,
        sourceLabel: agm.channelName,
        dateLabel: agm.meetingDate || agm.fiscalYear,
        symbols: agm.symbol ? [agm.symbol] : [],
        agm
      });
    }

    for (const vid of vettedVideos) {
      items.push({
        kind: 'VETTED_YOUTUBE',
        id: vid.id,
        title: vid.title,
        summary: vid.vettingRationale || vid.summaryBullets[0] || 'Cross-checked YouTube financial briefing.',
        sourceLabel: vid.channelName,
        dateLabel: vid.publishedAt,
        symbols: vid.symbols || [],
        video: vid
      });
    }

    for (const pub of publications) {
      items.push({
        kind: 'PUBLICATION',
        id: pub.id,
        title: pub.title,
        summary: pub.summary,
        sourceLabel: pub.issuerOrOutlet,
        dateLabel: pub.publishedAt,
        symbols: pub.symbols || [],
        publication: pub
      });
    }

    for (const art of articles) {
      items.push({
        kind: 'ARTICLE',
        id: art.id,
        title: art.title,
        summary: art.summary,
        sourceLabel: art.outletName,
        dateLabel: art.publishedAt,
        symbols: art.symbols || [],
        article: art
      });
    }

    return items;
  }, [agmBriefings, vettedVideos, publications, articles]);

  const allSourceOptions = useMemo(() => {
    const set = new Set<string>(outlets);
    agmBriefings.forEach((a) => set.add(a.channelName));
    vettedVideos.forEach((v) => set.add(v.channelName));
    publications.forEach((p) => set.add(p.issuerOrOutlet));
    return Array.from(set).filter(Boolean).sort();
  }, [outlets, agmBriefings, vettedVideos, publications]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allUnifiedItems.filter((item) => {
      if (selectedCategory === 'AGM_VIDEOS' && item.kind !== 'AGM_VIDEO') return false;
      if (selectedCategory === 'VETTED_YOUTUBE' && item.kind !== 'VETTED_YOUTUBE') return false;
      if (
        selectedCategory === 'NEWSLETTERS' &&
        !(item.kind === 'PUBLICATION' && item.publication.kind === 'NEWSLETTER')
      ) {
        return false;
      }
      if (
        selectedCategory === 'OFFICIAL_NOTICES' &&
        !(
          (item.kind === 'PUBLICATION' && item.publication.kind !== 'NEWSLETTER') ||
          (item.kind === 'ARTICLE' && item.article.category === 'REGULATORY')
        )
      ) {
        return false;
      }
      if (
        (selectedCategory === 'PROJECTS_CAPEX' ||
          selectedCategory === 'CORPORATE_EARNINGS' ||
          selectedCategory === 'MARKET_POLICY') &&
        !(item.kind === 'ARTICLE' && item.article.category === selectedCategory)
      ) {
        return false;
      }

      if (verifiedOnlyFilter) {
        if (item.kind === 'VETTED_YOUTUBE' && item.video.verdict !== 'VERIFIED' && item.video.verdict !== 'PARTIALLY_CORROBORATED') {
          return false;
        }
      }

      if (selectedOutlet !== 'ALL' && item.sourceLabel !== selectedOutlet) return false;

      if (selectedSentiment !== 'ALL') {
        if (item.kind === 'ARTICLE' && item.article.sentiment !== selectedSentiment) return false;
      }

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.sourceLabel.toLowerCase().includes(q) ||
        item.symbols.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [
    allUnifiedItems,
    selectedCategory,
    verifiedOnlyFilter,
    selectedOutlet,
    selectedSentiment,
    searchQuery
  ]);

  const activeItem = useMemo(() => {
    return (
      filteredItems.find((i) => i.id === selectedItemId) ||
      filteredItems[0] ||
      allUnifiedItems.find((i) => i.id === selectedItemId) ||
      null
    );
  }, [filteredItems, selectedItemId, allUnifiedItems]);

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-5 space-y-4 font-sans">
      {/* Header Control Bar */}
      <div className="p-4 rounded-xl bg-stone-950/90 border border-stone-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-display font-bold text-white tracking-wide">
              NEPSE Corporate Intelligence &amp; Vetted Newsroom
            </h2>
            <p className="text-xs text-stone-400 font-mono tabular-nums">
              AGM Videos · Vetted YouTube Desk · Shareholder Newsletters · Official NEPSE Notices
              {researchedAt ? ` · Synced ${researchedAt.slice(0, 16).replace('T', ' ')}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-stone-900 border border-stone-800 rounded-lg px-2 py-1">
            <input
              type="text"
              value={vetTickerInput}
              onChange={(e) => setVetTickerInput(e.target.value.toUpperCase())}
              list="nepse-news-ticker-list"
              placeholder="Ticker (NABIL)"
              aria-label="Ticker symbol for AGM & YouTube media vetting"
              className="w-24 bg-transparent text-xs font-mono text-white placeholder-stone-500 outline-none uppercase"
            />
            <datalist id="nepse-news-ticker-list">
              {stocks.slice(0, 120).map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.name}
                </option>
              ))}
            </datalist>
            <button
              type="button"
              onClick={() => void handleVetTickerMedia()}
              disabled={isVettingTicker || !vetTickerInput.trim()}
              className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isVettingTicker ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isVettingTicker ? 'Vetting...' : 'Vet Ticker Media'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadFeed(true)}
            disabled={isRefreshing || isLoading}
            className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-black text-xs font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Refreshing Feed...' : 'Refresh Intel'}</span>
          </button>
        </div>
      </div>

      {vetStatusBanner && (
        <div className="px-4 py-2 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-xs font-mono text-emerald-300 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{vetStatusBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setVetStatusBanner(null)}
            className="text-stone-400 hover:text-white text-[11px] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="p-3 rounded-xl bg-stone-950/80 border border-stone-800 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search AGMs, vetted YouTube briefings, newsletters, notices, or tickers..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-stone-900 border border-stone-800 focus:border-sky-500 text-xs text-white placeholder-stone-500 font-mono outline-none"
            />
          </div>

          <select
            aria-label="Filter by outlet or channel"
            value={selectedOutlet}
            onChange={(e) => setSelectedOutlet(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-stone-900 border border-stone-800 text-xs font-mono text-stone-200 focus:border-sky-500 outline-none cursor-pointer"
          >
            <option value="ALL">All Channels &amp; Outlets ({allSourceOptions.length})</option>
            {allSourceOptions.map((outlet) => (
              <option key={outlet} value={outlet}>
                {outlet}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by sentiment"
            value={selectedSentiment}
            onChange={(e) => setSelectedSentiment(e.target.value as any)}
            className="px-3 py-1.5 rounded-lg bg-stone-900 border border-stone-800 text-xs font-mono text-stone-200 focus:border-sky-500 outline-none cursor-pointer"
          >
            <option value="ALL">All Sentiments</option>
            <option value="BULLISH">Bullish Bias</option>
            <option value="NEUTRAL">Neutral / Policy</option>
            <option value="BEARISH">Bearish / Risk</option>
          </select>

          <button
            type="button"
            onClick={() => setVerifiedOnlyFilter((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              verifiedOnlyFilter
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 font-semibold'
                : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Corroborated Only</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs font-mono">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedCategory(tab.id)}
              className={`px-3 py-1.5 rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === tab.id
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/50 font-semibold'
                  : 'bg-stone-900 text-stone-400 hover:text-stone-200 border-stone-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Reader Layout (Focus CSS Selector 1 & 2 Target Containers) */}
      {isLoading ? (
        <div className="py-20 rounded-xl border border-stone-800 bg-stone-950/70 flex flex-col items-center justify-center gap-3 text-xs font-mono text-stone-400">
          <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
          <span>Gathering AGM recordings, vetted YouTube briefs, newsletters &amp; NEPSE notices...</span>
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
          {/* Left Feed List (Focus Selector 2) */}
          <div className="lg:col-span-5 rounded-xl border border-stone-800 bg-stone-950/85 overflow-hidden">
            <div className="px-4 py-2.5 bg-stone-900/80 border-b border-stone-800 flex items-center justify-between text-[11px] font-mono text-stone-400 tabular-nums">
              <span>{filteredItems.length} Vetted Briefs &amp; Articles</span>
              <span>{isWebGrounded ? 'Web-Grounded + NEPSE Verified' : 'Synchronized Official Notices'}</span>
            </div>

            {filteredItems.length === 0 ? (
              <div className="p-8 text-center text-xs font-mono text-stone-400 space-y-3">
                <p>No intelligence items match your current filter or ticker query.</p>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('ALL');
                      setSelectedOutlet('ALL');
                      setSelectedSentiment('ALL');
                      setVerifiedOnlyFilter(false);
                    }}
                    className="px-3 py-1.5 rounded bg-stone-800 text-sky-300 hover:text-white cursor-pointer"
                  >
                    Reset Filters
                  </button>
                  {searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setVetTickerInput(searchQuery.trim().toUpperCase());
                        void vetTickerMedia(searchQuery.trim().toUpperCase(), true).then(() =>
                          void loadFeed(false)
                        );
                      }}
                      className="px-3 py-1.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:text-white cursor-pointer"
                    >
                      Discover &amp; Vet {searchQuery.trim().toUpperCase()}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-stone-800/80 max-h-[780px] overflow-y-auto no-scrollbar">
                {filteredItems.map((item) => {
                  const isSelected = activeItem?.id === item.id;

                  let kindText = 'Outlet Coverage';
                  let StatusIcon: React.FC<{ className?: string }> = Minus;
                  let statusClass = 'text-stone-400';

                  if (item.kind === 'AGM_VIDEO') {
                    kindText = item.agm.isEmbedVerified ? 'AGM Video + Summary' : 'AGM Summary';
                    StatusIcon = Video;
                    statusClass = 'text-sky-400';
                  } else if (item.kind === 'VETTED_YOUTUBE') {
                    const meta = VERDICT_META[item.video.verdict];
                    kindText = `YouTube · ${item.video.trustScore}/100`;
                    StatusIcon = meta?.Icon || ShieldAlert;
                    statusClass = meta?.colorClass || 'text-amber-400';
                  } else if (item.kind === 'PUBLICATION') {
                    kindText =
                      item.publication.kind === 'NEWSLETTER'
                        ? 'Newsletter'
                        : item.publication.kind === 'AGM_CALL'
                        ? 'AGM Notice'
                        : 'Official Notice';
                    StatusIcon = ScrollText;
                    statusClass = 'text-emerald-400';
                  } else {
                    StatusIcon =
                      item.article.sentiment === 'BULLISH'
                        ? TrendingUp
                        : item.article.sentiment === 'BEARISH'
                        ? TrendingDown
                        : Minus;
                    statusClass =
                      item.article.sentiment === 'BULLISH'
                        ? 'text-emerald-400'
                        : item.article.sentiment === 'BEARISH'
                        ? 'text-rose-400'
                        : 'text-stone-500';
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedItemId(item.id)}
                      className={`w-full text-left p-3.5 space-y-1.5 transition-colors cursor-pointer block ${
                        isSelected ? 'bg-sky-500/10' : 'hover:bg-stone-900/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className={isSelected ? 'text-sky-300 font-semibold truncate' : 'text-sky-400 font-semibold truncate'}>
                            {item.sourceLabel}
                          </span>
                          <span className="text-stone-600" aria-hidden="true">
                            ·
                          </span>
                          <span className={`flex items-center gap-1 shrink-0 ${statusClass}`}>
                            <StatusIcon className="w-3 h-3" />
                            <span>{kindText}</span>
                          </span>
                        </div>

                        <span className="text-stone-500 flex items-center gap-1 shrink-0">
                          <Clock className="w-3 h-3" />
                          <span>{item.dateLabel}</span>
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-white leading-snug">{item.title}</h3>

                      <p className="text-xs text-stone-400 line-clamp-2 leading-relaxed">
                        {item.summary}
                      </p>

                      {item.symbols.length > 0 && (
                        <div className="text-[11px] font-mono text-stone-400 pt-0.5 truncate">
                          {item.symbols.slice(0, 6).join(' · ')}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Full In-App Reader & Embedded Player (Focus Selector 1) */}
          <div className="lg:col-span-7 rounded-xl border border-stone-800 bg-stone-950/90 min-h-[540px] max-h-[840px] overflow-y-auto p-4 sm:p-6 no-scrollbar">
            {!activeItem ? (
              <div className="py-24 text-center text-xs font-mono text-stone-500">
                Select any briefing on the left to watch AGM videos, inspect vetting checks, or read notices in-app.
              </div>
            ) : activeItem.kind === 'AGM_VIDEO' ? (
              <AgmVideoSummaryReader
                agm={activeItem.agm}
                stocks={stocks}
                onInspectTicker={onInspectTicker}
                onOpenChart={onOpenChart}
              />
            ) : activeItem.kind === 'VETTED_YOUTUBE' ? (
              <VettedYouTubeReader
                video={activeItem.video}
                stocks={stocks}
                onInspectTicker={onInspectTicker}
                onOpenChart={onOpenChart}
              />
            ) : activeItem.kind === 'PUBLICATION' ? (
              <PublicationInAppReader
                publication={activeItem.publication}
                stocks={stocks}
                onInspectTicker={onInspectTicker}
                onOpenChart={onOpenChart}
              />
            ) : (
              <InAppArticleReader
                article={activeItem.article}
                stocks={stocks}
                onInspectTicker={onInspectTicker}
                onOpenChart={onOpenChart}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
