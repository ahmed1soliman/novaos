/* ============ Calculator ============ */
registerApp('calculator', {
  name: 'Calculator', icon: '🧮', single: true,
  launch() {
    let cur = '0', prev = null, op = null, fresh = false, expr = '';
    const disp = el('div', { class: 'calc-disp' }, '0');
    const exprEl = el('div', { class: 'calc-expr' });
    const keys = el('div', { class: 'calc-keys' });
    const layout = ['%', 'CE', 'C', '⌫', '1/x', 'x²', '√x', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '±', '0', '.', '='];
    for (const k of layout) {
      keys.append(el('button', { class: /[0-9.±]/.test(k) && k.length <= 1 || k === '±' ? 'num' : k === '=' ? 'eq' : '', onclick: () => press(k) }, k));
    }
    const root = el('div', { class: 'calc' }, exprEl, disp, keys);
    const win = WM.create({ app: 'calculator', title: 'Calculator', icon: '🧮', width: 330, height: 500, content: root, minWidth: 280, minHeight: 400 });

    const fmt = n => {
      if (!isFinite(n)) return 'Cannot divide by zero';
      const s = String(+n.toPrecision(14));
      return s.length > 16 ? n.toExponential(9) : s;
    };
    const calc = (a, b, o) => ({ '+': a + b, '−': a - b, '×': a * b, '÷': a / b })[o];
    function show() { disp.textContent = cur; exprEl.textContent = expr; disp.style.fontSize = cur.length > 12 ? '28px' : '44px'; }

    function press(k) {
      if (cur === 'Cannot divide by zero' && k !== 'C') { cur = '0'; }
      if (/^[0-9]$/.test(k)) { cur = (fresh || cur === '0') ? k : (cur.length < 16 ? cur + k : cur); fresh = false; }
      else if (k === '.') { if (fresh) { cur = '0.'; fresh = false; } else if (!cur.includes('.')) cur += '.'; }
      else if (k === '±') cur = fmt(-parseFloat(cur));
      else if (k === '⌫') { if (!fresh) cur = cur.length > 1 ? cur.slice(0, -1) : '0'; }
      else if (k === 'CE') cur = '0';
      else if (k === 'C') { cur = '0'; prev = null; op = null; expr = ''; }
      else if (k === '%') cur = fmt(prev != null ? prev * parseFloat(cur) / 100 : parseFloat(cur) / 100);
      else if (k === '1/x') { expr = `1/(${cur})`; cur = fmt(1 / parseFloat(cur)); fresh = true; }
      else if (k === 'x²') { expr = `sqr(${cur})`; cur = fmt(parseFloat(cur) ** 2); fresh = true; }
      else if (k === '√x') { expr = `√(${cur})`; cur = parseFloat(cur) < 0 ? 'Invalid input' : fmt(Math.sqrt(parseFloat(cur))); fresh = true; }
      else if ('+−×÷'.includes(k)) {
        if (op && !fresh) cur = fmt(calc(prev, parseFloat(cur), op));
        prev = parseFloat(cur); op = k; fresh = true; expr = `${cur} ${k}`;
      }
      else if (k === '=') {
        if (op) { const b = parseFloat(cur); expr = `${fmt(prev)} ${op} ${b} =`; cur = fmt(calc(prev, b, op)); op = null; prev = null; fresh = true; }
      }
      show();
    }
    root.tabIndex = 0;
    root.addEventListener('keydown', e => {
      const map = { '*': '×', '/': '÷', '-': '−', '+': '+', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', Delete: 'CE', '%': '%', '.': '.', ',': '.' };
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (map[e.key]) { e.preventDefault(); press(map[e.key]); }
    });
    setTimeout(() => root.focus(), 50);
    return win;
  }
});
