'use strict';
/* Pasteup: a drag-and-drop editor for stream, video and social graphics.
   Everything is drawn on a <canvas>, so the PNG export matches the editor exactly. */

// ---------- shared ----------
// the look (colors, fonts, patterns, art) lives in theme.js
const ask = msg => confirm(msg);
const hex = k => (k && C[k]) || k || 'transparent';

// ---------- tiny helpers ----------
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2200); }

// ---------- state ----------
let D = null;          // current design {id,name,w,h,pages:[{id,bg,els}],uploads:{}}
let P = 0;             // current page index
let sel = null;        // selected element id
let hover = null;
let scale = 1;
let drag = null;
let guides = [];
let editingId = null;
let dropTarget = null;
let clip = null;
let tab = 'templates';
let history = [], future = [], lastSnap = null;

const cv = $('#cv'), ctx = cv.getContext('2d');
const mctx = document.createElement('canvas').getContext('2d');
const page = () => D.pages[P];
// pages can have their own size (a blog kit has one page per platform); D.w / D.h always mirror the current page
function usePage(i) { P = clamp(i, 0, D.pages.length - 1); const pg = D.pages[P]; D.w = pg.w || D.w; D.h = pg.h || D.h; }
let showSafe = true;
const findEl = id => page().els.find(e => e.id === id);

// ---------- images ----------
const imgCache = new Map();
let drawDesign = null; // set while drawing a preview of another design
function srcURL(src) { if (!src) return null; if (src.startsWith('up:')) return (drawDesign || D)?.uploads?.[src.slice(3)]?.data || null; return src; }
function img(src) {
  const u = srcURL(src); if (!u) return null;
  let im = imgCache.get(u);
  if (!im) { im = new Image(); im.onload = () => { requestRender(); refreshPreviews(); }; im.src = u; imgCache.set(u, im); }
  return im.complete && im.naturalWidth ? im : null;
}
function loadImg(src) {
  return new Promise(res => {
    const ready = img(src); if (ready) return res(ready);
    const im = imgCache.get(srcURL(src)); if (!im) return res(null);
    im.addEventListener('load', () => res(im), { once: true });
    im.addEventListener('error', () => res(null), { once: true });
  });
}

// ---------- element model ----------
const DEF = {
  text: { x: 0, y: 0, w: 600, text: 'Text', font: 'sans', size: 48, color: 'board', align: 'left', upper: false, shadow: false },
  chip: { x: 0, y: 0, text: 'Label', size: 24, dot: null, dotColor: 'ruby', bg: 'ink', fg: 'board', shape: 'rounded', soft: false },
  rect: { x: 0, y: 0, w: 300, h: 300, fill: 'ruby', shape: 'rect', radius: 24, stroke: 'board', strokeW: 0, hole: false, glassTone: 'dark' },
  image: { x: 0, y: 0, w: 400, h: 400, src: null, shape: 'rect', radius: 24, fit: 'cover', zoom: 1, ax: 0.5, ay: 0.5, stroke: 'board', strokeW: 0, blend: 'normal', tint: null, kind: null },
  card: { x: 0, y: 0, w: 290, h: 350, src: null, color: 'ruby', border: 'ink', tag: '', zoom: 1, ox: 0, style: 'headshot' },
  logo: { x: 0, y: 0, w: 240, color: 'board' },
  widget: { x: 0, y: 0, w: 400, h: 200, kind: 'waveform', size: 24 },
};
const E = (type, p = {}) => ({ id: uid(), type, opacity: 1, ...clone(DEF[type]), ...p });

const TEXT_PRESETS = {
  headline: { font: 'display', size: 110, w: 1000, text: 'Add a headline', ls: -0.01, lh: 1.0, upper: false },
  subhead: { font: 'sans', size: 44, w: 800, text: 'Add a subhead', ls: -0.01, lh: 1.15, upper: false },
  label: { font: 'label', size: 24, w: 520, text: 'Add a label', ls: 0, lh: 1.3, upper: false },
  body: { font: 'body', size: 30, w: 700, text: 'Add some body text', ls: 0, lh: 1.35, upper: false },
  pixel: { font: 'pixel', size: 36, w: 640, text: 'Player 1', ls: 0, lh: 1.45, upper: false, extra: true },
};
const CHIP_PRESETS = {
  live: { text: 'Live', dot: 'dot', dotColor: 'ruby' },
  show: { text: 'Studio hour, live', dot: 'dot', dotColor: 'ruby' },
  date: { text: 'Thurs, March 4 at 11 AM', dot: 'play', dotColor: 'ruby' },
  light: { text: 'New episode', bg: 'board', fg: 'ink' },
  accent: { text: 'Guest', bg: 'ruby', fg: 'white' },
  topic: { text: 'Live design', bg: 'cobalt', fg: 'white' },
  pxLive: { text: 'Live', dot: 'dot', dotColor: 'ruby', shape: 'stepped', extra: true },
  pxPlayer: { text: 'Player 1', dot: 'play', dotColor: 'ruby', shape: 'stepped', extra: true },
  glossNew: { text: 'New launch', dot: 'heart', dotColor: 'white', gloss: true, bg: 'ruby', fg: 'white', extra: true, pack: 'soft' },
  glossGold: { text: 'So good', dot: 'heart', dotColor: 'ruby', gloss: true, bg: 'wax', fg: 'ink', extra: true, pack: 'soft' },
  heartLive: { text: 'Live', dot: 'heart', dotColor: 'ruby', extra: true, pack: 'soft' },
  pxLight: { text: 'Press start', bg: 'board', fg: 'ink', shape: 'stepped', extra: true },
};

function lhOf(el) { return el.lh ?? (FONTS[el.font] || FONTS.sans).lh; }
function setFont(c, el) {
  const f = FONTS[el.font] || FONTS.sans;
  c.font = `${f.weight} ${el.size}px ${f.family}`;
  c.letterSpacing = ((el.ls ?? f.ls) * el.size) + 'px';
}
function textLines(el) {
  setFont(mctx, el);
  const t = el.upper ? el.text.toUpperCase() : el.text;
  const out = [];
  for (const para of t.split('\n')) {
    let line = '';
    for (const w of para.split(/ +/)) {
      const test = line ? line + ' ' + w : w;
      if (line && mctx.measureText(test).width > el.w + 0.5) { out.push(line); line = w; } else line = test;
    }
    out.push(line);
  }
  return out;
}
const chipType = el => el.shape === 'stepped' ? [700, 0.04] : [700, 0];
function chipMetrics(el) {
  const [wt, ls] = chipType(el);
  mctx.font = `${wt} ${el.size}px Figtree`;
  mctx.letterSpacing = (ls * el.size) + 'px';
  const tw = mctx.measureText(el.text).width - ls * el.size;
  const dw = el.dot ? el.size * 1.15 : 0;
  const padX = el.size * (el.shape === 'pill' ? 1.05 : 0.85);
  return { w: padX * 2 + dw + tw, h: el.size * 2.35, padX, dw };
}
function bbox(el) {
  switch (el.type) {
    case 'text': return { x: el.x, y: el.y, w: el.w, h: Math.max(1, textLines(el).length) * el.size * lhOf(el) };
    case 'chip': { const m = chipMetrics(el); return { x: el.x, y: el.y, w: m.w, h: m.h }; }
    case 'logo': return { x: el.x, y: el.y, w: el.w, h: el.w * LOGO_AR };
    case 'widget': return widgetBox(el);
    default: return { x: el.x, y: el.y, w: el.w, h: el.h };
  }
}
function label(el) {
  switch (el.type) {
    case 'text': return el.text.split('\n')[0] || 'Text';
    case 'chip': return el.text || 'Tag';
    case 'rect': return el.hole ? (el.name || 'Transparent cutout') : ({ rect: 'Rectangle', stepped: 'Pixel shape' }[el.shape] || el.shape[0].toUpperCase() + el.shape.slice(1));
    case 'image': return el.name || (el.src ? (el.src.startsWith('up:') ? (D.uploads[el.src.slice(3)]?.name || 'Upload') : el.src.split('/').pop().replace(/\.\w+$/, '')) : 'Photo frame');
    case 'card': return 'Portrait card' + (el.tag ? ' · ' + el.tag : '');
    case 'logo': return Brand.data.name + ' logo';
    case 'widget': return WIDGETS[el.kind]?.name || 'Element';
  }
}
const TYPE_LABEL = { text: 'Text', chip: 'Tag', rect: 'Shape', image: 'Image', card: 'Card', logo: 'Logo', widget: 'Element' };
const typeLabel = el => el.type === 'widget' && WIDGETS[el.kind]?.base ? 'Data' : TYPE_LABEL[el.type];

// ---------- drawing ----------
function stepPath(c, x, y, w, h, s) {
  s = Math.min(s, w / 4, h / 4);
  const p = [[2*s,0],[w-2*s,0],[w-2*s,s],[w-s,s],[w-s,2*s],[w,2*s],[w,h-2*s],[w-s,h-2*s],[w-s,h-s],[w-2*s,h-s],[w-2*s,h],[2*s,h],[2*s,h-s],[s,h-s],[s,h-2*s],[0,h-2*s],[0,2*s],[s,2*s],[s,s],[2*s,s]];
  c.beginPath(); p.forEach(([px, py], i) => (i ? c.lineTo(x + px, y + py) : c.moveTo(x + px, y + py))); c.closePath();
}
function shapePath(c, shape, x, y, w, h, opt = {}) {
  c.beginPath();
  switch (shape) {
    case 'stepped': return stepPath(c, x, y, w, h, opt.step || Math.max(4, Math.min(w, h) * 0.028));
    case 'rounded': return c.roundRect(x, y, w, h, Math.min(opt.radius ?? 24, w / 2, h / 2));
    case 'pill': return c.roundRect(x, y, w, h, Math.min(w, h) / 2);
    case 'circle': return c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    default: return c.rect(x, y, w, h);
  }
}
function placeFit(c, im, x, y, w, h, fit = 'cover', ax = 0.5, ay = 0.5, zoom = 1) {
  const iw = im.naturalWidth || im.width || 512, ih = im.naturalHeight || im.height || 512;
  const s = (fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih)) * zoom;
  const dw = iw * s, dh = ih * s;
  c.drawImage(im, x + (w - dw) * ax, y + (h - dh) * ay, dw, dh);
}
function placeholder(c, x, y, w, h, text) {
  c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(x, y, w, h);
  const fs = clamp(Math.min(w, h) * 0.07, 11, 40);
  c.font = `600 ${fs}px Figtree`; c.letterSpacing = '0px';
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, x + w / 2, y + h / 2); c.textAlign = 'left';
}
function drawBg(c, bg, W, H) {
  if (!bg || bg.type === 'none') return;
  if (bg.type === 'pattern') return drawPattern(c, bg.value, W, H);
  if (bg.type === 'tint') return fillTint(c, bg.value, 0, 0, W, H, bg.dots !== false);
  if (bg.type === 'grid') return drawGrid(c, bg, W, H);
  if (bg.type === 'image') { const im = img(bg.value); if (im) placeFit(c, im, 0, 0, W, H); return; }
  c.fillStyle = hex(bg.value); c.fillRect(0, 0, W, H);
}
const softFill = k => { const [r, g, b] = hexRGB(k); return `rgba(${r},${g},${b},0.15)`; };
const DRAW = {
  text(c, el) {
    if (el.glitter) return glitterText(c, el, x => DRAW.textBody(x, el));
    DRAW.textBody(c, el);
  },
  textBody(c, el) {
    const lines = textLines(el); setFont(c, el);
    const f = FONTS[el.font] || FONTS.sans, trail = (el.ls ?? f.ls) * el.size, L = el.size * lhOf(el);
    c.fillStyle = hex(el.color); c.textBaseline = 'middle'; c.textAlign = 'left';
    if (el.shadow) { c.shadowColor = 'rgba(0,0,0,0.38)'; c.shadowBlur = el.size * 0.18; c.shadowOffsetY = el.size * 0.05; }
    lines.forEach((ln, i) => {
      const w = c.measureText(ln).width - trail;
      const x = el.align === 'center' ? el.x + (el.w - w) / 2 : el.align === 'right' ? el.x + el.w - w : el.x;
      c.fillText(ln, x, el.y + L * (i + 0.5) + el.size * (el.font === 'display' ? 0.06 : 0.03));
    });
  },
  chip(c, el) {
    const m = chipMetrics(el), { x, y } = el;
    if (el.gloss) glossFill(c, el, m);
    else { c.fillStyle = el.soft ? softFill(el.bg) : hex(el.bg); shapePath(c, el.shape, x, y, m.w, m.h, { step: el.size * 0.26, radius: el.size * 0.4 }); c.fill(); }
    let tx = x + m.padX; const cy = y + m.h / 2;
    if (el.dot) {
      const r = el.size * 0.3; c.fillStyle = hex(el.dotColor); c.beginPath();
      if (el.dot === 'play') { c.moveTo(tx, cy - r * 1.15); c.lineTo(tx + r * 2, cy); c.lineTo(tx, cy + r * 1.15); c.closePath(); }
      else if (el.dot === 'heart') heartPath(c, tx + r, cy, r * 2.3);
      else c.arc(tx + r, cy, r, 0, Math.PI * 2);
      c.fill(); tx += m.dw;
    }
    const [wt, ls] = chipType(el);
    c.font = `${wt} ${el.size}px Figtree`; c.letterSpacing = (ls * el.size) + 'px';
    c.fillStyle = hex(el.fg); c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillText(el.text, tx, cy + el.size * 0.05);
  },
  rect(c, el, editing, pg, W, H) {
    if (el.fill === 'glass') return drawGlass(c, el, pg, W, H);
    shapePath(c, el.shape, el.x, el.y, el.w, el.h, { radius: el.radius });
    if (el.hole) { c.globalCompositeOperation = 'destination-out'; c.globalAlpha = 1; c.fillStyle = '#000'; c.fill(); c.globalCompositeOperation = 'source-over'; }
    else if (el.fill && el.fill !== 'none') { c.fillStyle = hex(el.fill); c.fill(); }
  },
  image(c, el, editing) {
    const im = img(el.src), { x, y, w, h } = el;
    c.save(); shapePath(c, el.shape, x, y, w, h, { radius: el.radius }); c.clip();
    if (el.back) { c.fillStyle = hex(el.back); c.fillRect(x, y, w, h); }
    if (el.blend === 'multiply') c.globalCompositeOperation = 'multiply';
    if (im && el.tint) c.drawImage(tinted(im, el.tint, w, h), x, y, w, h);
    else if (im) placeFit(c, photoSrc(im, el), x, y, w, h, el.fit, el.ax, el.ay, el.zoom);
    else if (editing) placeholder(c, x, y, w, h, el.src ? 'Loading…' : 'Drop a photo');
    c.restore();
  },
  card(c, el, editing) {
    if (el.style !== 'player') return drawHeadshot(c, el, editing);
    const { x, y, w, h } = el, b = Math.max(3, w * 0.024), s = b * 1.1;
    c.fillStyle = hex(el.border); stepPath(c, x, y, w, h, s); c.fill();
    const ix = x + b, iy = y + b, iw = w - 2 * b, ih = h - 2 * b;
    c.save(); stepPath(c, ix, iy, iw, ih, s * 0.85); c.clip();
    fillTint(c, el.color, ix, iy, iw, ih);
    const im = photoSrc(img(el.src), el);
    if (im) {
      const dh = ih * 0.97 * (el.zoom || 1), dw = arOf(im) * dh;
      c.drawImage(im, ix + (iw - dw) / 2 + (el.ox || 0) * iw, iy + ih - dh + ih * 0.018 + dh * (im.padFrac || 0), dw, dh);
    } else if (editing) placeholder(c, ix, iy, iw, ih, 'Drop a photo');
    c.restore();
    if (el.tag) DRAW.chip(c, { text: el.tag, size: Math.max(8, w * 0.052), bg: 'ink', fg: 'board', shape: 'stepped', x: ix + w * 0.035, y: iy + w * 0.035 });
  },
  widget(c, el, editing, pg, W, H) { WIDGETS[el.kind]?.draw(c, el, pg, W, H); },
  logo(c, el) { drawLogo(c, el.x, el.y, el.w, el.color); },
};
// Headshot card (design system, Headshots): smooth brand gradient, rounded corners, photo standing on the bottom edge
function drawHeadshot(c, el, editing) {
  const { x, y, w, h } = el, r = Math.min(w, h) * 0.02;
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, r); c.clip();
  fillTint(c, el.color, x, y, w, h);
  const im = photoSrc(img(el.src), el);
  if (im) { const dh = h * 0.97 * (el.zoom || 1), dw = arOf(im) * dh; c.drawImage(im, x + (w - dw) / 2 + (el.ox || 0) * w, y + h - dh + dh * (im.padFrac || 0), dw, dh); }
  else if (editing) placeholder(c, x, y, w, h, 'Drop a photo');
  c.restore();
  if (el.tag) DRAW.chip(c, { text: el.tag, size: Math.max(8, w * 0.045), bg: 'ink', fg: 'board', shape: 'rounded', x: x + w * 0.055, y: y + w * 0.055 });
}
// Glass (design system): blurred backdrop, 5% white on dark or 70% on light, glare edge at the corners
function drawGlass(c, el, pg, W, H) {
  const { x, y, w, h } = el, light = el.glassTone === 'light';
  c.save(); shapePath(c, el.shape, x, y, w, h, { radius: el.radius }); c.clip();
  c.filter = `blur(${Math.max(6, Math.round(W / 72))}px)`; drawBg(c, pg.bg, W, H); c.filter = 'none';
  c.fillStyle = light ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.05)'; c.fillRect(x, y, w, h);
  c.restore();
  const g = c.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(0.5, light ? 'rgba(27,36,64,0.1)' : 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0.8)');
  c.lineWidth = Math.max(1.5, W / 960); c.strokeStyle = g; shapePath(c, el.shape, x, y, w, h, { radius: el.radius }); c.stroke();
}
// recolor a one-color icon (SVG) to a brand color
const tintCache = new Map();
function tinted(im, color, w, h) {
  const key = im.src + '|' + color + '|' + Math.round(w) + 'x' + Math.round(h);
  let t = tintCache.get(key); if (t) return t;
  t = document.createElement('canvas'); t.width = Math.max(1, Math.round(w)); t.height = Math.max(1, Math.round(h));
  const x = t.getContext('2d'); placeFit(x, im, 0, 0, t.width, t.height, 'contain');
  x.globalCompositeOperation = 'source-in'; x.fillStyle = hex(color); x.fillRect(0, 0, t.width, t.height);
  if (tintCache.size > 200) tintCache.clear(); tintCache.set(key, t); return t;
}
function drawPage(c, pg, W, H, editing, upto) {
  c.save(); c.clearRect(0, 0, W, H);
  drawBg(c, pg.bg, W, H);
  for (const el of pg.els) {
    if (upto && el.id === upto) break;
    if (el.hidden || (editing && el.id === editingId)) continue;
    c.save(); c.globalAlpha = el.opacity ?? 1; DRAW[el.type](c, el, editing, pg, W, H); if (el.strokeW > 0 && BORDERED(el)) drawBorder(c, el); c.restore();
  }
  c.restore();
}

