/* ============ NovaOS Store (free apps) ============
   NovaOS system : Debian apps (apt) + Flathub (flatpak), .deb files
   NovaOS on Windows : winget (Microsoft's free package manager)          */
const STORE_CATALOG = [
  // Office
  { name: 'LibreOffice', icon: '📄', cat: 'Office', desc: 'Full office suite: documents, spreadsheets, presentations. Opens Word, Excel and PowerPoint files.', deb: 'libreoffice', winget: 'TheDocumentFoundation.LibreOffice' },
  { name: 'Thunderbird', icon: '✉️', cat: 'Office', desc: 'Email, calendar and contacts.', deb: 'thunderbird', winget: 'Mozilla.Thunderbird' },
  { name: 'PDF viewer (Evince / Sumatra)', icon: '📕', cat: 'Office', desc: 'Fast, simple PDF reader.', deb: 'evince', winget: 'SumatraPDF.SumatraPDF' },
  { name: 'Calibre', icon: '📚', cat: 'Office', desc: 'E-book library and reader.', deb: 'calibre', winget: 'calibre.calibre' },
  // Internet
  { name: 'Firefox', icon: '🦊', cat: 'Internet', desc: 'Fast, private web browser.', deb: 'firefox-esr', winget: 'Mozilla.Firefox' },
  { name: 'Chromium / Chrome', icon: '🌐', cat: 'Internet', desc: 'The open-source browser behind Google Chrome.', deb: 'chromium', winget: 'Google.Chrome' },
  { name: 'Telegram', icon: '✈️', cat: 'Internet', desc: 'Messaging app.', flatpak: 'org.telegram.desktop', winget: 'Telegram.TelegramDesktop' },
  { name: 'Zoom', icon: '🎥', cat: 'Internet', desc: 'Video meetings.', flatpak: 'us.zoom.Zoom', winget: 'Zoom.Zoom' },
  { name: 'Remmina', icon: '🖧', cat: 'Internet', desc: 'Remote desktop (RDP, VNC, SSH) to other computers.', deb: 'remmina' },
  { name: 'FileZilla', icon: '📡', cat: 'Internet', desc: 'FTP / SFTP file transfer.', deb: 'filezilla', winget: 'TimKosse.FileZilla.Client' },
  // Media
  { name: 'VLC media player', icon: '🎬', cat: 'Media', desc: 'Plays almost every video and audio format.', deb: 'vlc', winget: 'VideoLAN.VLC' },
  { name: 'Audacity', icon: '🎙️', cat: 'Media', desc: 'Record and edit audio.', deb: 'audacity', winget: 'Audacity.Audacity' },
  { name: 'OBS Studio', icon: '🔴', cat: 'Media', desc: 'Screen recording and live streaming.', deb: 'obs-studio', winget: 'OBSProject.OBSStudio' },
  { name: 'Kdenlive', icon: '🎞️', cat: 'Media', desc: 'Video editor.', deb: 'kdenlive', winget: 'KDE.Kdenlive' },
  { name: 'Spotify', icon: '🎵', cat: 'Media', desc: 'Music streaming (free with ads).', flatpak: 'com.spotify.Client', winget: 'Spotify.Spotify' },
  // Graphics
  { name: 'GIMP', icon: '🖌️', cat: 'Graphics', desc: 'Photo editing, like Photoshop.', deb: 'gimp', winget: 'GIMP.GIMP' },
  { name: 'Inkscape', icon: '✒️', cat: 'Graphics', desc: 'Vector drawing, like Illustrator.', deb: 'inkscape', winget: 'Inkscape.Inkscape' },
  { name: 'Blender', icon: '🧊', cat: 'Graphics', desc: '3D modelling, animation and rendering.', deb: 'blender', winget: 'BlenderFoundation.Blender' },
  // Engineering
  { name: 'KiCad', icon: '🔌', cat: 'Engineering', desc: 'Electronics: schematics and PCB design.', deb: 'kicad', winget: 'KiCad.KiCad' },
  { name: 'FreeCAD', icon: '⚙️', cat: 'Engineering', desc: '3D parametric CAD for mechanical design.', deb: 'freecad', winget: 'FreeCAD.FreeCAD' },
  { name: 'LibreCAD', icon: '📐', cat: 'Engineering', desc: '2D CAD drawings (DXF/DWG).', deb: 'librecad', winget: 'LibreCAD.LibreCAD' },
  { name: 'QElectroTech', icon: '⚡', cat: 'Engineering', desc: 'Electrical, hydraulic and pneumatic diagrams.', deb: 'qelectrotech' },
  { name: 'GNU Octave', icon: '📈', cat: 'Engineering', desc: 'Maths and engineering calculations (like MATLAB).', deb: 'octave', winget: 'GNU.Octave' },
  { name: 'Arduino IDE', icon: '🤖', cat: 'Engineering', desc: 'Program Arduino boards.', flatpak: 'cc.arduino.IDE2', winget: 'ArduinoSA.IDE.stable' },
  { name: 'Wireshark', icon: '🦈', cat: 'Engineering', desc: 'Network protocol analyser.', deb: 'wireshark', winget: 'WiresharkFoundation.Wireshark' },
  // Development
  { name: 'Visual Studio Code', icon: '🧑‍💻', cat: 'Development', desc: 'Code editor.', flatpak: 'com.visualstudio.code', winget: 'Microsoft.VisualStudioCode' },
  { name: 'Thonny (Python)', icon: '🐍', cat: 'Development', desc: 'Simple Python editor for learning.', deb: 'thonny', winget: 'AivarAnnamaa.Thonny' },
  { name: 'Geany', icon: '📝', cat: 'Development', desc: 'Light, fast text and code editor.', deb: 'geany', winget: 'Geany.Geany' },
  { name: 'Git', icon: '🌿', cat: 'Development', desc: 'Version control.', deb: 'git', winget: 'Git.Git' },
  // Utilities
  { name: 'Archive manager / 7-Zip', icon: '🗜️', cat: 'Utilities', desc: 'Open and create zip, rar, 7z files.', deb: 'xarchiver', winget: '7zip.7zip' },
  { name: 'GParted / disk tool', icon: '💽', cat: 'Utilities', desc: 'Partition editor (use with care).', deb: 'gparted' },
  { name: 'KeePassXC', icon: '🔑', cat: 'Utilities', desc: 'Password manager.', deb: 'keepassxc', winget: 'KeePassXCTeam.KeePassXC' },
  { name: 'Flameshot', icon: '📸', cat: 'Utilities', desc: 'Screenshots with arrows and notes.', deb: 'flameshot', winget: 'Flameshot.Flameshot' }
];

