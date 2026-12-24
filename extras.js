'use strict';
/* Pasteup style packs: optional elements and looks you can switch on or off.
   Loaded before app.js. Nothing here runs at load time except plain definitions, so the
   functions can freely use app.js helpers (C, hex, E, clamp, shapePath, stepPath, mctx …) when called. */

// ---------- packs ----------
const PACKS = {
  pixel: { name: '8-bit', blurb: 'Pixel type, 8-bit tags, player cards and pixel corners.' },
  borders: { name: 'Borders', blurb: 'Select a photo, card, shape or cutout, then click a border. Fine-tune width and color on the right.' },
  photo: { name: 'Photo styles', blurb: 'Select a photo or portrait card, then click a style.' },
  terminal: { name: 'Terminal & code', blurb: 'Terminal windows, code panels and install commands.' },
  wave: { name: 'Audio & captions', blurb: 'Audio visuals and live captions.' },
  onair: { name: 'On air', blurb: 'Recording badge, on-air sign, ticker and countdown.' },
  engage: { name: 'Stream engagement', blurb: 'Chat messages, polls, questions from chat and goal bars.' },
  blueprint: { name: 'Blueprint', blurb: 'Grid paper, dimension lines, callouts and flow diagrams for explainers.' },
  zine: { name: 'Zine', blurb: 'Hand-drawn marker circles, underlines, arrows and starbursts.' },
};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};
const Prefs = {
  get packsOff() { return store.get('pasteup-packs-off', []); }, set packsOff(v) { store.set('pasteup-packs-off', v); },
  get houses() { return store.get('pasteup-house-styles', []); }, set houses(v) { store.set('pasteup-house-styles', v); },
  get active() { return store.get('pasteup-house-active', ''); }, set active(v) { store.set('pasteup-house-active', v); },
};
const packOn = k => !Prefs.packsOff.includes(k);

// ---------- small drawing helpers ----------
const fx = {
  mono(c, s, wt = 400, ls = 0.03) { c.font = `${wt >= 500 ? 700 : 600} ${s}px Figtree`; c.letterSpacing = (ls > 0.03 ? 0.02 : 0) * s + 'px'; }, // labels and numbers
  code(c, s) { c.font = `400 ${s}px ${CODE_FONT}`; c.letterSpacing = '0px'; },
  sans(c, s, wt = 500, ls = -0.01) { c.font = `${wt} ${s}px Figtree`; c.letterSpacing = (ls * s) + 'px'; },
  w(c, t) { return c.measureText(t).width; },
};
function wrapText(c, text, maxW) {
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const w of para.split(/ +/)) { const t = line ? line + ' ' + w : w; if (line && c.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; }
    out.push(line);
  }
  return out;
}
function rng(seed) { let s = (Math.round(seed) >>> 0) || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2))); }
const inkOf = el => hex(el.ink || 'board');
const INKS = [['board', 'Light'], ['ink', 'Dark']];
const PALETTE = ['board', 'ink', 'ruby', 'cobalt', 'sky', 'mat', 'wax', 'tang', 'blush'];
const withAlpha = (c, a, fn) => { const g = c.globalAlpha; c.globalAlpha = g * a; fn(); c.globalAlpha = g; };

