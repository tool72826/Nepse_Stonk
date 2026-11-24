import React, { useMemo, useState } from 'react';
import {
  Network,
  Send,
  Sparkles,
  RefreshCw,
  ArrowUpRight,
  AlertTriangle
} from 'lucide-react';
import type {
  ContagionGraphPayload,
  ContagionNode,
  IntelligenceBrainQueryResponse
} from '../../types/intelligenceCore';

interface Props {
  graph: ContagionGraphPayload | null;
  isLoadingGraph: boolean;
  graphError: string | null;
  focusSymbol: string;
  onChangeFocusSymbol: (sym: string) => void;
  onReloadGraph: () => void;
  brainResult: IntelligenceBrainQueryResponse | null;
  isLoadingBrain: boolean;
  brainError: string | null;
  onAskBrain: (query: string) => void;
  onInspectTicker: (symbol: string) => void;
  onOpenBroker: (brokerNo: number) => void;
}

const CURATED_PROMPTS = [
  'Analyze top contagion pathways if NRB tightens CD ratio liquidity by 200 bps across my holdings.',
  'Which holdings share hidden cross-sector correlation or concentrated alpha-broker activity?',
  'Summarize top empirical calibrated signal edges and tail risk hedges for my current portfolio.'
];

const NODE_COLORS: Record<ContagionNode['nodeType'], { fill: string; stroke: string; text: string }> = {
  PORTFOLIO: { fill: '#0c4a6e', stroke: '#38bdf8', text: '#e0f2fe' },
  SECTOR: { fill: '#1c1917', stroke: '#a8a29e', text: '#f5f5f4' },
  STOCK: { fill: '#064e3b', stroke: '#34d399', text: '#d1fae5' },
  PERSON: { fill: '#451a03', stroke: '#fbbf24', text: '#fef3c7' },
  BROKER: { fill: '#312e81', stroke: '#818cf8', text: '#e0e7ff' },
  MACRO: { fill: '#4c0519', stroke: '#fb7185', text: '#ffe4e6' }
};

