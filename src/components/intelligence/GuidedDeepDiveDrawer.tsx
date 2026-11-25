import React from 'react';
import {
  X,
  CheckCircle2,
  Compass,
  Eye,
  CandlestickChart,
  ShieldAlert,
  ArrowUpRight,
  Layers,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { useEscapeToClose } from '../../hooks/useOverlayDismiss';
import type {
  DeepDiveContent,
  DiscoveryNoveltyStatus,
  VerificationBadgeStatus
} from '../../types/intelligenceCore';

interface Props {
  deepDive: DeepDiveContent | null;
  onClose: () => void;
  onInspectTicker?: (symbol: string) => void;
  onOpenChart?: (symbol: string) => void;
  onOpenRiskOs?: () => void;
}

function verificationLabel(status?: VerificationBadgeStatus): { text: string; tone: string } {
  switch (status) {
    case 'CONFIRMED_OFFICIAL':
      return { text: 'Confirmed Official Filing', tone: 'text-emerald-400' };
    case 'MULTI_SOURCE_VERIFIED':
      return { text: 'Verified Across Sources', tone: 'text-sky-300' };
    case 'NEEDS_CAUTION':
      return { text: 'Developing · Use Caution', tone: 'text-amber-300' };
    case 'SINGLE_SOURCE':
      return { text: 'Single Source Report', tone: 'text-stone-300' };
    default:
      return { text: 'Verified Market Briefing', tone: 'text-sky-300' };
  }
}

function noveltyLabel(status?: DiscoveryNoveltyStatus): { text: string; tone: string } | null {
  switch (status) {
    case 'NEW_EVENT':
      return { text: 'New Discovery', tone: 'text-emerald-300' };
    case 'MATERIAL_UPDATE':
      return { text: 'Material Update', tone: 'text-amber-300' };
    case 'CORROBORATED_UPDATE':
      return { text: 'Confirmed Follow-Up', tone: 'text-sky-300' };
    default:
      return null;
  }
}

export const GuidedDeepDiveDrawer: React.FC<Props> = ({
  deepDive,
  onClose,
  onInspectTicker,
  onOpenChart,
  onOpenRiskOs
}) => {
  useEscapeToClose(Boolean(deepDive), onClose);

  if (!deepDive) return null;

  const verif = verificationLabel(deepDive.verificationStatus);
  const novelty = noveltyLabel(deepDive.noveltyStatus);
  const primarySymbol = deepDive.relatedSymbols?.[0] || null;
  const formattedDate = deepDive.discoveredAt
    ? new Date(deepDive.discoveredAt).toLocaleString('en-NP', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : null;

  return (
    <div
      className="fixed inset-0 z-[85] flex justify-end bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Deep-Dive: ${deepDive.title}`}
    >
      <div
        className="w-full max-w-2xl h-full bg-stone-950/98 border-l border-stone-800 text-stone-100 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drawer Header */}
        <div className="shrink-0 px-5 py-4 border-b border-stone-800 bg-stone-900/90 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[11px] font-mono">
              <span className={`inline-flex items-center gap-1 font-semibold ${verif.tone}`}>
                {deepDive.verificationStatus === 'NEEDS_CAUTION' ? (
                  <AlertTriangle className="w-3.5 h-3.5" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                <span>{verif.text}</span>
              </span>
              {novelty && (
                <>
                  <span className="text-stone-600">·</span>
                  <span className={`font-semibold ${novelty.tone}`}>{novelty.text}</span>
                </>
              )}
              {formattedDate && (
                <>
                  <span className="text-stone-600">·</span>
                  <span className="text-stone-400 tabular-nums">{formattedDate}</span>
                </>
              )}
            </div>

            <h2 className="text-lg font-display font-bold text-white leading-snug">
              {deepDive.title}
            </h2>
            {deepDive.subtitle && (
              <p className="text-xs text-stone-400 leading-relaxed">{deepDive.subtitle}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Deep-Dive"
            className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 1. What Is Happening & Why It Matters */}
          <div className="grid grid-cols-1 gap-3">
            <div className="bg-stone-900/75 border border-stone-800 rounded-lg p-4 space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                <span>What Is Happening</span>
              </div>
              <p className="text-sm text-stone-100 leading-relaxed">{deepDive.plainOverview}</p>
            </div>

            <div className="bg-sky-950/25 border border-sky-500/30 rounded-lg p-4 space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Why It Matters to Your Money</span>
              </div>
              <p className="text-sm text-stone-100 leading-relaxed">{deepDive.whyItMatters}</p>
            </div>
          </div>

          {/* 2. Step-by-Step Breakdown */}
          {deepDive.causalSteps && deepDive.causalSteps.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-mono uppercase tracking-wider text-stone-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                <span>Step-by-Step Breakdown</span>
              </div>
              <div className="space-y-2">
                {deepDive.causalSteps.map((step, idx) => (
                  <div
                    key={`${step.stepTitle}-${idx}`}
                    className="bg-stone-900/65 border border-stone-800/90 rounded-lg p-3.5 flex items-start gap-3"
                  >
                    <span className="w-6 h-6 rounded-md bg-sky-500/15 border border-sky-500/40 text-sky-300 font-mono font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-semibold text-white">{step.stepTitle}</div>
                      <p className="text-xs text-stone-300 leading-relaxed">{step.explanation}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Verified Evidence & Cited Sources */}
          {(deepDive.evidenceNotes?.length > 0 || deepDive.corroboratingSources?.length > 0) && (
            <div className="bg-stone-900/60 border border-stone-800 rounded-lg p-4 space-y-2.5">
              <div className="text-xs font-mono uppercase tracking-wider text-stone-400">
                Supporting Facts &amp; Checked Sources
              </div>

              {deepDive.evidenceNotes && deepDive.evidenceNotes.length > 0 && (
                <ul className="space-y-1.5 text-xs text-stone-300 list-disc pl-4">
                  {deepDive.evidenceNotes.map((note, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {note}
                    </li>
                  ))}
                </ul>
              )}

              {deepDive.corroboratingSources && deepDive.corroboratingSources.length > 0 && (
                <div className="pt-2 border-t border-stone-800/80 text-[11px] font-mono text-stone-400">
                  <span className="text-stone-500">Verified across: </span>
                  <span className="text-stone-200">
                    {deepDive.corroboratingSources.join(' · ')}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 4. What to Watch Next */}
          {deepDive.watchNext && deepDive.watchNext.length > 0 && (
            <div className="bg-stone-900/60 border border-stone-800 rounded-lg p-4 space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                <span>What to Watch Next</span>
              </div>
              <ul className="space-y-1.5 text-xs text-stone-200">
                {deepDive.watchNext.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-amber-400 font-mono mt-0.5">→</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Bottom Sticky Quick Action Footer */}
        <div className="shrink-0 px-5 py-3 border-t border-stone-800 bg-stone-900/95 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center flex-wrap gap-1.5">
            {deepDive.relatedSymbols && deepDive.relatedSymbols.length > 0 ? (
              <>
                <span className="text-[11px] font-mono text-stone-400 mr-1">Related Stocks:</span>
                {deepDive.relatedSymbols.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      if (onInspectTicker) {
                        onInspectTicker(sym);
                        onClose();
                      }
                    }}
                    className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 font-mono text-xs font-semibold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{sym}</span>
                    {onInspectTicker && <ArrowUpRight className="w-3 h-3" />}
                  </button>
                ))}
              </>
            ) : (
              <span className="text-[11px] font-mono text-stone-400">NEPSE Broad Market Context</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {primarySymbol && onOpenChart && (
              <button
                type="button"
                onClick={() => {
                  onOpenChart(primarySymbol);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/50 text-sky-300 font-mono text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CandlestickChart className="w-3.5 h-3.5" />
                <span>Open {primarySymbol} Chart</span>
              </button>
            )}
            {onOpenRiskOs && (
              <button
                type="button"
                onClick={() => {
                  onOpenRiskOs();
                  onClose();
                }}
                className="px-3 py-1.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/50 text-amber-300 font-mono text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Test in Risk OS</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
