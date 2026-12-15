/* ============ About NovaOS ============ */
registerApp('about', {
  name: 'About NovaOS', icon: 'ℹ️', single: true,
  launch() {
    const body = el('div', { class: 'about' },
      el('div', { class: 'boot-logo' }),
      el('h2', { style: { fontWeight: '300', margin: '0 0 6px' } }, 'NovaOS'),
      el('div', {}, 'Version 1.5 (Build 2026.12)'),
      el('p', { style: { color: 'var(--fg2)', lineHeight: '1.6' } },
        `Licensed to ${Settings.data.user}.`, el('br'),
        'A Windows-style desktop written in HTML, CSS and JavaScript.', el('br'),
        'Runs as a Windows app, or boots on its own: NovaDOS → NovaOS, with Windows programs through Wine.'),
      el('button', { class: 'btn primary', onclick: () => WM.close(win.id) }, 'OK'));
    const win = WM.create({ app: 'about', title: 'About NovaOS', icon: 'ℹ️', width: 440, height: 380, content: body, resizable: false });
    return win;
  }
});
