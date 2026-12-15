/* ============ NovaOS shell: boot, lock, desktop, taskbar, start menu ============ */
const BOOT_TIME = Date.now();
const PINNED = ['explorer', 'browser', 'store', 'terminal', 'notepad', 'settings', 'control'];
const DESKTOP_SHORTCUTS = [
  { name: 'This PC', icon: '🖥️', open: () => launch('explorer', { path: '/' }) },
  { name: 'Documents', icon: '📂', open: () => launch('explorer', { path: '/Documents' }) },
  { name: 'Terminal', icon: '⌨️', open: () => launch('terminal') },
  { name: 'Nova Browser', icon: '🌐', open: () => launch('browser') },
  { name: 'NovaOS Store', icon: '🛍️', open: () => launch('store') },
  { name: 'Control Panel', icon: '🎛️', open: () => launch('control') },
  { name: 'Paint', icon: '🎨', open: () => launch('paint') },
  { name: 'Minesweeper', icon: '💣', open: () => launch('minesweeper') }
];

/* ---------- Power ---------- */
const Power = {
  lock() { closeFlyouts(); Lock.show(); },
  async shutdown() { await Power._end('Shutting down'); if (window.nova) window.nova.power('shutdown'); else { $('#shutdown-text').textContent = 'It is now safe to close this tab.'; $('#shutdown-screen .boot-spinner').remove(); } },
  async toDos() { await Power._end('Exiting to NovaDOS'); if (window.nova) window.nova.power('dos'); },
  async restart() { await Power._end('Restarting'); if (window.nova) window.nova.power('restart'); else location.reload(); },
  async _end(text) {
    closeFlyouts();
    for (const w of WM.list()) await WM.close(w.id);
    if (WM.list().length) { toast('Power', 'An app prevented the shutdown.'); throw new Error('cancelled'); }
    $('#shutdown-text').textContent = text;
    $('#shutdown-screen').classList.remove('hidden');
    await new Promise(r => setTimeout(r, 1500));
  }
};

/* ---------- Lock screen ---------- */
const Lock = {
  stage: 'clock',
  show() {
    this.stage = 'clock';
    const l = $('#lock');
    l.classList.remove('hidden', 'blurred');
    l.style.transform = ''; l.style.opacity = 1;
    $('#lock-login').classList.add('hidden');
    $('.lock-clock').classList.remove('hidden');
    $('#lock-hint').classList.remove('hidden');
  },
  toLogin() {
    if (this.stage !== 'clock') return;
    this.stage = 'login';
    $('#lock').classList.add('blurred');
    $('.lock-clock').classList.add('hidden');
    $('#lock-hint').classList.add('hidden');
    $('#lock-login').classList.remove('hidden');
    $('#lock-pass').value = '';
    $('#lock-pass').placeholder = Settings.data.pin ? 'PIN' : 'No PIN set, press Enter';
    setTimeout(() => $('#lock-pass').focus(), 50);
  },
  tryLogin() {
    if (Settings.data.pin && $('#lock-pass').value !== Settings.data.pin) {
      $('#lock-pass').value = ''; $('#lock-pass').placeholder = 'Wrong PIN, try again';
      return;
    }
    this.stage = 'open';
    const l = $('#lock');
    l.style.opacity = 0;
    setTimeout(() => l.classList.add('hidden'), 450);
    if (!Store.get('welcomed', false)) { Store.set('welcomed', true); setTimeout(() => toast('Welcome to NovaOS', 'Right-click the desktop or open Start to begin.', 6000), 600); }
  }
};
$('#lock').addEventListener('click', () => Lock.toLogin());
$('#lock-go').addEventListener('click', e => { e.stopPropagation(); Lock.tryLogin(); });
$('#lock-pass').addEventListener('keydown', e => { if (e.key === 'Enter') Lock.tryLogin(); });

