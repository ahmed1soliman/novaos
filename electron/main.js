// =====================================================================
//  NovaOS - Electron host
//  * On Windows: runs NovaOS as an app (window or --fullscreen / --kiosk).
//    Real drives, Windows programs and Windows drivers are used directly.
//  * On the NovaOS ISO / installed NovaOS (Linux): started by NovaDOS with
//    --session. Windows programs run through Wine; drivers/updates go
//    through /usr/local/sbin/novaos-admin.
// =====================================================================
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const url = require('url');
const { execFile, spawn } = require('child_process');

const argv = process.argv;
const isSession = argv.includes('--session');                 // started by NovaDOS on NovaOS Linux
const kiosk = argv.includes('--kiosk');
const fullscreen = isSession || kiosk || argv.includes('--fullscreen');
const isWin = process.platform === 'win32';
const isLinux = process.platform === 'linux';
const safeMode = argv.includes('--safe');
const isLive = isLinux && fs.existsSync('/run/live/medium');      // running from the ISO / USB stick

if (safeMode) app.disableHardwareAcceleration();

// ---------- NovaOS home folder (the C:\ drive inside NovaOS) ----------
const HOME = isWin ? path.join(os.homedir(), 'NovaOS') : os.homedir();
for (const d of ['', 'Desktop', 'Documents', 'Pictures', 'Downloads', 'Music', 'System']) {
  try { fs.mkdirSync(path.join(HOME, d), { recursive: true }); } catch (e) { /* ignore */ }
}

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1366, height: 800, minWidth: 900, minHeight: 600,
    fullscreen, kiosk: kiosk && !isSession, frame: !fullscreen, autoHideMenuBar: true,
    backgroundColor: '#000000', title: 'NovaOS',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, webviewTag: true, sandbox: true
    }
  });
  win.setMenu(null);
  require('./browsersec').setup(win);
  require('./updater').setup(win);
  win.loadFile(path.join(__dirname, '..', 'app', 'index.html'), { query: safeMode ? { safe: '1' } : {} });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.alt && input.key === 'F4') { event.preventDefault(); win.webContents.send('close-active'); }
    if (input.control && input.shift && input.key === 'I' && !isSession) win.webContents.toggleDevTools();
  });
}

