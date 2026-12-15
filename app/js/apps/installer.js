/* ============ Windows programs: list + App Installer ============
   Windows host : programs run natively (Start menu shortcuts are read from Windows).
   NovaOS ISO   : programs run through Wine; installed programs appear automatically.  */
const Programs = (() => {
  let cache = [], linuxCache = [], listeners = [];
  async function refresh() {
    if (!window.nova || !window.nova.programs) return cache;
    try { cache = await window.nova.programs(); } catch (e) { cache = []; }
    try { linuxCache = window.nova.sys ? (await window.nova.sys('linux-apps')) || [] : []; } catch (e) { linuxCache = []; }
    listeners.forEach(f => f(cache));
    return cache;
  }
  async function launchProgram(p) {
    const r = p.kind === 'linux' ? await window.nova.sys('launch-linux', p.id) : await window.nova.launchProgram(p.id);
    if (!r.ok) toast(p.name, r.error || 'Could not start the program');
    else toast(p.name, 'Starting…', 1800);
  }
  return { list: () => cache, linux: () => linuxCache, refresh, launch: launchProgram, onChange: f => listeners.push(f) };
})();

registerApp('installer', {
  name: 'App Installer', icon: '📦',
  launch(args) {
    const nova = window.nova;
    const info = nova ? nova.info : null;
    const onWindows = info && info.platform === 'win32';
    const body = el('div', { class: 'set-page', style: { padding: '20px 24px' } });
    const win = WM.create({ app: 'installer', title: 'App Installer', icon: '📦', width: 720, height: 560, content: el('div', { class: 'app-fill' }, el('div', { class: 'scroll' }, body)) });
    const card = (title, sub, control) => el('div', { class: 'set-card' }, el('div', {}, title, sub ? el('small', {}, sub) : null), control || null);

    function engineText() {
      if (!nova) return 'Browser version: Windows programs cannot run here. Use "Start NovaOS.bat" or the NovaOS ISO.';
      if (onWindows) return 'NovaOS is running on Windows, so programs install and run natively with your Windows drivers.';
      if (!info.hasWine) return 'Wine is not installed on this system, so Windows programs cannot run.';
      return 'Windows programs run through Wine, a compatibility layer. Most desktop programs work; programs that need their own drivers, licence dongles or anti-cheat may not.';
    }

    async function render() {
      body.innerHTML = '';
      body.append(el('h2', {}, args.path ? 'Install a program' : 'Programs'));
      if (args.path) {
        const p = args.path, name = VFS.basename(p), st = VFS.stat(p);
        const kind = /\.msi$/i.test(name) ? 'Windows Installer package (.msi)' : /\.(bat|cmd)$/i.test(name) ? 'Windows batch script' : 'Windows program / setup (.exe)';
        body.append(el('div', { class: 'set-card', style: { justifyContent: 'flex-start', gap: '18px' } },
          el('div', { style: { fontSize: '48px' } }, fileIcon(name)),
          el('div', {}, el('b', { style: { fontSize: '16px' } }, name),
            el('small', {}, kind + (st ? '  •  ' + formatSize(st.size) : '')),
            el('small', {}, VFS.display(p)))));
        body.append(el('p', { style: { color: 'var(--fg2)', lineHeight: '1.5' } }, engineText()));
        body.append(el('p', { style: { color: 'var(--fg2)' } }, '⚠ Only install programs from publishers you trust.'));
        const go = el('button', { class: 'btn primary', style: { padding: '8px 22px' } }, /\.msi$/i.test(name) ? 'Install' : 'Run / Install');
        go.onclick = async () => {
          if (!nova) return;
          go.disabled = true; go.textContent = 'Starting…';
          const before = new Set(Programs.list().map(x => x.id));
          const r = await nova.openFile(VFS.realPath(p));
          if (!r.ok) { toast('App Installer', r.error); go.disabled = false; go.textContent = 'Try again'; return; }
          go.textContent = 'Setup is running in its own window…';
          watchForNew(before);
        };
        body.append(el('div', { style: { display: 'flex', gap: '8px' } }, go, el('button', { class: 'btn outline', onclick: () => win.close() }, 'Cancel')));
        body.append(el('h3', { style: { marginTop: '26px' } }, 'Installed programs'));
      } else {
        body.append(el('p', { style: { color: 'var(--fg2)', lineHeight: '1.5' } }, engineText()));
        body.append(el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' } },
          el('button', { class: 'btn primary', onclick: chooseFile }, '📂 Install from a setup file…'),
          el('button', { class: 'btn outline', onclick: uninstall }, '🗑 Uninstall programs'),
          nova && !onWindows ? el('button', { class: 'btn outline', onclick: () => nova.wineTool('config') }, '⚙ Wine settings') : null,
          el('button', { class: 'btn outline', onclick: async () => { await Programs.refresh(); render(); } }, '⟳ Refresh')));
      }
      const list = Programs.list();
      if (!list.length) body.append(el('div', { style: { color: 'var(--fg2)', padding: '8px 0' } }, nova ? 'No Windows programs found yet.' : 'Not available in the browser version.'));
      for (const prog of list) body.append(card('🪟  ' + prog.name, prog.group, el('button', { class: 'btn outline', onclick: () => Programs.launch(prog) }, 'Open')));
    }

    async function chooseFile() {
      const p = await FilePicker('open', '', '/Downloads');
      if (p) { if (!/\.(exe|msi|bat|cmd)$/i.test(p)) return toast('App Installer', 'Choose a .exe or .msi file'); args.path = p; render(); }
    }
    async function uninstall() {
      if (!nova) return;
      if (onWindows) return nova.admin('apps');
      const r = await nova.wineTool('uninstaller');
      if (!r.ok) toast('Uninstall', r.error);
    }
    function watchForNew(before) {
      let n = 0;
      const t = setInterval(async () => {
        if (++n > 60) return clearInterval(t);                  // watch for 5 minutes
        const now = await Programs.refresh();
        const fresh = now.filter(x => !before.has(x.id));
        if (fresh.length) {
          clearInterval(t);
          toast('Program installed', fresh.map(x => x.name).join(', ') + ' is now in the Start menu.', 7000);
          if (WM.get(win.id)) render();
        }
      }, 5000);
    }
    Programs.refresh().then(() => { if (WM.get(win.id)) render(); });
    render();
    return win;
  }
});