/* ---------- Desktop icons ---------- */
function renderDesktop() {
  const box = $('#desktop-icons');
  box.innerHTML = '';
  const make = (name, icon, open, menu) => {
    const d = el('div', { class: 'dicon', title: name }, el('div', { class: 'ico' }, icon), el('div', { class: 'lbl' }, name));
    d.addEventListener('click', e => { e.stopPropagation(); $$('.dicon.selected').forEach(x => x.classList.remove('selected')); d.classList.add('selected'); });
    d.addEventListener('dblclick', open);
    d.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); d.click(); showContextMenu(e.clientX, e.clientY, menu || [{ label: 'Open', icon: '↗', action: open }]); });
    box.append(d);
  };
  for (const s of DESKTOP_SHORTCUTS) make(s.name, s.icon, s.open);
  if (window.nova && window.nova.info.isLive) make('Install NovaOS', '💿', () => launch('setup'));
  for (const it of VFS.list('/Desktop')) {
    const open = () => openFile(it.path);
    make(it.name, fileIcon(it.name, it.isDir), open, [
      { label: 'Open', icon: '↗', action: open },
      !it.isDir ? { label: 'Edit with Notepad', icon: '📝', action: () => launch('notepad', { path: it.path }) } : null,
      '-',
      { label: 'Rename', icon: '✏', action: async () => { const n = await Dialog.prompt('Rename', 'New name:', it.name); if (n) try { VFS.rename(it.path, n); } catch (e) { toast('Desktop', e.message); } } },
      { label: 'Delete', icon: '🗑', action: async () => { if (await Dialog.confirm('Delete', `Delete ${it.name}?`)) VFS.remove(it.path); } }
    ].filter(Boolean));
  }
}
VFS.onChange(renderDesktop);

$('#desktop').addEventListener('click', e => { if (e.target.closest('.win')) return; $$('.dicon.selected').forEach(x => x.classList.remove('selected')); });
$('#desktop').addEventListener('contextmenu', e => {
  if (e.target.closest('.win')) return;
  e.preventDefault();
  showContextMenu(e.clientX, e.clientY, [
    { label: Settings.data.showIcons ? 'Hide desktop icons' : 'Show desktop icons', icon: '👁', action: () => Settings.set('showIcons', !Settings.data.showIcons) },
    { label: 'Refresh', icon: '⟳', action: renderDesktop },
    '-',
    { label: 'New folder', icon: '📁', action: async () => { const n = await Dialog.prompt('New folder', 'Folder name:', VFS.uniqueName('/Desktop', 'New folder')); if (n) try { VFS.mkdir('/Desktop/' + n); } catch (er) { toast('Desktop', er.message); } } },
    { label: 'New text document', icon: '📄', action: async () => { const n = await Dialog.prompt('New text document', 'File name:', VFS.uniqueName('/Desktop', 'New text document.txt')); if (n) try { VFS.write('/Desktop/' + n, ''); } catch (er) { toast('Desktop', er.message); } } },
    '-',
    { label: 'Open in Terminal', icon: '⌨', action: () => launch('terminal', { cwd: '/Desktop' }) },
    { label: 'Next background', icon: '🖼', action: () => { const k = Object.keys(WALLPAPERS); Settings.set('wallpaper', k[(k.indexOf(Settings.data.wallpaper) + 1) % k.length]); } },
    { label: 'Personalize', icon: '🎨', action: () => launch('settings', { page: 'personal' }) },
    { label: 'Task Manager', icon: '📊', action: () => launch('taskmgr') }
  ]);
});

/* ---------- Taskbar ---------- */
function renderTaskbar() {
  const box = $('#tb-apps');
  box.innerHTML = '';
  const wins = WM.list().filter(w => !w.noTask);
  const ids = [...PINNED];
  for (const w of wins) if (w.app && !ids.includes(w.app)) ids.push(w.app);
  for (const id of ids) {
    const a = Apps[id];
    if (!a) continue;
    const mine = wins.filter(w => w.app === id);
    const active = mine.some(w => w.id === WM.active() && !w.minimized);
    const b = el('button', { class: 'tb-btn' + (mine.length ? ' running' : '') + (active ? ' active' : '') }, a.icon);
    b.addEventListener('click', () => {
      closeFlyouts();
      if (!mine.length) return launch(id);
      if (mine.length === 1) {
        const w = mine[0];
        if (w.id === WM.active() && !w.minimized) WM.minimize(w.id); else WM.focus(w.id);
        return;
      }
      // several windows: cycle through them
      const idx = mine.findIndex(w => w.id === WM.active());
      WM.focus(mine[(idx + 1) % mine.length].id);
    });
    b.addEventListener('contextmenu', e => {
      e.preventDefault();
      const items = mine.map(w => ({ label: w.title, icon: w.icon, action: () => WM.focus(w.id) }));
      if (items.length) items.push('-');
      items.push({ label: 'New window', icon: a.icon, action: () => launch(id) });
      if (mine.length) items.push({ label: mine.length > 1 ? 'Close all windows' : 'Close window', icon: '✕', action: () => mine.forEach(w => WM.close(w.id)) });
      const r = b.getBoundingClientRect();
      showContextMenu(r.left, r.top - 10 - (items.length * 32), items);
    });
    let tip;
    b.addEventListener('mouseenter', () => {
      const r = b.getBoundingClientRect();
      tip = el('div', { class: 'tb-preview panel' }, mine.length ? mine.map(w => w.title).join('\n') : a.name);
      tip.style.whiteSpace = 'pre';
      document.body.append(tip);
      tip.style.left = Math.max(4, r.left + r.width / 2 - tip.offsetWidth / 2) + 'px';
    });
    b.addEventListener('mouseleave', () => tip && tip.remove());
    b.addEventListener('mousedown', () => tip && tip.remove());
    box.append(b);
  }
  for (const w of ExtWins) {
    const b = el('button', { class: 'tb-btn ext running', title: w.title }, '🪟 ' + w.title);
    b.addEventListener('click', () => { closeFlyouts(); window.nova.extWindow('activate', w.id); });
    b.addEventListener('contextmenu', e => { e.preventDefault(); const r = b.getBoundingClientRect(); showContextMenu(r.left, r.top - 80, [
      { label: 'Show', icon: '↗', action: () => window.nova.extWindow('activate', w.id) },
      { label: 'Minimize', icon: '—', action: () => window.nova.extWindow('minimize', w.id) },
      { label: 'Close window', icon: '✕', action: () => window.nova.extWindow('close', w.id) }]); });
    box.append(b);
  }
}
WM.onChange(renderTaskbar);
/* Windows programs (Wine) that are open get taskbar buttons too (NovaOS ISO only) */
var ExtWins = [];
if (window.nova && window.nova.info.isSession) {
  setInterval(async () => {
    const list = await window.nova.extWindows();
    if (JSON.stringify(list) !== JSON.stringify(ExtWins)) { ExtWins = list; renderTaskbar(); }
  }, 2000);
}

