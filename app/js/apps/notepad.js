/* ============ File picker (Open / Save As) ============ */
function FilePicker(mode, defaultName = '', startDir = '/Documents') {
  return new Promise(res => {
    let cwd = VFS.isDir(startDir) ? startDir : '/Documents', done = false;
    const listBox = el('div', { class: 'ex-main list', style: { border: '1px solid var(--border)', borderRadius: '5px', minHeight: '0' } });
    const pathLbl = el('div', { style: { color: 'var(--fg2)' } });
    const nameIn = el('input', { type: 'text', value: defaultName, style: { flex: '1' } });
    const finish = (v) => { done = true; WM.close(w.id); res(v); };
    const ok = () => {
      const n = nameIn.value.trim();
      if (!n) return;
      const p = VFS.join(cwd, n);
      if (mode === 'open' && !VFS.exists(p)) return toast('Open', 'File not found');
      finish(p);
    };
    function render() {
      pathLbl.textContent = VFS.display(cwd);
      listBox.innerHTML = '';
      if (cwd !== '/') listBox.append(el('div', { class: 'ex-item', ondblclick: () => { cwd = VFS.parent(cwd); render(); } }, el('div', { class: 'ico' }, '⤴'), el('div', { class: 'lbl' }, '..')));
      for (const it of VFS.list(cwd)) {
        listBox.append(el('div', {
          class: 'ex-item',
          onclick: () => { if (!it.isDir) nameIn.value = it.name; },
          ondblclick: () => { if (it.isDir) { cwd = it.path; render(); } else { nameIn.value = it.name; ok(); } }
        }, el('div', { class: 'ico' }, fileIcon(it.name, it.isDir)), el('div', { class: 'lbl' }, it.name)));
      }
    }
    nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    const body = el('div', { class: 'dlg' }, pathLbl, listBox,
      el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, 'File name:', nameIn),
      el('div', { class: 'row', style: { marginTop: '0' } },
        el('button', { class: 'btn primary', onclick: ok }, mode === 'open' ? 'Open' : 'Save'),
        el('button', { class: 'btn outline', onclick: () => finish(null) }, 'Cancel')));
    listBox.style.flex = '1';
    const w = WM.create({ title: mode === 'open' ? 'Open' : 'Save As', icon: mode === 'open' ? '📂' : '💾', width: 520, height: 420, content: body, noTask: true, onClose: () => { if (!done) res(null); } });
    render();
  });
}

/* ============ Notepad ============ */
registerApp('notepad', {
  name: 'Notepad', icon: '📝',
  launch(args) {
    let path = args.path || null, dirty = false;
    const ta = el('textarea', { class: 'np-text', spellcheck: 'false' });
    const status = el('div', { class: 'statusbar' });
    let wrap = true, fontSize = 14;

    const menu = (label, items) => el('div', { onclick: e => { const r = e.currentTarget.getBoundingClientRect(); e.stopPropagation(); showContextMenu(r.left, r.bottom, items); } }, label);
    const bar = el('div', { class: 'menu-bar' },
      menu('File', [
        { label: 'New', icon: '📄', action: () => launch('notepad') },
        { label: 'Open…', icon: '📂', action: open },
        { label: 'Save', icon: '💾', action: save },
        { label: 'Save as…', icon: '💾', action: saveAs },
        '-', { label: 'Exit', icon: '✕', action: () => win.close() }
      ]),
      menu('Edit', [
        { label: 'Select all', icon: '▣', action: () => { ta.focus(); ta.select(); } },
        { label: 'Insert time/date', icon: '🕒', action: () => insert(new Date().toLocaleString()) },
        { label: 'Find…', icon: '🔍', action: find }
      ]),
      menu('View', [
        { label: (wrap ? '✓ ' : '') + 'Word wrap', action: () => { wrap = !wrap; ta.style.whiteSpace = wrap ? 'pre-wrap' : 'pre'; ta.style.overflowX = wrap ? 'hidden' : 'auto'; } },
        { label: 'Zoom in', icon: '+', action: () => { fontSize += 2; ta.style.fontSize = fontSize + 'px'; } },
        { label: 'Zoom out', icon: '−', action: () => { fontSize = Math.max(8, fontSize - 2); ta.style.fontSize = fontSize + 'px'; } }
      ])
    );
    const root = el('div', { class: 'app-fill' }, bar, ta, status);
    const win = WM.create({
      app: 'notepad', title: 'Untitled - Notepad', icon: '📝', width: 680, height: 460, content: root,
      beforeClose: async () => !dirty || await Dialog.confirm('Notepad', 'Close without saving changes?')
    });

    if (path) { try { ta.value = VFS.read(path); } catch (e) { toast('Notepad', e.message); path = null; } }
    const title = () => win.setTitle((dirty ? '*' : '') + (path ? VFS.basename(path) : 'Untitled') + ' - Notepad');
    const updStatus = () => {
      const before = ta.value.slice(0, ta.selectionStart).split('\n');
      status.innerHTML = '';
      status.append(el('span', {}, `Ln ${before.length}, Col ${before[before.length - 1].length + 1}`), el('span', {}, `${ta.value.length} characters`), el('span', {}, 'UTF-8'), el('span', {}, path ? VFS.display(path) : ''));
    };
    ta.addEventListener('input', () => { if (!dirty) { dirty = true; title(); } updStatus(); });
    ta.addEventListener('keyup', updStatus); ta.addEventListener('click', updStatus);
    ta.addEventListener('keydown', e => {
      if (e.ctrlKey && e.key === 's') { e.preventDefault(); save(); }
      if (e.ctrlKey && e.key === 'o') { e.preventDefault(); open(); }
      if (e.ctrlKey && e.key === 'f') { e.preventDefault(); find(); }
      if (e.key === 'Tab') { e.preventDefault(); insert('\t'); }
    });
    function insert(t) {
      const s = ta.selectionStart;
      ta.setRangeText(t, s, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input'));
    }
    async function open() {
      const p = await FilePicker('open', '', path ? VFS.parent(path) : '/Documents');
      if (p) launch('notepad', { path: p });
    }
    function save() {
      if (!path) return saveAs();
      try { VFS.write(path, ta.value); dirty = false; title(); updStatus(); addRecent(path); }
      catch (e) { toast('Notepad', e.message); }
    }
    async function saveAs() {
      const p = await FilePicker('save', path ? VFS.basename(path) : 'Untitled.txt', path ? VFS.parent(path) : '/Documents');
      if (!p) return;
      if (VFS.exists(p) && p !== path && !(await Dialog.confirm('Save As', VFS.basename(p) + ' already exists. Replace it?'))) return;
      path = p; save();
    }
    async function find() {
      const q = await Dialog.prompt('Find', 'Find what:', ta.value.slice(ta.selectionStart, ta.selectionEnd));
      if (!q) return;
      let i = ta.value.indexOf(q, ta.selectionEnd);
      if (i < 0) i = ta.value.indexOf(q);
      if (i < 0) return toast('Notepad', `Cannot find "${q}"`);
      ta.focus(); ta.setSelectionRange(i, i + q.length);
    }
    title(); updStatus();
    setTimeout(() => ta.focus(), 50);
    return win;
  }
});
