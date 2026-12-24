'use strict';
/* Pasteup theme: everything that gives the app and its templates their look lives here.
   Change the colors, fonts, patterns, art and brand defaults in this file to restyle the whole tool.
   Loaded first; the drawing functions use app.js helpers only when called. */

// ---------- colors: key → hex. Templates refer to the keys, so changing a hex restyles every template ----------
const C = {
  ruby: '#E3203B', cobalt: '#2447D8', sky: '#8FD3EE', mat: '#2FAE7B', wax: '#FFC933', tang: '#FF7F2A', blush: '#FF9EBB',
  board: '#F3F7F8', ink: '#1B2440', black: '#000000', white: '#FFFFFF',
};
const NAMES = { ruby: 'Ruby', cobalt: 'Cobalt', sky: 'Sky', mat: 'Mat green', wax: 'Wax yellow', tang: 'Tangerine', blush: 'Blush', board: 'Board', ink: 'Ink', black: 'Black', white: 'White' };
const SWATCH = ['board', 'ink', 'ruby', 'cobalt', 'sky', 'mat', 'wax', 'tang', 'blush', 'black', 'white'];
// colors that need dark text on top
const LIGHT_COLORS = ['board', 'white', 'sky', 'mat', 'wax', 'tang', 'blush'];

// ---------- fonts: load them in index.html, then name them here ----------
const FONTS = {
  display: { family: 'Caprasimo', weight: 400, ls: -0.01, lh: 1.0, label: 'Caprasimo' },
  sans: { family: 'Figtree', weight: 600, ls: -0.01, lh: 1.15, label: 'Figtree SemiBold' },
  body: { family: 'Figtree', weight: 400, ls: 0, lh: 1.35, label: 'Figtree Regular' },
  label: { family: 'Figtree', weight: 700, ls: 0, lh: 1.3, label: 'Figtree Bold' },
  pixel: { family: '"Press Start 2P"', weight: 400, ls: 0, lh: 1.45, label: 'Pixel' },
};
const CODE_FONT = '"JetBrains Mono"';
const FONT_LOADS = ['400 40px Caprasimo', '400 40px Figtree', '500 40px Figtree', '600 40px Figtree', '700 40px Figtree', '400 40px "JetBrains Mono"', '400 20px "Press Start 2P"'];

// ---------- art: stand-in portraits and props. Swap the files in art/, or add more lines ----------
const PEOPLE = [1, 2, 3, 4, 5].map(n => `art/person-${n}.svg`);
const PEEP = { p1: PEOPLE[0], p2: PEOPLE[1], p3: PEOPLE[2], p4: PEOPLE[3], p5: PEOPLE[4] };
const PROPS = [['scissors', 'Scissors'], ['tape', 'Tape roll'], ['pencil', 'Pencil'], ['burst', 'Burst']].map(([n, l]) => ({ src: `art/${n}.svg`, label: l }));

// ---------- your brand: the name and logo that templates use. People can change both in the app ----------
const Brand = {
  get data() { try { return { name: 'Your brand', logo: null, ...JSON.parse(localStorage.getItem('pasteup-brand') || '{}') }; } catch { return { name: 'Your brand', logo: null }; } },
  set(p) { try { localStorage.setItem('pasteup-brand', JSON.stringify({ ...this.data, ...p })); return true; } catch { return false; } },
};
const LOGO_AR = 0.2; // the logo box is five times as wide as it is tall
function drawLogo(c, x, y, w, color) {
  const h = w * LOGO_AR, b = Brand.data;
  if (b.logo) { const im = img(b.logo); if (im) placeFit(c, im, x, y, w, h, 'contain', 0, 0.5); return; }
  const m = h * 0.86, my = y + (h - m) / 2;
  c.fillStyle = C.sky; c.fillRect(x, my + m * 0.2, m * 0.68, m * 0.8);
  c.fillStyle = C.ruby; c.fillRect(x + m * 0.3, my, m * 0.7, m * 0.7);
  c.fillStyle = C.ink; c.fillRect(x + m * 0.3, my + m * 0.2, m * 0.38, m * 0.5);
  const room = w - m * 1.3; let s = h * 0.78;
  c.letterSpacing = '0px'; c.font = `${FONTS.display.weight} ${s}px ${FONTS.display.family}`;
  const tw = c.measureText(b.name).width; if (tw > room) { s *= room / tw; c.font = `${FONTS.display.weight} ${s}px ${FONTS.display.family}`; }
  c.fillStyle = hex(color); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(b.name, x + m * 1.3, y + h / 2 + s * 0.04);
}

