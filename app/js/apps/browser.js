/* ============ Nova Browser (hardened in NovaOS 1.3) ============
   Padlock + site identity, phishing/malware blocking, lookalike warnings,
   ask-first permissions, login/payment page check, clear browsing data.
   The protection itself runs in electron/browsersec.js.                     */
const BrowserSafety = (() => {
  // official sites for names that scammers often copy (whole-word match in the address)
  const BRANDS = {
    paypal: ['paypal.com'], amazon: ['amazon.com', 'amazon.eg', 'amazon.ae', 'amazon.sa'], google: ['google.com', 'google.com.eg'],
    microsoft: ['microsoft.com', 'live.com', 'office.com'], apple: ['apple.com', 'icloud.com'], facebook: ['facebook.com'], instagram: ['instagram.com'],
    whatsapp: ['whatsapp.com'], netflix: ['netflix.com'], visa: ['visa.com', 'visa.com.eg'], mastercard: ['mastercard.com'],
    banquemisr: ['banquemisr.com'], nbe: ['nbe.com.eg'], cib: ['cibeg.com'], fawry: ['fawry.com', 'fawrypay.com'], instapay: ['instapay.eg', 'ipn.eg'],
    vodafone: ['vodafone.com.eg', 'vodafone.com'], orange: ['orange.eg'], etisalat: ['etisalat.eg']
  };
  const SECOND_LEVEL = /^(com|net|org|gov|edu|co|ac)\.[a-z]{2}$/;
  function regDomain(host) {
    const p = host.split('.');
    return SECOND_LEVEL.test(p.slice(-2).join('.')) ? p.slice(-3).join('.') : p.slice(-2).join('.');
  }
  /* -> null | warning text */
  function lookalike(host) {
    host = host.toLowerCase();
    if (host.split('.').some(l => l.startsWith('xn--'))) return 'This address contains special (non-English) letters that can imitate a real site name. Check it carefully before typing anything.';
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return 'This site has no name, only a number address (IP). Real banks and shops never ask for payments on such pages.';
    const tokens = host.split(/[.-]/);
    const reg = regDomain(host);
    for (const [brand, official] of Object.entries(BRANDS)) {
      if (tokens.includes(brand) && !official.includes(reg)) return `This address mentions "${brand}" but it is NOT ${brand}'s official site (${official[0]}). It may be a fake copy.`;
    }
    return null;
  }
  return { lookalike, regDomain };
})();

