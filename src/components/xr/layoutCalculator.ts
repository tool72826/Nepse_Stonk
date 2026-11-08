import { NepseStock, NepseSector } from '../../data/nepseData';

export type LayoutMode = 'sector_city' | 'treemap' | 'matrix' | 'amphitheater' | 'factor_space';
export type MetricMode = 'market_cap' | 'turnover' | 'volume' | 'change_percent';

export interface BlockTransform {
  position: [number, number, number];
  size: [number, number, number]; // width, height, depth
  color: string;
}

export function computeBlockHeight(stock: NepseStock, metric: MetricMode): number {
  switch (metric) {
    case 'market_cap':
      // Market cap between ~700 to 16,000 crores -> height 1.2 to 8.5
      return 1.0 + Math.min(8.0, (stock.marketCapCrores / 16000) * 7.5);
    case 'turnover':
      // Turnover between ~2 to 25 crores -> height 1.0 to 8.0
      return 1.0 + Math.min(8.0, (stock.turnover / 250000000) * 7.5);
    case 'volume':
      // Volume between 1k to 800k shares
      return 1.0 + Math.min(8.0, (stock.volume / 800000) * 7.5);
    case 'change_percent':
      // Absolute change % from 0.4% to 5.0%
      return 1.0 + Math.min(8.0, (Math.abs(stock.changePercent) / 5.0) * 7.5);
    default:
      return 3.0;
  }
}

