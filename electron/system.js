// =====================================================================
//  NovaOS 1.2 - system services for the desktop (Electron main process)
//  Store, Linux apps, antivirus, firewall, network, display, sound,
//  time, keyboard, processes, performance, services.
//  Every privileged change goes through /usr/local/sbin/novaos-admin.
// =====================================================================
const { ipcMain, shell, Notification } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');

const isWin = process.platform === 'win32';
const isLinux = process.platform === 'linux';

function run(cmd, args, opts = {}) {
  return new Promise(res => execFile(cmd, args, { maxBuffer: 32 * 1024 * 1024, windowsHide: true, timeout: opts.timeout || 60000, ...opts },
    (err, stdout, stderr) => res({ ok: !err, code: err ? err.code : 0, out: String(stdout || ''), err: String(stderr || (err && err.message) || '') })));
}
const hasCmd = (c) => {
  if (isWin) return true;
  return ['/usr/bin/', '/usr/local/bin/', '/bin/', '/usr/sbin/', '/sbin/', '/usr/local/sbin/'].some(d => fs.existsSync(d + c));
};

// ---------- streaming jobs (installs, scans ...) ----------
let jobN = 1000;
function streamJob(sender, cmd, args, stdin) {
  const id = ++jobN;
  let p;
  try { p = spawn(cmd, args, { env: { ...process.env, DEBIAN_FRONTEND: 'noninteractive' }, windowsHide: true }); }
  catch (e) { return { id: null, error: e.message }; }
  const send = (t) => { if (!sender.isDestroyed()) sender.send('admin-out', id, t); };
  p.stdout.on('data', d => send(String(d)));
  p.stderr.on('data', d => send(String(d)));
  p.on('error', err => { send('Error: ' + err.message + '\n'); if (!sender.isDestroyed()) sender.send('admin-done', id, -1); });
  p.on('close', code => { if (!sender.isDestroyed()) sender.send('admin-done', id, code); });
  if (stdin != null) { p.stdin.write(String(stdin) + '\n'); }
  p.stdin.end();
  return { id };
}

/* Root helper: /usr/local/sbin/novaos-admin <action> [args] (Linux)
   Safe actions are allowed without a password (sudoers NOVA_SAFE). Others need the
   user's password: the first call answers { needPassword: true }, the desktop asks
   for the password and calls again through 'sys-auth' (password given to sudo -S). */
async function adminJob(e, action, args = [], stdin) {
  if (!fs.existsSync('/usr/local/sbin/novaos-admin')) return { id: null, error: 'This needs the NovaOS system (ISO or installed). It is not available on this computer.' };
  const cmd = ['/usr/local/sbin/novaos-admin', action, ...args.map(String)];
  if (e.__pw != null) {
    const input = e.__pw + '\n' + (stdin != null ? String(stdin) : '');
    return streamJob(e.sender, 'sudo', ['-S', '-p', '', ...cmd], input);
  }
  const allowed = await run('sudo', ['-n', '-l', ...cmd]);
  if (!allowed.ok) return { id: null, needPassword: true };
  return streamJob(e.sender, 'sudo', ['-n', ...cmd], stdin);
}

// ---------- Windows: open the matching Windows tool ----------
const WIN_TARGETS = {
  security: ['explorer.exe', ['windowsdefender:']], firewall: ['control.exe', ['firewall.cpl']],
  network: ['control.exe', ['ncpa.cpl']], 'network-settings': ['explorer.exe', ['ms-settings:network']],
  control: ['control.exe', []], programs: ['control.exe', ['appwiz.cpl']], display: ['explorer.exe', ['ms-settings:display']],
  sound: ['control.exe', ['mmsys.cpl']], datetime: ['control.exe', ['timedate.cpl']], keyboard: ['explorer.exe', ['ms-settings:regionlanguage']],
  power: ['control.exe', ['powercfg.cpl']], users: ['explorer.exe', ['ms-settings:yourinfo']], system: ['control.exe', ['sysdm.cpl']],
  devices: ['mmc.exe', ['devmgmt.msc']], services: ['mmc.exe', ['services.msc']], taskmgr: ['taskmgr.exe', []], update: ['explorer.exe', ['ms-settings:windowsupdate']]
};

// ---------- Linux apps (.desktop files) ----------
function parseDesktop(f) {
  const o = {};
  let inMain = false;
  try {
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      if (/^\[/.test(line)) { inMain = line.trim() === '[Desktop Entry]'; continue; }
      if (!inMain) continue;
      const m = line.match(/^([A-Za-z]+)=(.*)$/);
      if (m && !(m[1] in o)) o[m[1]] = m[2];
    }
  } catch (e) { /* ignore */ }
  return o;
}
const ICON_DIRS = ['/usr/share/icons/hicolor/48x48/apps', '/usr/share/icons/hicolor/64x64/apps', '/usr/share/icons/hicolor/128x128/apps', '/usr/share/icons/hicolor/scalable/apps',
  '/var/lib/flatpak/exports/share/icons/hicolor/128x128/apps', '/var/lib/flatpak/exports/share/icons/hicolor/scalable/apps', '/usr/share/pixmaps'];