// ---------- small helpers ----------
function run(cmd, args, opts = {}) {
  return new Promise(res => execFile(cmd, args, { maxBuffer: 16 * 1024 * 1024, windowsHide: true, ...opts },
    (err, stdout, stderr) => res({ ok: !err, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') })));
}
function detached(cmd, args, cwd) {
  try {
    const p = spawn(cmd, args, { cwd, detached: true, stdio: 'ignore', env: process.env });
    p.on('error', () => {});
    p.unref();
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
}
const hasCmd = (c) => isLinux && ['/usr/bin/', '/usr/local/bin/', '/bin/', '/usr/sbin/'].some(d => fs.existsSync(d + c));

// ---------- system info ----------
ipcMain.on('sys-info', (e) => {
  e.returnValue = {
    platform: process.platform, isSession, isLive, safeMode, home: HOME, homeLetter: isWin ? 'N' : 'C',
    hostname: os.hostname(), user: os.userInfo().username, cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model,
    mem: os.totalmem(), release: os.release(), hasWine: hasCmd('wine')
  };
});

// ---------- file system (synchronous, so NovaOS's file API stays simple) ----------
ipcMain.on('fs', (e, op, a, b) => {
  try {
    let v;
    switch (op) {
      case 'stat': {
        const s = fs.statSync(a);
        v = { type: s.isDirectory() ? 'dir' : 'file', size: s.size, mtime: s.mtimeMs };
        break;
      }
      case 'readdir': v = fs.readdirSync(a, { withFileTypes: true }).filter(d => !d.name.startsWith('$') && !(isLinux && d.name.startsWith('.')) && d.name !== 'desktop.ini' && d.name !== 'System Volume Information').map(d => d.name); break;
      case 'read': {
        const s = fs.statSync(a);
        if (s.size > 20 * 1024 * 1024) throw new Error('File is too large to open here (over 20 MB)');
        v = fs.readFileSync(a, 'utf8'); break;
      }
      case 'write': fs.writeFileSync(a, b); v = true; break;
      case 'writeb64': fs.writeFileSync(a, Buffer.from(b, 'base64')); v = true; break;
      case 'mkdir': fs.mkdirSync(a); v = true; break;
      case 'rm': fs.rmSync(a, { recursive: true }); v = true; break;
      case 'rename': fs.renameSync(a, b); v = true; break;
      case 'copy': fs.cpSync(a, b, { recursive: true, errorOnExist: true, force: false }); v = true; break;
      case 'url': v = url.pathToFileURL(a).href; break;
      case 'drives': v = listDrives(); break;
      default: throw new Error('Unknown file operation ' + op);
    }
    e.returnValue = { ok: true, value: v };
  } catch (err) {
    e.returnValue = { ok: false, error: err.code === 'ENOENT' ? 'Not found' : err.code === 'EACCES' || err.code === 'EPERM' ? 'Access denied' : err.message };
  }
});

function listDrives() {
  if (isWin) {
    const out = [];
    for (const L of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      const root = L + ':\\';
      try { fs.accessSync(root); out.push({ letter: L, root, label: L === 'C' ? 'Windows' : 'Local Disk' }); } catch (e) { /* not present */ }
    }
    return out;
  }
  // Linux: the whole system is Z:\ (same as Wine), USB sticks / other disks appear under D:, E:, ...
  const out = [{ letter: 'Z', root: '/', label: 'System' }];
  const letters = 'DEFGHIJKLMNOPQRSTUVWXY';
  let i = 0;
  for (const base of ['/media/' + os.userInfo().username, '/media', '/mnt']) {
    try {
      for (const n of fs.readdirSync(base)) {
        const p = path.join(base, n);
        if (n === os.userInfo().username) continue;
        try { if (fs.statSync(p).isDirectory() && fs.readdirSync(p).length && i < letters.length) out.push({ letter: letters[i++], root: p, label: n }); } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }
  }
  return out;
}

// ---------- open / run files and programs ----------
ipcMain.handle('open-file', async (_e, p) => {
  const ext = path.extname(p).toLowerCase();
  if (isWin) {
    const r = await shell.openPath(p);           // Windows runs .exe/.msi and opens other files with their default app
    return r ? { ok: false, error: r } : { ok: true };
  }
  if (ext === '.msi') return hasCmd('wine') ? detached('wine', ['msiexec', '/i', p], path.dirname(p)) : noWine();
  if (ext === '.exe' || ext === '.bat' || ext === '.com' || ext === '.cmd') return hasCmd('wine') ? detached('wine', ext === '.exe' || ext === '.com' ? [p] : ['cmd', '/c', p], path.dirname(p)) : noWine();
  if (ext === '.desktop') return launchDesktopFile(p);
  if (ext === '.appimage') { try { fs.chmodSync(p, 0o755); } catch (e) { /* ignore */ } return detached(p, [], path.dirname(p)); }
  if (hasCmd('xdg-open')) return detached('xdg-open', [p]);
  return { ok: false, error: 'NovaOS has no program to open this type of file yet.' };
});
function noWine() { return { ok: false, error: 'Wine is not installed, so Windows programs cannot run. (Wine is included in the NovaOS ISO.)' }; }

// Windows programs list (Start menu "Programs")
ipcMain.handle('programs', async () => {
  const list = [];
  if (isWin) {
    const roots = [path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs'),
                   path.join(process.env.APPDATA || '', 'Microsoft\\Windows\\Start Menu\\Programs')];
    for (const r of roots) walk(r, 3, f => {
      if (/\.(lnk|url)$/i.test(f) && !/uninstall|readme|help|website|documentation/i.test(path.basename(f)))
        list.push({ id: f, name: path.basename(f).replace(/\.(lnk|url)$/i, ''), group: path.basename(path.dirname(f)) });
    });
  } else {
    const r = path.join(os.homedir(), '.local/share/applications/wine');
    walk(r, 5, f => {
      if (!f.endsWith('.desktop')) return;
      const d = parseDesktop(f);
      if (d.Name && !/uninstall/i.test(d.Name)) list.push({ id: f, name: d.Name, group: path.basename(path.dirname(f)) });
    });
  }
  const seen = new Set();
  return list.filter(p => !seen.has(p.name) && seen.add(p.name)).sort((a, b) => a.name.localeCompare(b.name));
});
ipcMain.handle('launch-program', async (_e, id) => {
  if (isWin) { const r = await shell.openPath(id); return r ? { ok: false, error: r } : { ok: true }; }
  return launchDesktopFile(id);
});
function walk(dir, depth, fn) {
  if (depth < 0) return;
  let items = [];
  try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const it of items) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) walk(p, depth - 1, fn); else fn(p);
  }
}
function parseDesktop(f) {
  const o = {};
  try {
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      const m = line.match(/^([A-Za-z]+)=(.*)$/);
      if (m && !(m[1] in o)) o[m[1]] = m[2];
    }
  } catch (e) { /* ignore */ }
  return o;
}
function launchDesktopFile(f) {
  const d = parseDesktop(f);
  if (!d.Exec) return { ok: false, error: 'Cannot read program shortcut' };
  const cmd = d.Exec.replace(/%[fFuUdDnNickvm]/g, '').trim();
  return detached('sh', ['-c', cmd], d.Path || os.homedir());
}

// Wine helper tools (uninstaller, settings) - Linux only
ipcMain.handle('wine-tool', async (_e, tool) => {
  if (isWin) return { ok: false, error: 'Not needed on Windows' };
  if (!hasCmd('wine')) return noWine();
  const tools = { uninstaller: ['uninstaller'], config: ['winecfg'], explorer: ['explorer'], control: ['control'] };
  if (!tools[tool]) return { ok: false, error: 'Unknown tool' };
  return detached('wine', tools[tool], os.homedir());
});

// ---------- other X11 windows (Wine programs) for the NovaOS taskbar ----------
ipcMain.handle('ext-windows', async () => {
  if (!isSession || !hasCmd('wmctrl')) return [];
  const r = await run('wmctrl', ['-lx']);
  if (!r.ok) return [];
  return r.out.split('\n').filter(Boolean).map(l => {
    const m = l.match(/^(0x[0-9a-f]+)\s+(-?\d+)\s+(\S+)\s+\S+\s+(.*)$/i);
    return m && { id: m[1], cls: m[3], title: m[4] };
  }).filter(w => w && !/electron|novaos/i.test(w.cls) && w.title && w.title !== 'Desktop');
});
ipcMain.handle('ext-window', async (_e, action, id) => {
  if (!isSession) return false;
  if (action === 'activate') { win.blur(); await run('wmctrl', ['-ia', id]); }
  if (action === 'close') await run('wmctrl', ['-ic', id]);
  if (action === 'minimize' && hasCmd('xdotool')) await run('xdotool', ['windowminimize', String(parseInt(id, 16))]);
  return true;
});

// ---------- hardware / drivers ----------
ipcMain.handle('devices', async () => {
  if (isWin) {
    const r = await run('powershell.exe', ['-NoProfile', '-Command',
      'Get-PnpDevice -PresentOnly | Select-Object Class,FriendlyName,Status,Manufacturer | ConvertTo-Json -Compress']);
    try {
      let a = JSON.parse(r.out || '[]'); if (!Array.isArray(a)) a = [a];
      return { ok: true, devices: a.filter(d => d.FriendlyName).map(d => ({ cls: d.Class || 'Other', name: d.FriendlyName, vendor: d.Manufacturer || '', driver: d.Status === 'OK' ? 'Windows driver' : '', status: d.Status === 'OK' ? 'ok' : 'problem' })) };
    } catch (e) { return { ok: false, error: 'Could not read devices: ' + (r.err || e.message) }; }
  }
  const devices = [];
  const pci = await run('lspci', ['-vmmk']);
  if (pci.ok) for (const block of pci.out.split(/\n\s*\n/)) {
    const f = {};
    for (const l of block.split('\n')) { const m = l.match(/^(\w+):\s*(.*)$/); if (m) f[m[1]] = m[2]; }
    if (!f.Device) continue;
    devices.push({ cls: f.Class, name: f.Device, vendor: f.Vendor, driver: f.Driver || '', module: f.Module || '', status: f.Driver ? 'ok' : (f.Module ? 'available' : 'missing'), bus: 'PCI ' + f.Slot });
  }
  const usb = await run('lsusb', []);
  if (usb.ok) for (const l of usb.out.split('\n')) {
    const m = l.match(/ID ([0-9a-f]{4}):([0-9a-f]{4})\s+(.*)$/i);
    if (m && !/root hub/i.test(m[3])) devices.push({ cls: 'USB device', name: m[3], vendor: '', driver: '', status: 'usb', bus: 'USB ' + m[1] + ':' + m[2] });
  }
  if (!pci.ok && !usb.ok) return { ok: false, error: 'lspci / lsusb are not available on this system.' };
  let suggestions = [];
  if (hasCmd('isenkram-lookup')) {
    const s = await run('isenkram-lookup', []);
    suggestions = s.out.split('\n').map(x => x.trim()).filter(Boolean);
  }
  return { ok: true, devices, suggestions };
});

// ---------- admin jobs (updates, drivers, firmware) streamed to the UI ----------
ipcMain.handle('admin', async (e, action, arg) => {
  if (isWin) {
    const map = { update: 'ms-settings:windowsupdate', drivers: 'ms-settings:windowsupdate-optionalupdates', apps: 'ms-settings:appsfeatures' };
    if (action === 'devmgr') { detached('mmc.exe', ['devmgmt.msc']); return { id: null, external: true }; }
    if (map[action]) { await shell.openExternal(map[action]); return { id: null, external: true }; }
    return { id: null, error: 'Not available on Windows' };
  }
  // Linux: same password-aware path as the other system tools (electron/system.js)
  if (!['update', 'drivers', 'firmware', 'wine'].includes(action)) return { id: null, error: 'Not allowed' };
  return require('./system').adminJob(e, action, arg ? [String(arg)] : []);
});

// Install NovaOS to the hard disk (only from the live ISO)
ipcMain.handle('install-system', async () => {
  if (!isLive) return { ok: false, error: 'The installer only runs from the NovaOS ISO / USB stick.' };
  if (!hasCmd('calamares')) return { ok: false, error: 'The installer (Calamares) is missing from this image.' };
  return detached('sudo', ['-n', '-E', 'calamares']);
});

// ---------- power ----------
ipcMain.on('power', (_e, action) => {
  if (isSession) {
    const flag = action === 'dos' ? '/tmp/novaos-exit-to-dos' : '/tmp/novaos-poweroff';
    try { fs.writeFileSync(flag, action); } catch (e) { /* ignore */ }
    if (action === 'dos') { app.quit(); return; }
    execFile('systemctl', [action === 'restart' ? 'reboot' : 'poweroff'], () => app.quit());
    return;
  }
  if (action === 'restart') { app.relaunch(); app.exit(0); } else app.quit();
});
ipcMain.on('volume', (_e, level) => { if (isLinux) execFile('amixer', ['-q', 'sset', 'Master', `${Math.round(level)}%`], () => {}); });

require('./system').register();
const browserSec = require('./browsersec');
browserSec.register();
require('./updater').register();
app.whenReady().then(() => {
  createWindow();
  // CI smoke test: start NovaOS, open every app, fail on any page error
  if (process.argv.includes('--novaos-selftest')) {
    const errors = [];
    win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message); });
    win.webContents.on('render-process-gone', (_e, d) => { errors.push('renderer crashed: ' + d.reason); });
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const r = await win.webContents.executeJavaScript(`(async () => {
            const errs = []; window.addEventListener('error', e => errs.push(e.message));
            const ids = Object.keys(Apps).filter(id => id !== 'setup');
            for (const id of ids) { try { await launch(id); } catch (e) { errs.push(id + ': ' + e.message); } }
            await new Promise(r => setTimeout(r, 3000));
            return { apps: ids.length, windows: WM.list().length, errs };
          })()`);
          const all = errors.concat(r.errs).filter(m => !/net::ERR|Failed to load resource|ERR_NAME_NOT_RESOLVED|fetch/i.test(m));
          console.log(`NOVAOS-SELFTEST apps=${r.apps} windows=${r.windows} errors=${all.length}`);
          all.forEach(m => console.log('  error: ' + m));
          app.exit(all.length ? 1 : 0);
        } catch (e) { console.log('NOVAOS-SELFTEST failed: ' + e.message); app.exit(1); }
      }, 4000);
    });
  }
});
app.on('window-all-closed', () => app.quit());
