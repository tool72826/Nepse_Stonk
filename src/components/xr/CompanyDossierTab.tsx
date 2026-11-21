import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  RefreshCw,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Rocket,
  Newspaper,
  Clock,
  ChevronRight,
  ShieldCheck
} from 'lucide-react';
import type { NepseStock } from '../../data/nepseData';
import type { CompanyDossier, EditorialNewsArticle } from '../../types/researchAndStrategy';
import { fetchCompanyDossier } from '../../services/researchClient';
import { InAppArticleModal } from '../news/InAppArticleReader';

interface Props {
  stock: NepseStock;
  allStocks: NepseStock[];
  onInspectTicker?: (symbol: string) => void;
  onOpenChart?: (symbol: string) => void;
}

const STAGE_STYLE: Record<string, string> = {
  'Under Construction': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  'PPA / License Signed': 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Commissioning: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'Board Approved': 'bg-purple-500/15 text-purple-300 border-purple-500/40',
  Operational: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'Expansion Planned': 'bg-stone-800 text-stone-200 border-stone-700'
};

export const CompanyDossierTab: React.FC<Props> = ({
  stock,
  allStocks,
  onInspectTicker,
  onOpenChart
}) => {
  const [dossier, setDossier] = useState<CompanyDossier | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeArticle, setActiveArticle] = useState<EditorialNewsArticle | null>(null);

  const loadDossier = async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchCompanyDossier(stock.symbol, { forceRefresh });
      setDossier(data);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Unable to load company dossier.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void loadDossier(false);
  }, [stock.symbol]);

  if (isLoading) {
    return (
      <div className="p-8 rounded-xl border border-stone-800 bg-stone-900/40 flex flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
        <div className="space-y-1">
          <div className="text-xs font-mono font-bold text-white">
            Researching {stock.symbol} Future Projects &amp; Current Standing
          </div>
          <div className="text-[11px] font-sans text-stone-400">
            Synthesizing ShareSansar, Merolagani, Bizmandu, Clickmandu &amp; NEPSE disclosures into an in-app dossier...
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg || !dossier) {
    return (
      <div className="p-6 rounded-xl border border-rose-500/30 bg-rose-950/20 text-center space-y-3">
        <AlertTriangle className="w-6 h-6 text-rose-400 mx-auto" />
        <p className="text-xs font-mono text-rose-300">{errorMsg || 'Dossier unavailable.'}</p>
        <button
          type="button"
          onClick={() => void loadDossier(false)}
          className="px-3.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-xs font-mono text-white cursor-pointer"
        >
          Retry Research
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 font-sans">
      {/* Top Dossier Header & Freshness Controls */}
      <div className="p-3.5 rounded-xl bg-stone-900/70 border border-stone-800 flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono">
            <Briefcase className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="font-bold text-white uppercase tracking-wider">
              {dossier.symbol} Deep Intelligence Dossier
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] border ${
                dossier.isWebGrounded
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-stone-800 border-stone-700 text-stone-300'
              }`}
            >
              {dossier.isWebGrounded ? 'Web-Grounded + Cached' : 'NEPSE Filing Baseline'}
            </span>
          </div>
          <div className="text-[11px] font-mono text-stone-400">
            Synced {dossier.researchedAt.slice(0, 16).replace('T', ' ')} · Read directly in app
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadDossier(true)}
          disabled={isRefreshing}
          className="px-2.5 py-1 rounded-md bg-stone-950 hover:bg-stone-800 border border-stone-700 text-[11px] font-mono text-sky-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Updating...' : 'Refresh Research'}</span>
        </button>
      </div>

      {/* SECTION 1: CURRENT OPERATIONAL SITUATION */}
      <section className="p-4 rounded-xl bg-stone-900/60 border border-stone-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <h3 className="text-sm font-bold text-white">Current Business &amp; Financial Situation</h3>
          </div>
          <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-mono font-bold">
            {dossier.currentSituation.statusBadge}
          </span>
        </div>

        <h4 className="text-sm font-semibold text-stone-100 leading-snug">
          {dossier.currentSituation.headline}
        </h4>

        <div className="space-y-2 text-xs text-stone-300 leading-relaxed">
          {dossier.currentSituation.summaryParagraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>

        {/* Financial Highlights Grid */}
        {dossier.currentSituation.financialHighlights.length > 0 && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            {dossier.currentSituation.financialHighlights.map((item, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-lg bg-stone-950/80 border border-stone-800/80 space-y-0.5"
              >
                <div className="text-[10px] font-mono uppercase text-stone-400">{item.label}</div>
                <div className="text-xs sm:text-sm font-mono font-bold text-white tabular-nums">
                  {item.value}
                </div>
                {item.note && <div className="text-[10px] text-stone-400">{item.note}</div>}
              </div>
            ))}
          </div>
        )}

        {/* Strengths vs Risks */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-stone-800/80">
          <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/20 space-y-1.5">
            <div className="text-[11px] font-mono font-bold text-emerald-400 uppercase">
              Operational Strengths &amp; Catalysts
            </div>
            <ul className="space-y-1">
              {dossier.currentSituation.keyStrengths.map((str, i) => (
                <li key={i} className="flex items-start gap-1.5 text-[11px] text-stone-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{str}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-500/20 space-y-1.5">
            <div className="text-[11px] font-mono font-bold text-rose-400 uppercase">
              Key Risks &amp; Watchpoints
            </div>
            <ul className="space-y-1">
              {dossier.currentSituation.keyRisks.map((risk, i) => (
                <li key={i} className="flex items-start gap-1.5 text-[11px] text-stone-300">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* SECTION 2: FUTURE PROJECTS & EXPANSION PIPELINE */}
      <section className="p-4 rounded-xl bg-stone-900/60 border border-stone-800 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <Rocket className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-sm font-bold text-white">
              Future Projects &amp; Expansion Pipeline ({dossier.futureProjects.length})
            </h3>
          </div>
          <span className="text-[10px] font-mono text-stone-400">Capex &amp; Growth Roadmap</span>
        </div>

        <div className="space-y-2.5">
          {dossier.futureProjects.map((proj, idx) => (
            <div
              key={`${proj.name}-${idx}`}
              className="p-3 rounded-lg bg-stone-950/80 border border-stone-800 space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">{proj.name}</div>
                  <div className="text-[11px] font-mono text-stone-400">
                    {proj.category} · {proj.capacityOrScale}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold shrink-0 ${
                    STAGE_STYLE[proj.stage] || STAGE_STYLE['Expansion Planned']
                  }`}
                >
                  {proj.stage}
                </span>
              </div>

              <div className="text-[11px] font-mono text-sky-300">
                Target Timeline: <span className="text-white font-semibold">{proj.targetTimeline}</span>
              </div>

              <p className="text-xs text-stone-300 leading-relaxed">{proj.investmentNote}</p>

              <div className="p-2 rounded bg-stone-900/70 border border-stone-800/80 text-[11px] text-stone-300">
                <strong className="text-emerald-400 font-mono uppercase text-[10px]">Shareholder Impact: </strong>
                {proj.investorImpact}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 3: RESPECTED OUTLET COVERAGE & FILINGS (OPENS IN-APP READER) */}
      <section className="p-4 rounded-xl bg-stone-900/60 border border-stone-800 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-bold text-white">
              Respected Outlet News &amp; Company Reports ({dossier.companyNews.length})
            </h3>
          </div>
          <span className="text-[10px] font-mono text-emerald-400">Opens In-App</span>
        </div>

        {dossier.companyNews.length === 0 ? (
          <div className="p-4 rounded-lg bg-stone-950/70 border border-stone-800 text-xs text-stone-400 font-mono">
            No company-specific news cached yet. Click Refresh Research above or browse the main Newsroom tab.
          </div>
        ) : (
          <div className="space-y-2">
            {dossier.companyNews.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => setActiveArticle(art)}
                className="w-full text-left p-3 rounded-lg bg-stone-950/80 hover:bg-stone-900 border border-stone-800 hover:border-sky-500/40 transition-colors space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 font-bold">
                    {art.outletName}
                  </span>
                  <span className="text-stone-400 flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    <span>{art.publishedAt}</span>
                  </span>
                </div>
                <div className="text-xs font-bold text-white leading-snug flex items-start justify-between gap-2">
                  <span>{art.title}</span>
                  <ChevronRight className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                </div>
                <p className="text-[11px] text-stone-400 line-clamp-2">{art.summary}</p>
              </button>
            ))}
          </div>
        )}

        {/* Outlet Citation Footer */}
        <div className="pt-2 border-t border-stone-800/80 flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-stone-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Citations Consulted:</span>
          {dossier.groundingOutlets.map((outlet) => (
            <span
              key={outlet}
              className="px-1.5 py-0.5 rounded bg-stone-950 border border-stone-800 text-stone-300"
            >
              {outlet}
            </span>
          ))}
        </div>
      </section>

      {activeArticle && (
        <InAppArticleModal
          isOpen={Boolean(activeArticle)}
          onClose={() => setActiveArticle(null)}
          article={activeArticle}
          stocks={allStocks}
          onInspectTicker={onInspectTicker}
          onOpenChart={onOpenChart}
        />
      )}
    </div>
  );
};
