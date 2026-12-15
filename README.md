# NovaOS 1.5

A Windows-style operating system written in HTML, CSS and JavaScript, in two editions:

| Edition | How it runs | Windows programs | Drivers |
|---|---|---|---|
| **NovaOS on Windows** | App on your Windows PC (Electron) | Run natively | Your Windows drivers (Windows Update) |
| **NovaOS system (ISO)** | Its own OS: power on → **NovaDOS** → NovaOS desktop. Runs from USB or installed on the hard disk. | Through **Wine** | Linux drivers + vendor firmware updates (see below) |

---

## 1. NovaOS on Windows

| File | What it does |
|---|---|
| `Open in browser.bat` | Quick test in your web browser. No programs, no real files. |
| `Start NovaOS.bat` | The full app. Needs **Node.js LTS** (nodejs.org). The first start downloads Electron (~100 MB). |
| `Start NovaOS fullscreen.bat` | Same, full screen. |
| `Update NovaOS engine.bat` | Updates Electron (the engine under NovaOS and Nova Browser) to get the newest Chromium security fixes. Close NovaOS first. |

In this edition:
* NovaOS's own drive is **N:\\** (`C:\Users\<you>\NovaOS`), and your real drives **C:, D:, E: …** are under **This PC**.
* Double-click any **.exe / .msi**: the **App Installer** opens and runs the setup.
* The Start menu shows your installed **Windows programs**.
* **Device Manager** and **NovaOS Update** open Windows Device Manager and Windows Update, because this edition already uses your Windows drivers.

## 2. NovaOS system (bootable / installable)

### How it starts
```
Power on → boot menu (NovaOS / Windows if installed side by side)
        → NovaDOS 1.5   "Starting NovaOS...  F8 = startup menu,  Esc = command prompt"
        → NovaOS desktop
```
* **F8** opens the startup menu: Normal · Safe mode · Command prompt only · Install NovaOS · Restart · Shut down.
* **Start → C:\\>** button (or `dos` in Terminal) leaves the desktop and returns to NovaDOS. Type `WIN` to go back.
* NovaDOS commands: `DIR CD MD RD DEL COPY MOVE REN TYPE EDIT CLS VER MEM DATE TIME`, plus `WIN`, `SAFE`, `SETUP`, `DRIVERS`, `UPDATE [DRIVERS|FIRMWARE|WINE]`, `RESTART`, `SHUTDOWN`, `LINUX`. In NovaDOS, **C:\\** is your files and **Z:\\** is the whole system.

### Windows programs (.exe / .msi)
Double-click a setup file in File Explorer (or use **App Installer**, or `run setup.exe` in Terminal). It runs through **Wine**. Installed programs appear in the **Start menu**, and their windows appear on the **NovaOS taskbar**.
* Usually works: most normal desktop programs and older/simple programs (7-Zip, Notepad++, many tools, older Office).
* Often fails: programs that need their own drivers or licence dongles (e.g. TIA Portal, EPLAN), new Microsoft Office/Adobe, and games with anti-cheat.
* App Installer → **Uninstall programs** / **Wine settings**.

### Drivers and updates
Windows `.sys` drivers only work inside the Windows kernel, so no other OS can load them. NovaOS does the following for the same hardware:
* **Device Manager**: lists every device and its driver, and installs missing drivers and firmware for your exact hardware (isenkram, NVIDIA and Broadcom detection).
* **NovaOS Update**: system updates (security, kernel, drivers), driver search, Wine updates, and **firmware updates from the hardware makers through LVFS/fwupd**. That is the same BIOS/UEFI and device firmware that Windows Update delivers.

### Download the ready-made ISO (easiest)
GitHub builds the ISO automatically for every release: open **github.com/ahmed1soliman/novaos/releases**, download all `NovaOS-<version>-amd64.iso.part*` files and `Join-NovaOS-ISO.bat` into one folder, and double-click the .bat. It joins the parts and shows the SHA-256, which must match the number in `NovaOS-<version>-amd64.iso.sha256` (that file is signed with the NovaOS key).