function findIcon(name) {
  if (!name) return null;
  if (name.startsWith('/')) return fs.existsSync(name) ? name : null;
  for (const d of ICON_DIRS) for (const ext of ['.png', '.svg', '.xpm']) { const p = path.join(d, name + ext); if (fs.existsSync(p)) return p; }
  return null;
}
function linuxApps() {
  if (!isLinux) return [];
  const dirs = ['/usr/share/applications', '/usr/local/share/applications', '/var/lib/flatpak/exports/share/applications', path.join(os.homedir(), '.local/share/applications')];
  const out = [], seen = new Set();
  for (const d of dirs) {
    let files = [];
    try { files = fs.readdirSync(d).filter(f => f.endsWith('.desktop')); } catch (e) { continue; }
    for (const f of files) {
      const p = path.join(d, f);
      const e = parseDesktop(p);
      if (!e.Name || !e.Exec || e.NoDisplay === 'true' || e.Hidden === 'true' || e.Terminal === 'true' || e.Type !== 'Application') continue;
      if (/^(openbox|calamares|nm-|xdg-|debian-|udiskie|org\.freedesktop|wine)/i.test(f) || e.OnlyShowIn) continue;
      if (seen.has(e.Name)) continue;
      seen.add(e.Name);
      const icon = findIcon(e.Icon);
      out.push({ id: p, name: e.Name, comment: e.Comment || '', category: (e.Categories || '').split(';')[0] || 'Other', icon: icon ? require('url').pathToFileURL(icon).href : null, kind: 'linux' });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- antivirus: watch Downloads for new files ----------
let watcher = null;
const pending = new Map();
function setDownloadWatch(on, sender) {
  if (watcher) { try { watcher.close(); } catch (e) { /* ignore */ } watcher = null; }
  if (!on || !isLinux || !hasCmd('clamscan')) return { ok: on ? hasCmd('clamscan') : true };
  const dir = path.join(os.homedir(), 'Downloads');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* ignore */ }
  watcher = fs.watch(dir, (ev, name) => {
    if (!name || name.endsWith('.part') || name.endsWith('.crdownload') || name.startsWith('.')) return;
    const file = path.join(dir, name);
    clearTimeout(pending.get(file));
    pending.set(file, setTimeout(async () => {       // wait until the download has finished writing
      pending.delete(file);
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return;
      const useD = (await run('systemctl', ['is-active', 'clamav-daemon'])).out.trim() === 'active' && hasCmd('clamdscan');
      const r = await run(useD ? 'clamdscan' : 'clamscan', useD ? ['--fdpass', '--no-summary', file] : ['--no-summary', file], { timeout: 180000 });
      if (r.code === 1) {
        const virus = (r.out.match(/: (.+) FOUND/) || [])[1] || 'malware';
        if (!sender.isDestroyed()) sender.send('threat', { file, virus });
        if (Notification.isSupported()) new Notification({ title: 'NovaOS Security', body: `Threat found: ${virus}\n${name} was moved to quarantine.` }).show();
        await run('sudo', ['-n', '/usr/local/sbin/novaos-admin', 'av-quarantine', file]);
      }
    }, 3000));
  });
  return { ok: true };
}

// ---------- performance counters ----------
let lastCpu = null, lastNet = null;
function cpuPercent() {
  const t = os.cpus().reduce((a, c) => { for (const k in c.times) a[k] = (a[k] || 0) + c.times[k]; return a; }, {});
  const total = Object.values(t).reduce((a, b) => a + b, 0), idle = t.idle;
  let pct = 0;
  if (lastCpu) { const dt = total - lastCpu.total, di = idle - lastCpu.idle; pct = dt > 0 ? Math.round(100 * (1 - di / dt)) : 0; }
  lastCpu = { total, idle };
  return pct;
}
function netBytes() {
  if (!isLinux) return null;
  try {
    let rx = 0, tx = 0;
    for (const l of fs.readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2)) {
      const m = l.trim().match(/^([^:]+):\s*(\d+)(?:\s+\d+){7}\s+(\d+)/);
      if (m && m[1] !== 'lo') { rx += +m[2]; tx += +m[3]; }
    }
    const now = Date.now();
    let res = { rx: 0, tx: 0 };
    if (lastNet) { const dt = (now - lastNet.t) / 1000; res = { rx: Math.max(0, (rx - lastNet.rx) / dt), tx: Math.max(0, (tx - lastNet.tx) / dt) }; }
    lastNet = { rx, tx, t: now };
    return res;
  } catch (e) { return null; }
}
function diskInfo() {
  try {
    const s = fs.statfsSync(isWin ? 'C:\\' : '/');
    return { total: s.blocks * s.bsize, free: s.bavail * s.bsize };
  } catch (e) { return null; }
}

// ---------- network (NetworkManager / nmcli) ----------
function nmSplit(line) {             // nmcli -t escapes ':' as '\:'
  const out = []; let cur = '';
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && i + 1 < line.length) { cur += line[++i]; continue; }
    if (line[i] === ':') { out.push(cur); cur = ''; continue; }
    cur += line[i];
  }
  out.push(cur);
  return out;
}
async function netInfo() {
  if (!hasCmd('nmcli') || isWin) {                // read-only view (Windows, or Linux without NetworkManager)
    const devices = Object.entries(os.networkInterfaces()).filter(([n]) => !/^lo$|loopback/i.test(n)).map(([n, addrs]) => {
      const v4 = addrs.find(x => x.family === 'IPv4' || x.family === 4), v6 = addrs.find(x => x.family === 'IPv6' || x.family === 6);
      return { device: n, type: /wi-?fi|wlan|wireless/i.test(n) ? 'wifi' : 'ethernet', state: 'connected', connection: n, mac: (addrs[0] || {}).mac,
        ipv4: v4 ? v4.cidr || v4.address : '', ipv6: v6 ? v6.cidr || v6.address : '' };
    });
    return { ok: true, readOnly: true, devices, hostname: os.hostname() };
  }
  const dev = await run('nmcli', ['-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device']);
  const devices = [];
  for (const l of dev.out.split('\n').filter(Boolean)) {
    const [device, type, state, connection] = nmSplit(l);
    if (type === 'loopback' || type === 'bridge' && device.startsWith('docker')) continue;
    const d = { device, type, state, connection: connection || '' };
    const show = await run('nmcli', ['-t', 'device', 'show', device]);
    for (const s of show.out.split('\n')) {
      const i = s.indexOf(':'); if (i < 0) continue;
      const k = s.slice(0, i), v = s.slice(i + 1);
      if (k === 'GENERAL.HWADDR') d.mac = v;
      if (k === 'IP4.ADDRESS[1]') d.ipv4 = v;
      if (k === 'IP4.GATEWAY') d.gateway4 = v;
      if (k.startsWith('IP4.DNS')) (d.dns4 = d.dns4 || []).push(v);
      if (k === 'IP6.ADDRESS[1]') d.ipv6 = v;
      if (k === 'GENERAL.SPEED' || k === 'CAPABILITIES.SPEED') d.speed = v;
    }
    if (d.connection) {
      const c = await run('nmcli', ['-t', '-f', 'ipv4.method,ipv4.addresses,ipv4.gateway,ipv4.dns,ipv6.method,connection.autoconnect', 'connection', 'show', d.connection]);
      d.settings = {};
      for (const s of c.out.split('\n')) { const i = s.indexOf(':'); if (i > 0) d.settings[s.slice(0, i)] = s.slice(i + 1); }
    }
    devices.push(d);
  }
  const radio = (await run('nmcli', ['radio', 'wifi'])).out.trim();
  const host = (await run('hostname', [])).out.trim();
  return { ok: true, devices, wifiOn: radio === 'enabled', hostname: host };
}
const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;
const valid = {
  ip4cidr: (v) => /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(v) && v.split('/')[0].split('.').every(n => +n <= 255) && +v.split('/')[1] <= 32,
  ip4: (v) => IPV4.test(v) && v.split('.').every(n => +n <= 255),
  name: (v) => typeof v === 'string' && v.length > 0 && v.length < 200 && !/[\n\r]/.test(v)
};


