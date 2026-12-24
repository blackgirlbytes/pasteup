'use strict';
/* Pasteup kits: one post, every platform's size. A kit is a design whose pages have
   different sizes; elements with the same `bind` key stay in sync across the kit's pages.
   Loaded before app.js; functions use app.js helpers only when called. */

// Cover sizes. DEV and the Open Graph link-preview size are well established; LinkedIn and X
// don't publish official article-cover specs, so those are the common recommendations.
const PLATFORMS = [
  { id: 'og', name: 'Blog & link preview', w: 1200, h: 630, tip: 'The Open Graph size (1.91:1). Use it as your blog’s cover and social image; Slack, LinkedIn and X link cards show it uncropped.' },
  { id: 'dev', name: 'DEV', w: 1000, h: 420, safe: 1.91, tip: 'DEV’s cover size (about 2.38:1). Feeds and link previews can crop the sides, so the title stays inside the safe area.' },
  { id: 'hashnode', name: 'Hashnode', w: 1600, h: 840, tip: 'Hashnode’s suggested cover size (1.9:1).' },
  { id: 'linkedin', name: 'LinkedIn article', w: 1920, h: 1080, safe: 1.91, tip: '16:9. LinkedIn doesn’t publish an official article-cover spec; this is the common recommendation, so check the upload preview.' },
  { id: 'x', name: 'X article', w: 1500, h: 600, safe: 1.91, tip: '5:2, the shape X article headers use. X doesn’t publish an official spec, so check the preview before posting.' },
];
const KIT_BG = { type: 'tint', value: 'cobalt' };

// the centred area that survives a crop to `ar` (e.g. a 1.91:1 link-preview crop)
function safeRect(w, h, ar) {
  if (!ar) return { x: 0, y: 0, w, h };
  if (w / h > ar) { const sw = Math.round(h * ar); return { x: Math.round((w - sw) / 2), y: 0, w: sw, h }; }
  const sh = Math.round(w / ar); return { x: 0, y: Math.round((h - sh) / 2), w, h: sh };
}
// shrink a bound title until it fits its box (keeps long titles from running into the byline)
function fitText(el) {
  if (!el.maxH) return;
  el.size = el.baseSize || el.size; let n = 0;
  while (textLines(el).length * el.size * lhOf(el) > el.maxH && n++ < 40) el.size = Math.round(el.size * 0.94 * 10) / 10;
}
// copy one property of a bound element to its twins on every page of the same kit
function syncBound(el, k) {
  if (!el?.bind || !D) return;
  const kit = D.pages.find(p => p.els.includes(el))?.kit;
  if (k === 'text') fitText(el);
  if (!kit) return;
  for (const p of D.pages) if (p.kit === kit) for (const o of p.els)
    if (o !== el && o.bind === el.bind && o.type === el.type) { o[k] = clone(el[k]); if (k === 'text') fitText(o); }
}
function syncKitBg(pg) { if (pg?.kit) for (const p of D.pages) if (p.kit === pg.kit && p !== pg) p.bg = clone(pg.bg); }

// one cover page laid out for a platform: logo, label, headline, author photo + byline pill, a prop
function blogPage(p, kit, bg = KIT_BG) {
  const { w, h } = p, S = safeRect(w, h, p.safe), mn = Math.min(S.w, S.h);
  const m = Math.max(Math.ceil(0.05 * Math.min(w, h)), Math.round(mn * 0.085)), X = S.x + m, Y = S.y + m;
  const T = Math.round(Math.min(S.h * 0.135, S.w * 0.062));
  const logoW = Math.max(170, Math.round(S.w * 0.13)), logoH = logoW * LOGO_AR;
  const eb = Math.max(14, Math.round(T * 0.3)), ey = Math.round(Y + logoH + S.h * 0.08);
  const ty = Math.round(ey + eb * 1.3 + T * 0.3), d = Math.round(S.h * 0.15), by = S.y + S.h - m - d;
  const A = Math.round(Math.min(h * 0.95, w * 0.4)); // prop stays whole and clear of the title
  const title = E('text', { font: 'display', ls: -0.01, lh: 1.0, size: T, baseSize: T, text: 'Design a poster from scratch', x: X, y: ty, w: Math.round(S.w * 0.6 - m), maxH: Math.round(by - S.h * 0.06 - ty), color: 'board', bind: 'title' });
  fitText(title);
  const chip = E('chip', { text: 'Your name, 6 min read', size: Math.max(12, Math.round(d * 0.2)), bind: 'byline' });
  chip.x = X + d + Math.round(d * 0.22); chip.y = Math.round(by + (d - bbox(chip).h) / 2);
  return { id: uid(), w, h, name: p.name, tip: p.tip, safe: p.safe || null, kit, bg: clone(bg), els: [
    E('image', { kind: 'prop', name: PROPS[2].label, src: PROPS[2].src, w: A, h: A, x: Math.round(w - A - Math.min(w, h) * 0.02), y: Math.round((h - A) / 2), fit: 'contain' }),
    E('logo', { x: X, y: Y, w: logoW }),
    E('text', { font: 'label', ls: 0, lh: 1.3, size: eb, text: 'Tutorial', x: X, y: ey, w: Math.round(S.w * 0.6), color: 'board', bind: 'eyebrow' }),
    title,
    E('image', { src: PEEP.p1, back: 'sky', shape: 'circle', w: d, h: d, x: X, y: by, bind: 'photo' }),
    chip,
  ] };
}
const KIT_TEMPLATES = [
  { id: 'blog-kit', group: 'Blog & articles', kit: true, name: 'Blog cover kit · every platform', w: 1200, h: 630,
    build: () => { const kit = uid(); return PLATFORMS.map(p => blogPage(p, kit)); } },
  ...PLATFORMS.map(p => ({ id: 'blog-' + p.id, group: 'Blog & articles', name: `${p.name} cover`, w: p.w, h: p.h, build: () => [blogPage(p, null)] })),
];