// ---------- main render + overlay ----------
let rq = false;
function requestRender() { if (!rq) { rq = true; requestAnimationFrame(() => { rq = false; render(); }); } }
function render() {
  if (!D) return;
  if (cv.width !== D.w || cv.height !== D.h) { cv.width = D.w; cv.height = D.h; }
  drawPage(ctx, page(), D.w, D.h, true);
  drawOverlay(ctx);
  thumbsSoon();
}
function handlesFor(el) {
  const b = bbox(el), ks = ['nw', 'ne', 'sw', 'se'];
  if (el.type === 'text') ks.push('e', 'w');
  if (['rect', 'image', 'card'].includes(el.type)) ks.push('n', 's', 'e', 'w');
  if (el.type === 'widget') { const bx = WIDGETS[el.kind]?.box; if (bx === 'free') ks.push('n', 's', 'e', 'w'); if (bx === 'width') ks.push('e', 'w'); }
  return ks.map(k => ({ k, x: b.x + (k.includes('w') ? 0 : k.includes('e') ? b.w : b.w / 2), y: b.y + (k.includes('n') ? 0 : k.includes('s') ? b.h : b.h / 2) }));
}
function drawOverlay(c) {
  const px = 1 / scale;
  c.save();
  // cutout outlines so people can see transparent holes
  for (const el of page().els) if (el.type === 'rect' && el.hole && !el.hidden) {
    c.setLineDash([6 * px, 5 * px]); c.lineWidth = 1.5 * px; c.strokeStyle = 'rgba(255,255,255,0.8)';
    shapePath(c, el.shape, el.x, el.y, el.w, el.h, { radius: el.radius }); c.stroke(); c.setLineDash([]);
    const fs = 12 * px; c.font = `600 ${fs}px Figtree`; c.letterSpacing = '0px'; c.fillStyle = 'rgba(255,255,255,0.85)'; c.textBaseline = 'top';
    c.fillText((el.name || 'Transparent cutout'), el.x + 14 * px, el.y + 12 * px);
  }
  const box = (el, color, w) => { const b = bbox(el); c.lineWidth = w * px; c.strokeStyle = color; c.strokeRect(b.x, b.y, b.w, b.h); };
  if (hover && hover !== sel) { const h = findEl(hover); if (h) box(h, 'rgba(36,71,216,0.55)', 1.5); }
  if (dropTarget) { const t = findEl(dropTarget); if (t) box(t, C.cobalt, 4); }
  const s = sel && findEl(sel);
  if (s && !editingId) {
    box(s, C.cobalt, 2);
    if (!s.locked) for (const h of handlesFor(s)) {
      const r = (h.k.length === 2 ? 6 : 5) * px;
      c.fillStyle = '#fff'; c.strokeStyle = C.cobalt; c.lineWidth = 1.5 * px;
      c.beginPath(); if (h.k.length === 2) c.arc(h.x, h.y, r, 0, Math.PI * 2); else c.roundRect(h.x - r * 1.4, h.y - r * 0.8, r * 2.8, r * 1.6, r); c.fill(); c.stroke();
    }
  }
  const spg = page();
  if (spg.safe && showSafe) {
    const r = safeRect(D.w, D.h, spg.safe);
    c.setLineDash([10 * px, 6 * px]); c.lineWidth = 1.5 * px; c.strokeStyle = 'rgba(255,201,51,0.95)'; c.strokeRect(r.x, r.y, r.w, r.h); c.setLineDash([]);
    const fs = 11 * px; c.font = `600 ${fs}px Figtree`; c.letterSpacing = '0px'; c.fillStyle = 'rgba(255,201,51,0.95)'; c.textBaseline = 'top';
    c.fillText(`Safe area for a ${spg.safe}:1 crop`, r.x + 8 * px, r.y + 8 * px);
  }
  c.strokeStyle = C.cobalt; c.lineWidth = 1 * px;
  for (const g of guides) { c.beginPath(); if (g.x != null) { c.moveTo(g.x, 0); c.lineTo(g.x, D.h); } else { c.moveTo(0, g.y); c.lineTo(D.w, g.y); } c.stroke(); }
  c.restore();
}

// ---------- layout / fit ----------
function fit() {
  if (!D) return;
  const wrap = $('#stageWrap'), aw = wrap.clientWidth - 64, ah = wrap.clientHeight - 64;
  scale = Math.max(0.05, Math.min(aw / D.w, ah / D.h));
  const st = $('#stage'); st.style.width = D.w * scale + 'px'; st.style.height = D.h * scale + 'px';
  requestRender();
}
new ResizeObserver(fit).observe($('#stageWrap'));

// ---------- pointer interaction ----------
function pt(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; }
function hitTest(p, filter) {
  const els = page().els;
  for (let i = els.length - 1; i >= 0; i--) {
    const el = els[i]; if (el.hidden || (filter && !filter(el))) continue;
    const b = bbox(el); if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return el;
  }
  return null;
}
function select(id) { if (sel === id) return; sel = id; renderInspector(); requestRender(); }

cv.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  closeEditor();
  const p = pt(e), HS = 9 / scale;
  const cur = sel && findEl(sel);
  if (cur && !cur.locked) for (const h of handlesFor(cur)) {
    if (Math.abs(p.x - h.x) <= HS && Math.abs(p.y - h.y) <= HS) {
      drag = { mode: 'resize', h: h.k, orig: clone(cur), ob: bbox(cur) }; cv.setPointerCapture(e.pointerId); return;
    }
  }
  const hit = hitTest(p);
  if (hit) {
    select(hit.id);
    if (!hit.locked) { drag = { mode: 'move', start: p, ox: hit.x, oy: hit.y, ob: bbox(hit) }; cv.setPointerCapture(e.pointerId); }
  } else { select(null); drag = null; }
});
cv.addEventListener('pointermove', e => {
  const p = pt(e);
  if (!drag) {
    const h = hitTest(p); const id = h ? h.id : null;
    if (id !== hover) { hover = id; requestRender(); }
    const cur = sel && findEl(sel);
    let cursor = h && !h.locked ? 'move' : 'default';
    if (cur && !cur.locked) for (const hd of handlesFor(cur)) if (Math.abs(p.x - hd.x) <= 9 / scale && Math.abs(p.y - hd.y) <= 9 / scale) cursor = ({ n: 'ns', s: 'ns', e: 'ew', w: 'ew', nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw' })[hd.k] + '-resize';
    cv.style.cursor = cursor; return;
  }
  const el = findEl(sel); if (!el) return;
  if (drag.mode === 'move') {
    let nx = drag.ox + p.x - drag.start.x, ny = drag.oy + p.y - drag.start.y;
    guides = [];
    if (!e.altKey) { const s = snap(el, nx, ny, drag.ob.w, drag.ob.h); nx = s.x; ny = s.y; }
    el.x = Math.round(nx); el.y = Math.round(ny); drag.moved = true;
  } else resize(el, drag, p, e.shiftKey);
  requestRender(); syncPosFields();
});
function endDrag() { if (drag) { const changed = drag.moved || drag.mode === 'resize'; drag = null; guides = []; if (changed) { commit(); renderInspector(); } requestRender(); } }
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('pointerleave', () => { if (!drag && hover) { hover = null; requestRender(); } });
cv.addEventListener('dblclick', e => {
  const h = hitTest(pt(e)); if (!h) return;
  if (h.type === 'text') openEditor(h);
  else if (h.type === 'chip' || h.type === 'card' || h.type === 'widget') { const f = document.querySelector('#inspector [data-k="text"], #inspector [data-k="tag"], #inspector [data-k="label"]'); f?.focus(); f?.select?.(); }
  else if (h.type === 'image') pickFile(h.id);
});

function snap(el, x, y, w, h) {
  const T = 7 / scale, xs = [0, D.w / 2, D.w], ys = [0, D.h / 2, D.h];
  for (const o of page().els) { if (o.id === el.id || o.hidden) continue; const b = bbox(o); xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.y, b.y + b.h / 2, b.y + b.h); }
  let bx = null, by = null;
  for (const [off, v] of [[0, x], [w / 2, x + w / 2], [w, x + w]]) for (const t of xs) { const d = Math.abs(v - t); if (d < T && (!bx || d < bx.d)) bx = { d, x: t - off, g: t }; }
  for (const [off, v] of [[0, y], [h / 2, y + h / 2], [h, y + h]]) for (const t of ys) { const d = Math.abs(v - t); if (d < T && (!by || d < by.d)) by = { d, y: t - off, g: t }; }
  if (bx) { x = bx.x; guides.push({ x: bx.g }); }
  if (by) { y = by.y; guides.push({ y: by.g }); }
  return { x, y };
}
function resize(el, d, p, shift) {
  const o = d.orig, ob = d.ob, h = d.h, R = ob.x + ob.w, Bt = ob.y + ob.h;
  let nx = ob.x, ny = ob.y, nr = R, nb = Bt;
  if (h.includes('w')) nx = Math.min(p.x, R - 12);
  if (h.includes('e')) nr = Math.max(p.x, ob.x + 12);
  if (h.includes('n')) ny = Math.min(p.y, Bt - 12);
  if (h.includes('s')) nb = Math.max(p.y, ob.y + 12);
  let nw = nr - nx, nh = nb - ny;
  const corner = h.length === 2;
  const keepsAspect = ['text', 'chip', 'logo', 'image', 'card', 'widget'].includes(el.type);
  if (corner && (keepsAspect ? !shift : shift)) {
    const f = Math.max(nw / ob.w, nh / ob.h); nw = ob.w * f; nh = ob.h * f;
    nx = h.includes('w') ? R - nw : ob.x; ny = h.includes('n') ? Bt - nh : ob.y;
  }
  switch (el.type) {
    case 'text':
      if (corner) { el.size = Math.max(6, o.size * nw / ob.w); el.w = nw; el.x = nx; el.y = h.includes('n') ? Bt - bbox(el).h : ob.y; }
      else { el.w = Math.max(20, nw); el.x = nx; }
      break;
    case 'chip': { el.size = Math.max(6, o.size * nw / ob.w); const b = bbox(el); el.x = h.includes('w') ? R - b.w : ob.x; el.y = h.includes('n') ? Bt - b.h : ob.y; break; }
    case 'logo': el.w = nw; el.x = nx; el.y = h.includes('n') ? Bt - nw * LOGO_AR : ob.y; break;
    case 'widget': {
      const mode = WIDGETS[el.kind]?.box;
      if ((corner && !shift) || mode === 'auto') { const f = nw / ob.w; el.size = Math.max(4, o.size * f); el.w = o.w * f; if (o.h != null) el.h = o.h * f; const b = bbox(el); el.x = h.includes('w') ? R - b.w : ob.x; el.y = h.includes('n') ? Bt - b.h : ob.y; }
      else { el.x = nx; el.w = Math.max(20, nw); if (mode === 'free') { el.y = ny; el.h = Math.max(12, nh); } }
      break;
    }
    default: el.x = nx; el.y = ny; el.w = nw; el.h = nh;
  }
  for (const k of ['x', 'y', 'w', 'h']) if (el[k] != null) el[k] = Math.round(el[k]);
  if (el.size) el.size = Math.round(el.size * 10) / 10;
}

// ---------- inline text editing ----------
const ed = $('#editor');
function openEditor(el) {
  editingId = el.id; sel = el.id;
  const f = FONTS[el.font] || FONTS.sans, b = bbox(el);
  Object.assign(ed.style, {
    left: b.x * scale + 'px', top: b.y * scale + 'px', width: (el.w + el.size * 0.2) * scale + 'px', height: b.h * scale + 'px',
    font: `${f.weight} ${el.size * scale}px ${f.family}`, lineHeight: lhOf(el), letterSpacing: (el.ls ?? f.ls) + 'em',
    textAlign: el.align, color: hex(el.color), textTransform: el.upper ? 'uppercase' : 'none',
    textShadow: el.shadow ? '0 2px 8px rgba(0,0,0,.4)' : 'none',
  });
  ed.value = el.text; ed.hidden = false; ed.focus(); ed.select(); requestRender();
}
function grow() { ed.style.height = 'auto'; ed.style.height = ed.scrollHeight + 'px'; }
ed.addEventListener('input', () => { const el = findEl(editingId); if (el) { el.text = ed.value; syncBound(el, 'text'); grow(); syncField('text', el.text); } });
ed.addEventListener('blur', closeEditor);
ed.addEventListener('keydown', e => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); ed.blur(); } e.stopPropagation(); });
function closeEditor() { if (!editingId) return; editingId = null; ed.hidden = true; commit(); renderInspector(); requestRender(); }