function updateClock() {
  const d = new Date(), h24 = Settings.data.use24h;
  const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !h24 });
  $('#tb-time').textContent = t;
  $('#tb-date').textContent = d.toLocaleDateString();
  $('#lock-time').textContent = t;
  $('#lock-date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}
setInterval(updateClock, 1000);

/* ---------- Flyouts ---------- */
function closeFlyouts(except) {
  for (const id of ['#start-menu', '#calendar-flyout', '#quick-flyout']) if (id !== except) $(id).classList.add('hidden');
  hideContextMenu();
}
function toggleFlyout(id, render) {
  const f = $(id), was = f.classList.contains('hidden');
  closeFlyouts(id);
  if (was) { if (render) render(); f.classList.remove('hidden'); } else f.classList.add('hidden');
}

/* Start menu */
function renderStart(filter = '') {
  const grid = $('#start-apps'), recent = $('#start-recent');
  grid.innerHTML = ''; recent.innerHTML = '';
  const q = filter.trim().toLowerCase();
  const apps = Object.values(Apps).filter(a => !a.hidden && (!q || a.name.toLowerCase().includes(q) || a.id.includes(q)));
  renderStartPrograms(q);
  for (const a of apps) grid.append(el('div', { class: 'start-app', onclick: () => { closeFlyouts(); launch(a.id); } }, el('div', { class: 'ico' }, a.icon), a.name));
  if (q && /^[0-9+\-*/(). ]+$/.test(q) && /[+\-*/]/.test(q)) {
    try { const v = Function('"use strict";return (' + q + ')')(); grid.prepend(el('div', { class: 'start-app', onclick: () => launch('calculator') }, el('div', { class: 'ico' }, '🧮'), '= ' + v)); } catch (e) {}
  }
  let files;
  if (q) {
    files = [];
    const walk = p => { for (const it of VFS.list(p)) { if (it.name.toLowerCase().includes(q)) files.push(it.path); if (it.isDir && files.length < 8) walk(it.path); } };
    walk('/');
    files = files.slice(0, 6);
    $('#start-recent-title').textContent = 'Files';
  } else {
    files = Store.get('recent', []).filter(p => VFS.exists(p));
    $('#start-recent-title').textContent = 'Recent files';
  }
  for (const p of files) recent.append(el('div', { class: 'recent-item', onclick: () => { closeFlyouts(); openFile(p); } },
    el('span', { style: { fontSize: '22px' } }, fileIcon(p, VFS.isDir(p))), el('div', {}, VFS.basename(p), el('small', {}, VFS.display(VFS.parent(p))))));
  if (!files.length) recent.append(el('div', { style: { color: 'var(--fg2)', padding: '8px' } }, q ? 'No files found' : 'Files you open will show up here.'));
}
$('#tb-start').addEventListener('click', e => { e.stopPropagation(); toggleFlyout('#start-menu', () => { $('#start-search').value = ''; renderStart(); setTimeout(() => $('#start-search').focus(), 30); }); });
$('#tb-search').addEventListener('click', e => { e.stopPropagation(); $('#tb-start').click(); });
$('#start-search').addEventListener('input', e => renderStart(e.target.value));
$('#start-search').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const first = $('#start-apps .start-app') || $('#start-recent .recent-item'); if (first) first.click(); }
  if (e.key === 'Escape') closeFlyouts();
});
$$('#start-menu [data-power]').forEach(b => b.addEventListener('click', () => { const a = b.dataset.power; closeFlyouts(); Promise.resolve().then(() => Power[a]()).catch(() => {}); }));
$('#start-menu .start-user').addEventListener('click', () => { closeFlyouts(); launch('settings', { page: 'accounts' }); });

