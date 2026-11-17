import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  EntityNode,
  RelationshipEdge,
  buildEntityNodes,
  buildRelationshipEdges,
  RELATIONSHIP_TYPES,
  RelationType,
  EntityType,
  getDirectConnections,
  getSecondDegreeConnections,
  findRelationshipPath,
  RelationshipPath,
  searchEntities
} from '../../data/relationshipData';
import { useMarketSnapshot } from '../../services/marketDataService';
import {
  Search,
  ArrowRight,
  ArrowUpDown,
  ShieldCheck,
  Building2,
  Users,
  Briefcase,
  TrendingUp,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Layers,
  Network,
  Download,
  Grid,
  ListFilter,
  Compass,
  Cpu,
  FileText,
  Link2,
  CornerDownRight,
  Sparkles,
  Zap
} from 'lucide-react';

interface Props {
  initialSelectedId?: string;
  onSelectStock?: (symbol: string) => void;
  onClose?: () => void;
}

export type ConglomerateCluster =
  | 'ALL'
  | 'STATE_SOVEREIGN'
  | 'CG_CORP'
  | 'IME_GROUP'
  | 'SHARDA_JAWALAKHEL'
  | 'HYDRO_ENERGY'
  | 'BROKER_DESKS';

// Nested Tiered Sub-View for Parent Entities, revealing direct holdings, subsidiaries, or affiliates
const NestedEntityTier: React.FC<{
  entity: EntityNode;
  onSelectEntity: (id: string) => void;
  onSelectStock?: (symbol: string) => void;
}> = ({ entity, onSelectEntity, onSelectStock }) => {
  const connections = useMemo(() => {
    const res = getDirectConnections(entity.id);
    return res ? res.edges : [];
  }, [entity.id]);

  const getSubEntityIcon = (type: EntityType) => {
    switch (type) {
      case 'stock':
        return <Building2 className="w-3 h-3 text-sky-400" />;
      case 'director':
        return <Users className="w-3 h-3 text-amber-400" />;
      case 'shareholder':
        return <ShieldCheck className="w-3 h-3 text-emerald-400" />;
      case 'broker':
        return <TrendingUp className="w-3 h-3 text-purple-400" />;
      case 'auditor':
        return <FileText className="w-3 h-3 text-lime-400" />;
      case 'subsidiary':
        return <Layers className="w-3 h-3 text-pink-400" />;
      default:
        return <Briefcase className="w-3 h-3 text-stone-400" />;
    }
  };

  return (
    <div className="p-3.5 bg-stone-900/95 border-l-2 border-sky-400 rounded-r-lg space-y-2.5 font-mono text-xs shadow-inner">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
        <div className="flex items-center gap-2">
          {getSubEntityIcon(entity.type)}
          <span className="text-sky-300 font-bold">{entity.label}</span>
          {entity.sublabel && <span className="text-stone-400 text-[11px]">({entity.sublabel})</span>}
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-stone-800 text-stone-300 uppercase">
            {entity.type}
          </span>
          {entity.sector && (
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-stone-800 text-stone-400">
              {entity.sector}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {entity.symbol && onSelectStock && (
            <button
              onClick={() => onSelectStock(entity.symbol!)}
              className="px-2 py-0.5 bg-sky-500/20 hover:bg-sky-500 hover:text-black border border-sky-500/40 text-sky-300 rounded text-[10px] font-bold transition-colors flex items-center gap-1"
            >
              <span>Stock Details</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </button>
          )}
          <button
            onClick={() => onSelectEntity(entity.id)}
            className="px-2 py-0.5 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded text-[10px] transition-colors"
          >
            Pivot Dossier to {entity.label}
          </button>
        </div>
      </div>

      <p className="text-[11px] text-stone-300 font-sans">{entity.details}</p>

      {connections.length > 0 ? (
        <div className="space-y-1.5 pt-1">
          <div className="text-[10px] uppercase text-stone-400 font-bold flex items-center gap-1.5">
            <CornerDownRight className="w-3 h-3 text-sky-400" />
            <span>Direct Holdings, Subsidiaries &amp; Connected Affiliates ({connections.length}):</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {connections.map(({ neighbor, edge }) => {
              const typeConfig = RELATIONSHIP_TYPES[edge.type];
              return (
                <div
                  key={edge.id}
                  onClick={() => onSelectEntity(neighbor.id)}
                  className="p-2 bg-stone-950/70 hover:bg-stone-950 border border-stone-800/80 hover:border-stone-700 rounded transition-all cursor-pointer group flex flex-col justify-between space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white group-hover:text-sky-300 text-[11px] truncate flex items-center gap-1.5">
                      {getSubEntityIcon(neighbor.type)}
                      <span>{neighbor.label}</span>
                    </span>
                    <span
                      className="text-[9px] px-1 py-0.5 rounded font-bold shrink-0 ml-1"
                      style={{ color: typeConfig.color, backgroundColor: `${typeConfig.color}20` }}
                    >
                      {edge.label}
                    </span>
                  </div>
                  <p className="text-[10px] text-stone-400 font-sans line-clamp-2">
                    {edge.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="text-[10px] text-stone-500 italic">No nested sub-entities recorded for this node.</div>
      )}
    </div>
  );
};

export const NepseRelationship2DMatrix: React.FC<Props> = ({
  initialSelectedId = 'stock_NABIL',
  onSelectStock
}) => {
  const { stocks } = useMarketSnapshot();
  const entityNodes = useMemo(() => buildEntityNodes(stocks), [stocks]);
  const relationshipEdges = useMemo(() => buildRelationshipEdges(stocks), [stocks]);

  // Default view is Tabular Multi-Tier Dossier
  const [viewMode, setViewMode] = useState<'dossier' | 'starburst' | 'heatmap' | 'pathtracer'>('dossier');
  const [selectedEntityId, setSelectedEntityId] = useState<string>(initialSelectedId);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedCluster, setSelectedCluster] = useState<ConglomerateCluster>('ALL');
  const [activeRelationFilter, setActiveRelationFilter] = useState<RelationType | 'ALL'>('ALL');
  const [showSecondDegree, setShowSecondDegree] = useState(true);

  // Smart expandable nested rows state
  const [expandedRowIds, setExpandedRowIds] = useState<Set<string>>(new Set());

  const toggleRowExpanded = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Dossier table sorting state
  const [dossierSortField, setDossierSortField] = useState<'label' | 'role' | 'evidence'>('label');
  const [dossierSortAsc, setDossierSortAsc] = useState<boolean>(true);

  const handleDossierSort = (field: 'label' | 'role' | 'evidence') => {
    if (dossierSortField === field) {
      setDossierSortAsc(!dossierSortAsc);
    } else {
      setDossierSortField(field);
      setDossierSortAsc(true);
    }
  };

  // Path tracer state
  const [pathSource, setPathSource] = useState<string>('stock_NABIL');
  const [pathTarget, setPathTarget] = useState<string>('stock_UPPER');
  const [activePath, setActivePath] = useState<RelationshipPath | null>(null);

  // Starburst Canvas Ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Synchronize when initialSelectedId changes from parent
  useEffect(() => {
    if (initialSelectedId) {
      setSelectedEntityId(initialSelectedId);
    }
  }, [initialSelectedId]);

  // Systemic Centrality Score Calculation
  const centralityScores = useMemo(() => {
    const scores: Record<string, number> = {};
    entityNodes.forEach((n) => {
      const conn = getDirectConnections(n.id);
      const connCount = conn ? conn.edges.length : 0;
      const totalWeight = conn ? conn.edges.reduce((acc, e) => acc + e.edge.weight, 0) : 0;
      const rawScore = connCount * 8 + totalWeight * 4 + n.importance * 3;
      scores[n.id] = Math.min(99, Math.max(18, rawScore));
    });
    return scores;
  }, [entityNodes]);

  // Quick Conglomerate Empires
  const clustersList: { id: ConglomerateCluster; label: string; icon: string; anchorNode: string }[] = [
    { id: 'ALL', label: `All Ecosystem (${entityNodes.length})`, icon: '🌐', anchorNode: 'stock_NABIL' },
    { id: 'STATE_SOVEREIGN', label: 'Sovereign & State Funds', icon: '🏛️', anchorNode: 'inst_cit' },
    { id: 'CG_CORP', label: 'Chaudhary Group', icon: '👑', anchorNode: 'inst_cg_holdings' },
    { id: 'IME_GROUP', label: 'IME Group Empire', icon: '📈', anchorNode: 'inst_ime_group' },
    { id: 'SHARDA_JAWALAKHEL', label: 'Sharda Industrial Group', icon: '🏭', anchorNode: 'dir_rohit_gupta' },
    { id: 'HYDRO_ENERGY', label: 'Hydropower & Energy Grid', icon: '⚡', anchorNode: 'inst_nea' },
    { id: 'BROKER_DESKS', label: 'Broker Floor Desks', icon: '📊', anchorNode: 'broker_58' }
  ];

  const handleSelectCluster = (clusterId: ConglomerateCluster, anchorNode: string) => {
    setSelectedCluster(clusterId);
    if (anchorNode && anchorNode !== selectedEntityId) {
      setSelectedEntityId(anchorNode);
    }
  };

  // Search autocomplete list
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchEntities(searchQuery).slice(0, 8);
  }, [searchQuery]);

  // Current Selected Entity Node
  const selectedNode = useMemo(
    () => entityNodes.find((n) => n.id === selectedEntityId) || entityNodes[0],
    [selectedEntityId, entityNodes]
  );

  // Direct Connections of Selected Entity
  const directConnectionsData = useMemo(() => {
    if (!selectedNode) return { node: selectedNode, edges: [] };
    const res = getDirectConnections(selectedNode.id);
    return res || { node: selectedNode, edges: [] };
  }, [selectedNode]);

  // Group and sort connections into distinct sub-headings
  const categorizedConnections = useMemo(() => {
    const edges = directConnectionsData.edges;

    const sortList = (list: { edge: RelationshipEdge; neighbor: EntityNode }[]) => {
      return [...list].sort((a, b) => {
        let valA = '';
        let valB = '';
        if (dossierSortField === 'label') {
          valA = a.neighbor.label;
          valB = b.neighbor.label;
        } else if (dossierSortField === 'role') {
          valA = a.edge.label;
          valB = b.edge.label;
        } else {
          valA = a.edge.evidence || '';
          valB = b.edge.evidence || '';
        }
        const cmp = valA.localeCompare(valB);
        return dossierSortAsc ? cmp : -cmp;
      });
    };

    const bodEdges = sortList(edges.filter((e) => e.edge.type === 'bod'));
    const ownershipEdges = sortList(edges.filter((e) => e.edge.type === 'ownership'));
    const contractEdges = sortList(edges.filter((e) => e.edge.type === 'contract'));
    const debtEdges = sortList(edges.filter((e) => e.edge.type === 'debt_syndicate'));
    const brokerEdges = sortList(edges.filter((e) => e.edge.type === 'broker_flow'));
    const auditorEdges = sortList(edges.filter((e) => e.edge.type === 'auditor'));
    const subsidiaryEdges = sortList(edges.filter((e) => e.edge.type === 'subsidiary'));

    return {
      bod: bodEdges,
      ownership: ownershipEdges,
      contract: contractEdges,
      debt_syndicate: debtEdges,
      broker_flow: brokerEdges,
      auditor: auditorEdges,
      subsidiary: subsidiaryEdges,
      totalCount: edges.length
    };
  }, [directConnectionsData, dossierSortField, dossierSortAsc]);

  // 2nd-Degree Indirect Connections (Network Bridges)
  const secondDegreeConnections = useMemo(() => {
    if (!selectedNode) return [];
    return getSecondDegreeConnections(selectedNode.id);
  }, [selectedNode]);

  // Top systemic nodes for heatmap
  const topHeatmapNodes = useMemo(() => {
    return entityNodes.slice()
      .sort((a, b) => (centralityScores[b.id] || 0) - (centralityScores[a.id] || 0))
      .slice(0, 14);
  }, [centralityScores, entityNodes]);

  // Handle path trace
  const handleTracePath = () => {
    const res = findRelationshipPath(pathSource, pathTarget);
    setActivePath(res);
  };

  // Export Matrix Data CSV
  const handleExportMatrixCSV = () => {
    const headers = [
      'EntityID',
      'Label',
      'Sublabel',
      'Type',
      'Sector',
      'CentralityScore',
      'DirectTiesCount',
      'EvidenceCitation'
    ];
    const rows = entityNodes.map((n) => {
      const ties = getDirectConnections(n.id);
      return [
        n.id,
        `"${n.label}"`,
        `"${n.sublabel || ''}"`,
        n.type,
        `"${n.sector || n.category || ''}"`,
        centralityScores[n.id] || 0,
        ties ? ties.edges.length : 0,
        `"${n.evidenceSource || ''}"`
      ];
    });
    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `nepse_institutional_dossier_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getEntityIcon = (type: EntityType) => {
    switch (type) {
      case 'stock':
        return <Building2 className="w-3.5 h-3.5 text-sky-400" />;
      case 'director':
        return <Users className="w-3.5 h-3.5 text-amber-400" />;
      case 'shareholder':
        return <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />;
      case 'broker':
        return <TrendingUp className="w-3.5 h-3.5 text-purple-400" />;
      case 'auditor':
        return <FileText className="w-3.5 h-3.5 text-lime-400" />;
      case 'subsidiary':
        return <Layers className="w-3.5 h-3.5 text-pink-400" />;
      default:
        return <Briefcase className="w-3.5 h-3.5 text-stone-400" />;
    }
  };

  // FOCUSED STARBURST CANVAS GRAPH
  useEffect(() => {
    if (viewMode !== 'starburst' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    const width = (canvas.width = canvas.parentElement?.clientWidth || 800);
    const height = (canvas.height = 540);

    const centerX = width / 2;
    const centerY = height / 2;

    const neighbors = directConnectionsData.edges;
    const totalNeighbors = neighbors.length;

    const orbitRadius = Math.min(width, height) * 0.38;

    const nodePositions: {
      id: string;
      label: string;
      type: EntityType;
      x: number;
      y: number;
      radius: number;
      color: string;
      isCenter: boolean;
      edge?: RelationshipEdge;
    }[] = [];

    // Central Node
    nodePositions.push({
      id: selectedNode.id,
      label: selectedNode.label,
      type: selectedNode.type,
      x: centerX,
      y: centerY,
      radius: 26,
      color: '#38bdf8',
      isCenter: true
    });

    // Orbiting Neighbor Nodes
    neighbors.forEach((item, index) => {
      const angle = (index / Math.max(1, totalNeighbors)) * Math.PI * 2 - Math.PI / 2;
      const x = centerX + Math.cos(angle) * orbitRadius;
      const y = centerY + Math.sin(angle) * orbitRadius;
      const typeConfig = RELATIONSHIP_TYPES[item.edge.type];
      const color = typeConfig ? typeConfig.color : '#94a3b8';

      nodePositions.push({
        id: item.neighbor.id,
        label: item.neighbor.label,
        type: item.neighbor.type,
        x,
        y,
        radius: 14,
        color,
        isCenter: false,
        edge: item.edge
      });
    });

    let pulseTime = 0;

    const render = () => {
      pulseTime += 0.025;
      ctx.clearRect(0, 0, width, height);

      // Cyber Grid Background
      ctx.strokeStyle = '#1e293b18';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Draw Orbit Guide Ring
      ctx.beginPath();
      ctx.arc(centerX, centerY, orbitRadius, 0, Math.PI * 2);
      ctx.strokeStyle = '#33415530';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw Edges
      nodePositions.forEach((pos) => {
        if (pos.isCenter) return;

        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.lineTo(pos.x, pos.y);
        ctx.strokeStyle = `${pos.color}60`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const pulseProgress = (Math.sin(pulseTime * 2 + pos.x) + 1) / 2;
        const pulseX = centerX + (pos.x - centerX) * pulseProgress;
        const pulseY = centerY + (pos.y - centerY) * pulseProgress;

        ctx.beginPath();
        ctx.arc(pulseX, pulseY, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = pos.color;
        ctx.fill();

        const midX = (centerX + pos.x) / 2;
        const midY = (centerY + pos.y) / 2;
        if (pos.edge) {
          ctx.font = '8px monospace';
          ctx.fillStyle = '#94a3b8';
          ctx.textAlign = 'center';
          ctx.fillText(pos.edge.label, midX, midY - 4);
        }
      });

      // Draw Orbiting Nodes
      nodePositions.forEach((pos) => {
        if (pos.isCenter) return;

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, pos.radius + 4, 0, Math.PI * 2);
        ctx.fillStyle = `${pos.color}20`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, pos.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#0a0d14';
        ctx.fill();
        ctx.strokeStyle = pos.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#f1f5f9';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(pos.label, pos.x, pos.y + pos.radius + 14);
      });

      // Draw Central Node
      const centerNode = nodePositions[0];
      if (centerNode) {
        const pulseSize = (Math.sin(pulseTime * 3) + 1) * 8;
        ctx.beginPath();
        ctx.arc(centerNode.x, centerNode.y, centerNode.radius + pulseSize, 0, Math.PI * 2);
        ctx.strokeStyle = '#38bdf830';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(centerNode.x, centerNode.y, centerNode.radius + 6, 0, Math.PI * 2);
        ctx.fillStyle = '#0284c730';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(centerNode.x, centerNode.y, centerNode.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#0369a1';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(centerNode.label, centerNode.x, centerNode.y + 4);
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    const handleCanvasClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;

      nodePositions.forEach((pos) => {
        const dist = Math.hypot(clickX - pos.x, clickY - pos.y);
        if (dist <= pos.radius + 8) {
          setSelectedEntityId(pos.id);
          const entity = entityNodes.find((n) => n.id === pos.id);
          if (entity && entity.symbol && onSelectStock) {
            onSelectStock(entity.symbol);
          }
        }
      });
    };

    canvas.addEventListener('click', handleCanvasClick);

    return () => {
      cancelAnimationFrame(animationFrameId);
      canvas.removeEventListener('click', handleCanvasClick);
    };
  }, [viewMode, selectedNode, directConnectionsData, onSelectStock, entityNodes]);

  return (
    <div className="w-full bg-[#08090d] border border-stone-800 rounded-xl overflow-hidden shadow-2xl text-stone-200 font-sans">
      {/* Top Header & View Modes Strip */}
      <div className="p-4 bg-stone-950/95 border-b border-stone-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 font-mono">
            <Cpu className="w-4 h-4 text-sky-400 animate-pulse" />
            <span className="text-xs font-bold text-sky-400 uppercase tracking-wider">
              NEPSE Corporate &amp; Institutional Nexus
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-sky-950 border border-sky-800 text-sky-300 font-mono">
              {entityNodes.length} Entities &amp; Tickers
            </span>
          </div>
          <p className="text-xs text-stone-400">
            Multi-tier governance dossiers mapping shared Board Directors, promoter stakes, statutory debt, and broker floor flows.
          </p>
        </div>

        {/* View Switchers */}
        <div className="flex items-center gap-3 text-xs font-mono">
          <div className="flex items-center gap-1 p-1 bg-stone-900 rounded-lg border border-stone-800">
            <button
              onClick={() => setViewMode('dossier')}
              className={`px-3 py-1.5 rounded flex items-center gap-1.5 transition-colors ${
                viewMode === 'dossier'
                  ? 'bg-sky-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span>Tabular Dossier</span>
            </button>
            <button
              onClick={() => setViewMode('starburst')}
              className={`px-3 py-1.5 rounded flex items-center gap-1.5 transition-colors ${
                viewMode === 'starburst'
                  ? 'bg-sky-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>Starburst Graph</span>
            </button>
            <button
              onClick={() => setViewMode('heatmap')}
              className={`px-3 py-1.5 rounded flex items-center gap-1.5 transition-colors ${
                viewMode === 'heatmap'
                  ? 'bg-sky-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Heatmap Grid</span>
            </button>
            <button
              onClick={() => setViewMode('pathtracer')}
              className={`px-3 py-1.5 rounded flex items-center gap-1.5 transition-colors ${
                viewMode === 'pathtracer'
                  ? 'bg-sky-500 text-black font-bold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Path Tracer</span>
            </button>
          </div>

          <button
            onClick={handleExportMatrixCSV}
            className="px-3 py-1.5 rounded bg-stone-900 border border-stone-800 hover:border-stone-700 text-sky-400 hover:text-white flex items-center gap-1.5 transition-colors"
            title="Export CSV dossier"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
        </div>
      </div>

      {/* Control Strip: Search & Empire Quick-Jump Pills */}
      <div className="p-3 bg-stone-950 border-b border-stone-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Autocomplete Search Input */}
        <div className="relative flex-1 min-w-[280px] max-w-md">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              placeholder="Search ticker, director, CIT, NEA, broker desk..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
              className="w-full pl-8 pr-3 py-1.5 bg-stone-900 border border-stone-700 rounded-md text-white placeholder-stone-400 focus:outline-none focus:border-sky-500 font-mono text-xs"
            />
          </div>

          {/* Autocomplete Dropdown List */}
          {isSearchFocused && searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-stone-900 border border-stone-700 rounded-md shadow-2xl z-50 overflow-hidden font-mono text-xs max-h-64 overflow-y-auto">
              {searchResults.map((entity) => (
                <div
                  key={entity.id}
                  onMouseDown={() => {
                    setSelectedEntityId(entity.id);
                    setSearchQuery('');
                    if (entity.symbol && onSelectStock) onSelectStock(entity.symbol);
                  }}
                  className="px-3 py-2 hover:bg-stone-800 cursor-pointer flex items-center justify-between border-b border-stone-800/60"
                >
                  <div className="flex items-center gap-2">
                    {getEntityIcon(entity.type)}
                    <div>
                      <span className="font-bold text-white">{entity.label}</span>
                      {entity.sublabel && (
                        <span className="text-[10px] text-stone-400 ml-2">{entity.sublabel}</span>
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-800 text-stone-300 uppercase">
                    {entity.type}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Nepalese Empires Fast Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin text-xs font-mono">
          <span className="text-stone-500 shrink-0 uppercase text-[10px] font-bold mr-1">Nepalese Empires:</span>
          {clustersList.map((c) => (
            <button
              key={c.id}
              onClick={() => handleSelectCluster(c.id, c.anchorNode)}
              className={`px-2.5 py-1 rounded shrink-0 flex items-center gap-1.5 text-[11px] font-medium transition-all ${
                selectedCluster === c.id
                  ? 'bg-amber-500 text-black font-bold shadow-sm'
                  : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
              }`}
            >
              <span>{c.icon}</span>
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODE 1: TABULAR MULTI-TIER DOSSIER (DEFAULT LANDING VIEW) */}
      {/* ======================================================== */}
      {viewMode === 'dossier' && (
        <div className="p-4 space-y-4">
          {/* Active Entity Dossier Banner */}
          <div className="p-4 bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 border border-stone-800 rounded-xl relative overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 font-mono">
                  {getEntityIcon(selectedNode.type)}
                  <h3 className="text-lg font-bold text-white font-sans">{selectedNode.label}</h3>
                  {selectedNode.sublabel && (
                    <span className="text-xs text-stone-400 font-sans">({selectedNode.sublabel})</span>
                  )}
                  <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-sky-400 uppercase font-bold">
                    {selectedNode.type}
                  </span>
                  {selectedNode.sector && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      {selectedNode.sector}
                    </span>
                  )}
                </div>

                <p className="text-xs text-stone-300 leading-relaxed font-sans">{selectedNode.details}</p>

                {selectedNode.evidenceSource && (
                  <div className="flex items-center gap-1.5 text-[11px] text-stone-400 font-mono pt-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Regulatory Audit / Filing Citation: <strong className="text-stone-300">{selectedNode.evidenceSource}</strong></span>
                  </div>
                )}
              </div>

              {/* Centrality & Ties Stat Box */}
              <div className="flex items-center gap-4 bg-stone-900/90 border border-stone-800 px-4 py-3 rounded-lg font-mono">
                <div className="text-center">
                  <div className="text-[10px] uppercase text-stone-400">Systemic Rank</div>
                  <div className="text-lg font-bold text-amber-400 tabular-nums">
                    {centralityScores[selectedNode.id] || 50}/99
                  </div>
                </div>
                <div className="w-[1px] h-8 bg-stone-800" />
                <div className="text-center">
                  <div className="text-[10px] uppercase text-stone-400">Direct Ties</div>
                  <div className="text-lg font-bold text-sky-400 tabular-nums">
                    {categorizedConnections.totalCount}
                  </div>
                </div>
                <div className="w-[1px] h-8 bg-stone-800" />
                <div className="text-center">
                  <div className="text-[10px] uppercase text-stone-400">2nd-Deg Reach</div>
                  <div className="text-lg font-bold text-emerald-400 tabular-nums">
                    {secondDegreeConnections.length}
                  </div>
                </div>

                {selectedNode.symbol && onSelectStock && (
                  <button
                    onClick={() => onSelectStock(selectedNode.symbol!)}
                    className="ml-2 px-3 py-1.5 bg-sky-500 hover:bg-sky-400 text-black font-bold text-xs rounded flex items-center gap-1.5 transition-colors"
                  >
                    <span>View Stock</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sub-Heading Tables Container */}
          <div className="space-y-4">
            {/* SUB-HEADING 1: BOARD OF DIRECTORS & KEY EXECUTIVES */}
            {categorizedConnections.bod.length > 0 && (
              <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80">
                <div className="px-4 py-2.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-400" />
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                      Board of Directors &amp; Executive Overlaps ({categorizedConnections.bod.length})
                    </h4>
                  </div>
                  <span className="text-[10px] text-stone-400 font-mono">Click row to reveal direct holdings &amp; affiliates</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-stone-900/60 text-stone-400 text-[10px] uppercase border-b border-stone-800">
                      <tr>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('label')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Official / Director</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'label' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('role')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Designation / Role</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'role' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3">Institutional Scope &amp; Notes</th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('evidence')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Verification Source</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'evidence' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900">
                      {categorizedConnections.bod.map(({ neighbor, edge }) => {
                        const isExpanded = expandedRowIds.has(edge.id);
                        return (
                          <React.Fragment key={edge.id}>
                            <tr
                              onClick={() => toggleRowExpanded(edge.id)}
                              className="hover:bg-stone-900/60 transition-colors cursor-pointer group"
                            >
                              <td className="py-2.5 px-3 font-bold text-white flex items-center gap-2">
                                <button
                                  onClick={(e) => toggleRowExpanded(edge.id, e)}
                                  className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-white transition-colors"
                                  title="Click to expand sub-view"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-stone-500 group-hover:text-stone-300" />
                                  )}
                                </button>
                                {getEntityIcon(neighbor.type)}
                                <span className="group-hover:text-sky-300 transition-colors">{neighbor.label}</span>
                              </td>
                              <td className="py-2.5 px-3 text-amber-300 font-semibold">{edge.label}</td>
                              <td className="py-2.5 px-3 text-stone-300 font-sans text-xs max-w-md">{edge.description}</td>
                              <td className="py-2.5 px-3 text-stone-400 text-[11px]">{edge.evidence}</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    onClick={() => toggleRowExpanded(edge.id)}
                                    className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] transition-colors"
                                  >
                                    {isExpanded ? 'Collapse' : 'Sub-view'}
                                  </button>
                                  <button
                                    onClick={() => setSelectedEntityId(neighbor.id)}
                                    className="px-2 py-1 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 text-[10px] font-bold border border-sky-800 transition-colors"
                                  >
                                    Pivot
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${edge.id}-subview`} className="bg-stone-950/90 border-b border-stone-800">
                                <td colSpan={5} className="p-3 pl-8">
                                  <NestedEntityTier
                                    entity={neighbor}
                                    onSelectEntity={setSelectedEntityId}
                                    onSelectStock={onSelectStock}
                                  />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-HEADING 2: CROSS-HOLDINGS & INSTITUTIONAL EQUITY */}
            {categorizedConnections.ownership.length > 0 && (
              <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80">
                <div className="px-4 py-2.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                      Cross-Holdings &amp; Institutional Equity ({categorizedConnections.ownership.length})
                    </h4>
                  </div>
                  <span className="text-[10px] text-stone-400 font-mono">Click parent company to reveal subsidiaries &amp; holdings</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-stone-900/60 text-stone-400 text-[10px] uppercase border-b border-stone-800">
                      <tr>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('label')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Institutional Shareholder / Parent</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'label' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('role')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Equity / Stake Classification</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'role' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3">Investment Scope</th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('evidence')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Statutory Disclosure</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'evidence' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900">
                      {categorizedConnections.ownership.map(({ neighbor, edge }) => {
                        const isExpanded = expandedRowIds.has(edge.id);
                        return (
                          <React.Fragment key={edge.id}>
                            <tr
                              onClick={() => toggleRowExpanded(edge.id)}
                              className="hover:bg-stone-900/60 transition-colors cursor-pointer group"
                            >
                              <td className="py-2.5 px-3 font-bold text-white flex items-center gap-2">
                                <button
                                  onClick={(e) => toggleRowExpanded(edge.id, e)}
                                  className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-white transition-colors"
                                  title="Click to reveal subsidiaries & major holdings"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-stone-500 group-hover:text-stone-300" />
                                  )}
                                </button>
                                {getEntityIcon(neighbor.type)}
                                <span className="group-hover:text-sky-300 transition-colors">{neighbor.label}</span>
                              </td>
                              <td className="py-2.5 px-3 text-emerald-300 font-semibold">{edge.label}</td>
                              <td className="py-2.5 px-3 text-stone-300 font-sans text-xs max-w-md">{edge.description}</td>
                              <td className="py-2.5 px-3 text-stone-400 text-[11px]">{edge.evidence}</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    onClick={() => toggleRowExpanded(edge.id)}
                                    className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] transition-colors"
                                  >
                                    {isExpanded ? 'Collapse' : 'Sub-view'}
                                  </button>
                                  <button
                                    onClick={() => setSelectedEntityId(neighbor.id)}
                                    className="px-2 py-1 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 text-[10px] font-bold border border-sky-800 transition-colors"
                                  >
                                    Pivot
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${edge.id}-subview`} className="bg-stone-950/90 border-b border-stone-800">
                                <td colSpan={5} className="p-3 pl-8">
                                  <NestedEntityTier
                                    entity={neighbor}
                                    onSelectEntity={setSelectedEntityId}
                                    onSelectStock={onSelectStock}
                                  />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-HEADING 3: CONSORTIUM DEBT & SYNDICATED FINANCING */}
            {categorizedConnections.debt_syndicate.length > 0 && (
              <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80">
                <div className="px-4 py-2.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-blue-400" />
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                      Consortium Debt &amp; Credit Facilities ({categorizedConnections.debt_syndicate.length})
                    </h4>
                  </div>
                  <span className="text-[10px] text-stone-400 font-mono">Click partner bank to reveal credit syndicate lines</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-stone-900/60 text-stone-400 text-[10px] uppercase border-b border-stone-800">
                      <tr>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('label')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Lending Partner / Arranger</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'label' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('role')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Facility Scope</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'role' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3">Syndicate Details</th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('evidence')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Evidence Source</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'evidence' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900">
                      {categorizedConnections.debt_syndicate.map(({ neighbor, edge }) => {
                        const isExpanded = expandedRowIds.has(edge.id);
                        return (
                          <React.Fragment key={edge.id}>
                            <tr
                              onClick={() => toggleRowExpanded(edge.id)}
                              className="hover:bg-stone-900/60 transition-colors cursor-pointer group"
                            >
                              <td className="py-2.5 px-3 font-bold text-white flex items-center gap-2">
                                <button
                                  onClick={(e) => toggleRowExpanded(edge.id, e)}
                                  className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-white transition-colors"
                                  title="Click to reveal syndicated affiliates"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-stone-500 group-hover:text-stone-300" />
                                  )}
                                </button>
                                {getEntityIcon(neighbor.type)}
                                <span className="group-hover:text-sky-300 transition-colors">{neighbor.label}</span>
                              </td>
                              <td className="py-2.5 px-3 text-blue-300 font-semibold">{edge.label}</td>
                              <td className="py-2.5 px-3 text-stone-300 font-sans text-xs max-w-md">{edge.description}</td>
                              <td className="py-2.5 px-3 text-stone-400 text-[11px]">{edge.evidence}</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    onClick={() => toggleRowExpanded(edge.id)}
                                    className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] transition-colors"
                                  >
                                    {isExpanded ? 'Collapse' : 'Sub-view'}
                                  </button>
                                  <button
                                    onClick={() => setSelectedEntityId(neighbor.id)}
                                    className="px-2 py-1 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 text-[10px] font-bold border border-sky-800 transition-colors"
                                  >
                                    Pivot
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${edge.id}-subview`} className="bg-stone-950/90 border-b border-stone-800">
                                <td colSpan={5} className="p-3 pl-8">
                                  <NestedEntityTier
                                    entity={neighbor}
                                    onSelectEntity={setSelectedEntityId}
                                    onSelectStock={onSelectStock}
                                  />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-HEADING 4: BUSINESS CONTRACTS, SUPPLY LINES & PPAS */}
            {categorizedConnections.contract.length > 0 && (
              <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80">
                <div className="px-4 py-2.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-cyan-400" />
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                      Business Contracts, Supply Lines &amp; PPAs ({categorizedConnections.contract.length})
                    </h4>
                  </div>
                  <span className="text-[10px] text-stone-400 font-mono">Click partner to reveal operational ties</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-stone-900/60 text-stone-400 text-[10px] uppercase border-b border-stone-800">
                      <tr>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('label')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Commercial Partner</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'label' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('role')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Agreement Type</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'role' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3">Operational Scope</th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('evidence')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Contract Record</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'evidence' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900">
                      {categorizedConnections.contract.map(({ neighbor, edge }) => {
                        const isExpanded = expandedRowIds.has(edge.id);
                        return (
                          <React.Fragment key={edge.id}>
                            <tr
                              onClick={() => toggleRowExpanded(edge.id)}
                              className="hover:bg-stone-900/60 transition-colors cursor-pointer group"
                            >
                              <td className="py-2.5 px-3 font-bold text-white flex items-center gap-2">
                                <button
                                  onClick={(e) => toggleRowExpanded(edge.id, e)}
                                  className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-white transition-colors"
                                  title="Click to reveal partner connections"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-stone-500 group-hover:text-stone-300" />
                                  )}
                                </button>
                                {getEntityIcon(neighbor.type)}
                                <span className="group-hover:text-sky-300 transition-colors">{neighbor.label}</span>
                              </td>
                              <td className="py-2.5 px-3 text-cyan-300 font-semibold">{edge.label}</td>
                              <td className="py-2.5 px-3 text-stone-300 font-sans text-xs max-w-md">{edge.description}</td>
                              <td className="py-2.5 px-3 text-stone-400 text-[11px]">{edge.evidence}</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    onClick={() => toggleRowExpanded(edge.id)}
                                    className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] transition-colors"
                                  >
                                    {isExpanded ? 'Collapse' : 'Sub-view'}
                                  </button>
                                  <button
                                    onClick={() => setSelectedEntityId(neighbor.id)}
                                    className="px-2 py-1 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 text-[10px] font-bold border border-sky-800 transition-colors"
                                  >
                                    Pivot
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${edge.id}-subview`} className="bg-stone-950/90 border-b border-stone-800">
                                <td colSpan={5} className="p-3 pl-8">
                                  <NestedEntityTier
                                    entity={neighbor}
                                    onSelectEntity={setSelectedEntityId}
                                    onSelectStock={onSelectStock}
                                  />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-HEADING 5: BROKER DESK FLOOR FLOW & ACCUMULATION */}
            {categorizedConnections.broker_flow.length > 0 && (
              <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80">
                <div className="px-4 py-2.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-purple-400" />
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                      Broker Desk Floor Flow &amp; Accumulation ({categorizedConnections.broker_flow.length})
                    </h4>
                  </div>
                  <span className="text-[10px] text-stone-400 font-mono">Click broker to reveal accumulation clusters</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-stone-900/60 text-stone-400 text-[10px] uppercase border-b border-stone-800">
                      <tr>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('label')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Broker Floor Desk</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'label' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('role')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Trading Role</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'role' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3">Floor Flow Analysis</th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('evidence')}
                        >
                          <div className="flex items-center gap-1">
                            <span>NEPSE Tape Citation</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'evidence' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900">
                      {categorizedConnections.broker_flow.map(({ neighbor, edge }) => {
                        const isExpanded = expandedRowIds.has(edge.id);
                        return (
                          <React.Fragment key={edge.id}>
                            <tr
                              onClick={() => toggleRowExpanded(edge.id)}
                              className="hover:bg-stone-900/60 transition-colors cursor-pointer group"
                            >
                              <td className="py-2.5 px-3 font-bold text-white flex items-center gap-2">
                                <button
                                  onClick={(e) => toggleRowExpanded(edge.id, e)}
                                  className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-white transition-colors"
                                  title="Click to reveal broker desk connections"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-stone-500 group-hover:text-stone-300" />
                                  )}
                                </button>
                                {getEntityIcon(neighbor.type)}
                                <span className="group-hover:text-sky-300 transition-colors">{neighbor.label}</span>
                              </td>
                              <td className="py-2.5 px-3 text-purple-300 font-semibold">{edge.label}</td>
                              <td className="py-2.5 px-3 text-stone-300 font-sans text-xs max-w-md">{edge.description}</td>
                              <td className="py-2.5 px-3 text-stone-400 text-[11px]">{edge.evidence}</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    onClick={() => toggleRowExpanded(edge.id)}
                                    className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] transition-colors"
                                  >
                                    {isExpanded ? 'Collapse' : 'Sub-view'}
                                  </button>
                                  <button
                                    onClick={() => setSelectedEntityId(neighbor.id)}
                                    className="px-2 py-1 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 text-[10px] font-bold border border-sky-800 transition-colors"
                                  >
                                    Pivot
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${edge.id}-subview`} className="bg-stone-950/90 border-b border-stone-800">
                                <td colSpan={5} className="p-3 pl-8">
                                  <NestedEntityTier
                                    entity={neighbor}
                                    onSelectEntity={setSelectedEntityId}
                                    onSelectStock={onSelectStock}
                                  />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-HEADING 6: STATUTORY AUDITORS & REGULATORY OVERSIGHT */}
            {categorizedConnections.auditor.length > 0 && (
              <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80">
                <div className="px-4 py-2.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-lime-400" />
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                      Statutory Auditors &amp; Compliance ({categorizedConnections.auditor.length})
                    </h4>
                  </div>
                  <span className="text-[10px] text-stone-400 font-mono">Click auditor to reveal audit portfolio</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-stone-900/60 text-stone-400 text-[10px] uppercase border-b border-stone-800">
                      <tr>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('label')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Auditor / Firm</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'label' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('role')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Audit Scope</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'role' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3">Regulatory Audit Scope</th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('evidence')}
                        >
                          <div className="flex items-center gap-1">
                            <span>ICAN Listing</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'evidence' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900">
                      {categorizedConnections.auditor.map(({ neighbor, edge }) => {
                        const isExpanded = expandedRowIds.has(edge.id);
                        return (
                          <React.Fragment key={edge.id}>
                            <tr
                              onClick={() => toggleRowExpanded(edge.id)}
                              className="hover:bg-stone-900/60 transition-colors cursor-pointer group"
                            >
                              <td className="py-2.5 px-3 font-bold text-white flex items-center gap-2">
                                <button
                                  onClick={(e) => toggleRowExpanded(edge.id, e)}
                                  className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-white transition-colors"
                                  title="Click to reveal audit connections"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-stone-500 group-hover:text-stone-300" />
                                  )}
                                </button>
                                {getEntityIcon(neighbor.type)}
                                <span className="group-hover:text-sky-300 transition-colors">{neighbor.label}</span>
                              </td>
                              <td className="py-2.5 px-3 text-lime-300 font-semibold">{edge.label}</td>
                              <td className="py-2.5 px-3 text-stone-300 font-sans text-xs max-w-md">{edge.description}</td>
                              <td className="py-2.5 px-3 text-stone-400 text-[11px]">{edge.evidence}</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    onClick={() => toggleRowExpanded(edge.id)}
                                    className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] transition-colors"
                                  >
                                    {isExpanded ? 'Collapse' : 'Sub-view'}
                                  </button>
                                  <button
                                    onClick={() => setSelectedEntityId(neighbor.id)}
                                    className="px-2 py-1 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 text-[10px] font-bold border border-sky-800 transition-colors"
                                  >
                                    Pivot
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${edge.id}-subview`} className="bg-stone-950/90 border-b border-stone-800">
                                <td colSpan={5} className="p-3 pl-8">
                                  <NestedEntityTier
                                    entity={neighbor}
                                    onSelectEntity={setSelectedEntityId}
                                    onSelectStock={onSelectStock}
                                  />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-HEADING 7: SUBSIDIARIES, SPVS & SPINOFFS */}
            {categorizedConnections.subsidiary.length > 0 && (
              <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80">
                <div className="px-4 py-2.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-pink-400" />
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                      Subsidiaries &amp; Co-Founding SPVs ({categorizedConnections.subsidiary.length})
                    </h4>
                  </div>
                  <span className="text-[10px] text-stone-400 font-mono">Click subsidiary to reveal project SPV structure</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-stone-900/60 text-stone-400 text-[10px] uppercase border-b border-stone-800">
                      <tr>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('label')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Subsidiary / Arm</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'label' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('role')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Role</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'role' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3">Capital &amp; Governance Details</th>
                        <th
                          className="py-2 px-3 cursor-pointer hover:text-white"
                          onClick={() => handleDossierSort('evidence')}
                        >
                          <div className="flex items-center gap-1">
                            <span>Source</span>
                            <ArrowUpDown className={`w-3 h-3 ${dossierSortField === 'evidence' ? 'text-sky-400' : 'text-stone-500'}`} />
                          </div>
                        </th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-900">
                      {categorizedConnections.subsidiary.map(({ neighbor, edge }) => {
                        const isExpanded = expandedRowIds.has(edge.id);
                        return (
                          <React.Fragment key={edge.id}>
                            <tr
                              onClick={() => toggleRowExpanded(edge.id)}
                              className="hover:bg-stone-900/60 transition-colors cursor-pointer group"
                            >
                              <td className="py-2.5 px-3 font-bold text-white flex items-center gap-2">
                                <button
                                  onClick={(e) => toggleRowExpanded(edge.id, e)}
                                  className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-white transition-colors"
                                  title="Click to reveal subsidiary connections"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-stone-500 group-hover:text-stone-300" />
                                  )}
                                </button>
                                {getEntityIcon(neighbor.type)}
                                <span className="group-hover:text-sky-300 transition-colors">{neighbor.label}</span>
                              </td>
                              <td className="py-2.5 px-3 text-pink-300 font-semibold">{edge.label}</td>
                              <td className="py-2.5 px-3 text-stone-300 font-sans text-xs max-w-md">{edge.description}</td>
                              <td className="py-2.5 px-3 text-stone-400 text-[11px]">{edge.evidence}</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    onClick={() => toggleRowExpanded(edge.id)}
                                    className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] transition-colors"
                                  >
                                    {isExpanded ? 'Collapse' : 'Sub-view'}
                                  </button>
                                  <button
                                    onClick={() => setSelectedEntityId(neighbor.id)}
                                    className="px-2 py-1 rounded bg-sky-950 hover:bg-sky-900 text-sky-300 text-[10px] font-bold border border-sky-800 transition-colors"
                                  >
                                    Pivot
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${edge.id}-subview`} className="bg-stone-950/90 border-b border-stone-800">
                                <td colSpan={5} className="p-3 pl-8">
                                  <NestedEntityTier
                                    entity={neighbor}
                                    onSelectEntity={setSelectedEntityId}
                                    onSelectStock={onSelectStock}
                                  />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* COLLAPSIBLE 2ND-DEGREE INDIRECT TIES (NETWORK BRIDGES) */}
            <div className="border border-stone-800 rounded-lg overflow-hidden bg-stone-950/80">
              <div
                onClick={() => setShowSecondDegree(!showSecondDegree)}
                className="px-4 py-2.5 bg-stone-900/90 hover:bg-stone-900 border-b border-stone-800 flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-emerald-400" />
                  <h4 className="font-bold text-white text-xs uppercase tracking-wider font-mono">
                    2nd-Degree Indirect Network Ties (Bridges) ({secondDegreeConnections.length})
                  </h4>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-stone-400 font-mono">
                  <span>{showSecondDegree ? 'Hide Bridges' : 'Expand Bridges'}</span>
                  {showSecondDegree ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </div>
              </div>

              {showSecondDegree && (
                <div className="p-3 space-y-2">
                  <p className="text-[11px] text-stone-400 font-sans leading-relaxed">
                    Entities indirectly connected to <strong className="text-white">{selectedNode.label}</strong> through mutual board members, syndicate debt lenders, or institutional parent equity. Click any node to pivot your research.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-xs">
                    {secondDegreeConnections.map(
                      ({ firstDegree, secondDegree, connectingEdge1, connectingEdge2 }, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 bg-stone-900/60 hover:bg-stone-900 border border-stone-800 rounded-lg transition-colors flex flex-col justify-between space-y-2"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-white text-xs flex items-center gap-1.5">
                                {getEntityIcon(secondDegree.type)}
                                <span>{secondDegree.label}</span>
                              </span>
                              <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-stone-800 text-stone-300">
                                2-Hops
                              </span>
                            </div>

                            {/* Chain visualization */}
                            <div className="p-1.5 bg-stone-950 rounded text-[10px] text-stone-300 flex items-center flex-wrap gap-1 border border-stone-800/80">
                              <span className="text-sky-300">{selectedNode.label}</span>
                              <CornerDownRight className="w-3 h-3 text-stone-500" />
                              <span className="text-amber-300">[{connectingEdge1.label}]</span>
                              <span className="text-stone-400 font-bold">{firstDegree.label}</span>
                              <CornerDownRight className="w-3 h-3 text-stone-500" />
                              <span className="text-emerald-300">[{connectingEdge2.label}]</span>
                              <span className="text-white font-bold">{secondDegree.label}</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-stone-800/60">
                            <button
                              onClick={() => setSelectedEntityId(firstDegree.id)}
                              className="text-[10px] text-stone-400 hover:text-white flex items-center gap-1"
                            >
                              <span>Via: {firstDegree.label}</span>
                            </button>
                            <button
                              onClick={() => setSelectedEntityId(secondDegree.id)}
                              className="px-2 py-0.5 bg-sky-500/20 hover:bg-sky-500 hover:text-black border border-sky-500/40 text-sky-300 text-[10px] rounded font-bold transition-colors"
                            >
                              Pivot to {secondDegree.label}
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODE 2: FOCUSED STARBURST CANVAS GRAPH                    */}
      {/* ======================================================== */}
      {viewMode === 'starburst' && (
        <div className="relative bg-stone-950 min-h-[560px] flex flex-col items-center justify-center p-2">
          <canvas ref={canvasRef} className="w-full h-full cursor-pointer rounded-lg" />

          {/* Interactive Legend & Node Selector */}
          <div className="absolute top-4 left-4 bg-stone-900/90 border border-stone-800 rounded-lg p-3 backdrop-blur-md text-xs font-mono max-w-xs space-y-1">
            <div className="font-bold text-white flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>Center: {selectedNode.label}</span>
            </div>
            <p className="text-[10px] text-stone-400">
              Zero-clutter radial focus. Click any orbiting satellite node to make it the new epicenter.
            </p>
          </div>

          <div className="absolute bottom-4 left-4 right-4 bg-stone-900/90 border border-stone-800 rounded-lg p-2.5 backdrop-blur-md text-[11px] font-mono flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> Board Overlaps
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Cross-Equity
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Debt Syndicates
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" /> Contracts &amp; PPA
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-400 inline-block" /> Broker Desks
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-lime-400 inline-block" /> Statutory Auditors
              </span>
            </div>

            <button
              onClick={() => setViewMode('dossier')}
              className="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-black font-bold text-xs rounded transition-colors"
            >
              Switch to Tabular Dossier
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODE 3: CROSS-ENTITY HEATMAP GRID                        */}
      {/* ======================================================== */}
      {viewMode === 'heatmap' && (
        <div className="p-4 space-y-4 font-mono text-xs">
          <div className="p-3 bg-stone-900/60 border border-stone-800 rounded-lg flex items-center justify-between">
            <div>
              <h4 className="font-bold text-white text-sm font-sans">
                Inter-Institutional Relationship Matrix Cross-Grid
              </h4>
              <p className="text-stone-400 text-[11px] font-sans">
                Direct cross-tabulation of verified governance, promoter equity, syndicate debt, and broker flows.
              </p>
            </div>
            <button
              onClick={() => setViewMode('dossier')}
              className="px-2.5 py-1 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded text-xs transition-colors"
            >
              Back to Dossier
            </button>
          </div>

          <div className="overflow-x-auto border border-stone-800 rounded-lg bg-stone-950">
            <table className="w-full text-center border-collapse text-[11px]">
              <thead>
                <tr className="bg-stone-900 text-stone-400 border-b border-stone-800">
                  <th className="p-2 text-left sticky left-0 bg-stone-900 z-10">Entity</th>
                  {topHeatmapNodes.map((n) => (
                    <th key={n.id} className="p-2 font-bold text-white whitespace-nowrap">
                      {n.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-900">
                {topHeatmapNodes.map((rowNode) => (
                  <tr key={rowNode.id} className="hover:bg-stone-900/30">
                    <td className="p-2 font-bold text-white text-left sticky left-0 bg-stone-950 z-10 border-r border-stone-800 whitespace-nowrap">
                      {rowNode.label}
                    </td>
                    {topHeatmapNodes.map((colNode) => {
                      if (rowNode.id === colNode.id) {
                        return <td key={colNode.id} className="p-2 text-stone-700 bg-stone-900/20">—</td>;
                      }

                      const edge = relationshipEdges.find(
                        (e) =>
                          (e.source === rowNode.id && e.target === colNode.id) ||
                          (e.source === colNode.id && e.target === rowNode.id)
                      );

                      if (!edge) {
                        return <td key={colNode.id} className="p-2 text-stone-800">·</td>;
                      }

                      const typeConfig = RELATIONSHIP_TYPES[edge.type];
                      return (
                        <td key={colNode.id} className="p-1">
                          <div
                            onClick={() => {
                              setSelectedEntityId(rowNode.id);
                              setViewMode('dossier');
                            }}
                            className="px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer transition-transform hover:scale-105 truncate max-w-[95px]"
                            style={{ backgroundColor: `${typeConfig.color}25`, color: typeConfig.color }}
                            title={`${edge.label}: ${edge.description}`}
                          >
                            {edge.label}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODE 4: EVIDENTIARY PATH TRACER                          */}
      {/* ======================================================== */}
      {viewMode === 'pathtracer' && (
        <div className="p-6 space-y-6 font-mono text-xs max-w-4xl mx-auto">
          <div className="p-4 bg-stone-900/80 border border-stone-800 rounded-lg space-y-3">
            <div>
              <h4 className="font-bold text-white text-sm font-sans flex items-center gap-2">
                <Compass className="w-4 h-4 text-sky-400" />
                <span>2-Point Evidentiary Path Tracer</span>
              </h4>
              <p className="text-stone-400 text-xs font-sans mt-0.5">
                Calculate the degrees of separation and discover connecting directorships, equity cross-holdings, or debt facilities between any two entities in the NEPSE ecosystem.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1">
                <label className="text-[10px] text-stone-400 uppercase font-bold">Source Entity A</label>
                <select
                  value={pathSource}
                  onChange={(e) => setPathSource(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-700 rounded p-2 text-stone-200 text-xs"
                >
                  {entityNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label} ({n.type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-stone-400 uppercase font-bold">Target Entity B</label>
                <select
                  value={pathTarget}
                  onChange={(e) => setPathTarget(e.target.value)}
                  className="w-full bg-stone-950 border border-stone-700 rounded p-2 text-stone-200 text-xs"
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
              onClick={handleTracePath}
              className="w-full py-2 bg-sky-500 hover:bg-sky-400 text-black font-bold rounded text-xs transition-colors flex items-center justify-center gap-2 shadow-lg"
            >
              <Compass className="w-4 h-4" />
              <span>Trace Evidentiary Path</span>
            </button>
          </div>

          {activePath && (
            <div className="p-4 bg-sky-950/30 border border-sky-800/60 rounded-xl space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-sky-800/50">
                <span className="text-sky-300 font-bold text-sm">
                  Chain Discovered: {activePath.degreesOfSeparation} Degree(s) of Separation
                </span>
                <span className="text-stone-400 text-xs">{activePath.nodes.length} Nodes</span>
              </div>

              <p className="text-xs text-stone-300 font-sans leading-relaxed">{activePath.summary}</p>

              {/* Step-by-Step Chain Trace */}
              <div className="space-y-2 pt-2">
                {activePath.edges.map((edge, idx) => {
                  const fromNode = activePath.nodes[idx];
                  const toNode = activePath.nodes[idx + 1];
                  const typeConfig = RELATIONSHIP_TYPES[edge.type];

                  return (
                    <div
                      key={edge.id}
                      className="p-3 bg-stone-900 border border-stone-800 rounded-lg flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-5 h-5 rounded-full bg-stone-800 flex items-center justify-center font-bold text-sky-400 text-xs">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white">{fromNode.label}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-stone-500" />
                            <span className="font-bold text-white">{toNode.label}</span>
                          </div>
                          <p className="text-[11px] text-stone-400 font-sans mt-0.5">{edge.description}</p>
                        </div>
                      </div>

                      <div className="text-right">
                        <span
                          className="text-[10px] px-2 py-0.5 rounded font-bold"
                          style={{ backgroundColor: `${typeConfig.color}25`, color: typeConfig.color }}
                        >
                          {edge.label}
                        </span>
                        <div className="text-[10px] text-stone-500 mt-1">{edge.evidence}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
