import React from 'react';
import {
  Video,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Calendar,
  Clock,
  FileText,
  Building2,
  CandlestickChart,
  Bell,
  ScrollText
} from 'lucide-react';
import type {
  AgmVideoSummary,
  CorporatePublication,
  VettedVideoBriefing,
  VettingVerdict
} from '../../types/researchAndStrategy';
import type { NepseStock } from '../../data/nepseData';

const SAFE_YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

function getSafeVideoId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return SAFE_YT_ID_REGEX.test(trimmed) ? trimmed : null;
}

export const VERDICT_META: Record<
  VettingVerdict,
  { label: string; colorClass: string; Icon: React.FC<{ className?: string }> }
> = {
  VERIFIED: {
    label: 'Verified vs NEPSE Filings',
    colorClass: 'text-emerald-400',
    Icon: ShieldCheck
  },
  PARTIALLY_CORROBORATED: {
    label: 'Partially Corroborated',
    colorClass: 'text-sky-400',
    Icon: ShieldCheck
  },
  NEEDS_CAUTION: {
    label: 'Needs Caution · Unconfirmed Claims',
    colorClass: 'text-amber-400',
    Icon: ShieldAlert
  },
  UNVERIFIED_RUMOR: {
    label: 'Unverified / Disputed vs Filings',
    colorClass: 'text-rose-400',
    Icon: AlertTriangle
  }
};

interface TickerBarProps {
  symbols: string[];
  stocks?: NepseStock[];
  onInspectTicker?: (symbol: string) => void;
  onOpenChart?: (symbol: string) => void;
}

