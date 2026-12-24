'use strict';
/* Soft & sweet pack: sparkles, hearts, bows, ribbons, bubble stickers, flowers, highlighter, Y2K chrome,
   plus glitter text, lip-gloss pills, heart icons and scalloped / lace borders.
   Loaded after extras.js and before app.js; like extras.js it only defines things. */

PACKS.soft = { name: 'Soft & sweet', blurb: 'Sparkles, hearts, bows, stickers, flowers and Y2K chrome. Select text for glitter, a tag for lip-gloss, or a photo for a scalloped or lace edge.' };

// ---------- shapes ----------
function heartPath(c, cx, cy, s) {
  const h = s * 0.92, top = cy - h * 0.42;
  c.moveTo(cx, cy + h * 0.5);
  c.bezierCurveTo(cx - s * 0.78, cy + h * 0.02, cx - s * 0.52, top - h * 0.42, cx, top + h * 0.1);
  c.bezierCurveTo(cx + s * 0.52, top - h * 0.42, cx + s * 0.78, cy + h * 0.02, cx, cy + h * 0.5);
  c.closePath();
}
function sparklePath(c, cx, cy, r, k = 0.16) {
  c.moveTo(cx, cy - r);
  c.quadraticCurveTo(cx + r * k, cy - r * k, cx + r, cy); c.quadraticCurveTo(cx + r * k, cy + r * k, cx, cy + r);
  c.quadraticCurveTo(cx - r * k, cy + r * k, cx - r, cy); c.quadraticCurveTo(cx - r * k, cy - r * k, cx, cy - r);
  c.closePath();
}
const mixRGB = (k, to, t) => { const a = hexRGB(k); return `rgb(${a.map((v, i) => Math.round(v + (to[i] - v) * t)).join(',')})`; };
const DARK_INK = LIGHT_COLORS;
function chrome(c, x, y, w, h) {
  const g = c.createLinearGradient(x, y, x + w * 0.35, y + h);
  [[0, '#FFFFFF'], [0.22, '#B9B6B3'], [0.42, '#F4F2F0'], [0.55, '#7E7B78'], [0.74, '#E6E3E0'], [1, '#9C9996']].forEach(([o, col]) => g.addColorStop(o, col));
  return g;
}