### Build the ISO yourself (needs Debian 13, e.g. WSL2 "Debian" on Windows)
1. PowerShell (admin): `wsl --install -d Debian`, restart, open **Debian** from the Start menu and create your user.
2. In Debian run once: `sudo apt update && sudo apt full-upgrade` (and check `cat /etc/debian_version` shows 13.x).
3. Double-click `iso\Build ISO with WSL.bat` (or in Debian: `cd "/mnt/<drive>/<your NovaOS folder>/iso" && sudo bash build-iso.sh`).
4. Wait 30–60 minutes (internet and ~15 GB free needed).
5. The result is `iso\out\NovaOS-1.5-amd64.iso` (about 2.5 GB).

### Try it, then install it as the main system
1. **Test first in VirtualBox**: New VM → Linux / Debian 64-bit, 4 GB RAM, 2 CPUs, 40 GB disk, attach the ISO.
2. Write the ISO to a USB stick with **Rufus** (choose *DD image* mode) and start the PC from the USB stick (boot menu key: F12, F11 or Esc).
3. On the desktop, open **Install NovaOS**, or press F8 → *Install NovaOS* in NovaDOS. The installer (Calamares) offers:
   * **Install alongside Windows (dual boot).** First free 30 GB+ in Windows *Disk Management → Shrink Volume*. Every start then shows a menu: NovaOS / Windows.
   * **Erase disk.** NovaOS becomes the only system on that disk.
4. After installing, the PC starts straight into NovaDOS → NovaOS.

> ⚠ Back up your files before installing. Changing partitions always carries some risk. On the USB stick (live mode) all changes are lost at restart.

---

## 3. New in NovaOS 1.2

