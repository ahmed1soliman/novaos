/* ============ Admin job helper (updates / drivers / firmware) ============ */
const AdminJob = (() => {
  const outs = new Map(), dones = new Map();
  if (window.nova && window.nova.onAdminOutput) {
    window.nova.onAdminOutput((id, t) => { const f = outs.get(id); if (f) f(t); });
    window.nova.onAdminDone((id, code) => { const f = dones.get(id); if (f) { f(code); outs.delete(id); dones.delete(id); } });
  }
  /* what each protected action does, shown in the password prompt */
  const WHY = {
    'pkg-install': 'install an app', 'pkg-remove': 'remove an app', 'deb-install': 'install a .deb package', 'flatpak-install': 'install an app from Flathub',
    'flatpak-remove': 'remove an app', 'drivers': 'install drivers', 'fw-disable': 'turn OFF the firewall', 'fw-allow': 'open a port in the firewall',
    'fw-deny': 'block a port in the firewall', 'fw-delete': 'delete a firewall rule', 'fw-default': 'change the firewall policy',
    'dns-protect': 'change protective DNS', 'auto-updates': 'change automatic updates', 'av-realtime': 'change the antivirus service',
    'quarantine-restore': 'restore a file from quarantine', 'hostname': 'rename this computer', 'timezone': 'change the time zone',
    'ntp': 'change internet time', 'svc': 'start or stop a system service', 'set-password': 'change your password'
  };
  function describe(action, args) {
    const real = action === 'av-job' || action === 'admin-action' || action === 'time-job' || action === 'service-job' ? args[0] : action;
    const key = action === 'time-job' ? args[0] : action === 'service-job' ? 'svc' : action === 'store-install' ? (args[0] && args[0].debFile ? 'deb-install' : 'pkg-install') : action === 'store-remove' ? 'pkg-remove' : real;
    return WHY[key] || 'make a system change';
  }
  async function askPassword(action, args) {
    const live = window.nova && window.nova.info && window.nova.info.isLive;
    return Dialog.prompt('Administrator permission', `🛡️ NovaOS needs your password to ${describe(action, args)}.` + (live ? '  (On the NovaOS USB stick the password is: live)' : ''), '', 'password');
  }

  /* run(action, arg, onText): NovaOS Update / Device Manager jobs */
  function run(action, arg, onText) {
    return new Promise(async res => {
      if (!window.nova) { onText && onText('Not available in the browser version of NovaOS.\n'); return res('unavailable'); }
      if (window.nova.info.platform !== 'win32' && window.nova.sys) return res(await runSys(onText, 'admin-action', action, ...(arg ? [arg] : [])));
      const r = await window.nova.admin(action, arg);
      if (r.external) return res('external');
      if (!r.id) { onText && onText((r.error || 'Failed') + '\n'); return res('error'); }
      outs.set(r.id, t => onText && onText(t));
      dones.set(r.id, code => res(code));
    });
  }
  /* runSys(onText, sysAction, ...args): jobs started through window.nova.sys (store, security ...).
     Asks for the administrator password when the action needs it. */
  function runSys(onText, action, ...args) {
    return new Promise(async res => {
      if (!window.nova || !window.nova.sys) { onText && onText('Not available in the browser version of NovaOS.\n'); return res('unavailable'); }
      let r = await window.nova.sys(action, ...args);
      if (r && r.needPassword) {
        const pw = await askPassword(action, args);
        if (pw == null) { onText && onText('Cancelled: the administrator password was not given.\n'); return res('cancelled'); }
        r = await window.nova.sysAuth(pw, action, ...args);
      }
      if (!r || !r.id) { onText && onText(((r && r.error) || 'Failed') + '\n'); return res('error'); }
      let text = '';
      outs.set(r.id, t => { text += t; onText && onText(t); });
      dones.set(r.id, code => {
        if (code !== 0 && /incorrect password|Sorry, try again/i.test(text)) toast('Administrator permission', 'Wrong password. Nothing was changed.');
        res(code);
      });
    });
  }
  /* capture(action, ...args) -> Promise<{ code, text }> (collects all output) */
  async function capture(action, ...args) {
    let text = '';
    const code = await runSys(t => { text += t; }, action, ...args);
    return { code, text };
  }
  return { run, runSys, capture };
})();

function consoleBox() {
  const pre = el('pre', { style: { background: '#0c0c0c', color: '#ccc', fontFamily: 'var(--mono)', fontSize: '12px', padding: '10px', borderRadius: '6px', height: '170px', overflow: 'auto', margin: '10px 0 0', whiteSpace: 'pre-wrap', userSelect: 'text' } });
  pre.add = (t) => { pre.textContent += t.replace(/\r(?!\n)/g, '\n'); if (pre.textContent.length > 60000) pre.textContent = pre.textContent.slice(-50000); pre.scrollTop = pre.scrollHeight; };
  return pre;
}

