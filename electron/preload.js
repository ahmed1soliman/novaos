// Safe bridge between NovaOS (web page) and the Electron host
const { contextBridge, ipcRenderer } = require('electron');

const info = ipcRenderer.sendSync('sys-info');
const listeners = { out: [], done: [], threat: [], perm: [], blocked: [], download: [], openUrl: [], updAvail: [], updProg: [] };
ipcRenderer.on('admin-out', (_e, id, text) => listeners.out.forEach(f => f(id, text)));
ipcRenderer.on('admin-done', (_e, id, code) => listeners.done.forEach(f => f(id, code)));
ipcRenderer.on('threat', (_e, t) => listeners.threat.forEach(f => f(t)));
ipcRenderer.on('perm-request', (_e, r) => listeners.perm.forEach(f => f(r)));
ipcRenderer.on('browser-blocked', (_e, r) => listeners.blocked.forEach(f => f(r)));
ipcRenderer.on('browser-download', (_e, r) => listeners.download.forEach(f => f(r)));
ipcRenderer.on('open-url', (_e, u) => listeners.openUrl.forEach(f => f(u)));
ipcRenderer.on('update-available', (_e, u) => listeners.updAvail.forEach(f => f(u)));
ipcRenderer.on('update-progress', (_e, t) => listeners.updProg.forEach(f => f(t)));

contextBridge.exposeInMainWorld('nova', {
  isElectron: true,
  info,                                   // platform, isSession, isLive, home, homeLetter, hasWine ...
  platform: info.platform,
  // real file system (synchronous; returns { ok, value, error })
  fs: (op, a, b) => ipcRenderer.sendSync('fs', op, a, b),
  openFile: (p) => ipcRenderer.invoke('open-file', p),          // runs .exe/.msi (native on Windows, Wine on NovaOS)
  programs: () => ipcRenderer.invoke('programs'),               // installed Windows programs
  launchProgram: (id) => ipcRenderer.invoke('launch-program', id),
  wineTool: (tool) => ipcRenderer.invoke('wine-tool', tool),        // 'uninstaller' | 'config' | 'control'
  extWindows: () => ipcRenderer.invoke('ext-windows'),          // Wine / X11 windows for the taskbar
  extWindow: (action, id) => ipcRenderer.invoke('ext-window', action, id),
  devices: () => ipcRenderer.invoke('devices'),
  admin: (action, arg) => ipcRenderer.invoke('admin', action, arg),
  onAdminOutput: (fn) => listeners.out.push(fn),
  onAdminDone: (fn) => listeners.done.push(fn),
  installSystem: () => ipcRenderer.invoke('install-system'),
  // NovaOS 1.2 system services (store, security, network, control panel, task manager)
  sys: (action, ...args) => ipcRenderer.invoke('sys', action, ...args),
  sysAuth: (password, action, ...args) => ipcRenderer.invoke('sys-auth', password, action, ...args),   // same, with the admin password
  onThreat: (fn) => listeners.threat.push(fn),
  // NovaOS 1.3 Nova Browser security
  browser: (action, arg) => ipcRenderer.invoke('browser', action, arg),   // cert | check | allow-once | clear | perms | perm-forget | lists | lists-update
  onPermissionRequest: (fn) => listeners.perm.push(fn),
  permReply: (id, allow, remember) => ipcRenderer.send('perm-reply', id, allow, remember),
  onBlocked: (fn) => listeners.blocked.push(fn),
  onDownload: (fn) => listeners.download.push(fn),
  onOpenUrl: (fn) => listeners.openUrl.push(fn),
  // NovaOS 1.5 self-update (signed releases from GitHub)
  updater: (action) => ipcRenderer.invoke('updater', action),          // status | check | install | restart
  onUpdateAvailable: (fn) => listeners.updAvail.push(fn),
  onUpdateProgress: (fn) => listeners.updProg.push(fn),
  power: (action) => ipcRenderer.send('power', action),         // 'shutdown' | 'restart' | 'dos'
  volume: (level) => ipcRenderer.send('volume', level),
  onCloseActive: (fn) => ipcRenderer.on('close-active', () => fn())
});
