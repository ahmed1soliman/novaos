/* ============ Settings app ============ */
registerApp('settings', {
  name: 'Settings', icon: '⚙️', single: true,
  launch(args) {
    const pages = { system: '🖥️ System', personal: '🎨 Personalization', accounts: '👤 Accounts', time: '🕒 Time & language', apps: '🧩 Apps', about: 'ℹ️ About' };
    let page = args.page || 'personal';
    const nav = el('div', { class: 'set-nav' });
    const content = el('div', { class: 'set-page' });
    const root = el('div', { class: 'set' }, nav, content);
    const win = WM.create({ app: 'settings', title: 'Settings', icon: '⚙️', width: 900, height: 600, content: root });

    const card = (title, sub, control) => el('div', { class: 'set-card' }, el('div', {}, title, sub ? el('small', {}, sub) : null), control);
    const toggle = (on, fn) => { const b = el('button', { class: 'toggle' + (on ? ' on' : '') }); b.onclick = () => { b.classList.toggle('on'); fn(b.classList.contains('on')); }; return b; };

    function renderNav() {
      nav.innerHTML = '';
      nav.append(el('div', { class: 'usr' }, el('div', { class: 'avatar' }, Settings.data.user[0].toUpperCase()), el('div', {}, el('b', {}, Settings.data.user), el('div', { style: { color: 'var(--fg2)', fontSize: '11px' } }, 'Local account'))));
      for (const [id, label] of Object.entries(pages)) nav.append(el('div', { class: 'it' + (id === page ? ' on' : ''), onclick: () => { page = id; render(); } }, label));
    }

    function render() {
      renderNav();
      content.innerHTML = '';
      content.append(el('h2', {}, pages[page].replace(/^\S+\s/, '')));
      const d = Settings.data;
      if (page === 'personal') {
        const walls = el('div', { class: 'swatches' });
        for (const [k, v] of Object.entries(WALLPAPERS)) walls.append(el('div', { class: 'wall-thumb' + (d.wallpaper === k ? ' on' : ''), style: { backgroundImage: v }, title: k, onclick: () => { Settings.set('wallpaper', k); render(); } }));
        content.append(el('div', { class: 'set-card', style: { flexDirection: 'column', alignItems: 'flex-start' } }, el('div', {}, 'Background', el('small', {}, 'Choose your desktop picture')), walls));
        const lockSel = el('select', { onchange: e => Settings.set('lockWallpaper', e.target.value) }, ...Object.keys(WALLPAPERS).map(k => el('option', { value: k, selected: d.lockWallpaper === k }, k)));
        content.append(card('Lock screen background', '', lockSel));
        content.append(card('Dark mode', 'Choose your app and system colour mode', toggle(d.theme === 'dark', on => Settings.set('theme', on ? 'dark' : 'light'))));
        const sw = el('div', { class: 'swatches' });
        for (const c of ACCENTS) sw.append(el('div', { class: 'swatch' + (d.accent === c ? ' on' : ''), style: { background: c }, onclick: () => { Settings.set('accent', c); render(); } }));
        sw.append(el('input', { type: 'color', value: d.accent, style: { width: '34px', height: '34px', padding: '0' }, onchange: e => { Settings.set('accent', e.target.value); render(); } }));
        content.append(el('div', { class: 'set-card', style: { flexDirection: 'column', alignItems: 'flex-start' } }, el('div', {}, 'Accent colour'), sw));
        content.append(card('Show desktop icons', '', toggle(d.showIcons, on => Settings.set('showIcons', on))));
      }
      if (page === 'accounts') {
        const name = el('input', { value: d.user });
        const pin = el('input', { type: 'password', value: d.pin, placeholder: 'No PIN' });
        content.append(card('Your name', 'Shown on the lock screen and Start menu', name));
        content.append(card('Sign-in PIN', 'Leave empty to sign in without a PIN', pin));
        content.append(el('button', { class: 'btn primary', onclick: () => {
          if (!name.value.trim()) return toast('Settings', 'Name cannot be empty');
          Settings.set('user', name.value.trim()); Settings.set('pin', pin.value); toast('Settings', 'Account updated', 1500); render();
        } }, 'Save'));
      }
      if (page === 'time') {
        content.append(card('24-hour clock', '', toggle(d.use24h, on => Settings.set('use24h', on))));
        content.append(card('Current date and time', '', el('div', {}, new Date().toLocaleString())));
        content.append(card('Time zone', '', el('div', {}, Intl.DateTimeFormat().resolvedOptions().timeZone)));
      }
      if (page === 'system') {
        content.append(card('Display', 'Resolution of this screen', el('div', {}, `${screen.width} × ${screen.height}`)));
        content.append(card('Storage', 'Space used by your files', el('div', {}, VFS.usageText())));
        content.append(card('Animations', 'Window open/close effects', toggle(d.animations, on => Settings.set('animations', on))));
        content.append(card('Reset files', 'Delete all files and restore the starter files', el('button', { class: 'btn outline', onclick: async () => { if (await Dialog.confirm('Reset', 'Delete ALL your files and restore the defaults?')) { VFS.reset(); toast('Settings', 'File system reset'); } } }, 'Reset')));
        content.append(card('Factory reset', 'Restore every setting and file to default', el('button', { class: 'btn outline', onclick: async () => { if (await Dialog.confirm('Factory reset', 'Erase everything and restart NovaOS?')) { try { Object.keys(localStorage).filter(k => k.startsWith('nova.')).forEach(k => localStorage.removeItem(k)); } catch (e) {} location.reload(); } } }, 'Reset PC')));
      }
      if (page === 'apps') {
        for (const a of Object.values(Apps)) content.append(card(a.icon + '  ' + a.name, 'id: ' + a.id, el('button', { class: 'btn outline', onclick: () => launch(a.id) }, 'Open')));
      }
      if (page === 'about') {
        content.append(card('Device name', '', el('div', {}, 'NOVA-PC')));
        content.append(card('Edition', '', el('div', {}, 'NovaOS 1.5 Home')));
        content.append(card('Built with', '', el('div', {}, 'HTML, CSS and JavaScript (Electron on Windows, Linux kiosk for the bootable ISO)')));
        content.append(card('Browser engine', '', el('div', { style: { maxWidth: '380px', fontSize: '11px' } }, navigator.userAgent)));
      }
    }
    render();
    return win;
  }
});