registerApp('store', {
  name: 'NovaOS Store', icon: '🛍️', single: true,
  async launch(args) {
    const nova = window.nova;
    let backend = { ok: false, backend: 'none', note: 'The NovaOS Store needs the NovaOS app ("Start NovaOS.bat") or the NovaOS system. The browser version cannot install apps.' };
    let installed = {}, cat = 'Featured', results = null, busy = false;
    const search = el('input', { placeholder: 'Search free apps…', style: { flex: '1', borderRadius: '18px', padding: '8px 14px' } });
    const chips = el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } });
    const grid = el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '10px', padding: '12px 16px' } });
    const note = el('div', { style: { padding: '0 16px', color: 'var(--fg2)' } });
    const out = consoleBox(); out.style.height = '120px'; out.style.margin = '0';
    const outWrap = el('div', { style: { padding: '8px 16px', borderTop: '1px solid var(--border)', display: 'none' } }, el('div', { style: { fontWeight: '600', marginBottom: '6px' } }, 'Progress'), out);
    const root = el('div', { class: 'app-fill' },
      el('div', { style: { padding: '14px 16px 8px', display: 'flex', flexDirection: 'column', gap: '10px', background: 'var(--bg)' } },
        el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, el('div', { style: { fontSize: '22px', fontWeight: '600' } }, '🛍️ Store'), search), chips),
      note, el('div', { class: 'scroll' }, grid), outWrap);
    const win = WM.create({ app: 'store', title: 'NovaOS Store', icon: '🛍️', width: 980, height: 660, content: root });

    const cats = ['Featured', 'Installed', 'Office', 'Internet', 'Media', 'Graphics', 'Engineering', 'Development', 'Utilities'];
    function renderChips() {
      chips.innerHTML = '';
      for (const c of cats) chips.append(el('button', { class: 'btn ' + (c === cat && !results ? 'primary' : 'outline'), onclick: () => { cat = c; results = null; search.value = ''; render(); } }, c));
    }
    const keyOf = it => backend.backend === 'winget' ? it.winget : (it.deb || it.flatpak);
    const available = it => backend.backend === 'winget' ? !!it.winget : !!(it.deb || (it.flatpak && backend.flatpak));
    const sourceOf = it => backend.backend === 'winget' ? 'winget' : it.flatpak && !it.deb ? 'Flathub' : it.deb ? 'Debian' : it.source;

    function card(it) {
      const key = keyOf(it), isIn = !!installed[key];
      const btn = el('button', { class: 'btn ' + (isIn ? 'outline' : 'primary') }, isIn ? 'Uninstall' : 'Install');
      btn.disabled = busy || !backend.ok;
      btn.onclick = () => job(it, isIn ? 'store-remove' : 'store-install');
      const openBtn = isIn && backend.backend !== 'winget' ? el('button', { class: 'btn outline', onclick: () => openInstalled(it) }, 'Open') : null;
      return el('div', { class: 'set-card', style: { flexDirection: 'column', alignItems: 'stretch', gap: '8px', margin: '0' } },
        el('div', { style: { display: 'flex', gap: '12px', alignItems: 'center' } },
          el('div', { style: { fontSize: '34px', width: '44px', textAlign: 'center' } }, it.icon || '📦'),
          el('div', { style: { flex: '1', minWidth: '0' } }, el('b', {}, it.name), el('small', {}, (sourceOf(it) || '') + (isIn ? '  •  Installed ✔' : '') + '  •  Free'))),
        el('div', { style: { color: 'var(--fg2)', fontSize: '12px', minHeight: '32px' } }, it.desc || ''),
        el('div', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } }, openBtn, btn));
    }
    function render() {
      renderChips();
      grid.innerHTML = '';
      note.textContent = backend.ok ? (backend.backend === 'winget' ? 'Apps are installed with winget, Microsoft\'s free app installer.' : 'Apps come from Debian (tested with NovaOS) and Flathub.') : backend.note;
      let items;
      if (results) items = results;
      else if (cat === 'Featured') items = STORE_CATALOG.filter(available).slice(0, 12);
      else if (cat === 'Installed') items = STORE_CATALOG.filter(it => installed[keyOf(it)]);
      else items = STORE_CATALOG.filter(it => it.cat === cat && available(it));
      if (!backend.ok && !results) items = STORE_CATALOG.filter(it => cat === 'Featured' ? true : it.cat === cat);
      if (!items.length) grid.append(el('div', { style: { color: 'var(--fg2)' } }, results ? 'No apps found.' : cat === 'Installed' ? 'No apps from the Store installed yet.' : 'Nothing here.'));
      for (const it of items) grid.append(card(it));
      if (cat === 'Installed' && !results && window.nova) {
        const la = Programs.linux();
        if (la.length) {
          grid.append(el('div', { style: { gridColumn: '1/-1', fontWeight: '600', marginTop: '10px' } }, 'All Linux apps on this computer'));
          for (const a of la) grid.append(el('div', { class: 'set-card', style: { margin: '0' } }, el('div', {}, a.name, el('small', {}, a.comment || a.category)), el('button', { class: 'btn outline', onclick: () => Programs.launch(a) }, 'Open')));
        }
      }
    }
    async function refreshInstalled() {
      if (!backend.ok) return;
      installed = await nova.sys('store-installed', STORE_CATALOG.concat(results || []).map(i => ({ deb: i.deb, flatpak: i.flatpak, winget: i.winget })));
      render();
    }
    async function job(it, action) {
      busy = true; render();
      outWrap.style.display = ''; out.textContent = '';
      out.add((action === 'store-install' ? 'Installing ' : 'Removing ') + it.name + '…\n');
      const payload = backend.backend === 'winget' ? { winget: it.winget } : it.debFile ? { debFile: it.debFile } : it.deb ? { deb: it.deb } : { flatpak: it.flatpak };
      const code = await AdminJob.runSys(t => out.add(t), action, payload);
      busy = false;
      out.add(code === 0 ? `\n✔ ${it.name}: done.\n` : `\n✖ ${it.name}: failed (${code}). See the messages above.\n`);
      if (code === 0) { toast('NovaOS Store', `${it.name} ${action === 'store-install' ? 'installed' : 'removed'}.`); Programs.refresh(); }
      await refreshInstalled();
    }
    function openInstalled(it) {
      const la = Programs.linux();
      const hit = la.find(a => a.name.toLowerCase().includes(it.name.split(/[ /(]/)[0].toLowerCase()));
      if (hit) Programs.launch(hit); else toast('NovaOS Store', 'Open it from the Start menu.');
    }
    search.addEventListener('keydown', async e => {
      if (e.key !== 'Enter') return;
      const q = search.value.trim();
      if (!q) { results = null; return render(); }
      const local = STORE_CATALOG.filter(it => (it.name + ' ' + it.desc).toLowerCase().includes(q.toLowerCase()) && (available(it) || !backend.ok));
      results = local; render();
      if (!backend.ok) return;
      note.textContent = 'Searching…';
      const found = await nova.sys('store-search', q);
      results = local.concat((found || []).filter(f => !local.some(l => keyOf(l) === (f.winget || f.flatpak || f.deb))).map(f => ({ ...f, icon: f.source === 'flathub' ? '📦' : f.source === 'winget' ? '🪟' : '🐧' })));
      await refreshInstalled();
    });

    /* install a .deb file opened from File Explorer */
    async function debDialog(p) {
      const real = VFS.realPath(p);
      const info = await nova.sys('deb-info', real);
      const it = { name: VFS.basename(p), icon: '📦', desc: info.ok ? info.text.split('\n').slice(0, 3).join(' • ') : 'Linux package', debFile: real };
      grid.prepend(el('div', { class: 'set-card', style: { gridColumn: '1/-1', margin: '0', borderColor: 'var(--accent)' } },
        el('div', {}, '📦  Install ' + it.name, el('small', {}, it.desc), el('small', {}, '⚠ Only install packages from publishers you trust.')),
        el('button', { class: 'btn primary', onclick: () => job(it, 'store-install') }, 'Install')));
    }

    render();
    if (nova && nova.sys) {
      backend = await nova.sys('store-backend');
      render();
      await refreshInstalled();
      if (args.deb && backend.backend === 'debian') debDialog(args.deb);
      else if (args.deb) toast('NovaOS Store', '.deb packages can only be installed on the NovaOS system.');
    }
    return win;
  }
});