// ---------- creating elements ----------
function isDarkBg(bg) {
  if (!bg || ['none', 'pattern', 'image'].includes(bg.type)) return true;
  return !LIGHT_COLORS.includes(bg.value);
}
function buildEl(spec) {
  const k = Math.min(D?.w ?? 1920, D?.h ?? 1080) / 1080;
  const ink = D && !isDarkBg(page().bg) ? 'ink' : 'board';
  switch (spec.t) {
    case 'text': { const { extra, ...p } = TEXT_PRESETS[spec.preset]; return E('text', { ...p, size: Math.round(p.size * k), w: Math.round(p.w * k), color: ink, align: 'left' }); }
    case 'chip': { const { extra, ...p } = CHIP_PRESETS[spec.preset]; return E('chip', { ...p, size: Math.round(24 * k) }); }
    case 'logo': return E('logo', { color: spec.color, w: Math.round(260 * k) });
    case 'card': return E('card', { color: spec.color, style: spec.style || 'headshot', w: Math.round(360 * k), h: Math.round(440 * k), src: spec.src || null, tag: spec.tag ?? '' });
    case 'frame': return E('image', { shape: spec.shape, w: Math.round(380 * k), h: Math.round((spec.shape === 'wide' ? 214 : 380) * k), ...(spec.shape === 'wide' ? { shape: 'rounded' } : {}) });
    case 'rect': {
      const base = { shape: spec.shape, fill: spec.fill || 'ruby', w: Math.round(300 * k), h: Math.round(300 * k) };
      if (spec.shape === 'pill') Object.assign(base, { w: Math.round(380 * k), h: Math.round(110 * k) });
      if (spec.line) Object.assign(base, { shape: 'rect', w: Math.round(600 * k), h: Math.max(2, Math.round(6 * k)), fill: ink });
      if (spec.hole === 'camera') Object.assign(base, { hole: true, name: 'Camera', shape: 'rounded', w: Math.round(480 * k), h: Math.round(480 * k) });
      if (spec.hole === 'screen') Object.assign(base, { hole: true, name: 'Screen share', shape: 'rounded', w: Math.round(1120 * k), h: Math.round(630 * k) });
      if (spec.hole === 'wide') Object.assign(base, { hole: true, name: 'Camera 16:9', shape: 'rounded', w: Math.round(640 * k), h: Math.round(360 * k) });
      if (spec.bar) Object.assign(base, { shape: 'rounded', fill: 'ink', w: Math.round(1100 * k), h: Math.round(150 * k) });
      if (spec.pixel) base.shape = 'stepped';
      if (spec.paper) Object.assign(base, { shape: 'rect', fill: 'white', frameStyle: 'tape', stroke: 'wax', strokeW: 6, w: Math.round(900 * k), h: Math.round(420 * k) });
      if (spec.glass) Object.assign(base, { shape: 'rounded', fill: 'glass', radius: Math.round(20 * k * 1.5), w: Math.round(900 * k), h: Math.round(420 * k), glassTone: ['solid', 'gradient'].includes(page().bg?.type) && isDarkBg(page().bg) ? 'dark' : 'light' });
      return E('rect', base);
    }
    case 'widget': {
      const W = WIDGETS[spec.kind], el = E('widget', { kind: spec.kind, ...clone(W.def), ...(spec.over || {}) });
      el.size = Math.round(el.size * k * 10) / 10; if (el.w) el.w = Math.round(el.w * k); if (el.h) el.h = Math.round(el.h * k);
      if (spec.kind === 'ticker') el.w = D.w - 2 * Math.ceil(0.05 * Math.min(D.w, D.h));
      if (ink === 'ink') for (const key of ['ink', 'color']) if (el[key] === 'board') el[key] = 'ink';
      return el;
    }
    case 'image': {
      const ar = spec.ar || 1, f = 0.5, L = Math.round(Math.min(D.w, D.h) * f);
      return E('image', { src: spec.src, w: ar >= 1 ? L : Math.round(L * ar), h: ar >= 1 ? Math.round(L / ar) : L, fit: spec.kind ? 'contain' : 'cover', shape: 'rect', kind: spec.kind || null, name: spec.name });
    }
  }
}
async function specAspect(spec) {
  if (spec.t !== 'image' || spec.ar) return spec;
  const im = await loadImg(spec.src); return { ...spec, ar: im ? im.naturalWidth / im.naturalHeight : 1 };
}
async function addSpec(spec, at) {
  if (spec.t === 'bg') { page().bg = spec.bg; commit(); renderDrawer(); requestRender(); return; }
  spec = await specAspect(spec);
  const el = buildEl(spec); if (!el) return;
  applyHouse(el, activeHouse());
  const b = bbox(el), cx = at ? at.x : D.w / 2, cy = at ? at.y : D.h / 2;
  el.x = Math.round(cx - b.w / 2); el.y = Math.round(cy - b.h / 2);
  const under = hitTest({ x: cx, y: cy }, o => o.type === 'rect' && !o.hole);
  if (under && el.type === 'text') el.color = under.fill === 'glass' ? (under.glassTone === 'light' ? 'ink' : 'board') : LIGHT_COLORS.includes(under.fill) ? 'ink' : 'board';
  page().els.push(el);
  sel = el.id; commit(); renderInspector(); requestRender();
}

// ---------- drag & drop onto stage ----------
const wrap = $('#stageWrap');
function stagePoint(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; }
const isFileDrag = e => [...(e.dataTransfer?.types || [])].includes('Files');
wrap.addEventListener('dragover', e => {
  e.preventDefault(); wrap.classList.add('over');
  const t = (isFileDrag(e) || dragSpec?.t === 'image') ? hitTest(stagePoint(e), el => el.type === 'image' || el.type === 'card') : null;
  const id = t ? t.id : null; if (id !== dropTarget) { dropTarget = id; requestRender(); }
});
wrap.addEventListener('dragleave', e => { if (!wrap.contains(e.relatedTarget)) { wrap.classList.remove('over'); dropTarget = null; requestRender(); } });
wrap.addEventListener('drop', async e => {
  e.preventDefault(); wrap.classList.remove('over');
  const at = stagePoint(e), target = dropTarget && findEl(dropTarget); dropTarget = null;
  if (e.dataTransfer.files.length) {
    const ups = await addUploads(e.dataTransfer.files);
    if (target && ups.length === 1) { target.src = 'up:' + ups[0].id; syncBound(target, 'src'); sel = target.id; commit(); renderInspector(); requestRender(); return; }
    let i = 0; for (const u of ups) await addSpec({ t: 'image', src: 'up:' + u.id, ar: u.w / u.h }, { x: at.x + i * 30, y: at.y + i * 30 }), i++;
    return;
  }
  const raw = e.dataTransfer.getData('application/x-pasteup'); if (!raw) return;
  const spec = JSON.parse(raw);
  if (spec.t === 'image' && target) { target.src = spec.src; syncBound(target, 'src'); sel = target.id; commit(); renderInspector(); requestRender(); return; }
  addSpec(spec, at);
});
let dragSpec = null;
document.addEventListener('dragstart', e => {
  const t = e.target.closest?.('[data-spec]'); if (!t) return;
  dragSpec = JSON.parse(t.dataset.spec);
  e.dataTransfer.setData('application/x-pasteup', t.dataset.spec); e.dataTransfer.effectAllowed = 'copy';
});
document.addEventListener('dragend', () => { dragSpec = null; });
document.addEventListener('dragover', e => { if (isFileDrag(e)) e.preventDefault(); });
document.addEventListener('drop', e => { if (isFileDrag(e) && !wrap.contains(e.target)) e.preventDefault(); });

// ---------- uploads ----------
async function readUpload(f, MAX = 2600) {
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
  const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = url; });
  if (!im) return null;
  let data = url, w = im.naturalWidth || 1024, h = im.naturalHeight || 1024;
  if (Math.max(w, h) > MAX) {
    const s = MAX / Math.max(w, h), c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(h * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    data = c.toDataURL(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92); w = c.width; h = c.height;
  }
  return { id: uid(), name: f.name.replace(/\.\w+$/, ''), data, w, h, at: Date.now() };
}
async function addUploads(files) {
  const out = [];
  for (const f of files) { if (!f.type.startsWith('image/')) continue; const u = await readUpload(f); if (u) { D.uploads[u.id] = u; out.push(u); } }
  if (out.length) { save(); if (tab === 'uploads') renderDrawer(); toast(out.length === 1 ? 'Photo added to Uploads' : out.length + ' photos added to Uploads'); }
  else if (files.length) toast('That file isn’t an image');
  return out;
}
// the brand name or logo changed: redraw everything that shows it
function brandChanged() { requestRender(); refreshPreviews(); renderInspector(); }
let pickTarget = null;
function pickFile(targetId) { pickTarget = targetId || null; $('#fileInput').click(); }
$('#fileInput').addEventListener('change', async e => {
  const target = pickTarget; pickTarget = null;
  if (target === '__logo__') {
    const f = e.target.files[0], u = f && f.type.startsWith('image/') ? await readUpload(f, 800) : null; e.target.value = '';
    if (!u) return toast('That file isn’t an image');
    if (!Brand.set({ logo: u.data })) return toast('That logo is too big to save. Try a smaller file.');
    await loadImg(u.data); brandChanged(); if (tab === 'elements') renderDrawer(); return;
  }
  const ups = await addUploads(e.target.files); e.target.value = '';
  if (!ups[0]) return;
  if (target === '__bg__') { page().bg = { type: 'image', value: 'up:' + ups[0].id }; syncKitBg(page()); commit(); renderDrawer(); requestRender(); return; }
  const t = target && findEl(target);
  if (t) { t.src = 'up:' + ups[0].id; syncBound(t, 'src'); commit(); renderInspector(); requestRender(); }
});
document.addEventListener('paste', async e => {
  if (e.target.closest('input,textarea')) return;
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); const ups = await addUploads(files); for (const u of ups) await addSpec({ t: 'image', src: 'up:' + u.id, ar: u.w / u.h }); return; }
  if (clip) { e.preventDefault(); pasteClip(); }
});

// ---------- templates ----------
const centerX = (el, W) => (el.x = Math.round((W - bbox(el).w) / 2), el);
const rightX = (el, W, m) => (el.x = Math.round(W - m - bbox(el).w), el);
const H_ = (text, p) => E('text', { font: 'display', ls: -0.01, lh: 1.0, color: 'board', text, ...p });
const EB_ = (text, p) => E('text', { font: 'label', ls: 0, lh: 1.3, color: 'board', text, ...p });
// rounded camera / screen cutout with an Ink frame
const camHole = (x, y, w, h, name, px) => [E('rect', { x: x - 8, y: y - 8, w: w + 16, h: h + 16, shape: px ? 'stepped' : 'rounded', radius: 28, fill: 'ink' }), E('rect', { x, y, w, h, shape: px ? 'stepped' : 'rounded', radius: 20, hole: true, name })];
// taped paper panel hugging the real line widths of the given text, which turns Ink
function tightBox(el) {
  if (el.type !== 'text') return bbox(el);
  setFont(mctx, el); const f = FONTS[el.font] || FONTS.sans, trail = (el.ls ?? f.ls) * el.size;
  const lines = textLines(el), w = Math.max(...lines.map(l => mctx.measureText(l).width - trail));
  const x = el.align === 'center' ? el.x + (el.w - w) / 2 : el.align === 'right' ? el.x + el.w - w : el.x;
  return { x, y: el.y, w, h: lines.length * el.size * lhOf(el) };
}
// Templates use a 5% grid margin: 36 px at 1280×720, 54 px at 1920×1080
// shrink headlines until every word fits its box and nothing below is covered, so a new display font or longer copy can't collide
function settle(els) {
  for (const el of els) {
    if (el.type !== 'text' || el.font !== 'display' || el.maxH) continue;
    const below = els.filter(o => o !== el && o.type !== 'rect' && o.kind !== 'prop' && o.y > el.y && !(o.type === 'widget' && !WIDGETS[o.kind].base));
    for (let n = 0; n < 40; n++) {
      const b = tightBox(el), gap = el.size * 0.22;
      const hit = below.some(o => { const q = o.type === 'text' ? tightBox(o) : bbox(o); return q.x < b.x + b.w && q.x + q.w > b.x && b.y + b.h + gap > q.y; });
      if (b.w <= el.w + 1 && !hit) break;
      el.size = Math.round(el.size * 0.96 * 10) / 10;
    }
  }
  return els;
}
function paperWrap(items, padX, padY, radius) {
  settle(items);
  const bs = items.map(tightBox);
  const x0 = Math.min(...bs.map(b => b.x)) - padX, y0 = Math.min(...bs.map(b => b.y)) - padY;
  const x1 = Math.max(...bs.map(b => b.x + b.w)) + padX, y1 = Math.max(...bs.map(b => b.y + b.h)) + padY;
  items.forEach(el => { if (el.type === 'text') el.color = 'ink'; });
  return [E('rect', { fill: 'white', shape: 'rect', frameStyle: 'tape', stroke: 'wax', strokeW: 6, x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) }), ...items];
}
const S_ = (text, p) => E('text', { font: 'sans', ls: -0.01, lh: 1.15, color: 'board', text, ...p });

