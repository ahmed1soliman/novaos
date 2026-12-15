/* ============ NovaOS window manager ============ */
const Apps = {};   // registry: id -> { name, icon, launch(args), single }
function registerApp(id, def) { Apps[id] = Object.assign({ id }, def); }
function launch(id, args) {
  const a = Apps[id];
  if (!a) { toast('Cannot open', 'App "' + id + '" is not installed'); return; }
  if (a.single) {
    const ex = WM.list().find(w => w.app === id);
    if (ex) { WM.focus(ex.id); return ex; }
  }
  try { return a.launch(args || {}); }
  catch (e) { console.error(e); toast(a.name + ' crashed', e.message); }
}

const WM = (() => {
  const wins = new Map();
  let zTop = 10, nextId = 1, activeId = null;
  const listeners = [];
  const changed = () => listeners.forEach(f => f());
  const area = () => ({ w: innerWidth, h: innerHeight - parseInt(getComputedStyle(document.documentElement).getPropertyValue('--taskbar-h')) });

  function create(o) {
    const id = 'w' + nextId++;
    const a = area();
    const width = Math.min(o.width || 720, a.w - 20), height = Math.min(o.height || 480, a.h - 20);
    const cascade = (wins.size % 8) * 28;
    const x = o.x != null ? o.x : Math.max(10, (a.w - width) / 2 - 100 + cascade);
    const y = o.y != null ? o.y : Math.max(10, (a.h - height) / 2 - 60 + cascade);

    const titleEl = el('div', { class: 'win-title' }, o.title || 'Window');
    const iconEl = el('div', { class: 'win-icon' }, o.icon || '🗔');
    const btnMin = el('button', { title: 'Minimize' }, '—');
    const btnMax = el('button', { title: 'Maximize' }, '☐');
    const btnClose = el('button', { class: 'close', title: 'Close' }, '✕');
    const titlebar = el('div', { class: 'win-titlebar' }, iconEl, titleEl, el('div', { class: 'win-controls' }, btnMin, o.resizable === false ? null : btnMax, btnClose));
    const body = el('div', { class: 'win-body' });
    if (o.content) body.append(o.content);
    const node = el('div', { class: 'win', 'data-id': id }, titlebar, body);
    Object.assign(node.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });

    const w = {
      id, el: node, body, app: o.app || null, title: o.title || 'Window', icon: o.icon || '🗔',
      minimized: false, maximized: false, prev: null, onClose: o.onClose, beforeClose: o.beforeClose, noTask: !!o.noTask,
      setTitle(t) { w.title = t; titleEl.textContent = t; changed(); },
      close() { close(id); }
    };
    wins.set(id, w);

    if (o.resizable !== false) {
      for (const dir of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
        const h = el('div', { class: 'win-resize ' + dir });
        h.addEventListener('pointerdown', e => startResize(e, w, dir, o.minWidth || 260, o.minHeight || 160));
        node.append(h);
      }
      titlebar.addEventListener('dblclick', e => { if (!e.target.closest('button')) toggleMax(id); });
    }
    btnMin.onclick = (e) => { e.stopPropagation(); minimize(id); };
    btnMax.onclick = (e) => { e.stopPropagation(); toggleMax(id); };
    btnClose.onclick = (e) => { e.stopPropagation(); close(id); };
    titlebar.addEventListener('pointerdown', e => { if (!e.target.closest('button')) startDrag(e, w, o.resizable !== false); });
    iconEl.addEventListener('contextmenu', e => { e.preventDefault(); windowMenu(w, e.clientX, e.clientY); });
    titlebar.addEventListener('contextmenu', e => { e.preventDefault(); windowMenu(w, e.clientX, e.clientY); });
    node.addEventListener('pointerdown', () => focus(id), true);

    $('#windows').append(node);
    focus(id);
    if (o.maximized) toggleMax(id);
    changed();
    return w;
  }

  function windowMenu(w, x, y) {
    showContextMenu(x, y, [
      { label: w.maximized ? 'Restore' : 'Maximize', icon: '☐', action: () => toggleMax(w.id) },
      { label: 'Minimize', icon: '—', action: () => minimize(w.id) },
      '-',
      { label: 'Close', icon: '✕', action: () => close(w.id) }
    ]);
  }

  function focus(id) {
    const w = wins.get(id);
    if (!w) return;
    if (w.minimized) { w.minimized = false; w.el.style.display = ''; w.el.classList.remove('minimizing'); }
    w.el.style.zIndex = ++zTop;
    activeId = id;
    for (const o of wins.values()) o.el.classList.toggle('inactive', o.id !== id);
    changed();
  }
  function minimize(id) {
    const w = wins.get(id);
    if (!w) return;
    w.el.classList.add('minimizing');
    setTimeout(() => { if (w.el.classList.contains('minimizing')) w.el.style.display = 'none'; }, 200);
    w.minimized = true;
    if (activeId === id) activeId = topVisible();
    changed();
  }
  function topVisible() {
    let best = null, z = -1;
    for (const w of wins.values()) if (!w.minimized && +w.el.style.zIndex > z) { z = +w.el.style.zIndex; best = w.id; }
    if (best) wins.get(best).el.classList.remove('inactive');
    return best;
  }
  function toggleMax(id) {
    const w = wins.get(id);
    if (!w) return;
    if (w.maximized) {
      w.maximized = false; w.el.classList.remove('maximized');
      if (w.prev) Object.assign(w.el.style, w.prev);
    } else {
      w.prev = w.prev && w.snapped ? w.prev : { left: w.el.style.left, top: w.el.style.top, width: w.el.style.width, height: w.el.style.height };
      w.maximized = true; w.el.classList.add('maximized');
      Object.assign(w.el.style, { left: '0px', top: '0px', width: '100%', height: '100%' });
    }
    w.snapped = false;
    changed();
  }
  async function close(id) {
    const w = wins.get(id);
    if (!w) return;
    if (w.beforeClose) { const ok = await w.beforeClose(); if (ok === false) return; }
    w.el.classList.add('closing');
    wins.delete(id);
    setTimeout(() => w.el.remove(), 120);
    if (activeId === id) activeId = topVisible();
    if (w.onClose) try { w.onClose(); } catch (e) { console.error(e); }
    changed();
  }

  function shield(cursor) { const s = el('div', { class: 'drag-shield' }); s.style.cursor = cursor; document.body.append(s); return s; }

  function startDrag(e, w, canSnap) {
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY;
    let ox = w.el.offsetLeft, oy = w.el.offsetTop, moved = false, snap = null;
    const sh = shield('default');
    const prev = $('#snap-preview');
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      if (!moved) {
        moved = true;
        if (w.maximized || w.snapped) {   // restore under the cursor
          const p = w.prev || { width: '720px', height: '480px' };
          const pw = parseInt(p.width) || 720;
          w.maximized = false; w.snapped = false; w.el.classList.remove('maximized');
          w.el.style.width = p.width; w.el.style.height = p.height;
          ox = Math.max(0, sx - pw * (sx / innerWidth)); oy = 0;
          changed();
        }
      }
      const a = area();
      w.el.style.left = (ox + ev.clientX - sx) + 'px';
      w.el.style.top = Math.max(0, Math.min(a.h - 34, oy + ev.clientY - sy)) + 'px';
      snap = null;
      if (canSnap) {
        if (ev.clientY <= 2) snap = { left: 0, top: 0, width: a.w, height: a.h, max: true };
        else if (ev.clientX <= 2) snap = { left: 0, top: 0, width: a.w / 2, height: a.h };
        else if (ev.clientX >= innerWidth - 3) snap = { left: a.w / 2, top: 0, width: a.w / 2, height: a.h };
      }
      if (snap) { prev.classList.remove('hidden'); Object.assign(prev.style, { left: snap.left + 6 + 'px', top: snap.top + 6 + 'px', width: snap.width - 12 + 'px', height: snap.height - 12 + 'px' }); }
      else prev.classList.add('hidden');
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); sh.remove();
      prev.classList.add('hidden');
      if (snap) {
        if (snap.max) { w.prev = null; toggleMax(w.id); }
        else {
          w.prev = { left: w.el.style.left, top: '40px', width: w.el.style.width, height: w.el.style.height };
          Object.assign(w.el.style, { left: snap.left + 'px', top: '0px', width: snap.width + 'px', height: snap.height + 'px' });
          w.snapped = true;
        }
      }
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }

  function startResize(e, w, dir, minW, minH) {
    if (w.maximized) return;
    e.stopPropagation(); e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    const r = { l: w.el.offsetLeft, t: w.el.offsetTop, w: w.el.offsetWidth, h: w.el.offsetHeight };
    const sh = shield(getComputedStyle(e.target).cursor);
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      let { l, t, w: W, h: H } = r;
      if (dir.includes('e')) W = Math.max(minW, r.w + dx);
      if (dir.includes('s')) H = Math.max(minH, r.h + dy);
      if (dir.includes('w')) { W = Math.max(minW, r.w - dx); l = r.l + r.w - W; }
      if (dir.includes('n')) { H = Math.max(minH, r.h - dy); t = Math.max(0, r.t + r.h - H); }
      Object.assign(w.el.style, { left: l + 'px', top: t + 'px', width: W + 'px', height: H + 'px' });
      w.snapped = false;
      w.el.dispatchEvent(new Event('winresize'));
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); sh.remove(); w.el.dispatchEvent(new Event('winresize')); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }

  function minimizeAll() {
    const vis = [...wins.values()].filter(w => !w.minimized);
    if (vis.length) { WM._restoreList = vis.map(w => w.id); vis.forEach(w => minimize(w.id)); }
    else if (WM._restoreList) { WM._restoreList.forEach(id => wins.has(id) && focus(id)); WM._restoreList = null; }
  }

  return {
    create, focus, minimize, toggleMax, close, minimizeAll,
    get: id => wins.get(id),
    list: () => [...wins.values()],
    active: () => activeId,
    onChange: f => listeners.push(f)
  };
})();
