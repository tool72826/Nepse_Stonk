import React, { useState, useEffect } from 'react';
import {
  Layers,
  BarChart3,
  Compass,
  Sliders,
  Glasses,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Maximize2,
  RotateCw,
  Sparkles,
  Grid3X3,
  Building,
  CircleDot,
  Flame
} from 'lucide-react';
import { LayoutMode, MetricMode } from './layoutCalculator';
import { NEPSE_SECTORS } from '../../data/nepseData';
import { spatialAudio } from '../../utils/spatialAudio';

interface DockProps {
  layoutMode: LayoutMode;
  setLayoutMode: (m: LayoutMode) => void;
  metricMode: MetricMode;
  setMetricMode: (m: MetricMode) => void;
  selectedSector: string | null;
  setSelectedSector: (s: string | null) => void;
  explodedView: number;
  setExplodedView: (v: number) => void;
  cameraPreset: 'iso' | 'top' | 'eye' | 'drone';
  setCameraPreset: (p: 'iso' | 'top' | 'eye' | 'drone') => void;
  onTriggerCameraPreset?: () => void;
  autoRotate: boolean;
  setAutoRotate: (r: boolean) => void;
  xrStereoMode: boolean;
  setXrStereoMode: (x: boolean) => void;
  visualTheme: 'cyber' | 'himalayan';
  setVisualTheme: (t: 'cyber' | 'himalayan') => void;
  volatilityHeatmapOverlay?: boolean;
  onToggleVolatilityHeatmap?: () => void;
}

