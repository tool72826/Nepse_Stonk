import * as THREE from 'three';
import { NepseStock, NEPSE_SECTORS } from '../../data/nepseData';

const MAX_TEXTURE_CACHE_ENTRIES = 600;
const textureCache = new Map<string, THREE.CanvasTexture>();

export function createStockBlockTexture(
  stock: NepseStock,
  anisotropy: number = 4
): THREE.CanvasTexture {
  const cacheKey = `${stock.symbol}_${stock.ltp}_${stock.changePercent.toFixed(2)}`;
  const cached = textureCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (textureCache.size >= MAX_TEXTURE_CACHE_ENTRIES) {
    const oldestKey = textureCache.keys().next().value;
    if (oldestKey) {
      const oldTex = textureCache.get(oldestKey);
      textureCache.delete(oldestKey);
      oldTex?.dispose();
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(0.5, 0.5);

  const isPositive = stock.changePercent >= 0;
  const isNeutral = Math.abs(stock.changePercent) < 0.05;
  const accentColor = isNeutral ? '#94a3b8' : isPositive ? '#10b981' : '#f43f5e';
  const accentDark = isNeutral ? '#334155' : isPositive ? '#064e3b' : '#4c0519';
  const sectorMeta = NEPSE_SECTORS[stock.sector];

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0, '#111827');
  bgGrad.addColorStop(1, '#090d16');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Outer border with accent
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 498);

  // Top header bar with Sector color
  ctx.fillStyle = sectorMeta ? sectorMeta.color : '#3b82f6';
  ctx.fillRect(14, 14, 484, 16);

  // Sector Name Badge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(32, 46, 448, 44);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(stock.sector.toUpperCase(), 48, 68);

  // Symbol Badge
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 68px "Big Shoulders Display", "Instrument Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(stock.symbol, 44, 160);

  // Full Name (truncated)
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px "Instrument Sans", sans-serif';
  let shortName = stock.name;
  if (shortName.length > 24) shortName = shortName.substring(0, 22) + '...';
  ctx.fillText(shortName, 44, 205);

  // Subtle separator line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, 235);
  ctx.lineTo(472, 235);
  ctx.stroke();

  // LTP Price Section (रू in Nepali / NPR)
  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText('LTP (NPR)', 44, 275);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 52px "JetBrains Mono", monospace';
  ctx.fillText(`रू ${stock.ltp.toFixed(1)}`, 44, 335);

  // % Change Box Pill at Bottom
  ctx.fillStyle = accentDark;
  ctx.beginPath();
  ctx.roundRect(40, 380, 432, 84, 16);
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Change % text
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  const prefix = isPositive ? '+' : '';
  const arrow = isPositive ? '▲ ' : '▼ ';
  ctx.fillText(`${arrow}${prefix}${stock.changePercent.toFixed(2)}%`, 256, 436);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, anisotropy);
  texture.needsUpdate = true;
  textureCache.set(cacheKey, texture);

  return texture;
}

export function createNepseMonolithTexture(
  nepseIndex: number,
  changePercent: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#05070c';
  ctx.fillRect(0, 0, 1024, 256);

  // Glowing borders
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 1016, 248);

  // Nepali NEPSE Crest
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 36px "Big Shoulders Display", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NEPAL STOCK EXCHANGE (NEPSE)', 50, 75);

  // Main Index Points
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 80px "JetBrains Mono", monospace';
  ctx.fillText(nepseIndex.toFixed(2), 50, 175);

  // Change Pill
  const isUp = changePercent >= 0;
  ctx.fillStyle = isUp ? '#10b981' : '#f43f5e';
  ctx.font = '700 48px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${isUp ? '▲ +' : '▼ '}${changePercent.toFixed(2)}%`, 970, 140);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px "Instrument Sans", sans-serif';
  ctx.fillText('KATHMANDU FINANCIAL FLOOR', 970, 185);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(2, 1);
  texture.needsUpdate = true;
  return texture;
}

export function createFloorGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#060911';
  ctx.fillRect(0, 0, 256, 256);

  // Grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, 256, 256);

  // Cross center
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(128, 120);
  ctx.lineTo(128, 136);
  ctx.moveTo(120, 128);
  ctx.lineTo(136, 128);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(40, 40);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
