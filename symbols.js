'use strict';

// Crisp geometric SVG symbols (zero emoji, zero external assets).
const DEFUSE_SYMBOLS = {
  ring: {
    en: 'Target Ring',
    'zh-TW': '靶心圓',
    svg: '<circle cx="24" cy="24" r="14" fill="none" stroke="currentColor" stroke-width="3.2"/><circle cx="24" cy="24" r="4.5" fill="currentColor"/>'
  },
  tri: {
    en: 'Triangle',
    'zh-TW': '正三角',
    svg: '<polygon points="24,8 40,37 8,37" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/><line x1="24" y1="20" x2="24" y2="30" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'
  },
  diamond: {
    en: 'Diamond',
    'zh-TW': '空心菱形',
    svg: '<polygon points="24,6 40,24 24,42 8,24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/><polygon points="24,16 31,24 24,32 17,24" fill="currentColor"/>'
  },
  bolt: {
    en: 'Bolt',
    'zh-TW': '折角閃電',
    svg: '<polyline points="27,7 14,26 24,26 21,41 35,21 25,21 27,7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>'
  },
  moon: {
    en: 'Crescent',
    'zh-TW': '彎月',
    svg: '<path d="M31 10a15 15 0 1 0 7 25 11.5 11.5 0 0 1-7-25z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/>'
  },
  star: {
    en: 'Four-Star',
    'zh-TW': '四角星',
    svg: '<path d="M24 6 L28.5 19.5 L42 24 L28.5 28.5 L24 42 L19.5 28.5 L6 24 L19.5 19.5 Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>'
  },
  cross: {
    en: 'Crosshair',
    'zh-TW': '十字準星',
    svg: '<line x1="24" y1="8" x2="24" y2="40" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><line x1="8" y1="24" x2="40" y2="24" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="24" cy="24" r="9" fill="none" stroke="currentColor" stroke-width="2.6"/>'
  },
  wave: {
    en: 'Double Wave',
    'zh-TW': '雙波浪',
    svg: '<path d="M7 19 Q15 9 24 19 T41 19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M7 31 Q15 21 24 31 T41 31" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>'
  },
  hex: {
    en: 'Hexagon',
    'zh-TW': '六角螺帽',
    svg: '<polygon points="24,7 38,15.5 38,32.5 24,41 10,32.5 10,15.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/><line x1="17" y1="24" x2="31" y2="24" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'
  },
  glass: {
    en: 'Hourglass',
    'zh-TW': '沙漏',
    svg: '<polygon points="12,9 36,9 24,24" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><polygon points="24,24 36,39 12,39" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>'
  },
  arc: {
    en: 'Bridge Arch',
    'zh-TW': '拱門半環',
    svg: '<path d="M10 34 A14 14 0 0 1 38 34" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><line x1="7" y1="34" x2="41" y2="34" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="currentColor"/>'
  },
  spiral: {
    en: 'Square Coil',
    'zh-TW': '方角迴紋',
    svg: '<polyline points="9,39 9,9 39,9 39,37 16,37 16,16 32,16 32,30 23,30 23,23" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>'
  }
};

function renderSymbolSVG(id, size) {
  const s = DEFUSE_SYMBOLS[id];
  if (!s) return '';
  const px = size ? ` width="${size}" height="${size}"` : '';
  return `<svg viewBox="0 0 48 48"${px} aria-hidden="true">${s.svg}</svg>`;
}

const WIRE_COLOR_META = {
  red: { hex: '#c83b31', stripe: '#f29b93', glyph: '●' },
  blue: { hex: '#2864a8', stripe: '#8ec0f2', glyph: '■' },
  yellow: { hex: '#dca11c', stripe: '#fce08a', glyph: '▲' },
  white: { hex: '#ebe7de', stripe: '#b9b2a4', glyph: '◆' },
  black: { hex: '#343a40', stripe: '#7c858d', glyph: '×' },
  green: { hex: '#2e8655', stripe: '#8fd6ad', glyph: '━' }
};
