// =====================================================================
//  NovaOS updater (NovaOS 1.5)
//  Every release on GitHub (ahmed1soliman/novaos) contains:
//     latest.json + latest.json.sig          version, file name, SHA-256, Electron version
//     novaos-<ver>.tar.gz + .tar.gz.sig       the NovaOS files
//  Signatures are Ed25519, made by GitHub Actions with the secret key that
//  only exists on the owner's PC and in GitHub Secrets. NovaOS checks every
//  signature with the public key below BEFORE using anything it downloaded.
//
//  * NovaOS system (ISO / installed): the root helper does the update
//    (novaos-admin novaos-update), also automatically every day.
//  * NovaOS on Windows: this file downloads, verifies, installs the files and
//    updates the Electron engine with npm; then NovaOS restarts.
// =====================================================================
const { app, ipcMain, net } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');

const REPO = 'ahmed1soliman/novaos';
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAO4wL3xsEwnnP9ajmwSUMyFvmSDhJQSLGjAEUNnN1Ik8=
-----END PUBLIC KEY-----`;
const BASE = process.env.NOVAOS_UPDATE_BASE || `https://github.com/${REPO}/releases`;   // override only for testing
const ROOT = path.join(__dirname, '..');                 // NovaOS folder (contains package.json)
const isWin = process.platform === 'win32';

let win = null, state = { checked: 0, current: null, latest: null, available: false, error: null, installing: false, done: false };

function currentVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; } catch (e) { return app.getVersion(); }
}
function newer(a, b) {           // is version a newer than b ?  (1.10.0 > 1.9.3)
  const pa = String(a).split('.').map(n => parseInt(n) || 0), pb = String(b).split('.').map(n => parseInt(n) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
}
function verify(data, sigB64) {
  try { return crypto.verify(null, Buffer.isBuffer(data) ? data : Buffer.from(data), PUBLIC_KEY, Buffer.from(String(sigB64).trim(), 'base64')); }
  catch (e) { return false; }
}
async function get(url, binary) {
  const r = await net.fetch(url, { headers: { 'User-Agent': 'NovaOS-updater' }, cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url.split('/').pop()}`);
  return binary ? Buffer.from(await r.arrayBuffer()) : await r.text();
}
function send(ch, v) { if (win && !win.isDestroyed()) win.webContents.send(ch, v); }
function log(t) { send('update-progress', t); }

/* check(): download + verify the signed manifest */
async function check() {
  state.current = currentVersion();
  try {
    const [manifestText, sig] = await Promise.all([get(`${BASE}/latest/download/latest.json`), get(`${BASE}/latest/download/latest.json.sig`)]);
    if (!verify(manifestText, sig)) throw new Error('The update information has an INVALID signature and was rejected.');
    const m = JSON.parse(manifestText);
    if (!/^\d+\.\d+\.\d+$/.test(m.version) || !/^novaos-[\d.]+\.tar\.gz$/.test(m.tarball) || !/^[a-f0-9]{64}$/.test(m.sha256)) throw new Error('Update information is malformed.');
    state = { ...state, checked: Date.now(), latest: m, available: newer(m.version, state.current), error: null };
  } catch (e) {
    state = { ...state, checked: Date.now(), error: /HTTP 404/.test(e.message) ? 'No NovaOS release has been published yet.' : e.message };
  }
  if (state.available) send('update-available', { version: state.latest.version, notes: state.latest.notes || '' });
  return status();
}
function status() { return { ...state, current: state.current || currentVersion(), repo: REPO }; }

function sh(cmd, args, opts = {}) {
  return new Promise(res => {
    const p = spawn(cmd, args, { shell: isWin && /^npm/.test(cmd), windowsHide: true, ...opts });
    p.stdout && p.stdout.on('data', d => log(String(d)));
    p.stderr && p.stderr.on('data', d => log(String(d)));
    p.on('error', e => { log('Error: ' + e.message + '\n'); res(-1); });
    p.on('close', code => res(code));
  });
}

/* install(): Windows / development copy (the NovaOS system uses novaos-admin instead) */
async function install() {
  if (process.platform === 'linux' && fs.existsSync('/usr/local/sbin/novaos-admin')) return { ok: false, system: true };   // NovaOS system: root helper installs
  if (state.installing) return { ok: false, error: 'An update is already being installed' };
  if (!state.latest || !state.available) await check();
  if (!state.available) return { ok: false, error: state.error || 'NovaOS is already up to date.' };
  const m = state.latest;
  state.installing = true;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'novaos-update-'));
  try {
    log(`Downloading NovaOS ${m.version}…\n`);
    const url = `${BASE}/download/v${m.version}/${m.tarball}`;
    const [tar, sig] = await Promise.all([get(url, true), get(url + '.sig')]);
    log(`Downloaded ${(tar.length / 1048576).toFixed(1)} MB. Checking the signature…\n`);
    if (!verify(tar, sig)) throw new Error('The update file has an INVALID signature. It was NOT installed.');
    if (crypto.createHash('sha256').update(tar).digest('hex') !== m.sha256) throw new Error('The update file is damaged (checksum mismatch). It was NOT installed.');
    log('✔ Signature and checksum are valid (published by the NovaOS owner).\n');
    const tarPath = path.join(tmp, m.tarball), out = path.join(tmp, 'x');
    fs.writeFileSync(tarPath, tar); fs.mkdirSync(out);
    if (await sh('tar', ['-xzf', tarPath, '-C', out]) !== 0) throw new Error('Could not unpack the update');
    if (!fs.existsSync(path.join(out, 'package.json')) || !fs.existsSync(path.join(out, 'app', 'index.html'))) throw new Error('The update package is incomplete');
    // keep a backup of the current version so it can be restored
    const backup = path.join(ROOT, '.backup-' + currentVersion());
    fs.rmSync(backup, { recursive: true, force: true }); fs.mkdirSync(backup);
    for (const item of ['app', 'electron', 'iso', 'package.json']) if (fs.existsSync(path.join(ROOT, item))) fs.cpSync(path.join(ROOT, item), path.join(backup, item), { recursive: true });
    log('Installing new files (your files and settings are not touched)…\n');
    for (const item of fs.readdirSync(out)) {
      if (['node_modules', 'signing-key'].includes(item) || item.startsWith('.')) continue;
      fs.rmSync(path.join(ROOT, item), { recursive: true, force: true });
      fs.cpSync(path.join(out, item), path.join(ROOT, item), { recursive: true });
    }
    if (m.electron && m.electron !== process.versions.electron) {
      if (isWin) {
        // Windows cannot replace electron.exe while it runs: "Start NovaOS.bat" does it before the next start
        fs.writeFileSync(path.join(ROOT, '.engine-update'), m.electron);
        log(`The browser engine will be updated to Electron ${m.electron} when NovaOS restarts.\n`);
      } else {
        log(`Updating the browser engine: Electron ${process.versions.electron} → ${m.electron}…\n`);
        let code = await sh('npm', ['install', '--no-audit', '--no-fund', `electron@${m.electron}`], { cwd: ROOT });
        if (code === 0) code = await sh(process.execPath.includes('electron') ? 'node' : process.execPath, [path.join(ROOT, 'node_modules', 'electron', 'install.js')], { cwd: ROOT });
        if (code !== 0) log('⚠ The engine update did not finish. NovaOS still works; it will try again with the next update.\n');
      }
    }
    state = { ...state, installing: false, done: true, available: false };
    log(`\n✔ NovaOS ${m.version} is installed. Restart NovaOS to start using it.\n`);
    return { ok: true, version: m.version };
  } catch (e) {
    state.installing = false;
    log('\n✖ ' + e.message + '\n');
    return { ok: false, error: e.message };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function setup(mainWindow) {
  win = mainWindow;
  setTimeout(() => check().catch(() => {}), 90 * 1000);        // first check 1.5 minutes after start
  setInterval(() => check().catch(() => {}), 24 * 3600e3);       // then every day
}
function register() {
  ipcMain.handle('updater', async (_e, action) => {
    if (action === 'status') return status();
    if (action === 'check') return check();
    if (action === 'install') return install();
    if (action === 'restart') {
      const bat = path.join(ROOT, 'Start NovaOS.bat');
      if (isWin && fs.existsSync(bat)) {             // restart through the launcher so a pending engine update is applied
        spawn('cmd.exe', ['/c', 'start', '""', bat], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true }).unref();
        app.exit(0);
      } else { app.relaunch(); app.exit(0); }
      return true;
    }
    return null;
  });
}
module.exports = { register, setup, check, status, verify, newer, REPO, PUBLIC_KEY };
