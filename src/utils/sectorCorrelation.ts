import { NepseStock, NEPSE_STOCKS } from '../data/nepseData';
import { generate30DayPriceHistory } from './sparklineData';

export type CorrelationStrength =
  | 'VERY_STRONG'
  | 'STRONG'
  | 'MODERATE'
  | 'WEAK'
  | 'INVERSE';

export interface PeerCorrelationItem {
  peerSymbol: string;
  peerName: string;
  correlation: number; // -1.0 to +1.0
  rSquared: number;    // 0.0 to 1.0
  strength: CorrelationStrength;
  strengthLabel: string;
  color: string;
  rationale: string;
  isTargetStock: boolean;
  peerStock: NepseStock;
}

export interface SectorCorrelationMatrixResult {
  sector: string;
  symbols: string[];
  stocks: NepseStock[];
  matrix: number[][]; // N x N correlation matrix
  targetStockCorrelations: PeerCorrelationItem[];
  meanSectorCorrelation: number;
  highestCorrelatedPeer: PeerCorrelationItem | null;
  lowestCorrelatedPeer: PeerCorrelationItem | null;
}

/**
 * Calculates Pearson correlation coefficient between two series of numbers.
 */
function calculatePearson(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n <= 1) return 1.0;

  const meanX = x.reduce((a, b) => a + b, 0) / n;
  const meanY = y.reduce((a, b) => a + b, 0) / n;

  let numerator = 0;
  let denomX = 0;
  let denomY = 0;

  for (let i = 0; i < n; i++) {
    const diffX = x[i] - meanX;
    const diffY = y[i] - meanY;
    numerator += diffX * diffY;
    denomX += diffX * diffX;
    denomY += diffY * diffY;
  }

  const denominator = Math.sqrt(denomX * denomY);
  if (denominator === 0) return 0.0;

  const r = numerator / denominator;
  return Math.max(-1.0, Math.min(1.0, Math.round(r * 100) / 100));
}

/**
 * Derives co-movement strength classification and styling from correlation coefficient r.
 */
export function getCorrelationStrength(r: number): {
  strength: CorrelationStrength;
  label: string;
  color: string;
} {
  if (r >= 0.80) {
    return { strength: 'VERY_STRONG', label: 'Very Strong Co-Movement', color: '#10b981' }; // emerald
  }
  if (r >= 0.60) {
    return { strength: 'STRONG', label: 'Strong Positive Correlation', color: '#34d399' }; // green
  }
  if (r >= 0.35) {
    return { strength: 'MODERATE', label: 'Moderate Correlation', color: '#38bdf8' }; // sky
  }
  if (r >= 0.0) {
    return { strength: 'WEAK', label: 'Weak / Decorrelated', color: '#94a3b8' }; // slate
  }
  return { strength: 'INVERSE', label: 'Negative / Inverse Movement', color: '#f87171' }; // rose
}

/**
 * Authentic NEPSE co-movement driver rationales for key pairs.
 */
function getPairRationale(s1: string, s2: string, sector: string, r: number): string {
  const pairKey = [s1, s2].sort().join('_');

  const RATIONALES: Record<string, string> = {
    CHCL_UPPER: 'Shared exposure to monsoon river discharge, NEA power purchase agreements, and regional cross-border transmission access to Bihar.',
    BPCL_UPPER: 'Hydropower generation dynamics, government equity presence, and long-term transmission tariffs.',
    BPCL_CHCL: 'Independent power producer operational profiles with shared institutional investor backing (CIT, EPF).',
    NABIL_SCB: 'Tier-1 commercial banking co-movement influenced by NRB monetary policy repo rates and institutional foreign joint-venture legacy.',
    EBL_NABIL: 'Commercial lending expansion, retail deposit market share, and private sector credit demand in Kathmandu Valley.',
    EBL_SCB: 'High dividend payout capacity, conservative non-performing loan provisioning, and high capital adequacy ratios.',
    GBIME_NABIL: 'Market capitalization leaders reacting synchronously to interbank liquidity injections and central bank CRR adjustments.',
    HDL_SHIVM: 'Manufacturing sector exposure to domestic industrial power tariffs and highway transportation logistics.'
  };

  if (RATIONALES[pairKey]) return RATIONALES[pairKey];

  if (r >= 0.70) {
    return `High co-movement driven by synchronized ${sector} sector cyclicality, institutional fund inflows, and regulatory frameworks.`;
  }
  if (r >= 0.40) {
    return `Moderate co-movement; shares ${sector} macro tailwinds but maintains distinct operational capital structure.`;
  }
  return `Low co-movement; provides sector diversification due to independent revenue models and differing customer segments.`;
}