export const BottomControlDock: React.FC<DockProps> = ({
  layoutMode,
  setLayoutMode,
  metricMode,
  setMetricMode,
  selectedSector,
  setSelectedSector,
  explodedView,
  setExplodedView,
  cameraPreset,
  setCameraPreset,
  onTriggerCameraPreset,
  autoRotate,
  setAutoRotate,
  xrStereoMode,
  setXrStereoMode,
  visualTheme,
  setVisualTheme,
  volatilityHeatmapOverlay = false,
  onToggleVolatilityHeatmap,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<'layout' | 'metrics' | 'sectors' | 'camera'>('layout');
  const [audioEnabled, setAudioEnabled] = useState(true);

  // Keyboard shortcut 'H' to toggle dock
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          setCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const toggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    spatialAudio.enabled = next;
    if (next) spatialAudio.playTick();
  };

  const selectCamera = (preset: 'iso' | 'top' | 'eye' | 'drone') => {
    setCameraPreset(preset);
    if (onTriggerCameraPreset) onTriggerCameraPreset();
    spatialAudio.playTransition();
  };

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-30 transition-all duration-300 ease-out select-none flex flex-col items-center pointer-events-auto ${
        collapsed ? 'bottom-2' : 'bottom-5'
      }`}
      style={{ width: 'min(940px, 94vw)' }}
    >
      {/* Collapsible Zen/Cinema Mode Toggle */}
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        className="px-4 py-1 mb-1.5 rounded-full bg-stone-900/90 hover:bg-stone-800 text-stone-300 hover:text-white border border-stone-700/80 text-xs font-mono tracking-wider flex items-center gap-1.5 shadow-lg backdrop-blur-md transition-all active:scale-95 cursor-pointer"
        title="Toggle HUD (Shortcut: H)"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-sky-400" />
            <span>Show XR Controls [H]</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
            <span>Hide Controls [H]</span>
          </>
        )}
      </button>

      {/* Main Dock Container */}
      {!collapsed && (
        <div className="w-full bg-stone-950/95 border border-stone-800 rounded-2xl shadow-2xl p-3.5 backdrop-blur-md flex flex-col gap-3">
          {/* Top Tab Bar & Global Quick Switches */}
          <div className="flex items-center justify-between border-b border-stone-800/80 pb-2.5">
            {/* Tabs */}
            <div className="flex items-center gap-1 bg-stone-900/80 p-1 rounded-xl border border-stone-800">
              <button
                onClick={() => {
                  setActiveTab('layout');
                  spatialAudio.playTick();
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === 'layout'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>3D Layout</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('metrics');
                  spatialAudio.playTick();
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === 'metrics'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Block Scale</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('sectors');
                  spatialAudio.playTick();
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === 'sectors'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Building className="w-3.5 h-3.5" />
                <span>Sectors {selectedSector ? `(${selectedSector.slice(0, 6)}...)` : '(All)'}</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('camera');
                  spatialAudio.playTick();
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === 'camera'
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Camera & XR</span>
              </button>
            </div>

            {/* Quick Actions (Audio, Theme, XR Mode, Volatility Heatmap) */}
            <div className="flex items-center gap-2">
              {onToggleVolatilityHeatmap && (
                <button
                  onClick={() => {
                    onToggleVolatilityHeatmap();
                    spatialAudio.playTick();
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-medium border flex items-center gap-1.5 transition-all ${
                    volatilityHeatmapOverlay
                      ? 'bg-rose-500 text-black border-rose-400 shadow-md font-bold'
                      : 'bg-stone-900 text-stone-300 hover:text-white border-stone-800'
                  }`}
                  title="Toggle 3D Volatility Heatmap Overlay"
                >
                  <Flame className={`w-3.5 h-3.5 ${volatilityHeatmapOverlay ? 'text-black' : 'text-rose-400'}`} />
                  <span>{volatilityHeatmapOverlay ? 'Vol Heatmap ON' : '3D Volatility'}</span>
                </button>
              )}

              <button
                onClick={() => {
                  setXrStereoMode(!xrStereoMode);
                  spatialAudio.playTransition();
                }}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-medium border flex items-center gap-1.5 transition-all ${
                  xrStereoMode
                    ? 'bg-sky-500 text-black border-sky-400 shadow-md font-bold'
                    : 'bg-stone-900 text-stone-300 hover:text-white border-stone-800'
                }`}
                title="Toggle WebXR Stereoscopic 3D"
              >
                <Glasses className="w-3.5 h-3.5" />
                <span>{xrStereoMode ? 'XR Stereo ON' : 'XR Mode'}</span>
              </button>

              <button
                onClick={toggleAudio}
                className="p-1.5 rounded-lg bg-stone-900 border border-stone-800 text-stone-400 hover:text-stone-200 transition-colors"
                title={audioEnabled ? 'Mute Spatial Audio' : 'Enable Spatial Audio'}
              >
                {audioEnabled ? <Volume2 className="w-4 h-4 text-sky-400" /> : <VolumeX className="w-4 h-4 text-stone-500" />}
              </button>
            </div>
          </div>

          {/* Tab 1: Layout & Exploded View */}
          {activeTab === 'layout' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-8 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono text-stone-400 uppercase tracking-wider mr-1">Layout:</span>
                <button
                  onClick={() => {
                    setLayoutMode('sector_city');
                    spatialAudio.playTransition();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-1.5 ${
                    layoutMode === 'sector_city'
                      ? 'bg-sky-600 text-white border-sky-400 font-semibold shadow-sm'
                      : 'bg-stone-900/90 text-stone-300 border-stone-800 hover:bg-stone-800'
                  }`}
                >
                  <Building className="w-3.5 h-3.5" />
                  <span>Sector City</span>
                </button>

                <button
                  onClick={() => {
                    setLayoutMode('treemap');
                    spatialAudio.playTransition();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-1.5 ${
                    layoutMode === 'treemap'
                      ? 'bg-sky-600 text-white border-sky-400 font-semibold shadow-sm'
                      : 'bg-stone-900/90 text-stone-300 border-stone-800 hover:bg-stone-800'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>3D Treemap</span>
                </button>

                <button
                  onClick={() => {
                    setLayoutMode('amphitheater');
                    spatialAudio.playTransition();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-1.5 ${
                    layoutMode === 'amphitheater'
                      ? 'bg-sky-600 text-white border-sky-400 font-semibold shadow-sm'
                      : 'bg-stone-900/90 text-stone-300 border-stone-800 hover:bg-stone-800'
                  }`}
                >
                  <CircleDot className="w-3.5 h-3.5" />
                  <span>Amphitheater</span>
                </button>

                <button
                  onClick={() => {
                    setLayoutMode('matrix');
                    spatialAudio.playTransition();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-1.5 ${
                    layoutMode === 'matrix'
                      ? 'bg-sky-600 text-white border-sky-400 font-semibold shadow-sm'
                      : 'bg-stone-900/90 text-stone-300 border-stone-800 hover:bg-stone-800'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Matrix Grid</span>
                </button>

                <button
                  onClick={() => {
                    setLayoutMode('factor_space');
                    spatialAudio.playTransition();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-1.5 ${
                    layoutMode === 'factor_space'
                      ? 'bg-cyan-600 text-white border-cyan-400 font-semibold shadow-sm'
                      : 'bg-stone-900/90 text-cyan-300 border-stone-800 hover:bg-stone-800'
                  }`}
                  title="3D Spatial Factor Risk Space: Cap (X) vs Volatility (Y) vs Smart Money (Z)"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Factor Space</span>
                </button>
              </div>

              {/* Exploded Slider */}
              <div className="md:col-span-4 flex items-center gap-2 bg-stone-900/60 p-2 rounded-xl border border-stone-800">
                <Sliders className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span className="text-[11px] font-mono text-stone-300 shrink-0">Explode:</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={explodedView}
                  onChange={(e) => setExplodedView(parseFloat(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer h-1.5 bg-stone-800 rounded-lg"
                />
                <span className="text-[11px] font-mono text-stone-400 w-8 text-right">
                  {Math.round(explodedView * 100)}%
                </span>
              </div>
            </div>
          )}

          {/* Tab 2: Sizing Metrics */}
          {activeTab === 'metrics' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono text-stone-400 uppercase tracking-wider mr-2">
                Scale Height By:
              </span>
              <button
                onClick={() => {
                  setMetricMode('market_cap');
                  spatialAudio.playTransition();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  metricMode === 'market_cap'
                    ? 'bg-emerald-600 text-white border-emerald-400 font-semibold'
                    : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-800'
                }`}
              >
                Market Cap (सम्पत्ति)
              </button>

              <button
                onClick={() => {
                  setMetricMode('turnover');
                  spatialAudio.playTransition();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  metricMode === 'turnover'
                    ? 'bg-emerald-600 text-white border-emerald-400 font-semibold'
                    : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-800'
                }`}
              >
                Daily Turnover (कारोबार)
              </button>

              <button
                onClick={() => {
                  setMetricMode('volume');
                  spatialAudio.playTransition();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  metricMode === 'volume'
                    ? 'bg-emerald-600 text-white border-emerald-400 font-semibold'
                    : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-800'
                }`}
              >
                Volume (कित्ता)
              </button>

              <button
                onClick={() => {
                  setMetricMode('change_percent');
                  spatialAudio.playTransition();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  metricMode === 'change_percent'
                    ? 'bg-emerald-600 text-white border-emerald-400 font-semibold'
                    : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-800'
                }`}
              >
                1D Change % (नाफा/घाटा)
              </button>
            </div>
          )}

          {/* Tab 3: Sector Filters */}
          {activeTab === 'sectors' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => {
                  setSelectedSector(null);
                  spatialAudio.playTick();
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-all ${
                  selectedSector === null
                    ? 'bg-white text-black border-white font-bold'
                    : 'bg-stone-900 text-stone-400 border-stone-800 hover:text-stone-200'
                }`}
              >
                All Sectors
              </button>
              {Object.values(NEPSE_SECTORS).map((meta) => {
                const isSelected = selectedSector === meta.name;
                return (
                  <button
                    key={meta.name}
                    onClick={() => {
                      setSelectedSector(isSelected ? null : meta.name);
                      spatialAudio.playTick();
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'text-white border-white font-bold'
                        : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-850'
                    }`}
                    style={{
                      backgroundColor: isSelected ? meta.color : undefined,
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{meta.shortName}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Tab 4: Camera Views & Theme */}
          {activeTab === 'camera' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-stone-400 uppercase tracking-wider mr-1">
                  Camera:
                </span>
                <button
                  type="button"
                  onClick={() => selectCamera('iso')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-all ${
                    cameraPreset === 'iso'
                      ? 'bg-purple-600 text-white border-purple-400 font-semibold'
                      : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-800'
                  }`}
                >
                  Isometric
                </button>
                <button
                  type="button"
                  onClick={() => selectCamera('top')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-all ${
                    cameraPreset === 'top'
                      ? 'bg-purple-600 text-white border-purple-400 font-semibold'
                      : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-800'
                  }`}
                >
                  Top-Down
                </button>
                <button
                  type="button"
                  onClick={() => selectCamera('eye')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-all ${
                    cameraPreset === 'eye'
                      ? 'bg-purple-600 text-white border-purple-400 font-semibold'
                      : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-800'
                  }`}
                >
                  Eye-Level
                </button>
                <button
                  type="button"
                  onClick={() => selectCamera('drone')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-all ${
                    cameraPreset === 'drone'
                      ? 'bg-purple-600 text-white border-purple-400 font-semibold'
                      : 'bg-stone-900 text-stone-300 border-stone-800 hover:bg-stone-800'
                  }`}
                >
                  Drone View
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAutoRotate(!autoRotate);
                    spatialAudio.playTick();
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all cursor-pointer ${
                    autoRotate
                      ? 'bg-purple-500/30 text-purple-200 border-purple-400'
                      : 'bg-stone-900 text-stone-400 border-stone-800 hover:text-white'
                  }`}
                >
                  <RotateCw className={`w-3.5 h-3.5 ${autoRotate ? 'animate-spin' : ''}`} />
                  <span>Auto-Orbit</span>
                </button>
              </div>

              {/* Theme Selector */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-stone-400 uppercase tracking-wider">Style:</span>
                <button
                  type="button"
                  onClick={() => {
                    setVisualTheme('cyber');
                    spatialAudio.playTick();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs border cursor-pointer transition-all ${
                    visualTheme === 'cyber'
                      ? 'bg-sky-500/30 text-sky-300 border-sky-400 font-semibold'
                      : 'bg-stone-900 text-stone-400 border-stone-800 hover:text-white'
                  }`}
                >
                  Cyber XR
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVisualTheme('himalayan');
                    spatialAudio.playTick();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs border cursor-pointer transition-all ${
                    visualTheme === 'himalayan'
                      ? 'bg-sky-500/30 text-sky-300 border-sky-400 font-semibold'
                      : 'bg-stone-900 text-stone-400 border-stone-800 hover:text-white'
                  }`}
                >
                  Himalayan Slate
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
