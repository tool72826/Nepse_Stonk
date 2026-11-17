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
      return 1.0 + Math.min(8.0, (stock.marketCapCrores / 16000) * 7.5);
    case 'turnover':
      return 1.0 + Math.min(8.0, (stock.turnover / 250000000) * 7.5);
    case 'volume':
      return 1.0 + Math.min(8.0, (stock.volume / 800000) * 7.5);
    case 'change_percent':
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
  if (stocks.length === 0) return result;

  const expandFactor = 1 + explodedAmount * 0.45;

  if (mode === 'sector_city') {
    const sectorsMap = new Map<NepseSector, NepseStock[]>();
    for (const stock of stocks) {
      if (!sectorsMap.has(stock.sector)) {
        sectorsMap.set(stock.sector, []);
      }
      sectorsMap.get(stock.sector)!.push(stock);
    }

    const sectorKeys = Array.from(sectorsMap.keys());
    const sectorCount = Math.max(1, sectorKeys.length);
    const districtRadius = Math.max(26, 20 + sectorCount * 2.4 + Math.sqrt(stocks.length) * 0.9) * expandFactor;

    sectorKeys.forEach((sector, sIdx) => {
      const sectorStocks = sectorsMap.get(sector)!;
      const angle = (sIdx / sectorCount) * Math.PI * 2;
      const districtCenterX = Math.cos(angle) * districtRadius;
      const districtCenterZ = Math.sin(angle) * districtRadius;

      const cols = Math.max(2, Math.min(7, Math.ceil(Math.sqrt(sectorStocks.length))));
      const totalRows = Math.ceil(sectorStocks.length / cols);
      const spacing = 3.5 * (1 + explodedAmount * 0.25);

      sectorStocks.forEach((st, idx) => {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const offsetX = (col - (cols - 1) / 2) * spacing;
        const offsetZ = (row - (totalRows - 1) / 2) * spacing;

        const height = computeBlockHeight(st, metric);
        const yOffset = height / 2 + explodedAmount * (st.changePercent > 0 ? 7.5 : 1.5);

        const x = districtCenterX + offsetX;
        const z = districtCenterZ + offsetZ;

        result.set(st.symbol, {
          position: [x, yOffset, z],
          size: [2.7, height, 2.7],
          color: st.changePercent >= 0 ? '#10b981' : '#f43f5e'
        });
      });
    });
  } else if (mode === 'treemap') {
    const sorted = [...stocks].sort((a, b) => b.marketCapCrores - a.marketCapCrores);
    const cols = Math.max(5, Math.ceil(Math.sqrt(sorted.length)));
    const spacing = 4.0 * (1 + explodedAmount * 0.35);
    const totalRows = Math.ceil(sorted.length / cols);

    sorted.forEach((st, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;

      const x = (col - (cols - 1) / 2) * spacing;
      const z = (row - (totalRows - 1) / 2) * spacing + 4;

      const height = computeBlockHeight(st, metric);
      const baseSize = 2.2 + Math.min(1.6, (st.marketCapCrores / 16000) * 1.4);
      const yOffset = height / 2 + explodedAmount * Math.min(9.0, idx * 0.08);

      result.set(st.symbol, {
        position: [x, yOffset, z],
        size: [baseSize, height, baseSize],
        color: st.changePercent >= 0 ? '#10b981' : '#f43f5e'
      });
    });
  } else if (mode === 'matrix') {
    const sorted = [...stocks].sort((a, b) => {
      if (metric === 'market_cap') return b.marketCapCrores - a.marketCapCrores;
      if (metric === 'turnover') return b.turnover - a.turnover;
      if (metric === 'volume') return b.volume - a.volume;
      return b.changePercent - a.changePercent;
    });

    const cols = Math.max(6, Math.ceil(Math.sqrt(sorted.length) * 1.25));
    const spacing = 3.7 * (1 + explodedAmount * 0.35);
    const totalRows = Math.ceil(sorted.length / cols);

    sorted.forEach((st, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;

      const x = (col - (cols - 1) / 2) * spacing;
      const z = (row - (totalRows - 1) / 2) * spacing;

      const height = computeBlockHeight(st, metric);
      const yOffset = height / 2 + explodedAmount * (row * 0.9);

      result.set(st.symbol, {
        position: [x, yOffset, z],
        size: [2.85, height, 2.85],
        color: st.changePercent >= 0 ? '#10b981' : '#f43f5e'
      });
    });
  } else if (mode === 'amphitheater') {
    let radius = 10 * expandFactor;
    let count = 8;
    let tierHeight = 0;
    let currentStockIndex = 0;

    while (currentStockIndex < stocks.length) {
      for (let i = 0; i < count && currentStockIndex < stocks.length; i++) {
        const st = stocks[currentStockIndex];
        const angle = (i / count) * Math.PI * 2;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;

        const height = computeBlockHeight(st, metric);
        const yOffset = tierHeight + height / 2 + explodedAmount * tierHeight * 1.6;

        result.set(st.symbol, {
          position: [x, yOffset, z],
          size: [2.7, height, 2.7],
          color: st.changePercent >= 0 ? '#10b981' : '#f43f5e'
        });
        currentStockIndex++;
      }
      radius += 6.2 * (1 + explodedAmount * 0.25);
      count += 7;
      tierHeight += 1.25;
    }
  } else if (mode === 'factor_space') {
    const sorted = [...stocks].sort((a, b) => b.marketCapCrores - a.marketCapCrores);
    sorted.forEach((st) => {
      const logCap = Math.log10(Math.max(100, st.marketCapCrores));
      const x = ((logCap - 2.8) / 1.5) * 44 * expandFactor;

      const hash = st.symbol.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
      const pseudoSmr = Math.max(-0.9, Math.min(0.9, st.changePercent / 6 + ((hash % 10) - 5) * 0.08));
      const z = pseudoSmr * 22 * expandFactor;

      const height = computeBlockHeight(st, metric);
      const volHeight = Math.abs(st.changePercent) * 1.8;
      const yOffset = height / 2 + volHeight + explodedAmount * 7.5;

      const isLiquidityBlackHole = st.volume < 20000 && st.marketCapCrores > 1000;

      let color = st.changePercent >= 0 ? '#10b981' : '#f43f5e';
      if (isLiquidityBlackHole) {
        color = '#f59e0b';
      }

      result.set(st.symbol, {
        position: [x, yOffset, z],
        size: [3.0, height, 3.0],
        color
      });
    });
  }

  return result;
}
