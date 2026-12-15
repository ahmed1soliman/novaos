/* ============ Control Panel ============ */
registerApp('control', {
  name: 'Control Panel', icon: '🎛️', single: true,
  launch(args) {
    const nova = window.nova, onWindows = nova && nova.info.platform === 'win32', isNova = nova && nova.info.platform === 'linux';
    const body = el('div', { class: 'set-page', style: { padding: '18px 26px' } });
    const back = el('button', { class: 'btn outline', style: { marginBottom: '10px' }, onclick: () => show(null) }, '← All Control Panel items');
    const win = WM.create({ app: 'control', title: 'Control Panel', icon: '🎛️', width: 900, height: 620, content: el('div', { class: 'app-fill' }, el('div', { class: 'scroll' }, body)) });
    const card = (t, sub, ctl) => el('div', { class: 'set-card' }, el('div', {}, t, sub ? el('small', {}, sub) : null), ctl || null);
    const toggle = (on, fn) => { const b = el('button', { class: 'toggle' + (on ? ' on' : '') }); b.onclick = () => { b.classList.toggle('on'); fn(b.classList.contains('on')); }; return b; };
    const needNova = () => body.append(el('p', { style: { color: 'var(--fg2)' } }, 'This setting works on the NovaOS system (ISO or installed).'));

    // id, icon, title, description, NovaOS action, Windows target
    const ITEMS = [
      ['system', '🖥️', 'System', 'Computer info, memory, processor', null, 'system'],
      ['appearance', '🎨', 'Appearance', 'Background, colours, dark mode', () => launch('settings', { page: 'personal' }), null],
      ['display', '🖵', 'Display', 'Screen resolution', null, 'display'],
      ['sound', '🔊', 'Sound', 'Volume, output device', null, 'sound'],
      ['network', '📶', 'Network & Internet', 'Wi-Fi, Ethernet, IPv4/IPv6, DNS', () => launch('network'), null],
      ['security', '🛡️', 'Security Center', 'Antivirus and firewall', () => launch('security'), null],
      ['programs', '📦', 'Programs', 'Install or remove apps', () => launch('store'), 'programs'],
      ['windowsapps', '🪟', 'Windows programs', 'Install .exe / .msi programs', () => launch('installer'), null],
      ['devices', '🔌', 'Device Manager', 'Hardware and drivers', () => launch('devmgr'), null],
      ['updates', '🔄', 'NovaOS Update', 'System, driver and firmware updates', () => launch('updates'), null],
      ['datetime', '🕒', 'Date & Time', 'Time zone, internet time', null, 'datetime'],
      ['keyboard', '⌨️', 'Keyboard & Language', 'Keyboard layouts (English, Arabic…)', null, 'keyboard'],
      ['power', '🔋', 'Power', 'Shut down, restart, sleep', null, 'power'],
      ['users', '👤', 'User Accounts', 'Name, PIN, password', null, 'users'],
      ['taskmgr', '📊', 'Task Manager', 'Processes, performance, services', () => launch('taskmgr'), null],
      ['files', '📁', 'File Explorer', 'Your files and drives', () => launch('explorer', { path: '/:' }), null]
    ];

    function show(id) {
      body.innerHTML = '';
      if (!id) {
        body.append(el('h2', {}, 'Control Panel'), el('p', { style: { color: 'var(--fg2)', marginTop: '-8px' } }, 'Adjust your computer\'s settings'));
        const grid = el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '6px' } });
        for (const [iid, ic, title, desc, fn, wt] of ITEMS) {
          if (iid === 'windowsapps' && !nova) continue;
          grid.append(el('div', { class: 'recent-item', style: { padding: '10px', alignItems: 'flex-start' }, onclick: () => {
            if (onWindows && wt && !['system', 'users'].includes(iid)) return nova.sys('win-open', wt);
            if (fn) return fn();
            show(iid);
          } }, el('span', { style: { fontSize: '30px' } }, ic), el('div', {}, el('b', { style: { color: 'var(--accent)' } }, title), el('small', {}, desc))));
        }
        body.append(grid);
        return;
      }
      const item = ITEMS.find(x => x[0] === id);
      body.append(back, el('h2', {}, item[1] + ' ' + item[2]));
      PAGES[id]();
    }

    const PAGES = {
      async system() {
        const i = nova ? nova.info : null;
        const perf = nova && nova.sys ? await nova.sys('perf') : null;
        body.append(
          card('Operating system', '', el('span', {}, 'NovaOS 1.5' + (onWindows ? ' (running on Windows)' : isNova ? ' (Debian 13 base)' : ' (browser)'))),
          card('Computer name', '', el('span', {}, i ? i.hostname : '—')),
          card('Processor', '', el('span', {}, perf ? `${perf.cpuModel || ''} (${perf.cores} cores)` : `${navigator.hardwareConcurrency || '?'} cores`)),
          card('Memory (RAM)', '', el('span', {}, perf ? formatSize(perf.memTotal) : '—')),
          card('System disk', '', el('span', {}, perf && perf.disk ? `${formatSize(perf.disk.free)} free of ${formatSize(perf.disk.total)}` : '—')),
          card('Uptime', '', el('span', {}, perf ? Math.floor(perf.uptime / 3600) + ' h ' + Math.floor(perf.uptime % 3600 / 60) + ' min' : '—')),
          card('Screen', '', el('span', {}, `${screen.width} × ${screen.height}`)));
        if (onWindows) body.append(card('Windows system settings', '', el('button', { class: 'btn outline', onclick: () => nova.sys('win-open', 'system') }, 'Open')));
      },
      async display() {
        if (!isNova) return needNova();
        const r = await nova.sys('display-get');
        if (!r.ok) return body.append(el('p', {}, r.error));
        for (const o of r.outputs) {
          const sel = el('select', {}, ...o.modes.map(m => el('option', { value: m, selected: m === o.current }, m)));
          body.append(card('🖵 ' + o.name + (o.primary ? ' (main)' : ''), 'Current: ' + o.current, el('div', { style: { display: 'flex', gap: '6px' } }, sel,
            el('button', { class: 'btn primary', onclick: async () => {
              const old = o.current;
              const res = await nova.sys('display-set', o.name, sel.value);
              if (!res.ok) return toast('Display', res.error || 'Failed');
              if (!(await Dialog.confirm('Display', 'Keep this resolution?'))) await nova.sys('display-set', o.name, old);
              show('display');
            } }, 'Apply'))));
        }
      },
      async sound() {
        if (!isNova) {
          body.append(card('Volume', 'NovaOS volume control', el('input', { type: 'range', min: 0, max: 100, value: $('#qs-volume').value, oninput: e => { $('#qs-volume').value = e.target.value; } })));
          return;
        }
        const r = await nova.sys('sound-get');
        if (!r.ok) return body.append(el('p', {}, r.error));
        const vol = el('input', { type: 'range', min: 0, max: 150, value: r.volume, style: { width: '260px' } });
        const lbl = el('span', { style: { width: '44px', display: 'inline-block' } }, r.volume + '%');
        vol.oninput = () => { lbl.textContent = vol.value + '%'; nova.sys('sound-set', { volume: +vol.value }); };
        body.append(card('🔊 Volume', '', el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, vol, lbl)),
          card('🔇 Mute', '', toggle(r.mute, on => nova.sys('sound-set', { mute: on }))));
        if (r.sinks && r.sinks.length) body.append(card('🎧 Output device', '', el('select', { onchange: e => nova.sys('sound-set', { sink: e.target.value }) }, ...r.sinks.map(s => el('option', { value: s, selected: s === r.def }, s.replace(/^alsa_output\./, ''))))));
      },
      async datetime() {
        body.append(card('Current date and time', '', el('span', {}, new Date().toLocaleString())));
        if (!isNova) { body.append(card('Time zone', '', el('span', {}, Intl.DateTimeFormat().resolvedOptions().timeZone))); return; }
        const t = await nova.sys('time-info');
        if (!t.ok) return body.append(el('p', {}, 'timedatectl is not available.'));
        const tz = el('select', { style: { maxWidth: '260px' } }, ...t.zones.map(z => el('option', { value: z, selected: z === t.tz }, z)));
        body.append(
          card('🌍 Time zone', 'Egypt: Africa/Cairo', el('div', { style: { display: 'flex', gap: '6px' } }, tz, el('button', { class: 'btn primary', onclick: async () => {
            const r = await AdminJob.capture('time-job', 'timezone', tz.value); toast('Date & Time', r.code === 0 ? 'Time zone changed' : r.text || 'Failed'); show('datetime');
          } }, 'Set'))),
          card('🛰️ Set time automatically (internet time)', t.synced ? 'Synchronized' : 'Not synchronized', toggle(t.ntp, async on => { await AdminJob.capture('time-job', 'ntp', on ? 'on' : 'off'); })),
          card('24-hour clock', '', toggle(Settings.data.use24h, on => Settings.set('use24h', on))));
      },
      keyboard() {
        if (!isNova) return needNova();
        const all = [['us', 'English (US)'], ['gb', 'English (UK)'], ['ara', 'Arabic'], ['fr', 'French'], ['de', 'German'], ['es', 'Spanish'], ['it', 'Italian'], ['tr', 'Turkish'], ['ru', 'Russian']];
        const cur = Store.get('kb.layouts', 'us,ara').split(',');
        const boxes = all.map(([k, n]) => { const c = el('input', { type: 'checkbox', value: k }); c.checked = cur.includes(k); return el('label', { style: { display: 'flex', gap: '8px', padding: '4px 0' } }, c, n); });
        body.append(el('div', { class: 'set-card', style: { flexDirection: 'column', alignItems: 'flex-start' } }, el('div', {}, 'Keyboard layouts', el('small', {}, 'Switch between them with Alt + Shift')), ...boxes),
          el('button', { class: 'btn primary', onclick: async () => {
            const sel = boxes.map(b => b.querySelector('input')).filter(c => c.checked).map(c => c.value);
            if (!sel.length) return toast('Keyboard', 'Choose at least one layout');
            const r = await nova.sys('keyboard-set', sel.join(','));
            if (r.ok) { Store.set('kb.layouts', sel.join(',')); toast('Keyboard', 'Layouts saved: ' + sel.join(', ')); } else toast('Keyboard', r.error);
          } }, 'Save'));
      },
      power() {
        body.append(
          card('⏻ Shut down', '', el('button', { class: 'btn outline', onclick: () => Power.shutdown().catch(() => {}) }, 'Shut down')),
          card('↻ Restart', '', el('button', { class: 'btn outline', onclick: () => Power.restart().catch(() => {}) }, 'Restart')),
          card('🔒 Lock', '', el('button', { class: 'btn outline', onclick: () => Power.lock() }, 'Lock')),
          isNova ? card('🌙 Sleep', 'Saves power; press a key or the power button to wake up', el('button', { class: 'btn outline', onclick: () => nova.sys('suspend') }, 'Sleep')) : null,
          nova && nova.info.isSession ? card('C:\\> Exit to NovaDOS', 'Close the desktop and go back to the DOS screen', el('button', { class: 'btn outline', onclick: () => Power.toDos().catch(() => {}) }, 'Exit')) : null);
        if (onWindows) body.append(card('Windows power options', '', el('button', { class: 'btn outline', onclick: () => nova.sys('win-open', 'power') }, 'Open')));
      },
      users() {
        body.append(card('👤 Your name and PIN', 'Shown on the lock screen and Start menu', el('button', { class: 'btn outline', onclick: () => launch('settings', { page: 'accounts' }) }, 'Change')));
        if (isNova) {
          const p1 = el('input', { type: 'password', placeholder: 'New password' }), p2 = el('input', { type: 'password', placeholder: 'Repeat password' });
          body.append(el('div', { class: 'set-card' }, el('div', {}, '🔑 System password', el('small', {}, 'Used by NovaDOS and the Linux system (account: ' + nova.info.user + ')')),
            el('div', { style: { display: 'flex', gap: '6px' } }, p1, p2, el('button', { class: 'btn primary', onclick: async () => {
              if (p1.value !== p2.value) return toast('Password', 'The passwords do not match');
              const r = await AdminJob.capture('set-password', p1.value);
              p1.value = p2.value = '';
              toast('Password', r.code === 0 ? 'Password changed' : (r.text.trim() || 'Failed'));
            } }, 'Change'))));
        }
        if (onWindows) body.append(card('Windows accounts', '', el('button', { class: 'btn outline', onclick: () => nova.sys('win-open', 'users') }, 'Open')));
      }
    };
    show(args.page || null);
    return win;
  }
});