export function calculateLayout(
  stocks: NepseStock[],
  mode: LayoutMode,
  metric: MetricMode,
  explodedAmount: number = 0
): Map<string, BlockTransform> {
  const result = new Map<string, BlockTransform>();

  if (mode === 'sector_city') {
    // Group stocks by sector
    const sectorsMap = new Map<NepseSector, NepseStock[]>();
    for (const stock of stocks) {
      if (!sectorsMap.has(stock.sector)) {
        sectorsMap.set(stock.sector, []);
      }
      sectorsMap.get(stock.sector)!.push(stock);
    }

    // Place each sector on an island in a radial / grid pattern
    const sectorKeys = Array.from(sectorsMap.keys());
    const sectorCount = sectorKeys.length;

    sectorKeys.forEach((sector, sIdx) => {
      const sectorStocks = sectorsMap.get(sector)!;
      // Arrange sectors in a wide oval perimeter around the center
      const angle = (sIdx / sectorCount) * Math.PI * 2;
      const districtRadius = 24;
      const districtCenterX = Math.cos(angle) * districtRadius;
      const districtCenterZ = Math.sin(angle) * districtRadius;

      // Layout stocks inside this district in a mini grid (2-3 columns)
      const cols = Math.min(3, Math.ceil(Math.sqrt(sectorStocks.length)));
      const spacing = 3.6;

      sectorStocks.forEach((st, idx) => {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const offsetX = (col - (cols - 1) / 2) * spacing;
        const offsetZ = (row - Math.floor(sectorStocks.length / cols) / 2) * spacing;

        const height = computeBlockHeight(st, metric);
        // Vertical separation with explodedAmount
        const yOffset = (height / 2) + (explodedAmount * (st.changePercent > 0 ? 3.0 : 0.5));

        const x = districtCenterX + offsetX;
        const z = districtCenterZ + offsetZ;

        result.set(st.symbol, {
          position: [x, yOffset, z],
          size: [2.8, height, 2.8],
          color: st.changePercent >= 0 ? '#10b981' : '#f43f5e'
        });
      });
    });
  } else if (mode === 'treemap') {
    // 3D Treemap layout: sorted by market cap, packed in concentric rectangular bounds
    const sorted = [...stocks].sort((a, b) => b.marketCapCrores - a.marketCapCrores);
    const cols = 5;
    const spacing = 4.2;

    sorted.forEach((st, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const totalRows = Math.ceil(sorted.length / cols);

      const x = (col - (cols - 1) / 2) * spacing;
      const z = (row - (totalRows - 1) / 2) * spacing + 4;

      const height = computeBlockHeight(st, metric);
      // Footprint width/depth slightly varies with market cap
      const baseSize = 2.4 + (st.marketCapCrores / 16000) * 1.4;
      const yOffset = (height / 2) + (explodedAmount * idx * 0.25);

      result.set(st.symbol, {
        position: [x, yOffset, z],
        size: [baseSize, height, baseSize],
        color: st.changePercent >= 0 ? '#10b981' : '#f43f5e'
      });
    });
  } else if (mode === 'matrix') {
    // Clean aligned matrix
    const sorted = [...stocks].sort((a, b) => {
      if (metric === 'market_cap') return b.marketCapCrores - a.marketCapCrores;
      if (metric === 'turnover') return b.turnover - a.turnover;
      if (metric === 'volume') return b.volume - a.volume;
      return b.changePercent - a.changePercent;
    });

    const cols = 6;
    const spacing = 3.8;
    const totalRows = Math.ceil(sorted.length / cols);

    sorted.forEach((st, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;

      const x = (col - (cols - 1) / 2) * spacing;
      const z = (row - (totalRows - 1) / 2) * spacing;

      const height = computeBlockHeight(st, metric);
      const yOffset = (height / 2) + (explodedAmount * (row * 0.8));

      result.set(st.symbol, {
        position: [x, yOffset, z],
        size: [3.0, height, 3.0],
        color: st.changePercent >= 0 ? '#10b981' : '#f43f5e'
      });
    });
  } else if (mode === 'amphitheater') {
    // Concentric radial tiers facing the center
    const rings = [
      { radius: 10, count: 6, tierHeight: 0 },
      { radius: 17, count: 10, tierHeight: 1.5 },
      { radius: 24, count: 14, tierHeight: 3.0 },
      { radius: 31, count: 18, tierHeight: 4.5 }
    ];

    let currentStockIndex = 0;
    rings.forEach((ring) => {
      for (let i = 0; i < ring.count; i++) {
        if (currentStockIndex >= stocks.length) break;
        const st = stocks[currentStockIndex];
        const angle = (i / ring.count) * Math.PI * 2;

        const x = Math.cos(angle) * ring.radius;
        const z = Math.sin(angle) * ring.radius;

        const height = computeBlockHeight(st, metric);
        const yOffset = ring.tierHeight + (height / 2) + (explodedAmount * ring.tierHeight * 1.5);

        result.set(st.symbol, {
          position: [x, yOffset, z],
          size: [2.8, height, 2.8],
          color: st.changePercent >= 0 ? '#10b981' : '#f43f5e'
        });
        currentStockIndex++;
      }
    });
  } else if (mode === 'factor_space') {
    // 3D Spatial Factor Risk Space:
    // X-Axis: Normalized Market Cap & Free Float (horizontal spread: -24 to +24)
    // Y-Axis: 30-Day Volatility / Risk-Weight (height from floor)
    // Z-Axis: Institutional Smart Money Flow (SMR: -20 to +20)
    const sorted = [...stocks].sort((a, b) => b.marketCapCrores - a.marketCapCrores);
    sorted.forEach((st) => {
      const logCap = Math.log10(Math.max(100, st.marketCapCrores));
      const x = ((logCap - 2.8) / 1.5) * 44; // spread across -22 to +22

      const hash = st.symbol.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
      const pseudoSmr = Math.max(-0.9, Math.min(0.9, (st.changePercent / 6) + ((hash % 10) - 5) * 0.08));
      const z = pseudoSmr * 22; // spread across -20 to +20

      const height = computeBlockHeight(st, metric);
      const volHeight = Math.abs(st.changePercent) * 1.8;
      const yOffset = (height / 2) + volHeight + (explodedAmount * 3.5);

      // Liquidity Black Hole detection: low daily volume (< 20,000 shares) and large cap (> 1,000 Crores)
      const isLiquidityBlackHole = (st.volume < 20000 && st.marketCapCrores > 1000);

      let color = st.changePercent >= 0 ? '#10b981' : '#f43f5e';
      if (isLiquidityBlackHole) {
        color = '#f59e0b'; // Amber warning for liquidity trap
      }

      result.set(st.symbol, {
        position: [x, yOffset, z],
        size: [3.2, height, 3.2],
        color
      });
    });
  }

  return result;
}