const TEMPLATES = [
  { id: 'thumb-openmic', group: 'YouTube thumbnails', name: 'Three-person lineup', w: 1280, h: 720, build: () => [{ bg: { type: 'pattern', value: 'Overprint' }, els: [
    E('logo', { x: 44, y: 44, w: 178 }),
    rightX(E('chip', { text: 'Studio hour, live', dot: 'dot', size: 17, y: 40 }), 1280, 44),
    ...paperWrap([H_('What we’re making', { x: 0, w: 1280, y: 112, size: 88, align: 'center' })], 30, 16, 20),
    E('card', { x: 155, y: 240, w: 290, h: 350, color: 'sky', src: PEEP.p1, tag: 'Host' }),
    E('card', { x: 495, y: 240, w: 290, h: 350, color: 'ruby', src: PEEP.p2, tag: 'Guest' }),
    E('card', { x: 835, y: 240, w: 290, h: 350, color: 'tang', src: PEEP.p3, tag: 'Guest' }),
    centerX(E('chip', { text: 'Thurs, March 4 at 11 AM', dot: 'play', size: 22, y: 618 }), 1280),
  ] }] },
  { id: 'thumb-solo', group: 'YouTube thumbnails', name: 'Solo host, big headline', w: 1280, h: 720, build: () => [{ bg: { type: 'tint', value: 'sky' }, els: [
    E('chip', { text: 'Live design', dot: 'dot', dotColor: 'ruby', size: 18, x: 64, y: 64 }),
    H_('Design a poster in 20 minutes', { x: 64, y: 190, w: 640, size: 92, color: 'ink' }),
    S_('Live from the studio, start to finish', { x: 64, y: 400, w: 560, size: 30, color: 'ink' }),
    E('logo', { x: 64, y: 620, w: 178, color: 'ink' }),
    E('card', { x: 730, y: 56, w: 490, h: 608, color: 'ruby', src: PEEP.p1, tag: 'Host' }),
  ] }] },
  { id: 'thumb-vs', group: 'YouTube thumbnails', name: 'Two-speaker lineup', w: 1280, h: 720, build: () => [{ bg: { type: 'pattern', value: 'Overprint' }, els: [
    E('logo', { x: 44, y: 44, w: 178 }),
    rightX(E('chip', { text: 'Fireside chat, live', dot: 'dot', size: 17, y: 40 }), 1280, 44),
    ...paperWrap([H_('Print is not dead', { x: 0, w: 1280, y: 112, size: 88, align: 'center' })], 30, 16, 20),
    E('card', { x: 325, y: 240, w: 290, h: 350, color: 'sky', src: PEEP.p1, tag: 'Host' }),
    E('card', { x: 665, y: 240, w: 290, h: 350, color: 'ruby', src: PEEP.p2, tag: 'Guest' }),
    centerX(E('chip', { text: 'Thurs, March 4 at 11 AM', dot: 'play', size: 22, y: 618 }), 1280),
  ] }] },
  { id: 'thumb-faceoff', group: 'YouTube thumbnails', name: 'Two speakers, face to face', w: 1280, h: 720, build: () => [{ bg: { type: 'pattern', value: 'Cut paper' }, els: [
    E('logo', { x: 44, y: 44, w: 178 }),
    rightX(E('chip', { text: 'Episode 12', size: 17, y: 40, bg: 'board', fg: 'ink' }), 1280, 44),
    E('card', { x: 64, y: 128, w: 400, h: 520, color: 'cobalt', src: PEEP.p2 }),
    E('card', { x: 816, y: 128, w: 400, h: 520, color: 'mat', src: PEEP.p1 }),
    ...paperWrap([H_('Print is not dead', { x: 470, y: 270, w: 340, size: 66, align: 'center' })], 18, 22, 20),
    centerX(E('chip', { text: 'Fireside chat', size: 18, y: 520, bg: 'ruby', fg: 'white' }), 1280),
  ] }] },
  { id: 'scene-starting', group: 'Stream scenes', name: 'Starting soon', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Cutting mat' }, els: [
    E('logo', { x: 80, y: 64, w: 240 }),
    rightX(E('chip', { text: 'Studio hour, live', dot: 'dot', size: 24, y: 60 }), 1920, 80),
    H_('Starting soon', { x: 0, w: 1920, y: 330, size: 220, align: 'center' }),
    S_('Grab a coffee. We go live in a few minutes.', { x: 360, w: 1200, y: 590, size: 44, align: 'center' }),
    centerX(E('chip', { text: 'Thurs, March 4 at 11 AM', dot: 'play', size: 30, y: 710 }), 1920),
    E('image', { kind: 'prop', name: PROPS[1].label, src: PROPS[1].src, x: 1304, y: 536, w: 900, h: 900, fit: 'contain' }),
  ] }] },
  { id: 'scene-brb', group: 'Stream scenes', name: 'Be right back', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Ruby film' }, els: [
    E('logo', { x: 80, y: 64, w: 240 }),
    rightX(E('chip', { text: 'Studio hour', dot: 'dot', size: 24, y: 60 }), 1920, 80),
    ...paperWrap([H_('Be right back', { x: 0, w: 1920, y: 360, size: 220, align: 'center' }),
      S_('Stay close. We’ll be back in a moment.', { x: 360, w: 1200, y: 620, size: 44, align: 'center' })], 72, 56, 28),
    E('image', { kind: 'prop', name: PROPS[3].label, src: PROPS[3].src, x: -230, y: 740, w: 600, h: 600, fit: 'contain' }),
  ] }] },
  { id: 'scene-ended', group: 'Stream scenes', name: 'Stream ended', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Cut paper' }, els: [
    E('logo', { x: 80, y: 64, w: 240 }),
    ...paperWrap([H_('Thanks for hanging out', { x: 410, w: 1100, y: 300, size: 160, align: 'center' }),
      S_('Catch the replay on YouTube and join us next week.', { x: 360, w: 1200, y: 640, size: 44, align: 'center' })], 72, 52, 28),
    centerX(E('chip', { text: 'Next stream: Thurs, March 11', dot: 'play', size: 30, y: 800 }), 1920),
    E('image', { kind: 'prop', name: PROPS[2].label, src: PROPS[2].src, x: 1420, y: -420, w: 900, h: 900, fit: 'contain' }),
  ] }] },
  { id: 'scene-live', group: 'Stream scenes', name: 'Live layout: screen + camera', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Overprint' }, els: [
    E('logo', { x: 64, y: 60, w: 200 }),
    rightX(E('chip', { text: 'Studio hour, live', dot: 'dot', size: 22, y: 56 }), 1920, 64),
    ...camHole(64, 136, 1344, 756, 'Screen share'),
    ...camHole(1456, 136, 400, 400, 'Camera'),
    E('chip', { text: 'Your name', size: 24, x: 1448, y: 568, bg: 'board', fg: 'ink' }),
    E('chip', { text: 'Host', dot: 'dot', size: 18, x: 1448, y: 638 }),
    ...paperWrap([H_('What we’re\nmaking today', { x: 1472, y: 742, w: 380, size: 56 })], 24, 22, 20),
    E('chip', { text: 'Today: three posters, one grid', dot: 'play', size: 22, x: 56, y: 952 }),
  ] }] },
  { id: 'scene-chat', group: 'Stream scenes', name: 'Just chatting: two cameras', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Cutting mat' }, els: [
    E('logo', { x: 64, y: 60, w: 200 }),
    rightX(E('chip', { text: 'Live', dot: 'dot', dotColor: 'ruby', size: 22, y: 56 }), 1920, 64),
    ...camHole(96, 208, 840, 480, 'Camera 1'),
    ...camHole(984, 208, 840, 480, 'Camera 2'),
    E('chip', { text: 'Host name', size: 24, x: 88, y: 720, bg: 'board', fg: 'ink' }),
    E('chip', { text: 'Guest name', size: 24, x: 976, y: 720, bg: 'board', fg: 'ink' }),
    ...paperWrap([H_('How small studios find big clients', { x: 124, y: 862, w: 1400, size: 80 })], 36, 26, 24),
  ] }] },
  { id: 'overlay-lower', group: 'Stream overlays', name: 'Lower third: name + role', w: 1920, h: 1080, build: () => [{ bg: { type: 'none' }, els: [
    E('chip', { text: 'Your name', size: 48, x: 96, y: 816, bg: 'board', fg: 'ink' }),
    E('chip', { text: 'Illustrator and printmaker', dot: 'dot', size: 26, x: 96, y: 948 }),
  ] }] },
  { id: 'overlay-topic', group: 'Stream overlays', name: 'Topic bar + live badge', w: 1920, h: 1080, build: () => [{ bg: { type: 'none' }, els: [
    E('rect', { x: 64, y: 940, w: 1180, h: 84, shape: 'pill', fill: 'ink' }),
    EB_('Now: picking a color palette', { size: 26, x: 112, y: 965, w: 1100 }),
    rightX(E('chip', { text: 'Live', dot: 'dot', dotColor: 'ruby', size: 24, y: 60 }), 1920, 64),
    E('logo', { x: 64, y: 64, w: 180 }),
  ] }] },
  { id: 'guest', group: 'Promo', name: 'Guest announcement', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Ruby film' }, els: [
    E('logo', { x: 120, y: 96, w: 240 }),
    E('chip', { text: 'This week on Studio hour', dot: 'dot', size: 26, x: 120, y: 240 }),
    ...paperWrap([H_('Guest name', { x: 168, y: 380, w: 860, size: 150 }),
      S_('Making zines that people keep', { x: 168, y: 548, w: 820, size: 48 })], 48, 44, 28),
    E('chip', { text: 'Thurs, March 4 at 11 AM', dot: 'play', size: 28, x: 120, y: 720 }),
    E('card', { x: 1100, y: 120, w: 660, h: 840, color: 'sky', src: PEEP.p1, tag: 'Guest' }),
  ] }] },
  { id: 'short', group: 'Shorts & Reels', name: 'Headline + speaker', w: 1080, h: 1920, build: () => [{ bg: { type: 'pattern', value: 'Cutting mat' }, els: [
    E('logo', { x: 80, y: 100, w: 240 }),
    E('chip', { text: '60-second studio', dot: 'dot', size: 26, x: 80, y: 220 }),
    ...paperWrap([H_('Fix your layout in 5 small moves', { x: 112, y: 350, w: 856, size: 124 })], 32, 30, 28),
    E('card', { x: 120, y: 1000, w: 840, h: 1000, color: 'ruby', src: PEEP.p2 }),
  ] }] },
  // ---- 8-bit pack ----
  { id: 'px-openmic', group: '8-bit', extra: true, pack: 'pixel', name: '8-bit Three-person lineup', w: 1280, h: 720, build: () => [{ bg: { type: 'pattern', value: 'Overprint' }, els: [
    E('logo', { x: 44, y: 44, w: 178 }),
    rightX(E('chip', { text: 'Studio hour, live', dot: 'dot', size: 17, y: 40, shape: 'stepped' }), 1280, 44),
    ...paperWrap([H_('What we’re making', { x: 0, w: 1280, y: 112, size: 88, align: 'center' })], 30, 16, 20),
    E('card', { x: 155, y: 240, w: 290, h: 350, color: 'sky', style: 'player', src: PEEP.p1, tag: 'P1' }),
    E('card', { x: 495, y: 240, w: 290, h: 350, color: 'ruby', style: 'player', border: 'board', src: PEEP.p2, tag: 'P2' }),
    E('card', { x: 835, y: 240, w: 290, h: 350, color: 'tang', style: 'player', src: PEEP.p3, tag: 'P3' }),
    centerX(E('chip', { text: 'Thurs, March 4 at 11 AM', dot: 'play', size: 22, y: 618, shape: 'stepped' }), 1280),
  ] }] },
  { id: 'px-live', group: '8-bit', extra: true, pack: 'pixel', name: '8-bit live layout', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Overprint' }, els: [
    E('logo', { x: 64, y: 60, w: 200 }),
    rightX(E('chip', { text: 'Studio hour, live', dot: 'dot', size: 22, y: 56, shape: 'stepped' }), 1920, 64),
    ...camHole(64, 136, 1344, 756, 'Screen share', true),
    ...camHole(1456, 136, 400, 400, 'Camera', true),
    E('chip', { text: 'Player 1', size: 24, x: 1448, y: 568, bg: 'board', fg: 'ink', shape: 'stepped' }),
    E('text', { font: 'pixel', size: 26, lh: 1.6, text: 'Press start\nto build', x: 1472, y: 680, w: 380, color: 'board' }),
    E('chip', { text: 'Today: three posters, one grid', dot: 'play', size: 22, x: 56, y: 952, shape: 'stepped' }),
  ] }] },
];
// ---- more video templates: several versions per format ----
const camFrame = (x, y, w, h, name, shape = 'rounded') => [E('rect', { x: x - 8, y: y - 8, w: w + 16, h: h + 16, shape, radius: 28, fill: 'ink' }), E('rect', { x, y, w, h, shape, radius: 20, hole: true, name })];
TEMPLATES.push(
  // YouTube thumbnails
  { id: 'thumb-tutorial', group: 'YouTube thumbnails', name: 'Tutorial with a prop', w: 1280, h: 720, build: () => [{ bg: { type: 'tint', value: 'wax' }, els: [
    E('image', { kind: 'prop', name: PROPS[0].label, src: PROPS[0].src, x: 720, y: 120, w: 540, h: 540, fit: 'contain' }),
    E('logo', { x: 44, y: 44, w: 178, color: 'ink' }),
    rightX(E('chip', { text: 'Tutorial', dot: 'dot', size: 17, y: 40 }), 1280, 44),
    H_('Pick a palette in 10 minutes', { x: 64, y: 140, w: 640, size: 84, color: 'ink' }),
    S_('Step by step, with swatches', { x: 64, y: 420, w: 600, size: 30, color: 'ink' }),
  ] }] },
  { id: 'thumb-stat', group: 'YouTube thumbnails', name: 'Big number', w: 1280, h: 720, build: () => [{ bg: { type: 'solid', value: 'ink' }, els: [
    E('logo', { x: 44, y: 44, w: 178 }),
    EB_('Studio notes', { x: 64, y: 170, w: 600, size: 22, color: 'wax' }),
    H_('3 fonts', { x: 58, y: 210, w: 720, size: 200 }),
    S_('One whole brand, start to finish', { x: 64, y: 440, w: 640, size: 34 }),
    E('card', { x: 800, y: 96, w: 420, h: 540, color: 'ruby', src: PEEP.p2, tag: 'Host' }),
  ] }] },
  { id: 'thumb-question', group: 'YouTube thumbnails', name: 'Question, speaker left', w: 1280, h: 720, build: () => [{ bg: { type: 'pattern', value: 'Cutting mat' }, els: [
    E('logo', { x: 1058, y: 44, w: 178 }),
    E('card', { x: 64, y: 110, w: 420, h: 540, color: 'mat', src: PEEP.p4 }),
    ...paperWrap([H_('Do you really need a grid?', { x: 560, y: 210, w: 620, size: 76 })], 30, 24, 24),
    E('chip', { text: 'Live Q&A', dot: 'dot', dotColor: 'ruby', size: 18, x: 532, y: 560 }),
  ] }] },
  { id: 'thumb-light', group: 'YouTube thumbnails', name: 'Light, guest interview', w: 1280, h: 720, build: () => [{ bg: { type: 'solid', value: 'board' }, els: [
    E('logo', { x: 44, y: 44, w: 178, color: 'ink' }),
    E('chip', { text: 'New episode', dot: 'dot', size: 17, x: 64, y: 150 }),
    H_('Inside a riso print shop', { x: 64, y: 220, w: 620, size: 92, color: 'ink' }),
    S_('A conversation with two printers', { x: 64, y: 440, w: 640, size: 32, color: 'ink' }),
    E('card', { x: 740, y: 96, w: 476, h: 560, color: 'cobalt', src: PEEP.p3, tag: 'Guest' }),
  ] }] },
  // YouTube video: in-video cards
  { id: 'yt-title', group: 'YouTube video', name: 'Title card', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Overprint' }, els: [
    E('logo', { x: 80, y: 64, w: 240 }),
    ...paperWrap([EB_('Episode 4', { x: 480, y: 360, w: 960, size: 30, align: 'center' }), H_('Make your first poster', { x: 480, y: 420, w: 960, size: 130, align: 'center' })], 64, 56, 32),
  ] }] },
  { id: 'yt-chapter', group: 'YouTube video', name: 'Chapter card', w: 1920, h: 1080, build: () => [{ bg: { type: 'solid', value: 'ink' }, els: [
    E('image', { kind: 'prop', name: PROPS[0].label, src: PROPS[0].src, x: 1180, y: 300, w: 700, h: 700, fit: 'contain' }),
    E('logo', { x: 80, y: 64, w: 240 }),
    EB_('Chapter 2', { x: 160, y: 400, w: 1000, size: 32, color: 'wax' }),
    H_('Choosing the type', { x: 160, y: 460, w: 1000, size: 150 }),
  ] }] },
  { id: 'yt-end', group: 'YouTube video', name: 'End screen', w: 1920, h: 1080, build: () => [{ bg: { type: 'pattern', value: 'Cutting mat' }, els: [
    E('logo', { x: 80, y: 64, w: 240 }),
    ...paperWrap([H_('Keep watching', { x: 152, y: 210, w: 900, size: 110 })], 32, 22, 24),
    ...camFrame(120, 430, 720, 405, 'Video 1'), ...camFrame(900, 430, 720, 405, 'Video 2'),
    ...camFrame(1660, 480, 200, 200, 'Subscribe', 'circle'),
    E('chip', { text: 'New videos every Thurs', dot: 'play', size: 26, x: 120, y: 900 }),
  ] }] },
  { id: 'yt-quote', group: 'YouTube video', name: 'Pull quote', w: 1920, h: 1080, build: () => [{ bg: { type: 'tint', value: 'ink' }, els: [
    E('logo', { x: 80, y: 64, w: 240 }),
    H_('“The hard part isn’t adding things. It’s knowing when to stop.”', { x: 160, y: 300, w: 1300, size: 96 }),
    E('image', { src: PEEP.p1, back: 'sky', shape: 'circle', w: 120, h: 120, x: 160, y: 760 }),
    E('chip', { text: 'Your name', size: 26, x: 312, y: 789, bg: 'board', fg: 'ink' }),
  ] }] },
  // Shorts & Reels
  { id: 'short-tip', group: 'Shorts & Reels', name: 'Quick tip', w: 1080, h: 1920, build: () => [{ bg: { type: 'tint', value: 'cobalt' }, els: [
    E('logo', { x: 80, y: 100, w: 240 }),
    EB_('Quick tip', { x: 80, y: 400, w: 900, size: 30 }),
    H_('Squint at it. Can you still read it?', { x: 80, y: 460, w: 920, size: 130 }),
    E('image', { kind: 'prop', name: PROPS[2].label, src: PROPS[2].src, x: 90, y: 1060, w: 900, h: 900, fit: 'contain' }),
  ] }] },
  { id: 'short-host', group: 'Shorts & Reels', name: 'Host, headline below', w: 1080, h: 1920, build: () => [{ bg: { type: 'pattern', value: 'Ruby film' }, els: [
    E('logo', { x: 80, y: 100, w: 240 }),
    E('card', { x: 120, y: 230, w: 840, h: 980, color: 'sky', src: PEEP.p1, tag: 'Host' }),
    ...paperWrap([H_('What I learned from 100 posters', { x: 120, y: 1320, w: 840, size: 96 })], 36, 32, 32),
    E('chip', { text: '60-second studio', dot: 'dot', size: 26, x: 84, y: 1760 }),
  ] }] },
  { id: 'short-light', group: 'Shorts & Reels', name: 'Light, speaker below', w: 1080, h: 1920, build: () => [{ bg: { type: 'solid', value: 'board' }, els: [
    E('logo', { x: 80, y: 100, w: 240, color: 'ink' }),
    E('chip', { text: 'Live design', dot: 'dot', dotColor: 'ruby', size: 26, x: 80, y: 220 }),
    H_('Make a zine in 60 seconds', { x: 80, y: 330, w: 920, size: 130, color: 'ink' }),
    E('card', { x: 120, y: 1000, w: 840, h: 800, color: 'ruby', src: PEEP.p2 }),
  ] }] },
  { id: 'short-stat', group: 'Shorts & Reels', name: 'Big number', w: 1080, h: 1920, build: () => [{ bg: { type: 'solid', value: 'ink' }, els: [
    E('logo', { x: 80, y: 100, w: 240 }),
    EB_('Studio notes', { x: 80, y: 520, w: 900, size: 32, color: 'wax' }),
    H_('3 fonts', { x: 72, y: 580, w: 940, size: 260 }),
    S_('One whole brand, start to finish', { x: 80, y: 880, w: 920, size: 52 }),
    E('image', { kind: 'prop', name: PROPS[0].label, src: PROPS[0].src, x: 90, y: 1060, w: 900, h: 900, fit: 'contain' }),
  ] }] },
  { id: 'short-series', group: 'Shorts & Reels', name: 'Series, part number', w: 1080, h: 1920, build: () => [{ bg: { type: 'pattern', value: 'Cut paper' }, els: [
    E('logo', { x: 80, y: 100, w: 240 }),
    E('chip', { text: 'Series, part 2', dot: 'play', size: 26, x: 80, y: 220, bg: 'board', fg: 'ink' }),
    ...paperWrap([H_('Posters from scratch', { x: 112, y: 400, w: 620, size: 124 }), S_('Part 2: choosing the type', { x: 112, y: 800, w: 856, size: 48 })], 32, 30, 28),
    E('card', { x: 120, y: 1040, w: 840, h: 780, color: 'cobalt', src: PEEP.p5 }),
  ] }] },
);
// category order for the template picker
const GROUP_ORDER = ['YouTube thumbnails', 'YouTube video', 'Shorts & Reels', 'Stream scenes', 'Stream overlays', 'Promo', 'Blog & articles', 'Infographics', '8-bit', 'Mix & match'];
const tplGroups = () => [...new Set(TEMPLATES.map(t => t.group))].sort((a, b) => ((GROUP_ORDER.indexOf(a) + 1) || 99) - ((GROUP_ORDER.indexOf(b) + 1) || 99));
let tplCat = localStorage.getItem('pasteup-tpl-cat') || 'YouTube thumbnails';
const catPicker = (id, cur) => { const gs = tplGroups(), i = Math.max(0, gs.indexOf(cur)), btn = (d, l, path) => `<button class="icon-btn" data-tnav="${d}" title="${l} category" aria-label="${l} category"><svg viewBox="0 0 24 24"><path d="${path}"/></svg></button>`; return `<div class="tpl-nav"><select class="fld" id="${id}" title="${esc(cur)}">${gs.map(g => `<option value="${esc(g)}" ${g === cur ? 'selected' : ''}>${esc(g)} (${TEMPLATES.filter(t => t.group === g).length})</option>`).join('')}</select><div class="tpl-step">${btn(-1, 'Previous', 'M15 6l-6 6 6 6')}<span class="eyebrow muted">${i + 1} of ${gs.length}</span>${btn(1, 'Next', 'M9 6l6 6-6 6')}</div></div>`; };
const stepCat = (cur, d) => { const gs = tplGroups(); return gs[(gs.indexOf(cur) + d + gs.length) % gs.length]; };
TEMPLATES.push(...INFO_TEMPLATES, ...KIT_TEMPLATES, ...MIX_TEMPLATES);
const BLANKS = [
  { name: 'YouTube thumbnail', w: 1280, h: 720, bg: { type: 'pattern', value: 'Overprint' } },
  { name: 'Stream scene', w: 1920, h: 1080, bg: { type: 'pattern', value: 'Cutting mat' } },
  { name: 'Overlay (transparent)', w: 1920, h: 1080, bg: { type: 'none' } },
  { name: 'Shorts / Reels cover', w: 1080, h: 1920, bg: { type: 'pattern', value: 'Ruby film' } },
];
const buildPages = t => t.build().map(p => { settle(p.els); return { id: uid(), w: t.w, h: t.h, ...p }; });

