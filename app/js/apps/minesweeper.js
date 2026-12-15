/* ============ Minesweeper ============ */
registerApp('minesweeper', {
  name: 'Minesweeper', icon: '💣',
  launch() {
    const levels = { Easy: [9, 9, 10], Medium: [16, 16, 40], Hard: [16, 30, 99] };
    let R, C, M, cells, first, over, flags, opened, timer, secs;
    const grid = el('div', { class: 'ms-grid' });
    const mineLbl = el('span'), timeLbl = el('span');
    const face = el('button', { class: 'btn outline', style: { fontSize: '20px' }, onclick: () => start(cur) }, '🙂');
    let cur = 'Easy';
    const lvlSel = el('select', { onchange: e => start(e.target.value) }, ...Object.keys(levels).map(k => el('option', {}, k)));
    const root = el('div', { class: 'ms' }, el('div', { class: 'ms-bar' }, lvlSel, '💣', mineLbl, face, '⏱', timeLbl), el('div', { class: 'scroll' }, grid));
    const win = WM.create({ app: 'minesweeper', title: 'Minesweeper', icon: '💣', width: 360, height: 440, content: root, onClose: () => clearInterval(timer) });
    const colors = ['', '#2563eb', '#16a34a', '#dc2626', '#7c3aed', '#b45309', '#0891b2', '#111', '#6b7280'];

    function start(level) {
      cur = level; [R, C, M] = levels[level];
      cells = []; first = true; over = false; flags = 0; opened = 0; secs = 0;
      clearInterval(timer); timer = null;
      face.textContent = '🙂'; timeLbl.textContent = '0'; mineLbl.textContent = M;
      grid.style.gridTemplateColumns = `repeat(${C}, 26px)`;
      grid.innerHTML = '';
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const d = el('div', { class: 'ms-c' });
        const cell = { r, c, mine: false, open: false, flag: false, n: 0, d };
        d.addEventListener('click', () => open(cell));
        d.addEventListener('contextmenu', e => { e.preventDefault(); flag(cell); });
        cells.push(cell); grid.append(d);
      }
      if (WM.get(win.id)) {
        const w = WM.get(win.id).el;
        if (!w.classList.contains('maximized')) { w.style.width = Math.max(360, C * 28 + 50) + 'px'; w.style.height = (R * 28 + 140) + 'px'; }
      }
    }
    const at = (r, c) => cells[r * C + c];
    const nbrs = (cell) => { const o = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const r = cell.r + dr, c = cell.c + dc; if ((dr || dc) && r >= 0 && c >= 0 && r < R && c < C) o.push(at(r, c)); } return o; };
    function plant(safe) {
      const banned = new Set([safe, ...nbrs(safe)]);
      let n = 0;
      while (n < M) { const x = cells[Math.floor(Math.random() * cells.length)]; if (!x.mine && !banned.has(x)) { x.mine = true; n++; } }
      cells.forEach(x => x.n = nbrs(x).filter(y => y.mine).length);
      timer = setInterval(() => { secs++; timeLbl.textContent = secs; }, 1000);
    }
    function open(cell) {
      if (over || cell.flag) return;
      if (first) { first = false; plant(cell); }
      if (cell.open) { // chord
        const f = nbrs(cell).filter(x => x.flag).length;
        if (f === cell.n) nbrs(cell).filter(x => !x.open && !x.flag).forEach(open);
        return;
      }
      cell.open = true; opened++;
      cell.d.classList.add('open');
      if (cell.mine) { cell.d.classList.add('boom'); return lose(); }
      if (cell.n) { cell.d.textContent = cell.n; cell.d.style.color = colors[cell.n]; }
      else nbrs(cell).forEach(x => { if (!x.open && !x.flag) open(x); });
      if (opened === R * C - M && !over) win_();
    }
    function flag(cell) {
      if (over || cell.open) return;
      cell.flag = !cell.flag; flags += cell.flag ? 1 : -1;
      cell.d.textContent = cell.flag ? '🚩' : '';
      mineLbl.textContent = M - flags;
    }
    function lose() { over = true; clearInterval(timer); face.textContent = '😵'; cells.forEach(x => { if (x.mine && !x.flag) x.d.textContent = '💣'; }); }
    function win_() { over = true; clearInterval(timer); face.textContent = '😎'; toast('Minesweeper', `You won in ${secs} seconds!`); }
    start('Easy');
    return win;
  }
});
