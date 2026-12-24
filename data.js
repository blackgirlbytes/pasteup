'use strict';
/* Data & infographics: bar chart, horizontal bars, stat panel, step flow and table.
   Loaded after extras.js and before app.js; like extras.js it only defines things. */

// ---------- helpers ----------
const inkA = (el, a) => el.ink === 'ink' ? `rgba(27,36,64,${a})` : `rgba(243,247,248,${a})`;
const NUM_CELL = /^[-+−]?[$€£]?\d[\d,.]*\s?(%|x|×|k|m|b|ms|s|min|h|kb|mb|gb|hz|khz|wpm)?$/i;
const GOOD_PILL = /^(live|ready|shipped|done|yes|on)$/i;
function parseVals(s) { return String(s ?? '').split(/[,;\s]+/).map(v => parseFloat(v.replace(/[^\d.\-]/g, ''))).filter(Number.isFinite); }
function decimalsOf(s) { return Math.max(0, ...String(s ?? '').split(/[,;\s]+/).map(v => (v.split('.')[1] || '').replace(/\D/g, '').length)); }
function niceStep(raw) { const p = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
const lines_ = s => String(s ?? '').split('\n').map(l => l.trim()).filter(Boolean);
const cells_ = l => l.split('|').map(t => t.trim());
// the panel behind a chart or table: white for dark text, ink for light text
function dataPanel(c, el, x, y, w, h, r) { rrect(c, x, y, w, h, r * 0.4); c.fillStyle = el.ink === 'ink' ? C.white : C.ink; c.fill(); }
function pill(c, text, x, y, s, kind, el) {
  fx.mono(c, s, 400, 0.03); const t = String(text), tw = fx.w(c, t) - s * 0.03, ph = s * 2, pw = tw + s * 1.8;
  rrect(c, x, y, pw, ph, ph / 2);
  const [bg, fg] = kind === 'accent' ? [C.ruby, C.white] : kind === 'good' ? [C.mat, C.ink] : [inkA(el, 0.14), inkOf(el)];
  c.fillStyle = bg; c.fill(); c.fillStyle = fg; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(t, x + s * 0.9, y + ph / 2 + s * 0.05);
  return pw;
}

// ---------- bar chart: one series, solid ruby bars, labeled gridlines, optional dashed average ----------
function chartModel(el) {
  const vals = parseVals(el.values), dec = decimalsOf(el.values), labels = String(el.labels ?? '').split('|').map(t => t.trim());
  const fmt = v => (el.prefix || '') + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (el.suffix || '');
  const max = Math.max(0, ...vals), step = niceStep(max / 3 || 1), top = Math.max(step, Math.ceil(max / step) * step);
  return { vals, labels, fmt, step, top, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0 };
}
function drawColumns(c, el, m, x, y, w, h) {
  const s = el.size, L = s * 0.75, n = Math.max(1, m.vals.length), hasLab = m.labels.some(Boolean);
  fx.mono(c, L, 400, 0.03);
  const grid = []; for (let v = 0; v <= m.top + m.step / 1e6; v += m.step) grid.push(v);
  const axisW = Math.max(...grid.map(v => fx.w(c, m.fmt(v)))) + L * 1.2;
  const head = el.showValues ? L * 2 : L * 0.8, foot = (hasLab ? L * 2 : 0) + (el.caption ? L * 2.2 : 0);
  const x0 = x + axisW, x1 = x + w, y0 = y + head, y1 = y + h - foot, ph = y1 - y0, Y = v => y1 - (v / m.top) * ph;
  c.textBaseline = 'middle';
  for (const v of grid) {
    c.fillStyle = inkA(el, v === 0 ? 0.5 : 0.18); c.fillRect(x0, Math.round(Y(v)) - 0.5, x1 - x0, Math.max(1, s * 0.05));
    c.fillStyle = inkA(el, 0.62); c.textAlign = 'right'; c.fillText(m.fmt(v), x0 - L * 0.8, Y(v));
  }
  const slot = (x1 - x0) / n, bw = slot * (n > 30 ? 0.8 : 0.62);
  m.vals.forEach((v, i) => {
    const bx = x0 + i * slot + (slot - bw) / 2, by = Y(v);
    c.fillStyle = C.ruby; c.fillRect(bx, by, bw, y1 - by);
    if (el.showValues && bw > L * 1.6) { c.fillStyle = inkOf(el); c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillText(m.fmt(v), bx + bw / 2, by - L * 0.4); c.textBaseline = 'middle'; }
    if (hasLab && m.labels[i]) { c.fillStyle = inkA(el, 0.62); c.textAlign = 'center'; c.fillText(m.labels[i], bx + bw / 2, y1 + L * 1.1); }
  });
  if (el.avg && m.vals.length) {
    const ay = Y(m.avg); c.strokeStyle = inkOf(el); c.lineWidth = Math.max(1.5, s * 0.08); c.setLineDash([s * 0.5, s * 0.35]);
    c.beginPath(); c.moveTo(x0, ay); c.lineTo(x1, ay); c.stroke(); c.setLineDash([]);
    const t = 'Average ' + m.fmt(Math.round(m.avg * 10 ** decimalsOf(el.values)) / 10 ** decimalsOf(el.values)), tw = fx.w(c, t);
    c.fillStyle = inkOf(el); c.textAlign = 'right'; c.textBaseline = 'bottom'; c.fillText(t, x1, ay - L * 0.4); void tw;
  }
  if (el.caption) { c.fillStyle = inkA(el, 0.62); c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillText(el.caption, x0 + (x1 - x0) / 2, y + h); }
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
}
function drawBars(c, el, m, x, y, w, h) {
  const s = el.size, L = s * 0.75, n = Math.max(1, m.vals.length), cap = el.caption ? L * 2.4 : 0;
  const max = Math.max(...m.vals, 1e-9), rowH = (h - cap) / n, bh = Math.min(s * 1.4, rowH * 0.36);
  m.vals.forEach((v, i) => {
    const ry = y + i * rowH + (rowH - (s * 1.5 + bh)) / 2;
    fx.sans(c, s, 500, -0.02); c.fillStyle = inkOf(el); c.textBaseline = 'top'; c.textAlign = 'left'; c.fillText(m.labels[i] || '', x, ry);
    fx.mono(c, s * 0.9, 500, 0.03); const t = m.fmt(v), tw = fx.w(c, t);
    const bw = Math.max(bh * 0.3, (w - tw - s) * (v / max));
    c.fillStyle = C.ruby; c.fillRect(x, ry + s * 1.5, bw, bh);
    c.fillStyle = inkOf(el); c.textBaseline = 'middle'; c.fillText(t, x + bw + s * 0.6, ry + s * 1.5 + bh / 2);
  });
  if (el.caption) { fx.mono(c, L, 400, 0.03); c.fillStyle = inkA(el, 0.62); c.textAlign = 'left'; c.textBaseline = 'bottom'; c.fillText(el.caption, x, y + h); }
  c.textBaseline = 'alphabetic';
}

const DATA_INKS = [['board', 'Light'], ['ink', 'Dark']];
const DATA_WIDGETS = {
  barchart: {
    pack: 'data', base: true, name: 'Bar chart', box: 'free',
    def: { w: 1000, h: 600, size: 24, values: '9, 8, 6, 5, 3', labels: 'Jan|Feb|Mar|Apr|May', prefix: '', suffix: '', dir: 'v', showValues: true, avg: false, caption: 'Average revisions by month', ink: 'ink', glass: true },
    fields: [['values', 'Values (split with commas)', 'text'], ['labels', 'Labels (split with |)', 'text'], ['prefix', 'Before each value', 'text'], ['suffix', 'After each value', 'text'], ['caption', 'Caption', 'text'],
      ['dir', 'Direction', 'seg', [['v', 'Columns'], ['h', 'Bars']]], ['showValues', 'Show values', 'tog'], ['avg', 'Dashed average line', 'tog'], ['glass', 'Panel', 'tog'], ['ink', 'Text', 'seg', DATA_INKS], ['size', 'Size', 'num']],
    draw(c, el, pg, W, H) {
      const pad = el.glass ? el.size * 1.4 : 0, m = chartModel(el);
      if (el.glass) dataPanel(c, el, el.x, el.y, el.w, el.h, el.size * 0.9);
      if (!m.vals.length) return;
      (el.dir === 'h' ? drawBars : drawColumns)(c, el, m, el.x + pad, el.y + pad, el.w - pad * 2, el.h - pad * 2);
    },
  },
  stats: {
    pack: 'data', base: true, name: 'Stat panel', box: 'width',
    def: { w: 960, size: 64, title: 'The studio so far', items: '52 | Streams\n146 | Posters printed\n12 | Print runs', accent: '0', ink: 'ink', glass: true },
    fields: [['title', 'Title', 'text'], ['items', 'Metrics, one per line: value | label', 'area'], ['accent', 'Highlighted value', 'seg', [['0', 'None'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]],
      ['glass', 'Panel', 'tog'], ['ink', 'Text', 'seg', DATA_INKS], ['size', 'Number size', 'num']],
    layout(el, c = mctx) {
      const s = el.size, pad = el.glass ? s * 0.6 : 0, items = lines_(el.items).map(cells_), n = Math.max(1, items.length);
      let cols = Math.min(n, 4); const iw = el.w - pad * 2, gap = s * 0.5; if (iw / cols < s * 3.4 && cols > 2) cols = 2;
      const colW = (iw - (cols - 1) * gap) / cols, E_ = s * 0.3, T = s * 0.3;
      fx.mono(c, E_, 400, 0.03);
      const labs = items.map(([, l]) => wrapText(c, String(l || ''), colW - s * 0.2).slice(0, 2));
      const rows = Math.ceil(n / cols), cellH = s * 1.05 + E_ * 0.5 + Math.max(1, ...labs.map(l => l.length)) * E_ * 1.3;
      const head = el.title ? T * 1.3 + s * 0.45 : 0;
      return { s, pad, items, cols, colW, gap, E_, T, labs, rows, cellH, head, h: pad * 2 + head + rows * cellH + (rows - 1) * s * 0.5 };
    },
    measure(el) { return { w: el.w, h: this.layout(el).h }; },
    draw(c, el, pg, W, H) {
      const o = this.layout(el, c), { x, y, w } = el, acc = +el.accent;
      if (el.glass) dataPanel(c, el, x, y, w, o.h, o.s * 0.32);
      c.textBaseline = 'top'; c.textAlign = 'left';
      if (el.title) { fx.mono(c, o.T, 400, 0.03); c.fillStyle = inkOf(el); c.fillText(String(el.title), x + o.pad, y + o.pad); }
      o.items.forEach(([v, l], i) => {
        const cx = x + o.pad + (i % o.cols) * (o.colW + o.gap), cy = y + o.pad + o.head + Math.floor(i / o.cols) * (o.cellH + o.s * 0.5);
        fx.mono(c, o.s, 500, 0.03); c.fillStyle = acc === i + 1 ? C.ruby : inkOf(el); c.fillText(v || '', cx, cy);
        fx.mono(c, o.E_, 400, 0.03); c.fillStyle = inkA(el, 0.72); o.labs[i].forEach((ln, k) => c.fillText(ln, cx, cy + o.s * 1.05 + o.E_ * 0.5 + k * o.E_ * 1.3));
      });
    },
  },
  steps: {
    pack: 'data', base: true, name: 'Step flow', box: 'width',
    def: { w: 1700, size: 28, items: 'Sketch | Try ten quick ideas on paper | *30 min\nLayout | Set the grid and the type | 2 hours\nProof | Print it small and fix it | 1 hour\nPrint | Run the final copies | 1 day', cols: '4', ink: 'ink' },
    fields: [['items', 'Steps, one per line: title | description | tag (start with * to highlight)', 'area'], ['cols', 'Per row', 'seg', [['1', 'Stacked'], ['2', '2'], ['3', '3'], ['4', '4']]], ['ink', 'Text', 'seg', DATA_INKS], ['size', 'Size', 'num']],
    layout(el, c = mctx) {
      const s = el.size, items = lines_(el.items).map(cells_), n = Math.max(1, items.length), cols = Math.max(1, Math.min(+el.cols || 4, n));
      const gapX = s * 2.2, gapY = cols === 1 ? s * 2 : s * 1.2, cw = (el.w - (cols - 1) * gapX) / cols, pad = s * 0.9;
      fx.sans(c, s * 0.82, 400, -0.01);
      const descs = items.map(([, d]) => wrapText(c, d || '', cw - pad * 2).slice(0, 3)), dl = Math.max(1, ...descs.map(d => d.length));
      const ch = pad * 2 + s * 0.75 * 1.6 + s * 1.15 * 1.15 + s * 0.4 + dl * s * 0.82 * 1.3 + s * 0.7 + s * 0.58 * 2;
      const rows = Math.ceil(n / cols);
      return { s, items, cols, gapX, gapY, cw, ch, pad, descs, rows, h: rows * ch + (rows - 1) * gapY };
    },
    measure(el) { return { w: el.w, h: this.layout(el).h }; },
    draw(c, el, pg, W, H) {
      const o = this.layout(el, c), s = o.s;
      o.items.forEach(([t, , who], i) => {
        const col = i % o.cols, row = Math.floor(i / o.cols), bx = el.x + col * (o.cw + o.gapX), by = el.y + row * (o.ch + o.gapY);
        dataPanel(c, el, bx, by, o.cw, o.ch, s * 0.6);
        let ty = by + o.pad; c.textBaseline = 'top'; c.textAlign = 'left';
        fx.mono(c, s * 0.75, 400, 0.03); c.fillStyle = inkA(el, 0.62); c.fillText(String(i + 1).toString(), bx + o.pad, ty); ty += s * 0.75 * 1.6;
        fx.sans(c, s * 1.15, 500, -0.02); c.fillStyle = inkOf(el); c.fillText(t || '', bx + o.pad, ty); ty += s * 1.15 * 1.15 + s * 0.4;
        fx.sans(c, s * 0.82, 400, -0.01); c.fillStyle = inkA(el, 0.8); o.descs[i].forEach((ln, k) => c.fillText(ln, bx + o.pad, ty + k * s * 0.82 * 1.3));
        if (who) pill(c, who.replace(/^\*/, ''), bx + o.pad, by + o.ch - o.pad - s * 0.58 * 2, s * 0.58, who.startsWith('*') ? 'accent' : 'plain', el);
        // arrow to the next step: sideways inside a row, down between stacked steps
        if (i < o.items.length - 1) {
          const a = s * 0.32; c.strokeStyle = c.fillStyle = inkOf(el); c.lineWidth = Math.max(1.5, s * 0.08);
          if (o.cols === 1) { const ax = bx + o.cw / 2, ay = by + o.ch + s * 0.4, ey = by + o.ch + o.gapY - s * 0.4; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax, ey - a); c.stroke(); c.beginPath(); c.moveTo(ax, ey); c.lineTo(ax - a, ey - a * 1.5); c.lineTo(ax + a, ey - a * 1.5); c.closePath(); c.fill(); }
          else if (col < o.cols - 1) { const my = by + o.ch / 2, ax = bx + o.cw + s * 0.45, ex = bx + o.cw + o.gapX - s * 0.45; c.beginPath(); c.moveTo(ax, my); c.lineTo(ex - a, my); c.stroke(); c.beginPath(); c.moveTo(ex, my); c.lineTo(ex - a * 1.5, my - a); c.lineTo(ex - a * 1.5, my + a); c.closePath(); c.fill(); }
        }
      });
    },
  },
  table: {
    pack: 'data', base: true, name: 'Table', box: 'width',
    def: { w: 1400, size: 28, rows: 'Project | Status | Copies\nMarket poster | [Done] | 250\nBand flyer | [Done] | 400\nRecipe zine | [In progress] | 120', ink: 'ink', glass: true },
    fields: [['rows', 'Rows, one per line, cells split with | (first row is the header, [Text] makes a pill)', 'area'], ['glass', 'Panel', 'tog'], ['ink', 'Text', 'seg', DATA_INKS], ['size', 'Size', 'num']],
    layout(el, c = mctx) {
      const s = el.size, rows = lines_(el.rows).map(cells_), head = rows[0] || [], body = rows.slice(1), nc = Math.max(1, ...rows.map(r => r.length));
      const pad = el.glass ? s * 0.9 : 0, iw = el.w - pad * 2, gap = s * 1.2;
      const isPill = t => /^\[.*\]$/.test(t || ''), numCol = [...Array(nc)].map((_, j) => body.length && body.every(r => !r[j] || /^[–—-]$/.test(r[j]) || NUM_CELL.test(r[j])));
      const cw = [...Array(nc)].map((_, j) => Math.max(...rows.map((r, i) => {
        const t = r[j] || ''; if (!i) { fx.mono(c, s * 0.62, 400, 0.03); return fx.w(c, t); }
        if (isPill(t)) { fx.mono(c, s * 0.56, 400, 0.03); return fx.w(c, t.slice(1, -1).toUpperCase()) + s * 1.01; }
        numCol[j] ? fx.mono(c, s * 0.9, 400, 0.03) : fx.sans(c, s, 400, -0.01); return fx.w(c, t);
      })));
      const spare = iw - cw.reduce((a, b) => a + b, 0) - gap * (nc - 1); cw[0] += Math.max(0, spare);
      const hh = s * 1.8, rh = s * 2.3;
      return { s, rows, head, body, nc, pad, gap, cw, numCol, isPill, hh, rh, h: pad * 2 + hh + body.length * rh };
    },
    measure(el) { return { w: el.w, h: this.layout(el).h }; },
    draw(c, el, pg, W, H) {
      const o = this.layout(el, c), s = o.s, x0 = el.x + o.pad, iw = el.w - o.pad * 2;
      if (el.glass) dataPanel(c, el, el.x, el.y, el.w, o.h, s * 0.6);
      const colX = []; o.cw.reduce((acc, w, j) => (colX[j] = acc, acc + w + o.gap), x0);
      const cell = (j, t, cy, header) => {
        const right = o.numCol[j] && j > 0; c.textBaseline = 'middle';
        if (header) { fx.mono(c, s * 0.62, 400, 0.03); c.fillStyle = inkA(el, 0.62); t = t; }
        else if (o.isPill(t)) { const lab = t.slice(1, -1); fx.mono(c, s * 0.56, 400, 0.03); const pw = fx.w(c, lab) + s * 1.01; pill(c, lab, right ? colX[j] + o.cw[j] - pw : colX[j], cy - s * 0.56, s * 0.56, GOOD_PILL.test(lab) ? 'good' : 'plain', el); return; }
        else { o.numCol[j] ? fx.mono(c, s * 0.9, 400, 0.03) : fx.sans(c, s, j === 0 ? 500 : 400, -0.01); c.fillStyle = inkOf(el); }
        c.textAlign = right ? 'right' : 'left'; c.fillText(t, right ? colX[j] + o.cw[j] : colX[j], cy + s * 0.04);
      };
      const top = el.y + o.pad;
      o.head.forEach((t, j) => cell(j, t, top + o.hh / 2, true));
      o.body.forEach((r, i) => {
        const ry = top + o.hh + i * o.rh;
        if (i > 0 || true) { c.fillStyle = inkA(el, 0.2); c.fillRect(x0, ry, iw, Math.max(1, s * 0.05)); }
        r.forEach((t, j) => cell(j, t, ry + o.rh / 2, false));
      });
      if (!el.glass && o.body.length) { c.fillStyle = inkA(el, 0.2); c.fillRect(x0, top + o.hh + o.body.length * o.rh - 1, iw, Math.max(1, s * 0.05)); }
      c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    },
  },
};
Object.assign(WIDGETS, DATA_WIDGETS);
// the tiles in Elements › Data & infographics
const DATA_TILES = [['barchart', {}, 'Columns'], ['barchart', { dir: 'h', w: 900, h: 420, values: '95, 20', labels: 'Blank page|Template', caption: 'Minutes per design, lower is better' }, 'Bars'], ['stats', {}, 'Stat panel'], ['steps', {}, 'Step flow'], ['table', {}, 'Table']];

// ---------- Infographics templates (built lazily, so they can use app.js helpers) ----------
const DATA_TIP = 'These are sample numbers. Swap in your own before you post.';
const INFO_TEMPLATES = [
  { id: 'info-columns', group: 'Infographics', name: 'Bar chart, 16:9', w: 1920, h: 1080, build: () => [{ tip: DATA_TIP, bg: { type: 'pattern', value: 'Cutting mat' }, els: [
    E('logo', { x: 96, y: 96, w: 240 }),
    EB_('Studio notes', { x: 96, y: 330, w: 640, size: 28 }),
    H_('Fewer rounds of edits', { x: 96, y: 380, w: 640, size: 104 }),
    S_('Average revisions per project, January to May', { x: 96, y: 620, w: 600, size: 34 }),
    W_('barchart', { x: 800, y: 140, w: 1024, h: 800, size: 26 }),
  ] }] },
  { id: 'info-stats', group: 'Infographics', name: 'Stat panel, square', w: 1080, h: 1080, build: () => [{ tip: DATA_TIP, bg: { type: 'pattern', value: 'Overprint' }, els: [
    E('logo', { x: 64, y: 64, w: 200 }),
    ...paperWrap([EB_('Studio recap', { x: 64, y: 300, w: 660, size: 26 }), H_('A year of working in public', { x: 64, y: 346, w: 660, size: 100 })], 28, 22, 24),
    W_('stats', { x: 64, y: 700, w: 952, size: 72, title: '2026 so far', items: '52 | Streams\n146 | Posters printed\n31 | Guests', accent: '2' }),
  ] }] },
  { id: 'info-steps', group: 'Infographics', name: 'Step flow, 16:9', w: 1920, h: 1080, build: () => [{ tip: 'Start a step’s tag with * to highlight it.', bg: { type: 'pattern', value: 'Cut paper' }, els: [
    E('logo', { x: 96, y: 96, w: 240 }),
    EB_('How it works', { x: 96, y: 300, w: 1200, size: 28 }),
    H_('How a poster gets made', { x: 96, y: 350, w: 1500, size: 120 }),
    W_('steps', { x: 96, y: 600, w: 1728, size: 30 }),
  ] }] },
  { id: 'info-bars', group: 'Infographics', name: 'Before and after bars, 4:5', w: 1080, h: 1350, build: () => [{ tip: DATA_TIP, bg: { type: 'solid', value: 'ink' }, els: [
    E('logo', { x: 64, y: 64, w: 200 }),
    EB_('Benchmark', { x: 64, y: 300, w: 900, size: 26 }),
    H_('Templates save time', { x: 64, y: 346, w: 560, size: 104 }),
    W_('barchart', { x: 64, y: 700, w: 952, h: 520, size: 32, dir: 'h', glass: false, ink: 'board', values: '95, 20', labels: 'From a blank page|From a template', caption: 'Minutes per design, lower is better' }),
  ] }] },
  { id: 'info-table', group: 'Infographics', name: 'Table, 16:9', w: 1920, h: 1080, build: () => [{ tip: DATA_TIP, bg: { type: 'solid', value: 'board' }, els: [
    E('logo', { x: 96, y: 96, w: 240, color: 'ink' }),
    EB_('Finished this month', { x: 96, y: 260, w: 1200, size: 28, color: 'ink' }),
    H_('What we made on stream', { x: 96, y: 310, w: 1500, size: 112, color: 'ink' }),
    W_('table', { x: 96, y: 520, w: 1728, size: 32, ink: 'ink', glass: false, rows: 'Project | Stream | Status | Copies\nMarket poster | March 4 | [Done] | 250\nBand flyer | March 11 | [Done] | 400\nRecipe zine | March 18 | [In progress] | 120\nSticker sheet | March 25 | [Next up] | –' }),
  ] }] },
  { id: 'info-story', group: 'Infographics', name: 'Step flow, vertical', w: 1080, h: 1920, build: () => [{ tip: 'Fits Shorts, Reels and Stories. Keep it to five steps at this size.', bg: { type: 'pattern', value: 'Ruby film' }, els: [
    E('logo', { x: 64, y: 96, w: 220 }),
    ...paperWrap([EB_('Four steps', { x: 64, y: 300, w: 900, size: 28 }), H_('Make a poster', { x: 64, y: 350, w: 900, size: 112 })], 28, 22, 24),
    W_('steps', { x: 64, y: 640, w: 952, size: 34, cols: '1' }),
  ] }] },
  { id: 'info-thumb', group: 'Infographics', name: 'Chart thumbnail', w: 1280, h: 720, build: () => [{ tip: DATA_TIP, bg: { type: 'pattern', value: 'Overprint' }, els: [
    E('logo', { x: 44, y: 44, w: 178 }),
    ...paperWrap([H_('Where the time goes', { x: 64, y: 230, w: 470, size: 84 })], 26, 16, 20),
    W_('barchart', { x: 600, y: 96, w: 620, h: 560, size: 20, values: '3, 6, 2', labels: 'Sketch|Layout|Print', caption: 'Hours per stage of one project' }),
  ] }] },
];