// ---------- code highlighting for the terminal ----------
const CODE_RE = /(\/\/.*$|#.*$)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`)|\b(const|let|var|await|async|function|return|import|from|export|new|if|else|for|of|in|class|def|print|while|true|false|null|None|True|False)\b|\b(\d+(?:\.\d+)?)\b/g;
function codeLine(c, ln, x, y, mode, dark, ink, mute) {
  const put = (t, col) => { c.fillStyle = col; c.fillText(t, x, y); x += c.measureText(t).width; };
  if (mode !== 'code') {
    if (ln.startsWith('$')) { put('$', C.ruby); put(ln.slice(1), ink); }
    else put(ln, ln.startsWith('#') ? mute : (dark ? 'rgba(243,247,248,0.72)' : 'rgba(27,36,64,0.72)'));
    return x;
  }
  const col = [mute, dark ? C.mat : C.cobalt, C.ruby, dark ? C.wax : C.tang];
  let i = 0, m; CODE_RE.lastIndex = 0;
  while ((m = CODE_RE.exec(ln))) {
    if (!m[0].length) { CODE_RE.lastIndex++; continue; }
    if (m.index > i) put(ln.slice(i, m.index), ink);
    put(m[0], col[m[1] ? 0 : m[2] ? 1 : m[3] ? 2 : 3]); i = m.index + m[0].length;
  }
  if (i < ln.length) put(ln.slice(i), ink);
  return x;
}

// ---------- widgets: every pack element is one 'widget' element with a kind ----------
// box: 'free' (8 handles), 'width' (width sets the layout, height follows), 'auto' (sized by its text; corners scale it)
const WIDGETS = {
  terminal: {
    pack: 'terminal', name: 'Terminal', box: 'free',
    def: { w: 720, h: 380, size: 22, title: '~/my-site', text: '$ npm create vite@latest\n$ npm run dev\nReady on localhost:5173', mode: 'shell', theme: 'dark', cursor: 'on' },
    fields: [['title', 'Window title', 'text'], ['text', 'Lines', 'area'], ['mode', 'Highlight', 'seg', [['shell', 'Shell'], ['code', 'Code']]], ['theme', 'Theme', 'seg', [['dark', 'Dark'], ['light', 'Light']]], ['cursor', 'Cursor', 'seg', [['on', 'On'], ['off', 'Off']]], ['size', 'Text size', 'num']],
    draw(c, el) {
      const { x, y, w, h } = el, s = el.size, dark = el.theme !== 'light';
      const ink = dark ? C.board : C.ink, mute = dark ? 'rgba(243,247,248,0.5)' : 'rgba(27,36,64,0.5)', r = s * 0.6, bar = s * 1.9;
      c.save(); rrect(c, x, y, w, h, r); c.fillStyle = dark ? C.ink : C.board; c.fill(); c.clip();
      c.fillStyle = dark ? '#2A3558' : '#D5E3E9'; c.fillRect(x, y, w, bar);
      ['ruby', 'wax', 'mat'].forEach((k, i) => { c.fillStyle = C[k]; c.beginPath(); c.arc(x + s * 1.1 + i * s * 0.95, y + bar / 2, s * 0.3, 0, Math.PI * 2); c.fill(); });
      fx.mono(c, s * 0.7); c.fillStyle = mute; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(el.title || '', x + w / 2, y + bar / 2); c.textAlign = 'left';
      fx.code(c, s); const L = s * 1.55, tx = x + s * 1.1; let ty = y + bar + s * 0.8 + L / 2, endX = tx;
      for (const ln of String(el.text || '').split('\n')) { endX = codeLine(c, ln, tx, ty, el.mode, dark, ink, mute); ty += L; }
      if (el.cursor !== 'off') {
        let cx = endX + s * 0.15, cy = ty - L;
        if (el.mode !== 'code') { cy = ty; c.fillStyle = C.ruby; c.fillText('$', tx, cy); cx = tx + fx.w(c, '$ '); }
        c.fillStyle = ink; c.fillRect(cx, cy - s * 0.55, s * 0.6, s * 1.1);
      }
      c.restore();
      rrect(c, x, y, w, h, r); c.lineWidth = Math.max(1, s * 0.06); c.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(27,36,64,0.14)'; c.stroke();
    },
  },
  cmd: {
    pack: 'terminal', name: 'Install command', box: 'auto',
    def: { size: 24, text: 'npm create vite@latest' },
    fields: [['text', 'Command', 'text'], ['size', 'Size', 'num']],
    measure(el) { const s = el.size; fx.code(mctx, s); return { w: s * 2.2 + fx.w(mctx, '$ ' + el.text), h: s * 2.3 }; },
    draw(c, el) {
      const s = el.size, { w, h } = this.measure(el);
      rrect(c, el.x, el.y, w, h, h / 2); c.fillStyle = C.ink; c.fill(); c.lineWidth = Math.max(1, s * 0.06); c.strokeStyle = 'rgba(255,255,255,0.16)'; c.stroke();
      fx.code(c, s); c.textBaseline = 'middle'; c.textAlign = 'left'; const ty = el.y + h / 2 + s * 0.04;
      c.fillStyle = C.ruby; c.fillText('$', el.x + s * 1.1, ty); c.fillStyle = C.board; c.fillText(el.text, el.x + s * 1.1 + fx.w(c, '$ '), ty);
    },
  },
  waveform: {
    pack: 'wave', name: 'Waveform', box: 'free', eq: true,
    def: { w: 640, h: 160, size: 24, bars: 44, color: 'ruby', seed: 7, style: 'bars' },
    fields: [['style', 'Style', 'seg', [['bars', 'Bars'], ['line', 'Line'], ['dots', 'Dots']]], ['bars', 'Bars', 'range', [12, 120, 1]], ['seed', 'Shape', 'range', [1, 99, 1]], ['color', 'Color', 'color']],
    draw(c, el) {
      const { x, y, w, h } = el, n = Math.max(4, Math.round(el.bars)), R = rng(el.seed * 97), raw = [];
      for (let i = 0; i < n; i++) { const env = Math.pow(Math.sin(Math.PI * (i + 0.5) / n), 0.7); raw.push(Math.max(0.08, env * (0.25 + 0.75 * R()))); }
      const a = raw.map((v, i) => (v * 2 + (raw[i - 1] ?? v) + (raw[i + 1] ?? v)) / 4);
      c.fillStyle = c.strokeStyle = hex(el.color);
      const step = w / n, bw = step * 0.55, cy = y + h / 2;
      if (el.style === 'line') {
        c.lineWidth = Math.max(1.5, h * 0.025); c.lineJoin = c.lineCap = 'round'; c.beginPath();
        const pts = n * 6;
        for (let j = 0; j <= pts; j++) { const t = j / pts, f = t * (n - 1), i0 = Math.floor(f), v = a[i0] + ((a[Math.min(n - 1, i0 + 1)] - a[i0]) * (f - i0)); const px = x + t * w, py = cy - v * (h / 2) * Math.sin(t * Math.PI * n * 0.9 + el.seed); j ? c.lineTo(px, py) : c.moveTo(px, py); }
        c.stroke(); return;
      }
      for (let i = 0; i < n; i++) {
        const bh = a[i] * h, bx = x + i * step + (step - bw) / 2;
        if (el.style === 'dots') { const k = Math.max(1, Math.round(bh / (bw * 1.4))); for (let j = 0; j < k; j++) { c.beginPath(); c.arc(bx + bw / 2, cy + (j - (k - 1) / 2) * bw * 1.4, bw / 2, 0, Math.PI * 2); c.fill(); } }
        else { rrect(c, bx, cy - bh / 2, bw, bh, bw / 2); c.fill(); }
      }
    },
  },
  spectrogram: {
    pack: 'wave', name: 'Spectrogram', box: 'free', eq: true,
    def: { w: 640, h: 180, size: 24, color: 'ruby', seed: 3 },
    fields: [['seed', 'Shape', 'range', [1, 99, 1]], ['color', 'Color', 'color']],
    draw(c, el) {
      const cols = 64, rows = 18, R = rng(el.seed * 31), cw = el.w / cols, rh = el.h / rows;
      let a = 4 + R() * 3, b = 10 + R() * 4; c.fillStyle = hex(el.color);
      for (let i = 0; i < cols; i++) {
        a = clamp(a + (R() - 0.5) * 1.2, 2, 8); b = clamp(b + (R() - 0.5) * 1.4, 8, 15);
        const loud = Math.pow(Math.sin(Math.PI * (i + 0.5) / cols), 0.5) * (0.5 + 0.5 * R());
        for (let r = 0; r < rows; r++) {
          const v = clamp(loud * (Math.exp(-((r - a) ** 2) / 5) + 0.7 * Math.exp(-((r - b) ** 2) / 4) + 0.25 * Math.exp(-r / 3)), 0, 1);
          if (v < 0.04) continue;
          withAlpha(c, 0.12 + 0.88 * v, () => c.fillRect(el.x + i * cw + cw * 0.08, el.y + el.h - (r + 1) * rh + rh * 0.08, cw * 0.84, rh * 0.84));
        }
      }
    },
  },
  captions: {
    pack: 'wave', name: 'Live captions', box: 'width',
    def: { w: 1100, size: 42, text: 'Captions keep everyone in on the joke', hi: 5, bg: 'ink', hl: 'ruby' },
    fields: [['text', 'Caption', 'area'], ['hi', 'Highlighted word #', 'num'], ['hl', 'Highlight', 'color'], ['bg', 'Bar', 'seg', [['ink', 'Dark'], ['board', 'Light']]], ['size', 'Text size', 'num']],
    layout(el, c = mctx) {
      const s = el.size, pad = s * 0.55; fx.sans(c, s, 500, -0.01);
      const sp = fx.w(c, ' '), maxW = el.w - pad * 2, words = []; let lx = 0, line = 0;
      String(el.text).split(/\s+/).filter(Boolean).forEach((word, i) => { const ww = fx.w(c, word); if (lx > 0 && lx + ww > maxW) { line++; lx = 0; } words.push({ word, i, line, x: lx, w: ww }); lx += ww + sp; });
      const L = s * 1.4; return { words, pad, L, h: line * L + s * 1.15 + pad * 2 };
    },
    measure(el) { return { w: el.w, h: this.layout(el).h }; },
    draw(c, el) {
      const o = this.layout(el, c), s = el.size, dark = el.bg !== 'board';
      rrect(c, el.x, el.y, el.w, o.h, s * 0.45); c.fillStyle = dark ? 'rgba(27,36,64,0.88)' : 'rgba(243,247,248,0.92)'; c.fill();
      c.textBaseline = 'middle'; c.textAlign = 'left'; const top = el.y + o.pad + s * 0.575;
      for (const wd of o.words) {
        const wx = el.x + o.pad + wd.x, wy = top + wd.line * o.L;
        if (wd.i === Math.round(el.hi) - 1) { rrect(c, wx - s * 0.15, wy - s * 0.62, wd.w + s * 0.3, s * 1.24, s * 0.2); c.fillStyle = hex(el.hl); c.fill(); c.fillStyle = C.white; }
        else c.fillStyle = dark ? C.board : C.ink;
        c.fillText(wd.word, wx, wy + s * 0.03);
      }
    },
  },
  stamp: {
    pack: 'wave', name: 'Timestamp', box: 'auto',
    def: { size: 28, text: '00:12.4', color: 'ruby', ink: 'board' },
    fields: [['text', 'Time', 'text'], ['color', 'Brackets', 'color'], ['ink', 'Text', 'seg', INKS], ['size', 'Size', 'num']],
    measure(el) { fx.mono(mctx, el.size, 400, 0.03); return { w: fx.w(mctx, '[ ' + el.text + ' ]'), h: el.size * 1.3 }; },
    draw(c, el) {
      fx.mono(c, el.size, 400, 0.03); c.textBaseline = 'middle'; c.textAlign = 'left';
      const y = el.y + el.size * 0.67; let x = el.x; const put = (t, col) => { c.fillStyle = col; c.fillText(t, x, y); x += fx.w(c, t); };
      put('[ ', hex(el.color)); put(el.text, inkOf(el)); put(' ]', hex(el.color));
    },
  },
  rec: {
    pack: 'onair', name: 'Recording badge', box: 'auto',
    def: { size: 26, label: 'Rec', text: '00:42:17' },
    fields: [['label', 'Label', 'text'], ['text', 'Timecode', 'text'], ['size', 'Size', 'num']],
    measure(el) { const s = el.size; fx.mono(mctx, s, 500, 0.08); const a = fx.w(mctx, el.label); fx.mono(mctx, s, 400, 0.03); return { w: s * 2.15 + a + s * 0.8 + fx.w(mctx, el.text) + s * 0.8, h: s * 2.2 }; },
    draw(c, el) {
      const s = el.size, { w, h } = this.measure(el), cy = el.y + h / 2; let x = el.x + s * 0.9;
      rrect(c, el.x, el.y, w, h, h / 2); c.fillStyle = 'rgba(27,36,64,0.9)'; c.fill();
      c.fillStyle = C.ruby; c.beginPath(); c.arc(x + s * 0.375, cy, s * 0.375, 0, Math.PI * 2); c.fill(); x += s * 1.25;
      c.textBaseline = 'middle'; c.textAlign = 'left'; fx.mono(c, s, 500, 0.08); c.fillStyle = C.board; const lab = el.label; c.fillText(lab, x, cy + s * 0.04);
      x += fx.w(c, lab) + s * 0.8; fx.mono(c, s, 400, 0.03); c.fillStyle = 'rgba(243,247,248,0.7)'; c.fillText(el.text, x, cy + s * 0.04);
    },
  },
  onair: {
    pack: 'onair', name: 'On-air sign', box: 'auto',
    def: { size: 44, text: 'On air', color: 'ruby' },
    fields: [['text', 'Text', 'text'], ['color', 'Color', 'color'], ['size', 'Size', 'num']],
    measure(el) { const s = el.size; fx.mono(mctx, s, 500, 0.14); return { w: fx.w(mctx, el.text) - 0.14 * s + s * 1.6, h: s * 2.1 }; },
    draw(c, el) {
      const s = el.size, { w, h } = this.measure(el), i = s * 0.22;
      rrect(c, el.x, el.y, w, h, s * 0.35); c.fillStyle = hex(el.color); c.fill();
      rrect(c, el.x + i, el.y + i, w - 2 * i, h - 2 * i, s * 0.22); c.lineWidth = Math.max(1, s * 0.07); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.stroke();
      fx.mono(c, s, 500, 0.14); c.fillStyle = LIGHT_COLORS.includes(el.color) ? C.ink : C.white; c.textBaseline = 'middle'; c.textAlign = 'left';
      c.fillText(el.text, el.x + s * 0.8, el.y + h / 2 + s * 0.04);
    },
  },
  ticker: {
    pack: 'onair', name: 'News ticker', box: 'width',
    def: { w: 1600, size: 26, label: 'Live', text: 'Live every Thurs · Poster critiques · Ask us anything in chat', color: 'ruby' },
    fields: [['label', 'Label', 'text'], ['text', 'Items (split with ·)', 'area'], ['color', 'Accent', 'color'], ['size', 'Size', 'num']],
    measure(el) { return { w: el.w, h: el.size * 2.5 }; },
    draw(c, el) {
      const s = el.size, h = s * 2.5, { x, y, w } = el, cy = y + h / 2 + s * 0.04;
      c.save(); rrect(c, x, y, w, h, s * 0.5); c.fillStyle = C.ink; c.fill(); c.clip();
      fx.mono(c, s, 500, 0.06); const lab = el.label, lw = fx.w(c, lab) + s * 1.6;
      c.fillStyle = hex(el.color); c.fillRect(x, y, lw, h); c.fillStyle = LIGHT_COLORS.includes(el.color) ? C.ink : C.white; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(lab, x + s * 0.8, cy);
      fx.mono(c, s, 400, 0.03); let tx = x + lw + s * 0.9;
      String(el.text).split(/\s*·\s*/).filter(Boolean).forEach((it, i) => {
        if (i) { const d = s * 0.28, my = y + h / 2; c.fillStyle = hex(el.color); c.beginPath(); c.moveTo(tx + d, my - d); c.lineTo(tx + 2 * d, my); c.lineTo(tx + d, my + d); c.lineTo(tx, my); c.closePath(); c.fill(); tx += 2 * d + s * 0.8; }
        const t = it; c.fillStyle = C.board; c.fillText(t, tx, cy); tx += fx.w(c, t) + s * 0.8;
      });
      c.restore();
    },
  },
  countdown: {
    pack: 'onair', name: 'Countdown', box: 'auto',
    def: { size: 160, label: 'Starting in', text: '05:00', ink: 'board' },
    fields: [['label', 'Label', 'text'], ['text', 'Time', 'text'], ['ink', 'Text', 'seg', INKS], ['size', 'Size', 'num']],
    measure(el) { const s = el.size; fx.mono(mctx, s, 500, -0.02); const a = fx.w(mctx, el.text); fx.mono(mctx, s * 0.16, 400, 0.03); const b = fx.w(mctx, el.label); return { w: Math.max(a, b), h: s * 0.208 + s * 0.12 + s * 0.8 }; },
    draw(c, el) {
      const s = el.size; c.fillStyle = inkOf(el); c.textAlign = 'left';
      fx.mono(c, s * 0.16, 400, 0.03); c.textBaseline = 'top'; c.fillText(el.label, el.x, el.y);
      fx.mono(c, s, 500, -0.02); c.textBaseline = 'alphabetic'; c.fillText(el.text, el.x - s * 0.03, el.y + s * 0.208 + s * 0.12 + s * 0.74);
    },
  },
  chat: {
    pack: 'engage', name: 'Chat message', box: 'width',
    def: { w: 600, size: 26, name: 'inkfan42', text: 'How do you pick your colors?', color: 'cobalt', ink: 'board' },
    fields: [['name', 'Name', 'text'], ['text', 'Message', 'area'], ['color', 'Avatar', 'color'], ['ink', 'Name text', 'seg', INKS], ['size', 'Size', 'num']],
    layout(el, c = mctx) {
      const s = el.size, d = s * 2, bx = d + s * 0.6, pad = s * 0.7, maxW = el.w - bx; fx.sans(c, s, 400, -0.01);
      const lines = wrapText(c, el.text, maxW - pad * 2), bw = Math.min(maxW, Math.max(...lines.map(l => fx.w(c, l))) + pad * 2);
      const L = s * 1.3, nameH = s * 1.3, bh = (lines.length - 1) * L + s * 1.1 + pad * 2;
      return { s, d, bx, bw, pad, lines, L, nameH, bh, h: Math.max(d, nameH + bh) };
    },
    measure(el) { return { w: el.w, h: this.layout(el).h }; },
    draw(c, el) {
      const o = this.layout(el, c), { x, y } = el, s = o.s;
      c.fillStyle = hex(el.color); c.beginPath(); c.arc(x + o.d / 2, y + o.d / 2, o.d / 2, 0, Math.PI * 2); c.fill();
      fx.sans(c, s * 0.95, 500, 0); c.fillStyle = LIGHT_COLORS.includes(el.color) ? C.ink : C.white;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(((el.name || '?').replace(/^@/, '')[0] || '?').toUpperCase(), x + o.d / 2, y + o.d / 2 + s * 0.04); c.textAlign = 'left';
      fx.mono(c, s * 0.7, 400, 0.03); c.fillStyle = inkOf(el); c.textBaseline = 'top'; c.fillText(String(el.name), x + o.bx + s * 0.1, y + s * 0.1);
      const by = y + o.nameH; rrect(c, x + o.bx, by, o.bw, o.bh, s * 0.7); c.fillStyle = C.board; c.fill();
      fx.sans(c, s, 400, -0.01); c.fillStyle = C.ink; c.textBaseline = 'middle';
      o.lines.forEach((ln, i) => c.fillText(ln, x + o.bx + o.pad, by + o.pad + s * 0.55 + i * o.L));
    },
  },
  poll: {
    pack: 'engage', name: 'Poll', box: 'width',
    def: { w: 640, size: 26, text: 'What should we build next?', options: 'A poster|A zine|A sticker sheet', votes: '52|31|17', color: 'ruby' },
    fields: [['text', 'Question', 'text'], ['options', 'Options (split with |)', 'text'], ['votes', 'Votes % (split with |)', 'text'], ['color', 'Bars', 'color'], ['size', 'Size', 'num']],
    layout(el, c = mctx) {
      const s = el.size, pad = s * 0.9; fx.sans(c, s, 500, -0.01);
      const q = wrapText(c, el.text, el.w - pad * 2), opts = String(el.options).split('|').filter(o => o.trim());
      const top = pad + s * 0.78 + s * 0.5 + q.length * s * 1.15 + s * 0.6, row = s * 1.9;
      return { s, pad, q, opts, top, row, h: top + opts.length * row + pad - s * 0.35 };
    },
    measure(el) { return { w: el.w, h: this.layout(el).h }; },
    draw(c, el) {
      const o = this.layout(el, c), { x, y, w } = el, s = o.s;
      rrect(c, x, y, w, o.h, s * 0.8); c.fillStyle = 'rgba(27,36,64,0.92)'; c.fill();
      fx.mono(c, s * 0.6, 400, 0.03); c.fillStyle = C.wax; c.textBaseline = 'top'; c.textAlign = 'left'; c.fillText('Poll', x + o.pad, y + o.pad);
      fx.sans(c, s, 500, -0.01); c.fillStyle = C.board; o.q.forEach((ln, i) => c.fillText(ln, x + o.pad, y + o.pad + s * 1.28 + i * s * 1.15));
      const votes = String(el.votes).split('|').map(v => parseFloat(v) || 0), max = Math.max(...votes);
      o.opts.forEach((op, i) => {
        const ry = y + o.top + i * o.row, bw = w - o.pad * 2, bh = s * 1.55, v = clamp(votes[i] || 0, 0, 100);
        rrect(c, x + o.pad, ry, bw, bh, s * 0.4); c.fillStyle = 'rgba(255,255,255,0.08)'; c.fill();
        if (v > 0) { rrect(c, x + o.pad, ry, Math.max(bh * 0.8, bw * v / 100), bh, s * 0.4); c.fillStyle = hex(el.color); withAlpha(c, votes[i] === max ? 0.9 : 0.4, () => c.fill()); }
        c.textBaseline = 'middle'; fx.sans(c, s * 0.8, 500, -0.01); c.fillStyle = C.board; c.fillText(op.trim(), x + o.pad + s * 0.6, ry + bh / 2 + s * 0.02);
        fx.mono(c, s * 0.7, 400, 0.03); const pt = Math.round(v) + '%'; c.fillText(pt, x + o.pad + bw - s * 0.6 - fx.w(c, pt), ry + bh / 2 + s * 0.02);
      });
    },
  },
  qa: {
    pack: 'engage', name: 'Question from chat', box: 'width',
    def: { w: 820, size: 34, label: 'Question from chat', name: '@inkfan42', text: 'How many fonts is too many on one poster?', color: 'ruby' },
    fields: [['label', 'Label', 'text'], ['text', 'Question', 'area'], ['name', 'Asked by', 'text'], ['color', 'Dot', 'color'], ['size', 'Size', 'num']],
    layout(el, c = mctx) {
      const s = el.size, pad = s * 0.9, e = s * 0.5, L = s * 1.12; fx.sans(c, s, 500, -0.02);
      const q = wrapText(c, el.text, el.w - pad * 2);
      return { s, pad, q, e, L, h: pad + e * 1.3 + s * 0.55 + q.length * L + s * 0.5 + e * 1.3 + pad };
    },
    measure(el) { return { w: el.w, h: this.layout(el).h }; },
    draw(c, el) {
      const o = this.layout(el, c), { x, y, w } = el, s = o.s;
      rrect(c, x, y, w, o.h, s * 0.6); c.fillStyle = C.board; c.fill();
      c.fillStyle = hex(el.color); c.beginPath(); c.arc(x + o.pad + o.e * 0.35, y + o.pad + o.e * 0.62, o.e * 0.35, 0, Math.PI * 2); c.fill();
      fx.mono(c, o.e, 400, 0.03); c.fillStyle = C.ink; c.textBaseline = 'top'; c.textAlign = 'left'; c.fillText(String(el.label), x + o.pad + o.e * 1.1, y + o.pad);
      fx.sans(c, s, 500, -0.02); const ty = y + o.pad + o.e * 1.3 + s * 0.55; o.q.forEach((ln, i) => c.fillText(ln, x + o.pad, ty + i * o.L));
      fx.mono(c, o.e, 400, 0.03); c.fillStyle = 'rgba(27,36,64,0.6)'; c.fillText(el.name, x + o.pad, ty + o.q.length * o.L + s * 0.5);
    },
  },
  goal: {
    pack: 'engage', name: 'Goal bar', box: 'width',
    def: { w: 640, size: 24, text: 'Follower goal', count: '680 / 1,000', value: 68, color: 'mat', ink: 'board' },
    fields: [['text', 'Label', 'text'], ['count', 'Count', 'text'], ['value', 'Progress %', 'range', [0, 100, 1]], ['color', 'Bar', 'color'], ['ink', 'Text', 'seg', INKS], ['size', 'Size', 'num']],
    measure(el) { return { w: el.w, h: el.size * 2.7 }; },
    draw(c, el) {
      const s = el.size, { x, y, w } = el; c.fillStyle = inkOf(el); c.textBaseline = 'top'; c.textAlign = 'left';
      fx.sans(c, s, 500, -0.01); c.fillText(el.text, x, y); fx.mono(c, s * 0.8, 400, 0.03); c.fillText(el.count, x + w - fx.w(c, el.count), y + s * 0.15);
      const by = y + s * 1.8, bh = s * 0.9, p = clamp(el.value, 0, 100) / 100;
      rrect(c, x, by, w, bh, bh / 2); c.fillStyle = el.ink === 'ink' ? 'rgba(27,36,64,0.12)' : 'rgba(255,255,255,0.15)'; c.fill();
      if (p > 0) { rrect(c, x, by, Math.max(bh, w * p), bh, bh / 2); c.fillStyle = hex(el.color); c.fill(); }
    },
  },
  dim: {
    pack: 'blueprint', name: 'Dimension line', box: 'width',
    def: { w: 600, size: 22, text: '640 px', color: 'board' },
    fields: [['text', 'Label', 'text'], ['color', 'Color', 'color'], ['size', 'Size', 'num']],
    measure(el) { return { w: el.w, h: el.size * 1.6 }; },
    draw(c, el) {
      const s = el.size, { x, y, w } = el, h = s * 1.6, cy = y + h / 2; fx.mono(c, s, 400, 0.03);
      const t = String(el.text), tw = fx.w(c, t), g = s * 0.6, a = s * 0.45;
      c.strokeStyle = c.fillStyle = hex(el.color); c.lineWidth = Math.max(1, s * 0.08);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + h); c.moveTo(x + w, y); c.lineTo(x + w, y + h);
      c.moveTo(x, cy); c.lineTo(x + w / 2 - tw / 2 - g, cy); c.moveTo(x + w / 2 + tw / 2 + g, cy); c.lineTo(x + w, cy); c.stroke();
      c.beginPath(); c.moveTo(x, cy); c.lineTo(x + a * 1.6, cy - a); c.lineTo(x + a * 1.6, cy + a); c.closePath();
      c.moveTo(x + w, cy); c.lineTo(x + w - a * 1.6, cy - a); c.lineTo(x + w - a * 1.6, cy + a); c.closePath(); c.fill();
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(t, x + w / 2 - tw / 2, cy + s * 0.04);
    },
  },
  callout: {
    pack: 'blueprint', name: 'Callout', box: 'free',
    def: { w: 380, h: 130, size: 22, text: 'Look here', color: 'board', flip: 'right' },
    fields: [['text', 'Label', 'text'], ['flip', 'Points', 'seg', [['right', 'Up right'], ['left', 'Up left']]], ['color', 'Color', 'color'], ['size', 'Size', 'num']],
    draw(c, el) {
      const s = el.size, { x, y, w, h } = el, L = el.flip === 'left';
      const dx = L ? x + w - s * 0.65 : x + s * 0.65, dy = y + h - s * 0.65, ky = y + s * 1.5, kx = L ? x + w * 0.65 : x + w * 0.35, ex = L ? x : x + w;
      c.strokeStyle = c.fillStyle = hex(el.color); c.lineWidth = Math.max(1, s * 0.08);
      c.beginPath(); c.arc(dx, dy, s * 0.3, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(dx, dy, s * 0.6, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(dx, dy); c.lineTo(kx, ky); c.lineTo(ex, ky); c.stroke();
      fx.mono(c, s, 400, 0.03); const t = String(el.text); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      c.fillText(t, L ? kx - s * 0.3 - fx.w(c, t) : kx + s * 0.3, ky - s * 0.45);
    },
  },
  flow: {
    pack: 'blueprint', name: 'Flow diagram', box: 'width',
    def: { w: 1100, size: 24, text: 'Sketch|Layout|Proof|Print', color: 'board' },
    fields: [['text', 'Steps (split with |)', 'text'], ['color', 'Color', 'color'], ['size', 'Size', 'num']],
    measure(el) { return { w: el.w, h: el.size * 3 }; },
    draw(c, el) {
      const s = el.size, { x, y, w } = el, h = s * 3, steps = String(el.text).split('|').map(t => t.trim()).filter(Boolean), n = Math.max(1, steps.length), gap = s * 2.4, bw = (w - (n - 1) * gap) / n;
      c.strokeStyle = c.fillStyle = hex(el.color); c.lineWidth = Math.max(1, s * 0.09); fx.mono(c, s, 400, 0.03); c.textBaseline = 'middle'; c.textAlign = 'center';
      steps.forEach((t, i) => {
        const bx = x + i * (bw + gap); rrect(c, bx, y, bw, h, s * 0.4); c.stroke(); c.fillText(t, bx + bw / 2 + s * 0.015, y + h / 2 + s * 0.04);
        if (i < n - 1) { const ax = bx + bw + s * 0.35, ex = bx + bw + gap - s * 0.35, a = s * 0.32, my = y + h / 2; c.beginPath(); c.moveTo(ax, my); c.lineTo(ex - a, my); c.stroke(); c.beginPath(); c.moveTo(ex, my); c.lineTo(ex - a * 1.5, my - a); c.lineTo(ex - a * 1.5, my + a); c.closePath(); c.fill(); }
      });
      c.textAlign = 'left';
    },
  },
  circle: {
    pack: 'zine', name: 'Marker circle', box: 'free',
    def: { w: 420, h: 200, size: 9, color: 'ruby', seed: 5 },
    fields: [['color', 'Color', 'color'], ['size', 'Stroke', 'range', [2, 40, 1]], ['seed', 'Wobble', 'range', [1, 99, 1]]],
    draw(c, el) {
      const R = rng(el.seed * 13), { x, y, w, h } = el, cx = x + w / 2, cy = y + h / 2, p1 = R() * 6, p2 = R() * 6, a0 = -Math.PI * 0.65 + R() * 0.4, N = 120;
      c.strokeStyle = hex(el.color); c.lineWidth = el.size; c.lineCap = c.lineJoin = 'round'; c.beginPath();
      for (let i = 0; i <= N; i++) {
        const t = i / N, a = a0 + t * 1.12 * Math.PI * 2, wob = 1 + 0.03 * Math.sin(t * 7 + p1) + 0.02 * Math.sin(t * 13 + p2) + t * 0.05;
        const px = cx + Math.cos(a) * (w / 2 - el.size) / 1.08 * wob, py = cy + Math.sin(a) * (h / 2 - el.size) / 1.08 * wob;
        i ? c.lineTo(px, py) : c.moveTo(px, py);
      }
      c.stroke();
    },
  },
  underline: {
    pack: 'zine', name: 'Scribble underline', box: 'free',
    def: { w: 420, h: 44, size: 8, color: 'ruby', seed: 9 },
    fields: [['color', 'Color', 'color'], ['size', 'Stroke', 'range', [2, 40, 1]], ['seed', 'Wobble', 'range', [1, 99, 1]]],
    draw(c, el) {
      const R = rng(el.seed * 7), { x, y, w, h } = el, s = el.size, p = R() * 6, N = 60;
      c.strokeStyle = hex(el.color); c.lineWidth = s; c.lineCap = c.lineJoin = 'round'; c.beginPath();
      for (let i = 0; i <= N; i++) { const t = i / N; const px = x + s + t * (w - 2 * s), py = y + h * 0.32 + Math.sin(t * 9 + p) * h * 0.06 + t * h * 0.1; i ? c.lineTo(px, py) : c.moveTo(px, py); }
      for (let i = 0; i <= N; i++) { const t = i / N; const px = x + w - s - t * (w * 0.88), py = y + h * 0.72 + Math.sin(t * 7 + p * 2) * h * 0.06 - t * h * 0.08; c.lineTo(px, py); }
      c.stroke();
    },
  },
  arrow: {
    pack: 'zine', name: 'Hand-drawn arrow', box: 'free',
    def: { w: 300, h: 200, size: 9, color: 'ruby', seed: 4, dir: 'right' },
    fields: [['dir', 'Points', 'seg', [['right', 'Up right'], ['left', 'Up left']]], ['color', 'Color', 'color'], ['size', 'Stroke', 'range', [2, 40, 1]], ['seed', 'Wobble', 'range', [1, 99, 1]]],
    draw(c, el) {
      const R = rng(el.seed * 5), { x, y, w, h } = el, s = el.size, L = el.dir === 'left', fx_ = v => L ? x + w - (v - x) : v;
      const sx = fx_(x + s), sy = y + h - s, ex = fx_(x + w - s * 2), ey = y + s * 2, qx = fx_(x + w * (0.15 + R() * 0.15)), qy = y + h * (0.1 + R() * 0.15);
      c.strokeStyle = hex(el.color); c.lineWidth = s; c.lineCap = c.lineJoin = 'round';
      c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(qx, qy, ex, ey); c.stroke();
      const ang = Math.atan2(ey - qy, ex - qx), hl = Math.min(w, h) * 0.22;
      c.beginPath(); c.moveTo(ex - Math.cos(ang - 0.5) * hl, ey - Math.sin(ang - 0.5) * hl); c.lineTo(ex, ey); c.lineTo(ex - Math.cos(ang + 0.45) * hl, ey - Math.sin(ang + 0.45) * hl); c.stroke();
    },
  },
  star: {
    pack: 'zine', name: 'Starburst', box: 'auto',
    def: { size: 30, text: 'New', color: 'wax', ink: 'ink' },
    fields: [['text', 'Text', 'text'], ['color', 'Color', 'color'], ['ink', 'Text', 'seg', [['ink', 'Dark'], ['board', 'Light']]], ['size', 'Size', 'num']],
    measure(el) { fx.mono(mctx, el.size, 500, 0.06); const R = Math.max(el.size * 2.1, fx.w(mctx, String(el.text)) * 0.62 + el.size * 0.6); return { w: R * 2, h: R * 2 }; },
    draw(c, el) {
      const { w } = this.measure(el), R = w / 2, n = 14;
      c.save(); c.translate(el.x + R, el.y + R); c.rotate(-0.14); c.beginPath();
      for (let i = 0; i < n * 2; i++) { const r = i % 2 ? R * 0.8 : R, a = i * Math.PI / n; i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.closePath(); c.fillStyle = hex(el.color); c.fill();
      fx.mono(c, el.size, 500, 0.06); c.fillStyle = inkOf(el); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(el.text), el.size * 0.03, el.size * 0.04); c.textAlign = 'left';
      c.restore();
    },
  },
};
const W_ = (kind, p = {}) => E('widget', { kind, ...clone(WIDGETS[kind].def), ...p });
// panel tiles follow the app's mode, so previews swap light and dark ink to stay visible
const isLight = () => document.documentElement.dataset.theme === 'light';
const tileInk = () => isLight() ? 'ink' : 'board';
function onLight(el) { if (isLight()) for (const k of ['ink', 'color']) if (el[k] === 'board') el[k] = 'ink'; return el; }
function widgetBox(el) { const W = WIDGETS[el.kind], m = W?.measure ? W.measure(el) : {}; return { x: el.x, y: el.y, w: m.w ?? el.w, h: m.h ?? el.h }; }

// ---------- blueprint grid background ----------
function drawGrid(c, bg, W, H) {
  const light = bg.value === 'board'; c.fillStyle = hex(bg.value || 'cobalt'); c.fillRect(0, 0, W, H);
  const step = Math.min(W, H) / 27; c.lineWidth = Math.max(1, W / 1920);
  for (let i = 0, v = 0; v <= Math.max(W, H); i++, v += step) {
    c.strokeStyle = light ? (i % 4 ? 'rgba(27,36,64,0.07)' : 'rgba(27,36,64,0.16)') : (i % 4 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.22)');
    c.beginPath(); if (v <= W) { c.moveTo(v, 0); c.lineTo(v, H); } if (v <= H) { c.moveTo(0, v); c.lineTo(W, v); } c.stroke();
  }
}

// ---------- borders ----------
const BORDER_OPTS = [['none', 'None'], ['solid', 'Solid'], ['double', 'Double'], ['pixel', 'Pixel'], ['brackets', 'Brackets'], ['dashed', 'Dashed'], ['tape', 'Tape']];
const BORDER_NAMES = Object.fromEntries(BORDER_OPTS);
const BORDERED = el => ['rect', 'card'].includes(el.type) || (el.type === 'image' && !['icon', 'logo', 'voice'].includes(el.kind));
const defaultBorderW = el => Math.max(3, Math.round(Math.min(el.w, el.h) * 0.018));
function framePath(c, el, d = 0) {
  const x = el.x - d, y = el.y - d, w = el.w + 2 * d, h = el.h + 2 * d;
  if (el.type === 'card') {
    if (el.style === 'player') return stepPath(c, x, y, w, h, Math.max(3, el.w * 0.024) * 1.1);
    c.beginPath(); return c.roundRect(x, y, w, h, Math.max(0, Math.min(el.w, el.h) * 0.02 + d));
  }
  return shapePath(c, el.shape, x, y, w, h, { radius: Math.max(0, (el.radius ?? 24) + d) });
}
function drawBorder(c, el) {
  const lw = el.strokeW, st = el.frameStyle || 'solid';
  c.save(); c.strokeStyle = c.fillStyle = hex(el.stroke || 'board'); c.lineWidth = lw; c.lineJoin = 'miter'; c.setLineDash([]);
  switch (st) {
    case 'double': c.lineWidth = Math.max(1, lw * 0.4); framePath(c, el, lw * 0.2); c.stroke(); framePath(c, el, lw * 1.3); c.stroke(); break;
    case 'pixel': stepPath(c, el.x - lw / 2, el.y - lw / 2, el.w + lw, el.h + lw, Math.max(lw * 1.6, Math.min(el.w, el.h) * 0.03)); c.stroke(); break;
    case 'dashed': c.setLineDash([lw * 3, lw * 2]); framePath(c, el, lw / 2); c.stroke(); break;
    case 'brackets': {
      const g = lw * 1.6, L = Math.min(el.w, el.h) * 0.16, x0 = el.x - g, y0 = el.y - g, x1 = el.x + el.w + g, y1 = el.y + el.h + g;
      c.lineCap = 'square'; c.beginPath();
      c.moveTo(x0, y0 + L); c.lineTo(x0, y0); c.lineTo(x0 + L, y0); c.moveTo(x1 - L, y0); c.lineTo(x1, y0); c.lineTo(x1, y0 + L);
      c.moveTo(x1, y1 - L); c.lineTo(x1, y1); c.lineTo(x1 - L, y1); c.moveTo(x0 + L, y1); c.lineTo(x0, y1); c.lineTo(x0, y1 - L); c.stroke(); break;
    }
    case 'tape': {
      const tw = Math.min(el.w, el.h) * 0.32, th = tw * 0.3, n = 6; c.globalAlpha *= 0.82;
      for (const [cx, cy, a] of [[el.x + tw * 0.12, el.y + tw * 0.12, -Math.PI / 4], [el.x + el.w - tw * 0.12, el.y + tw * 0.12, Math.PI / 4]]) {
        c.save(); c.translate(cx, cy); c.rotate(a); c.beginPath(); c.moveTo(-tw / 2, -th / 2); c.lineTo(tw / 2, -th / 2);
        for (let i = 1; i <= n; i++) c.lineTo(tw / 2 + (i % 2 ? th * 0.1 : 0), -th / 2 + th * i / n);
        c.lineTo(-tw / 2, th / 2);
        for (let i = n - 1; i >= 0; i--) c.lineTo(-tw / 2 - (i % 2 ? th * 0.1 : 0), -th / 2 + th * i / n);
        c.closePath(); c.fill(); c.restore();
      }
      break;
    }
    case 'scallop': case 'lace': drawSoftBorder(c, el, st); break;
    default: framePath(c, el, lw / 2); c.stroke();
  }
  c.restore();
}

// ---------- photo styles (grayscale, duotone, halftone, sticker outline) ----------
const TREAT_OPTS = [['none', 'None'], ['gray', 'Grayscale'], ['duotone', 'Duotone'], ['halftone', 'Halftone']];
const TREAT_NAMES = Object.fromEntries(TREAT_OPTS);
const PHOTO_EL = el => el && (el.type === 'card' || (el.type === 'image' && !el.kind));
const fxCache = new Map();
const arOf = im => (im.naturalWidth || im.width) / (im.naturalHeight || im.height);
function photoSrc(im, el) {
  const t = el.treat && el.treat !== 'none' ? el.treat : null;
  if (!im || (!t && !el.sticker)) return im;
  const key = im.src + '|' + t + '|' + (el.treatColor || '') + '|' + (el.sticker ? 1 : 0);
  let out = fxCache.get(key); if (out) return out;
  const s = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), W = Math.max(1, Math.round(im.naturalWidth * s)), H = Math.max(1, Math.round(im.naturalHeight * s));
  const mk = () => { const k = document.createElement('canvas'); k.width = W; k.height = H; return k; };
  let cv = mk(); const x = cv.getContext('2d', { willReadFrequently: true });
  if (t === 'gray' || t === 'duotone') x.filter = 'grayscale(1) contrast(1.08)';
  x.drawImage(im, 0, 0, W, H); x.filter = 'none';
  if (t === 'duotone') { x.globalCompositeOperation = 'multiply'; x.fillStyle = hex(el.treatColor || 'ruby'); x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0, W, H); x.globalCompositeOperation = 'source-over'; }
  if (t === 'halftone') {
    const d = x.getImageData(0, 0, W, H).data, ht = mk(), hx = ht.getContext('2d'), step = Math.max(4, Math.round(Math.max(W, H) / 110));
    hx.drawImage(im, 0, 0, W, H); hx.globalCompositeOperation = 'source-in'; hx.fillStyle = C.board; hx.fillRect(0, 0, W, H); hx.globalCompositeOperation = 'source-over';
    hx.fillStyle = hex(el.treatColor || 'ink');
    for (let py = step / 2, row = 0; py < H; py += step, row++) for (let px = step / 2 + (row % 2) * step / 2; px < W; px += step) {
      const i = (Math.floor(py) * W + Math.floor(px)) * 4; if (d[i + 3] < 60) continue;
      const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255, r = step * 0.62 * Math.sqrt(1 - l * 0.92);
      if (r < 0.35) continue; hx.beginPath(); hx.arc(px, py, r, 0, Math.PI * 2); hx.fill();
    }
    cv = ht;
  }
  if (el.sticker) {
    const r = Math.max(3, Math.round(Math.max(W, H) * 0.022)), p = r + 2, st = document.createElement('canvas'); st.width = W + 2 * p; st.height = H + 2 * p;
    const sx = st.getContext('2d');
    for (let a = 0; a < 24; a++) sx.drawImage(cv, p + Math.cos(a / 24 * Math.PI * 2) * r, p + Math.sin(a / 24 * Math.PI * 2) * r);
    sx.globalCompositeOperation = 'source-in'; sx.fillStyle = C.white; sx.fillRect(0, 0, st.width, st.height); sx.globalCompositeOperation = 'source-over'; sx.drawImage(cv, p, p);
    st.padFrac = p / st.height; cv = st;
  }
  if (fxCache.size > 60) fxCache.clear(); fxCache.set(key, cv); return cv;
}

