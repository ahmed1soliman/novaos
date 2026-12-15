/* ============ NovaOS Security Center: antivirus (ClamAV) + firewall (UFW) ============ */
const Security = (() => {
  const threats = Store.get('sec.threats', []);
  function addThreat(t) { threats.unshift({ ...t, time: Date.now() }); Store.set('sec.threats', threats.slice(0, 50)); }
  /* ---- gap protection: security self-check ---- */
  let audit = Store.get('sec.audit', null), running = null;
  const listeners = [];
  async function runAudit(quiet) {
    if (!window.nova || !window.nova.sys) return null;
    if (running) return running;
    running = window.nova.sys('sec-audit').then(r => {
      running = null;
      if (!r || !r.checks) return audit;
      audit = r; Store.set('sec.audit', r);
      listeners.forEach(f => f(r));
      const high = r.checks.filter(c => !c.ok && c.level === 'high');
      if (!quiet && high.length) toast('🛡️ Security check', `${high.length} important gap(s) found: ${high.map(c => c.title).join(', ')}. Open Security Center to fix.`, 9000);
      return r;
    });
    return running;
  }
  /* fix = { admin: [action, arg] } | { sys: [...] } | { browser: action } | { app: id } | { win: target } */
  async function fix(f, onText) {
    if (!f) return;
    if (f.app) return launch(f.app);
    if (f.win) return window.nova.sys('win-open', f.win);
    if (f.browser) { const r = await window.nova.browser(f.browser); if (!r.ok) toast('Security', r.error || 'Failed'); return; }
    if (f.sys) { await window.nova.sys(...f.sys); if (f.sys[0] === 'av-watch') Store.set('sec.watch', true); return; }
    if (f.admin) return AdminJob.runSys(onText || (() => {}), 'av-job', ...f.admin);
  }
  /* start the Downloads auto-scan when the NovaOS session starts */
  function boot() {
    if (!window.nova || !window.nova.sys) return;
    window.nova.onThreat(t => {
      addThreat(t);
      toast('⚠ Threat blocked', `${t.virus} was found in ${t.file.split('/').pop()}. The file was moved to quarantine.`, 10000);
    });
    if (window.nova.info.platform === 'linux' && Store.get('sec.watch', true)) window.nova.sys('av-watch', true);
  }
  function bootAudit() {
    if (!window.nova || !window.nova.sys) return;
    setTimeout(() => runAudit(false), 20000);                 // first check shortly after start-up
    setInterval(() => runAudit(false), 24 * 3600e3);          // then every day
  }
  return { boot() { boot(); bootAudit(); }, threats: () => threats, addThreat, runAudit, fix, audit: () => audit, onAudit: f => listeners.push(f) };
})();

