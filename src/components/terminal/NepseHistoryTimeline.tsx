import React, { useState } from 'react';
import {
  NEPSE_INDEX_HISTORY,
  NEPSE_INDEX_SERIES_5Y,
  NEPSE_INDEX_SERIES_33Y,
  NepseIndexMilestone
} from '../../data/nepseHistoryData';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Bar,
  ComposedChart
} from 'recharts';
import {
  History,
  TrendingUp,
  TrendingDown,
  Award,
  Layers,
  Calendar,
  Sparkles,
  ShieldCheck,
  Building2,
  CheckCircle2,
  ExternalLink,
  Info
} from 'lucide-react';

export const NepseHistoryTimeline: React.FC = () => {
  const [chartSpan, setChartSpan] = useState<'33Y' | '5Y'>('33Y');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | NepseIndexMilestone['category']>('ALL');
  const [selectedMilestone, setSelectedMilestone] = useState<NepseIndexMilestone>(
    NEPSE_INDEX_HISTORY.find((m) => m.eventName.includes('All-Time High')) || NEPSE_INDEX_HISTORY[0]
  );

  const filteredMilestones = NEPSE_INDEX_HISTORY.filter(
    (m) => selectedCategory === 'ALL' || m.category === selectedCategory
  );

  const chartSeries = chartSpan === '33Y' ? NEPSE_INDEX_SERIES_33Y : NEPSE_INDEX_SERIES_5Y;

  return (
    <div className="w-full bg-[#0a0c10] border border-stone-800 rounded-xl p-4 shadow-2xl space-y-5 text-stone-200 font-sans">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-stone-800">
        <div>
          <div className="flex items-center gap-2 mb-1 font-mono">
            <History className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-bold text-sky-400 uppercase tracking-wider">
              NEPSE 33-Year All-Time Benchmark History (1993 - 2026)
            </span>
          </div>
          <p className="text-xs text-stone-400">
            Comprehensive historical index timeline from base floor inception at 100 points (1993/94) to the all-time peak of 3,198.60 and current market posture (Nov 6, 2026).
          </p>
        </div>

        {/* Top Key Stats */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <div className="px-3 py-1.5 rounded bg-stone-900 border border-stone-800">
            <span className="text-stone-400 mr-2">Inception Base:</span>
            <span className="text-white font-bold">100.0 (1993/94)</span>
          </div>
          <div className="px-3 py-1.5 rounded bg-stone-900 border border-stone-800">
            <span className="text-stone-400 mr-2">All-Time High:</span>
            <span className="text-emerald-400 font-bold">3,198.60 (Aug &apos;21)</span>
          </div>
          <div className="px-3 py-1.5 rounded bg-stone-900 border border-stone-800">
            <span className="text-stone-400 mr-2">Current Index:</span>
            <span className="text-sky-400 font-bold">2,748.25</span>
          </div>
        </div>
      </div>

      {/* 33-Year & 5-Year Benchmark Area Chart */}
      <div className="p-4 bg-stone-950/90 border border-stone-800 rounded-lg space-y-2 font-mono">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-800/80 text-xs">
          <span className="font-bold text-white flex items-center gap-2 font-sans">
            <TrendingUp className="w-4 h-4 text-sky-400" />
            <span>NEPSE Index Benchmark &amp; Daily Turnover ({chartSpan === '33Y' ? '33-Year All-Time: 1993 - 2026' : '5-Year Cycle: 2021 - 2026'})</span>
          </span>

          <div className="flex items-center gap-1 p-0.5 bg-stone-900 rounded border border-stone-800">
            <button
              onClick={() => setChartSpan('33Y')}
              className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all ${
                chartSpan === '33Y' ? 'bg-sky-500 text-black' : 'text-stone-400 hover:text-white'
              }`}
            >
              33-Yr All-Time (1993-2026)
            </button>
            <button
              onClick={() => setChartSpan('5Y')}
              className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all ${
                chartSpan === '5Y' ? 'bg-sky-500 text-black' : 'text-stone-400 hover:text-white'
              }`}
            >
              5-Yr Recent (2021-2026)
            </button>
          </div>
        </div>

        <div className="w-full h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartSeries} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="indexGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284c7" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#0284c7" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" stroke="#78716c" fontSize={11} fontFamily="monospace" />
              <YAxis yAxisId="left" domain={[0, 3500]} stroke="#78716c" fontSize={11} fontFamily="monospace" />
              <YAxis yAxisId="right" orientation="right" domain={[0, 30]} stroke="#10b981" fontSize={10} fontFamily="monospace" unit="A" />
              <Tooltip
                contentStyle={{ backgroundColor: '#0c0e12', borderColor: '#27272a', borderRadius: '8px', fontSize: '12px' }}
                formatter={(val: any, name: string) => [
                  name === 'index' ? `${val} Points` : `रू ${val} Arba`,
                  name === 'index' ? 'NEPSE Index' : 'Turnover'
                ]}
              />
              <Area yAxisId="left" type="monotone" dataKey="index" stroke="#38bdf8" strokeWidth={2} fillOpacity={1} fill="url(#indexGradient)" />
              <Bar yAxisId="right" dataKey="volumeArba" fill="#10b981" opacity={0.3} radius={[2, 2, 0, 0]} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Historical Milestones Timeline Grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
          <span className="font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-amber-400" />
            <span>32-Year Structural &amp; Market Milestones</span>
          </span>

          {/* Category Filter */}
          <div className="flex items-center gap-1 p-1 bg-stone-900 rounded border border-stone-800">
            {(['ALL', 'BULL_PEAK', 'BEAR_TROUGH', 'INFRASTRUCTURE', 'REGULATORY'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase transition-colors ${
                  selectedCategory === cat ? 'bg-amber-500 text-black' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                {cat === 'BULL_PEAK' ? 'Bull Peaks' : cat === 'BEAR_TROUGH' ? 'Bears' : cat === 'INFRASTRUCTURE' ? 'Tech/Infra' : cat === 'REGULATORY' ? 'Policy' : 'All'}
              </button>
            ))}
          </div>
        </div>

        {/* Milestone Cards Horizontal Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredMilestones.map((m) => {
            const isSelected = selectedMilestone.year === m.year;
            return (
              <div
                key={m.year}
                onClick={() => setSelectedMilestone(m)}
                className={`p-3.5 rounded-lg border cursor-pointer transition-all space-y-2 font-mono ${
                  isSelected
                    ? 'bg-amber-950/20 border-amber-500/60 shadow-lg scale-[1.01]'
                    : 'bg-stone-950/80 border-stone-800 hover:border-stone-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-amber-300 font-bold text-xs">
                    {m.year}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                      m.category === 'BULL_PEAK'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : m.category === 'BEAR_TROUGH'
                        ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                        : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                    }`}
                  >
                    {m.category.replace('_', ' ')}
                  </span>
                </div>

                <h4 className="font-bold text-white text-xs font-sans">{m.eventName}</h4>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-stone-800/80">
                  <span className="text-stone-400">Index Level:</span>
                  <span className="font-bold text-sky-400">{m.indexLevel} Points</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Milestone Dossier Inspector */}
      {selectedMilestone && (
        <div className="p-4 bg-stone-950 border border-amber-500/40 rounded-lg space-y-2 font-sans animate-in fade-in">
          <div className="flex items-center justify-between pb-2 border-b border-stone-800 font-mono">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              <h3 className="font-bold text-white text-sm">
                {selectedMilestone.year} - {selectedMilestone.eventName}
              </h3>
            </div>
            <span className="text-xs text-stone-400">Date: {selectedMilestone.date}</span>
          </div>

          <p className="text-xs text-stone-300 leading-relaxed font-sans">{selectedMilestone.description}</p>

          <div className="flex items-center justify-between text-xs font-mono pt-2 border-t border-stone-800/80 text-stone-400">
            <span>Historical Milestone Classification: {selectedMilestone.category}</span>
            <span className="text-emerald-400 font-bold">Benchmark Impact Verified</span>
          </div>
        </div>
      )}
    </div>
  );
};