// ---------- house styles: a saved mix of packs and defaults ----------
const HOUSE_BUILTIN = [
  { id: 'om-8bit', builtin: true, name: 'Arcade', packs: ['pixel', 'borders', 'wave', 'onair', 'engage'], chipShape: 'stepped', cardStyle: 'player', frameStyle: 'brackets', frameColor: 'board', treat: 'none', sticker: false, eyebrow: 'mono' },
  { id: 'zine', builtin: true, name: 'Zine', packs: ['zine', 'photo', 'borders'], chipShape: 'rounded', cardStyle: 'headshot', frameStyle: 'tape', frameColor: 'board', treat: 'halftone', sticker: true, eyebrow: 'mono' },
  { id: 'blueprint', builtin: true, name: 'Blueprint explainer', packs: ['blueprint', 'terminal', 'borders'], chipShape: 'rounded', cardStyle: 'headshot', frameStyle: 'dashed', frameColor: 'board', treat: 'none', sticker: false, eyebrow: 'mono' },
];
const allHouses = () => [...HOUSE_BUILTIN, ...Prefs.houses];
const activeHouse = () => allHouses().find(h => h.id === Prefs.active) || null;
function houseSummary(h) {
  if (!h) return 'New elements keep the plain look.';
  const bits = [h.chipShape === 'stepped' && '8-bit tags', h.cardStyle === 'player' && 'player cards', h.frameStyle && h.frameStyle !== 'none' && BORDER_NAMES[h.frameStyle].toLowerCase() + ' borders',
    h.treat && h.treat !== 'none' && TREAT_NAMES[h.treat].toLowerCase() + ' photos', h.sticker && 'sticker outlines', h.eyebrow === 'pixel' && 'pixel labels', h.chipGloss && 'lip-gloss pills', h.chipDot === 'heart' && 'heart icons'].filter(Boolean);
  return 'New elements get ' + (bits.length ? bits.join(', ') : 'no style changes') + '. Packs: ' + h.packs.map(k => PACKS[k]?.name).filter(Boolean).join(', ') + '.';
}
function applyHouse(el, h) {
  if (!h) return el;
  if (el.type === 'chip') { el.shape = h.chipShape || 'rounded'; if (h.chipGloss) el.gloss = true; if (h.chipDot && el.dot) el.dot = h.chipDot; }
  if (el.type === 'card') el.style = h.cardStyle || 'headshot';
  if (el.type === 'text' && el.font === 'label' && h.eyebrow === 'pixel') Object.assign(el, { font: 'pixel', ls: 0, lh: 1.45, size: Math.round(el.size * 0.8) });
  if (el.type === 'card' || (el.type === 'image' && !el.kind) || (el.type === 'rect' && el.hole)) {
    if (h.frameStyle && h.frameStyle !== 'none') { el.frameStyle = h.frameStyle; el.stroke = h.frameColor || 'board'; el.strokeW = el.strokeW || defaultBorderW(el); }
    if (el.type !== 'rect') { el.treat = h.treat || 'none'; if (el.treat === 'duotone') el.treatColor = el.treatColor || 'ruby'; el.sticker = !!h.sticker; }
  }
  return el;
}
function baseReset(el) {
  if (el.type === 'chip') { el.shape = 'rounded'; el.gloss = false; if (el.dot === 'heart') el.dot = 'dot'; }
  if (el.type === 'text') el.glitter = false;
  if (el.type === 'card') el.style = 'headshot';
  if (el.type === 'text' && el.font === 'pixel') Object.assign(el, { font: 'label', ls: 0, lh: 1.3, upper: false });
  if (['rect', 'image'].includes(el.type) && el.shape === 'stepped') el.shape = 'rounded';
  if (BORDERED(el)) el.strokeW = 0;
  if (PHOTO_EL(el)) { el.treat = 'none'; el.sticker = false; }
  return el;
}

