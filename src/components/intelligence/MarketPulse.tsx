import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Globe,
  Search,
  ChevronDown,
  ChevronUp,
  BookOpen,
  CandlestickChart,
  Building2,
  ShieldCheck,
  AlertTriangle,
  HelpCircle,
  Send,
  Loader2,
  Landmark,
  GitBranch
} from 'lucide-react';
import type { NepseStock } from '../../data/nepseData';
import type {
  DeepDiveContent,
  MarketGuideAnswerPayload,
  ProcessedMarketBriefingPayload
} from '../../types/intelligenceCore';
import {
  askMarketGuide,
  buildWatchlistPortfolioInput,
  fetchProcessedMarketBriefing,
  loadDematPortfolioInput,
  triggerDataFinderSweep
} from '../../services/intelligenceCoreService';
import { auth, syncVerifiedMarketBriefingsToCloud } from '../../lib/firebase';
import { useDeepDive } from '../../context/DeepDiveContext';
import { buildDeepDiveForBrokerCluster } from '../../utils/deepDiveSynthesizer';

interface Props {
  stocks: NepseStock[];
  watchlistSymbols: string[];
  onInspectTicker: (symbol: string) => void;
  onOpenChart: (symbol: string) => void;
  onOpenBroker: (brokerNo: number) => void;
  onOpenRiskOs?: () => void;
  compact?: boolean;
  onOpenFullPulse?: () => void;
}

type StoryThemeId =
  | 'ALL'
  | 'WORLD_EVENT'
  | 'ECOSYSTEM_MOVE'
  | 'BROKER_CLUSTER'
  | 'VERIFIED_DISCOVERY'
  | 'SECTOR_LINK';

interface NarrativeStoryCardData {
  id: string;
  theme: Exclude<StoryThemeId, 'ALL'>;
  themeLabel: string;
  verificationText: string;
  verificationTone: 'emerald' | 'sky' | 'amber' | 'neutral';
  dateLabel: string;
  headline: string;
  leadSummary: string;
  whyItMatters: string;
  expandedDetails: string[];
  symbols: string[];
  brokerNo?: number;
  brokerNetFlowCrores?: number;
  sources: string[];
  deepDive: DeepDiveContent;
}

const THEME_TABS: Array<{ id: StoryThemeId; label: string }> = [
  { id: 'ALL', label: 'All Stories' },
  { id: 'WORLD_EVENT', label: 'Weather & Events' },
  { id: 'ECOSYSTEM_MOVE', label: 'Ecosystem Moves' },
  { id: 'BROKER_CLUSTER', label: 'Broker Clusters' },
  { id: 'VERIFIED_DISCOVERY', label: 'Verified News' },
  { id: 'SECTOR_LINK', label: 'Market Connections' }
];

const STARTER_GUIDE_QUESTIONS = [
  'Why do large brokers cross-match trades on the NEPSE floorsheet?',
  'How do Nepal Rastra Bank interest rates move banks and hydro stocks?',
  'Which stocks in my watchlist show steady demand without thin-liquidity risk?'
];

