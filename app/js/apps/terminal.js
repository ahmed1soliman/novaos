/* ============ Terminal ============ */
registerApp('terminal', {
  name: 'Terminal', icon: '⌨️',
  launch(args) {
    let cwd = VFS.norm(args.cwd || '/');
    const hist = Store.get('term.hist', []); let hi = hist.length;
    const out = el('div');
    const input = el('input', { spellcheck: 'false', autocomplete: 'off' });
    const promptEl = el('span', { class: 'p' });
    const inLine = el('div', { class: 'in' }, promptEl, input);
    const term = el('div', { class: 'term' }, out, inLine);
    const win = WM.create({ app: 'terminal', title: 'Terminal', icon: '⌨️', width: 760, height: 440, content: term });
    term.addEventListener('click', () => { if (!getSelection().toString()) input.focus(); });

    const prompt = () => `${VFS.display(cwd)}> `;
    const print = (text = '', cls = '') => { out.append(el('div', { class: 'line ' + cls }, text)); term.scrollTop = term.scrollHeight; };
    const printHtml = (html) => { out.append(el('div', { class: 'line', html })); term.scrollTop = term.scrollHeight; };
    const updPrompt = () => { promptEl.textContent = prompt(); };

    print('NovaOS Terminal [Version 1.5]', 'c');
    print('Type "help" to see the available commands.\n');
    updPrompt();

    function parse(line) {
      const parts = []; let cur = '', q = false;
      for (const ch of line) {
        if (ch === '"') { q = !q; continue; }
        if (ch === ' ' && !q) { if (cur) parts.push(cur); cur = ''; continue; }
        cur += ch;
      }
      if (cur) parts.push(cur);
      return parts;
    }
    const P = (p) => VFS.join(cwd, p);

    const cmds = {
      help() {
        print(
`Files & folders:
  dir / ls [path]        list a folder          cd <path>          change folder
  mkdir <name>           make a folder          rmdir / del / rm   delete
  type / cat <file>      show a file            touch <file>       create empty file
  copy / cp <src> <dir>  copy                   move / mv <src> <dir>  move
  ren <file> <newname>   rename                 tree [path]        folder tree
  echo <text> [> file]   print or write text    pwd                current folder
Programs & drives:
  run / install <file.exe|.msi>  run or install a Windows program
  programs               list Windows programs  drives             list drives (cd D: to switch)
  devmgr / update        Device Manager / NovaOS Update        dos   exit to NovaDOS (ISO)
System:
  start / open <app|file>  open an app or file  apps               list installed apps
  ps                     running windows        kill <n>           close window n
  calc <expression>      calculator             date / time        date and time
  whoami / ver / sysinfo  system info           history            command history
  cls / clear            clear screen           exit               close the terminal
  shutdown / restart / lock`, 'y');
      },
      dir(a) { cmds.ls(a); },
      ls(a) {
        const p = a[0] ? P(a[0]) : cwd;
        const items = VFS.list(p);
        print(` Directory of ${VFS.display(p)}\n`);
        for (const it of items) print(`${formatDate(it.mtime).padEnd(22)}${it.isDir ? '<DIR>'.padEnd(12) : formatSize(it.size).padStart(10) + '  '}${it.name}`, it.isDir ? 'd' : '');
        print(`               ${items.filter(i => !i.isDir).length} File(s)   ${items.filter(i => i.isDir).length} Dir(s)`);
      },
      cd(a) {
        if (!a[0]) return print(VFS.display(cwd));
        const p = P(a[0]);
        if (!VFS.isDir(p)) throw new Error('The system cannot find the path specified.');
        cwd = p;
      },
      pwd() { print(VFS.display(cwd)); },
      mkdir(a) { if (!a[0]) throw new Error('Usage: mkdir <name>'); a.forEach(n => VFS.mkdir(P(n))); },
      rmdir(a) { cmds.rm(a); }, del(a) { cmds.rm(a); },
      rm(a) { if (!a[0]) throw new Error('Usage: rm <path>'); a.forEach(n => VFS.remove(P(n))); },
      type(a) { cmds.cat(a); },
      cat(a) { if (!a[0]) throw new Error('Usage: cat <file>'); print(VFS.read(P(a[0]))); },
      touch(a) { if (!a[0]) throw new Error('Usage: touch <file>'); if (!VFS.exists(P(a[0]))) VFS.write(P(a[0]), ''); },
      copy(a) { cmds.cp(a); },
      cp(a) { if (a.length < 2) throw new Error('Usage: cp <src> <folder>'); VFS.copy(P(a[0]), P(a[1])); print('        1 file(s) copied.'); },
      move(a) { cmds.mv(a); },
      mv(a) { if (a.length < 2) throw new Error('Usage: mv <src> <folder>'); VFS.move(P(a[0]), P(a[1])); print('        1 file(s) moved.'); },
      ren(a) { if (a.length < 2) throw new Error('Usage: ren <file> <newname>'); VFS.rename(P(a[0]), a[1]); },
      tree(a) {
        const walk = (p, pre) => VFS.list(p).forEach((it, i, arr) => {
          const last = i === arr.length - 1;
          print(pre + (last ? '└── ' : '├── ') + it.name, it.isDir ? 'd' : '');
          if (it.isDir) walk(it.path, pre + (last ? '    ' : '│   '));
        });
        const p = a[0] ? P(a[0]) : cwd;
        print(VFS.display(p)); walk(p, '');
      },
      echo(a, raw) {
        const m = raw.match(/^echo\s+(.*?)\s*(>>?)\s*(.+)$/i);
        if (m) {
          const p = P(m[3].replace(/"/g, ''));
          const prevText = m[2] === '>>' && VFS.exists(p) ? VFS.read(p) + '\n' : '';
          VFS.write(p, prevText + m[1]);
        } else print(raw.replace(/^echo\s?/i, ''));
      },
      start(a) { cmds.open(a); },
      open(a) {
        if (!a[0]) throw new Error('Usage: open <app|file>');
        if (Apps[a[0]]) return launch(a[0]);
        const p = P(a[0]);
        if (!VFS.exists(p)) throw new Error(`'${a[0]}' is not an app or a file.`);
        openFile(p);
      },
      run(a) { if (!a[0]) throw new Error('Usage: run <program.exe>'); const p = P(a[0]); if (!VFS.exists(p)) throw new Error('File not found'); runProgramFile(p); },
      install(a) { cmds.run(a); },
      programs() { const l = Programs.list(); if (!l.length) print('No Windows programs found (or not running in the NovaOS app).'); l.forEach(x => print('  ' + x.name)); },
      drives() { VFS.list('/:').forEach(d => print('  ' + d.name)); },
      devmgr() { launch('devmgr'); }, update() { launch('updates'); }, dos() { Power.toDos(); },
      notepad(a) { launch('notepad', a[0] ? { path: P(a[0]) } : {}); },
      explorer(a) { launch('explorer', { path: a[0] ? P(a[0]) : cwd }); },
      apps() { Object.values(Apps).forEach(x => print(`  ${x.id.padEnd(14)}${x.name}`)); },
      ps() { WM.list().forEach((w, i) => print(`  ${String(i + 1).padStart(3)}  ${(w.app || '-').padEnd(13)}${w.title}`)); },
      kill(a) { const w = WM.list()[parseInt(a[0]) - 1]; if (!w) throw new Error('No such window'); WM.close(w.id); },
      calc(a, raw) {
        const e = raw.replace(/^calc\s*/i, '').replace(/\^/g, '**');
        if (!/^[0-9+\-*/().%\s*]+$/.test(e)) throw new Error('Only numbers and + - * / ^ % ( ) are allowed');
        print(String(Function('"use strict";return (' + e + ')')()));
      },
      date() { print(new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })); },
      time() { print(new Date().toLocaleTimeString()); },
      whoami() { print('novaos\\' + Settings.data.user.toLowerCase()); },
      ver() { print('NovaOS [Version 1.5.0]'); },
      sysinfo() {
        printHtml(
`<span class="d">    ◆◆◆◆     </span>  <span class="p">${escapeHtml(Settings.data.user)}@novaos</span>
<span class="d">   ◆◆◆◆◆◆    </span>  ----------------
<span class="d">  ◆◆◆◆◆◆◆◆   </span>  <span class="y">OS:</span> NovaOS 1.5
<span class="d">   ◆◆◆◆◆◆    </span>  <span class="y">Shell:</span> Nova Terminal
<span class="d">    ◆◆◆◆     </span>  <span class="y">Screen:</span> ${innerWidth}x${innerHeight}
               <span class="y">Windows open:</span> ${WM.list().length}
               <span class="y">Storage used:</span> ${VFS.usageText()}
               <span class="y">Uptime:</span> ${Math.floor((Date.now() - BOOT_TIME) / 60000)} min
               <span class="y">Engine:</span> ${escapeHtml(navigator.userAgent.match(/(Chrome|Firefox|Electron)\/[\d.]+/g)?.join(', ') || 'Web')}`);
      },
      neofetch() { cmds.sysinfo(); },
      history() { hist.forEach((h, i) => print(`  ${i + 1}  ${h}`)); },
      cls() { out.innerHTML = ''; }, clear() { out.innerHTML = ''; },
      exit() { win.close(); },
      shutdown() { Power.shutdown(); }, restart() { Power.restart(); }, lock() { Power.lock(); }
    };

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const raw = input.value.trim();
        print(prompt() + input.value);
        input.value = '';
        if (raw) {
          hist.push(raw); if (hist.length > 100) hist.shift(); hi = hist.length; Store.set('term.hist', hist);
          const a = parse(raw); const c = a.shift().toLowerCase();
          if (cmds[c]) { try { cmds[c](a, raw); } catch (err) { print(err.message, 'e'); } }
          else if (Apps[c]) launch(c);
          else print(`'${c}' is not recognized as a command. Type "help".`, 'e');
        }
        updPrompt();
        term.scrollTop = term.scrollHeight;
      } else if (e.key === 'ArrowUp') { if (hi > 0) input.value = hist[--hi]; e.preventDefault(); }
      else if (e.key === 'ArrowDown') { hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; e.preventDefault(); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        const parts = input.value.split(' '); const last = parts.pop();
        const base = last.includes('/') || last.includes('\\') ? last.replace(/[^/\\]*$/, '') : '';
        const dirP = P(base || '.');
        if (!VFS.isDir(dirP)) return;
        const pre = last.slice(base.length).toLowerCase();
        const m = VFS.list(dirP).filter(i => i.name.toLowerCase().startsWith(pre));
        if (m.length === 1) { parts.push(base + (m[0].name.includes(' ') ? `"${m[0].name}"` : m[0].name)); input.value = parts.join(' '); }
        else if (m.length > 1) print(m.map(i => i.name).join('   '));
      } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.innerHTML = ''; }
    });
    setTimeout(() => input.focus(), 50);
    return win;
  }
});