/* global listeners: permission prompts, blocked pages, downloads, pop-ups (Electron only) */
const BrowserHub = (() => {
  const views = new Set();       // open browser windows (their API objects)
  let last = null;
  function boot() {
    const nova = window.nova;
    if (!nova || !nova.onPermissionRequest) return;
    nova.onPermissionRequest(req => {
      const names = { geolocation: 'know your location', notifications: 'show notifications', 'display-capture': 'record your screen', 'clipboard-read': 'read your clipboard', midi: 'use MIDI devices', usb: 'use USB devices', serial: 'use serial ports', hid: 'use HID devices' };
      const what = names[req.permission] || ('use your ' + req.permission.replace('video', 'camera').replace('audio', 'microphone'));
      const remember = el('input', { type: 'checkbox', checked: true });
      let answered = false;
      const done = (allow) => { answered = true; nova.permReply(req.id, allow, remember.checked); WM.close(w.id); };
      const body = el('div', { class: 'dlg' },
        el('div', { style: { fontSize: '15px' } }, '🔐 ', el('b', {}, req.origin.replace(/^https?:\/\//, '')), ' wants to ', el('b', {}, what), '.'),
        el('div', { style: { color: 'var(--fg2)' } }, 'Only allow this for sites you trust.'),
        el('label', { style: { display: 'flex', gap: '8px' } }, remember, 'Remember my choice for this site'),
        el('div', { class: 'row' }, el('button', { class: 'btn outline', onclick: () => done(false) }, 'Block'), el('button', { class: 'btn primary', onclick: () => done(true) }, 'Allow')));
      const w = WM.create({ title: 'Site permission', icon: '🔐', width: 440, height: 220, content: body, resizable: false, noTask: true, onClose: () => { if (!answered) nova.permReply(req.id, false, false); } });
    });
    nova.onBlocked(b => { const v = last && views.has(last) ? last : [...views].pop(); if (v) v.showBlocked(b); else toast('⛔ Dangerous site blocked', b.reason, 8000); });
    nova.onDownload(d => {
      const name = d.file.split(/[\\/]/).pop();
      if (d.state === 'started') toast('⬇ Downloading', name, 2500);
      else if (d.state === 'completed') toast('✔ Download complete', `${name} saved to Downloads` + (nova.info.platform === 'linux' && Store.get('sec.watch', true) ? ' and is being scanned for viruses.' : '.'), 6000);
      else toast('Download ' + d.state, name);
    });
    nova.onOpenUrl(u => launch('browser', { url: u }));
  }
  return { boot, add: v => views.add(v), remove: v => views.delete(v), touch: v => { last = v; } };
})();

registerApp('browser', {
  name: 'Nova Browser', icon: '🌐',
  launch(args) {
    const nova = window.nova, isElectron = !!(nova && nova.isElectron);
    const addr = el('input', { class: 'ex-addr', placeholder: 'Search or enter web address', spellcheck: 'false' });
    const badge = el('button', { class: 'btn', style: { whiteSpace: 'nowrap', padding: '5px 8px', fontWeight: '600' }, title: 'Site information' }, 'ⓘ');
    const banner = el('div', { style: { display: 'none', padding: '8px 12px', fontSize: '12px', lineHeight: '1.5', borderBottom: '1px solid var(--border)' } });
    const frameHost = el('div', { style: { flex: '1', position: 'relative', background: '#fff' } });
    const overlay = el('div', { style: { display: 'none', position: 'absolute', inset: '0', zIndex: '2', background: '#7f1d1d', color: '#fff', padding: '60px 80px', overflow: 'auto' } });
    let view, current = '', lastHost = '';
    const homeHtml = `<html><body style="font-family:Segoe UI,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:90vh;background:linear-gradient(135deg,#dbeafe,#ede9fe);margin:0">
      <h1 style="font-weight:300;color:#1e3a8a;font-size:42px">Nova Browser</h1>
      <p style="color:#475569;max-width:560px;text-align:center">🔒 Protected by NovaOS: dangerous sites are blocked, sites must ask before using your camera, microphone or location, and login/payment pages are checked.<br><b>For online payments we recommend Firefox</b> (free in the NovaOS Store).</p>
      <div style="display:flex;gap:14px;margin-top:20px">${['wikipedia.org', 'duckduckgo.com', 'openstreetmap.org', 'github.com'].map(s => `<a target="_top" href="https://${s}" style="padding:14px 18px;background:#fff;border-radius:10px;text-decoration:none;color:#1e40af;box-shadow:0 2px 8px #0002">${s}</a>`).join('')}</div></body></html>`;

    if (isElectron) {
      view = document.createElement('webview');
      view.setAttribute('partition', 'persist:browser');
      view.setAttribute('allowpopups', '');
      view.addEventListener('did-start-navigation', e => { if (e.isMainFrame) { hideOverlay(); setBanner(null); } });
      view.addEventListener('did-navigate', e => onNavigate(e.url));
      view.addEventListener('did-navigate-in-page', e => { if (e.isMainFrame) { current = e.url; addr.value = e.url; } });
      view.addEventListener('page-title-updated', e => win.setTitle(e.title + ' - Nova Browser'));
      view.addEventListener('did-fail-load', e => {
        if (!e.isMainFrame || e.errorCode === -3) return;           // -3 = aborted (e.g. blocked by us)
        if (e.errorCode <= -200 && e.errorCode > -300) showCertError(e.validatedURL, e.errorDescription);
      });
      view.addEventListener('dom-ready', checkForms);
    } else {
      view = el('iframe', { sandbox: 'allow-scripts allow-forms allow-same-origin allow-popups' });
    }
    Object.assign(view.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', border: '0' });
    frameHost.append(view, overlay);

    /* ---------- address bar + identity ---------- */
    function setBadge(kind, text) {
      const styles = { secure: ['#16a34a', '🔒 '], insecure: ['#dc2626', '⚠ Not secure  '], local: ['var(--fg2)', '🏠 '], warn: ['#d97706', '⚠ '], danger: ['#dc2626', '⛔ '] };
      const [color, prefix] = styles[kind] || styles.local;
      badge.style.color = color; badge.textContent = prefix + (text || '');
    }
    function setBanner(kind, ...content) {
      if (!kind) { banner.style.display = 'none'; banner.innerHTML = ''; return; }
      const colors = { warn: ['#fef3c7', '#78350f'], danger: ['#fee2e2', '#7f1d1d'], info: ['#dbeafe', '#1e3a8a'] }[kind];
      banner.style.display = ''; banner.style.background = colors[0]; banner.style.color = colors[1];
      banner.innerHTML = ''; banner.append(...content);
    }
    function onNavigate(url) {
      current = url; addr.value = url.startsWith('data:') ? '' : url;
      BrowserHub.touch(api);
      let u; try { u = new URL(url); } catch (e) { return setBadge('local', ''); }
      if (u.protocol === 'data:' || u.protocol === 'file:') return setBadge('local', 'NovaOS page');
      lastHost = u.hostname;
      const look = BrowserSafety.lookalike(u.hostname);
      if (u.protocol === 'https:') setBadge(look ? 'warn' : 'secure', BrowserSafety.regDomain(u.hostname));
      else setBadge('insecure', u.hostname);
      if (look) setBanner('danger', el('b', {}, '⚠ Possible fake site. '), look);
      else if (u.protocol === 'http:') setBanner('warn', el('b', {}, 'Not secure: '), 'this page is not encrypted. Never type passwords or card numbers here.');
    }

    /* ---------- login / payment page check ---------- */
    async function checkForms() {
      let r;
      try {
        r = await view.executeJavaScript(`(() => {
          const q = s => !!document.querySelector(s);
          return {
            password: q('input[type=password]'),
            card: q('input[autocomplete^="cc-"], input[name*="card" i], input[id*="card" i], input[name*="cvv" i], input[name*="cvc" i], input[placeholder*="card number" i], input[name*="iban" i]')
          };
        })()`);
      } catch (e) { return; }
      if (!r || (!r.password && !r.card)) return;
      let u; try { u = new URL(view.getURL()); } catch (e) { return; }
      if (!/^https?:$/.test(u.protocol)) return;              // your own NovaOS pages
      const site = el('b', {}, BrowserSafety.regDomain(u.hostname));
      const look = BrowserSafety.lookalike(u.hostname);
      const what = r.card ? 'card / payment details' : 'a password';
      if (u.protocol !== 'https:') return setBanner('danger', el('b', {}, '⛔ Do not continue: '), `this page asks for ${what} but the connection is NOT secure.`);
      if (look) return setBanner('danger', el('b', {}, '⛔ Possible fake site asking for ' + what + '. '), look);
      const items = [el('b', {}, r.card ? '💳 Payment page. ' : '🔑 Login page. '), 'You are about to enter ' + what + ' on ', site, '. Check this is exactly the site you expect.'];
      if (r.card) items.push(' For payments we recommend Firefox. ', el('button', { class: 'btn outline', style: { padding: '2px 8px', marginLeft: '6px' }, onclick: () => launch('store') }, 'Get Firefox'));
      setBanner(r.card ? 'warn' : 'info', ...items);
    }

    /* ---------- full-page warnings ---------- */
    function hideOverlay() { overlay.style.display = 'none'; }
    function showOverlay(title, text, url, allowContinue) {
      overlay.innerHTML = '';
      overlay.append(
        el('div', { style: { fontSize: '56px' } }, '⛔'),
        el('h1', { style: { fontWeight: '400', margin: '10px 0' } }, title),
        el('p', { style: { fontSize: '15px', lineHeight: '1.6', maxWidth: '640px' } }, text),
        el('p', { style: { opacity: '.8', wordBreak: 'break-all', fontSize: '12px' } }, url),
        el('div', { style: { display: 'flex', gap: '10px', marginTop: '20px' } },
          el('button', { class: 'btn', style: { background: '#fff', color: '#7f1d1d', fontWeight: '600', padding: '9px 20px' }, onclick: () => { hideOverlay(); try { view.canGoBack() ? view.goBack() : home(); } catch (e) { home(); } } }, 'Back to safety'),
          allowContinue ? el('button', { class: 'btn', style: { color: '#fecaca', textDecoration: 'underline' }, onclick: async () => {
            if (!(await Dialog.confirm('Open dangerous site', 'NovaOS strongly recommends NOT opening this site. Open it anyway?'))) return;
            await nova.browser('allow-once', url); hideOverlay(); view.src = url;
          } }, 'Ignore the warning (unsafe)') : null));
      overlay.style.display = '';
      setBadge('danger', 'Dangerous site');
    }
    function showCertError(url, desc) {
      showOverlay('Your connection is not private', `The site's security certificate is not valid (${desc}). Someone may be trying to steal your information. NovaOS did not open the page.`, url, false);
    }
    const api = {
      showBlocked(b) {
        showOverlay('Dangerous site blocked', b.reason + ' (source: ' + b.list + ' threat list)', b.url, true);
        Security.addThreat({ file: b.url, virus: 'Blocked website: ' + b.list });
      }
    };
    BrowserHub.add(api);

    /* ---------- site information panel ---------- */
    badge.onclick = async () => {
      let u; try { u = new URL(current); } catch (e) { return; }
      if (!/^https?:$/.test(u.protocol)) return;
      const cert = isElectron ? await nova.browser('cert', u.hostname) : null;
      const perms = isElectron ? await nova.browser('perms') : {};
      const mine = Object.entries(perms).filter(([k]) => k.startsWith(u.origin + '|'));
      const rows = [
        el('div', { style: { fontSize: '15px' } }, el('b', {}, u.hostname)),
        el('div', {}, u.protocol === 'https:' ? (cert && !cert.ok ? '⚠ Certificate problem: ' + cert.result : '🔒 Connection is secure (encrypted)') : '⚠ Connection is NOT secure'),
        cert ? el('div', { style: { color: 'var(--fg2)', lineHeight: '1.6' } },
          'Certificate issued to: ' + (cert.subject || '—'), el('br'), 'Issued by: ' + (cert.issuer || '—'), el('br'),
          'Valid until: ' + (cert.validTo ? new Date(cert.validTo).toLocaleDateString() : '—')) : null,
        BrowserSafety.lookalike(u.hostname) ? el('div', { style: { color: '#dc2626' } }, '⚠ ' + BrowserSafety.lookalike(u.hostname)) : null,
        el('b', {}, 'Permissions for this site'),
        mine.length ? el('div', {}, ...mine.map(([k, v]) => el('div', { style: { display: 'flex', justifyContent: 'space-between', padding: '3px 0' } },
          (v ? '✅ ' : '⛔ ') + k.split('|')[1], el('button', { class: 'btn outline', style: { padding: '2px 8px' }, onclick: async () => { await nova.browser('perm-forget', k); WM.close(w.id); badge.click(); } }, 'Reset'))))
          : el('div', { style: { color: 'var(--fg2)' } }, 'None. The site has to ask first.')
      ];
      const w = WM.create({ title: 'Site information', icon: '🔒', width: 420, height: 330, content: el('div', { class: 'dlg', style: { gap: '10px', overflow: 'auto' } }, ...rows), noTask: true });
    };

    /* ---------- navigation ---------- */
    async function nav(q) {
      q = q.trim();
      if (!q) return home();
      let url = q;
      if (!/^https?:\/\//i.test(q)) url = /^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(q) ? 'https://' + q : 'https://duckduckgo.com/?q=' + encodeURIComponent(q);
      addr.value = url;
      if (isElectron) {
        const hit = await nova.browser('check', url);
        if (hit) return api.showBlocked({ url, ...hit });
        view.src = url;
      } else { view.removeAttribute('srcdoc'); view.src = url; current = url; onNavigate(url); }
    }
    function home() {
      addr.value = ''; setBanner(null); hideOverlay();
      if (isElectron) view.src = 'data:text/html;charset=utf-8,' + encodeURIComponent(homeHtml);
      else { view.removeAttribute('src'); view.srcdoc = homeHtml; setBadge('local', 'NovaOS page'); }
    }
    addr.addEventListener('keydown', e => { if (e.key === 'Enter') nav(addr.value); });
    const menu = el('button', { title: 'Menu', onclick: e => {
      const r = e.currentTarget.getBoundingClientRect();
      showContextMenu(r.left - 170, r.bottom, [
        { label: 'New window', icon: '🗔', action: () => launch('browser') },
        { label: 'Clear browsing data…', icon: '🧹', disabled: !isElectron, action: async () => {
          if (!(await Dialog.confirm('Clear browsing data', 'Delete cookies, saved logins of websites, cache and site data? You will be signed out of websites.'))) return;
          await nova.browser('clear', { permissions: false }); toast('Nova Browser', 'Browsing data cleared'); home();
        } },
        { label: 'Site permissions & protection…', icon: '🛡️', action: () => launch('security', { page: 'browsing' }) },
        '-',
        { label: 'Get Firefox (recommended for payments)', icon: '🦊', action: () => launch('store') }
      ]);
    } }, '⋮');
    const bar = el('div', { class: 'toolbar', style: { flexWrap: 'nowrap' } },
      el('button', { title: 'Back', onclick: () => { try { isElectron ? view.goBack() : view.contentWindow.history.back(); } catch (e) {} } }, '←'),
      el('button', { title: 'Forward', onclick: () => { try { isElectron ? view.goForward() : view.contentWindow.history.forward(); } catch (e) {} } }, '→'),
      el('button', { title: 'Reload', onclick: () => { try { isElectron ? view.reload() : (view.src = view.src); } catch (e) {} } }, '⟳'),
      el('button', { title: 'Home', onclick: home }, '🏠'), badge, addr, menu);
    const root = el('div', { class: 'app-fill' }, bar, banner, frameHost);
    const win = WM.create({ app: 'browser', title: 'Nova Browser', icon: '🌐', width: 1000, height: 650, content: root, onClose: () => BrowserHub.remove(api) });
    win.el.addEventListener('pointerdown', () => BrowserHub.touch(api));

    if (!isElectron) setBanner('info', el('b', {}, 'Limited mode: '), 'in the browser version, NovaOS cannot check sites for you. Use "Start NovaOS.bat" or the NovaOS system for full protection.');
    if (args.path) {
      try {
        const html = VFS.read(args.path);
        addr.value = VFS.display(args.path);
        if (isElectron) view.src = 'data:text/html;charset=utf-8,' + encodeURIComponent(html); else view.srcdoc = html;
      } catch (e) { toast('Browser', e.message); home(); }
    } else if (args.url) nav(args.url);
    else home();
    return win;
  }
});