// ---------- widgets ----------
Object.assign(WIDGETS, {
  sparkles: {
    pack: 'soft', name: 'Sparkles', box: 'free',
    def: { w: 240, h: 240, size: 24, color: 'wax', count: 5, seed: 3, style: 'cluster' },
    fields: [['style', 'Style', 'seg', [['cluster', 'Cluster'], ['single', 'Single']]], ['count', 'Sparkles', 'range', [2, 12, 1]], ['seed', 'Scatter', 'range', [1, 99, 1]], ['color', 'Color', 'color']],
    draw(c, el) {
      const { x, y, w, h } = el, m = Math.min(w, h), R = rng(el.seed * 17); c.fillStyle = hex(el.color);
      if (el.style === 'single') { c.beginPath(); sparklePath(c, x + w / 2, y + h / 2, m / 2); c.fill(); return; }
      const big = { x: x + w * 0.42, y: y + h * 0.45, r: m * 0.3 }; c.beginPath(); sparklePath(c, big.x, big.y, big.r); c.fill();
      for (let i = 1; i < el.count; i++) {
        let px, py, tries = 0; do { px = x + w * (0.1 + 0.8 * R()); py = y + h * (0.1 + 0.8 * R()); } while (Math.hypot(px - big.x, py - big.y) < big.r * 1.15 && ++tries < 20);
        const r = m * (0.05 + 0.09 * R()); c.beginPath(); if (i % 3 === 0) c.arc(px, py, r * 0.35, 0, Math.PI * 2); else sparklePath(c, px, py, r); c.fill();
      }
    },
  },
  hearts: {
    pack: 'soft', name: 'Hearts', box: 'free',
    def: { w: 200, h: 200, size: 10, color: 'ruby', style: 'solid', seed: 2 },
    fields: [['style', 'Style', 'seg', [['solid', 'Solid'], ['outline', 'Outline'], ['cluster', 'Cluster']]], ['size', 'Outline width', 'range', [2, 40, 1]], ['seed', 'Scatter', 'range', [1, 99, 1]], ['color', 'Color', 'color']],
    draw(c, el) {
      const { x, y, w, h } = el, m = Math.min(w, h), col = hex(el.color);
      const one = (cx, cy, s, rot, outline) => { c.save(); c.translate(cx, cy); c.rotate(rot); c.beginPath(); heartPath(c, 0, 0, s); if (outline) { c.lineWidth = el.size; c.lineJoin = 'round'; c.strokeStyle = col; c.stroke(); } else { c.fillStyle = col; c.fill(); } c.restore(); };
      if (el.style === 'outline') return one(x + w / 2, y + h / 2 + m * 0.03, m * 0.82 - el.size, 0, true);
      if (el.style === 'solid') return one(x + w / 2, y + h / 2 + m * 0.03, m * 0.9, 0, false);
      const R = rng(el.seed * 11); one(x + w * 0.44, y + h * 0.52, m * 0.55, -0.12, false);
      [[0.8, 0.22], [0.18, 0.2], [0.84, 0.72], [0.14, 0.8]].forEach(([fx_, fy], i) => one(x + w * fx_, y + h * fy, m * (0.14 + 0.1 * R()), (R() - 0.5) * 0.8, i % 2 === 1));
    },
  },
  bow: {
    pack: 'soft', name: 'Bow', box: 'free',
    def: { w: 240, h: 160, size: 24, color: 'ruby' },
    fields: [['color', 'Color', 'color']],
    draw(c, el) {
      const { x, y, w, h } = el, cx = x + w / 2, cy = y + h * 0.42, col = hex(el.color), shade = 'rgba(0,0,0,0.16)';
      c.fillStyle = col;
      for (const s of [-1, 1]) { // tails
        c.beginPath(); c.moveTo(cx - s * w * 0.03, cy); c.lineTo(cx - s * w * 0.26, cy + h * 0.56); c.lineTo(cx - s * w * 0.17, cy + h * 0.48); c.lineTo(cx - s * w * 0.11, cy + h * 0.58); c.lineTo(cx + s * w * 0.03, cy + h * 0.08); c.closePath();
        c.fill(); c.fillStyle = shade; c.fill(); c.fillStyle = col;
      }
      for (const s of [-1, 1]) { // loops
        c.beginPath(); c.moveTo(cx, cy);
        c.bezierCurveTo(cx + s * w * 0.22, cy - h * 0.62, cx + s * w * 0.56, cy - h * 0.42, cx + s * w * 0.48, cy);
        c.bezierCurveTo(cx + s * w * 0.44, cy + h * 0.34, cx + s * w * 0.18, cy + h * 0.16, cx, cy); c.fill();
        c.beginPath(); c.moveTo(cx + s * w * 0.06, cy - h * 0.02); c.quadraticCurveTo(cx + s * w * 0.22, cy - h * 0.2, cx + s * w * 0.36, cy - h * 0.06);
        c.lineWidth = Math.max(1, w * 0.012); c.strokeStyle = shade; c.stroke();
      }
      rrect(c, cx - w * 0.065, cy - h * 0.16, w * 0.13, h * 0.32, w * 0.04); c.fill(); c.fillStyle = 'rgba(0,0,0,0.1)'; c.fill();
      rrect(c, cx - w * 0.04, cy - h * 0.12, w * 0.03, h * 0.14, w * 0.015); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
    },
  },
  ribbon: {
    pack: 'soft', name: 'Ribbon banner', box: 'width',
    def: { w: 520, size: 28, text: 'Fan favorite', color: 'ruby' },
    fields: [['text', 'Text', 'text'], ['color', 'Color', 'color'], ['size', 'Size', 'num']],
    measure(el) { return { w: el.w, h: el.size * 2.6 }; },
    draw(c, el) {
      const { x, y, w } = el, h = el.size * 2.6, e = h * 0.7, col = hex(el.color);
      for (const s of [0, 1]) { // tails behind
        const ox = s ? x + w : x, d = s ? -1 : 1;
        c.beginPath(); c.moveTo(ox, y + h * 0.18); c.lineTo(ox + d * e, y + h * 0.18); c.lineTo(ox + d * e, y + h); c.lineTo(ox, y + h); c.lineTo(ox + d * h * 0.3, y + h * 0.59); c.closePath();
        c.fillStyle = col; c.fill(); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fill();
        c.beginPath(); c.moveTo(ox + d * h * 0.45, y + h * 0.82); c.lineTo(ox + d * e, y + h * 0.82); c.lineTo(ox + d * e, y + h); c.closePath(); c.fillStyle = 'rgba(0,0,0,0.45)'; c.fill();
      }
      c.fillStyle = col; c.fillRect(x + h * 0.45, y, w - h * 0.9, h * 0.82);
      fx.mono(c, el.size, 500, 0.06); c.fillStyle = DARK_INK.includes(el.color) ? C.ink : C.white; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(el.text), x + w / 2 + el.size * 0.03, y + h * 0.41 + el.size * 0.04); c.textAlign = 'left';
    },
  },
  bubble: {
    pack: 'soft', name: 'Bubble sticker', box: 'auto',
    def: { size: 44, text: 'omg', color: 'ruby' },
    fields: [['text', 'Text', 'text'], ['color', 'Color', 'color'], ['size', 'Size', 'num']],
    measure(el) { const s = el.size; mctx.font = `${FONTS.display.weight} ${s}px ${FONTS.display.family}`; mctx.letterSpacing = '0px'; return { w: mctx.measureText(el.text).width + s * 1.9, h: s * 2.3 }; },
    draw(c, el) {
      const s = el.size, { w, h } = this.measure(el), m = s * 0.3, bw = w - 2 * m, bh = h - 2 * m;
      c.save(); c.translate(el.x + w / 2, el.y + h / 2); c.rotate(-0.08);
      rrect(c, -bw / 2 - s * 0.14, -bh / 2 - s * 0.14, bw + s * 0.28, bh + s * 0.28, bh); c.fillStyle = C.white; c.fill();
      rrect(c, -bw / 2, -bh / 2, bw, bh, bh / 2); c.fillStyle = hex(el.color); c.fill();
      rrect(c, -bw / 2 + bh * 0.32, -bh / 2 + bh * 0.12, (bw - bh * 0.64) * 0.45, bh * 0.2, bh * 0.1); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
      c.font = `${FONTS.display.weight} ${s}px ${FONTS.display.family}`; c.letterSpacing = '0px'; c.fillStyle = DARK_INK.includes(el.color) ? C.ink : C.white; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(el.text, 0, s * 0.06); c.textAlign = 'left'; c.restore();
    },
  },
  flower: {
    pack: 'soft', name: 'Flower doodle', box: 'free',
    def: { w: 200, h: 200, size: 24, style: 'daisy', petals: 8, color: 'board', center: 'wax' },
    fields: [['style', 'Style', 'seg', [['daisy', 'Daisy'], ['blob', 'Blobby']]], ['petals', 'Petals', 'range', [5, 14, 1]], ['color', 'Petals', 'color'], ['center', 'Center', 'color']],
    draw(c, el) {
      const cx = el.x + el.w / 2, cy = el.y + el.h / 2, R = Math.min(el.w, el.h) / 2, n = Math.round(el.petals);
      c.fillStyle = hex(el.color); c.strokeStyle = 'rgba(27,36,64,0.12)'; c.lineWidth = Math.max(1, R * 0.02);
      if (el.style === 'blob') {
        c.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2, r = R * (0.78 + 0.22 * Math.cos(n * a)); i ? c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
        c.closePath(); c.fill();
      } else for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; c.beginPath(); c.ellipse(cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, R * 0.47, R * 0.19, a, 0, Math.PI * 2); c.fill(); c.stroke(); }
      c.beginPath(); c.arc(cx, cy, R * (el.style === 'blob' ? 0.3 : 0.24), 0, Math.PI * 2); c.fillStyle = hex(el.center); c.fill();
    },
  },
  highlight: {
    pack: 'soft', name: 'Highlighter swipe', box: 'free',
    def: { w: 420, h: 70, size: 24, color: 'ruby' },
    fields: [['color', 'Color', 'color']],
    draw(c, el) {
      const { x, y, w, h } = el; c.fillStyle = hex(el.color);
      withAlpha(c, 0.42, () => {
        c.beginPath(); c.moveTo(x + h * 0.18, y + h * 0.14); c.lineTo(x + w - h * 0.05, y); c.quadraticCurveTo(x + w + h * 0.04, y + h * 0.5, x + w - h * 0.22, y + h);
        c.lineTo(x + h * 0.06, y + h * 0.92); c.quadraticCurveTo(x - h * 0.06, y + h * 0.5, x + h * 0.18, y + h * 0.14); c.fill();
        c.fillRect(x + h * 0.3, y + h * 0.08, w * 0.6, h * 0.12);
      });
    },
  },
  chrome: {
    pack: 'soft', name: 'Y2K chrome', box: 'free',
    def: { w: 220, h: 220, size: 24, shape: 'star' },
    fields: [['shape', 'Shape', 'seg', [['star', 'Star'], ['smiley', 'Smiley'], ['butterfly', 'Butterfly']]]],
    draw(c, el) {
      const { x, y, w, h } = el, cx = x + w / 2, cy = y + h / 2, m = Math.min(w, h), edge = Math.max(1, m * 0.018);
      c.fillStyle = chrome(c, x, y, w, h); c.strokeStyle = 'rgba(27,36,64,0.35)'; c.lineWidth = edge;
      if (el.shape === 'smiley') {
        c.beginPath(); c.arc(cx, cy, m * 0.47, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = C.ink; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * m * 0.15, cy - m * 0.1, m * 0.045, m * 0.08, 0, 0, Math.PI * 2); c.fill(); }
        c.beginPath(); c.arc(cx, cy + m * 0.02, m * 0.25, 0.18 * Math.PI, 0.82 * Math.PI); c.lineWidth = m * 0.045; c.lineCap = 'round'; c.strokeStyle = C.ink; c.stroke();
      } else if (el.shape === 'butterfly') {
        for (const s of [-1, 1]) for (const [dy, rx, ry, rot] of [[-0.14, 0.24, 0.2, -0.5], [0.17, 0.17, 0.14, 0.45]]) {
          c.beginPath(); c.ellipse(cx + s * (rx * 0.95) * m, cy + dy * m, rx * m, ry * m, s * rot, 0, Math.PI * 2); c.fill(); c.stroke();
        }
        rrect(c, cx - m * 0.03, cy - m * 0.26, m * 0.06, m * 0.52, m * 0.03); c.fillStyle = C.ink; c.fill();
        c.beginPath(); c.lineWidth = Math.max(1, m * 0.015); c.strokeStyle = C.ink;
        for (const s of [-1, 1]) { c.moveTo(cx, cy - m * 0.24); c.quadraticCurveTo(cx + s * m * 0.05, cy - m * 0.4, cx + s * m * 0.14, cy - m * 0.44); } c.stroke();
      } else { c.beginPath(); sparklePath(c, cx, cy, m * 0.48, 0.22); c.fill(); c.stroke(); }
      c.beginPath(); c.ellipse(cx - m * 0.12, cy - m * 0.16, m * 0.08, m * 0.035, -0.6, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill();
    },
  },
});

