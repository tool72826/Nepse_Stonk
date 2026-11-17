import React from 'react';
import { Layers, Sparkles, Building2, Eye, X } from 'lucide-react';
import { useEscapeToClose } from './hooks/useOverlayDismiss';

interface Props {
  onClose: () => void;
  onExplore: () => void;
}

export function LandingView({ onClose, onExplore }: Props) {
  useEscapeToClose(true, onClose);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto no-scrollbar"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl bg-stone-950 border border-stone-800 rounded-2xl p-6 sm:p-8 shadow-2xl text-stone-100 my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close XR guide"
          className="sticky top-0 float-right p-2 rounded-lg bg-stone-900 border border-stone-800 text-stone-300 hover:text-white hover:bg-stone-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-400 text-xs font-mono font-bold uppercase mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>NEPSE 3D Spatial Financial Floor</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold font-display tracking-tight text-white mb-3">
            Nepse Stonk <span className="text-sky-400">XR Blocks</span>
          </h1>
          <p className="text-stone-300 text-sm sm:text-base leading-relaxed">
            An immersive 3D Extended Reality (XR) financial workspace visualizing all major sectors
            and equities on the Nepal Stock Exchange (NEPSE) with autonomous AI research agents.
          </p>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          <div className="bg-stone-900/60 border border-stone-800/80 rounded-xl p-4 flex flex-col gap-2">
            <div className="w-9 h-9 rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-400 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-white text-base">Spatial 3D XR Market Blocks</h3>
            <p className="text-xs text-stone-400 leading-relaxed">
              Explore equities as tactile 3D physical blocks scaled by Market Cap, Daily Turnover, or
              Price Action across Sector City, 3D Treemap, and Amphitheater layouts.
            </p>
          </div>

          <div className="bg-stone-900/60 border border-stone-800/80 rounded-xl p-4 flex flex-col gap-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-white text-base">10 NEPSE Market Sectors</h3>
            <p className="text-xs text-stone-400 leading-relaxed">
              Commercial Banks (NABIL, NICA, GBIME), Hydropower (CHCL, UPPER), Manufacturing (HDL,
              SHIVM, UNL), Insurance, and Microfinance with authentic NPR (रू) metrics.
            </p>
          </div>

          <div className="bg-stone-900/60 border border-stone-800/80 rounded-xl p-4 flex flex-col gap-2">
            <div className="w-9 h-9 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-white text-base">Autonomous AI Financial Agent</h3>
            <p className="text-xs text-stone-400 leading-relaxed">
              Deep reasoning timeline searching filings, company disclosures, and macroeconomic
              reports to synthesize conviction scores and quantitative charts.
            </p>
          </div>

          <div className="bg-stone-900/60 border border-stone-800/80 rounded-xl p-4 flex flex-col gap-2">
            <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <Eye className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-white text-base">WebXR Stereoscopic 3D</h3>
            <p className="text-xs text-stone-400 leading-relaxed">
              Switch into stereoscopic dual-camera mode for VR headsets or mobile spatial viewers
              with procedural Web Audio tactile feedback.
            </p>
          </div>
        </div>

        {/* CTA */}
        <div className="flex items-center justify-between border-t border-stone-800/80 pt-5">
          <div className="text-xs font-mono text-stone-400">
            Navigation: Drag to Orbit | Scroll to Zoom | Click Block to Inspect
          </div>
          <button
            onClick={onExplore}
            className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-semibold text-sm transition-all shadow-lg shadow-sky-500/20 active:scale-95"
          >
            Enter 3D Floor
          </button>
        </div>
      </div>
    </div>
  );
}