// ---------- previews ----------
const previews = new Set();
function previewCanvas(getPage, w, h, maxW, maxH = 9999, design = null) {
  const c = document.createElement('canvas'), s = Math.min(maxW / w, maxH / h), dpr = 2;
  c.width = Math.round(w * s * dpr); c.height = Math.round(h * s * dpr);
  c.style.width = Math.round(w * s) + 'px';
  const entry = { c, getPage, w, h, design };
  drawPreview(entry); previews.add(entry); return c;
}
function drawPreview({ c, getPage, w, h, design }) {
  const x = c.getContext('2d'); const pg = getPage(); if (!pg) return;
  drawDesign = design;
  try { x.setTransform(c.width / w, 0, 0, c.height / h, 0, 0); drawPage(x, pg, w, h, false); } finally { drawDesign = null; }
}
const refreshPreviews = debounce(() => { for (const p of previews) { if (!p.c.isConnected) previews.delete(p); else drawPreview(p); } }, 120);

// ---------- drawer ----------
function specAttr(o) { return `draggable="true" data-spec='${esc(JSON.stringify(o))}'`; }
function renderDrawer() {
  const d = $('#drawer');
  document.querySelectorAll('#rail button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const H = s => `<div class="dh eyebrow">${s}</div>`;
  const mini = (q, mk) => d.querySelectorAll(q).forEach(i => { const el = mk(i), b = bbox(el), p = el.strokeW || 0; el.x = el.y = p; i.replaceWith(previewCanvas(() => ({ bg: { type: 'none' }, els: [el] }), b.w + 2 * p, b.h + 2 * p, 62, 62)); });
  const chipTiles = keys => `<div class="tiles">${keys.map(k => `<div class="tile chip-tile" ${specAttr({ t: 'chip', preset: k })}><i data-chip="${k}"></i></div>`).join('')}</div>`;
  const chipPreviews = () => d.querySelectorAll('[data-chip]').forEach(i => {
    const { extra, ...p } = CHIP_PRESETS[i.dataset.chip]; const el = E('chip', { ...p, size: 14, x: 0, y: 0 }); const b = bbox(el);
    i.replaceWith(previewCanvas(() => ({ bg: { type: 'none' }, els: [el] }), Math.ceil(b.w), Math.ceil(b.h), b.w, b.h));
  });
  const tplPreviews = () => d.querySelectorAll('[data-tpl]').forEach(b => {
    const t = TEMPLATES.find(x => x.id === b.dataset.tpl); const pg = buildPages(t)[0];
    b.querySelector('i').replaceWith(previewCanvas(() => pg, t.w, t.h, 266, 300));
  });
  if (tab === 'templates') {
    if (!tplGroups().includes(tplCat)) tplCat = tplGroups()[0];
    const list = TEMPLATES.filter(t => t.group === tplCat);
    d.innerHTML = catPicker('tplCat', tplCat) +
      `<p class="hint">${list.length} template${list.length > 1 ? 's' : ''}. Click one to add it as a new page, at its own size.${list.some(t => t.kit) ? ' The cover kit opens as its own design.' : ''}</p>` +
      `<div class="tpl-grid">${list.map(t => `<button class="tpl" data-tpl="${t.id}"><i></i><span>${esc(t.name)}</span><small>${t.w}×${t.h}</small></button>`).join('')}</div>`;
    tplPreviews();
    const setCat = g => { tplCat = g; localStorage.setItem('pasteup-tpl-cat', g); renderDrawer(); };
    $('#tplCat').onchange = e => setCat(e.target.value);
    d.querySelectorAll('[data-tnav]').forEach(b => b.onclick = () => setCat(stepCat(tplCat, +b.dataset.tnav)));
  } else if (tab === 'text') {
    d.innerHTML = H('Click or drag to add') +
      `<button class="add-text l" ${specAttr({ t: 'text', preset: 'label' })}>Add a label</button>
       <button class="add-text h" ${specAttr({ t: 'text', preset: 'headline' })}>Add a headline</button>
       <button class="add-text s" ${specAttr({ t: 'text', preset: 'subhead' })}>Add a subhead</button>
       <button class="add-text b" ${specAttr({ t: 'text', preset: 'body' })}>Add body text</button>` +
      H('Tags') + chipTiles(Object.keys(CHIP_PRESETS).filter(k => !CHIP_PRESETS[k].extra)) +
      `<p class="hint" style="margin-top:12px">Pixel text and 8-bit tags are in Styles.</p>`;
    chipPreviews();
  } else if (tab === 'elements') {
    const shapes = [['rect', 'Square'], ['rounded', 'Rounded'], ['circle', 'Circle'], ['pill', 'Pill']];
    const grp = (title, count, body, open = true, hint = '') => `<details class="grp" ${open ? 'open' : ''}><summary class="eyebrow">${title}${count != null ? ` <span>${count}</span>` : ''}</summary>${hint ? `<p class="hint">${hint}</p>` : ''}${body}</details>`;
    const imgTile = o => `<div class="tile" ${specAttr({ t: 'image', src: o.src, kind: 'prop', name: o.label })} title="${esc(o.label)}"><img src="${o.src}" alt="" loading="lazy"><span class="lbl">${esc(o.label)}</span></div>`;
    d.innerHTML = grp('Your brand', null, `<div class="brandkit"><label class="hl">Brand name<input class="fld" id="bkName" maxlength="40" value="${esc(Brand.data.name)}"></label>
        <div class="row"><button class="btn secondary block" id="bkLogo">${Brand.data.logo ? 'Replace logo' : 'Upload a logo'}</button>${Brand.data.logo ? '<button class="btn secondary block" id="bkClear">Remove logo</button>' : ''}</div></div>
        <div class="tiles two"><div class="tile wide light" ${specAttr({ t: 'logo', color: 'ink' })} title="Logo, dark text"><i data-logo="ink"></i></div>
        <div class="tile wide dark" ${specAttr({ t: 'logo', color: 'board' })} title="Logo, light text"><i data-logo="board"></i></div></div>`, true, 'Every template picks up this name and logo.') +
      grp('Shapes', null, `<div class="tiles">
        <div class="tile" ${specAttr({ t: 'rect', paper: true })} title="Taped paper panel: put text on it over a pattern"><i data-paper="1"></i><span class="lbl">Taped paper</span></div>
        ${shapes.map(([sh, l]) => `<div class="tile" ${specAttr({ t: 'rect', shape: sh })} title="${l}"><i data-shape="${sh}"></i></div>`).join('')}
        <div class="tile" ${specAttr({ t: 'rect', line: true, shape: 'rect' })} title="Line"><i data-line="1"></i></div></div>`, true, 'Taped paper keeps text readable over a pattern or photo.') +
      grp('Stream', null, `<div class="tiles">
        <div class="tile checker" ${specAttr({ t: 'rect', hole: 'camera' })} title="Camera cutout, square"><i data-hole="camera"></i><span class="lbl">Camera</span></div>
        <div class="tile checker" ${specAttr({ t: 'rect', hole: 'wide' })} title="Camera cutout, 16:9"><i data-hole="wide"></i><span class="lbl">Cam 16:9</span></div>
        <div class="tile checker" ${specAttr({ t: 'rect', hole: 'screen' })} title="Screen share cutout"><i data-hole="screen"></i><span class="lbl">Screen</span></div>
        <div class="tile" ${specAttr({ t: 'rect', bar: true })} title="Lower-third bar"><i data-bar="1"></i><span class="lbl">Bar</span></div></div>`, true, 'Cutouts export as transparent holes, for your camera or screen share in OBS or StreamYard.') +
      grp('Data &amp; infographics', DATA_TILES.length, `<div class="tiles two">${DATA_TILES.map(([kind, over, l]) => `<div class="tile wide" ${specAttr({ t: 'widget', kind, over })} title="${esc(WIDGETS[kind].name)}"><i data-dw="${esc(JSON.stringify({ kind, over }))}"></i><span class="lbl">${l}</span></div>`).join('')}</div>`, true, 'Edit the numbers in the panel on the right.') +
      grp('Portrait cards', TINTS.length, `<div class="tiles">${TINTS.map(c => `<div class="tile" ${specAttr({ t: 'card', color: c })} title="${NAMES[c]} headshot card"><i data-card="${c}"></i></div>`).join('')}</div>`, true, 'Drop a cutout photo onto a card to swap it.') +
      grp('Photo frames', 3, `<div class="tiles">${[['circle', 'Circle'], ['rounded', 'Rounded'], ['rect', 'Square']].map(([sh, l]) => `<div class="tile" ${specAttr({ t: 'frame', shape: sh })} title="${l} frame"><i data-frame="${sh}"></i></div>`).join('')}</div>`) +
      grp('Props', PROPS.length, `<div class="tiles">${PROPS.map(imgTile).join('')}</div>`);
    d.querySelectorAll('[data-logo]').forEach(i => { const el = E('logo', { color: i.dataset.logo, w: 300 }); i.replaceWith(previewCanvas(() => ({ bg: { type: 'none' }, els: [el] }), 300, 60, 100, 40)); });
    $('#bkName').oninput = e => { Brand.set({ name: e.target.value.trim() || 'Your brand' }); brandChanged(); };
    $('#bkLogo').onclick = () => pickFile('__logo__');
    if ($('#bkClear')) $('#bkClear').onclick = () => { Brand.set({ logo: null }); brandChanged(); renderDrawer(); };
    d.querySelectorAll('[data-dw]').forEach(i => { const { kind, over } = JSON.parse(i.dataset.dw), el = onLight(W_(kind, { ...over, x: 16, y: 16 })), b = widgetBox(el); i.replaceWith(previewCanvas(() => ({ bg: { type: 'none' }, els: [el] }), Math.ceil(b.w + 32), Math.ceil(b.h + 32), 120, 70)); });
    mini('[data-card]', i => E('card', { color: i.dataset.card, w: 290, h: 350, src: PEEP.p2 }));
    mini('[data-frame]', i => E('image', { shape: i.dataset.frame, w: 300, h: 300, src: PEEP.p1, radius: 40 }));
    mini('[data-shape]', i => E('rect', { shape: i.dataset.shape, w: 300, h: i.dataset.shape === 'pill' ? 120 : 300, fill: 'ruby', radius: 60 }));
    mini('[data-line]', () => E('rect', { w: 300, h: 14, fill: tileInk() }));
    mini('[data-bar]', () => E('rect', { shape: 'rounded', radius: 14, w: 300, h: 60, fill: 'ink' }));
    mini('[data-hole]', i => { const sh = i.dataset.hole; return E('rect', { shape: 'rounded', w: 300, h: sh === 'camera' ? 300 : 169, fill: 'none', stroke: tileInk(), strokeW: 8, radius: 24 }); });
    mini('[data-paper]', () => E('rect', { fill: 'white', shape: 'rect', w: 300, h: 190 }));
  } else if (tab === 'extras') {
    renderExtras(d, { H, mini, chipTiles, chipPreviews, tplPreviews });
  } else if (tab === 'photos') {
    d.innerHTML = H('Stand-in portraits') + `<p class="hint">Drag one onto a card or frame. When you’re ready, add your own photos in Uploads. Cutouts with a clear background work best.</p><div class="tiles two">${PEOPLE.map(src => `<div class="tile photo" ${specAttr({ t: 'image', src })}><img src="${src}" alt="Illustrated stand-in portrait" loading="lazy"></div>`).join('')}</div>`;
  } else if (tab === 'uploads') {
    const ups = Object.values(D.uploads).sort((a, b) => b.at - a.at);
    d.innerHTML = `<div class="dropzone" id="dz">Drag photos here, onto the canvas, or paste with ⌘V<br><button class="btn accent" id="upBtn">Upload photos</button></div>` +
      (ups.length ? H('Your uploads') + `<div class="tiles two">${ups.map(u => `<div class="tile photo" ${specAttr({ t: 'image', src: 'up:' + u.id, ar: u.w / u.h })} title="${esc(u.name)}"><img src="${u.data}"><button class="x" data-del-up="${u.id}" title="Remove from uploads"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join('')}</div>` : `<p class="hint">Uploads stay in this browser, saved with the design.</p>`);
    $('#upBtn').onclick = () => pickFile(null);
    const dz = $('#dz');
    dz.ondragover = e => { if (isFileDrag(e)) { e.preventDefault(); dz.classList.add('over'); } };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = async e => { e.preventDefault(); dz.classList.remove('over'); await addUploads(e.dataTransfer.files); };
  } else if (tab === 'background') {
    const bg = page().bg || {}, on = (t, v) => bg.type === t && (v == null || bg.value === v) ? ' on' : '';
    d.innerHTML = H('Patterns') + `<p class="hint">Text reads best on a taped paper panel, which you’ll find in Elements.</p><div class="tiles two">${Object.keys(PATTERNS).map(n => `<div class="tile bg${on('pattern', n)}" data-bg='${JSON.stringify({ type: 'pattern', value: n })}'><i data-pat="${n}"></i><span class="lbl">${n}</span></div>`).join('')}</div>` +
      H('Halftones') + (bg.type === 'tint' ? `<label class="tog" style="margin:0 0 10px">Show dots<input type="checkbox" id="dotTog" ${bg.dots !== false ? 'checked' : ''}><i></i></label>` : '') + `<div class="tiles">${TINTS.map(g => `<div class="tile bg${on('tint', g)}" data-bg='${JSON.stringify({ type: 'tint', value: g })}'><i data-tint="${g}"></i><span class="lbl" style="color:${LIGHT_COLORS.includes(g) ? C.ink : '#fff'}">${NAMES[g]}</span></div>`).join('')}</div>` +
      H('Solid') + `<div class="tiles">${['ink', 'board', 'ruby', 'cobalt', 'sky', 'wax', 'white', 'black'].map(s => `<div class="tile bg${on('solid', s)}" data-bg='${JSON.stringify({ type: 'solid', value: s })}' style="background:${C[s]}"><span class="lbl" style="color:${LIGHT_COLORS.includes(s) ? C.ink : '#fff'}">${NAMES[s]}</span></div>`).join('')}
        <div class="tile bg checker${on('none')}" data-bg='{"type":"none"}'><span class="lbl">Transparent</span></div></div>` +
      H('Your photo') + `<button class="btn secondary block" id="bgPhoto">Use a photo as background</button>`;
    $('#bgPhoto').onclick = () => { pickFile('__bg__'); };
    d.querySelectorAll('[data-pat]').forEach(i => i.replaceWith(previewCanvas(() => ({ bg: { type: 'pattern', value: i.dataset.pat }, els: [] }), 320, 320, 130)));
    d.querySelectorAll('[data-tint]').forEach(i => i.replaceWith(previewCanvas(() => ({ bg: { type: 'tint', value: i.dataset.tint }, els: [] }), 240, 240, 90)));
    const gt = $('#dotTog'); if (gt) gt.onchange = () => { page().bg.dots = gt.checked; syncKitBg(page()); commit(); requestRender(); };
  }
}
$('#rail').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (!b) return; tab = b.dataset.tab; renderDrawer(); });
$('#drawer').addEventListener('click', async e => {
  const del = e.target.closest('[data-del-up]');
  if (del) { e.stopPropagation(); const id = del.dataset.delUp; const used = D.pages.some(p => p.els.some(el => el.src === 'up:' + id) || p.bg?.value === 'up:' + id); if (used) return toast('That photo is used in this design'); delete D.uploads[id]; save(); renderDrawer(); return; }
  if (extrasClick(e)) return;
  const bgT = e.target.closest('[data-bg]'); if (bgT) { page().bg = JSON.parse(bgT.dataset.bg); syncKitBg(page()); commit(); renderDrawer(); requestRender(); return; }
  const tp = e.target.closest('[data-tpl]'); if (tp) return applyTemplate(TEMPLATES.find(t => t.id === tp.dataset.tpl));
  const sp = e.target.closest('[data-spec]'); if (sp) addSpec(JSON.parse(sp.dataset.spec));
});

async function applyTemplate(t) {
  // a kit is a set of its own; anything else is added as the next page, at its own size
  if (t.kit) { await openDesign(newDesign(t.name, t.w, t.h, buildPages(t))); toast(`${D.pages.length} sizes, linked: edit the title, byline or photo once and every size follows`); return; }
  const other = t.w !== D.w || t.h !== D.h;
  D.pages.splice(P + 1, 0, ...buildPages(t)); usePage(P + 1); sel = null; commit(); renderAll();
  toast(`Added “${t.name}” as page ${P + 1}${other ? ` (${t.w}×${t.h})` : ''}`);
}

// ---------- inspector ----------
const sw = (k, cur, opts = {}) => `<div class="sw">${opts.none ? `<button class="none${cur === 'none' || !cur ? ' on' : ''}" data-k="${k}" data-v="none" title="None"></button>` : ''}${(opts.list || SWATCH).map(c => `<button class="${cur === c ? 'on' : ''}" style="background:${C[c]}" data-k="${k}" data-v="${c}" title="${NAMES[c]}"></button>`).join('')}<label class="custom" title="Custom color">+<input type="color" data-k="${k}" data-t="color" value="${/^#/.test(cur || '') ? cur : C.ruby.toLowerCase()}"></label></div>`;
const seg = (k, cur, opts, t = 'str') => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-k="${k}" data-v="${v}" data-t="${t}">${l}</button>`).join('')}</div>`;
const num = (k, l, v, step = 1) => `<label>${l}<input class="fld" type="number" step="${step}" data-k="${k}" data-t="num" value="${Math.round(v * 10) / 10}"></label>`;
const range = (k, l, v, min, max, step) => `<label>${l}<input type="range" min="${min}" max="${max}" step="${step}" data-k="${k}" data-t="num" value="${v}"></label>`;
const tog = (k, l, v) => `<label class="tog">${l}<input type="checkbox" data-k="${k}" data-t="bool" ${v ? 'checked' : ''}><i></i></label>`;
const sec = (title, body) => `<div class="sec"><span class="eyebrow">${title}</span>${body}</div>`;
const ICON = {
  dup: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6.6 6.6C3.9 8.3 2 12 2 12s4 7 10 7c1.8 0 3.4-.6 4.8-1.4"/></svg>',
  img: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/></svg>',
};

function renderInspector() {
  const ins = $('#inspector'); if (!D) return;
  const el = sel && findEl(sel);
  if (!el) { ins.innerHTML = pagePanel(); return; }
  const b = bbox(el), linked = el.bind && page().kit;
  let h = `<div class="ititle"><h2>${typeLabel(el)}${el.hole ? ' cutout' : ''}</h2><button class="icon-btn" data-a="deselect" title="Done (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  h += `<div class="sec"><div class="acts">
      <button data-a="dup">${ICON.dup}Copy</button><button data-a="fwd">${ICON.up}Forward</button>
      <button data-a="back">${ICON.down}Back</button><button data-a="del" class="danger">${ICON.del}Delete</button></div>${linked ? `<p class="hint linked" style="margin:10px 0 0">Linked across this kit: change the ${el.type === 'image' ? 'photo' : 'text'} here and every size updates.</p>` : ''}</div>`;
  if (el.type === 'text') {
    const preset = Object.entries(TEXT_PRESETS).find(([, p]) => p.font === el.font)?.[0];
    const f = FONTS[el.font] || FONTS.sans;
    h += sec('Text', `<div class="row"><textarea class="fld" data-k="text" data-t="str">${esc(el.text)}</textarea></div>
      <div class="row">${seg('preset', preset, [['label', 'Label'], ['headline', 'Headline'], ['subhead', 'Subhead'], ['body', 'Body']])}</div>
      <div class="row">${seg('preset', preset, [['pixel', 'Pixel']])}</div>
      <div class="row">${num('size', 'Size', el.size)}${num('w', 'Width', el.w)}</div>
      <div class="row">${seg('align', el.align, [['left', 'Left'], ['center', 'Center'], ['right', 'Right']])}</div>
      <div class="row">${range('lh', 'Line height', lhOf(el), 0.8, 1.8, 0.01)}</div>
      <div class="row">${range('ls', 'Letter spacing', el.ls ?? f.ls, -0.08, 0.2, 0.005)}</div>
      ${tog('upper', 'All caps', el.upper)}${packOn('soft') || el.glitter ? tog('glitter', 'Glitter', el.glitter) : ''}${tog('shadow', 'Shadow', el.shadow)}`);
    h += sec('Color', sw('color', el.color));
  }
  if (el.type === 'chip') {
    h += sec('Tag', `<div class="row"><input class="fld" data-k="text" data-t="str" value="${esc(el.text)}"></div>
      <div class="row">${seg('dot', el.dot || '', [['', 'No icon'], ['dot', '● Dot'], ['play', '▶ Play'], ['heart', '♥ Heart']])}</div>
      ${packOn('soft') || el.gloss ? `<div class="row">${tog('gloss', 'Lip-gloss shine', el.gloss)}</div>` : ''}
      <div class="row">${seg('shape', el.shape, [['rounded', 'Tag'], ['pill', 'Pill'], ['stepped', 'Pixel']])}</div>
      <div class="row">${num('size', 'Size', el.size)}</div>`);
    h += sec('Fill', sw('bg', el.bg) +
      (['ink', 'board', 'black', 'white'].includes(el.bg) ? '' : `<div style="margin-top:8px">${tog('soft', 'Light tint', el.soft)}</div>`)) +
      sec('Text color', sw('fg', el.fg)) + (el.dot ? sec('Icon color', sw('dotColor', el.dotColor)) : '');
  }
  if (el.type === 'rect') {
    h += sec('Shape', `<div class="row">${seg('shape', el.shape, [['rect', 'Square'], ['rounded', 'Round'], ['circle', 'Circle'], ['pill', 'Pill'], ['stepped', 'Pixel']])}</div>
      ${el.shape === 'rounded' ? `<div class="row">${range('radius', 'Corner radius', el.radius, 0, 200, 1)}</div>` : ''}
      ${tog('hole', 'Transparent cutout', el.hole)}
      ${el.hole ? `<div class="row"><label>Cutout name<input class="fld" data-k="name" data-t="str" value="${esc(el.name || '')}"></label></div><p class="hint" style="margin:6px 0 0">Shows as a hole in the PNG, so your camera or screen shows through.</p>` : ''}`);
    if (!el.hole) h += sec('Fill', `<div class="row">${seg('fill', el.fill === 'glass' ? 'glass' : 'color', [['color', 'Color'], ['glass', 'Frosted']])}</div>` +
      (el.fill === 'glass' ? `<div class="row">${seg('glassTone', el.glassTone, [['dark', 'On dark'], ['light', 'On light']])}</div><p class="hint" style="margin:6px 0 0">Blurs the background behind it, so text on top stays readable.</p>` : sw('fill', el.fill, { none: true })));
    h += borderSec(el);
  }
  if (el.type === 'image' && !el.kind) {
    h += sec('Photo', `<div class="row"><button class="btn secondary block" data-a="replace">Replace photo</button></div>
      <div class="row">${seg('shape', el.shape, [['rect', 'Square'], ['rounded', 'Round'], ['circle', 'Circle'], ['stepped', 'Pixel']])}</div>
      ${el.shape === 'rounded' ? `<div class="row">${range('radius', 'Corner radius', el.radius, 0, 300, 1)}</div>` : ''}
      <div class="row">${seg('fit', el.fit, [['cover', 'Fill frame'], ['contain', 'Fit whole']])}</div>
      <div class="row">${range('zoom', 'Zoom', el.zoom, 0.5, 3, 0.01)}</div>
      <div class="row">${range('ax', 'Pan left / right', el.ax, 0, 1, 0.01)}</div>
      <div class="row">${range('ay', 'Pan up / down', el.ay, 0, 1, 0.01)}</div>`);
    h += photoSec(el) + borderSec(el);
  }
  if (el.type === 'card') {
    h += sec('Portrait card', `<div class="row"><button class="btn secondary block" data-a="replace">Replace photo</button></div>
      <div class="row">${seg('style', el.style || 'headshot', [['headshot', 'Portrait'], ['player', '8-bit player']])}</div>
      <div class="row"><label>Tag<input class="fld" data-k="tag" data-t="str" value="${esc(el.tag)}" placeholder="e.g. Host, Guest"></label></div>
      ${el.style === 'player' ? `<div class="row">${seg('border', el.border, [['ink', 'Dark frame'], ['board', 'Light frame']])}</div>` : ''}
      <div class="row">${range('zoom', 'Zoom', el.zoom, 0.6, 2, 0.01)}</div>
      <div class="row">${range('ox', 'Pan left / right', el.ox, -0.5, 0.5, 0.01)}</div>`);
    h += sec('Card color', sw('color', el.color, { list: TINTS })) + photoSec(el) + borderSec(el);
  }
  if (el.type === 'widget' && WIDGETS[el.kind]) h += sec(WIDGETS[el.kind].base ? esc(WIDGETS[el.kind].name) : `${esc(WIDGETS[el.kind].name)} · ${PACKS[WIDGETS[el.kind].pack].name}`, widgetFields(el) );
  if (el.type === 'logo') h += sec('Logo', `<div class="row">${seg('color', el.color, [['ink', 'Dark text'], ['board', 'Light text']])}</div><div class="row"><button class="btn secondary block" data-a="brandtab">Change name or logo</button></div>`);
  h += sec('Position', `<div class="row" data-pos>${num('x', 'X', el.x)}${num('y', 'Y', el.y)}</div>
    ${['rect', 'image', 'card'].includes(el.type) || (el.type === 'widget' && WIDGETS[el.kind]?.box === 'free') ? `<div class="row">${num('w', 'W', el.w)}${num('h', 'H', el.h)}</div>` : el.type === 'widget' && WIDGETS[el.kind]?.box === 'width' ? `<div class="row">${num('w', 'Width', el.w)}</div>` : el.type === 'logo' ? `<div class="row">${num('w', 'Width', el.w)}</div>` : ''}
    <div class="row">${range('opacity', 'Opacity', el.opacity ?? 1, 0, 1, 0.01)}</div>
    <div class="row"><button class="btn secondary block" data-a="center-h">Center across</button><button class="btn secondary block" data-a="center-v">Center down</button></div>
    ${tog('locked', 'Lock position', el.locked)}`);
  h += layersSec();
  ins.innerHTML = h;
}
// ---------- design check ----------
// Friendly checks that hold for any brand: readable text, safe margins and sizes. Returns a list of { id, msg }.
function designChecks(pg) {
  const out = [], els = pg.els.filter(e => !e.hidden), W = pg.w || D.w, H = pg.h || D.h, mg = Math.ceil(0.03 * Math.min(W, H));
  const texts = els.filter(e => e.type === 'text'), q = e => `“${esc(label(e).slice(0, 28))}”`;
  for (const el of els.filter(e => ['text', 'chip', 'logo'].includes(e.type))) {
    const b = el.type === 'text' ? tightBox(el) : bbox(el);
    if (b.x < 0 || b.y < 0 || b.x + b.w > W + 1 || b.y + b.h > H + 1) out.push({ id: el.id, msg: `${q(el)} runs off the page.` });
    else if (b.x < mg - 1 || b.y < mg - 1 || b.x + b.w > W - mg + 1 || b.y + b.h > H - mg + 1) out.push({ id: el.id, msg: `${q(el)} is close to the edge. Leave at least ${mg} px.` });
  }
  for (const el of [...texts, ...els.filter(e => e.type === 'chip')]) if (el.size < Math.min(W, H) * 0.016) out.push({ id: el.id, msg: `${q(el)} is very small at this page size.` });
  for (const el of texts) { const l = textLines(el); if (el.text.trim().split(/\s+/).length >= 4 && l.length > 1 && !/\s/.test(l.at(-1).trim())) out.push({ id: el.id, msg: `${q(el)} leaves one word alone on the last line. Try a different width.` }); }
  for (const el of els.filter(e => (e.type === 'card' || (e.type === 'image' && !e.kind)) && !e.src)) out.push({ id: el.id, msg: 'A photo frame is still empty.' });
  return [...out, ...contrastIssues(pg)];
}
const VERDICT = { ok: 'Looks good', bad: 'To check' };
const updateBadge = debounce(() => {
  if (!D) return; const n = designChecks(page()).length, b = $('#checkBadge');
  b.className = 'verdict ' + (n ? 'bad' : 'ok'); b.textContent = n ? `${n} to check` : VERDICT.ok;
}, 300);
$('#checkBadge').onclick = () => { select(null); window.openPanel?.('insp'); };
// Text legibility: the lowest-contrast 10% of pixels behind a line must still reach 3:1
const lum = (r, g, b) => { const f = v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const hexRGB = h => { h = hex(h).replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
function contrastIssues(pg) {
  if (!pg.bg || pg.bg.type === 'none') return [];
  const out = [], S = 0.25, PW = pg.w || D.w, PH = pg.h || D.h, cw = Math.round(PW * S), ch = Math.round(PH * S);
  const cnv = document.createElement('canvas'); cnv.width = cw; cnv.height = ch; const x = cnv.getContext('2d', { willReadFrequently: true });
  for (const el of pg.els) {
    if (el.hidden || el.type !== 'text' || !/^#|^[a-z]/.test(el.color)) continue;
    x.setTransform(S, 0, 0, S, 0, 0); drawPage(x, pg, PW, PH, false, el.id); x.setTransform(1, 0, 0, 1, 0, 0);
    const b = tightBox(el), px = x.getImageData(clamp(Math.round(b.x * S), 0, cw - 1), clamp(Math.round(b.y * S), 0, ch - 1), Math.max(1, Math.min(cw, Math.round(b.w * S))), Math.max(1, Math.min(ch, Math.round(b.h * S)))).data;
    const tl = lum(...hexRGB(el.color)), ratios = [];
    for (let i = 0; i < px.length; i += 16) { if (px[i + 3] < 20) continue; const l = lum(px[i], px[i + 1], px[i + 2]); ratios.push((Math.max(l, tl) + 0.05) / (Math.min(l, tl) + 0.05)); }
    if (!ratios.length) continue;
    ratios.sort((p, q) => p - q); const worst = ratios[Math.floor(ratios.length * 0.1)];
    if (worst < 3) out.push({ id: el.id, msg: `“${esc(el.text.split('\n')[0].slice(0, 28))}” is hard to read here. Put taped paper behind it, move it, or change its color.` });
  }
  return out;
}
function pagePanel() {
  const pg = page(), r = designChecks(pg);
  const bgName = pg.bg?.type === 'pattern' ? pg.bg.value : pg.bg?.type === 'tint' ? NAMES[pg.bg.value] + ' halftone' : pg.bg?.type === 'solid' ? NAMES[pg.bg.value] || pg.bg.value : pg.bg?.type === 'image' ? 'Photo' : pg.bg?.type === 'grid' ? 'Grid paper' : 'Transparent';
  return `<div class="ititle"><h2>${esc(pg.name || 'Page ' + (P + 1))}</h2></div>` +
    sec('Page', `${pg.tip ? `<p class="hint" style="margin:0 0 10px">${esc(pg.tip)}</p>` : ''}${pg.safe ? tog('__safe', 'Show safe area', showSafe) : ''}<div class="check"><span style="flex:1">Size</span><span class="eyebrow muted">${D.w}×${D.h}</span></div><div class="check"><span style="flex:1">Background</span><span class="eyebrow muted">${esc(bgName)}</span></div><button class="btn secondary block" data-a="bgtab">Change background</button>`) +
    sec('Design check', r.length ? r.map(c => `<button class="check warn" data-layer="${c.id}"><b>!</b><span>${c.msg}</span></button>`).join('') : `<div class="check ok"><b>✓</b><span>Text is readable and clear of the edges.</span></div>`) +
    layersSec() +
    sec('Shortcuts', `<div class="kbd"><b>Double-click</b>edit text<br><b>⌘D</b>duplicate · <b>⌫</b>delete<br><b>⌘C / ⌘V</b>copy, paste, or paste a photo<br><b>Arrows</b>nudge · <b>⇧</b>×10<br><b>Shift-drag corner</b>free resize<br><b>Alt-drag</b>move without snapping</div>`);
}
function layersSec() {
  const els = page().els;
  if (!els.length) return sec('Layers', `<p class="hint" style="margin:0">Drag elements and photos from the left onto the canvas.</p>`);
  return sec('Layers', `<div class="layers">${[...els].reverse().map(el => `<div class="layer${el.id === sel ? ' on' : ''}${el.hidden ? ' hid' : ''}" data-layer="${el.id}"><span class="t">${typeLabel(el)}</span><span class="nm">${esc(label(el))}</span>${el.locked ? `<span class="eye" title="Locked">${ICON.lock}</span>` : ''}<button class="eye" data-eye="${el.id}" title="${el.hidden ? 'Show' : 'Hide'}">${el.hidden ? ICON.eyeoff : ICON.eye}</button></div>`).join('')}</div>`);
}
function syncPosFields() {
  const el = sel && findEl(sel); if (!el) return;
  for (const k of ['x', 'y', 'w', 'h', 'size']) { const f = document.querySelector(`#inspector input[data-k="${k}"]`); if (f && document.activeElement !== f && el[k] != null) f.value = Math.round(el[k] * 10) / 10; }
}
function syncField(k, v) { const f = document.querySelector(`#inspector [data-k="${k}"]`); if (f && document.activeElement !== f) f.value = v; }

