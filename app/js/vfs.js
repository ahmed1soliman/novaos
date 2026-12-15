/* ============ NovaOS file system ============
   Paths inside NovaOS:
     /Documents/notes.txt   -> the NovaOS home drive (C:\ ; N:\ when NovaOS runs on top of Windows)
     /:D/Games/setup.exe    -> another real drive (D:\Games\setup.exe)
     /:                     -> "This PC" (list of drives)
   Backends:
     - browser only: files are kept in browser storage (localStorage)
     - Electron (Windows app or NovaOS ISO): real files on disk through window.nova.fs  */
const VFS = (() => {
  const listeners = [];
  const bridge = window.nova && window.nova.fs ? window.nova : null;
  const info = bridge ? bridge.info : null;
  const HOME_LETTER = info ? info.homeLetter : 'C';
  const SEP = info && info.platform === 'win32' ? '\\' : '/';
  const now = () => Date.now();
  const emit = () => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });

  /* ---------- path helpers ---------- */
  function norm(p) {
    p = String(p == null ? '/' : p).trim().replace(/\\/g, '/');
    const m = p.match(/^([A-Za-z]):(.*)$/);              // "D:\x" typed by the user
    if (m) {
      const L = m[1].toUpperCase();
      p = (L === HOME_LETTER ? '' : '/:' + L) + '/' + m[2];
    }
    if (/^this pc$/i.test(p)) return '/:';
    const out = [];
    let drive = null;
    const parts = p.split('/');
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part || part === '.') continue;
      if (out.length === 0 && drive === null && /^:[A-Za-z]?$/.test(part)) { drive = part.toUpperCase(); continue; }
      if (part === '..') { if (out.length) out.pop(); else if (drive && drive !== ':') drive = ':'; continue; }
      out.push(part);
    }
    if (drive === ':') return '/:';
    return (drive ? '/' + drive : '') + '/' + out.join('/');
  }
  function split(p) {                     // -> { drive: null|'D'|'*', rel: 'a/b' }
    p = norm(p);
    if (p === '/:') return { drive: '*', rel: '' };
    const m = p.match(/^\/:([A-Z])(\/.*)?$/);
    if (m) return { drive: m[1], rel: (m[2] || '/').slice(1).replace(/\/$/, '') };
    return { drive: null, rel: p.slice(1) };
  }
  function join(a, b) { if (b && (String(b).startsWith('/') || /^[A-Za-z]:/.test(b))) return norm(b); return norm(a + '/' + (b || '')); }
  function parent(p) {
    p = norm(p);
    const s = split(p);
    if (s.drive === '*') return '/:';
    if (!s.rel) return '/:';               // a drive root's parent is This PC
    const i = p.lastIndexOf('/');
    const up = p.slice(0, i);
    return norm(up || '/') === '/:' && s.drive ? '/:' + s.drive + '/' : norm(up || '/');
  }
  function basename(p) { const s = split(p); return s.rel ? s.rel.slice(s.rel.lastIndexOf('/') + 1) : ''; }
  function display(p) {
    const s = split(p);
    if (s.drive === '*') return 'This PC';
    return (s.drive || HOME_LETTER) + ':\\' + s.rel.replace(/\//g, '\\');
  }
  function validName(n) { return !!n && !/[\\/:*?"<>|]/.test(n) && n !== '.' && n !== '..'; }

  /* ---------- real backend (Electron) ---------- */
  let driveCache = null;
  function drives() {
    if (!bridge) return [];
    if (!driveCache) { const r = bridge.fs('drives'); driveCache = r.ok ? r.value : []; setTimeout(() => driveCache = null, 5000); }
    return driveCache;
  }
  function realPath(p) {
    const s = split(p);
    if (!bridge || s.drive === '*') return null;
    let root;
    if (!s.drive) root = info.home;
    else { const d = drives().find(x => x.letter === s.drive); if (!d) throw new Error('Drive ' + s.drive + ': is not available'); root = d.root; }
    if (!s.rel) return root;
    return root.replace(/[\\/]$/, '') + SEP + s.rel.split('/').join(SEP);
  }
  function call(op, a, b) { const r = bridge.fs(op, a, b); if (!r.ok) throw new Error(r.error); return r.value; }

  /* ---------- browser-storage backend ---------- */
  let root = bridge ? null : Store.get('vfs', null);
  const ldir = () => ({ type: 'dir', children: {}, mtime: now() });
  const lfile = (content = '') => ({ type: 'file', content, mtime: now() });
  function lget(rel) {
    let n = root;
    if (!rel) return n;
    for (const part of rel.split('/')) { if (!n || n.type !== 'dir') return null; n = n.children[part]; }
    return n || null;
  }
  function lsave() { Store.set('vfs', root); }

  const WELCOME = `Welcome to NovaOS!

This is your own Windows-style system, written in HTML and JavaScript.

Tips:
 - Double-click desktop icons to open apps.
 - Drag a window to the left/right edge of the screen to snap it, or to the top to maximize.
 - Right-click the desktop for more options.
 - Ctrl+Alt+T opens the Terminal, Ctrl+Shift+Esc opens Task Manager.
 - Double-click a .exe or .msi file to install a Windows program.
 - "This PC" in File Explorer shows all your drives.

Have fun building it further!`;

  function seed() {
    if (bridge) {
      try {
        if (!exists('/Documents/Welcome.txt') && !Store.get('seeded', false)) {
          write('/Documents/Welcome.txt', WELCOME);
          Store.set('seeded', true);
        }
      } catch (e) { console.warn(e); }
      return;
    }
    root = ldir();
    for (const d of ['Desktop', 'Documents', 'Pictures', 'Downloads', 'Music', 'System']) root.children[d] = ldir();
    root.children.Documents.children['Welcome.txt'] = lfile(WELCOME);
    root.children.Documents.children.Projects = ldir();
    root.children.Documents.children.Projects.children['todo.md'] = lfile('# To do\n- [ ] Add more apps\n- [ ] Build the bootable ISO\n');
    root.children.Desktop.children['Read me.txt'] = lfile('Double-click me!\n\nFiles you put in the Desktop folder show up here on the desktop.');
    root.children.System.children['version.txt'] = lfile('NovaOS 1.5');
    lsave();
  }

  /* ---------- public API ---------- */
  function stat(p) {
    const s = split(p);
    if (s.drive === '*') return { type: 'dir', size: 0, mtime: 0 };
    if (bridge) { const r = bridge.fs('stat', realPath(p)); return r.ok ? r.value : null; }
    if (s.drive) return null;
    const n = lget(s.rel);
    return n ? { type: n.type, size: n.type === 'file' ? n.content.length : 0, mtime: n.mtime } : null;
  }
  function exists(p) { try { return !!stat(p); } catch (e) { return false; } }
  function isDir(p) { try { const s = stat(p); return !!s && s.type === 'dir'; } catch (e) { return false; } }

  function list(p) {
    p = norm(p);
    const s = split(p);
    if (s.drive === '*') {
      const out = [{ name: (info && info.platform === 'win32' ? 'NovaOS' : 'Local Disk') + ` (${HOME_LETTER}:)`, path: '/', isDir: true, isDrive: true, size: 0, mtime: 0 }];
      for (const d of drives()) if (d.letter !== HOME_LETTER) out.push({ name: `${d.label} (${d.letter}:)`, path: '/:' + d.letter + '/', isDir: true, isDrive: true, size: 0, mtime: 0 });
      return out;
    }
    let items;
    if (bridge) {
      const base = realPath(p);
      items = call('readdir', base).map(name => {
        const st = bridge.fs('stat', base.replace(/[\\/]$/, '') + SEP + name);
        return st.ok ? { name, path: join(p, name), isDir: st.value.type === 'dir', size: st.value.size, mtime: st.value.mtime } : null;
      }).filter(Boolean);
    } else {
      const n = s.drive ? null : lget(s.rel);
      if (!n || n.type !== 'dir') throw new Error('Not a folder: ' + display(p));
      items = Object.entries(n.children).map(([name, c]) => ({ name, path: join(p, name), isDir: c.type === 'dir', size: c.type === 'file' ? c.content.length : 0, mtime: c.mtime }));
    }
    return items.sort((a, b) => (b.isDir - a.isDir) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  function read(p) {
    if (bridge) return call('read', realPath(p));
    const n = lget(split(p).rel);
    if (!n) throw new Error('File not found: ' + display(p));
    if (n.type !== 'file') throw new Error('Is a folder: ' + display(p));
    return n.content;
  }
  function write(p, content) {
    const name = basename(p);
    if (!validName(name)) throw new Error('Invalid name');
    if (bridge) { call('write', realPath(p), String(content)); emit(); return; }
    const par = lget(split(parent(p)).rel);
    if (!par || par.type !== 'dir' || split(p).drive) throw new Error('Folder not found: ' + display(parent(p)));
    if (par.children[name] && par.children[name].type === 'dir') throw new Error('A folder with that name exists');
    par.children[name] = lfile(String(content)); par.mtime = now();
    lsave(); emit();
  }
  /* binary write from a data: URL (used by Paint for real .png files) */
  function writeDataUrl(p, dataUrl) {
    if (bridge) { call('writeb64', realPath(p), dataUrl.replace(/^data:[^,]*,/, '')); emit(); return; }
    write(p, dataUrl);
  }
  function mkdir(p) {
    const name = basename(p);
    if (!validName(name)) throw new Error('Invalid name');
    if (exists(p)) throw new Error('Already exists: ' + name);
    if (bridge) { call('mkdir', realPath(p)); emit(); return; }
    const par = lget(split(parent(p)).rel);
    if (!par || par.type !== 'dir') throw new Error('Folder not found: ' + display(parent(p)));
    par.children[name] = ldir(); lsave(); emit();
  }
  function remove(p) {
    const s = split(p);
    if (!s.rel) throw new Error('Cannot delete a whole drive');
    if (bridge) { call('rm', realPath(p)); emit(); return; }
    const par = lget(split(parent(p)).rel);
    if (!par || !par.children[basename(p)]) throw new Error('Not found: ' + display(p));
    delete par.children[basename(p)]; lsave(); emit();
  }
  function rename(p, newName) {
    if (!validName(newName)) throw new Error('Invalid name');
    const dest = join(parent(p), newName);
    if (basename(p) === newName) return dest;
    if (exists(dest)) throw new Error('Name already in use');
    if (bridge) { call('rename', realPath(p), realPath(dest)); emit(); return dest; }
    const par = lget(split(parent(p)).rel);
    par.children[newName] = par.children[basename(p)]; delete par.children[basename(p)];
    lsave(); emit(); return dest;
  }
  function uniqueName(dirPath, name) {
    if (!exists(join(dirPath, name))) return name;
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    for (let i = 2; ; i++) { const n = `${base} (${i})${ext}`; if (!exists(join(dirPath, n))) return n; }
  }
  function copy(src, destDir) {
    src = norm(src); destDir = norm(destDir);
    if ((destDir + '/').startsWith(src + '/')) throw new Error('Cannot copy a folder into itself');
    const dest = join(destDir, uniqueName(destDir, basename(src)));
    if (bridge) { call('copy', realPath(src), realPath(dest)); emit(); return dest; }
    const n = lget(split(src).rel), d = lget(split(destDir).rel);
    if (!n || !d || d.type !== 'dir') throw new Error('Copy failed');
    d.children[basename(dest)] = JSON.parse(JSON.stringify(n));
    lsave(); emit(); return dest;
  }
  function move(src, destDir) {
    if (norm(parent(src)) === norm(destDir)) return src;
    if (bridge) {
      const dest = join(destDir, uniqueName(destDir, basename(src)));
      try { call('rename', realPath(src), realPath(dest)); emit(); return dest; }
      catch (e) { /* different drive: copy + delete */ }
    }
    const out = copy(src, destDir); remove(src); return out;
  }
  function url(p) { return bridge ? call('url', realPath(p)) : null; }
  function usageText() { return bridge ? 'on disk' : formatSize(JSON.stringify(root).length); }
  function usage() { return bridge ? 0 : JSON.stringify(root).length; }
  function reset() {
    if (bridge) { toast('Files', 'Your files are real files on disk; delete them in File Explorer.'); return; }
    seed(); emit();
  }
  function onChange(f) { listeners.push(f); }

  if (!bridge && !root) seed();
  if (bridge) setTimeout(seed, 0);

  return {
    isReal: !!bridge, homeLetter: HOME_LETTER, norm, join, parent, basename, display, split, stat, exists, isDir, list, read, write, writeDataUrl,
    mkdir, remove, rename, copy, move, uniqueName, url, realPath, usage, usageText, reset, onChange, drives
  };
})();