registerApp('security', {
  name: 'Security Center', icon: '🛡️', single: true,
  launch(args) {
    const nova = window.nova, onWindows = nova && nova.info.platform === 'win32', ok = nova && nova.sys && !onWindows;
    const pages = { overview: '🛡️ Security check', virus: '🦠 Virus protection', firewall: '🧱 Firewall', browsing: '🌐 Safe browsing & payments', history: '📜 Protection history' };
    let page = args.page || 'overview';
    const nav = el('div', { class: 'set-nav' }), content = el('div', { class: 'set-page' });
    const win = WM.create({ app: 'security', title: 'Security Center', icon: '🛡️', width: 920, height: 640, content: el('div', { class: 'set' }, nav, content) });
    const card = (t, sub, ctl) => el('div', { class: 'set-card' }, el('div', {}, t, sub ? el('small', {}, sub) : null), ctl || null);
    const big = (icon, title, sub, color) => el('div', { class: 'set-card', style: { justifyContent: 'flex-start', gap: '16px', borderLeft: `4px solid ${color}` } },
      el('div', { style: { fontSize: '36px' } }, icon), el('div', {}, el('b', { style: { fontSize: '16px' } }, title), el('small', {}, sub)));
    const toggle = (on, fn) => { const b = el('button', { class: 'toggle' + (on ? ' on' : '') }); b.onclick = () => { b.classList.toggle('on'); fn(b.classList.contains('on'), b); }; return b; };
    let av = null, fw = null;

    function renderNav() {
      nav.innerHTML = '';
      nav.append(el('div', { class: 'usr' }, el('div', { style: { fontSize: '26px' } }, '🛡️'), el('b', {}, 'Security Center')));
      for (const [id, label] of Object.entries(pages)) nav.append(el('div', { class: 'it' + (id === page ? ' on' : ''), onclick: () => { page = id; render(); } }, label));
    }
    async function loadStatus() {
      if (!ok) return;
      av = await nova.sys('av-status');
      const r = await AdminJob.capture('av-job', 'fw-status');
      fw = { raw: r.text, ok: r.code === 0, active: /Status:\s*active/i.test(r.text), def: (r.text.match(/Default:\s*(\w+) \(incoming\)/) || [])[1] || '?', rules: [] };
      for (const l of r.text.split('\n')) { const m = l.match(/^\[\s*(\d+)\]\s+(.+?)\s{2,}(ALLOW|DENY|REJECT|LIMIT)\s*(IN|OUT)?\s+(.*)$/); if (m) fw.rules.push({ n: m[1], to: m[2].trim(), action: m[3], dir: m[4] || 'IN', from: m[5].trim() }); }
    }
    function out() { const o = consoleBox(); content.append(el('div', { style: { fontWeight: '600', marginTop: '14px' } }, 'Details'), o); return o; }

    /* ---------- gap check ---------- */
    async function renderGapCheck(force) {
      let a = Security.audit();
      const stale = !a || Date.now() - a.time > 3600e3;
      if (force || stale) {
        content.append(el('p', {}, '🔍 Checking your protection…'));
        a = await Security.runAudit(true);
        if (page !== 'overview') return;
        content.innerHTML = ''; content.append(el('h2', {}, 'Security check'));
      }
      if (!a) { content.append(el('p', {}, 'The security check needs the NovaOS app or the NovaOS system.')); return; }
      const gaps = a.checks.filter(c => !c.ok && c.level !== 'info');
      const color = a.score >= 90 ? '#22c55e' : a.score >= 60 ? '#f59e0b' : '#ef4444';
      content.append(el('div', { class: 'set-card', style: { justifyContent: 'flex-start', gap: '18px', borderLeft: `5px solid ${color}` } },
        el('div', { style: { fontSize: '40px', fontWeight: '700', color } }, a.score + '%'),
        el('div', { style: { flex: '1' } }, el('b', { style: { fontSize: '16px' } }, gaps.length ? `${gaps.length} protection gap(s) found` : 'Your PC is protected'),
          el('small', {}, 'Checked ' + formatDate(a.time) + '  •  runs automatically every day')),
        el('button', { class: 'btn outline', onclick: () => { content.innerHTML = ''; content.append(el('h2', {}, 'Security check')); renderGapCheck(true); } }, '⟳ Check now')));
      const order = { high: 0, medium: 1, info: 2 };
      const sorted = [...a.checks].sort((x, y) => (x.ok - y.ok) || (order[x.level] - order[y.level]));
      for (const c of sorted) {
        const icon = c.ok ? '✅' : c.level === 'high' ? '🔴' : c.level === 'medium' ? '🟠' : 'ℹ️';
        const btn = c.fix ? el('button', { class: 'btn primary', onclick: async () => {
          btn.disabled = true; btn.textContent = 'Fixing…';
          const box = consoleBox(); box.style.height = '110px'; card_.after(box);
          await Security.fix(c.fix, t => box.add(t));
          content.innerHTML = ''; content.append(el('h2', {}, 'Security check')); renderGapCheck(true);
        } }, c.fix.app || c.fix.win ? 'Open' : 'Fix') : null;
        const card_ = card(icon + '  ' + c.title, c.detail, btn);
        content.append(card_);
      }
      content.append(el('p', { style: { color: 'var(--fg2)', fontSize: '12px', lineHeight: '1.5' } },
        'Gap protection keeps working while you are away: automatic security updates, daily antivirus database updates, threat lists for Nova Browser every 6 hours, and protective DNS for all apps. This check tells you if any of them stops working.'));
    }

    /* ---------- safe browsing & payments ---------- */
    async function renderBrowsing() {
      const nv = nova && nova.browser;
      if (!nv) { content.append(el('p', {}, 'Safe browsing needs the NovaOS app ("Start NovaOS.bat") or the NovaOS system. In the browser version, NovaOS cannot check websites.')); return; }
      const lists = await nova.browser('lists');
      content.append(
        card('🚫 Dangerous-site blocking', lists.updated ? `${(lists.hosts + lists.urls).toLocaleString()} known phishing and malware sites  •  updated ${formatDate(lists.updated)}` : 'Lists not downloaded yet (needs internet)',
          el('button', { class: 'btn outline', onclick: async e => { e.target.disabled = true; e.target.textContent = 'Updating…'; const r = await nova.browser('lists-update'); toast('Safe browsing', r.ok ? 'Threat lists updated' : r.error); render(); } }, 'Update now')),
        el('div', { style: { color: 'var(--fg2)', fontSize: '12px', margin: '-2px 0 8px 4px' } }, (lists.sources || []).map(x => `${x.name}: ${x.ok ? x.entries.toLocaleString() + ' entries' : 'failed'}`).join('   •   ')),
        card('🔒 Padlock & site identity', 'Nova Browser shows the real site name, the certificate issuer, and warns on insecure (http) pages and fake look-alike addresses', el('span', {}, 'On')),
        card('💳 Login & payment page check', 'Warns when a page asks for a password or card number, and checks the site first', el('span', {}, 'On')));
      if (!onWindows && fs_ok()) {
        const a = Security.audit();
        const dns = a && a.checks.find(c => c.id === 'dns');
        content.append(card('🌐 Protective DNS for all apps (Quad9)', 'Blocks dangerous sites in Firefox, Wine programs and every other app too. Note: it replaces DNS servers you set in Network settings.',
          toggle(dns ? dns.ok : false, async on => { const box = consoleBox(); content.append(box); await AdminJob.runSys(t => box.add(t), 'av-job', 'dns-protect', on ? 'on' : 'off'); Security.runAudit(true); })));
      }
      const perms = await nova.browser('perms');
      content.append(el('h3', {}, 'Site permissions'));
      const entries = Object.entries(perms);
      if (!entries.length) content.append(el('div', { style: { color: 'var(--fg2)' } }, 'No site has asked for camera, microphone, location or notifications yet.'));
      for (const [k, v] of entries) {
        const [origin, perm] = k.split('|');
        content.append(card((v ? '✅ Allowed: ' : '⛔ Blocked: ') + perm, origin, el('button', { class: 'btn outline', onclick: async () => { await nova.browser('perm-forget', k); render(); } }, 'Reset')));
      }
      content.append(card('🧹 Clear browsing data', 'Cookies, cache and website storage (you will be signed out of websites)', el('button', { class: 'btn outline', onclick: async () => {
        if (await Dialog.confirm('Clear browsing data', 'Delete cookies, cache, website data and remembered site permissions?')) { await nova.browser('clear', { permissions: true }); toast('Safe browsing', 'Browsing data cleared'); render(); }
      } }, 'Clear')));
      content.append(el('h3', {}, 'Safe payment checklist'),
        el('div', { class: 'set-card', style: { flexDirection: 'column', alignItems: 'flex-start', lineHeight: '1.8' } },
          el('div', {}, '1. For payments use ', el('b', {}, 'Firefox'), ' (free in the NovaOS Store) and keep it updated.'),
          el('div', {}, '2. Type the bank or shop address yourself. Never pay from a link in an email, SMS or WhatsApp message.'),
          el('div', {}, '3. Check the 🔒 padlock and the exact site name (e.g. ', el('b', {}, 'nbe.com.eg'), ', not nbe-secure-login.com).'),
          el('div', {}, '4. Use your bank\'s one-time code (OTP) and never tell it to anyone, even "bank staff" on the phone.'),
          el('div', {}, '5. Prefer cards with online-purchase limits, or a separate card for internet shopping.'),
          el('div', {}, '6. Run the NovaOS live USB for banking if you want a clean system every time (nothing is saved).')));
    }
    const fs_ok = () => !!(nova && nova.info && nova.info.platform === 'linux');

    async function render() {
      renderNav();
      content.innerHTML = '';
      content.append(el('h2', {}, pages[page].replace(/^\S+\s/, '')));
      if (!nova) { content.append(el('p', {}, 'Security tools need the NovaOS app or the NovaOS system. The browser version cannot scan files.')); return; }
      if (page === 'overview') return renderGapCheck();
      if (page === 'browsing') return renderBrowsing();
      if (onWindows) {
        content.append(el('p', { style: { color: 'var(--fg2)', lineHeight: '1.5' } }, 'NovaOS is running on Windows, so your PC is protected by Windows Security (Microsoft Defender antivirus and Windows Firewall).'),
          card('🛡️ Windows Security', 'Virus & threat protection, scans, protection history', el('button', { class: 'btn primary', onclick: () => nova.sys('win-open', 'security') }, 'Open')),
          card('🧱 Windows Firewall', 'Allow or block apps and ports', el('button', { class: 'btn primary', onclick: () => nova.sys('win-open', 'firewall') }, 'Open')));
        return;
      }
      if (!av) { content.append(el('p', {}, 'Checking protection…')); await loadStatus(); return render(); }

      if (page === 'virus') {
        const o = el('div');
        const scan = async (target, label) => {
          const box = out(); box.add(label + '\n');
          const res = await AdminJob.runSys(t => box.add(t), 'av-job', 'av-scan', target);
          const found = (box.textContent.match(/ FOUND/g) || []).length;
          box.add(res === 0 ? (found ? `\n⚠ ${found} threat(s) moved to quarantine.\n` : '\n✔ No threats found.\n') : `\n✖ Scan stopped (${res}).\n`);
          if (found) box.textContent.split('\n').filter(l => l.includes(' FOUND')).forEach(l => Security.addThreat({ file: l.split(': ')[0], virus: (l.split(': ')[1] || '').replace(' FOUND', '') }));
        };
        content.append(
          card('⚡ Quick scan', 'Your Desktop, Downloads and Documents folders', el('button', { class: 'btn primary', onclick: () => scan(VFS.realPath('/'), 'Quick scan of your files…') }, 'Scan')),
          card('🖥️ Full scan', 'The whole computer (can take an hour or more)', el('button', { class: 'btn outline', onclick: () => scan('/', 'Full scan…') }, 'Scan')),
          card('📂 Custom scan', 'Choose a file to scan (its folder is scanned)', el('button', { class: 'btn outline', onclick: async () => { const p = await FilePicker('open', '', '/Downloads'); if (p) scan(VFS.realPath(VFS.parent(p)), 'Scanning ' + VFS.display(VFS.parent(p)) + '…'); } }, 'Choose…')),
          card('🔄 Virus database', av.version || 'Not installed', el('button', { class: 'btn outline', onclick: async () => { const box = out(); await AdminJob.runSys(t => box.add(t), 'av-job', 'av-update'); av = await nova.sys('av-status'); } }, 'Update')),
          card('👁️ Scan new downloads automatically', 'Every new file in Downloads is checked; threats go to quarantine', toggle(Store.get('sec.watch', true), on => { Store.set('sec.watch', on); nova.sys('av-watch', on); })),
          card('🚀 Antivirus service (faster scans)', 'Keeps the virus scanner loaded. Uses about 1 GB of RAM', toggle(av.daemon, async on => { const box = out(); await AdminJob.runSys(t => box.add(t), 'av-job', 'av-realtime', on ? 'on' : 'off'); })),
          o);
        const q = await AdminJob.capture('av-job', 'quarantine-list');
        const items = q.text.split('\n').filter(l => l.startsWith('Q|')).map(l => l.split('|'));
        o.append(el('h3', {}, `Quarantine (${items.length})`));
        if (!items.length) o.append(el('div', { style: { color: 'var(--fg2)' } }, 'No files in quarantine.'));
        for (const [, name, size, origin] of items) o.append(card('☣️ ' + name, (origin || '') + '  •  ' + formatSize(+size), el('div', { style: { display: 'flex', gap: '6px' } },
          el('button', { class: 'btn outline', onclick: async () => { if (await Dialog.confirm('Restore file', `Restore ${name}? Only do this if you are sure the file is safe.`)) { await AdminJob.capture('av-job', 'quarantine-restore', name); render(); } } }, 'Restore'),
          el('button', { class: 'btn primary', onclick: async () => { await AdminJob.capture('av-job', 'quarantine-delete', name); render(); } }, 'Delete'))));
      }

      if (page === 'firewall') {
        if (!fw || !fw.ok) { content.append(el('p', {}, 'The firewall (UFW) is not available on this system.'), el('pre', { style: { whiteSpace: 'pre-wrap' } }, fw ? fw.raw : '')); return; }
        const refresh = async () => { await loadStatus(); render(); };
        content.append(
          card('🧱 Firewall', fw.active ? 'On: incoming connections are filtered' : 'Off', toggle(fw.active, async on => { await AdminJob.capture('av-job', on ? 'fw-enable' : 'fw-disable'); refresh(); })),
          card('⬇ Incoming connections', 'What happens to connections that no rule allows',
            el('select', { onchange: async e => { await AdminJob.capture('av-job', 'fw-default', e.target.value); refresh(); } },
              ...['deny', 'reject', 'allow'].map(v => el('option', { value: v, selected: fw.def === v }, v === 'deny' ? 'Block (recommended)' : v === 'reject' ? 'Block and tell sender' : 'Allow all (not safe)')))),
          card('⬆ Outgoing connections', 'Apps on this PC can connect to the internet', el('span', {}, 'Allowed')));
        const port = el('input', { placeholder: 'Port, e.g. 22 or 8080/tcp', style: { width: '200px' } });
        const act = el('select', {}, el('option', { value: 'fw-allow' }, 'Allow'), el('option', { value: 'fw-deny' }, 'Block'));
        content.append(el('h3', {}, 'Rules'),
          el('div', { class: 'set-card' }, el('div', {}, 'Add a rule', el('small', {}, 'Common ports: 22 SSH, 80/443 web, 3389 remote desktop, 502 Modbus TCP, 102 Siemens S7')),
            el('div', { style: { display: 'flex', gap: '6px' } }, act, port, el('button', { class: 'btn primary', onclick: async () => {
              const r = await AdminJob.capture('av-job', act.value, port.value.trim());
              if (r.code !== 0) toast('Firewall', r.text.trim().split('\n').pop()); else refresh();
            } }, 'Add'))));
        if (!fw.rules.length) content.append(el('div', { style: { color: 'var(--fg2)' } }, 'No rules. All incoming connections follow the setting above.'));
        for (const r of fw.rules) content.append(card((r.action === 'ALLOW' ? '✅ Allow ' : '⛔ Block ') + r.to, `${r.dir === 'OUT' ? 'Outgoing' : 'Incoming'}  •  from ${r.from}`,
          el('button', { class: 'btn outline', onclick: async () => { await AdminJob.capture('av-job', 'fw-delete', r.n); refresh(); } }, 'Delete')));
      }

      if (page === 'history') {
        const t = Security.threats();
        if (!t.length) content.append(el('p', { style: { color: 'var(--fg2)' } }, 'No threats found so far. 👍'));
        for (const x of t) content.append(card('☣️ ' + x.virus, x.file + '  •  ' + formatDate(x.time)));
      }
    }
    render();
    return win;
  }
});