function applyProp(el, k, v) {
  if (k === 'text' && el.bind) { el.text = v; syncBound(el, 'text'); return; }
  if (k === 'preset' && v !== 'label' && el.color === 'ruby') el.color = 'board';
  if (k === 'preset') { const p = TEXT_PRESETS[v]; const ratio = el.size / (TEXT_PRESETS[Object.entries(TEXT_PRESETS).find(([, q]) => q.font === el.font)?.[0] || 'body'].size); Object.assign(el, { font: p.font, ls: p.ls, lh: p.lh, upper: p.upper, size: Math.round(p.size * (ratio || 1)) }); return; }
  if (k === 'dot') { el.dot = v || null; return; }
  if (k === 'fill' && v === 'color') { el.fill = 'ruby'; return; }
  if (k === 'hole' && v && el.shape === 'rect') el.shape = 'rounded';
  if (k === 'frameStyle') { if (v === 'none') el.strokeW = 0; else { el.frameStyle = v; if (!(el.strokeW > 0)) el.strokeW = defaultBorderW(el); if (!el.stroke) el.stroke = 'board'; } return; }
  if (k === 'treat') { el.treat = v; if (v === 'duotone' && !el.treatColor) el.treatColor = 'ruby'; if (v === 'halftone' && (!el.treatColor || el.treatColor === 'ruby')) el.treatColor = 'ink'; if (v === 'duotone' && el.treatColor === 'ink') el.treatColor = 'ruby'; return; }
  if (k === 'bg' && el.type === 'chip') { el.bg = v; el.soft = !['ink', 'board', 'black', 'white'].includes(v); if (el.soft && el.fg === 'ink') el.fg = 'white'; if (!el.soft && v === 'board') el.fg = 'ink'; if (!el.soft && v === 'ink') el.fg = 'board'; return; }
  el[k] = v;
}
const scheduleCommit = debounce(() => commit(), 350);
const insp = $('#inspector');
insp.addEventListener('input', e => {
  const t = e.target, k = t.dataset.k; if (!k) return;
  if (k === '__safe') { showSafe = t.checked; requestRender(); return; }
  const el = findEl(sel); if (!el) return;
  let v = t.dataset.t === 'num' ? parseFloat(t.value) : t.dataset.t === 'bool' ? t.checked : t.value;
  if (t.dataset.t === 'num' && isNaN(v)) return;
  applyProp(el, k, v); requestRender(); scheduleCommit();
  if (t.dataset.t === 'bool' || t.dataset.t === 'color') { renderInspector(); }
});
insp.addEventListener('click', e => {
  const lay = e.target.closest('[data-eye]');
  if (lay) { const el = findEl(lay.dataset.eye); el.hidden = !el.hidden; commit(); renderInspector(); requestRender(); return; }
  const row = e.target.closest('[data-layer]'); if (row) { select(row.dataset.layer); return; }
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a) return action(a);
  const b = e.target.closest('button[data-k]'); if (!b) return;
  const el = findEl(sel); if (!el) return;
  let v = b.dataset.v; if (b.dataset.t === 'num') v = parseFloat(v);
  applyProp(el, b.dataset.k, v); commit(); renderInspector(); requestRender();
});
function action(a) {
  const els = page().els, el = sel && findEl(sel), i = el ? els.indexOf(el) : -1;
  switch (a) {
    case 'deselect': select(null); return;
    case 'bgtab': tab = 'background'; renderDrawer(); window.openPanel?.('drawer'); return;
    case 'brandtab': tab = 'elements'; renderDrawer(); window.openPanel?.('drawer'); return;
    case 'dup': { if (!el) return; const c = { ...clone(el), id: uid(), x: el.x + 24, y: el.y + 24, locked: false }; els.splice(i + 1, 0, c); sel = c.id; break; }
    case 'del': if (!el) return; els.splice(i, 1); sel = null; break;
    case 'fwd': if (i < els.length - 1) [els[i], els[i + 1]] = [els[i + 1], els[i]]; break;
    case 'back': if (i > 0) [els[i], els[i - 1]] = [els[i - 1], els[i]]; break;
    case 'front': els.push(els.splice(i, 1)[0]); break;
    case 'replace': pickFile(el.id); return;
    case 'center-h': el.x = Math.round((D.w - bbox(el).w) / 2); break;
    case 'center-v': el.y = Math.round((D.h - bbox(el).h) / 2); break;
  }
  commit(); renderInspector(); requestRender();
}