function renderStartPrograms(q) {
  const lbox = $('#start-linux'), ltitle = $('#start-linux-title');
  const lapps = Programs.linux().filter(p => !q || p.name.toLowerCase().includes(q));
  lbox.innerHTML = '';
  lbox.classList.toggle('hidden', !lapps.length); ltitle.classList.toggle('hidden', !lapps.length);
  for (const p of lapps) lbox.append(el('div', { class: 'start-prog', title: p.name + (p.comment ? ' - ' + p.comment : ''), onclick: () => { closeFlyouts(); Programs.launch(p); } },
    p.icon ? el('img', { src: p.icon, alt: '' }) : '🐧', p.name));
  const box = $('#start-programs'), title = $('#start-prog-title');
  const progs = Programs.list().filter(p => !q || p.name.toLowerCase().includes(q));
  box.innerHTML = '';
  const show = !!window.nova && (progs.length > 0 || (!q && !(window.nova.info.isSession && Programs.linux().length)));
  box.classList.toggle('hidden', !show); title.classList.toggle('hidden', !show);
  if (!show) return;
  if (!progs.length) box.append(el('div', { class: 'start-prog', style: { color: 'var(--fg2)' }, onclick: () => { closeFlyouts(); launch('installer'); } }, 'No programs yet. Install one…'));
  for (const p of progs) box.append(el('div', { class: 'start-prog', title: p.name + (p.group ? '  (' + p.group + ')' : ''), onclick: () => { closeFlyouts(); Programs.launch(p); } }, '🪟', p.name));
}

/* Calendar */
let calMonth = new Date();
function renderCalendar() {
  const f = $('#calendar-flyout'), now = new Date();
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const first = new Date(y, m, 1), startDow = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), prevDays = new Date(y, m, 0).getDate();
  const grid = el('div', { class: 'cal-grid' }, ...['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => el('div', { class: 'dow' }, d)));
  for (let i = 0; i < 42; i++) {
    const n = i - startDow + 1;
    let txt = n, cls = '';
    if (n < 1) { txt = prevDays + n; cls = 'other'; } else if (n > days) { txt = n - days; cls = 'other'; }
    else if (y === now.getFullYear() && m === now.getMonth() && n === now.getDate()) cls = 'today';
    grid.append(el('div', { class: cls }, txt));
  }
  f.innerHTML = '';
  f.append(el('div', { class: 'cal-big' }, now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })),
    el('div', { class: 'cal-head' }, calMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      el('div', {}, el('button', { onclick: e => { e.stopPropagation(); calMonth = new Date(y, m - 1, 1); renderCalendar(); } }, '▲'), el('button', { onclick: e => { e.stopPropagation(); calMonth = new Date(y, m + 1, 1); renderCalendar(); } }, '▼'))),
    grid);
}
$('#tb-clock').addEventListener('click', e => { e.stopPropagation(); calMonth = new Date(); toggleFlyout('#calendar-flyout', renderCalendar); });

/* Quick settings */
$('#tb-quick').addEventListener('click', e => { e.stopPropagation(); toggleFlyout('#quick-flyout', () => { $('[data-qs=theme]').classList.toggle('on', Settings.data.theme === 'dark'); }); });
$$('.qs-tile').forEach(t => t.addEventListener('click', e => {
  e.stopPropagation();
  t.classList.toggle('on');
  if (t.dataset.qs === 'theme') Settings.set('theme', t.classList.contains('on') ? 'dark' : 'light');
  if (t.dataset.qs === 'night') $('#night-overlay').style.display = t.classList.contains('on') ? 'block' : 'none';
}));
$('#qs-network').addEventListener('click', () => { closeFlyouts(); launch('network'); });
$('#qs-control').addEventListener('click', () => { closeFlyouts(); launch('control'); });
$('#qs-bright').addEventListener('input', e => { $('#bright-overlay').style.opacity = (100 - e.target.value) / 100 * 0.7; });
$('#qs-volume').addEventListener('input', e => { if (window.nova) window.nova.volume(+e.target.value); });
for (const id of ['#start-menu', '#calendar-flyout', '#quick-flyout', '#ctx-menu']) $(id).addEventListener('click', e => e.stopPropagation());
document.addEventListener('click', () => closeFlyouts());
document.addEventListener('pointerdown', e => { if (!e.target.closest('#ctx-menu')) hideContextMenu(); });