// ---------- glitter text (wraps the normal text drawing) ----------
function glitterText(c, el, draw) {
  const b = bbox(el), T = c.getTransform(), k = clamp(Math.hypot(T.a, T.b), 0.1, 2), pad = el.size * 0.25;
  const W = Math.ceil((b.w + 2 * pad) * k), H = Math.ceil((b.h + 2 * pad) * k); if (W < 2 || H < 2) return draw(c);
  const t = document.createElement('canvas'); t.width = W; t.height = H; const x = t.getContext('2d');
  x.setTransform(k, 0, 0, k, (pad - b.x) * k, (pad - b.y) * k); draw(x);
  x.globalCompositeOperation = 'source-atop';
  const R = rng(13), cell = el.size * 0.085, n = Math.round((b.w * b.h) / (cell * cell) * 0.75), cols = ['#FFFFFF', '#F3F7F8', C.wax, '#FFC2D3', '#FFFFFF'];
  for (let i = 0; i < n; i++) {
    const px = b.x + R() * b.w, py = b.y + R() * b.h; x.fillStyle = cols[i % cols.length]; x.globalAlpha = 0.45 + 0.55 * R();
    x.beginPath(); if (i % 40 === 0) sparklePath(x, px, py, el.size * 0.07); else x.arc(px, py, el.size * (0.01 + 0.025 * R()), 0, Math.PI * 2); x.fill();
  }
  c.drawImage(t, b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad);
}