/* ============ Device Manager ============ */
registerApp('devmgr', {
  name: 'Device Manager', icon: '🖥️', single: true,
  launch() {
    const nova = window.nova, onWindows = nova && nova.info.platform === 'win32';
    const tree = el('div', { class: 'scroll', style: { padding: '8px 12px' } });
    const out = consoleBox(); out.style.display = 'none';
    const status = el('div', { class: 'statusbar' }, 'Reading devices…');
    const btn = (t, fn) => el('button', { onclick: fn }, t);
    const bar = el('div', { class: 'toolbar' },
      btn('⟳ Scan for hardware changes', load),
      onWindows ? btn('🪟 Windows Device Manager', () => nova.admin('devmgr')) : btn('🔍 Install missing drivers', () => job('drivers', 'Searching for drivers that match your hardware…')),
      onWindows ? btn('⬆ Driver updates (Windows Update)', () => nova.admin('drivers')) : btn('⬆ Update device firmware', () => job('firmware', 'Checking vendor firmware updates (LVFS)…')));
    const root = el('div', { class: 'app-fill' }, bar, tree, el('div', { style: { padding: '0 12px 8px' } }, out), status);
    const win = WM.create({ app: 'devmgr', title: 'Device Manager', icon: '🖥️', width: 760, height: 580, content: root });

    const statusIcon = { ok: '✅', available: '🟡', missing: '⚠️', problem: '⚠️', usb: '🔌' };
    async function load() {
      tree.innerHTML = '';
      if (!nova) { tree.append(el('p', {}, 'Device Manager needs the NovaOS app ("Start NovaOS.bat") or the NovaOS ISO. The browser version cannot see your hardware.')); status.textContent = ''; return; }
      status.textContent = 'Reading devices…';
      const r = await nova.devices();
      if (!r.ok) { tree.append(el('p', {}, r.error)); status.textContent = ''; return; }
      const groups = {};
      for (const d of r.devices) (groups[d.cls || 'Other'] = groups[d.cls || 'Other'] || []).push(d);
      const problems = r.devices.filter(d => d.status === 'missing' || d.status === 'problem').length;
      tree.append(el('div', { style: { fontWeight: '600', margin: '4px 0 10px' } }, '🖥️  ' + (nova.info.hostname || 'This PC') + `  —  ${r.devices.length} devices`));
      for (const cls of Object.keys(groups).sort()) {
        const items = el('div', { style: { paddingLeft: '22px' } });
        for (const d of groups[cls]) {
          items.append(el('div', { style: { padding: '3px 0' }, title: [d.vendor, d.bus, d.driver && 'Driver: ' + d.driver, d.module && 'Module: ' + d.module].filter(Boolean).join('\n') },
            (statusIcon[d.status] || '•') + '  ' + d.name,
            el('span', { style: { color: 'var(--fg2)', marginLeft: '8px', fontSize: '11px' } },
              d.status === 'ok' ? (d.driver || '') : d.status === 'missing' ? 'no driver' : d.status === 'available' ? 'driver available: ' + d.module : d.status === 'problem' ? 'has a problem' : '')));
        }
        let open = (cls !== 'USB device');
        const head = el('div', { style: { padding: '4px 0', cursor: 'default', fontWeight: '600' } });
        const upd = () => { head.textContent = (open ? '▾ ' : '▸ ') + cls + ` (${groups[cls].length})`; items.style.display = open ? '' : 'none'; };
        head.onclick = () => { open = !open; upd(); };
        upd();
        tree.append(head, items);
      }
      if (r.suggestions && r.suggestions.length) tree.append(el('div', { class: 'set-card', style: { marginTop: '12px' } }, el('div', {}, 'Suggested driver packages for your hardware', el('small', {}, r.suggestions.join(', '))), el('button', { class: 'btn primary', onclick: () => job('drivers', 'Installing suggested drivers…') }, 'Install')));
      status.textContent = problems ? `${problems} device(s) without a working driver` : 'All devices have drivers';
      if (!onWindows) status.textContent += '   |   NovaOS uses Linux drivers (Windows .sys drivers only work inside Windows)';
    }
    async function job(action, title) {
      out.style.display = ''; out.textContent = ''; out.add(title + '\n');
      const code = await AdminJob.run(action, null, t => out.add(t));
      out.add(code === 0 ? '\n✔ Finished.\n' : code === 'external' ? '' : `\n✖ Finished with errors (${code}).\n`);
      if (code === 0) load();
    }
    load();
    return win;
  }
});
