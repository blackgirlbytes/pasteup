'use strict';
/* Resizable, collapsible side panels. Drag a divider to resize, click its tab to hide or show the panel,
   double-click to reset. Click the active rail tab to toggle the left panel. Sizes are remembered. */
(function () {
  const app = document.querySelector('.app'), KEY = 'pasteup-panels';
  const DEF = { dw: 300, iw: 288, drawer: true, insp: true }, LIM = { dw: [220, 640], iw: [240, 560] };
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  const st = { ...DEF, ...saved }, narrow = matchMedia('(max-width:900px)');
  // narrow windows start with both panels closed and show one at a time, never wider than the window
  const only = k => { if (narrow.matches && st[k]) st[k === 'drawer' ? 'insp' : 'drawer'] = false; };
  const width = k => narrow.matches ? Math.min(st[k], innerWidth - 64 - 28) : st[k];
  let wide = { drawer: st.drawer, insp: st.insp };
  const fold = () => { if (narrow.matches) { wide = { drawer: st.drawer, insp: st.insp }; st.drawer = st.insp = false; } else Object.assign(st, wide); };
  function apply() {
    app.style.setProperty('--dw', (st.drawer ? width('dw') : 0) + 'px'); app.style.setProperty('--iw', (st.insp ? width('iw') : 0) + 'px');
    app.classList.toggle('no-drawer', !st.drawer); app.classList.toggle('no-insp', !st.insp);
    const L = document.querySelector('#splitL button'), R = document.querySelector('#splitR button');
    L.textContent = st.drawer ? '‹' : '›'; L.title = st.drawer ? 'Hide panel' : 'Show panel';
    R.textContent = st.insp ? '›' : '‹'; R.title = st.insp ? 'Hide panel' : 'Show panel';
    document.querySelector('#splitL').classList.toggle('off', !st.drawer); document.querySelector('#splitR').classList.toggle('off', !st.insp);
    try { localStorage.setItem(KEY, JSON.stringify(narrow.matches ? { ...st, ...wide } : st)); } catch {}
  }
  function drag(id, key, dir) {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || !st[key === 'dw' ? 'drawer' : 'insp']) return;
      e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('drag'); document.body.classList.add('resizing');
      const x0 = e.clientX, w0 = st[key];
      const move = ev => { st[key] = Math.round(Math.max(LIM[key][0], Math.min(LIM[key][1], w0 + dir * (ev.clientX - x0)))); apply(); };
      const up = () => { el.classList.remove('drag'); document.body.classList.remove('resizing'); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    el.addEventListener('dblclick', e => { if (!e.target.closest('button')) { st[key] = DEF[key]; apply(); } });
  }
  drag('splitL', 'dw', 1); drag('splitR', 'iw', -1);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-collapse]'); if (b) { st[b.dataset.collapse] = !st[b.dataset.collapse]; only(b.dataset.collapse); apply(); return; }
    const r = e.target.closest('#rail button[data-tab]');
    if (r) { if (!st.drawer) { st.drawer = true; only('drawer'); apply(); } else if (r.classList.contains('on') && r.dataset.was === '1') { st.drawer = false; apply(); } }
  }, true);
  // remember which rail tab was already active before this click, so re-clicking it collapses the panel
  document.addEventListener('pointerdown', e => { const r = e.target.closest('#rail button[data-tab]'); if (r) r.dataset.was = r.classList.contains('on') && st.drawer ? '1' : '0'; }, true);
  // Cmd+\ hides or shows both side panels
  document.addEventListener('keydown', e => { if (e.key === '\\' && (e.metaKey || e.ctrlKey)) { st.drawer = st.insp = !(st.drawer || st.insp); only('drawer'); apply(); } });
  window.openPanel = k => { if (!st[k]) { st[k] = true; only(k); apply(); } };
  narrow.addEventListener('change', () => { fold(); apply(); }); addEventListener('resize', () => { if (narrow.matches) apply(); });
  if (narrow.matches) fold();
  apply();
})();