// ---------- lip-gloss pill fill ----------
function glossFill(c, el, m) {
  const { x, y } = el, col = el.bg || 'ruby';
  shapePath(c, el.shape, x, y, m.w, m.h, { step: el.size * 0.26, radius: el.size * 0.4 });
  const g = c.createLinearGradient(0, y, 0, y + m.h); g.addColorStop(0, mixRGB(col, [252, 250, 248], 0.6)); g.addColorStop(0.55, hex(col)); g.addColorStop(1, mixRGB(col, [0, 0, 0], 0.12));
  c.fillStyle = g; c.fill();
  rrect(c, x + m.h * 0.32, y + m.h * 0.12, m.w - m.h * 0.64, m.h * 0.28, m.h * 0.14); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fill();
}

// ---------- scalloped and lace borders ----------
BORDER_OPTS.push(['scallop', 'Scallop'], ['lace', 'Lace']);
Object.assign(BORDER_NAMES, { scallop: 'Scallop', lace: 'Lace' });
function scallopPath(c, x, y, w, h, r) {
  const arcs = [];
  const edge = (len, fn) => { const n = Math.max(2, Math.round(len / (2 * r))), s = len / n; for (let i = 0; i < n; i++) arcs.push(fn(i, s)); };
  edge(w, (i, s) => [x + s * (i + 0.5), y, s / 2, Math.PI, Math.PI * 2]);
  edge(h, (i, s) => [x + w, y + s * (i + 0.5), s / 2, -Math.PI / 2, Math.PI / 2]);
  edge(w, (i, s) => [x + w - s * (i + 0.5), y + h, s / 2, 0, Math.PI]);
  edge(h, (i, s) => [x, y + h - s * (i + 0.5), s / 2, Math.PI / 2, Math.PI * 1.5]);
  c.moveTo(arcs[0][0] - arcs[0][2], arcs[0][1]);
  for (const [cx, cy, rr, a0, a1] of arcs) c.arc(cx, cy, rr, a0, a1);
  c.closePath(); return arcs;
}
function drawSoftBorder(c, el, st) {
  const lw = el.strokeW, r = Math.max(lw * 2.5, Math.min(el.w, el.h) * 0.035);
  if (st === 'scallop') { c.beginPath(); scallopPath(c, el.x - lw / 2, el.y - lw / 2, el.w + lw, el.h + lw, r); c.lineJoin = 'round'; c.stroke(); return; }
  const d = r * 1.1; c.beginPath();
  const arcs = scallopPath(c, el.x - d, el.y - d, el.w + 2 * d, el.h + 2 * d, r);
  c.rect(el.x, el.y, el.w, el.h);
  for (const [cx, cy, rr] of arcs) { c.moveTo(cx + rr * 0.3, cy); c.arc(cx, cy, rr * 0.3, 0, Math.PI * 2); }
  c.fill('evenodd');
}

