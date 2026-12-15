/* ============ Task Manager: processes, performance, services ============ */
registerApp('taskmgr', {
  name: 'Task Manager', icon: '📊', single: true,
  launch(args) {
    const nova = window.nova, real = !!(nova && nova.sys), onWindows = nova && nova.info.platform === 'win32';
    let tab = args.tab || 'processes', sel = null, sortKey = 'cpu', filter = '', procs = [], services = null;
    const tabsEl = el('div', { class: 'toolbar' });
    const content = el('div', { class: 'scroll' });
    const status = el('div', { class: 'statusbar' });
    const win = WM.create({ app: 'taskmgr', title: 'Task Manager', icon: '📊', width: 820, height: 600, content: el('div', { class: 'app-fill' }, tabsEl, content, status) });
    const alive = () => !!WM.get(win.id);

    function renderTabs() {
      tabsEl.innerHTML = '';
      for (const [id, label] of [['processes', '📋 Processes'], ['performance', '📈 Performance'], ['services', '⚙️ Services']])
        tabsEl.append(el('button', { style: tab === id ? { background: 'var(--accent-soft)' } : {}, onclick: () => { tab = id; sel = null; render(); } }, label));
      const search = el('input', { placeholder: 'Search…', value: filter, style: { marginLeft: 'auto', width: '180px' } });
      search.oninput = () => { filter = search.value.toLowerCase(); renderBody(); };
      if (tab !== 'performance') tabsEl.append(search);
    }

    /* ---------- Processes ---------- */
    function procTable() {
      const box = el('div');
      const apps = WM.list().filter(w => !filter || w.title.toLowerCase().includes(filter));
      box.append(el('div', { style: { padding: '8px 12px 4px', fontWeight: '600' } }, `Apps (${apps.length})`));
      const t1 = el('table', { class: 'grid' }, el('tbody', {}, ...apps.map(w => el('tr', { class: sel === w.id ? 'sel' : '', onclick: () => { sel = w.id; renderBody(); }, ondblclick: () => WM.focus(w.id) },
        el('td', {}, w.icon + '  ' + w.title), el('td', {}, w.minimized ? 'Minimized' : w.id === WM.active() ? 'Active' : 'Running')))));
      box.append(t1);
      if (real) {
        const list = procs.filter(p => !filter || (p.name + ' ' + (p.cmd || '')).toLowerCase().includes(filter))
          .sort((a, b) => sortKey === 'name' ? a.name.localeCompare(b.name) : (b[sortKey] || 0) - (a[sortKey] || 0));
        box.append(el('div', { style: { padding: '12px 12px 4px', fontWeight: '600' } }, `System processes (${list.length})`));
        const th = (k, t) => el('th', { style: { cursor: 'default' }, onclick: () => { sortKey = k; renderBody(); } }, t + (sortKey === k ? ' ▾' : ''));
        box.append(el('table', { class: 'grid' },
          el('thead', {}, el('tr', {}, th('name', 'Name'), th('pid', 'PID'), el('th', {}, 'User'), th('cpu', 'CPU'), th('mem', 'Memory'))),
          el('tbody', {}, ...list.slice(0, 300).map(p => el('tr', { class: sel === p.pid ? 'sel' : '', title: p.cmd || p.name, onclick: () => { sel = p.pid; renderBody(); } },
            el('td', {}, p.name), el('td', {}, p.pid), el('td', {}, p.user || ''), el('td', {}, p.cpu == null ? '' : p.cpu.toFixed(1) + '%'), el('td', {}, formatSize(p.mem || 0)))))));
      }
      return box;
    }
    async function endTask() {
      if (!sel) return;
      if (typeof sel === 'string') return WM.close(sel);
      const p = procs.find(x => x.pid === sel);
      if (!(await Dialog.confirm('End process', `End "${p ? p.name : sel}" (PID ${sel})? Unsaved data in it will be lost.`))) return;
      const r = await nova.sys('kill', sel);
      if (!r.ok) toast('Task Manager', r.error); else { sel = null; setTimeout(loadProcs, 500); }
    }
    async function loadProcs() { if (real && alive()) { procs = await nova.sys('processes') || []; if (tab === 'processes') renderBody(); } }

    /* ---------- Performance ---------- */
    const hist = { cpu: [], mem: [], disk: [], net: [] };
    let perf = null;
    const graphs = {};
    function graph(key, title, color) {
      const cv = el('canvas', { width: 360, height: 90, style: { width: '100%', height: '90px' } });
      const val = el('div', { style: { fontSize: '20px', fontWeight: '600' } }, '—'), sub = el('small', { style: { color: 'var(--fg2)' } }, '');
      graphs[key] = { cv, val, sub, color };
      return el('div', { class: 'set-card', style: { flexDirection: 'column', alignItems: 'stretch', margin: '0' } }, el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' } }, el('b', {}, title), val), cv, sub);
    }
    function drawGraph(key, data, max = 100) {
      const g = graphs[key]; if (!g) return;
      const c = g.cv.getContext('2d'), W = g.cv.width, H = g.cv.height;
      c.clearRect(0, 0, W, H);
      c.strokeStyle = 'rgba(128,128,128,.2)';
      for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(0, H * i / 4); c.lineTo(W, H * i / 4); c.stroke(); }
      if (!data.length) return;
      c.beginPath(); c.moveTo(W - (data.length - 1) * W / 59, H);
      data.forEach((v, i) => c.lineTo(W - (data.length - 1 - i) * W / 59, H - Math.min(1, v / max) * H));
      c.lineTo(W, H); c.closePath();
      c.fillStyle = g.color + '40'; c.fill(); c.strokeStyle = g.color; c.lineWidth = 1.5; c.stroke();
    }
    const push = (a, v) => { a.push(v); if (a.length > 60) a.shift(); };
    async function tickPerf() {
      if (!alive()) return clearInterval(timer);
      if (real) perf = await nova.sys('perf');
      else perf = { cpu: Math.round(5 + Math.random() * 10 + WM.list().length * 2), cores: navigator.hardwareConcurrency || 4, memTotal: 0, memFree: 0 };
      push(hist.cpu, perf.cpu);
      if (perf.memTotal) push(hist.mem, 100 * (1 - perf.memFree / perf.memTotal));
      if (perf.disk) push(hist.disk, 100 * (1 - perf.disk.free / perf.disk.total));
      if (perf.net) push(hist.net, (perf.net.rx + perf.net.tx) / 1024);
      if (tab === 'performance') updatePerf();
      status.textContent = `CPU ${perf.cpu}%` + (perf.memTotal ? `   |   Memory ${Math.round(100 * (1 - perf.memFree / perf.memTotal))}%` : '') + `   |   ${WM.list().length} NovaOS windows` + (real ? `   |   ${procs.length} processes` : '');
    }
    function updatePerf() {
      if (!perf || !graphs.cpu) return;
      graphs.cpu.val.textContent = perf.cpu + '%'; graphs.cpu.sub.textContent = `${perf.cpuModel || 'Processor'}  •  ${perf.cores} cores` + (perf.load ? `  •  load ${perf.load[0].toFixed(2)}` : '');
      drawGraph('cpu', hist.cpu);
      if (graphs.mem && perf.memTotal) { const used = perf.memTotal - perf.memFree; graphs.mem.val.textContent = formatSize(used); graphs.mem.sub.textContent = `${formatSize(used)} used of ${formatSize(perf.memTotal)}`; drawGraph('mem', hist.mem); }
      if (graphs.disk && perf.disk) { graphs.disk.val.textContent = Math.round(hist.disk[hist.disk.length - 1]) + '%'; graphs.disk.sub.textContent = `${formatSize(perf.disk.free)} free of ${formatSize(perf.disk.total)}`; drawGraph('disk', hist.disk); }
      if (graphs.net && perf.net) {
        const mx = Math.max(64, ...hist.net);
        graphs.net.val.textContent = (perf.net.rx / 1024).toFixed(0) + ' / ' + (perf.net.tx / 1024).toFixed(0) + ' KB/s';
        graphs.net.sub.textContent = 'Receive / Send';
        drawGraph('net', hist.net, mx);
      }
    }

    /* ---------- Services ---------- */
    async function svcBody() {
      const box = el('div');
      if (!real) { box.append(el('p', { style: { padding: '12px' } }, 'Services need the NovaOS app or the NovaOS system.')); return box; }
      if (onWindows) { box.append(el('div', { style: { padding: '14px' } }, el('p', {}, 'Windows services are managed in the Windows Services console.'), el('button', { class: 'btn primary', onclick: () => nova.sys('win-open', 'services') }, 'Open Services'))); return box; }
      if (!services) { services = await nova.sys('services'); }
      if (!services.ok) { box.append(el('p', {}, services.error)); return box; }
      const list = services.services.filter(s => !filter || (s.name + s.desc).toLowerCase().includes(filter));
      box.append(el('table', { class: 'grid' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Name'), el('th', {}, 'Description'), el('th', {}, 'Status'))),
        el('tbody', {}, ...list.map(s => el('tr', { class: sel === s.name ? 'sel' : '', onclick: () => { sel = s.name; renderBody(); } },
          el('td', {}, s.name.replace(/\.service$/, '')), el('td', {}, s.desc), el('td', {}, s.active === 'active' ? '🟢 ' + s.sub : s.active === 'failed' ? '🔴 failed' : '⚪ ' + s.sub))))));
      return box;
    }
    async function svc(action) {
      if (!sel || typeof sel !== 'string' || !sel.endsWith('.service')) return toast('Services', 'Select a service first');
      const r = await AdminJob.capture('service-job', action, sel);
      toast('Services', r.code === 0 ? `${sel}: ${action} OK` : (r.text.trim() || 'Failed'));
      services = null; renderBody();
    }

    async function renderBody() {
      if (!alive()) return;
      const top = content.scrollTop;
      content.innerHTML = '';
      if (tab === 'processes') {
        content.append(procTable());
        content.append(el('div', { style: { position: 'sticky', bottom: '0', background: 'var(--bg)', padding: '8px', textAlign: 'right', borderTop: '1px solid var(--border)' } },
          el('button', { class: 'btn outline', onclick: endTask }, 'End task')));
      } else if (tab === 'performance') {
        Object.keys(graphs).forEach(k => delete graphs[k]);
        const g = el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', padding: '12px' } },
          graph('cpu', 'CPU', '#3b82f6'), real ? graph('mem', 'Memory', '#a855f7') : null, real ? graph('disk', 'Disk (C:)', '#22c55e') : null, real && !onWindows ? graph('net', 'Network', '#f59e0b') : null);
        content.append(g);
        if (!real) content.append(el('p', { style: { padding: '0 12px', color: 'var(--fg2)' } }, 'Real CPU, memory, disk and network values are shown in the NovaOS app and on the NovaOS system.'));
        updatePerf();
      } else {
        content.append(await svcBody());
        if (real && !onWindows) content.append(el('div', { style: { position: 'sticky', bottom: '0', background: 'var(--bg)', padding: '8px', textAlign: 'right', borderTop: '1px solid var(--border)', display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
          el('button', { class: 'btn outline', onclick: () => svc('start') }, '▶ Start'), el('button', { class: 'btn outline', onclick: () => svc('stop') }, '■ Stop'), el('button', { class: 'btn outline', onclick: () => svc('restart') }, '↻ Restart')));
      }
      content.scrollTop = top;
    }
    function render() { renderTabs(); renderBody(); }

    WM.onChange(() => { if (alive() && tab === 'processes') renderBody(); });
    const timer = setInterval(tickPerf, 1000);
    const ptimer = setInterval(() => { if (!alive()) return clearInterval(ptimer); if (tab === 'processes') loadProcs(); }, 3000);
    tickPerf(); loadProcs();
    render();
    return win;
  }
});
