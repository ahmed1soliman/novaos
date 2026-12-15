/* ============ NovaOS Update ============ */
registerApp('updates', {
  name: 'NovaOS Update', icon: '🔄', single: true,
  launch() {
    const nova = window.nova, onWindows = nova && nova.info.platform === 'win32';
    const body = el('div', { class: 'set-page', style: { padding: '20px 26px' } });
    const out = consoleBox();
    const win = WM.create({ app: 'updates', title: 'NovaOS Update', icon: '🔄', width: 760, height: 600, content: el('div', { class: 'app-fill' }, el('div', { class: 'scroll' }, body)) });
    const last = Store.get('lastUpdate', null);
    const head = el('div', { class: 'set-card', style: { justifyContent: 'flex-start', gap: '16px' } },
      el('div', { style: { fontSize: '40px' } }, '🔄'),
      el('div', { style: { flex: '1' } }, el('b', { style: { fontSize: '18px' } }, 'Check for updates'), el('small', {}, last ? 'Last checked: ' + formatDate(last) : 'Not checked yet')));
    const title = head.querySelector('b');
    const busy = (b) => $$('button.upd', body).forEach(x => x.disabled = b);

    async function job(action, label) {
      busy(true); title.textContent = label + '…'; out.textContent = '';
      const code = await AdminJob.run(action, null, t => out.add(t));
      busy(false);
      if (code === 'external') { title.textContent = 'Opened Windows Update'; return; }
      if (code === 0) { Store.set('lastUpdate', Date.now()); title.textContent = 'Done ✔'; head.querySelector('small').textContent = 'Last checked: ' + formatDate(Date.now()); }
      else title.textContent = 'Something went wrong (see details below)';
    }
    const row = (icon, t, sub, action, label, btnText) => el('div', { class: 'set-card' },
      el('div', {}, icon + '  ' + t, el('small', {}, sub)),
      el('button', { class: 'btn primary upd', onclick: () => job(action, label) }, btnText));

    body.append(el('h2', {}, 'NovaOS Update'), head);
    if (nova && nova.updater) body.append(novaosSection());
    if (!nova) {
      body.append(el('p', {}, 'Updates are available in the NovaOS app and on the NovaOS ISO / installed system, not in the browser version.'));
    } else if (onWindows) {
      body.append(el('p', { style: { color: 'var(--fg2)', lineHeight: '1.5' } }, 'NovaOS is running on top of Windows, so Windows Update keeps your system and drivers up to date.'),
        row('🪟', 'Windows Update', 'System, security and driver updates from Microsoft', 'update', 'Opening Windows Update', 'Open'),
        row('🔧', 'Optional driver updates', 'Extra drivers offered by Windows Update', 'drivers', 'Opening driver updates', 'Open'));
    } else {
      body.append(
        row('⬇', 'System updates', 'Security fixes, apps, Linux kernel and drivers (Debian)', 'update', 'Installing updates', 'Check & install'),
        row('🔧', 'Driver updates', 'Find and install drivers and firmware that match your hardware', 'drivers', 'Searching drivers', 'Find drivers'),
        row('💾', 'Firmware updates', 'BIOS/UEFI and device firmware from the hardware makers (LVFS, the same firmware Windows Update delivers)', 'firmware', 'Checking firmware', 'Check firmware'),
        row('🍷', 'Windows compatibility (Wine)', 'Update Wine so more Windows programs run', 'wine', 'Updating Wine', 'Update'),
        el('p', { style: { color: 'var(--fg2)', fontSize: '12px', lineHeight: '1.5' } }, 'Note: Windows .sys drivers only work inside the Windows kernel. NovaOS uses the matching Linux drivers for the same hardware, and shares the vendors\' firmware updates.'));
    }
    body.append(el('div', { style: { fontWeight: '600', marginTop: '14px' } }, 'Details'), out);
    return win;
  }
});