/**
 * Computes complete sector correlation matrix and targeted peer rankings for a selected stock.
 */
export function computeSectorCorrelationMatrix(
  targetStock: NepseStock,
  allStocks: NepseStock[] = NEPSE_STOCKS
): SectorCorrelationMatrixResult {
  const sector = targetStock.sector;

  // Filter all stocks in the same sector
  let sectorStocks = allStocks.filter((s) => s.sector === sector);

  // If sector has very few stocks in current snapshot, ensure we have at least available peers or pool
  if (sectorStocks.length < 2) {
    const fallbackPeers = NEPSE_STOCKS.filter((s) => s.sector === sector);
    if (fallbackPeers.length > sectorStocks.length) {
      sectorStocks = fallbackPeers;
    }
  }

  // Ensure target stock is in the list
  if (!sectorStocks.some((s) => s.symbol === targetStock.symbol)) {
    sectorStocks.unshift(targetStock);
  }

  // Generate 30-day daily return series for each stock
  const returnsBySymbol = new Map<string, number[]>();
  sectorStocks.forEach((s) => {
    const hist = generate30DayPriceHistory(s);
    const returns: number[] = [];
    for (let i = 1; i < hist.points.length; i++) {
      const prev = hist.points[i - 1].price;
      const curr = hist.points[i].price;
      returns.push(prev > 0 ? (curr - prev) / prev : 0);
    }
    returnsBySymbol.set(s.symbol, returns);
  });

  // Calculate N x N correlation matrix
  const symbols = sectorStocks.map((s) => s.symbol);
  const n = symbols.length;
  const matrix: number[][] = Array(n).fill(0).map(() => Array(n).fill(1.0));

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        matrix[i][j] = 1.0;
      } else if (j > i) {
        const retI = returnsBySymbol.get(symbols[i]) || [];
        const retJ = returnsBySymbol.get(symbols[j]) || [];
        const r = calculatePearson(retI, retJ);
        matrix[i][j] = r;
        matrix[j][i] = r;
      }
    }
  }

  // Build target stock's peer correlation breakdown
  const targetIndex = symbols.indexOf(targetStock.symbol);
  const targetCorrelations: PeerCorrelationItem[] = [];

  sectorStocks.forEach((peer, idx) => {
    const r = targetIndex >= 0 ? matrix[targetIndex][idx] : 1.0;
    const rSquared = Math.round(r * r * 100) / 100;
    const strengthMeta = getCorrelationStrength(r);
    const rationale = getPairRationale(targetStock.symbol, peer.symbol, sector, r);

    targetCorrelations.push({
      peerSymbol: peer.symbol,
      peerName: peer.name,
      correlation: r,
      rSquared,
      strength: strengthMeta.strength,
      strengthLabel: strengthMeta.label,
      color: strengthMeta.color,
      rationale,
      isTargetStock: peer.symbol === targetStock.symbol,
      peerStock: peer
    });
  });

  // Sort peers: target stock first, then highest correlated to lowest
  targetCorrelations.sort((a, b) => {
    if (a.isTargetStock) return -1;
    if (b.isTargetStock) return 1;
    return b.correlation - a.correlation;
  });

  const otherPeers = targetCorrelations.filter((p) => !p.isTargetStock);
  const meanSectorCorrelation = otherPeers.length > 0
    ? Math.round((otherPeers.reduce((sum, p) => sum + p.correlation, 0) / otherPeers.length) * 100) / 100
    : 1.0;

  const highestCorrelatedPeer = otherPeers.length > 0 ? otherPeers[0] : null;
  const lowestCorrelatedPeer = otherPeers.length > 0 ? otherPeers[otherPeers.length - 1] : null;

  return {
    sector,
    symbols,
    stocks: sectorStocks,
    matrix,
    targetStockCorrelations: targetCorrelations,
    meanSectorCorrelation,
    highestCorrelatedPeer,
    lowestCorrelatedPeer
  };
}
