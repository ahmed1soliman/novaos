// =====================================================================
//  NovaOS 1.3 - Nova Browser security (Electron main process)
//   * websites live in their own storage area ("persist:browser")
//   * camera / microphone / location ... are asked first, choices remembered
//   * certificate details for the padlock; bad certificates are refused
//   * phishing + malware sites blocked from free threat lists
//     (OpenPhish, URLhaus), updated every 6 hours
//   * downloads go to ~/Downloads (scanned by the NovaOS antivirus)
//   * pop-ups never open raw Electron windows; webviews are locked down
// =====================================================================
const { app, session, ipcMain, net } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PARTITION = 'persist:browser';
const FEEDS = [
  { name: 'URLhaus (malware sites)', url: 'https://urlhaus.abuse.ch/downloads/hostfile/', kind: 'hosts' },
  { name: 'OpenPhish (phishing sites)', url: 'https://openphish.com/feed.txt', kind: 'urls' }
];
const SAFE_PERMISSIONS = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']);
const ASK_PERMISSIONS = new Set(['media', 'geolocation', 'notifications', 'midi', 'midiSysex', 'display-capture', 'clipboard-read', 'idle-detection', 'window-management', 'hid', 'serial', 'usb', 'openExternal']);

let win = null;
let state = { hosts: new Set(), urls: new Set(), updated: 0, sources: [] };
const allowOnce = new Set();               // hosts the user chose to open anyway (this session only)
const certs = new Map();                   // hostname -> certificate summary
let perms = {};                            // "origin|permission" -> true/false
let permId = 0;
const pendingPerms = new Map();

const file = (n) => path.join(app.getPath('userData'), n);
function loadJson(n, d) { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch (e) { return d; } }
function saveJson(n, v) { try { fs.writeFileSync(file(n), JSON.stringify(v)); } catch (e) { /* ignore */ } }

// ---------------- threat lists ----------------
function loadLists() {
  const c = loadJson('blocklist.json', null);
  if (c) state = { hosts: new Set(c.hosts || []), urls: new Set(c.urls || []), updated: c.updated || 0, sources: c.sources || [] };
}
async function updateLists() {
  const hosts = new Set(), urls = new Set(), sources = [];
  for (const f of FEEDS) {
    try {
      const r = await net.fetch(f.url, { headers: { 'User-Agent': 'NovaOS/1.3' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text();
      let n = 0;
      for (let line of text.split(/\r?\n/)) {
        line = line.trim();
        if (!line || line.startsWith('#')) continue;
        if (f.kind === 'hosts') { const h = line.split(/\s+/).pop().toLowerCase(); if (h && h.includes('.') && h !== 'localhost') { hosts.add(h); n++; } }
        else { try { const u = new URL(line); urls.add(normUrl(u)); n++; } catch (e) { /* skip */ } }
      }
      sources.push({ name: f.name, entries: n, ok: true });
    } catch (e) { sources.push({ name: f.name, entries: 0, ok: false, error: e.message }); }
  }
  if (hosts.size + urls.size > 0) {
    state = { hosts, urls, updated: Date.now(), sources };
    saveJson('blocklist.json', { hosts: [...hosts], urls: [...urls], updated: state.updated, sources });
    return { ok: true, ...info() };
  }
  return { ok: false, error: 'Could not download the threat lists (no internet?)', ...info(), failed: sources };
}
function normUrl(u) { return (u.hostname + u.pathname).toLowerCase().replace(/\/$/, ''); }
function info() { return { hosts: state.hosts.size, urls: state.urls.size, updated: state.updated, sources: state.sources }; }

/* -> null | { reason, list } */
function check(urlStr) {
  let u;
  try { u = new URL(urlStr); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase();
  if (allowOnce.has(host)) return null;
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i++) {                       // also block sub-domains of listed hosts
    if (state.hosts.has(parts.slice(i).join('.'))) return { reason: 'This site is known to spread malware.', list: 'URLhaus' };
  }
  if (state.urls.has(normUrl(u)) || state.urls.has(host)) return { reason: 'This page is a known phishing page (it imitates a real site to steal passwords or card numbers).', list: 'OpenPhish' };
  return null;
}

// ---------------- setup ----------------
function setup(mainWindow) {
  win = mainWindow;
  loadLists();
  perms = loadJson('permissions.json', {});
  const ses = session.fromPartition(PARTITION);

  // 1) permissions: safe ones allowed, sensitive ones asked, everything else refused
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    if (SAFE_PERMISSIONS.has(permission)) return callback(true);
    if (!ASK_PERMISSIONS.has(permission)) return callback(false);
    let origin = '';
    try { origin = new URL(details.requestingUrl || wc.getURL()).origin; } catch (e) { return callback(false); }
    const kind = permission === 'media' ? ((details.mediaTypes || []).join(' + ') || 'camera / microphone') : permission;
    const key = origin + '|' + permission;
    if (key in perms) return callback(!!perms[key]);
    if (!win || win.isDestroyed()) return callback(false);
    const id = ++permId;
    pendingPerms.set(id, { callback, key });
    win.webContents.send('perm-request', { id, origin, permission: kind });
    setTimeout(() => { const p = pendingPerms.get(id); if (p) { pendingPerms.delete(id); p.callback(false); } }, 60000);
  });
  ses.setPermissionCheckHandler((wc, permission, origin) => SAFE_PERMISSIONS.has(permission) || perms[origin + '|' + permission] === true);

  // the NovaOS desktop itself never needs camera, microphone or location
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(SAFE_PERMISSIONS.has(permission)));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => SAFE_PERMISSIONS.has(permission));

  // 2) certificates: keep details for the padlock, use Chromium's normal verdict
  ses.setCertificateVerifyProc((req, callback) => {
    const c = req.certificate || {};
    certs.set(req.hostname, {
      ok: req.verificationResult === 'net::OK', result: req.verificationResult,
      subject: (c.subject && (c.subject.commonName || c.subject.organizations && c.subject.organizations[0])) || '',
      org: (c.subject && c.subject.organizations && c.subject.organizations[0]) || '',
      issuer: (c.issuer && (c.issuer.organizations && c.issuer.organizations[0] || c.issuer.commonName)) || c.issuerName || '',
      validFrom: c.validStart ? c.validStart * 1000 : 0, validTo: c.validExpiry ? c.validExpiry * 1000 : 0
    });
    callback(-3);
  });

  // 3) block known phishing / malware pages before they load
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, cb) => {
    const hit = check(details.url);
    if (!hit) return cb({});
    if (details.resourceType === 'mainFrame' && win && !win.isDestroyed()) win.webContents.send('browser-blocked', { url: details.url, ...hit });
    cb({ cancel: true });
  });

  // 4) downloads -> ~/Downloads (the antivirus watches this folder)
  ses.on('will-download', (e, item) => {
    const dir = path.join(os.homedir(), process.platform === 'win32' ? 'Downloads' : 'Downloads');
    try { fs.mkdirSync(dir, { recursive: true }); } catch (err) { /* ignore */ }
    let name = item.getFilename().replace(/[\\/:*?"<>|]/g, '_') || 'download';
    let target = path.join(dir, name), i = 2;
    while (fs.existsSync(target)) { const ext = path.extname(name); target = path.join(dir, `${path.basename(name, ext)} (${i++})${ext}`); }
    item.setSavePath(target);
    const send = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); };
    send('browser-download', { state: 'started', file: target, url: item.getURL() });
    item.once('done', (ev, st) => send('browser-download', { state: st, file: target }));
  });

  // keep the threat lists fresh
  const age = Date.now() - state.updated;
  setTimeout(() => updateLists().catch(() => {}), age > 6 * 3600e3 ? 5000 : 6 * 3600e3 - age);
  setInterval(() => updateLists().catch(() => {}), 6 * 3600e3);
}