/* NovaOS's own updates: signed releases from GitHub */
function novaosSection() {
  const nova = window.nova, isSystem = nova.info.platform === 'linux' && nova.info.isSession;
  const box = el('div', { class: 'set-card', style: { flexDirection: 'column', alignItems: 'stretch', gap: '10px', borderLeft: '4px solid var(--accent)' } });
  const line = el('div'), sub = el('small', { style: { color: 'var(--fg2)' } }), btns = el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } });
  const out = consoleBox(); out.style.display = 'none'; out.style.height = '140px';
  box.append(el('div', { style: { display: 'flex', gap: '12px', alignItems: 'center' } }, el('div', { style: { fontSize: '30px' } }, '🔷'), el('div', { style: { flex: '1' } }, line, sub)), btns, out);
  const btn = (t, fn, primary) => el('button', { class: 'btn ' + (primary ? 'primary' : 'outline'), onclick: fn }, t);
  function show(st) {
    btns.innerHTML = '';
    if (st.available) {
      line.innerHTML = ''; line.append(el('b', {}, `NovaOS ${st.latest.version} is available`), ` (you have ${st.current})`);
      sub.textContent = (st.latest.notes || '').slice(0, 300) + (isSystem ? '  •  It installs itself automatically every day, or install it now.' : '');
      btns.append(btn('⬇ Install now', install, true));
    } else {
      line.innerHTML = ''; line.append(el('b', {}, `NovaOS ${st.current}`), st.error ? '' : ' is up to date ✔');
      sub.textContent = st.error ? 'Could not check for updates: ' + st.error : `Checked ${st.checked ? formatDate(st.checked) : 'never'}  •  Signed updates from github.com/${st.repo}`;
    }
    btns.append(btn('⟳ Check now', async () => { sub.textContent = 'Checking…'; show(await nova.updater('check')); }));
    if (st.done) btns.append(btn('↻ Restart NovaOS', () => isSystem ? Power.restart().catch(() => {}) : nova.updater('restart'), true));
  }
  async function install() {
    out.style.display = ''; out.textContent = '';
    btns.querySelectorAll('button').forEach(b => b.disabled = true);
    let ok;
    if (isSystem) ok = (await AdminJob.runSys(t => out.add(t), 'av-job', 'novaos-update', 'now')) === 0;
    else { const r = await nova.updater('install'); ok = r.ok; if (!r.ok && r.error) out.add('\n✖ ' + r.error + '\n'); }
    const st = await nova.updater('status');
    if (ok) { st.done = true; st.available = false; toast('NovaOS Update', 'Update installed. Restart NovaOS to use it.', 8000); }
    show(st);
  }
  nova.onUpdateProgress(t => { out.style.display = ''; out.add(t); });
  nova.updater('status').then(st => st.checked ? show(st) : nova.updater('check').then(show));
  line.textContent = 'NovaOS'; sub.textContent = 'Checking for NovaOS updates…';
  return box;
}

/* ============ Install NovaOS (to the hard disk) ============ */
registerApp('setup', {
  name: 'Install NovaOS', icon: '💿', single: true,
  launch() {
    const nova = window.nova, live = nova && nova.info.isLive;
    const body = el('div', { class: 'set-page', style: { padding: '22px 28px', lineHeight: '1.6' } });
    const win = WM.create({ app: 'setup', title: 'Install NovaOS', icon: '💿', width: 640, height: 560, content: el('div', { class: 'app-fill' }, el('div', { class: 'scroll' }, body)) });
    body.append(el('h2', {}, 'Install NovaOS on this PC'));
    if (!live) {
      body.append(el('p', {}, nova && nova.info.platform === 'win32'
        ? 'You are running NovaOS on Windows. To install NovaOS as the main system, build the NovaOS ISO (see README), put it on a USB stick with Rufus, start the PC from the USB stick and open "Install NovaOS" there.'
        : nova ? 'NovaOS is already installed on this computer.' : 'The installer works from the NovaOS ISO / USB stick only.'));
      return win;
    }
    body.append(
      el('p', {}, 'After installing, NovaOS starts by itself when the PC is switched on: first the NovaDOS screen, then the desktop.'),
      el('div', { class: 'set-card' }, el('div', {}, '🪟 Keep Windows (dual boot)', el('small', {}, 'Choose "Install alongside". At power-on a menu lets you pick NovaOS or Windows. Tip: free 30 GB or more first in Windows Disk Management (Shrink Volume).'))),
      el('div', { class: 'set-card' }, el('div', {}, '💽 Use a whole disk', el('small', {}, 'Choose "Erase disk". Everything on that disk is deleted.'))),
      el('p', { style: { color: '#f59e0b' } }, '⚠ Back up your files before installing. Changing disk partitions always carries some risk.'),
      el('button', { class: 'btn primary', style: { padding: '9px 24px' }, onclick: async () => {
        const r = await nova.installSystem();
        if (!r.ok) toast('Install NovaOS', r.error); else toast('Install NovaOS', 'The installer is opening…');
      } }, 'Start the installer'));
    return win;
  }
});
