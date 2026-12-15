/* ============ File Explorer ============ */
const SysClipboard = { op: null, path: null };

const EXT_TEXT = /^(txt|md|log|ini|cfg|conf|json|js|css|csv|xml|ya?ml|sh|py|c|h|cpp|cs|java|reg|inf|nfo)$/;
const EXT_IMAGE = /^(img|png|jpe?g|gif|bmp|webp|svg|ico)$/;
const EXT_PROGRAM = /^(exe|msi|com|bat|cmd|lnk|url|appref-ms|desktop|deb|appimage)$/;
const extOf = (p) => (VFS.basename(p).includes('.') ? VFS.basename(p).split('.').pop() : '').toLowerCase();

function openFile(path) {
  if (VFS.isDir(path)) return launch('explorer', { path });
  const ext = extOf(path);
  if (ext === 'app') { const id = VFS.read(path).trim(); return launch(id); }
  if (EXT_PROGRAM.test(ext)) return runProgramFile(path);
  addRecent(path);
  if (EXT_IMAGE.test(ext)) return launch('paint', { path });
  if (ext === 'html' || ext === 'htm') return launch('browser', { path });
  if (EXT_TEXT.test(ext) || !ext || !VFS.isReal) return launch('notepad', { path });
  // other types (pdf, docx, xlsx, mp4 ...): hand over to the host system
  window.nova.openFile(VFS.realPath(path)).then(r => { if (!r.ok) { toast('Open', r.error || 'No program for this file'); } });
}

/* .exe / .msi / shortcuts -> App Installer (asks first) ; shortcuts run directly */
function runProgramFile(path) {
  const ext = extOf(path);
  if (!window.nova) {
    return Dialog.alert('Windows programs', 'Windows programs (.exe / .msi) cannot run in the browser version of NovaOS. Start NovaOS with "Start NovaOS.bat" on Windows, or boot the NovaOS ISO.');
  }
  if (ext === 'deb') return launch('store', { deb: path });
  if (/^(lnk|url|appref-ms|desktop|appimage)$/.test(ext)) {
    return window.nova.openFile(VFS.realPath(path)).then(r => { if (!r.ok) toast('Run', r.error); });
  }
  launch('installer', { path });
}
function addRecent(path) {
  const r = Store.get('recent', []).filter(p => p !== path);
  r.unshift(path);
  Store.set('recent', r.slice(0, 6));
}