export const ContagionBrainPanel: React.FC<Props> = ({
  graph,
  isLoadingGraph,
  graphError,
  focusSymbol,
  onChangeFocusSymbol,
  onReloadGraph,
  brainResult,
  isLoadingBrain,
  brainError,
  onAskBrain,
  onInspectTicker,
  onOpenBroker
}) => {
  const [question, setQuestion] = useState(CURATED_PROMPTS[0]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const layout = useMemo(() => {
    if (!graph || graph.nodes.length === 0) return null;

    const width = 820;
    const height = 430;
    const columns: ContagionNode['nodeType'][] = [
      'PORTFOLIO',
      'SECTOR',
      'STOCK',
      'PERSON',
      'BROKER',
      'MACRO'
    ];
    const xMap: Record<ContagionNode['nodeType'], number> = {
      PORTFOLIO: 75,
      SECTOR: 215,
      STOCK: 380,
      PERSON: 535,
      BROKER: 660,
      MACRO: 755
    };

    const grouped = new Map<ContagionNode['nodeType'], ContagionNode[]>();
    for (const c of columns) grouped.set(c, []);
    for (const node of graph.nodes) {
      const list = grouped.get(node.nodeType) || [];
      list.push(node);
      grouped.set(node.nodeType, list);
    }

    const posMap = new Map<string, { x: number; y: number; node: ContagionNode }>();
    for (const col of columns) {
      const nodes = grouped.get(col) || [];
      const count = nodes.length;
      if (count === 0) continue;
      const topPad = 48;
      const bottomPad = 32;
      const usableH = height - topPad - bottomPad;
      nodes.forEach((node, idx) => {
        const y =
          count === 1 ? topPad + usableH / 2 : topPad + (usableH * idx) / (count - 1);
        posMap.set(node.id, { x: xMap[col], y, node });
      });
    }

    return { width, height, posMap, columns, xMap };
  }, [graph]);

  const activeNode = useMemo(() => {
    if (!graph || !selectedNodeId) return null;
    return graph.nodes.find((n) => n.id === selectedNodeId) || null;
  }, [graph, selectedNodeId]);

  const handleNodeAction = (node: ContagionNode) => {
    setSelectedNodeId(node.id);
    if (node.nodeType === 'STOCK') {
      const sym = node.id.replace(/^STOCK:/, '').trim();
      onChangeFocusSymbol(sym);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 7 Cols: NEPSE Contagion Knowledge Graph */}
        <div className="xl:col-span-7 bg-stone-900/70 border border-stone-800 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-800">
            <div className="flex items-center gap-2">
              <Network className="w-4 h-4 text-sky-400" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  NEPSE Portfolio Contagion &amp; Interlock Network
                </h2>
                <p className="text-xs text-stone-400">
                  Portfolio → Sectors → Holdings ↔ Director Interlocks ↔ Alpha Brokers ↔ NRB Macro Channels
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {focusSymbol && (
                <button
                  type="button"
                  onClick={() => onChangeFocusSymbol('')}
                  className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-[11px] font-mono text-stone-200 cursor-pointer"
                >
                  Clear Focus ({focusSymbol})
                </button>
              )}
              <button
                type="button"
                onClick={onReloadGraph}
                disabled={isLoadingGraph}
                className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-xs font-mono text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingGraph ? 'animate-spin' : ''}`} />
                <span>Rebuild Graph</span>
              </button>
            </div>
          </div>

          {graphError && (
            <div className="p-3 rounded bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-400">
              {graphError}
            </div>
          )}

          {layout ? (
            <div className="w-full overflow-x-auto bg-stone-950/75 border border-stone-800/80 rounded-md p-2">
              <svg
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                className="w-full min-w-[640px] h-[390px] select-none"
              >
                {/* Layer Headers */}
                {(['PORTFOLIO', 'SECTOR', 'STOCK', 'PERSON', 'BROKER', 'MACRO'] as const).map((col) => (
                  <text
                    key={col}
                    x={layout.xMap[col]}
                    y={20}
                    textAnchor="middle"
                    fill="#78716c"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {col}
                  </text>
                ))}

                {/* Edges */}
                {graph?.edges.map((edge, idx) => {
                  const s = layout.posMap.get(edge.source);
                  const t = layout.posMap.get(edge.target);
                  if (!s || !t) return null;
                  const isHighlighted =
                    !selectedNodeId || edge.source === selectedNodeId || edge.target === selectedNodeId;
                  const strokeColor =
                    edge.edgeType === 'CORRELATION'
                      ? '#fbbf24'
                      : edge.edgeType === 'DIRECTOR_INTERLOCK'
                      ? '#f59e0b'
                      : edge.edgeType === 'BROKER_SYNDICATE'
                      ? '#818cf8'
                      : edge.edgeType === 'MACRO_CHANNEL'
                      ? '#fb7185'
                      : '#38bdf8';
                  return (
                    <line
                      key={`${edge.source}-${edge.target}-${idx}`}
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke={strokeColor}
                      strokeWidth={Math.max(1, edge.strength * 2.2)}
                      strokeOpacity={isHighlighted ? 0.65 : 0.14}
                      strokeDasharray={edge.edgeType === 'CORRELATION' ? '4 3' : undefined}
                    />
                  );
                })}

                {/* Nodes */}
                {Array.from(layout.posMap.values()).map(({ x, y, node }) => {
                  const style = NODE_COLORS[node.nodeType];
                  const selected = selectedNodeId === node.id;
                  const r = node.nodeType === 'PORTFOLIO' ? 19 : node.nodeType === 'STOCK' ? 15 : 12;
                  const shortLabel =
                    node.label.length > 16 ? `${node.label.slice(0, 15)}…` : node.label;
                  return (
                    <g
                      key={node.id}
                      onClick={() => handleNodeAction(node)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={x}
                        cy={y}
                        r={r}
                        fill={style.fill}
                        stroke={selected ? '#ffffff' : style.stroke}
                        strokeWidth={selected ? 2.5 : 1.5}
                      />
                      <text
                        x={x}
                        y={y + r + 12}
                        textAnchor="middle"
                        fill={style.text}
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <div className="p-8 text-center font-mono text-xs text-stone-400">
              {isLoadingGraph ? 'Constructing entity interlock network...' : 'No contagion nodes loaded.'}
            </div>
          )}

          {/* Selected Node Inspector Strip */}
          {activeNode && (
            <div className="bg-stone-950/75 border border-stone-800 rounded-md p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-mono font-semibold text-white">
                  {activeNode.nodeType} · {activeNode.label}
                </div>
                <div className="text-[11px] text-stone-400">{activeNode.subtitle}</div>
              </div>
              {activeNode.nodeType === 'STOCK' && (
                <button
                  type="button"
                  onClick={() => onInspectTicker(activeNode.id.replace(/^STOCK:/, ''))}
                  className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-mono text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Inspect Stock</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
              {activeNode.nodeType === 'BROKER' && (
                <button
                  type="button"
                  onClick={() => {
                    const num = Number(activeNode.id.replace(/^BROKER:/, ''));
                    if (Number.isFinite(num) && num > 0) onOpenBroker(num);
                  }}
                  className="px-2.5 py-1 rounded bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 font-mono text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>View Floorsheet</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Key Contagion Pathways */}
          {graph && graph.keyContagionPathways.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-xs font-semibold text-stone-200 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span>Identified Contagion Channels</span>
              </div>
              <div className="divide-y divide-stone-800/70 bg-stone-950/50 border border-stone-800/80 rounded-md">
                {graph.keyContagionPathways.map((pathway, i) => (
                  <div key={`${pathway.title}-${i}`} className="p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-stone-100">{pathway.title}</span>
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          pathway.severity === 'HIGH'
                            ? 'text-rose-400'
                            : pathway.severity === 'MODERATE'
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }`}
                      >
                        {pathway.severity}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-sky-300">
                      {pathway.chain.join(' → ')}
                    </div>
                    <p className="text-[11px] text-stone-400">{pathway.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right 5 Cols: Grounded Intelligence Brain Desk */}
        <div className="xl:col-span-5 bg-stone-900/70 border border-stone-800 rounded-lg p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="pb-2 border-b border-stone-800 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  NEPSE Intelligence Brain Desk
                </h2>
                <p className="text-xs text-stone-400">
                  Grounded portfolio, calibration ledger &amp; macro scenario reasoning
                </p>
              </div>
            </div>

            {/* Quick Institutional Prompts */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono text-stone-400">Quick Queries</div>
              <div className="space-y-1">
                {CURATED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      setQuestion(prompt);
                      onAskBrain(prompt);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded bg-stone-950/70 hover:bg-stone-800/80 border border-stone-800/80 text-[11px] text-stone-300 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            {/* Query Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (question.trim()) onAskBrain(question.trim());
              }}
              className="space-y-2"
            >
              <textarea
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about portfolio tail risk, NRB policy transmission, broker concentration, or calibration regime shifts..."
                className="w-full bg-stone-950 border border-stone-800 focus:border-sky-500 rounded-md p-2.5 text-xs text-white placeholder-stone-500 outline-none resize-none"
              />
              <button
                type="submit"
                disabled={isLoadingBrain || !question.trim()}
                className="w-full py-2 px-3 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-black font-mono font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isLoadingBrain ? 'Synthesizing Telemetry...' : 'Run Intelligence Analysis'}</span>
              </button>
            </form>

            {brainError && (
              <div className="p-3 rounded bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-400">
                {brainError}
              </div>
            )}

            {/* Structured Synthesis Output */}
            {brainResult && (
              <div className="space-y-3 pt-2 border-t border-stone-800 text-xs">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-sky-300 font-semibold">{brainResult.regimeContext}</span>
                  <span className="text-emerald-400 tabular-nums">
                    Confidence {brainResult.confidenceScore}/100
                  </span>
                </div>

                <p className="text-stone-200 leading-relaxed">{brainResult.summary}</p>

                <div className="text-[11px] font-mono text-stone-400 bg-stone-950/60 border border-stone-800/80 rounded p-2.5">
                  {brainResult.calibrationNote}
                </div>

                {brainResult.contagionFindings.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="font-mono text-[11px] text-stone-400">Contagion Evidence</div>
                    {brainResult.contagionFindings.map((f, i) => (
                      <div key={i} className="bg-stone-950/60 border border-stone-800/80 rounded p-2 space-y-0.5">
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="font-semibold text-stone-100">{f.pathway}</span>
                          <span
                            className={
                              f.severity === 'HIGH'
                                ? 'text-rose-400'
                                : f.severity === 'MODERATE'
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }
                          >
                            {f.severity}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-400">{f.evidence}</div>
                      </div>
                    ))}
                  </div>
                )}

                {brainResult.riskRecommendations.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-mono text-[11px] text-stone-400">Actionable Controls</div>
                    <ul className="space-y-1 text-[11px] text-stone-300 list-disc pl-4">
                      {brainResult.riskRecommendations.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {brainResult.referencedSymbols.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-mono text-stone-500">Tickers:</span>
                    {brainResult.referencedSymbols.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => onInspectTicker(sym)}
                        className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 font-mono text-[11px] text-sky-300 cursor-pointer"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