| App | NovaOS system (ISO / installed) | NovaOS on Windows |
|---|---|---|
| 🛍️ **NovaOS Store** | ~30 featured free apps (LibreOffice, KiCad, FreeCAD, LibreCAD, QElectroTech, Octave, VLC, GIMP, Firefox, VS Code…) + search **all Debian apps and Flathub**. One-click Install / Uninstall. Double-click a **.deb** to install it, or run an **.AppImage**. | Same store, installs with **winget** (Microsoft's free app installer) |
| 🐧 **Linux apps** | Appear automatically in the **Start menu → Linux apps**, with their icons; their windows show on the NovaOS taskbar | — |
| 🛡️ **Security Center** | **Antivirus (ClamAV):** quick, full and custom scans, virus-database updates, **automatic scan of new downloads**, quarantine (restore/delete), protection history. **Firewall (UFW):** on by default, blocks incoming connections, add allow/block port rules | Opens Windows Security / Windows Firewall |
| 📶 **Network & Internet** | Adapters with IP/MAC/speed, Wi-Fi scan & connect, **TCP/IPv4 settings** (DHCP or static IP/prefix, gateway, DNS), **IPv6** (auto/off), computer name | Shows adapters; opens Windows network settings |
| 🎛️ **Control Panel** | System, Appearance, Display (resolution), Sound (volume, output), Network, Security, Programs, Devices, Updates, Date & Time (time zone, internet time), Keyboard (English/Arabic… Alt+Shift), Power (sleep, exit to NovaDOS), User accounts (password), Task Manager | Opens the matching Windows Control Panel items |
| 📊 **Task Manager** | NovaOS apps + all **real processes** (CPU, memory, sort, search, End task), live **CPU / Memory / Disk / Network** graphs, **Services** (start / stop / restart) | Processes + CPU/Memory/Disk; services open in Windows |

> The antivirus database (~250 MB) downloads the first time the PC is online. "Antivirus service (faster scans)" keeps the scanner loaded and needs about 1 GB of RAM, so it is off by default.

---

## 4. New in NovaOS 1.3: safe browsing, payments and gap protection

**Nova Browser protection**
* 🔒 Padlock with the real site name; click it for the certificate (issued to / by / valid until) and the site's permissions.
* ⚠ "Not secure" on http pages; full-page warning (page not opened) for invalid certificates.
* ⛔ **Phishing and malware sites blocked** using free threat lists (OpenPhish, URLhaus), updated every 6 hours.
* **Fake look-alike address warnings:** special-letter (xn--) addresses, IP-only addresses, and addresses that use a brand name but are not the official site (PayPal, Amazon, Google, Microsoft, NBE, Banque Misr, CIB, Fawry, InstaPay, Vodafone…).
* 🔐 Camera, microphone, location, notifications…: **the site must ask first**; your choice is remembered and can be reset.
* 💳 **Login and payment page check:** shows the real site name, a red warning if the connection is not secure, and suggests Firefox for payments.
* Separate private storage for websites, **Clear browsing data**, downloads saved to Downloads (scanned by the antivirus), pop-ups opened safely.

**Gap protection (keeps you protected in the future)**
* 🛡️ **Security check** (Security Center, and the shield icon on the taskbar): runs at start-up and every day, gives a score, and has a **Fix** button for every gap. It checks firewall, antivirus database, security updates, automatic updates, threat lists, protective DNS, open ports, live mode and the NovaOS engine version. On Windows it checks Microsoft Defender and Windows Firewall instead.
* **Automatic security updates:** Debian security fixes are installed every day, and Flathub apps are updated daily.
* **Protective DNS (Quad9):** blocks known malware and phishing domains for **every app** (Firefox, Wine programs…), not only Nova Browser. On by default in the ISO; switch it off in *Security Center → Safe browsing* if your network needs its own DNS.
* The **virus database** updates itself (freshclam), and new downloads are scanned automatically.

> No protection is perfect. For payments, use Firefox (free in the Store), type the bank address yourself, and never share your OTP code.

---

## 5. NovaOS 1.4: security foundation

* **Debian 13 "trixie" base**: Debian 12 regular security support ended in July 2026; Debian 13 is supported until 2028 (LTS until June 2030). Secure Boot is enabled in the ISO.
* **Password for risky changes (like Windows UAC)**: installing or removing apps, `.deb` packages, drivers, turning the firewall off, opening ports, DNS/automatic-update changes, services, time zone, computer name, password changes. Only actions that make the PC **safer** run without a password: security scans, virus-database and system updates, turning protection on. On the USB stick the password is `live`.
* Automatic quarantine can only move files from a Downloads folder.
* Fixed: OK in text boxes (New folder, Rename, Find…) now works.

## 6. NovaOS 1.5: NovaOS updates itself (signed)

* Releases are published at **github.com/ahmed1soliman/novaos/releases**.
* Every release is **signed** (Ed25519). NovaOS checks the signature and the SHA-256 checksum with the public key built into it **before** installing anything, so a fake or damaged update is rejected.
* **NovaOS system:** updates install automatically every day (`novaos-update.timer`), or at once in *NovaOS Update → Install now*. Restart to use the new version.
* **NovaOS on Windows:** a notice appears when an update is ready; *NovaOS Update → Install now* downloads, verifies and installs it (a backup of the old version is kept in `.backup-<version>`).
* Each release ships the **newest Electron/Chromium**, so browser security fixes arrive automatically. GitHub first runs an automatic test that opens every app; a release that fails is never published.

### The signing key (important)
* `signing-key\novaos-update-private.pem` (on your PC only) is the secret key. It is **never** uploaded to the repository (`.gitignore`).
* Paste its text **once** into GitHub: *novaos → Settings → Secrets and variables → Actions → New repository secret*, name **`NOVAOS_SIGNING_KEY`**.
* Keep a **backup on a USB stick**. Anyone with this key could publish updates, so never send it to anyone.

### Publishing a new version
1. Change `"version"` in `package.json` (e.g. 1.5.1) and add a `## 1.5.1` section to `CHANGELOG.md`.
2. Commit and push to `main` (or ask Claude to do it).
3. GitHub Actions sees the new version, tests, signs and publishes release `v1.5.1`. Every NovaOS PC picks it up within a day. Pushes that do not change the version publish nothing.

---

## Roadmap to "main system" quality

NovaOS is **not ready to replace Windows yet**. Honest status and what is planned:

| Phase | Goal | Status |
|---|---|---|
| 1 | Security foundation: Debian 13, password for risky actions | ✅ Done (1.4) |
| 2 | **NovaOS update channel**: NovaOS itself and its browser engine (Electron/Chromium) update automatically, signed so nobody can fake an update | ✅ Done (1.5) |
| 3 | **Build and test the ISO** on VirtualBox, then on a spare PC, for 2–4 weeks | ⏳ ISO is built automatically on GitHub; testing it needs you |
| 4 | Data safety: full-disk encryption at install (LUKS, protects a stolen laptop), automatic backups/restore points, Recycle Bin | Planned |
| 5 | Performance: faster start-up, lower memory use, GPU acceleration checks, power saving for laptops | Planned |
| 6 | Completeness: Photos, media player, PDF viewer, printer setup, Bluetooth, multi-monitor, notifications centre, Arabic interface | Planned |
| 7 | Independent security review (a second look at the code, a vulnerability scan of the ISO) | Planned |

**Known limits today:** the ISO has not been built or run yet; Wine cannot run every Windows program (professional tools that need licence dongles or special drivers usually will not work); NovaOS is maintained by one person: new releases only appear when they are published (see *Publishing a new version*).

---

## Project layout
```
New System/
├─ app/                    NovaOS desktop (HTML/CSS/JS)
│  ├─ index.html, css/system.css
│  └─ js/  util, vfs (files & drives), settings, wm (windows), shell (desktop, taskbar, Start)
│     └─ apps/  explorer, notepad, calculator, terminal, paint, settingsapp, taskmgr, browser,
│               minesweeper, about, installer (programs), devmgr (Device Manager), updates (+ Install NovaOS),
│               store, security, network, controlpanel
├─ .github/workflows/      release.yml (test, sign and publish releases), build-iso.yml (build the ISO)
├─ electron/               main.js (real files, programs, Wine, devices, updates, power), preload.js,
│                          system.js (store, Linux apps, antivirus, firewall, network, control panel, task manager, security check)
│                          browsersec.js (Nova Browser protection: threat lists, permissions, certificates, downloads)
│                          updater.js (signed self-update)
├─ iso/
│  ├─ build-iso.sh         ISO builder (Debian 13 + live-build)
│  ├─ Build ISO with WSL.bat
│  └─ rootfs/              files copied into the system:
│     ├─ usr/local/bin/novados               NovaDOS (start-up stage + C:\> prompt)
│     ├─ usr/local/bin/novaos-session        X session: Openbox + NovaOS
│     ├─ usr/local/sbin/novaos-admin         updates, drivers, firmware, Wine, apps, antivirus, firewall, time, services (root helper)
│     ├─ etc/skel/novaos-bash_profile        starts NovaDOS on tty1 (becomes ~/.bash_profile)
│     └─ etc/…                               auto sign-in, sudo & power rules, GRUB (shows Windows)
├─ package.json
└─ *.bat                   Windows launchers
```

### Add your own app
Create `app/js/apps/myapp.js`, add a `<script>` line for it in `index.html`:
```js
registerApp('myapp', {
  name: 'My App', icon: '🚀',
  launch(args) {
    const body = el('div', { style: { padding: '20px' } }, 'Hello from my app!');
    return WM.create({ app: 'myapp', title: 'My App', icon: '🚀', width: 500, height: 300, content: body });
  }
});
```

## Keyboard shortcuts
Win key / Ctrl+Esc: Start · Ctrl+Alt+T: Terminal · Ctrl+Alt+E: Explorer · Ctrl+Alt+D: show desktop · Ctrl+Alt+L: lock · Ctrl+Shift+Esc: Task Manager · Alt+F4: close window · Alt+Tab: switch Windows programs (ISO)