export const MarketPulse: React.FC<Props> = ({
  stocks,
  watchlistSymbols,
  onInspectTicker,
  onOpenChart,
  onOpenBroker,
  compact = false,
  onOpenFullPulse
}) => {
  const { openDeepDive } = useDeepDive();

  const [briefing, setBriefing] = useState<ProcessedMarketBriefingPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSweepingWeb, setIsSweepingWeb] = useState(false);
  const [sweepNotice, setSweepNotice] = useState<string | null>(null);

  const [activeTheme, setActiveTheme] = useState<StoryThemeId>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [compactCollapsed, setCompactCollapsed] = useState(false);

  // Plain-English Market Guide state
  const [guideQuestion, setGuideQuestion] = useState('');
  const [guideAnswer, setGuideAnswer] = useState<MarketGuideAnswerPayload | null>(null);
  const [isAskingGuide, setIsAskingGuide] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);

  const activePortfolio = useMemo(() => {
    const demat = loadDematPortfolioInput(stocks);
    if (demat.positions.length > 0) return demat;
    return buildWatchlistPortfolioInput(watchlistSymbols, stocks, 1_000_000);
  }, [stocks, watchlistSymbols]);

  const loadBriefing = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const payload = await fetchProcessedMarketBriefing({
        portfolio: activePortfolio,
        horizon: '5D'
      });
      setBriefing(payload);
      if (auth.currentUser?.emailVerified && payload.discoveries?.length > 0) {
        void syncVerifiedMarketBriefingsToCloud(payload.discoveries).catch(() => {});
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Unable to load Market Pulse briefings right now.');
    } finally {
      setIsLoading(false);
    }
  }, [activePortfolio]);

  useEffect(() => {
    void loadBriefing();
  }, [loadBriefing]);

  const handleRunWebSweep = async () => {
    setIsSweepingWeb(true);
    setSweepNotice(null);
    try {
      const sweepRes = await triggerDataFinderSweep({
        query: searchQuery.trim() || undefined,
        includeWebSearch: true
      });
      const updated = await fetchProcessedMarketBriefing({
        portfolio: activePortfolio,
        horizon: '5D'
      });
      setBriefing(updated);
      setSweepNotice(sweepRes.summary.lastSweepNote || 'Checked latest NEPSE notices and market updates.');
      if (auth.currentUser?.emailVerified && updated.discoveries?.length > 0) {
        void syncVerifiedMarketBriefingsToCloud(updated.discoveries).catch(() => {});
      }
    } catch (e: any) {
      setSweepNotice(e?.message || 'Unable to scan live web sources right now.');
    } finally {
      setIsSweepingWeb(false);
    }
  };

  const handleAskGuide = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    setGuideQuestion(q);
    setIsAskingGuide(true);
    setGuideError(null);
    try {
      const answer = await askMarketGuide({
        query: q,
        portfolio: activePortfolio
      });
      setGuideAnswer(answer);
    } catch (e: any) {
      setGuideError(e?.message || 'Market Guide could not answer right now.');
    } finally {
      setIsAskingGuide(false);
    }
  };

  const stories = useMemo<NarrativeStoryCardData[]>(() => {
    if (!briefing) return [];
    const list: NarrativeStoryCardData[] = [];

    // 1. Verified Discoveries -> VERIFIED_DISCOVERY stories
    for (const disc of briefing.discoveries.slice(0, 8)) {
      const vTone =
        disc.verificationStatus === 'NEEDS_CAUTION'
          ? 'amber'
          : disc.verificationStatus === 'CONFIRMED_OFFICIAL'
          ? 'emerald'
          : 'sky';
      const vText =
        disc.verificationStatus === 'CONFIRMED_OFFICIAL'
          ? 'Confirmed Official Notice'
          : disc.verificationStatus === 'MULTI_SOURCE_VERIFIED'
          ? 'Verified Across Sources'
          : disc.verificationStatus === 'NEEDS_CAUTION'
          ? 'Developing · Use Caution'
          : 'Single Source Report';

      list.push({
        id: `disc_${disc.id}`,
        theme: 'VERIFIED_DISCOVERY',
        themeLabel: 'Verified News',
        verificationText: vText,
        verificationTone: vTone,
        dateLabel: disc.publishedAt || briefing.asOfDate,
        headline: disc.title,
        leadSummary: disc.plainSummary,
        whyItMatters: disc.whyItMatters,
        expandedDetails: disc.deepDive?.causalSteps?.map((s) => `${s.stepTitle}: ${s.explanation}`) || [],
        symbols: disc.symbols || [],
        sources: disc.corroboratingSources || ['NEPSE Feed'],
        deepDive: disc.deepDive
      });
    }

    // 2. Notable Broker Activity -> BROKER_CLUSTER stories
    for (const br of briefing.notableBrokerActivity.slice(0, 5)) {
      const flowCr = Math.abs(br.netFlowCrores).toFixed(2);
      const isBuy = br.netFlowCrores >= 0;
      const clusterDive = buildDeepDiveForBrokerCluster({
        brokerNo: br.brokerNo,
        brokerName: br.brokerName,
        location: br.location,
        netTurnoverLakhs: br.netFlowCrores * 100,
        topBoughtSymbols: br.topSymbols,
        focusSymbol: br.topSymbols[0]
      });

      list.push({
        id: `broker_${br.brokerNo}`,
        theme: 'BROKER_CLUSTER',
        themeLabel: 'Broker Cluster',
        verificationText: 'Floorsheet Confirmed',
        verificationTone: isBuy ? 'emerald' : 'amber',
        dateLabel: briefing.asOfDate,
        headline: `Broker #${br.brokerNo} (${br.brokerName}) ${isBuy ? 'built net buying' : 'led active turnover'} across ${br.topSymbols.slice(0, 3).join(', ') || 'NEPSE leaders'}`,
        leadSummary: br.plainTakeaway,
        whyItMatters: `Concentrated desk activity (रू ${flowCr} Cr net) shows where large client orders are absorbing shares or rotating sector capital.`,
        expandedDetails: clusterDive.causalSteps.map((s) => `${s.stepTitle}: ${s.explanation}`),
        symbols: br.topSymbols || [],
        brokerNo: br.brokerNo,
        brokerNetFlowCrores: br.netFlowCrores,
        sources: ['NEPSE Floorsheet Summary'],
        deepDive: clusterDive
      });
    }

    // 3. Ecosystem Moves (Strongest Setups + Caution Watch woven into stories)
    for (const setup of briefing.topSetups.slice(0, 4)) {
      list.push({
        id: `setup_${setup.symbol}`,
        theme: 'ECOSYSTEM_MOVE',
        themeLabel: 'Healthy Demand',
        verificationText: setup.stanceLabel,
        verificationTone: 'emerald',
        dateLabel: setup.watchPriceNote,
        headline: `${setup.symbol} (${setup.name}) shows steady buyer participation in ${setup.sector}`,
        leadSummary: setup.plainReason,
        whyItMatters: setup.whyItMatters,
        expandedDetails: setup.deepDive?.causalSteps?.map((s) => `${s.stepTitle}: ${s.explanation}`) || [],
        symbols: [setup.symbol],
        sources: ['NEPSE Live Market Feed', 'Floorsheet Depth'],
        deepDive: setup.deepDive
      });
    }

    for (const warn of briefing.cautionWatch.slice(0, 3)) {
      list.push({
        id: `caution_${warn.symbol}`,
        theme: 'ECOSYSTEM_MOVE',
        themeLabel: 'Liquidity Watch',
        verificationText: warn.cautionLabel,
        verificationTone: 'amber',
        dateLabel: `रू ${warn.ltp.toFixed(1)} (${warn.changePercent >= 0 ? '+' : ''}${warn.changePercent.toFixed(2)}%)`,
        headline: `${warn.symbol} requires extra patience amid ${warn.cautionLabel.toLowerCase()}`,
        leadSummary: warn.plainReason,
        whyItMatters: warn.whyItMatters,
        expandedDetails: warn.deepDive?.causalSteps?.map((s) => `${s.stepTitle}: ${s.explanation}`) || [],
        symbols: [warn.symbol],
        sources: ['NEPSE Live Market Feed'],
        deepDive: warn.deepDive
      });
    }

    // 4. Plain Connections -> SECTOR_LINK stories
    for (const conn of briefing.connections.slice(0, 6)) {
      const isWeatherOrDisaster =
        conn.connectionKind === 'WEATHER_HYDRO_IMPACT' || conn.connectionKind === 'DISASTER_RISK_LINK';
      list.push({
        id: `conn_${conn.id}`,
        theme: isWeatherOrDisaster ? 'WORLD_EVENT' : 'SECTOR_LINK',
        themeLabel:
          conn.connectionKind === 'DISASTER_RISK_LINK'
            ? 'Hazard & Insurance'
            : conn.connectionKind === 'WEATHER_HYDRO_IMPACT'
            ? 'Weather & Hydrology'
            : 'Market Connection',
        verificationText: conn.impactLevel === 'HIGH' ? 'High Relevance' : 'Ecosystem Link',
        verificationTone: conn.connectionKind === 'DISASTER_RISK_LINK' ? 'amber' : 'sky',
        dateLabel: briefing.asOfDate,
        headline: conn.headline,
        leadSummary: conn.plainSummary,
        whyItMatters: conn.whyItMatters,
        expandedDetails: conn.deepDive?.causalSteps?.map((s) => `${s.stepTitle}: ${s.explanation}`) || [],
        symbols: conn.relatedSymbols || [],
        brokerNo: conn.relatedBrokerNo,
        sources: conn.deepDive?.corroboratingSources || ['NEPSE Market Ecosystem'],
        deepDive: conn.deepDive
      });
    }

    // 5. Additional Exogenous Highlights (Macro calendar, hydrology, seismic not already in connections)
    for (const ev of (briefing.exogenousHighlights || []).slice(0, 5)) {
      const alreadyAdded = list.some((item) => item.headline === ev.title);
      if (alreadyAdded) continue;
      const relSymbols = ev.affectedSymbols || [];
      const sectorsText = ev.affectedSectors.slice(0, 3).join(', ') || 'NEPSE Broad Index';
      const tone: NarrativeStoryCardData['verificationTone'] =
        ev.directionImpact === 'ADVERSE'
          ? 'amber'
          : ev.directionImpact === 'FAVORABLE'
          ? 'emerald'
          : 'sky';

      list.push({
        id: `exo_${ev.id}`,
        theme: 'WORLD_EVENT',
        themeLabel:
          ev.category === 'WEATHER_HYDROLOGY'
            ? 'Hydrology & Weather'
            : ev.category === 'SEISMIC_DISASTER' || ev.category === 'FLOOD_LANDSLIDE'
            ? 'Disaster Alert'
            : ev.category === 'MACRO_POLICY'
            ? 'NRB Policy'
            : 'Corporate Calendar',
        verificationText: `${ev.severity} · ${ev.effectiveWindow}`,
        verificationTone: tone,
        dateLabel: ev.publishedAt.slice(0, 10),
        headline: ev.title,
        leadSummary: ev.plainSummary,
        whyItMatters: ev.whyItMatters,
        expandedDetails: [
          `${ev.metricLabel}: ${ev.metricValue}`,
          `Exposed Sectors: ${sectorsText}`
        ],
        symbols: relSymbols,
        sources: [ev.sourceName],
        deepDive: {
          title: ev.title,
          subtitle: `${ev.regionOrBasin} · ${ev.sourceName}`,
          plainOverview: ev.plainSummary,
          whyItMatters: ev.whyItMatters,
          metricBreakdown: [
            {
              label: ev.metricLabel,
              value: ev.metricValue,
              meaning: `Observed real-world indicator reported via ${ev.sourceName}.`
            },
            {
              label: 'Exposed NEPSE Sectors',
              value: sectorsText,
              meaning: 'Sectors directly sensitive to this hydrological, hazard, or policy shift.'
            }
          ],
          causalSteps: [
            {
              stepTitle: 'Event Driver',
              explanation: ev.plainSummary
            },
            {
              stepTitle: 'Market Impact',
              explanation: ev.whyItMatters
            }
          ],
          evidenceNotes: [`Source: ${ev.sourceName}`, `Region: ${ev.regionOrBasin}`],
          watchNext: [
            'Check Risk OS → Climate & Event Risk for exact rupee sensitivity on your holdings.'
          ],
          relatedSymbols: relSymbols,
          corroboratingSources: [ev.sourceName],
          verificationStatus: 'CONFIRMED_OFFICIAL',
          visualDiagram: {
            diagramType: 'POLICY_RIPPLE',
            title: `${ev.regionOrBasin} → Listed NEPSE Impact`,
            summaryCaption: `Direct link from ${ev.title} to listed NEPSE sectors and tickers.`,
            nodes: [
              {
                id: 'ex_1',
                label: ev.regionOrBasin.slice(0, 22),
                roleTag: ev.sourceName.slice(0, 18),
                metricSubLabel: ev.metricValue.slice(0, 22),
                tone: ev.directionImpact === 'ADVERSE' ? 'rose' : ev.directionImpact === 'FAVORABLE' ? 'emerald' : 'amber',
                explanation: ev.plainSummary
              },
              {
                id: 'ex_2',
                label: (ev.affectedSectors[0] || 'NEPSE Sectors').slice(0, 22),
                roleTag: 'Sector Transmission',
                metricSubLabel: sectorsText.slice(0, 22),
                tone: 'sky',
                explanation: ev.whyItMatters
              },
              {
                id: 'ex_3',
                label: relSymbols.slice(0, 3).join(', ') || 'Portfolio',
                roleTag: 'Key Tickers',
                metricSubLabel: `${relSymbols.length || 1} related ticker(s)`,
                tone: ev.directionImpact === 'FAVORABLE' ? 'emerald' : 'amber',
                explanation: `Watch ${relSymbols.join(', ') || 'sector peers'} for price and volume follow-through.`,
                symbol: relSymbols[0]
              }
            ],
            edges: [
              { id: 'ee1', fromId: 'ex_1', toId: 'ex_2', label: 'Physical / Policy Link', highlight: true },
              { id: 'ee2', fromId: 'ex_2', toId: 'ex_3', label: 'Earnings & Risk', highlight: true }
            ]
          }
        }
      });
    }

    return list;
  }, [briefing]);

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stories.filter((story) => {
      if (activeTheme !== 'ALL' && story.theme !== activeTheme) return false;
      if (!q) return true;
      return (
        story.headline.toLowerCase().includes(q) ||
        story.leadSummary.toLowerCase().includes(q) ||
        story.whyItMatters.toLowerCase().includes(q) ||
        story.symbols.some((s) => s.toLowerCase().includes(q)) ||
        (story.brokerNo && String(story.brokerNo).includes(q))
      );
    });
  }, [stories, activeTheme, searchQuery]);

  const compactSpotlightStories = useMemo(() => {
    const picked: NarrativeStoryCardData[] = [];
    const pickTheme = (t: Exclude<StoryThemeId, 'ALL'>) =>
      stories.find((s) => s.theme === t && !picked.some((p) => p.id === s.id));
    const eco = pickTheme('ECOSYSTEM_MOVE');
    const brk = pickTheme('BROKER_CLUSTER');
    const news = pickTheme('VERIFIED_DISCOVERY');
    if (eco) picked.push(eco);
    if (brk) picked.push(brk);
    if (news) picked.push(news);
    for (const s of stories) {
      if (picked.length >= 3) break;
      if (!picked.some((p) => p.id === s.id)) picked.push(s);
    }
    return picked;
  }, [stories]);

  // Expand the top story automatically once stories arrive for immediate storytelling clarity
  useEffect(() => {
    if (stories.length > 0 && Object.keys(expandedIds).length === 0) {
      setExpandedIds({ [stories[0].id]: true });
    }
  }, [stories, expandedIds]);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (compact) {
    if (isLoading && !briefing) {
      return (
        <section
          aria-label="NEPSE Market Pulse Highlights"
          className="bg-stone-900/60 border border-stone-800 rounded-lg p-3.5 animate-pulse space-y-2.5"
        >
          <div className="h-4 w-56 bg-stone-800 rounded" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-stone-950/60 border border-stone-800/80 rounded-lg" />
            ))}
          </div>
        </section>
      );
    }

    if (!briefing || compactSpotlightStories.length === 0) return null;

    return (
      <section
        aria-label="NEPSE Market Pulse"
        className="bg-stone-900/65 border border-stone-800 rounded-lg p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-xs font-display font-bold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Market Pulse</span>
            </h2>
            <span className="text-stone-600 hidden sm:inline" aria-hidden="true">·</span>
            <span className="text-xs font-mono text-sky-300 font-semibold whitespace-nowrap">
              {briefing.marketDirectionLabel}
            </span>
            <span className="text-stone-600 hidden md:inline" aria-hidden="true">·</span>
            <span className="text-xs text-stone-300 truncate max-w-xl hidden md:inline">
              {briefing.marketHeadline}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompactCollapsed((v) => !v)}
              aria-expanded={!compactCollapsed}
              className="px-2.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-white text-[11px] font-mono inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{compactCollapsed ? 'Show Stories' : 'Hide Stories'}</span>
              {compactCollapsed ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
            {onOpenFullPulse && (
              <button
                type="button"
                onClick={onOpenFullPulse}
                className="px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/45 text-sky-300 text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Full Market Pulse →
              </button>
            )}
          </div>
        </div>

        {!compactCollapsed && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
            {compactSpotlightStories.map((story) => {
              const isExpanded = Boolean(expandedIds[story.id]);
              const toneClass =
                story.verificationTone === 'emerald'
                  ? 'text-emerald-400'
                  : story.verificationTone === 'amber'
                  ? 'text-amber-300'
                  : 'text-sky-300';

              return (
                <article
                  key={story.id}
                  className="bg-stone-950/75 border border-stone-800/90 rounded-lg p-3.5 space-y-2 hover:border-stone-700 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-stone-400">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className="text-stone-200 font-semibold">{story.themeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold truncate ${toneClass}`}>{story.verificationText}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleExpanded(story.id)}
                      aria-expanded={isExpanded}
                      className="text-sky-300 hover:text-sky-200 inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{isExpanded ? 'Less' : 'Details'}</span>
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  <h3 className="text-[13px] font-display font-bold text-white leading-snug line-clamp-2">
                    {story.headline}
                  </h3>
                  <p className="text-xs text-stone-300 leading-relaxed line-clamp-2">
                    {story.leadSummary}
                  </p>

                  {isExpanded && (
                    <div className="pt-2 border-t border-stone-800/80 space-y-1.5 text-[11px] text-stone-300 leading-relaxed">
                      <p>
                        <span className="font-mono text-emerald-300 font-semibold">Why It Matters: </span>
                        {story.whyItMatters}
                      </p>
                    </div>
                  )}

                  <div className="pt-2 border-t border-stone-800/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 min-w-0 overflow-hidden text-[10px] font-mono">
                      {story.symbols.slice(0, 2).map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => onInspectTicker(sym)}
                          className="px-1.5 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-800 text-sky-300 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {sym}
                        </button>
                      ))}
                      {typeof story.brokerNo === 'number' && story.brokerNo > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenBroker(story.brokerNo!)}
                          className="px-1.5 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-800 text-amber-300 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          #{story.brokerNo}
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openDeepDive(story.deepDive)}
                      className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/45 text-sky-300 font-mono text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <GitBranch className="w-3 h-3" />
                      <span>Explain Visually</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  if (isLoading && !briefing) {
    return (
      <div className="space-y-4 pb-10">
        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-6 animate-pulse space-y-3">
          <div className="h-4 w-48 bg-stone-800 rounded" />
          <div className="h-6 w-3/4 bg-stone-800 rounded" />
          <div className="h-4 w-full bg-stone-800 rounded" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-stone-900/70 border border-stone-800 rounded-lg p-5 animate-pulse space-y-3">
              <div className="h-3 w-40 bg-stone-800 rounded" />
              <div className="h-5 w-5/6 bg-stone-800 rounded" />
              <div className="h-4 w-full bg-stone-800 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (errorMsg && !briefing) {
    return (
      <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-8 text-center space-y-3">
        <p className="text-sm font-medium text-stone-200">{errorMsg}</p>
        <button
          type="button"
          onClick={() => void loadBriefing()}
          className="px-4 py-2 rounded-md bg-sky-500 hover:bg-sky-400 text-black text-xs font-mono font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          Retry Market Pulse
        </button>
      </div>
    );
  }

  const policyTone =
    briefing?.policyBackdropLabel === 'SUPPORTIVE'
      ? 'text-emerald-400'
      : briefing?.policyBackdropLabel === 'TIGHTENING'
      ? 'text-rose-400'
      : 'text-amber-300';

  return (
    <div className="space-y-5 pb-12">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-3.5">
        <div className="space-y-1">
          <h1 className="text-lg font-display font-bold text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <span>NEPSE Market Pulse</span>
          </h1>
          <p className="text-xs text-stone-400">
            Clear everyday stories explaining what is moving NEPSE, broker flow clusters, and verified market news
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono text-stone-300 flex-wrap">
          {briefing && (
            <div className="flex items-center gap-2 tabular-nums">
              <span className="text-sky-300 font-semibold">{briefing.marketDirectionLabel}</span>
              <span className="text-stone-600" aria-hidden="true">·</span>
              <span className="text-stone-400">As of {briefing.asOfDate}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleRunWebSweep()}
            disabled={isSweepingWeb}
            className="px-3 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-black font-mono font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Globe className={`w-3.5 h-3.5 ${isSweepingWeb ? 'animate-spin' : ''}`} />
            <span>{isSweepingWeb ? 'Checking Updates...' : 'Refresh Web Briefs'}</span>
          </button>
        </div>
      </div>

      {sweepNotice && (
        <div className="px-3.5 py-2 rounded-md bg-stone-900/70 border border-stone-800 text-xs font-mono text-sky-300">
          {sweepNotice}
        </div>
      )}

      {/* Top Narrative Brief Split */}
      {briefing && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-7 bg-stone-900/70 border border-stone-800 rounded-lg p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono text-stone-400">
                <span>Today&apos;s Ecosystem Read</span>
                <span aria-hidden="true">·</span>
                <span className="text-sky-300 font-semibold">{briefing.marketDirectionLabel}</span>
              </div>

              <h2 className="text-xl font-display font-bold text-white leading-snug max-w-2xl">
                {briefing.marketHeadline}
              </h2>

              <p className="text-sm text-stone-300 leading-relaxed max-w-2xl">
                {briefing.marketPlainSummary}
              </p>
            </div>

            <div className="pt-3 border-t border-stone-800/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-stone-400 tabular-nums">
              <span>
                <strong className="text-emerald-300">{briefing.finderSummary.newTodayCount}</strong> New Today
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-amber-300">{briefing.finderSummary.updatedTodayCount}</strong> Updated
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-sky-300">{briefing.finderSummary.corroboratedCount}</strong> Verified Across Outlets
              </span>
              {briefing.hydrologyOverview && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-stone-300">
                    <strong className="text-sky-300">{briefing.hydrologyOverview.basinCount}</strong> Basins Tracked
                    {briefing.hydrologyOverview.floodAlertCount > 0
                      ? ` (${briefing.hydrologyOverview.floodAlertCount} flood alert)`
                      : briefing.hydrologyOverview.droughtAlertCount > 0
                      ? ` (${briefing.hydrologyOverview.droughtAlertCount} low-flow)`
                      : ''}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="xl:col-span-5 bg-stone-900/70 border border-stone-800 rounded-lg p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-mono">
                <span className="text-stone-400 inline-flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>NRB Liquidity &amp; Rates Backdrop</span>
                </span>
                <span className={`font-semibold ${policyTone}`}>{briefing.policyBackdropLabel}</span>
              </div>

              <p className="text-sm text-stone-200 leading-relaxed">{briefing.policyPlainSummary}</p>
            </div>

            <div className="pt-3 border-t border-stone-800/80 text-xs text-stone-300 leading-relaxed">
              <span className="font-mono font-semibold text-amber-300">Investor Takeaway: </span>
              {briefing.suggestedStressReason}
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs & Search Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {THEME_TABS.map((tab) => {
            const active = activeTheme === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTheme(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-sky-500/20 border-sky-400/60 text-sky-200 font-semibold'
                    : 'bg-stone-900/70 border-stone-800 text-stone-400 hover:text-stone-200 hover:border-stone-700'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search stock, broker #, or topic..."
            className="w-full bg-stone-900/70 border border-stone-800 focus:border-sky-500 rounded-md pl-8 pr-3 py-1.5 text-xs font-mono text-white placeholder-stone-500 outline-none"
          />
        </div>
      </div>

      {/* Expandable Narrative Story Cards Grid */}
      {filteredStories.length === 0 ? (
        <div className="bg-stone-900/70 border border-stone-800 rounded-lg p-8 text-center space-y-3">
          <p className="text-xs font-mono text-stone-400">
            No ecosystem stories matched your current theme or search query.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveTheme('ALL');
              setSearchQuery('');
            }}
            className="px-3 py-1.5 rounded-md bg-stone-800 hover:bg-stone-700 text-sky-300 text-xs font-mono cursor-pointer whitespace-nowrap shrink-0"
          >
            Show All Stories
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {filteredStories.map((story) => {
            const isExpanded = Boolean(expandedIds[story.id]);
            const toneClass =
              story.verificationTone === 'emerald'
                ? 'text-emerald-400'
                : story.verificationTone === 'amber'
                ? 'text-amber-300'
                : story.verificationTone === 'sky'
                ? 'text-sky-300'
                : 'text-stone-400';

            return (
              <article
                key={story.id}
                className="bg-stone-900/70 border border-stone-800 rounded-lg p-4 sm:p-5 space-y-3 transition-colors hover:border-stone-700"
              >
                {/* Zero-Pill Unboxed Typographic Metadata */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-stone-400">
                    <span className="text-stone-200 font-semibold">{story.themeLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`inline-flex items-center gap-1 font-semibold ${toneClass}`}>
                      {story.verificationTone === 'amber' ? (
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                      )}
                      <span>{story.verificationText}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{story.dateLabel}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpanded(story.id)}
                    aria-expanded={isExpanded}
                    className="text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{isExpanded ? 'Less' : 'Expand Details'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Story Headline & Lead Plain-English Prose */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleExpanded(story.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleExpanded(story.id);
                    }
                  }}
                  className="space-y-1.5 cursor-pointer text-left focus-visible:outline-none"
                >
                  <h3 className="text-base font-display font-bold text-white leading-snug max-w-2xl">
                    {story.headline}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-stone-300 leading-relaxed">
                    {story.leadSummary}
                  </p>
                </div>

                {/* Inline Expandable Deep Narrative Section */}
                {isExpanded && (
                  <div className="pt-3 border-t border-stone-800/80 space-y-3">
                    <div className="text-xs text-stone-200 leading-relaxed">
                      <span className="font-mono text-[11px] font-semibold text-emerald-300">
                        Why This Matters:{' '}
                      </span>
                      <span>{story.whyItMatters}</span>
                    </div>

                    {story.expandedDetails.length > 0 && (
                      <ul className="space-y-1.5 text-xs text-stone-300 list-disc pl-4">
                        {story.expandedDetails.slice(0, 3).map((detail, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {detail}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="text-[11px] font-mono text-stone-400">
                      <span>Sources checked: </span>
                      <span className="text-stone-200">{story.sources.join(' · ')}</span>
                    </div>
                  </div>
                )}

                {/* Story Card Footer Actions */}
                <div className="pt-2 border-t border-stone-800/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-mono">
                    {story.symbols.slice(0, 4).map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => onInspectTicker(sym)}
                        className="px-2 py-0.5 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-sky-300 font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        {sym}
                      </button>
                    ))}
                    {typeof story.brokerNo === 'number' && story.brokerNo > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenBroker(story.brokerNo!)}
                        className="px-2 py-0.5 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-amber-300 font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        <Building2 className="w-3 h-3" />
                        <span>Broker #{story.brokerNo}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {story.symbols[0] && (
                      <button
                        type="button"
                        onClick={() => onOpenChart(story.symbols[0])}
                        className="px-2.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-white font-mono text-[11px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <CandlestickChart className="w-3 h-3 text-sky-400" />
                        <span>Chart</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openDeepDive(story.deepDive)}
                      className="px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/45 text-sky-300 font-mono text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      <GitBranch className="w-3 h-3" />
                      <span>Explain Visually</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Ask the Market Guide (Plain-English Q&A + Visual Deep-Dive) */}
      <section className="bg-stone-900/70 border border-stone-800 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Ask About Any NEPSE Move</span>
            </h3>
            <p className="text-xs text-stone-400">
              Get a clear, beginner-friendly answer grounded in today&apos;s verified NEPSE announcements and broker activity
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAskGuide(guideQuestion);
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
        >
          <input
            type="text"
            value={guideQuestion}
            onChange={(e) => setGuideQuestion(e.target.value)}
            placeholder="e.g. What happens when the same broker cross-matches shares?"
            className="flex-1 bg-stone-950 border border-stone-800 focus:border-sky-500 rounded-md px-3 py-2 text-xs font-mono text-white placeholder-stone-500 outline-none"
          />
          <button
            type="submit"
            disabled={isAskingGuide || !guideQuestion.trim()}
            className="px-4 py-2 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-black font-mono font-semibold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAskingGuide ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{isAskingGuide ? 'Explaining...' : 'Explain Question'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {STARTER_GUIDE_QUESTIONS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => void handleAskGuide(sample)}
              className="text-left px-2.5 py-1 rounded bg-stone-950 hover:bg-stone-800 border border-stone-800 text-[11px] font-mono text-stone-300 hover:text-sky-300 transition-colors cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {guideError && (
          <div className="text-xs font-mono text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded px-3 py-2">
            {guideError}
          </div>
        )}

        {guideAnswer && (
          <div className="pt-3 border-t border-stone-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-display font-bold text-white">{guideAnswer.headline}</h4>
              <button
                type="button"
                onClick={() => openDeepDive(guideAnswer.deepDive)}
                className="px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/45 text-sky-300 font-mono text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-3 h-3" />
                <span>Open Visual Deep-Dive</span>
              </button>
            </div>
            <p className="text-xs text-stone-200 leading-relaxed">{guideAnswer.plainAnswer}</p>
            <p className="text-xs text-stone-300 leading-relaxed">
              <span className="font-mono font-semibold text-emerald-300">Key Takeaway: </span>
              {guideAnswer.whyItMatters}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
