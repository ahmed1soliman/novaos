/* ============ Paint ============ */
registerApp('paint', {
  name: 'Paint', icon: '🎨',
  launch(args) {
    let path = args.path || null, tool = 'pen', color = '#1e40af', size = 4, drawing = false, sx = 0, sy = 0, snapshot = null;
    const undo = [];
    const cv = el('canvas', { width: 900, height: 560 });
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);

    const tools = [['pen', '✏️ Pen'], ['eraser', '🧽 Eraser'], ['line', '╱ Line'], ['rect', '▭ Rect'], ['ellipse', '◯ Ellipse'], ['fill', '🪣 Fill'], ['text', 'A Text']];
    const toolBtns = tools.map(([id, label]) => el('button', { onclick: () => { tool = id; toolBtns.forEach(b => b.classList.toggle('on', b.dataset.t === id)); }, 'data-t': id, class: id === tool ? 'on' : '' }, label));
    const colorIn = el('input', { type: 'color', value: color, oninput: e => color = e.target.value });
    const quick = ['#000000', '#ffffff', '#ef4444', '#f59e0b', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#78716c']
      .map(c => el('button', { style: { background: c, width: '20px', height: '20px', padding: '0', border: '1px solid var(--border)' }, onclick: () => { color = c; colorIn.value = c; } }));
    const sizeIn = el('input', { type: 'range', min: 1, max: 40, value: size, oninput: e => size = +e.target.value, style: { width: '90px', padding: '0', border: '0', background: 'transparent' } });

    const bar = el('div', { class: 'toolbar paint-tools' },
      el('button', { onclick: () => launch('paint') }, '📄'), el('button', { onclick: open, title: 'Open' }, '📂'), el('button', { onclick: save, title: 'Save' }, '💾'),
      el('button', { onclick: exportPng, title: 'Export PNG' }, '⬇ PNG'), el('button', { onclick: doUndo, title: 'Undo (Ctrl+Z)' }, '↶'),
      el('button', { onclick: () => { pushUndo(); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }, title: 'Clear' }, '🗑'),
      ' | ', ...toolBtns, ' | ', colorIn, ...quick, ' Size ', sizeIn);
    const root = el('div', { class: 'app-fill' }, bar, el('div', { class: 'paint-area' }, cv));
    const win = WM.create({ app: 'paint', title: 'Untitled - Paint', icon: '🎨', width: 980, height: 680, content: root });

    function pos(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
    function pushUndo() { undo.push(ctx.getImageData(0, 0, cv.width, cv.height)); if (undo.length > 30) undo.shift(); }
    function doUndo() { const d = undo.pop(); if (d) ctx.putImageData(d, 0, 0); }

    cv.addEventListener('pointerdown', async e => {
      const [x, y] = pos(e);
      pushUndo();
      if (tool === 'fill') return flood(Math.floor(x), Math.floor(y));
      if (tool === 'text') {
        const t = await Dialog.prompt('Text', 'Text to place:', '');
        if (t) { ctx.fillStyle = color; ctx.font = `${size * 5}px sans-serif`; ctx.fillText(t, x, y); }
        return;
      }
      drawing = true; sx = x; sy = y; cv.setPointerCapture(e.pointerId);
      snapshot = ctx.getImageData(0, 0, cv.width, cv.height);
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x, y);
    });
    cv.addEventListener('pointermove', e => {
      if (!drawing) return;
      const [x, y] = pos(e);
      ctx.lineWidth = tool === 'eraser' ? size * 3 : size;
      ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : color;
      if (tool === 'pen' || tool === 'eraser') { ctx.lineTo(x, y); ctx.stroke(); return; }
      ctx.putImageData(snapshot, 0, 0);
      ctx.beginPath();
      if (tool === 'line') { ctx.moveTo(sx, sy); ctx.lineTo(x, y); }
      if (tool === 'rect') ctx.rect(sx, sy, x - sx, y - sy);
      if (tool === 'ellipse') ctx.ellipse((sx + x) / 2, (sy + y) / 2, Math.abs(x - sx) / 2, Math.abs(y - sy) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    cv.addEventListener('pointerup', () => { drawing = false; });

    function flood(x, y) {
      const img = ctx.getImageData(0, 0, cv.width, cv.height), d = img.data, W = cv.width, H = cv.height;
      const i0 = (y * W + x) * 4, t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
      const n = parseInt(color.slice(1), 16), f = [n >> 16 & 255, n >> 8 & 255, n & 255, 255];
      if (t.every((v, i) => v === f[i])) return;
      const match = i => Math.abs(d[i] - t[0]) < 24 && Math.abs(d[i + 1] - t[1]) < 24 && Math.abs(d[i + 2] - t[2]) < 24 && Math.abs(d[i + 3] - t[3]) < 24;
      const stack = [[x, y]];
      while (stack.length) {
        let [cx, cy] = stack.pop();
        let i = (cy * W + cx) * 4;
        while (cx >= 0 && match(i)) { cx--; i -= 4; }
        cx++; i += 4;
        let up = false, dn = false;
        while (cx < W && match(i)) {
          d[i] = f[0]; d[i + 1] = f[1]; d[i + 2] = f[2]; d[i + 3] = 255;
          if (cy > 0) { const m = match(i - W * 4); if (m && !up) { stack.push([cx, cy - 1]); up = true; } else if (!m) up = false; }
          if (cy < H - 1) { const m = match(i + W * 4); if (m && !dn) { stack.push([cx, cy + 1]); dn = true; } else if (!m) dn = false; }
          cx++; i += 4;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    function load(p) {
      const img = new Image();
      img.onload = () => { cv.width = img.width; cv.height = img.height; ctx.drawImage(img, 0, 0); };
      img.src = /\.img$/i.test(p) || !VFS.isReal ? VFS.read(p) : VFS.url(p);
      path = p; win.setTitle(VFS.basename(p) + ' - Paint');
    }
    async function open() { const p = await FilePicker('open', '', '/Pictures'); if (p) try { load(p); } catch (e) { toast('Paint', e.message); } }
    async function save() {
      if (!path || !/\.(img|png)$/i.test(path)) { path = await FilePicker('save', VFS.isReal ? 'Drawing.png' : 'Drawing.img', '/Pictures'); if (!path) return; if (!/\.(img|png)$/i.test(path)) path += VFS.isReal ? '.png' : '.img'; }
      try { /\.png$/i.test(path) ? VFS.writeDataUrl(path, cv.toDataURL('image/png')) : VFS.write(path, cv.toDataURL('image/png')); win.setTitle(VFS.basename(path) + ' - Paint'); toast('Paint', 'Saved ' + VFS.basename(path), 1500); }
      catch (e) { toast('Paint', e.message); }
    }
    function exportPng() { const a = el('a', { href: cv.toDataURL('image/png'), download: (path ? VFS.basename(path).replace(/\.\w+$/, '') : 'drawing') + '.png' }); a.click(); }
    root.tabIndex = 0;
    root.addEventListener('keydown', e => { if (e.ctrlKey && e.key === 'z') doUndo(); if (e.ctrlKey && e.key === 's') { e.preventDefault(); save(); } });
    if (path) try { load(path); } catch (e) { toast('Paint', e.message); }
    return win;
  }
});