// ---------- halftone backgrounds: a flat color with dots that grow towards the bottom ----------
const TINTS = ['ruby', 'cobalt', 'sky', 'mat', 'wax', 'tang', 'blush', 'board', 'ink'];
const TINT_DOTS = { ruby: '#B5152D', cobalt: '#1A36AB', sky: '#5FB9DC', mat: '#1F8E62', wax: '#F5AE00', tang: '#E8620C', blush: '#F77BA0', board: '#C9DCE4', ink: '#2E3C68' };
function fillTint(c, key, x, y, w, h, dots = true) {
  c.fillStyle = hex(key); c.fillRect(x, y, w, h); if (!dots) return;
  const step = Math.max(3, Math.min(w, h) / 30), rows = Math.ceil(h / (step / 2)) + 1; c.fillStyle = TINT_DOTS[key] || 'rgba(0,0,0,0.15)'; c.beginPath();
  for (let r = 0; r < rows; r++) {
    const t = (r * step / 2) / h, rad = step * 0.5 * Math.max(0, (t - 0.45) / 0.55); if (rad < step * 0.04) continue;
    for (let px = x + (r % 2 ? step / 2 : 0); px <= x + w + step; px += step) { const py = y + r * step / 2; c.moveTo(px + rad, py); c.arc(px, py, rad, 0, Math.PI * 2); }
  }
  c.fill();
}

// ---------- patterns: drawn in code, so they are sharp at every size. Each one takes (canvas, width, height) ----------
const PATTERNS = {
  'Cutting mat'(c, W, H) {
    c.fillStyle = '#17614F'; c.fillRect(0, 0, W, H); const s = Math.min(W, H) / 24;
    for (let i = 0; i * s <= Math.max(W, H); i++) {
      c.strokeStyle = i % 4 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.30)'; c.lineWidth = Math.max(1, s * (i % 4 ? 0.03 : 0.05));
      c.beginPath(); if (i * s <= W) { c.moveTo(i * s, 0); c.lineTo(i * s, H); } if (i * s <= H) { c.moveTo(0, i * s); c.lineTo(W, i * s); } c.stroke();
    }
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.moveTo(0, H); c.lineTo(H, 0); c.moveTo(W, H); c.lineTo(W - H * 0.577, 0); c.stroke();
  },
  'Overprint'(c, W, H) {
    const m = Math.min(W, H); c.fillStyle = C.cobalt; c.fillRect(0, 0, W, H);
    const disc = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
    const lens = (a, b, col) => { c.save(); c.beginPath(); c.arc(...a, 0, Math.PI * 2); c.clip(); disc(...b, col); c.restore(); };
    const a = [W * 0.02, H * 0.92, m * 0.5], b = [W * 0.02 + m * 0.52, H * 1.02, m * 0.36], d = [W * 0.98, H * 0.5, m * 0.46], e = [W * 1.0, H * 0.94, m * 0.36];
    disc(...a, C.ruby); disc(...b, '#3D8FE6'); lens(a, b, C.ink); disc(...d, '#3D8FE6'); disc(...e, C.ruby); lens(d, e, C.ink);
  },
  'Ruby film'(c, W, H) {
    c.fillStyle = C.ruby; c.fillRect(0, 0, W, H);
    const poly = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x * W, y * H) : c.moveTo(x * W, y * H)); c.closePath(); c.fill(); };
    poly([[0, 0.62], [0.36, 0.78], [0.3, 1], [0, 1]], '#B5152D'); poly([[0.7, 0], [1, 0], [1, 0.52], [0.88, 0.44]], '#B5152D');
    poly([[0, 0.8], [0.62, 0.92], [0.66, 1], [0, 1]], '#8E0F23'); poly([[0.86, 0], [1, 0], [1, 0.3]], '#8E0F23');
  },
  'Cut paper'(c, W, H) {
    c.fillStyle = C.ink; c.fillRect(0, 0, W, H);
    [['#26355F', 0.52, 0.09, 0.4], ['#2A4494', 0.66, 0.08, 2.1], [C.cobalt, 0.79, 0.06, 3.9], ['#3D6BE8', 0.91, 0.04, 5.2]].forEach(([col, y, a, p]) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 60; i++) { const t = i / 60; c.lineTo(t * W, H * (y + a * Math.sin(t * 5.4 + p) + a * 0.35 * Math.sin(t * 11 + p * 2))); } c.lineTo(W, H); c.closePath(); c.fill();
    });
  },
};
const patCache = new Map();
function drawPattern(c, name, W, H) {
  const k = name + '|' + W + 'x' + H; let p = patCache.get(k);
  if (!p) { p = document.createElement('canvas'); p.width = Math.max(1, Math.round(W)); p.height = Math.max(1, Math.round(H)); (PATTERNS[name] || PATTERNS['Cutting mat'])(p.getContext('2d'), p.width, p.height); if (patCache.size > 24) patCache.clear(); patCache.set(k, p); }
  c.drawImage(p, 0, 0, W, H);
}
