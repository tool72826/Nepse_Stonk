import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
  EntityNode,
  RelationshipEdge,
  buildEntityNodes,
  buildRelationshipEdges,
  RELATIONSHIP_TYPES,
  RelationType,
  getDirectConnections,
  findRelationshipPath,
  RelationshipPath
} from '../../data/relationshipData';
import { useMarketSnapshot } from '../../services/marketDataService';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  Search,
  Filter,
  Layers,
  ArrowRight,
  Shield,
  Building,
  User,
  Briefcase,
  TrendingUp,
  X,
  ExternalLink,
  Grid
} from 'lucide-react';
import { spatialAudio } from '../../utils/spatialAudio';
import { NepseRelationship2DMatrix } from './NepseRelationship2DMatrix';
import { SectorCorrelationMatrix } from './SectorCorrelationMatrix';

interface Props {
  initialSelectedId?: string | null;
  onSelectStock?: (symbol: string) => void;
  onClose?: () => void;
}

interface SimNode extends EntityNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export const CentralBrainGraph: React.FC<Props> = ({
  initialSelectedId,
  onSelectStock,
  onClose
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Filter state
  const [activeTypes, setActiveTypes] = useState<Record<RelationType, boolean>>({
    bod: true,
    ownership: true,
    contract: true,
    debt_syndicate: true,
    subsidiary: true,
    auditor: true,
    broker_flow: true
  });

  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(initialSelectedId || 'stock_NABIL');
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [pathSource, setPathSource] = useState<string>('stock_NABIL');
  const [pathTarget, setPathTarget] = useState<string>('stock_UPPER');
  const [activePath, setActivePath] = useState<RelationshipPath | null>(null);
  const [viewFormat, setViewFormat] = useState<'matrix2d' | 'forceCanvas' | 'correlation'>('matrix2d');

  // Transform state (zoom & pan)
  const transformRef = useRef({ x: 0, y: 0, scale: 0.95 });
  const isDraggingRef = useRef(false);
  const dragNodeRef = useRef<SimNode | null>(null);
  const lastMouseRef = useRef({ x: 0, y: 0 });

  const { stocks } = useMarketSnapshot();
  const entityNodes = useMemo(() => buildEntityNodes(stocks), [stocks]);
  const relationshipEdges = useMemo(() => buildRelationshipEdges(stocks), [stocks]);

  // Filtered Edges & Nodes
  const filteredEdges = useMemo(() => {
    return relationshipEdges.filter((e) => activeTypes[e.type]);
  }, [relationshipEdges, activeTypes]);

  // Sim nodes initialized
  const simNodesRef = useRef<SimNode[]>([]);

  useEffect(() => {
    // Layout initial nodes in a deterministic circular distribution
    const width = 1000;
    const height = 800;
    const count = Math.max(1, entityNodes.length);

    simNodesRef.current = entityNodes.map((node, i) => {
      const angle = (i / count) * Math.PI * 2;
      const radialJitter = ((i % 5) - 2) * 14;
      const dist = 240 + (node.type === 'stock' ? 0 : node.type === 'shareholder' ? 80 : 150) + radialJitter;
      return {
        ...node,
        x: width / 2 + Math.cos(angle) * dist,
        y: height / 2 + Math.sin(angle) * dist,
        vx: 0,
        vy: 0,
        radius: node.type === 'stock' ? 24 : node.type === 'shareholder' ? 20 : node.type === 'director' ? 18 : 16
      };
    });
  }, [entityNodes]);

  // Update selected if initial prop changes
  useEffect(() => {
    if (initialSelectedId) {
      setSelectedEntityId(initialSelectedId);
    }
  }, [initialSelectedId]);

  // Force simulation loop & canvas drawing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let particleOffset = 0;

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (rect) {
        canvas.width = rect.width * window.devicePixelRatio;
        canvas.height = rect.height * window.devicePixelRatio;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      particleOffset = (particleOffset + 0.008) % 1;
      const nodes = simNodesRef.current;
      const edges = filteredEdges;
      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;
      const centerX = width / 2;
      const centerY = height / 2;

      // Physics step
      for (let i = 0; i < nodes.length; i++) {
        const n1 = nodes[i];
        if (n1 === dragNodeRef.current) continue;

        // Centering gravity
        n1.vx += (centerX - n1.x) * 0.0006;
        n1.vy += (centerY - n1.y) * 0.0006;

        // Node repulsion
        for (let j = i + 1; j < nodes.length; j++) {
          const n2 = nodes[j];
          const dx = n2.x - n1.x;
          const dy = n2.y - n1.y;
          const distSq = dx * dx + dy * dy + 1;
          const dist = Math.sqrt(distSq);
          const force = 3500 / distSq;

          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;

          n1.vx -= fx;
          n1.vy -= fy;
          n2.vx += fx;
          n2.vy += fy;
        }
      }

      // Spring attraction along edges
      for (const edge of edges) {
        const s = nodes.find((n) => n.id === edge.source);
        const t = nodes.find((n) => n.id === edge.target);
        if (s && t) {
          const dx = t.x - s.x;
          const dy = t.y - s.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const idealDist = edge.type === 'ownership' ? 140 : edge.type === 'bod' ? 120 : 160;
          const springForce = (dist - idealDist) * 0.012;

          const fx = (dx / dist) * springForce;
          const fy = (dy / dist) * springForce;

          if (s !== dragNodeRef.current) {
            s.vx += fx;
            s.vy += fy;
          }
          if (t !== dragNodeRef.current) {
            t.vx -= fx;
            t.vy -= fy;
          }
        }
      }

      // Position update with damping
      for (const n of nodes) {
        if (n === dragNodeRef.current) continue;
        n.vx *= 0.88;
        n.vy *= 0.88;
        n.x += n.vx;
        n.y += n.vy;
      }

      // Render
      ctx.save();
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      ctx.clearRect(0, 0, width, height);

      // Apply transform
      const { x: tx, y: ty, scale } = transformRef.current;
      ctx.translate(tx, ty);
      ctx.scale(scale, scale);

      // 1. Draw Grid Pattern
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1;
      const gridSize = 40;
      const startX = -tx / scale - 200;
      const endX = (width - tx) / scale + 200;
      const startY = -ty / scale - 200;
      const endY = (height - ty) / scale + 200;

      for (let x = Math.floor(startX / gridSize) * gridSize; x < endX; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, startY);
        ctx.lineTo(x, endY);
        ctx.stroke();
      }
      for (let y = Math.floor(startY / gridSize) * gridSize; y < endY; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(endX, y);
        ctx.stroke();
      }

      // Check highlighted elements
      const isPathActive = !!activePath;
      const pathNodeIds = isPathActive ? new Set(activePath.nodes.map((n) => n.id)) : null;
      const pathEdgeIds = isPathActive ? new Set(activePath.edges.map((e) => e.id)) : null;

      // 2. Draw Edges
      for (const edge of edges) {
        const s = nodes.find((n) => n.id === edge.source);
        const t = nodes.find((n) => n.id === edge.target);
        if (!s || !t) continue;

        const isEdgeInPath = pathEdgeIds?.has(edge.id);
        const isConnectedToSelected = selectedEntityId === s.id || selectedEntityId === t.id;
        const isHighlighted = isEdgeInPath || isConnectedToSelected;
        const isDimmed = (isPathActive && !isEdgeInPath) || (selectedEntityId && !isConnectedToSelected && !isPathActive);

        const edgeColor = RELATIONSHIP_TYPES[edge.type].color;

        ctx.strokeStyle = isHighlighted ? edgeColor : isDimmed ? 'rgba(75, 85, 99, 0.2)' : `${edgeColor}60`;
        ctx.lineWidth = isHighlighted ? 3 : 1.5;

        // Quadratic curve
        const midX = (s.x + t.x) / 2;
        const midY = (s.y + t.y) / 2;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const normX = -dy * 0.15;
        const normY = dx * 0.15;
        const cpX = midX + normX;
        const cpY = midY + normY;

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(cpX, cpY, t.x, t.y);
        ctx.stroke();

        // Animated Flow Particle on highlighted edges
        if (isHighlighted) {
          const p = particleOffset;
          // Bezier interpolation
          const px = (1 - p) * (1 - p) * s.x + 2 * (1 - p) * p * cpX + p * p * t.x;
          const py = (1 - p) * (1 - p) * s.y + 2 * (1 - p) * p * cpY + p * p * t.y;

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Edge Label (if highlighted)
        if (isHighlighted) {
          ctx.fillStyle = edgeColor;
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(edge.label, cpX, cpY);
        }
      }

      // 3. Draw Nodes
      for (const node of nodes) {
        const isSelected = selectedEntityId === node.id;
        const isHovered = hoveredEntityId === node.id;
        const isNodeInPath = pathNodeIds?.has(node.id);
        const isHighlighted = isSelected || isHovered || isNodeInPath;
        const isDimmed = (isPathActive && !isNodeInPath) || (selectedEntityId && !isSelected && !isHovered && !isPathActive);

        ctx.save();
        ctx.translate(node.x, node.y);

        const r = node.radius * (isHighlighted ? 1.2 : 1.0);

        // Node Glow for selected
        if (isSelected || isNodeInPath) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
          ctx.beginPath();
          ctx.arc(0, 0, r + 12, 0, Math.PI * 2);
          ctx.fill();
        }

        // Draw Shape according to Entity Type
        if (node.type === 'stock') {
          // Rounded Rectangle for Stock
          const w = r * 2.2;
          const h = r * 1.6;
          ctx.fillStyle = isDimmed ? '#1e293b40' : '#0f172a';
          ctx.strokeStyle = isHighlighted ? '#38bdf8' : '#334155';
          ctx.lineWidth = isHighlighted ? 2.5 : 1.5;

          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, 8);
          ctx.fill();
          ctx.stroke();

          // Ticker text
          ctx.fillStyle = isDimmed ? '#64748b' : '#ffffff';
          ctx.font = '700 13px "Big Shoulders Display", "JetBrains Mono", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.label, 0, 0);
        } else if (node.type === 'director') {
          // Hexagon for Board Member
          ctx.fillStyle = isDimmed ? '#1e293b40' : '#1c1917';
          ctx.strokeStyle = isHighlighted ? '#f59e0b' : '#78350f';
          ctx.lineWidth = isHighlighted ? 2.5 : 1.5;

          ctx.beginPath();
          for (let a = 0; a < 6; a++) {
            const angle = (a * Math.PI) / 3;
            const hx = Math.cos(angle) * r;
            const hy = Math.sin(angle) * r;
            if (a === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Icon initial
          ctx.fillStyle = isDimmed ? '#78716c' : '#fbbf24';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('BOD', 0, 0);
        } else if (node.type === 'shareholder') {
          // Shield / Diamond for Institutional Shareholder
          ctx.fillStyle = isDimmed ? '#1e293b40' : '#064e3b';
          ctx.strokeStyle = isHighlighted ? '#10b981' : '#047857';
          ctx.lineWidth = isHighlighted ? 2.5 : 1.5;

          ctx.beginPath();
          ctx.moveTo(0, -r * 1.1);
          ctx.lineTo(r * 1.1, 0);
          ctx.lineTo(0, r * 1.1);
          ctx.lineTo(-r * 1.1, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isDimmed ? '#6ee7b740' : '#ffffff';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('EQ', 0, 0);
        } else if (node.type === 'broker') {
          // Octagon for Broker Desk
          ctx.fillStyle = isDimmed ? '#1e293b40' : '#3b0764';
          ctx.strokeStyle = isHighlighted ? '#a855f7' : '#7e22ce';
          ctx.lineWidth = isHighlighted ? 2.5 : 1.5;

          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('BRK', 0, 0);
        }

        // Subtitle below node
        ctx.fillStyle = isDimmed ? '#475569' : '#cbd5e1';
        ctx.font = '500 10px "Instrument Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(node.label, 0, r + 4);

        ctx.restore();
      }

      ctx.restore();

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [filteredEdges, selectedEntityId, hoveredEntityId, activePath]);

  // Handle Mouse Events for Pan, Zoom & Dragging
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const { x: tx, y: ty, scale } = transformRef.current;
    const worldX = (mouseX - tx) / scale;
    const worldY = (mouseY - ty) / scale;

    // Check hit node
    const hitNode = simNodesRef.current.find((n) => {
      const dx = n.x - worldX;
      const dy = n.y - worldY;
      return dx * dx + dy * dy <= (n.radius + 10) * (n.radius + 10);
    });

    if (hitNode) {
      dragNodeRef.current = hitNode;
      setSelectedEntityId(hitNode.id);
      spatialAudio.playTick();
    } else {
      isDraggingRef.current = true;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (dragNodeRef.current) {
      const { x: tx, y: ty, scale } = transformRef.current;
      dragNodeRef.current.x = (mouseX - tx) / scale;
      dragNodeRef.current.y = (mouseY - ty) / scale;
      dragNodeRef.current.vx = 0;
      dragNodeRef.current.vy = 0;
    } else if (isDraggingRef.current) {
      const dx = e.clientX - lastMouseRef.current.x;
      const dy = e.clientY - lastMouseRef.current.y;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };

      transformRef.current.x += dx;
      transformRef.current.y += dy;
    } else {
      // Hover detection
      const { x: tx, y: ty, scale } = transformRef.current;
      const worldX = (mouseX - tx) / scale;
      const worldY = (mouseY - ty) / scale;

      const hit = simNodesRef.current.find((n) => {
        const dx = n.x - worldX;
        const dy = n.y - worldY;
        return dx * dx + dy * dy <= (n.radius + 10) * (n.radius + 10);
      });

      if (hit?.id !== hoveredEntityId) {
        setHoveredEntityId(hit ? hit.id : null);
        if (hit) spatialAudio.playHover();
      }
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    dragNodeRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newScale = Math.min(2.5, Math.max(0.4, transformRef.current.scale * zoomFactor));
    transformRef.current.scale = newScale;
  };

  const resetView = () => {
    transformRef.current = { x: 0, y: 0, scale: 0.95 };
    spatialAudio.playTick();
  };

  // Selected Entity Data
  const selectedDetails = useMemo(() => {
    if (!selectedEntityId) return null;
    return getDirectConnections(selectedEntityId);
  }, [selectedEntityId]);

  // Compute Path
  const handleFindPath = () => {
    if (!pathSource || !pathTarget) return;
    const path = findRelationshipPath(pathSource, pathTarget);
    setActivePath(path);
    spatialAudio.playTransition();
  };

  return (
    <div className="relative w-full h-full flex flex-col bg-stone-950 text-stone-100 overflow-hidden select-none">
      {/* Top Knowledge Graph Control Bar */}
      <div className="flex flex-wrap items-center justify-between p-3.5 bg-stone-900/80 border-b border-stone-800 backdrop-blur-md z-10 gap-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-400">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
              NEPSE Relational Knowledge Graph
            </h3>
            <p className="text-[11px] font-mono text-stone-400">
              Interactive multi-entity network mapping BOD, institutional stakes, contracts, and broker desks
            </p>
          </div>
        </div>

        {/* View Switcher: 2D Matrix vs Force Graph vs Sector Correlation Matrix */}
        <div className="flex items-center gap-1 p-1 bg-stone-950 rounded-lg border border-stone-800 text-xs">
          <button
            onClick={() => {
              setViewFormat('matrix2d');
              spatialAudio.playTick();
            }}
            className={`px-3 py-1 rounded transition-colors ${
              viewFormat === 'matrix2d'
                ? 'bg-sky-500 text-black font-bold shadow-sm'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Relational Matrix
          </button>
          <button
            onClick={() => {
              setViewFormat('forceCanvas');
              spatialAudio.playTick();
            }}
            className={`px-3 py-1 rounded transition-colors ${
              viewFormat === 'forceCanvas'
                ? 'bg-purple-500 text-black font-bold shadow-sm'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            Interactive Force Graph
          </button>
          <button
            onClick={() => {
              setViewFormat('correlation');
              spatialAudio.playTick();
            }}
            className={`px-3 py-1 rounded transition-colors flex items-center gap-1.5 ${
              viewFormat === 'correlation'
                ? 'bg-emerald-500 text-black font-bold shadow-sm'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Sector Correlation Matrix</span>
          </button>
        </div>

        {/* Filter Toggles (only for canvas) */}
        {viewFormat === 'forceCanvas' && (
          <div className="flex items-center gap-1.5 bg-stone-950 p-1 rounded-xl border border-stone-800">
            {(Object.keys(RELATIONSHIP_TYPES) as RelationType[]).map((type) => {
              const meta = RELATIONSHIP_TYPES[type];
              const isActive = activeTypes[type];
              return (
                <button
                  key={type}
                  onClick={() => {
                    setActiveTypes((prev) => ({ ...prev, [type]: !prev[type] }));
                    spatialAudio.playTick();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-medium border flex items-center gap-1.5 transition-all ${
                    isActive
                      ? 'text-white border-stone-700'
                      : 'text-stone-500 border-transparent hover:text-stone-300'
                  }`}
                  style={{
                    backgroundColor: isActive ? `${meta.color}25` : 'transparent',
                    borderColor: isActive ? meta.color : undefined
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Canvas Controls */}
        <div className="flex items-center gap-1.5">
          {viewFormat === 'forceCanvas' && (
            <>
              <button
                onClick={() => {
                  transformRef.current.scale = Math.min(2.5, transformRef.current.scale * 1.15);
                  spatialAudio.playTick();
                }}
                className="p-1.5 rounded-lg bg-stone-900 border border-stone-800 hover:bg-stone-800 text-stone-300"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  transformRef.current.scale = Math.max(0.4, transformRef.current.scale * 0.85);
                  spatialAudio.playTick();
                }}
                className="p-1.5 rounded-lg bg-stone-900 border border-stone-800 hover:bg-stone-800 text-stone-300"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                onClick={resetView}
                className="p-1.5 rounded-lg bg-stone-900 border border-stone-800 hover:bg-stone-800 text-stone-300"
                title="Reset View"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {viewFormat === 'correlation' ? (
        <div className="flex-1 w-full h-full overflow-hidden">
          <SectorCorrelationMatrix
            initialSelectedSymbol={
              selectedEntityId?.startsWith('stock_')
                ? selectedEntityId.replace('stock_', '')
                : 'NABIL'
            }
            onSelectStock={onSelectStock}
            onClose={onClose}
          />
        </div>
      ) : viewFormat === 'matrix2d' ? (
        <div className="flex-1 w-full h-full p-4 overflow-y-auto">
          <NepseRelationship2DMatrix
            initialSelectedId={selectedEntityId || 'stock_NABIL'}
            onSelectStock={onSelectStock}
            onClose={onClose}
          />
        </div>
      ) : (
        /* Main Canvas & Lateral Dossier Area */
        <div className="relative flex-1 w-full h-full overflow-hidden flex">
        {/* Graph Canvas */}
        <div className="relative flex-1 w-full h-full">
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={handleWheel}
            className="w-full h-full cursor-grab active:cursor-grabbing"
          />

          {/* Quick Legend at Bottom-Left */}
          <div className="absolute bottom-5 left-5 p-3 rounded-xl bg-stone-900/90 border border-stone-800 text-[11px] font-mono text-stone-300 space-y-1.5 backdrop-blur-md shadow-xl">
            <div className="font-bold text-white uppercase tracking-wider mb-1">Entity Types</div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-sky-500/20 border border-sky-400" />
              <span>Stock Equities (NEPSE Tickers)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-amber-500/20 border border-amber-400" />
              <span>Board of Directors (BOD)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rotate-45 bg-emerald-500/20 border border-emerald-400" />
              <span>Institutional Shareholders (CIT, EPF)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-purple-500/20 border border-purple-400" />
              <span>Broker Desks (Top 5 Accumulators)</span>
            </div>
          </div>
        </div>

        {/* Right Lateral Intelligence Dossier Panel */}
        <div className="w-96 bg-stone-950/95 border-l border-stone-800 p-5 flex flex-col justify-between overflow-y-auto no-scrollbar shadow-2xl backdrop-blur-md z-20">
          <div className="space-y-5">
            {/* Direct Relationship Path Finder */}
            <div className="bg-stone-900/80 p-3.5 rounded-xl border border-stone-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Connection Path Finder</span>
                </span>
                {activePath && (
                  <button
                    onClick={() => setActivePath(null)}
                    className="text-[10px] text-stone-400 hover:text-white"
                  >
                    Clear Path
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-stone-500 uppercase">Entity A</span>
                  <select
                    value={pathSource}
                    onChange={(e) => setPathSource(e.target.value)}
                    className="w-full bg-stone-950 border border-stone-800 rounded p-1.5 text-stone-200 mt-1 outline-none text-xs"
                  >
                    {entityNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label} ({n.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="text-[10px] text-stone-500 uppercase">Entity B</span>
                  <select
                    value={pathTarget}
                    onChange={(e) => setPathTarget(e.target.value)}
                    className="w-full bg-stone-950 border border-stone-800 rounded p-1.5 text-stone-200 mt-1 outline-none text-xs"
                  >
                    {entityNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label} ({n.type})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                onClick={handleFindPath}
                className="w-full py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs transition-all shadow-md active:scale-95"
              >
                Trace Degrees of Separation
              </button>

              {activePath && (
                <div className="p-2.5 rounded-lg bg-sky-950/40 border border-sky-800/60 text-xs text-stone-300 space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px] text-sky-400 font-bold">
                    <span>Verified Path</span>
                    <span>{activePath.degreesOfSeparation} Degrees</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-stone-300">
                    {activePath.summary}
                  </p>
                </div>
              )}
            </div>

            {/* Selected Node Dossier Card */}
            {selectedDetails ? (
              <div className="space-y-4">
                <div className="border-b border-stone-800 pb-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-stone-800 text-stone-300 font-bold">
                      {selectedDetails.node.type}
                    </span>
                    {selectedDetails.node.sector && (
                      <span className="text-xs font-mono text-sky-400">
                        {selectedDetails.node.sector}
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-bold font-display text-white">
                    {selectedDetails.node.label}
                  </h3>
                  {selectedDetails.node.sublabel && (
                    <div className="text-xs text-stone-400">
                      {selectedDetails.node.sublabel}
                    </div>
                  )}
                </div>

                <div className="text-xs text-stone-300 leading-relaxed bg-stone-900/40 p-3 rounded-lg border border-stone-800">
                  {selectedDetails.node.details}
                </div>

                {selectedDetails.node.evidenceSource && (
                  <div className="text-[11px] font-mono text-stone-400 flex items-center gap-1.5">
                    <ExternalLink className="w-3 h-3 text-sky-400" />
                    <span>Evidence: {selectedDetails.node.evidenceSource}</span>
                  </div>
                )}

                {/* Direct Connections List */}
                <div className="space-y-2">
                  <div className="text-xs font-mono font-bold uppercase tracking-wider text-stone-400">
                    Verified Connections ({selectedDetails.edges.length})
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto no-scrollbar">
                    {selectedDetails.edges.map(({ edge, neighbor }) => {
                      const meta = RELATIONSHIP_TYPES[edge.type];
                      return (
                        <div
                          key={edge.id}
                          onClick={() => {
                            setSelectedEntityId(neighbor.id);
                            spatialAudio.playTick();
                          }}
                          className="p-2.5 rounded-lg bg-stone-900 hover:bg-stone-850 border border-stone-800 hover:border-stone-700 cursor-pointer transition-colors space-y-1"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white">{neighbor.label}</span>
                            <span
                              className="text-[10px] font-mono font-semibold px-1.5 py-0.2 rounded"
                              style={{
                                color: meta.color,
                                backgroundColor: `${meta.color}20`
                              }}
                            >
                              {edge.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-400 leading-snug">
                            {edge.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {selectedDetails.node.symbol && (
                  <div className="space-y-2 pt-1">
                    <button
                      onClick={() => {
                        setViewFormat('correlation');
                        spatialAudio.playTick();
                      }}
                      className="w-full py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm"
                    >
                      <Grid className="w-3.5 h-3.5 text-emerald-400" />
                      <span>View {selectedDetails.node.symbol} Sector Correlation Matrix</span>
                    </button>

                    {onSelectStock && (
                      <button
                        onClick={() => onSelectStock(selectedDetails.node.symbol!)}
                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-semibold text-xs shadow-lg shadow-sky-500/20 transition-all active:scale-95 flex items-center justify-center gap-2"
                      >
                        <span>Inspect {selectedDetails.node.symbol} on 3D Floor</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-stone-500">
                Click any node in the graph to inspect its relationship dossier.
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