// ---------- Extras tab ----------
function renderExtras(d, { H, mini, chipTiles, chipPreviews, tplPreviews }) {
  const house = activeHouse(), on = packOn;
  const grp = (k, body) => `<details class="grp" open><summary class="eyebrow">${PACKS[k].name}</summary><p class="hint">${PACKS[k].blurb}</p>${body}</details>`;
  const wTile = (kind, over = {}, lbl = '', wide = false) => `<div class="tile${wide ? ' wide' : ''}" ${specAttr({ t: 'widget', kind, over })} title="${esc(WIDGETS[kind].name)}"><i data-w="${esc(JSON.stringify({ kind, over }))}"></i>${lbl ? `<span class="lbl">${lbl}</span>` : ''}</div>`;
  const opt = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('');
  const field = (id, l, list, cur) => `<label class="hl">${l}<select class="fld" id="${id}">${opt(list, cur)}</select></label>`;
  const body = {
    pixel: () => `<button class="add-text p" ${specAttr({ t: 'text', preset: 'pixel' })}>Pixel text</button>` +
      H('8-bit tags') + chipTiles(Object.keys(CHIP_PRESETS).filter(k => CHIP_PRESETS[k].extra && !CHIP_PRESETS[k].pack)) +
      H(`Player cards · ${TINTS.length}`) + `<div class="tiles">${TINTS.map(c => `<div class="tile" ${specAttr({ t: 'card', color: c, style: 'player' })} title="${NAMES[c]} player card"><i data-pcard="${c}"></i></div>`).join('')}</div>` +
      H('Pixel corners') + `<div class="tiles">
        <div class="tile" ${specAttr({ t: 'rect', shape: 'stepped' })} title="Pixel shape"><i data-pshape="1"></i></div>
        <div class="tile" ${specAttr({ t: 'frame', shape: 'stepped' })} title="Pixel photo frame"><i data-pframe="1"></i></div>
        <div class="tile checker" ${specAttr({ t: 'rect', hole: 'camera', pixel: true })} title="Pixel camera cutout"><i data-phole="camera"></i><span class="lbl">Camera</span></div>
        <div class="tile checker" ${specAttr({ t: 'rect', hole: 'screen', pixel: true })} title="Pixel screen cutout"><i data-phole="screen"></i><span class="lbl">Screen</span></div>
        <div class="tile" ${specAttr({ t: 'rect', bar: true, pixel: true })} title="Pixel lower-third bar"><i data-pbar="1"></i><span class="lbl">Bar</span></div></div>` +
      H('8-bit templates') + `<div class="tpl-grid">${TEMPLATES.filter(t => t.pack === 'pixel').map(t => `<button class="tpl" data-tpl="${t.id}"><i></i><span>${esc(t.name)}</span><small>${t.w}×${t.h}</small></button>`).join('')}</div>`,
    borders: () => `<div class="tiles">${BORDER_OPTS.map(([v, l]) => `<div class="tile" style="cursor:pointer" data-apply='${JSON.stringify({ frameStyle: v })}' title="${l} border"><i data-bord="${v}"></i><span class="lbl">${l}</span></div>`).join('')}</div>`,
    photo: () => `<div class="tiles">${[['Sticker', { sticker: true }], ['Halftone', { treat: 'halftone' }], ['Duotone', { treat: 'duotone', treatColor: 'ruby' }], ['Grayscale', { treat: 'gray' }], ['None', { treat: 'none', sticker: false }]]
      .map(([l, p]) => `<div class="tile" style="cursor:pointer" data-apply='${JSON.stringify(p)}' title="${l}"><i data-photo='${JSON.stringify(p)}'></i><span class="lbl">${l}</span></div>`).join('')}</div>`,
    terminal: () => `<div class="tiles two">${wTile('terminal', {}, 'Terminal', true)}${wTile('terminal', { mode: 'code', title: 'poster.js', text: "// set up the page\nconst poster = makePoster({\n  size: 'A2',\n  columns: 6,\n})\nposter.print()" }, 'Code panel', true)}${wTile('terminal', { theme: 'light' }, 'Light terminal', true)}${wTile('cmd', {}, 'Install command', true)}</div>`,
    wave: () => `<div class="tiles">${wTile('waveform', {}, 'Bars')}${wTile('waveform', { style: 'line' }, 'Line')}${wTile('waveform', { style: 'dots' }, 'Dots')}${wTile('spectrogram', {}, 'Spectrogram')}${wTile('stamp', {}, 'Timestamp')}</div><div class="tiles two" style="margin-top:8px">${wTile('captions', {}, 'Captions', true)}</div>`,
    onair: () => `<div class="tiles">${wTile('rec', {}, 'Rec')}${wTile('onair', {}, 'On air')}${wTile('countdown', {}, 'Countdown')}</div><div class="tiles two" style="margin-top:8px">${wTile('ticker', {}, 'Ticker', true)}</div>`,
    engage: () => `<div class="tiles two">${wTile('chat', {}, 'Chat', true)}${wTile('poll', {}, 'Poll', true)}${wTile('qa', {}, 'Question', true)}${wTile('goal', {}, 'Goal', true)}</div>`,
    blueprint: () => `<div class="tiles">${['cobalt', 'ink', 'board'].map(v => `<div class="tile bg" data-bg='${JSON.stringify({ type: 'grid', value: v })}' style="background:${C[v]} repeating-linear-gradient(0deg,${v === 'board' ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.18)'} 0 1px,transparent 1px 10px),${C[v]} repeating-linear-gradient(90deg,${v === 'board' ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.18)'} 0 1px,transparent 1px 10px);background-blend-mode:normal"><span class="lbl" style="color:${v === 'board' ? '#1d1d1d' : '#fff'};text-shadow:none">Grid</span></div>`).join('')}</div>
      <div class="tiles" style="margin-top:8px">${wTile('callout', {}, 'Callout')}</div><div class="tiles two" style="margin-top:8px">${wTile('flow', {}, 'Flow diagram', true)}${wTile('dim', {}, 'Dimension', true)}</div>`,
    soft: () => `<div class="tiles">${wTile('sparkles', {}, 'Sparkles')}${wTile('sparkles', { style: 'single' }, 'Sparkle')}${wTile('hearts', {}, 'Heart')}${wTile('hearts', { style: 'outline' }, 'Outline')}${wTile('hearts', { style: 'cluster' }, 'Hearts')}${wTile('bow', {}, 'Bow')}${wTile('bubble', {}, 'Sticker')}${wTile('bubble', { text: 'so good', color: 'wax' }, 'Sticker')}${wTile('flower', {}, 'Daisy')}${wTile('flower', { style: 'blob', color: 'ruby', petals: 5 }, 'Blobby')}${wTile('chrome', {}, 'Chrome')}${wTile('chrome', { shape: 'smiley' }, 'Smiley')}${wTile('chrome', { shape: 'butterfly' }, 'Butterfly')}</div>
      <div class="tiles two" style="margin-top:8px">${wTile('ribbon', {}, 'Ribbon', true)}${wTile('highlight', {}, 'Highlighter', true)}</div>` +
      H('Gloss &amp; heart pills') + chipTiles(Object.keys(CHIP_PRESETS).filter(k => CHIP_PRESETS[k].pack === 'soft')) +
      H('Apply to what you selected') + `<div class="tiles">
        <div class="tile" style="cursor:pointer" data-soft='{"glitter":true}' title="Glitter text"><span class="glit">Glitter</span><span class="lbl">Text</span></div>
        <div class="tile" style="cursor:pointer" data-soft='{"gloss":true}' title="Lip-gloss pill"><span class="glit" style="background:linear-gradient(#FF9EBB,#E3203B);color:#fff;-webkit-background-clip:border-box;background-clip:border-box;border-radius:99px;padding:4px 10px;font-size:12px">Gloss</span><span class="lbl">Pill</span></div>
        <div class="tile" style="cursor:pointer" data-soft='{"dot":"heart"}' title="Heart icon on a pill"><span style="font-size:26px;color:#E3203B">♥</span><span class="lbl">Pill icon</span></div>
        <div class="tile" style="cursor:pointer" data-apply='{"frameStyle":"scallop"}' title="Scalloped border"><i data-bord="scallop"></i><span class="lbl">Scallop</span></div>
        <div class="tile" style="cursor:pointer" data-apply='{"frameStyle":"lace"}' title="Lace border"><i data-bord="lace"></i><span class="lbl">Lace</span></div>
        <div class="tile" style="cursor:pointer" data-soft='{"glitter":false,"gloss":false}' title="Remove glitter and gloss"><span class="lbl">None</span></div></div>`,
    zine: () => `<div class="tiles">${wTile('circle', {}, 'Circle')}${wTile('underline', {}, 'Underline')}${wTile('arrow', {}, 'Arrow')}${wTile('star', {}, 'Starburst')}</div>`,
  };
  const mix = TEMPLATES.filter(t => t.pack === 'mix');
  d.innerHTML = H('House style') + `<p class="hint">A house style sets how new elements look. Pick one, or save your own mix.</p>` + `<select class="fld" id="houseSel"><option value="">Plain</option>${allHouses().map(h => `<option value="${h.id}" ${house?.id === h.id ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select>
      <p class="hint" style="margin:8px 0">${esc(houseSummary(house))}</p>
      <div class="row"><button class="btn secondary block" data-house="apply" ${house ? '' : 'disabled'}>Apply to page</button><button class="btn secondary block" data-house="reset">Reset to plain</button></div>
      ${house && !house.builtin ? `<button class="btn secondary block" data-house="del">Delete “${esc(house.name)}”</button>` : ''}
      <details class="grp"><summary class="eyebrow">New house style</summary><div class="hsform">
        <label class="hl">Name<input class="fld" id="hsName" placeholder="e.g. Friday show"></label>
        ${field('hsChip', 'Tags', [['rounded', 'Tag'], ['pill', 'Pill'], ['stepped', '8-bit']], house?.chipShape || 'rounded')}
        ${field('hsCard', 'Portrait cards', [['headshot', 'Portrait'], ['player', '8-bit player']], house?.cardStyle || 'headshot')}
        ${field('hsFrame', 'Photo & card borders', BORDER_OPTS, house?.frameStyle || 'none')}
        ${field('hsFrameColor', 'Border color', PALETTE.map(k => [k, NAMES[k]]), house?.frameColor || 'board')}
        ${field('hsTreat', 'Photo style', TREAT_OPTS, house?.treat || 'none')}
        ${field('hsSticker', 'Sticker outline', [['no', 'No'], ['yes', 'Yes']], house?.sticker ? 'yes' : 'no')}
        ${field('hsPill', 'Pills', [['plain', 'Plain'], ['gloss', 'Lip-gloss + heart']], house?.chipGloss ? 'gloss' : 'plain')}
        ${field('hsEyebrow', 'Labels', [['mono', 'Plain'], ['pixel', 'Pixel']], house?.eyebrow || 'mono')}
        <p class="hint" style="margin:0">Also saves which packs are switched on below.</p>
        <button class="btn accent block" data-house="save">Save house style</button></div></details>` +
    H('Packs') + `<div class="packs">${Object.entries(PACKS).map(([k, p]) => `<button class="pk${on(k) ? ' on' : ''}" data-pack="${k}" title="${on(k) ? 'Hide' : 'Show'} this pack">${p.name}</button>`).join('')}</div>` +
    Object.keys(PACKS).filter(on).map(k => grp(k, body[k]())).join('') +
    (mix.length ? H('Mix &amp; match templates') + `<div class="tpl-grid">${mix.map(t => `<button class="tpl" data-tpl="${t.id}"><i></i><span>${esc(t.name)}</span><small>${t.w}×${t.h}</small></button>`).join('')}</div>` : '');
  chipPreviews(); tplPreviews();
  const fitPrev = (i, el, W, H2, mw = 62, mh = 62) => i.replaceWith(previewCanvas(() => ({ bg: { type: 'none' }, els: [el] }), W, H2, mw, mh));
  mini('[data-pcard]', i => E('card', { color: i.dataset.pcard, style: 'player', w: 290, h: 350, src: PEEP.p2 }));
  mini('[data-pshape]', () => E('rect', { shape: 'stepped', w: 300, h: 300, fill: 'ruby' }));
  mini('[data-pframe]', () => E('image', { shape: 'stepped', w: 300, h: 300, src: PEEP.p1 }));
  mini('[data-pbar]', () => E('rect', { shape: 'stepped', w: 300, h: 60, fill: 'ink' }));
  mini('[data-phole]', i => E('rect', { shape: 'stepped', w: 300, h: i.dataset.phole === 'camera' ? 300 : 169, fill: 'none', stroke: tileInk(), strokeW: 8 }));
  d.querySelectorAll('[data-bord]').forEach(i => { const st = i.dataset.bord; fitPrev(i, E('image', { x: 40, y: 40, w: 280, h: 280, shape: 'rounded', radius: 30, src: PEEP.p1, strokeW: st === 'none' ? 0 : 12, stroke: st === 'tape' ? 'wax' : 'ruby', frameStyle: st }), 360, 360); });
  d.querySelectorAll('[data-photo]').forEach(i => fitPrev(i, E('image', { x: 0, y: 0, w: 300, h: 300, fit: 'contain', src: PEEP.p4, ...JSON.parse(i.dataset.photo) }), 300, 300));
  d.querySelectorAll('[data-w]').forEach(i => {
    const { kind, over } = JSON.parse(i.dataset.w), el = onLight(W_(kind, { ...over, x: 12, y: 12 })), b = widgetBox(el), wide = i.parentElement.classList.contains('wide');
    fitPrev(i, el, Math.ceil(b.w + 24), Math.ceil(b.h + 24), wide ? 200 : 62, wide ? 52 : 62);
  });
  const hs = $('#houseSel');
  if (hs) hs.onchange = () => {
    Prefs.active = hs.value; const h = activeHouse();
    if (h) Prefs.packsOff = Object.keys(PACKS).filter(k => !h.packs.includes(k));
    renderDrawer(); toast(h ? `New elements now use “${h.name}”` : 'Back to the plain look');
  };
}
function applyToSelected(props) {
  const el = sel && findEl(sel), isBorder = 'frameStyle' in props;
  if (!(isBorder ? el && BORDERED(el) : PHOTO_EL(el))) return toast(isBorder ? 'Select a photo, card, shape or cutout first' : 'Select a photo or portrait card first');
  for (const [k, v] of Object.entries(props)) applyProp(el, k, v);
  commit(); renderInspector(); requestRender();
}
function houseAction(a) {
  const h = activeHouse();
  if (a === 'apply' && h) { page().els.forEach(el => applyHouse(el, h)); commit(); renderAll(); toast(`Applied “${h.name}” to this page`); }
  if (a === 'reset') { page().els.forEach(baseReset); commit(); renderAll(); toast('Styles removed. Elements you added from packs are still here.'); }
  if (a === 'del' && h && !h.builtin) { if (!ask(`Delete the house style “${h.name}”?`, 'h' + h.id)) return; Prefs.houses = Prefs.houses.filter(x => x.id !== h.id); Prefs.active = ''; renderDrawer(); }
  if (a === 'save') {
    const v = id => $('#' + id).value, name = v('hsName').trim();
    if (!name) { $('#hsName').focus(); return toast('Give the house style a name'); }
    const nh = { id: uid(), name, packs: Object.keys(PACKS).filter(packOn), chipShape: v('hsChip'), cardStyle: v('hsCard'), frameStyle: v('hsFrame'), frameColor: v('hsFrameColor'), treat: v('hsTreat'), sticker: v('hsSticker') === 'yes', eyebrow: v('hsEyebrow'), chipGloss: v('hsPill') === 'gloss', chipDot: v('hsPill') === 'gloss' ? 'heart' : '' };
    Prefs.houses = [...Prefs.houses, nh]; Prefs.active = nh.id; renderDrawer(); toast(`Saved “${name}”. New elements use it now.`);
  }
}
function extrasClick(e) {
  const pk = e.target.closest('[data-pack]');
  if (pk) { const k = pk.dataset.pack, off = Prefs.packsOff; Prefs.packsOff = off.includes(k) ? off.filter(x => x !== k) : [...off, k]; renderDrawer(); renderInspector(); return true; }
  const ap = e.target.closest('[data-apply]'); if (ap) { applyToSelected(JSON.parse(ap.dataset.apply)); return true; }
  const hb = e.target.closest('[data-house]'); if (hb) { houseAction(hb.dataset.house); return true; }
  const sf = e.target.closest('[data-soft]'); if (sf) { softApply(JSON.parse(sf.dataset.soft)); return true; }
  return false;
}

// ---------- inspector pieces ----------
function widgetFields(el) {
  return WIDGETS[el.kind].fields.map(([k, l, t, o]) => {
    const v = el[k];
    if (t === 'area') return `<div class="row"><label>${l}<textarea class="fld" data-k="${k}" data-t="str" rows="3">${esc(v)}</textarea></label></div>`;
    if (t === 'text') return `<div class="row"><label>${l}<input class="fld" data-k="${k}" data-t="str" value="${esc(v)}"></label></div>`;
    if (t === 'num') return `<div class="row">${num(k, l, v)}</div>`;
    if (t === 'range') return `<div class="row">${range(k, l, v, o[0], o[1], o[2])}</div>`;
    if (t === 'seg') return `<div class="row">${seg(k, v, o)}</div>`;
    if (t === 'tog') return `<div style="margin-top:8px">${tog(k, l, v)}</div>`;
    if (t === 'color') return `<div class="row" style="display:block"><span class="eyebrow muted" style="font-size:10px">${l}</span>${sw(k, v, { list: PALETTE })}</div>`;
    return '';
  }).join('');
}
function borderSec(el) {
  const on = el.strokeW > 0, st = on ? (el.frameStyle || 'solid') : 'none';
  if (!packOn('borders') && !on) return '';
  return sec('Border', `<div class="row">${seg('frameStyle', st, BORDER_OPTS.slice(0, 3))}</div><div class="row">${seg('frameStyle', st, BORDER_OPTS.slice(3, 6))}</div><div class="row">${seg('frameStyle', st, BORDER_OPTS.slice(6))}</div>` +
    (on ? `<div class="row">${num('strokeW', st === 'tape' ? 'Size' : 'Width', el.strokeW)}</div>${sw('stroke', el.stroke, { list: PALETTE })}` : ''));
}
function photoSec(el) {
  const used = (el.treat && el.treat !== 'none') || el.sticker;
  if (!packOn('photo') && !used) return '';
  return sec('Photo style', `<div class="row">${seg('treat', el.treat || 'none', TREAT_OPTS)}</div>` +
    (['duotone', 'halftone'].includes(el.treat) ? sw('treatColor', el.treatColor || (el.treat === 'duotone' ? 'ruby' : 'ink'), { list: PALETTE }) : '') +
    `<div style="margin-top:8px">${tog('sticker', 'Sticker outline (cutout photos)', el.sticker)}</div>`);
}

// ---------- mix-and-match templates (built lazily, so they can use app.js helpers) ----------
const MIX_TEMPLATES = [
  { id: 'mix-code', group: 'Mix & match', extra: true, pack: 'mix', name: 'Live coding: terminal + waveform', w: 1280, h: 720, build: () => [{ bg: { type: 'tint', value: 'ink' }, els: [
    E('logo', { x: 44, y: 44, w: 178 }),
    rightX(E('chip', { text: 'Live design', dot: 'dot', dotColor: 'ruby', size: 17, y: 40, bg: 'board', fg: 'ink' }), 1280, 44),
    H_('Build a site in one stream', { x: 64, y: 140, w: 540, size: 70 }),
    W_('waveform', { x: 64, y: 420, w: 500, h: 110, color: 'sky' }),
    W_('terminal', { x: 660, y: 112, w: 576, h: 300, size: 19, text: '$ npm create vite@latest\n$ npm run dev\nReady on localhost:5173' }),
    E('card', { x: 1004, y: 452, w: 200, h: 200, color: 'ruby', src: PEEP.p1, strokeW: 4, stroke: 'board', frameStyle: 'brackets' }),
    E('chip', { text: 'Thurs, March 4 at 11 AM', dot: 'play', size: 18, x: 64, y: 606, bg: 'board', fg: 'ink' }),
  ] }] },
  { id: 'mix-overlay', group: 'Mix & match', extra: true, pack: 'mix', name: 'Engagement overlay', w: 1920, h: 1080, build: () => [{ bg: { type: 'none' }, els: [
    W_('rec', { x: 64, y: 64 }),
    rightX(W_('onair', { y: 60, size: 36 }), 1920, 64),
    W_('chat', { x: 1300, y: 260, w: 556 }),
    W_('poll', { x: 1300, y: 470, w: 556 }),
    W_('goal', { x: 64, y: 860, w: 620 }),
    W_('ticker', { x: 64, y: 960, w: 1792 }),
  ] }] },
  { id: 'mix-blueprint', group: 'Mix & match', extra: true, pack: 'mix', name: 'Blueprint explainer', w: 1280, h: 720, build: () => [{ bg: { type: 'grid', value: 'cobalt' }, els: [
    E('logo', { x: 44, y: 44, w: 178 }),
    EB_('How an idea becomes a print', { x: 64, y: 118, w: 600, size: 18 }),
    H_('From sketch to press in a day', { x: 64, y: 150, w: 940, size: 62 }),
    W_('star', { x: 1080, y: 96, size: 24 }),
    W_('callout', { x: 404, y: 262, w: 300, h: 96, size: 18, text: 'Set the type' }),
    W_('flow', { x: 64, y: 340, w: 1152, size: 22 }),
    W_('circle', { x: 640, y: 312, w: 300, h: 122, size: 7, color: 'wax' }),
    W_('dim', { x: 64, y: 460, w: 1152, size: 18, text: 'One working day' }),
    E('chip', { text: 'Thurs, March 4 at 11 AM', dot: 'play', size: 18, x: 64, y: 606 }),
  ] }] },
];

function softApply(p) {
  const el = sel && findEl(sel);
  if ('glitter' in p && el?.type === 'text') { el.glitter = p.glitter; if ('gloss' in p) {} }
  else if (('gloss' in p || 'dot' in p) && el?.type === 'chip') { if ('gloss' in p) el.gloss = p.gloss; if (p.dot) el.dot = p.dot; if (p.gloss && ['ink', 'board'].includes(el.bg)) { el.bg = 'ruby'; el.soft = false; el.fg = 'white'; } }
  else return toast('glitter' in p && !('gloss' in p) ? 'Select some text first' : 'gloss' in p && !('glitter' in p) || 'dot' in p ? 'Select a pill first' : 'Select text or a pill first');
  commit(); renderInspector(); requestRender();
}