// ---------- pages strip ----------
function renderPages() {
  const box = $('#pages'); if (!D) return;
  box.innerHTML = '';
  D.pages.forEach((pg, i) => {
    const d = document.createElement('div'); d.className = 'pg' + (i === P ? ' on' : ''); d.title = (pg.name ? pg.name + ' · ' : 'Page ' + (i + 1) + ' · ') + (pg.w || D.w) + '×' + (pg.h || D.h);
    d.appendChild(previewCanvas(() => D.pages[i], pg.w || D.w, pg.h || D.h, 200, 68)); d.querySelector('canvas').style.height = '68px'; d.querySelector('canvas').style.width = 'auto';
    d.insertAdjacentHTML('beforeend', `<span class="n">${i + 1}</span>`);
    d.onclick = () => { if (P !== i) { closeEditor(); usePage(i); sel = null; renderAll(); } };
    box.appendChild(d);
  });
  box.insertAdjacentHTML('beforeend', `<button class="pg-add" id="pgAdd" title="Add a blank page"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
    <div class="pg-actions"><button class="icon-btn" id="pgDup" title="Duplicate page">${ICON.dup}</button><button class="icon-btn" id="pgDel" title="Delete page" ${D.pages.length < 2 ? 'disabled' : ''}>${ICON.del}</button></div>`);
  $('#pgAdd').onclick = () => { D.pages.splice(P + 1, 0, { id: uid(), w: D.w, h: D.h, bg: clone(page().bg), els: [] }); usePage(P + 1); sel = null; commit(); renderAll(); };
  $('#pgDup').onclick = () => { const c = clone(page()); c.id = uid(); c.els.forEach(e => (e.id = uid())); D.pages.splice(P + 1, 0, c); P++; sel = null; commit(); renderAll(); };
  $('#pgDel').onclick = () => { if (D.pages.length < 2) return; if (!ask(`Delete page ${P + 1}? You can undo this.`, 'pg')) return; D.pages.splice(P, 1); usePage(Math.max(0, P - 1)); sel = null; commit(); renderAll(); };
}
const thumbsSoon = debounce(refreshPreviews, 250);

