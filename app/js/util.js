/* ============ NovaOS utilities ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

const Store = {
  get(key, def) {
    try { const v = localStorage.getItem('nova.' + key); return v == null ? def : JSON.parse(v); }
    catch (e) { return def; }
  },
  set(key, val) {
    try { localStorage.setItem('nova.' + key, JSON.stringify(val)); } catch (e) { /* storage unavailable */ }
  }
};

function toast(title, text = '', ms = 4000) {
  const t = el('div', { class: 'toast panel' }, el('b', {}, title), text);
  $('#toasts').append(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = 0; setTimeout(() => t.remove(), 300); }, ms);
}

/* Context menu: items = [{label, icon, action, disabled} | '-'] */
function showContextMenu(x, y, items) {
  const m = $('#ctx-menu');
  m.innerHTML = '';
  for (const it of items) {
    if (it === '-') { m.append(el('div', { class: 'ctx-sep' })); continue; }
    m.append(el('div', {
      class: 'ctx-item' + (it.disabled ? ' disabled' : ''),
      onclick: (e) => { e.stopPropagation(); hideContextMenu(); it.action && it.action(); }
    }, el('span', { class: 'ci' }, it.icon || ''), it.label));
  }
  m.classList.remove('hidden');
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 4) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 4) + 'px';
}
function hideContextMenu() { $('#ctx-menu').classList.add('hidden'); }

function formatSize(n) {
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fileIcon(name, isDir) {
  if (isDir) return '📁';
  const ext = (name.split('.').pop() || '').toLowerCase();
  return ({ txt: '📄', md: '📝', log: '📄', png: '🖼️', jpg: '🖼️', jpeg: '🖼️', gif: '🖼️', bmp: '🖼️', webp: '🖼️', img: '🖼️', html: '🌐', htm: '🌐', js: '📜', json: '🧾', app: '🧩', lnk: '🔗', url: '🔗', desktop: '🔗',
    exe: '⚙️', msi: '📦', bat: '🖥️', cmd: '🖥️', zip: '🗜️', rar: '🗜️', '7z': '🗜️', iso: '💿', pdf: '📕', doc: '📘', docx: '📘', xls: '📗', xlsx: '📗', ppt: '📙', pptx: '📙',
    mp3: '🎵', wav: '🎵', mp4: '🎬', mkv: '🎬', avi: '🎬', dll: '🔧', sys: '🔧', inf: '🔧', ini: '⚙️' })[ext] || '📄';
}

/* Simple in-window dialogs (no browser alert/prompt) */
const Dialog = {
  prompt(title, label, value = '', type = 'text') {
    return new Promise(res => {
      const input = el('input', { type, value });
      let answered = false;
      const done = (v) => { if (answered) return; answered = true; res(v); WM.close(w.id); };
      const body = el('div', { class: 'dlg' }, el('div', {}, label), input,
        el('div', { class: 'row' },
          el('button', { class: 'btn primary', onclick: () => done(input.value) }, 'OK'),
          el('button', { class: 'btn outline', onclick: () => done(null) }, 'Cancel')));
      input.addEventListener('keydown', e => { if (e.key === 'Enter') done(input.value); if (e.key === 'Escape') done(null); });
      const w = WM.create({ title, icon: type === 'password' ? '🛡️' : '✏️', width: 420, height: 200, content: body, resizable: false, onClose: () => { if (!answered) { answered = true; res(null); } }, noTask: true });
      setTimeout(() => { input.focus(); input.select(); }, 50);
    });
  },
  confirm(title, text) {
    return new Promise(res => {
      let answered = false;
      const done = (v) => { if (answered) return; answered = true; res(v); WM.close(w.id); };
      const body = el('div', { class: 'dlg' }, el('div', {}, text),
        el('div', { class: 'row' },
          el('button', { class: 'btn primary', onclick: () => done(true) }, 'Yes'),
          el('button', { class: 'btn outline', onclick: () => done(false) }, 'No')));
      const w = WM.create({ title, icon: '❓', width: 380, height: 170, content: body, resizable: false, onClose: () => { if (!answered) res(false); }, noTask: true });
    });
  },
  alert(title, text) {
    const body = el('div', { class: 'dlg' }, el('div', {}, text),
      el('div', { class: 'row' }, el('button', { class: 'btn primary', onclick: () => WM.close(w.id) }, 'OK')));
    const w = WM.create({ title, icon: 'ℹ️', width: 380, height: 170, content: body, resizable: false, noTask: true });
  }
};