registerApp('explorer', {
  name: 'File Explorer', icon: '📁',
  launch(args) {
    let cwd = VFS.norm(args.path || '/Documents');
    const back = [], fwd = [];
    let view = Store.get('ex.view', 'icons'), selected = new Set();

    const addr = el('input', { class: 'ex-addr' });
    const search = el('input', { placeholder: 'Search', style: { width: '120px', flexShrink: '1', minWidth: '60px' } });
    const main = el('div', { class: 'ex-main' });
    const side = el('div', { class: 'ex-side' });
    const status = el('div', { class: 'statusbar' });
    const btn = (label, title, fn) => el('button', { title, onclick: fn }, label);

    const bar = el('div', { class: 'toolbar', style: { flexWrap: 'nowrap', overflow: 'hidden' } },
      btn('←', 'Back', () => { if (back.length) { fwd.push(cwd); go(back.pop(), true); } }),
      btn('→', 'Forward', () => { if (fwd.length) { back.push(cwd); go(fwd.pop(), true); } }),
      btn('↑', 'Up', () => go(VFS.parent(cwd))),
      btn('⟳', 'Refresh', () => render()),
      addr, search,
      btn('📁+', 'New folder', newFolder),
      btn('📄+', 'New text file', newFile),
      btn('✂', 'Cut', () => clip('cut')),
      btn('⧉', 'Copy', () => clip('copy')),
      btn('📋', 'Paste', paste),
      btn('✏', 'Rename', () => renameSel()),
      btn('🗑', 'Delete', delSel),
      btn('☰', 'Toggle view', () => { view = view === 'icons' ? 'list' : 'icons'; Store.set('ex.view', view); render(); })
    );
    const root = el('div', { class: 'app-fill' }, bar, el('div', { class: 'ex-body' }, side, main), status);
    const win = WM.create({ app: 'explorer', title: 'File Explorer', icon: '📁', width: 860, height: 520, content: root });

    addr.addEventListener('keydown', e => { if (e.key === 'Enter') go(addr.value); });
    search.addEventListener('input', render);

    function go(p, fromHistory) {
      p = VFS.norm(p);
      if (!VFS.isDir(p)) { toast('Explorer', 'Folder not found: ' + VFS.display(p)); addr.value = VFS.display(cwd); return; }
      if (!fromHistory && p !== cwd) { back.push(cwd); fwd.length = 0; }
      cwd = p; selected.clear(); search.value = '';
      render();
    }

    function renderSide() {
      side.innerHTML = '';
      const places = [['🏠', 'Home', '/'], ['🗔', 'Desktop', '/Desktop'], ['📄', 'Documents', '/Documents'], ['🖼️', 'Pictures', '/Pictures'], ['⬇️', 'Downloads', '/Downloads'], ['🎵', 'Music', '/Music'], ['🖥️', 'This PC', '/:']];
      for (const [ic, name, p] of places) {
        if (VFS.isReal && p !== '/' && p !== '/:' && !VFS.isDir(p)) continue;
        side.append(el('div', { class: cwd === p ? 'on' : '', onclick: () => go(p) }, ic + '  ' + name));
      }
      for (const d of VFS.list('/:')) {
        side.append(el('div', { class: cwd === VFS.norm(d.path) ? 'on' : '', style: { paddingLeft: '22px' }, onclick: () => go(d.path) }, '💽  ' + d.name));
      }
    }

    function render() {
      renderSide();
      addr.value = VFS.display(cwd);
      win.setTitle(cwd === '/:' ? 'This PC' : (VFS.basename(cwd) || VFS.display(cwd)));
      main.className = 'ex-main' + (view === 'list' ? ' list' : '');
      main.innerHTML = '';
      let items;
      try { items = VFS.list(cwd); } catch (e) { go('/'); return; }
      const q = search.value.trim().toLowerCase();
      if (q) items = items.filter(i => i.name.toLowerCase().includes(q));
      for (const it of items) {
        const node = el('div', { class: 'ex-item' + (selected.has(it.path) ? ' selected' : ''), title: it.name },
          el('div', { class: 'ico' }, it.isDrive ? '💽' : fileIcon(it.name, it.isDir)),
          el('div', { class: 'lbl' }, it.name),
          view === 'list' ? el('div', { class: 'meta' }, formatDate(it.mtime)) : null,
          view === 'list' ? el('div', { class: 'meta', style: { width: '80px' } }, it.isDir ? 'Folder' : formatSize(it.size)) : null);
        node.addEventListener('click', e => {
          e.stopPropagation();
          if (!e.ctrlKey) selected.clear();
          selected.has(it.path) && e.ctrlKey ? selected.delete(it.path) : selected.add(it.path);
          render();
        });
        node.addEventListener('dblclick', () => it.isDir ? go(it.path) : openFile(it.path));
        node.addEventListener('contextmenu', e => {
          e.preventDefault(); e.stopPropagation();
          if (!selected.has(it.path)) { selected.clear(); selected.add(it.path); render(); }
          if (it.isDrive) return showContextMenu(e.clientX, e.clientY, [{ label: 'Open', icon: '↗', action: () => go(it.path) }, { label: 'Open in Terminal', icon: '⌨', action: () => launch('terminal', { cwd: it.path }) }]);
          const isProg = !it.isDir && EXT_PROGRAM.test(extOf(it.path));
          showContextMenu(e.clientX, e.clientY, [
            isProg ? { label: /\.(msi|deb)$/i.test(it.name) ? 'Install' : 'Run / Install', icon: '🛠', action: () => runProgramFile(it.path) } : { label: 'Open', icon: '↗', action: () => it.isDir ? go(it.path) : openFile(it.path) },
            !it.isDir && VFS.isReal && !isProg ? { label: 'Open with default app', icon: '🪟', action: () => window.nova.openFile(VFS.realPath(it.path)).then(r => { if (!r.ok) toast('Open', r.error); }) } : null,
            !it.isDir ? { label: 'Edit with Notepad', icon: '📝', action: () => launch('notepad', { path: it.path }) } : null,
            '-',
            { label: 'Cut', icon: '✂', action: () => clip('cut') },
            { label: 'Copy', icon: '⧉', action: () => clip('copy') },
            '-',
            { label: 'Rename', icon: '✏', action: () => renameSel(it.path) },
            { label: 'Delete', icon: '🗑', action: delSel },
            '-',
            { label: 'Properties', icon: 'ℹ', action: () => Dialog.alert('Properties', `${it.name}\nLocation: ${VFS.display(VFS.parent(it.path))}\nType: ${it.isDir ? 'Folder' : 'File'}\nSize: ${formatSize(it.size)}\nModified: ${formatDate(it.mtime)}`) }
          ].filter(Boolean));
        });
        main.append(node);
      }
      if (!items.length) main.append(el('div', { style: { color: 'var(--fg2)', padding: '20px' } }, q ? 'No items match your search.' : 'This folder is empty.'));
      status.textContent = `${items.length} item(s)` + (selected.size ? `   |   ${selected.size} selected` : '') + `   |   Storage: ${VFS.usageText()}   |   ${VFS.display(cwd)}`;
    }

    main.addEventListener('click', () => { selected.clear(); render(); });
    main.addEventListener('contextmenu', e => {
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, [
        { label: 'New folder', icon: '📁', action: newFolder, disabled: cwd === '/:' },
        { label: 'New text document', icon: '📄', action: newFile, disabled: cwd === '/:' },
        '-',
        { label: 'Paste', icon: '📋', action: paste, disabled: !SysClipboard.path || cwd === '/:' },
        { label: 'Refresh', icon: '⟳', action: render },
        { label: 'Open in Terminal', icon: '⌨', action: () => launch('terminal', { cwd }) }
      ]);
    });
    root.tabIndex = 0;
    root.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Delete') delSel();
      if (e.key === 'F2') renameSel();
      if (e.key === 'Backspace') go(VFS.parent(cwd));
      if (e.key === 'Enter' && selected.size === 1) { const p = [...selected][0]; VFS.isDir(p) ? go(p) : openFile(p); }
      if (e.ctrlKey && e.key === 'c') clip('copy');
      if (e.ctrlKey && e.key === 'x') clip('cut');
      if (e.ctrlKey && e.key === 'v') paste();
    });

    async function newFolder() {
      const n = await Dialog.prompt('New folder', 'Folder name:', VFS.uniqueName(cwd, 'New folder'));
      if (n) try { VFS.mkdir(VFS.join(cwd, n)); } catch (e) { toast('Explorer', e.message); }
    }
    async function newFile() {
      const n = await Dialog.prompt('New text document', 'File name:', VFS.uniqueName(cwd, 'New text document.txt'));
      if (n) try { VFS.write(VFS.join(cwd, n), ''); } catch (e) { toast('Explorer', e.message); }
    }
    function clip(op) {
      const p = [...selected][0];
      if (!p) return;
      SysClipboard.op = op; SysClipboard.path = p;
      toast('Clipboard', (op === 'cut' ? 'Cut: ' : 'Copied: ') + VFS.basename(p), 1500);
    }
    function paste() {
      if (!SysClipboard.path || !VFS.exists(SysClipboard.path)) return;
      try {
        if (SysClipboard.op === 'cut') { VFS.move(SysClipboard.path, cwd); SysClipboard.path = null; }
        else VFS.copy(SysClipboard.path, cwd);
      } catch (e) { toast('Explorer', e.message); }
    }
    async function renameSel(p) {
      p = p || [...selected][0];
      if (!p) return;
      const n = await Dialog.prompt('Rename', 'New name:', VFS.basename(p));
      if (n && n !== VFS.basename(p)) try { VFS.rename(p, n); selected.clear(); } catch (e) { toast('Explorer', e.message); }
    }
    async function delSel() {
      if (!selected.size) return;
      const names = [...selected].map(VFS.basename).join(', ');
      if (await Dialog.confirm('Delete', `Permanently delete ${names}?`)) {
        for (const p of selected) try { VFS.remove(p); } catch (e) { toast('Explorer', e.message); }
        selected.clear();
      }
    }

    const refresh = () => { if (WM.get(win.id)) { if (!VFS.isDir(cwd)) cwd = '/'; render(); } };
    win.el.addEventListener('pointerdown', () => { if (VFS.isReal) setTimeout(() => { if (!VFS.isDir(cwd)) { cwd = '/'; render(); } }, 0); });
    VFS.onChange(refresh);
    render();
    return win;
  }
});
