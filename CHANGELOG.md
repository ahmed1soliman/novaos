# NovaOS changelog

## 1.5.1
- Fixed: the NovaOS engine program (Electron 41+) is now downloaded explicitly, so the bootable ISO starts the desktop and engine updates complete.
- Windows: engine updates are applied by "Start NovaOS.bat" during the restart (Windows cannot replace a running program).
- The NovaOS system repairs a missing engine by itself before starting the desktop.
- The bootable ISO is now built automatically on GitHub and attached to each release (in parts under 2 GB, with a signed checksum and a join script).

## 1.5.0
- NovaOS updates itself: signed releases from GitHub (Ed25519 signature + SHA-256 checked before anything is installed).
- The NovaOS system installs updates automatically every day; the Windows app shows a notice and installs with one click.
- Every release is tested automatically on the newest Electron/Chromium before it is published, so browser security fixes arrive with each update.
- Security check now also reports whether NovaOS itself is up to date.

## 1.4.0
- Base moved to Debian 13 "trixie"; Secure Boot enabled.
- Risky administrator actions now ask for your password (like Windows UAC).
- Fixed: OK in text boxes (New folder, Rename, Find) works again.

## 1.3.0
- Safer Nova Browser: padlock, phishing/malware blocking, look-alike warnings, ask-first permissions, login/payment page check.
- Gap protection: daily security check, automatic security updates, protective DNS.

## 1.2.0
- NovaOS Store, Linux apps, Security Center (antivirus + firewall), Network settings, Control Panel, new Task Manager.

## 1.1.0
- NovaDOS start-up stage, hard-disk installer, Windows programs (.exe/.msi) through Wine, Device Manager, NovaOS Update.

## 1.0.0
- First version: desktop, taskbar, Start menu, window manager, file system and 10 apps.
