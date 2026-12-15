/* ============ Network & Internet settings (NetworkManager) ============ */
registerApp('network', {
  name: 'Network & Internet', icon: '📶', single: true,
  launch(args) {
    const nova = window.nova, onWindows = nova && nova.info.platform === 'win32';
    const body = el('div', { class: 'set-page', style: { padding: '18px 26px' } });
    const win = WM.create({ app: 'network', title: 'Network & Internet', icon: '📶', width: 860, height: 640, content: el('div', { class: 'app-fill' }, el('div', { class: 'scroll' }, body)) });
    const card = (t, sub, ctl) => el('div', { class: 'set-card' }, el('div', {}, t, sub ? el('small', {}, sub) : null), ctl || null);
    const toggle = (on, fn) => { const b = el('button', { class: 'toggle' + (on ? ' on' : '') }); b.onclick = () => { b.classList.toggle('on'); fn(b.classList.contains('on')); }; return b; };
    const icon = t => ({ wifi: '📶', ethernet: '🔌', gsm: '📱', bt: '🔵', tun: '🔒', wireguard: '🔒' })[t] || '🖧';
    let info = null, wifi = [], editing = args.edit || null;

    async function load() {
      if (!nova || !nova.sys) return;
      info = await nova.sys('net-info');
      if (info.ok && !info.readOnly && info.devices.some(d => d.type === 'wifi') && info.wifiOn) wifi = await nova.sys('wifi-list');
    }
    async function act(op, ...p) {
      const r = await nova.sys('net', op, ...p);
      if (!r.ok) toast('Network', r.error || 'Failed'); return r.ok;
    }

    async function render() {
      body.innerHTML = '';
      body.append(el('h2', {}, editing ? 'Protocol settings' : 'Network & Internet'));
      if (!nova) { body.append(el('p', {}, 'Network settings need the NovaOS app or the NovaOS system.')); return; }
      if (!info) { body.append(el('p', {}, 'Reading network adapters…')); await load(); return render(); }
      if (!info.ok) { body.append(el('p', {}, info.error)); return; }
      if (editing) return renderEdit(info.devices.find(d => d.connection === editing));

      if (onWindows) body.append(card('🪟 Windows network settings', 'Wi-Fi, adapters, IPv4/IPv6 and DNS are set in Windows', el('div', { style: { display: 'flex', gap: '6px' } },
        el('button', { class: 'btn primary', onclick: () => nova.sys('win-open', 'network') }, 'Adapters'), el('button', { class: 'btn outline', onclick: () => nova.sys('win-open', 'network-settings') }, 'Settings'))));
      else if (info.readOnly) body.append(el('p', { style: { color: 'var(--fg2)' } }, 'NetworkManager is not running, so settings are read-only here.'));

      body.append(el('h3', {}, 'Adapters'));
      for (const d of info.devices) {
        const connected = /^connected/.test(d.state) || info.readOnly;
        body.append(el('div', { class: 'set-card', style: { alignItems: 'flex-start' } },
          el('div', { style: { display: 'flex', gap: '12px' } }, el('div', { style: { fontSize: '26px' } }, icon(d.type)),
            el('div', {}, el('b', {}, (d.type === 'wifi' ? 'Wi-Fi' : d.type === 'ethernet' ? 'Ethernet' : d.type) + '  (' + d.device + ')'),
              el('small', {}, connected ? '🟢 Connected' + (d.connection && d.connection !== d.device ? ' to ' + d.connection : '') : '⚪ ' + d.state),
              d.ipv4 ? el('small', {}, 'IPv4: ' + d.ipv4 + (d.gateway4 ? '   Gateway: ' + d.gateway4 : '')) : null,
              d.dns4 ? el('small', {}, 'DNS: ' + d.dns4.join(', ')) : null,
              d.ipv6 ? el('small', {}, 'IPv6: ' + d.ipv6) : null,
              d.mac ? el('small', {}, 'MAC: ' + d.mac + (d.speed ? '   Speed: ' + d.speed : '')) : null)),
          info.readOnly ? null : el('div', { style: { display: 'flex', gap: '6px', flexShrink: '0' } },
            d.connection ? el('button', { class: 'btn outline', onclick: () => { editing = d.connection; render(); } }, '⚙ IP settings') : null,
            connected ? el('button', { class: 'btn outline', onclick: async () => { await act('disconnect', d.device); info = null; render(); } }, 'Disconnect')
              : el('button', { class: 'btn primary', onclick: async () => { await act('connect', d.device); info = null; render(); } }, 'Connect'))));
      }

      if (!info.readOnly && info.devices.some(d => d.type === 'wifi')) {
        body.append(el('h3', {}, 'Wi-Fi networks'), card('📶 Wi-Fi', info.wifiOn ? 'On' : 'Off', toggle(info.wifiOn, async on => { await act('wifi-radio', on); setTimeout(() => { info = null; render(); }, 2500); })));
        if (info.wifiOn) {
          body.append(el('button', { class: 'btn outline', style: { marginBottom: '8px' }, onclick: async () => { wifi = await nova.sys('wifi-list'); render(); } }, '⟳ Scan again'));
          if (!wifi.length) body.append(el('div', { style: { color: 'var(--fg2)' } }, 'No networks found.'));
          for (const w of wifi) {
            const bars = w.signal > 75 ? '▂▄▆█' : w.signal > 50 ? '▂▄▆_' : w.signal > 25 ? '▂▄__' : '▂___';
            body.append(card(`${bars}  ${w.ssid}`, (w.active ? '🟢 Connected  •  ' : '') + (w.security ? '🔒 ' + w.security : 'Open network') + '  •  ' + w.signal + '%',
              w.active ? null : el('button', { class: 'btn primary', onclick: async () => {
                let pw = '';
                if (w.security) { pw = await Dialog.prompt('Connect to ' + w.ssid, 'Network password:', '', 'password'); if (pw == null) return; }
                toast('Wi-Fi', 'Connecting to ' + w.ssid + '…', 2500);
                if (await act('wifi-connect', w.ssid, pw)) { toast('Wi-Fi', 'Connected to ' + w.ssid); }
                info = null; render();
              } }, 'Connect')));
          }
        }
      }

      body.append(el('h3', {}, 'This computer'));
      const hn = el('input', { value: info.hostname || '', style: { width: '180px' } });
      body.append(card('🖥️ Computer name', 'How this PC appears on the network',
        onWindows || info.readOnly ? el('span', {}, info.hostname) : el('div', { style: { display: 'flex', gap: '6px' } }, hn, el('button', { class: 'btn outline', onclick: async () => {
          const r = await AdminJob.capture('hostname', hn.value.trim());
          toast('Computer name', r.code === 0 ? 'Changed. Restart to apply everywhere.' : r.text.trim() || 'Failed');
        } }, 'Rename'))));
      if (!onWindows && !info.readOnly) body.append(card('🧱 Firewall', 'Allow or block ports and incoming connections', el('button', { class: 'btn outline', onclick: () => launch('security', { page: 'firewall' }) }, 'Open')));
    }

    function renderEdit(d) {
      if (!d || !d.settings) { editing = null; return render(); }
      const s = d.settings;
      const method = el('select', {}, el('option', { value: 'auto', selected: s['ipv4.method'] !== 'manual' }, 'Automatic (DHCP)'), el('option', { value: 'manual', selected: s['ipv4.method'] === 'manual' }, 'Manual (static IP)'));
      const addr = el('input', { value: s['ipv4.addresses'] || '', placeholder: '192.168.1.50/24', style: { width: '200px' } });
      const gw = el('input', { value: s['ipv4.gateway'] && s['ipv4.gateway'] !== '--' ? s['ipv4.gateway'] : '', placeholder: '192.168.1.1', style: { width: '200px' } });
      const dns = el('input', { value: (s['ipv4.dns'] || '').replace(/--/, ''), placeholder: '8.8.8.8, 1.1.1.1', style: { width: '200px' } });
      const v6 = el('select', {}, ...[['auto', 'Automatic'], ['disabled', 'Off'], ['ignore', 'Ignore (leave as is)']].map(([v, t]) => el('option', { value: v, selected: s['ipv6.method'] === v }, t)));
      const manualRows = [addr, gw].map(x => x.closest ? x : x);
      const upd = () => manualRows.forEach(x => x.disabled = method.value !== 'manual');
      method.onchange = upd; upd();
      body.append(
        el('p', { style: { color: 'var(--fg2)' } }, `Connection "${d.connection}" on ${d.device}`),
        el('h3', {}, 'Internet Protocol version 4 (TCP/IPv4)'),
        card('Assign IP address', '', method),
        card('IP address / prefix', 'e.g. 192.168.1.50/24  (/24 = mask 255.255.255.0)', addr),
        card('Default gateway', '', gw),
        card('DNS servers', 'Optional. Separate with commas', dns),
        el('h3', {}, 'Internet Protocol version 6 (TCP/IPv6)'),
        card('IPv6', '', v6),
        el('div', { style: { display: 'flex', gap: '8px', marginTop: '12px' } },
          el('button', { class: 'btn primary', onclick: async () => {
            if (!(await act('ipv4', d.connection, method.value, addr.value.trim(), gw.value.trim(), dns.value.trim()))) return;
            if (!(await act('ipv6', d.connection, v6.value))) return;
            toast('Network', 'Applying settings…', 2000);
            await act('up', d.connection);
            editing = null; info = null; render();
          } }, 'Save & apply'),
          el('button', { class: 'btn outline', onclick: () => { editing = null; render(); } }, 'Cancel')));
    }
    render();
    return win;
  }
});