$('#tb-showdesk').addEventListener('click', () => WM.minimizeAll());
$('#tb-widgets').addEventListener('click', e => { e.stopPropagation(); WM.minimizeAll(); });

/* ---------- Keyboard shortcuts ---------- */
document.addEventListener('keydown', e => {
  if (Lock.stage === 'clock' && !$('#lock').classList.contains('hidden')) { Lock.toLogin(); return; }
  if (Lock.stage !== 'open') return;
  const k = e.key.toLowerCase();
  if ((e.key === 'Meta' || (e.ctrlKey && e.key === 'Escape'))) { e.preventDefault(); $('#tb-start').click(); }
  else if (e.ctrlKey && e.altKey && k === 't') { e.preventDefault(); launch('terminal'); }
  else if (e.ctrlKey && e.shiftKey && e.key === 'Escape') { e.preventDefault(); launch('taskmgr'); }
  else if (e.altKey && e.key === 'F4') { e.preventDefault(); closeActive(); }
  else if (e.ctrlKey && e.altKey && k === 'e') { e.preventDefault(); launch('explorer'); }
  else if (e.ctrlKey && e.altKey && k === 'd') { e.preventDefault(); WM.minimizeAll(); }
  else if (e.ctrlKey && e.altKey && k === 'l') { e.preventDefault(); Power.lock(); }
  else if (e.key === 'Escape') closeFlyouts();
});
function closeActive() { const a = WM.active(); if (a) WM.close(a); else Power.shutdown().catch(() => {}); }
if (window.nova && window.nova.onCloseActive) window.nova.onCloseActive(closeActive);

/* ---------- Boot ---------- */
const SAFE_MODE = new URLSearchParams(location.search).has('safe');
if (Apps.setup) Apps.setup.hidden = !(window.nova && window.nova.info.isLive);
if (window.nova && window.nova.info.isSession) $('#power-dos').classList.remove('hidden');
if (window.nova) { Programs.refresh(); setInterval(() => Programs.refresh(), 60000); }
Security.boot();
BrowserHub.boot();
if (window.nova && window.nova.onUpdateAvailable) window.nova.onUpdateAvailable(u => {
  if (Store.get('upd.notified') === u.version) return;
  Store.set('upd.notified', u.version);
  toast('🔷 NovaOS ' + u.version + ' is available', (u.notes || 'A new version of NovaOS is ready.').slice(0, 140) + '  Open NovaOS Update to install it.', 12000);
});
function updateShield(a) {
  const b = $('#tb-shield');
  if (!window.nova) { b.title = 'Security Center (limited in the browser version)'; return; }
  const gaps = a ? a.checks.filter(c => !c.ok && c.level !== 'info') : [];
  const high = gaps.some(c => c.level === 'high');
  b.classList.toggle('gap', gaps.length > 0); b.classList.toggle('danger', high);
  b.title = a ? (gaps.length ? `Security: ${gaps.length} gap(s), score ${a.score}%` : `Security: protected (${a.score}%)`) : 'Security Center';
}
updateShield(Security.audit());
Security.onAudit(updateShield);
$('#tb-shield').addEventListener('click', e => { e.stopPropagation(); closeFlyouts(); launch('security'); });
if (window.nova && window.nova.info.isSession && window.nova.sys) window.nova.sys('keyboard-set', Store.get('kb.layouts', 'us,ara'));
Settings.apply();
if (SAFE_MODE) { document.body.classList.add('noanim'); $('#desktop').style.backgroundImage = 'none'; $('#desktop').style.background = '#000'; setTimeout(() => toast('Safe mode', 'NovaOS started with basic graphics. Restart to return to normal mode.', 8000), 2500); }
renderDesktop();
renderTaskbar();
updateClock();
setTimeout(() => {
  $('#boot').style.opacity = 0;
  $('#boot').style.pointerEvents = 'none';
  Lock.show();
  setTimeout(() => $('#boot').remove(), 600);
}, new URLSearchParams(location.search).has('fast') ? 10 : 1800);