const ReferencedTickersBar: React.FC<TickerBarProps> = ({
  symbols,
  stocks = [],
  onInspectTicker,
  onOpenChart
}) => {
  if (!symbols || symbols.length === 0) return null;
  return (
    <section className="pt-4 border-t border-stone-800 space-y-2.5">
      <div className="text-xs font-mono text-stone-400">Referenced NEPSE Companies</div>
      <div className="flex flex-wrap gap-2">
        {symbols.map((sym) => {
          const matched = stocks.find((s) => s.symbol === sym);
          return (
            <div
              key={sym}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-stone-900 border border-stone-800 text-xs font-mono"
            >
              <span className="font-bold text-white">{sym}</span>
              {matched && (
                <span className="text-stone-400 tabular-nums">
                  रू {matched.ltp.toFixed(1)}{' '}
                  <span className={matched.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    ({matched.changePercent >= 0 ? '+' : ''}
                    {matched.changePercent.toFixed(2)}%)
                  </span>
                </span>
              )}
              {onInspectTicker && (
                <button
                  type="button"
                  onClick={() => onInspectTicker(sym)}
                  className="px-2 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 text-[11px] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Building2 className="w-3 h-3" />
                  <span>Dossier</span>
                </button>
              )}
              {onOpenChart && (
                <button
                  type="button"
                  onClick={() => onOpenChart(sym)}
                  className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <CandlestickChart className="w-3 h-3 text-amber-400" />
                  <span>Chart</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface PlayerFrameProps {
  videoId: string | null;
  isEmbedVerified: boolean;
  title: string;
  embedCheckNote: string;
}

const InAppVideoPlayerFrame: React.FC<PlayerFrameProps> = ({
  videoId,
  isEmbedVerified,
  title,
  embedCheckNote
}) => {
  const safeId = getSafeVideoId(videoId);
  if (safeId && isEmbedVerified) {
    return (
      <div className="space-y-1.5">
        <div className="aspect-video w-full rounded-xl overflow-hidden border border-stone-800 bg-black">
          <iframe
            title={title}
            src={`https://www.youtube-nocookie.com/embed/${safeId}?rel=0&modestbranding=1`}
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono text-stone-400 px-0.5">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>In-App Privacy Player · {embedCheckNote}</span>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-xl bg-stone-900/70 border border-stone-800 flex items-start gap-3">
      <Video className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
      <div className="space-y-1 text-xs">
        <div className="font-semibold text-stone-200">In-App Video Archive Notice</div>
        <p className="text-stone-400 leading-relaxed">
          {embedCheckNote ||
            'An embeddable video recording was not confirmed for this session. Verified bullet summary and cross-checked filing notes are shown directly below.'}
        </p>
      </div>
    </div>
  );
};

export const AgmVideoSummaryReader: React.FC<{
  agm: AgmVideoSummary;
  stocks?: NepseStock[];
  onInspectTicker?: (symbol: string) => void;
  onOpenChart?: (symbol: string) => void;
}> = ({ agm, stocks, onInspectTicker, onOpenChart }) => {
  const sections: Array<{ title: string; items: string[] }> = [
    { title: 'Key Resolutions Passed', items: agm.keyResolutions },
    { title: 'Dividend & Capital Actions', items: agm.dividendAndCapital },
    { title: 'Management Q&A Highlights', items: agm.managementQaHighlights },
    { title: 'Operational & Forward Outlook', items: agm.operationalOutlook }
  ].filter((sec) => sec.items && sec.items.length > 0);

  return (
    <article className="max-w-3xl mx-auto py-2 px-1 sm:px-3 space-y-5 font-sans text-stone-200 select-text">
      <header className="space-y-2.5 pb-4 border-b border-stone-800">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-stone-400 tabular-nums">
          <Video className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-sky-300 font-semibold">{agm.channelName}</span>
          <span aria-hidden="true">·</span>
          <span>{agm.fiscalYear}</span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{agm.meetingDate}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{agm.durationLabel}</span>
          </span>
        </div>

        <h2 className="text-lg sm:text-xl font-display font-bold text-white leading-snug">
          {agm.title}
        </h2>

        {agm.summaryText && (
          <p className="text-sm text-stone-300 leading-relaxed">{agm.summaryText}</p>
        )}
      </header>

      <InAppVideoPlayerFrame
        videoId={agm.videoId}
        isEmbedVerified={agm.isEmbedVerified}
        title={agm.title}
        embedCheckNote={agm.embedCheckNote}
      />

      <div className="space-y-4">
        <div className="text-xs font-mono font-semibold text-sky-400">
          AGM Meeting Bullet-Point Summary
        </div>
        <div className="grid grid-cols-1 gap-3.5">
          {sections.map((sec) => (
            <section
              key={sec.title}
              className="p-3.5 rounded-xl bg-stone-900/60 border border-stone-800 space-y-2"
            >
              <h3 className="text-xs font-mono font-bold text-white">{sec.title}</h3>
              <ul className="space-y-1.5">
                {sec.items.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs sm:text-sm text-stone-300 leading-relaxed"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-1" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <ReferencedTickersBar
        symbols={agm.symbol ? [agm.symbol] : []}
        stocks={stocks}
        onInspectTicker={onInspectTicker}
        onOpenChart={onOpenChart}
      />
    </article>
  );
};

export const VettedYouTubeReader: React.FC<{
  video: VettedVideoBriefing;
  stocks?: NepseStock[];
  onInspectTicker?: (symbol: string) => void;
  onOpenChart?: (symbol: string) => void;
}> = ({ video, stocks, onInspectTicker, onOpenChart }) => {
  const verdictMeta = VERDICT_META[video.verdict] || VERDICT_META.PARTIALLY_CORROBORATED;
  const VerdictIcon = verdictMeta.Icon;

  return (
    <article className="max-w-3xl mx-auto py-2 px-1 sm:px-3 space-y-5 font-sans text-stone-200 select-text">
      <header className="space-y-2.5 pb-4 border-b border-stone-800">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-2 text-stone-400">
            <span className="text-sky-300 font-semibold">{video.channelName}</span>
            <span aria-hidden="true">·</span>
            <span>{video.channelTier}</span>
            <span aria-hidden="true">·</span>
            <span>{video.publishedAt}</span>
            <span aria-hidden="true">·</span>
            <span>{video.durationLabel}</span>
          </div>

          <div className={`flex items-center gap-1.5 font-semibold ${verdictMeta.colorClass}`}>
            <VerdictIcon className="w-4 h-4 shrink-0" />
            <span>
              {verdictMeta.label} · {video.trustScore}/100
            </span>
          </div>
        </div>

        <h2 className="text-lg sm:text-xl font-display font-bold text-white leading-snug">
          {video.title}
        </h2>
      </header>

      <InAppVideoPlayerFrame
        videoId={video.videoId}
        isEmbedVerified={video.isEmbedVerified}
        title={video.title}
        embedCheckNote={video.embedCheckNote}
      />

      {/* Engine Vetting & Cross-Check Scorecard */}
      <section className="p-4 rounded-xl bg-stone-900/70 border border-stone-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-800">
          <div className={`flex items-center gap-2 text-xs font-mono font-bold ${verdictMeta.colorClass}`}>
            <VerdictIcon className="w-4 h-4 shrink-0" />
            <span>Vetting &amp; NEPSE Notice Cross-Check</span>
          </div>
          <span className="text-xs font-mono font-bold text-white tabular-nums">
            Trust Score: {video.trustScore} / 100
          </span>
        </div>

        <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
          {video.vettingRationale}
        </p>

        {video.claimChecks && video.claimChecks.length > 0 && (
          <div className="divide-y divide-stone-800/80 border-t border-stone-800 pt-2">
            {video.claimChecks.map((check, idx) => {
              const Icon =
                check.status === 'CORROBORATED'
                  ? CheckCircle2
                  : check.status === 'CONTRADICTED'
                  ? XCircle
                  : HelpCircle;
              const statusColor =
                check.status === 'CORROBORATED'
                  ? 'text-emerald-400'
                  : check.status === 'CONTRADICTED'
                  ? 'text-rose-400'
                  : 'text-amber-400';

              return (
                <div key={idx} className="py-2.5 flex items-start gap-2.5 text-xs">
                  <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${statusColor}`} />
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-stone-100 font-medium leading-snug">{check.claim}</div>
                    <div className="text-[11px] font-mono text-stone-400">
                      <span className={`font-semibold ${statusColor}`}>{check.status}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{check.matchedNoticeOrFiling}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Video Bullet Summary */}
      {video.summaryBullets && video.summaryBullets.length > 0 && (
        <section className="p-4 rounded-xl bg-stone-900/50 border border-stone-800 space-y-2.5">
          <div className="text-xs font-mono font-bold text-sky-400">Key Broadcast Takeaways</div>
          <ul className="space-y-1.5">
            {video.summaryBullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-stone-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-1" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {video.corroboratingNotices && video.corroboratingNotices.length > 0 && (
        <div className="text-[11px] font-mono text-stone-400 flex flex-wrap items-center gap-1.5">
          <Bell className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Corroborating Filings:</span>
          <span>{video.corroboratingNotices.join(' · ')}</span>
        </div>
      )}

      <ReferencedTickersBar
        symbols={video.symbols}
        stocks={stocks}
        onInspectTicker={onInspectTicker}
        onOpenChart={onOpenChart}
      />
    </article>
  );
};

export const PublicationInAppReader: React.FC<{
  publication: CorporatePublication;
  stocks?: NepseStock[];
  onInspectTicker?: (symbol: string) => void;
  onOpenChart?: (symbol: string) => void;
}> = ({ publication, stocks, onInspectTicker, onOpenChart }) => {
  const kindLabel =
    publication.kind === 'NEWSLETTER'
      ? 'Shareholder Newsletter'
      : publication.kind === 'AGM_CALL'
      ? 'AGM Notice & Resolution'
      : publication.kind === 'REGULATORY_CIRCULAR'
      ? 'NRB / SEBON Circular'
      : 'Official Exchange Notice';

  return (
    <article className="max-w-3xl mx-auto py-2 px-1 sm:px-3 space-y-5 font-sans text-stone-200 select-text">
      <header className="space-y-2.5 pb-4 border-b border-stone-800">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-400 tabular-nums">
          <div className="flex flex-wrap items-center gap-2">
            <ScrollText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="text-sky-300 font-semibold">{publication.issuerOrOutlet}</span>
            <span aria-hidden="true">·</span>
            <span>{kindLabel}</span>
            {publication.referenceCode && (
              <>
                <span aria-hidden="true">·</span>
                <span>Ref {publication.referenceCode}</span>
              </>
            )}
          </div>
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{publication.publishedAt}</span>
          </span>
        </div>

        <h2 className="text-lg sm:text-xl font-display font-bold text-white leading-snug">
          {publication.title}
        </h2>
        <p className="text-sm text-stone-300 leading-relaxed">{publication.summary}</p>
      </header>

      {publication.bulletPoints && publication.bulletPoints.length > 0 && (
        <section className="p-4 rounded-xl bg-stone-900/60 border border-stone-800 space-y-2">
          <div className="text-xs font-mono font-bold text-sky-400 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            <span>Key Filing Highlights</span>
          </div>
          <ul className="space-y-1.5">
            {publication.bulletPoints.map((pt, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-stone-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-1" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-3.5 text-[15px] leading-[1.72] text-stone-200">
        {publication.fullTextParagraphs.map((para, idx) => (
          <p key={idx}>{para}</p>
        ))}
      </div>

      <ReferencedTickersBar
        symbols={publication.symbols}
        stocks={stocks}
        onInspectTicker={onInspectTicker}
        onOpenChart={onOpenChart}
      />
    </article>
  );
};
