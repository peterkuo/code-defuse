// Original programmatic PNG artwork for Code Defuse (180 / 192 / 512).
// Anodized slate casing, subtle cream bevel, precision timer LED bar, and cut crimson wire.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function blend(dst, src, a) {
  const inv = 1 - a;
  return [
    Math.round(dst[0] * inv + src[0] * a),
    Math.round(dst[1] * inv + src[1] * a),
    Math.round(dst[2] * inv + src[2] * a)
  ];
}

function sdfRoundBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdfSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const wx = px - ax, wy = py - ay;
  const t = clamp((wx * vx + wy * vy) / (vx * vx + vy * vy), 0, 1);
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function drawIcon(n) {
  const bg = [30, 35, 38];        // #1e2326 anodized slate
  const casing = [44, 51, 56];    // #2c3338 panel
  const bevel = [78, 88, 95];     // subtle brushed edge
  const cream = [244, 241, 234];  // #f4f1ea warm technical accent
  const crimson = [214, 67, 56];  // #d64338 cut wire
  const amber = [240, 180, 41];   // #f0b429 amber wire / LED
  const emerald = [34, 197, 94];  // #22c55e safe LED
  const blue = [48, 108, 178];    // #306cb2 cobalt wire
  const recess = [18, 22, 24];    // timer screen recess

  const raw = Buffer.alloc((n * 3 + 1) * n);
  const aa = 1 / n;

  for (let y = 0; y < n; y++) {
    raw[y * (n * 3 + 1)] = 0;
    const ny = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5) / n;
      let col = bg;

      // Subtle inner housing panel
      const panelD = sdfRoundBox(nx, ny, 0.5, 0.5, 0.40, 0.40, 0.09);
      if (panelD < aa) col = blend(col, casing, clamp(0.5 - panelD / aa, 0, 1));
      const borderD = Math.abs(panelD) - 0.008;
      if (borderD < aa) col = blend(col, bevel, clamp(0.5 - borderD / aa, 0, 1));

      // Corner rivets
      for (const [rx, ry] of [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]]) {
        const rd = Math.hypot(nx - rx, ny - ry) - 0.022;
        if (rd < aa) col = blend(col, bevel, clamp(0.5 - rd / aa, 0, 1));
      }

      // Top LED countdown readout recess
      const screenD = sdfRoundBox(nx, ny, 0.44, 0.30, 0.22, 0.095, 0.028);
      if (screenD < aa) col = blend(col, recess, clamp(0.5 - screenD / aa, 0, 1));

      // Minimalist 3-bar LED readout ticks inside screen (no blurry text)
      const bars = [
        [0.31, 0.30, 0.026, 0.052, crimson],
        [0.39, 0.30, 0.026, 0.052, crimson],
        [0.48, 0.30, 0.026, 0.052, crimson],
        [0.56, 0.30, 0.026, 0.052, crimson]
      ];
      for (const [bx, by, hw, hh, bc] of bars) {
        const bd = sdfRoundBox(nx, ny, bx, by, hw, hh, 0.01);
        if (bd < aa) col = blend(col, bc, clamp(0.5 - bd / aa, 0, 1));
      }

      // Green armed/solved pip at top right
      const ledD = Math.hypot(nx - 0.74, ny - 0.30) - 0.044;
      if (ledD < aa) col = blend(col, emerald, clamp(0.5 - ledD / aa, 0, 1));
      const ledHi = Math.hypot(nx - 0.728, ny - 0.285) - 0.014;
      if (ledHi < aa) col = blend(col, cream, clamp(0.5 - ledHi / aa, 0, 1) * 0.65);

      // Left & right wire terminal rails
      for (const tx of [0.21, 0.79]) {
        const td = sdfRoundBox(nx, ny, tx, 0.62, 0.036, 0.165, 0.018);
        if (td < aa) col = blend(col, bevel, clamp(0.5 - td / aa, 0, 1));
      }

      // Wire 1 (top): Cobalt intact
      const w1 = sdfSegment(nx, ny, 0.24, 0.51, 0.76, 0.51) - 0.024;
      if (w1 < aa) col = blend(col, blue, clamp(0.5 - w1 / aa, 0, 1));

      // Wire 2 (middle): Crimson SNIPPED cleanly with crisp gap
      const w2a = sdfSegment(nx, ny, 0.24, 0.62, 0.43, 0.60) - 0.026;
      const w2b = sdfSegment(nx, ny, 0.57, 0.65, 0.76, 0.62) - 0.026;
      if (w2a < aa) col = blend(col, crimson, clamp(0.5 - w2a / aa, 0, 1));
      if (w2b < aa) col = blend(col, crimson, clamp(0.5 - w2b / aa, 0, 1));
      // Cream snip flash sparks around gap
      const sp1 = sdfSegment(nx, ny, 0.47, 0.54, 0.50, 0.58) - 0.008;
      const sp2 = sdfSegment(nx, ny, 0.51, 0.68, 0.54, 0.72) - 0.008;
      if (sp1 < aa) col = blend(col, cream, clamp(0.5 - sp1 / aa, 0, 1));
      if (sp2 < aa) col = blend(col, cream, clamp(0.5 - sp2 / aa, 0, 1));

      // Wire 3 (bottom): Amber intact
      const w3 = sdfSegment(nx, ny, 0.24, 0.73, 0.76, 0.73) - 0.024;
      if (w3 < aa) col = blend(col, amber, clamp(0.5 - w3 / aa, 0, 1));

      // Copper exposed ends at cut gap
      for (const [cx, cy] of [[0.435, 0.60], [0.565, 0.65]]) {
        const cd = Math.hypot(nx - cx, ny - cy) - 0.015;
        if (cd < aa) col = blend(col, cream, clamp(0.5 - cd / aa, 0, 1));
      }

      const off = y * (n * 3 + 1) + 1 + x * 3;
      raw[off] = col[0];
      raw[off + 1] = col[1];
      raw[off + 2] = col[2];
    }
  }

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  writeFileSync(`icons/app-${n}.png`, drawIcon(n));
}
console.log('Generated icons/app-{180,192,512}.png');