// ---------- house style + template ----------
HOUSE_BUILTIN.push({ id: 'soft-launch', builtin: true, name: 'Soft launch', packs: ['soft', 'photo', 'borders'], chipShape: 'pill', cardStyle: 'headshot', frameStyle: 'scallop', frameColor: 'board', treat: 'none', sticker: true, eyebrow: 'mono', chipGloss: true, chipDot: 'heart' });
MIX_TEMPLATES.push({ id: 'mix-soft', group: 'Mix & match', extra: true, pack: 'mix', name: 'Soft launch announcement', w: 1280, h: 720, build: () => [{ bg: { type: 'pattern', value: 'Ruby film' }, els: [
  E('logo', { x: 44, y: 44, w: 178 }),
  rightX(E('chip', { text: 'New launch', dot: 'heart', dotColor: 'white', gloss: true, bg: 'ruby', fg: 'white', size: 18, y: 40 }), 1280, 44),
  ...(g => [g[0], g[1], W_('highlight', { x: 80, y: 398, w: 104, h: 38 }), g[2]])(paperWrap([H_('Meet our newest\nprint series', { x: 84, y: 214, w: 600, size: 84, glitter: true }),
    S_('Say hi on stream, Thurs, March 4', { x: 84, y: 400, w: 560, size: 30 })], 40, 34, 28)),
  E('card', { x: 820, y: 150, w: 340, h: 420, color: 'cobalt', src: PEEP.p2, sticker: true, strokeW: 6, stroke: 'board', frameStyle: 'scallop', tag: 'Host' }),
  W_('bow', { x: 1084, y: 104, w: 150, h: 100, color: 'blush' }),
  W_('sparkles', { x: 700, y: 92, w: 150, h: 150 }),
  W_('bubble', { x: 720, y: 520, size: 34, color: 'cobalt' }),
  W_('hearts', { x: 1110, y: 520, w: 110, h: 110, style: 'cluster', color: 'blush' }),
  W_('flower', { x: 640, y: 560, w: 90, h: 90 }),
] }] });