// ---------- history & persistence ----------
const snapshot = () => JSON.stringify({ pages: D.pages, P });
function commit() {
  const s = snapshot(); if (s === lastSnap) return;
  if (lastSnap) { history.push(lastSnap); if (history.length > 120) history.shift(); }
  lastSnap = s; future = []; save(); updateUndo(); updateBadge();
  if (D.pages.length !== $('#pages').querySelectorAll('.pg').length) renderPages();
  if (!sel) renderInspector(); else { const ins = $('#inspector'); if (!ins.contains(document.activeElement)) { /* keep */ } }
}
function restore(s) { const o = JSON.parse(s); D.pages = o.pages; usePage(Math.min(o.P, D.pages.length - 1)); if (sel && !findEl(sel)) sel = null; save(); renderAll(); }
function undo() { closeEditor(); if (!history.length) return; future.push(lastSnap); lastSnap = history.pop(); restore(lastSnap); updateUndo(); }
function redo() { if (!future.length) return; history.push(lastSnap); lastSnap = future.pop(); restore(lastSnap); updateUndo(); }
function updateUndo() { $('#undoBtn').disabled = !history.length; $('#redoBtn').disabled = !future.length; }

const DB = {
  db: null,
  open() { return this.db ||= new Promise((res, rej) => { const r = indexedDB.open('pasteup', 1); r.onupgradeneeded = () => r.result.createObjectStore('designs', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('designs', mode); const s = t.objectStore('designs'); const r = fn(s); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); }); },
  put(d) { return this.tx('readwrite', s => s.put(d)); },
  get(id) { return this.tx('readonly', s => s.get(id)); },
  all() { return this.tx('readonly', s => s.getAll()); },
  del(id) { return this.tx('readwrite', s => s.delete(id)); },
};
const save = debounce(() => { if (!D) return; D.updated = Date.now(); DB.put(clone(D)).catch(err => toast('Couldn’t save: ' + err.message)); localStorage.setItem('pasteup-last', D.id); }, 400);

function newDesign(name, w, h, pages) { return { id: uid(), name, w, h, pages, uploads: {}, created: Date.now(), updated: Date.now() }; }
function migrate(d) {
  for (const p of d.pages) { p.w ??= d.w; p.h ??= d.h; for (const e of p.els) if (e.type === 'card' && !e.style) e.style = 'player'; }
  return d;
}
async function openDesign(d) {
  closeEditor(); D = migrate(d); usePage(0); sel = null; history = []; future = []; lastSnap = snapshot();
  await preload(D); save(); renderAll(); updateUndo(); $('#newModal').hidden = true;
}
async function preload(d) {
  const srcs = new Set(Brand.data.logo ? [Brand.data.logo] : []);
  for (const p of d.pages) { if (p.bg?.type === 'image') srcs.add(p.bg.value); for (const e of p.els) if (e.src) srcs.add(e.src); }
  drawDesign = d; const loads = [...srcs].map(loadImg); drawDesign = null;
  await Promise.race([Promise.all(loads), new Promise(r => setTimeout(r, 4000))]);
}
function renderAll() {
  $('#docName').value = D.name; $('#docSize').textContent = `${D.w}×${D.h} · ${D.pages.length} page${D.pages.length > 1 ? 's' : ''}${new Set(D.pages.map(p => p.w + 'x' + p.h)).size > 1 ? ', mixed sizes' : ''}`;
  fit(); renderInspector(); renderPages(); renderDrawer(); requestRender(); updateBadge();
}
$('#docName').addEventListener('input', e => { D.name = e.target.value || 'Untitled design'; save(); });

// ---------- new-design modal ----------
async function openNewModal() {
  const body = $('#newBody'), mine = (await DB.all().catch(() => [])).sort((a, b) => b.updated - a.updated);
  body.innerHTML = `<div class="dh eyebrow">Blank</div><div class="tpl-grid">${BLANKS.map((b, i) => `<button class="tpl" data-blank="${i}"><div class="blank" style="aspect-ratio:${b.w}/${b.h};max-height:150px;margin:auto">${b.w}×${b.h}</div><span>${b.name}</span><small>${b.w}×${b.h}</small></button>`).join('')}</div>` +
    `<div class="dh eyebrow">Templates</div>${catPicker('newCat', tplCat)}<div class="tpl-grid" id="newTpls"></div>` +
    (mine.length ? `<div class="dh eyebrow">Your designs</div><div class="mine">${mine.map(m => `<div class="mine-row" data-open="${m.id}"><i data-mine="${m.id}"></i><span class="nm">${esc(m.name)}</span><small>${m.w}×${m.h} · ${m.pages.length}p · ${new Date(m.updated).toLocaleDateString()}</small><button class="btn secondary" data-open="${m.id}">Open</button><button class="icon-btn" data-del-design="${m.id}" title="Delete design">${ICON.del}</button></div>`).join('')}</div>` : '');
  const showCat = g => {
    if (!tplGroups().includes(g)) g = tplGroups()[0];
    tplCat = g; localStorage.setItem('pasteup-tpl-cat', g); $('#newCat').value = g; $('#newCat').title = g; const st = $('#newCat').parentElement.querySelector('.tpl-step span'); if (st) st.textContent = `${tplGroups().indexOf(g) + 1} of ${tplGroups().length}`;
    const box = $('#newTpls'); box.innerHTML = TEMPLATES.filter(t => t.group === g).map(t => `<button class="tpl" data-new-tpl="${t.id}"><i></i><span>${esc(t.name)}</span><small>${t.w}×${t.h}</small></button>`).join('');
    box.querySelectorAll('[data-new-tpl]').forEach(b => { const t = TEMPLATES.find(x => x.id === b.dataset.newTpl); const pg = buildPages(t)[0]; b.querySelector('i').replaceWith(previewCanvas(() => pg, t.w, t.h, 240, 150)); });
  };
  showCat(tplCat);
  $('#newCat').onchange = e => showCat(e.target.value);
  body.querySelectorAll('[data-tnav]').forEach(b => b.onclick = e => { e.stopPropagation(); showCat(stepCat(tplCat, +b.dataset.tnav)); });
  body.querySelectorAll('[data-mine]').forEach(i => { const m = mine.find(x => x.id === i.dataset.mine); i.replaceWith(previewCanvas(() => m.pages[0], m.w, m.h, 80, 44, m)); });
  $('#newModal').hidden = false;
  body.onclick = async e => {
    const bl = e.target.closest('[data-blank]'); if (bl) { const b = BLANKS[bl.dataset.blank]; return openDesign(newDesign(b.name, b.w, b.h, [{ id: uid(), bg: clone(b.bg), els: [] }])); }
    const nt = e.target.closest('[data-new-tpl]'); if (nt) { const t = TEMPLATES.find(x => x.id === nt.dataset.newTpl); return openDesign(newDesign(t.name, t.w, t.h, buildPages(t))); }
    const dl = e.target.closest('[data-del-design]'); if (dl) { e.stopPropagation(); const m = mine.find(x => x.id === dl.dataset.delDesign); if (!ask(`Delete “${m.name}” for good? This can’t be undone.`, 'd' + m.id)) return; await DB.del(m.id); if (D && D.id === m.id) { await openDesign(newDesign('Untitled design', 1280, 720, [{ id: uid(), bg: { type: 'pattern', value: 'Overprint' }, els: [] }])); } return openNewModal(); }
    const op = e.target.closest('[data-open]'); if (op) { const m = await DB.get(op.dataset.open); if (m) openDesign(m); }
  };
}
$('#newBtn').onclick = openNewModal; $('[data-new]').onclick = openNewModal;
$('#newModal').addEventListener('click', e => { if (e.target.id === 'newModal' || e.target.closest('[data-close]')) $('#newModal').hidden = true; });

// ---------- export ----------
async function exportPage(i) {
  const pg = D.pages[i], W = pg.w || D.w, H = pg.h || D.h;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  drawPage(c.getContext('2d'), pg, W, H, false);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const a = document.createElement('a');
  const slug = (D.name || 'design').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  a.href = URL.createObjectURL(blob); const pn = pg.name ? '_' + pg.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') : (D.pages.length > 1 ? '_p' + (i + 1) : '');
  a.download = `${slug}${pn}_${W}x${H}.png`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  return true;
}
$('#dlBtn').onclick = e => { e.stopPropagation(); $('#dlMenu').hidden = !$('#dlMenu').hidden; };
document.addEventListener('click', e => { if (!e.target.closest('.menu-wrap')) $('#dlMenu').hidden = true; });
$('#dlMenu').addEventListener('click', async e => {
  const k = e.target.closest('[data-dl]')?.dataset.dl; if (!k) return; $('#dlMenu').hidden = true;
  closeEditor(); await preload(D);
  let ok = 0;
  if (k === 'page') ok += !!(await exportPage(P));
  else for (let i = 0; i < D.pages.length; i++) { ok += !!(await exportPage(i)); await new Promise(r => setTimeout(r, 250)); }
  if (ok) toast(ok === 1 ? 'PNG downloaded' : `${ok} PNGs downloaded`);
});

// ---------- light and dark mode (the app only; designs keep their own colors) ----------
function setTheme(light) {
  if (light) document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('pasteup-theme', light ? 'light' : 'dark'); } catch {}
  labelTheme(); if (D) { const d = $('#drawer'), y = d.scrollTop; renderDrawer(); d.scrollTop = y; }
}
function labelTheme() { const b = $('#themeBtn'); b.title = `Switch to ${isLight() ? 'dark' : 'light'} mode`; b.setAttribute('aria-label', b.title); }
$('#themeBtn').onclick = $('[data-theme-toggle]').onclick = () => setTheme(!isLight());
labelTheme();

// ---------- keyboard ----------
function pasteClip() { const c = { ...clone(clip), id: uid(), x: clip.x + 24, y: clip.y + 24 }; clip = c; page().els.push(clone(c)); sel = page().els.at(-1).id; commit(); renderInspector(); requestRender(); }
document.addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select') || !D) return;
  const mod = e.metaKey || e.ctrlKey, el = sel && findEl(sel);
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (e.key === 'Escape') { if (!$('#newModal').hidden) $('#newModal').hidden = true; else select(null); return; }
  if (!el) return;
  if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); action('dup'); return; }
  if (mod && e.key.toLowerCase() === 'c') { clip = clone(el); return; }
  if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); action('del'); return; }
  if (e.key === 'Enter' && el.type === 'text') { e.preventDefault(); openEditor(el); return; }
  const step = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (mv && !el.locked) { e.preventDefault(); el.x += mv[0]; el.y += mv[1]; requestRender(); syncPosFields(); scheduleCommit(); }
});
$('#undoBtn').onclick = undo; $('#redoBtn').onclick = redo;


// ---------- boot ----------
(async function boot() {
  // start after three seconds even if the fonts are slow, then redraw once they arrive
  const fonts = Promise.all(FONT_LOADS.map(f => document.fonts.load(f).catch(() => {}))); let late = false;
  fonts.then(() => { if (late) { requestRender(); refreshPreviews(); } });
  await Promise.race([fonts, new Promise(r => setTimeout(() => { late = true; r(); }, 3000))]);
  let d = null;
  try { const last = localStorage.getItem('pasteup-last'); if (last) d = await DB.get(last); } catch {}
  if (!d) { const t = TEMPLATES[0]; d = newDesign('My first design', t.w, t.h, buildPages(t)); }
  await openDesign(d);
})();