// ---------- "gap protection": security self-check ----------
const ADMIN = '/usr/local/sbin/novaos-admin';
function verBehind(cur, latest) { return (parseInt(latest) || 0) - (parseInt(cur) || 0); }
async function latestElectron() {
  try {
    const { net } = require('electron');
    const r = await net.fetch('https://registry.npmjs.org/electron/latest');
    if (!r.ok) return null;
    return (await r.json()).version;
  } catch (e) { return null; }
}
async function securityAudit() {
  const checks = [];
  const add = (id, title, ok, level, detail, fix) => checks.push({ id, title, ok, level, detail, fix: ok ? null : fix || null });
  const lists = require('./browsersec').info();

  if (isWin) {
    const def = await run('powershell.exe', ['-NoProfile', '-Command', 'Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureAge | ConvertTo-Json -Compress'], { timeout: 30000 });
    let d = null; try { d = JSON.parse(def.out); } catch (e) { /* ignore */ }
    add('av', 'Microsoft Defender antivirus', !!(d && d.AntivirusEnabled && d.RealTimeProtectionEnabled), 'high',
      d ? `Real-time protection ${d.RealTimeProtectionEnabled ? 'on' : 'OFF'}, virus definitions ${d.AntivirusSignatureAge} day(s) old` : 'Could not read Windows Security status', { win: 'security' });
    if (d && d.AntivirusSignatureAge > 3) add('avdb', 'Virus definitions up to date', false, 'medium', `${d.AntivirusSignatureAge} days old`, { win: 'update' });
    const fw = await run('powershell.exe', ['-NoProfile', '-Command', '(Get-NetFirewallProfile | Where-Object {$_.Enabled -eq $false}).Count'], { timeout: 30000 });
    add('fw', 'Windows Firewall on for all networks', fw.ok && fw.out.trim() === '0', 'high', fw.ok ? (fw.out.trim() === '0' ? 'All profiles on' : fw.out.trim() + ' profile(s) off') : 'Could not read firewall status', { win: 'firewall' });
    add('updates', 'Windows Update', true, 'info', 'Windows installs security updates itself. Check Windows Update regularly.', null);
  } else {
    const hasAdmin = fs.existsSync(ADMIN);
    if (hasAdmin) {
      const fw = await run('sudo', ['-n', ADMIN, 'fw-status']);
      const active = /Status:\s*active/i.test(fw.out);
      add('fw', 'Firewall on (blocks incoming connections)', active, 'high', active ? 'UFW active, incoming: ' + ((fw.out.match(/Default:\s*(\w+) \(incoming\)/) || [])[1] || '?') : 'The firewall is OFF', { admin: ['fw-enable'] });
    }
    const dbs = ['daily.cld', 'daily.cvd'].map(f => '/var/lib/clamav/' + f).filter(f => fs.existsSync(f));
    if (hasCmd('clamscan')) {
      const age = dbs.length ? (Date.now() - Math.max(...dbs.map(f => fs.statSync(f).mtimeMs))) / 864e5 : null;
      add('avdb', 'Antivirus database up to date', age != null && age < 3, 'high', age == null ? 'No virus database yet (needs internet once)' : `Updated ${age < 1 ? 'today' : Math.floor(age) + ' day(s) ago'}`, { admin: ['av-update'] });
      add('avwatch', 'New downloads scanned automatically', !!watcher, 'medium', 'Every new file in Downloads is checked', { sys: ['av-watch', true] });
    } else add('av', 'Antivirus installed', false, 'high', 'ClamAV is not installed (it is included in the NovaOS ISO)', null);
    if (hasCmd('apt-get')) {
      const sim = await run('apt-get', ['-s', '-o', 'Debug::NoLocking=1', 'upgrade'], { timeout: 60000 });
      const inst = sim.out.split('\n').filter(l => l.startsWith('Inst '));
      const sec = inst.filter(l => /security/i.test(l));
      add('updates', 'Security updates installed', sec.length === 0, sec.length ? 'high' : 'info',
        sec.length ? `${sec.length} security update(s) waiting` : inst.length ? `${inst.length} normal update(s) available, no security updates waiting` : 'Everything is up to date', { app: 'updates' });
      let auto = '';
      try { auto = fs.readFileSync('/etc/apt/apt.conf.d/20auto-upgrades', 'utf8'); } catch (e) { /* none */ }
      add('auto', 'Automatic security updates', /Unattended-Upgrade\s+"1"/.test(auto), 'high', 'Security fixes are installed every day without asking', hasAdmin ? { admin: ['auto-updates', 'on'] } : null);
    }
    if (hasAdmin) add('dns', 'Protective DNS (system-wide site blocking)', fs.existsSync('/etc/NetworkManager/conf.d/90-novaos-dns.conf'), 'medium', 'Quad9 DNS blocks dangerous websites for every app, not only Nova Browser', { admin: ['dns-protect', 'on'] });
    if (hasCmd('ss')) {
      const ss = await run('ss', ['-tulnH']);
      const open = ss.out.split('\n').filter(Boolean).map(l => l.trim().split(/\s+/)[4] || '').filter(a => a && !/^(127\.|\[?::1\]?|localhost)/.test(a) && !a.startsWith('%lo'));
      const ports = [...new Set(open.map(a => a.split(':').pop()))].filter(p => p && p !== '*');
      add('ports', 'Network ports open to other computers', ports.length === 0, 'info', ports.length ? 'Listening: ' + ports.join(', ') + ' (the firewall decides who can reach them)' : 'None', null);
    }
    if (fs.existsSync('/run/live/medium')) add('live', 'Running from the USB stick (live mode)', false, 'info', 'Updates and settings are lost at every restart. Install NovaOS to keep them.', { app: 'setup' });
  }
  const listAge = lists.updated ? (Date.now() - lists.updated) / 36e5 : null;
  add('lists', 'Phishing & malware site lists (Nova Browser)', listAge != null && listAge < 24, 'medium',
    listAge == null ? 'Not downloaded yet (needs internet)' : `${lists.hosts + lists.urls} dangerous sites known, updated ${listAge < 1 ? 'less than an hour' : Math.floor(listAge) + ' hour(s)'} ago`, { browser: 'lists-update' });
  try {
    const upd = await require('./updater').check();
    add('novaos', 'NovaOS itself up to date', !upd.available && !upd.error, upd.available ? 'high' : 'medium',
      upd.available ? `NovaOS ${upd.latest.version} is available (you have ${upd.current})` : upd.error ? `Could not check: ${upd.error}` : `NovaOS ${upd.current} is the newest version (signed updates from github.com/${upd.repo})`,
      upd.available ? { app: 'updates' } : null);
  } catch (e) { /* ignore */ }
  const latest = await latestElectron();
  const cur = process.versions.electron;
  const behind = latest ? verBehind(cur, latest) : 0;
  add('engine', 'NovaOS engine (Electron / Chromium) up to date', behind < 2, behind >= 4 ? 'high' : 'medium',
    `Running Electron ${cur} (Chromium ${process.versions.chrome})` + (latest ? `, newest is ${latest}` : ' (could not check for a newer version: no internet)') +
    (behind >= 2 ? '. Old engines miss browser security fixes. Windows: run "Update NovaOS engine.bat". NovaOS system: build a new ISO.' : ''), null);
  const score = checks.filter(c => c.level !== 'info').length ? Math.round(100 * checks.filter(c => c.level !== 'info' && c.ok).length / checks.filter(c => c.level !== 'info').length) : 100;
  return { time: Date.now(), score, checks };
}