// lock down every webview and pop-up (registered before any window exists)
function hardenContents() {
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', (ev, webPreferences, params) => {
      delete webPreferences.preload;
      webPreferences.nodeIntegration = false;
      webPreferences.contextIsolation = true;
      webPreferences.sandbox = true;
      webPreferences.webSecurity = true;
      params.partition = PARTITION;
      if (params.src && !/^(https?:|data:text\/html)/i.test(params.src)) ev.preventDefault();
    });
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url) && win && !win.isDestroyed()) win.webContents.send('open-url', url);
      return { action: 'deny' };
    });
    if (contents.getType() === 'window') {
      contents.on('will-navigate', (ev, url) => { if (!url.startsWith('file:')) ev.preventDefault(); });
    }
  });
}

// ---------------- IPC for the NovaOS desktop ----------------
function register() {
  hardenContents();
  ipcMain.on('perm-reply', (_e, id, allow, remember) => {
    const p = pendingPerms.get(id);
    if (!p) return;
    pendingPerms.delete(id);
    if (remember) { perms[p.key] = !!allow; saveJson('permissions.json', perms); }
    p.callback(!!allow);
  });
  ipcMain.handle('browser', async (_e, action, a) => {
    switch (action) {
      case 'cert': return certs.get(String(a || '').toLowerCase()) || null;
      case 'check': return check(String(a || ''));
      case 'allow-once': { try { allowOnce.add(new URL(String(a)).hostname.toLowerCase()); } catch (e) { /* ignore */ } return true; }
      case 'clear': {
        const ses = session.fromPartition(PARTITION);
        await ses.clearStorageData(); await ses.clearCache(); await ses.clearAuthCache();
        if (a && a.permissions) { perms = {}; saveJson('permissions.json', perms); }
        return true;
      }
      case 'perms': return perms;
      case 'perm-forget': delete perms[a]; saveJson('permissions.json', perms); return perms;
      case 'lists': return info();
      case 'lists-update': return updateLists();
      default: return null;
    }
  });
}

module.exports = { register, setup, info, PARTITION };