// =====================================================================
function register() {
  ipcMain.handle('sys', (e, action, ...a) => handleSys(e, action, a));
  ipcMain.handle('sys-auth', (e, pw, action, ...a) => { e.__pw = String(pw == null ? '' : pw); return handleSys(e, action, a); });
}
async function handleSys(e, action, a) {
    try {
      switch (action) {
        /* ---------------- store ---------------- */
        case 'store-backend': {
          if (isWin) { const r = await run('winget', ['--version'], { timeout: 15000 }); return { ok: r.ok, backend: 'winget', note: r.ok ? '' : 'winget (App Installer) is not installed. Get "App Installer" from the Microsoft Store.' }; }
          if (isLinux && hasCmd('apt-get') && fs.existsSync('/usr/local/sbin/novaos-admin')) return { ok: true, backend: 'debian', flatpak: hasCmd('flatpak') };
          return { ok: false, backend: 'none', note: 'The store works on the NovaOS system (ISO/installed) and on Windows.' };
        }
        case 'store-installed': {                       // a = [{deb, flatpak, winget}]
          const items = a[0] || [];
          const res = {};
          if (isWin) {
            const r = await run('winget', ['list', '--accept-source-agreements', '--disable-interactivity'], { timeout: 90000 });
            for (const it of items) if (it.winget && r.out.includes(it.winget)) res[it.winget] = true;
            return res;
          }
          const debs = items.map(i => i.deb).filter(Boolean);
          if (debs.length && hasCmd('dpkg-query')) {
            const r = await run('dpkg-query', ['-W', '-f=${Package} ${db:Status-Abbrev}\n', ...debs]);
            for (const l of r.out.split('\n')) { const [p, s] = l.split(' '); if (s && s.startsWith('ii')) res[p] = true; }
          }
          if (hasCmd('flatpak')) {
            const r = await run('flatpak', ['list', '--app', '--columns=application']);
            for (const l of r.out.split('\n')) if (l.trim()) res[l.trim()] = true;
          }
          return res;
        }
        case 'store-search': {
          const q = String(a[0] || '').trim().slice(0, 60);
          if (!q) return [];
          const out = [];
          if (isWin) {
            const r = await run('winget', ['search', q, '--accept-source-agreements', '--disable-interactivity'], { timeout: 60000 });
            const lines = r.out.split(/\r?\n/);
            const hi = lines.findIndex(l => /^Name\s+Id\s+Version/.test(l.replace(/^[^A-Za-z]*/, '')));
            if (hi >= 0) {
              const h = lines[hi].replace(/^[^A-Za-z]*/, ''); const offset = lines[hi].length - h.length;
              const iId = h.indexOf('Id'), iVer = h.indexOf('Version');
              for (const l of lines.slice(hi + 2)) {
                if (!l.trim()) continue;
                const name = l.slice(offset, offset + iId).trim(), id = l.slice(offset + iId, offset + iVer).trim().split(/\s/)[0];
                if (name && id) out.push({ name, id, desc: 'winget package ' + id, source: 'winget', winget: id });
              }
            }
            return out.slice(0, 60);
          }
          if (hasCmd('apt-cache')) {
            const r = await run('apt-cache', ['search', '--names-only', q]);
            for (const l of r.out.split('\n').filter(Boolean).slice(0, 40)) {
              const i = l.indexOf(' - ');
              if (i > 0) out.push({ name: l.slice(0, i), id: l.slice(0, i), desc: l.slice(i + 3), source: 'debian', deb: l.slice(0, i) });
            }
          }
          if (hasCmd('flatpak')) {
            const r = await run('flatpak', ['search', '--columns=name,description,application', q]);
            for (const l of r.out.split('\n').filter(Boolean).slice(0, 30)) {
              const [name, desc, app] = l.split('\t');
              if (app && /\./.test(app)) out.push({ name, id: app, desc, source: 'flathub', flatpak: app });
            }
          }
          return out;
        }
        case 'store-install':
        case 'store-remove': {
          const it = a[0] || {}, install = action === 'store-install';
          if (isWin) {
            if (!/^[\w.+-]+$/.test(it.winget || '')) return { id: null, error: 'Invalid package id' };
            return streamJob(e.sender, 'winget', install
              ? ['install', '--id', it.winget, '-e', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity']
              : ['uninstall', '--id', it.winget, '-e', '--disable-interactivity']);
          }
          if (it.flatpak) return adminJob(e, install ? 'flatpak-install' : 'flatpak-remove', [it.flatpak]);
          if (it.deb) return adminJob(e, install ? 'pkg-install' : 'pkg-remove', [it.deb]);
          if (it.debFile) return adminJob(e, 'deb-install', [it.debFile]);
          return { id: null, error: 'Nothing to install' };
        }
        case 'deb-info': {
          const r = await run('dpkg-deb', ['-f', String(a[0]), 'Package', 'Version', 'Description', 'Installed-Size']);
          return r.ok ? { ok: true, text: r.out } : { ok: false, error: r.err };
        }
        case 'linux-apps': return linuxApps();
        case 'launch-linux': {
          const d = parseDesktop(String(a[0]));
          if (!d.Exec) return { ok: false, error: 'Cannot read app shortcut' };
          const p = spawn('sh', ['-c', d.Exec.replace(/%[fFuUdDnNickvm]/g, '').trim()], { detached: true, stdio: 'ignore', cwd: os.homedir() });
          p.on('error', () => {}); p.unref();
          return { ok: true };
        }

        /* ---------------- security ---------------- */
        case 'av-status': {
          if (isWin) return { platform: 'win32' };
          const inst = hasCmd('clamscan');
          const ver = inst ? (await run('clamscan', ['--version'])).out.trim() : '';
          const daemon = (await run('systemctl', ['is-active', 'clamav-daemon'])).out.trim() === 'active';
          const fresh = (await run('systemctl', ['is-active', 'clamav-freshclam'])).out.trim() === 'active';
          return { installed: inst, version: ver, daemon, freshclam: fresh, watching: !!watcher, admin: fs.existsSync('/usr/local/sbin/novaos-admin') };
        }
        case 'av-watch': return setDownloadWatch(!!a[0], e.sender);
        case 'av-job': {                       // av-update | av-scan <path> | av-realtime on/off | quarantine-* | fw-*
          const allowed = ['av-update', 'av-scan', 'av-realtime', 'quarantine-list', 'quarantine-restore', 'quarantine-delete',
            'fw-status', 'fw-enable', 'fw-disable', 'fw-allow', 'fw-deny', 'fw-delete', 'fw-default', 'dns-protect', 'auto-updates', 'novaos-update'];
          if (!allowed.includes(a[0])) return { id: null, error: 'Not allowed' };
          return adminJob(e, a[0], a.slice(1));
        }

        case 'sec-audit': return await securityAudit();
        case 'admin-action': {                 // update | drivers | firmware | wine (NovaOS Update, Device Manager)
          if (!['update', 'drivers', 'firmware', 'wine'].includes(a[0])) return { id: null, error: 'Not allowed' };
          return adminJob(e, a[0], a[1] ? [a[1]] : []);
        }

        /* ---------------- network ---------------- */
        case 'net-info': return await netInfo();
        case 'wifi-list': {
          await run('nmcli', ['device', 'wifi', 'rescan']);
          const r = await run('nmcli', ['-t', '-f', 'IN-USE,SSID,SIGNAL,SECURITY', 'device', 'wifi', 'list']);
          const seen = new Set();
          return r.out.split('\n').filter(Boolean).map(nmSplit).map(([u, ssid, sig, sec]) => ({ active: u === '*', ssid, signal: +sig, security: sec }))
            .filter(w => w.ssid && !seen.has(w.ssid) && seen.add(w.ssid)).sort((x, y) => y.signal - x.signal);
        }
        case 'net': {
          const [op, ...p] = a;
          let args;
          switch (op) {
            case 'wifi-connect': if (!valid.name(p[0])) throw new Error('Invalid network name'); args = ['device', 'wifi', 'connect', p[0]].concat(p[1] ? ['password', String(p[1])] : []); break;
            case 'wifi-radio': args = ['radio', 'wifi', p[0] ? 'on' : 'off']; break;
            case 'disconnect': if (!/^[\w.-]+$/.test(p[0])) throw new Error('Invalid device'); args = ['device', 'disconnect', p[0]]; break;
            case 'connect': if (!/^[\w.-]+$/.test(p[0])) throw new Error('Invalid device'); args = ['device', 'connect', p[0]]; break;
            case 'ipv4': {                               // con, method auto|manual, address/prefix, gateway, dns (comma list)
              const [con, method, addr, gw, dns] = p;
              if (!valid.name(con)) throw new Error('Invalid connection');
              if (method === 'auto') { args = ['connection', 'modify', con, 'ipv4.method', 'auto', 'ipv4.addresses', '', 'ipv4.gateway', '']; if (!dns) args.push('ipv4.dns', ''); }
              else {
                if (!valid.ip4cidr(addr)) throw new Error('IP address must look like 192.168.1.50/24');
                if (gw && !valid.ip4(gw)) throw new Error('Invalid gateway');
                args = ['connection', 'modify', con, 'ipv4.method', 'manual', 'ipv4.addresses', addr, 'ipv4.gateway', gw || ''];
              }
              if (dns) { const list = dns.split(/[ ,]+/).filter(Boolean); if (!list.every(valid.ip4)) throw new Error('Invalid DNS server'); args.push('ipv4.dns', list.join(',')); }
              break;
            }
            case 'ipv6': { if (!valid.name(p[0]) || !['auto', 'disabled', 'ignore'].includes(p[1])) throw new Error('Invalid setting'); args = ['connection', 'modify', p[0], 'ipv6.method', p[1]]; break; }
            case 'up': if (!valid.name(p[0])) throw new Error('Invalid connection'); args = ['connection', 'up', p[0]]; break;
            default: throw new Error('Unknown network action');
          }
          const r = await run('nmcli', args, { timeout: 45000 });
          return r.ok ? { ok: true, out: r.out } : { ok: false, error: (r.err || r.out).trim() };
        }
        case 'hostname': if (!/^[A-Za-z0-9-]{1,63}$/.test(a[0] || '')) return { id: null, error: 'Use letters, numbers and - only' }; return adminJob(e, 'hostname', [a[0]]);

        /* ---------------- display / sound / keyboard / time / power ---------------- */
        case 'display-get': {
          if (!hasCmd('xrandr') || !process.env.DISPLAY) return { ok: false, error: 'Display settings work inside the NovaOS session.' };
          const r = await run('xrandr', ['--query']);
          const outputs = []; let cur = null;
          for (const l of r.out.split('\n')) {
            let m = l.match(/^(\S+) connected( primary)?/);
            if (m) { cur = { name: m[1], primary: !!m[2], modes: [], current: '' }; outputs.push(cur); continue; }
            if (/^\S/.test(l)) { cur = null; continue; }
            m = l.match(/^\s+(\d+x\d+)\s+(.*)$/);
            if (cur && m) { cur.modes.push(m[1]); if (m[2].includes('*')) cur.current = m[1]; }
          }
          return { ok: true, outputs };
        }
        case 'display-set': {
          if (!/^[\w.-]+$/.test(a[0]) || !/^\d+x\d+$/.test(a[1])) return { ok: false, error: 'Invalid' };
          const r = await run('xrandr', ['--output', a[0], '--mode', a[1]]);
          return { ok: r.ok, error: r.err };
        }
        case 'sound-get': {
          if (hasCmd('pactl')) {
            const sinks = (await run('pactl', ['list', 'short', 'sinks'])).out.split('\n').filter(Boolean).map(l => l.split('\t')[1]);
            const def = (await run('pactl', ['get-default-sink'])).out.trim();
            const vol = (await run('pactl', ['get-sink-volume', '@DEFAULT_SINK@'])).out.match(/(\d+)%/);
            const mute = (await run('pactl', ['get-sink-mute', '@DEFAULT_SINK@'])).out.includes('yes');
            return { ok: true, sinks, def, volume: vol ? +vol[1] : 50, mute };
          }
          if (hasCmd('amixer')) { const m = (await run('amixer', ['sget', 'Master'])).out.match(/\[(\d+)%\].*\[(on|off)\]/); return { ok: true, sinks: [], volume: m ? +m[1] : 50, mute: m ? m[2] === 'off' : false }; }
          return { ok: false, error: 'No sound system found' };
        }
        case 'sound-set': {
          const { volume, mute, sink } = a[0] || {};
          if (hasCmd('pactl')) {
            if (sink && /^[\w.-]+$/.test(sink)) await run('pactl', ['set-default-sink', sink]);
            if (volume != null) await run('pactl', ['set-sink-volume', '@DEFAULT_SINK@', Math.max(0, Math.min(150, +volume)) + '%']);
            if (mute != null) await run('pactl', ['set-sink-mute', '@DEFAULT_SINK@', mute ? '1' : '0']);
          } else if (hasCmd('amixer')) {
            if (volume != null) await run('amixer', ['-q', 'sset', 'Master', Math.round(volume) + '%']);
            if (mute != null) await run('amixer', ['-q', 'sset', 'Master', mute ? 'mute' : 'unmute']);
          }
          return { ok: true };
        }
        case 'keyboard-set': {
          const layouts = String(a[0] || 'us').split(',').filter(x => /^[a-z]{2,3}$/.test(x));
          if (!layouts.length || !hasCmd('setxkbmap')) return { ok: false, error: 'Keyboard settings work inside the NovaOS session.' };
          const r = await run('setxkbmap', ['-layout', layouts.join(','), '-option', '', '-option', 'grp:alt_shift_toggle']);
          return { ok: r.ok, error: r.err };
        }
        case 'time-info': {
          if (!hasCmd('timedatectl')) return { ok: false, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
          const r = await run('timedatectl', ['show']);
          const o = {}; for (const l of r.out.split('\n')) { const i = l.indexOf('='); if (i > 0) o[l.slice(0, i)] = l.slice(i + 1); }
          const zones = (await run('timedatectl', ['list-timezones'])).out.split('\n').filter(Boolean);
          return { ok: true, tz: o.Timezone, ntp: o.NTP === 'yes', synced: o.NTPSynchronized === 'yes', zones };
        }
        case 'time-job': {
          if (a[0] === 'timezone' && fs.existsSync('/usr/share/zoneinfo/' + a[1]) && /^[\w/+-]+$/.test(a[1])) return adminJob(e, 'timezone', [a[1]]);
          if (a[0] === 'ntp' && ['on', 'off'].includes(a[1])) return adminJob(e, 'ntp', [a[1]]);
          return { id: null, error: 'Invalid' };
        }
        case 'suspend': { const r = await run('systemctl', ['suspend']); return { ok: r.ok, error: r.err }; }
        case 'set-password': return adminJob(e, 'set-password', [], String(a[0] || ''));

        /* ---------------- Task Manager ---------------- */
        case 'perf': {
          return { cpu: cpuPercent(), cores: os.cpus().length, cpuModel: (os.cpus()[0] || {}).model, memTotal: os.totalmem(), memFree: os.freemem(), disk: diskInfo(), net: netBytes(), uptime: os.uptime(), load: os.loadavg() };
        }
        case 'processes': {
          if (isWin) {
            const r = await run('tasklist', ['/fo', 'csv', '/nh']);
            return r.out.split(/\r?\n/).filter(Boolean).map(l => { const c = l.split('","').map(x => x.replace(/"/g, '')); return { pid: +c[1], name: c[0], user: '', cpu: null, mem: parseInt(c[4].replace(/\D/g, '')) * 1024 }; });
          }
          const r = await run('ps', ['-eo', 'pid=,user=,pcpu=,rss=,comm=,args=', '--sort=-pcpu']);
          return r.out.split('\n').filter(Boolean).map(l => {
            const m = l.trim().match(/^(\d+)\s+(\S+)\s+([\d.]+)\s+(\d+)\s+(\S+)\s+(.*)$/);
            return m && { pid: +m[1], user: m[2], cpu: +m[3], mem: +m[4] * 1024, name: m[5], cmd: m[6].slice(0, 200) };
          }).filter(p => p && p.name !== 'ps');
        }
        case 'kill': {
          const pid = parseInt(a[0]);
          if (!(pid > 1) || pid === process.pid) return { ok: false, error: 'This process cannot be ended' };
          if (isWin) { const r = await run('taskkill', ['/PID', String(pid), '/F']); return { ok: r.ok, error: r.err }; }
          try { process.kill(pid, 'SIGTERM'); return { ok: true }; }
          catch (err) { return { ok: false, error: err.code === 'EPERM' ? 'Access denied: this is a system process.' : err.message }; }
        }
        case 'services': {
          if (isWin) return { ok: false, error: 'windows' };
          const r = await run('systemctl', ['list-units', '--type=service', '--all', '--no-legend', '--plain', '--no-pager']);
          return { ok: true, services: r.out.split('\n').filter(Boolean).map(l => { const p = l.trim().split(/\s+/); return { name: p[0], load: p[1], active: p[2], sub: p[3], desc: p.slice(4).join(' ') }; }).filter(s => s.name.endsWith('.service')) };
        }
        case 'service-job': {
          if (!['start', 'stop', 'restart'].includes(a[0]) || !/^[\w@.:-]+\.service$/.test(a[1] || '')) return { id: null, error: 'Invalid' };
          return adminJob(e, 'svc', [a[0], a[1]]);
        }

        /* ---------------- Windows host: open Windows tools ---------------- */
        case 'win-open': {
          const t = WIN_TARGETS[a[0]];
          if (!isWin || !t) return { ok: false };
          const p = spawn(t[0], t[1], { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref();
          return { ok: true };
        }
        default: return { ok: false, error: 'Unknown action ' + action };
      }
    } catch (err) { return { ok: false, id: null, error: err.message }; }
}

module.exports = { register, adminJob, watching: () => !!watcher };
