#!/bin/bash
# =====================================================================
#  NovaOS 1.5 - bootable ISO builder
#  Builds a Debian 13 "trixie" based live ISO (security support until 2030):
#    power on -> NovaDOS (C:\> screen) -> NovaOS desktop
#  Includes: Wine (Windows .exe/.msi programs), Calamares (install to
#  hard disk, also next to Windows), drivers/firmware tools (isenkram, fwupd),
#  ClamAV antivirus, UFW firewall, Flatpak/Flathub for the NovaOS Store,
#  automatic security updates and protective DNS (gap protection).
#
#  Run on Debian 13 (or newer), e.g. in WSL2 "Debian" on Windows:
#     cd "/mnt/<drive>/<your NovaOS folder>/iso"
#     sudo bash build-iso.sh
#  Result: iso/out/NovaOS-1.5-amd64.iso  (about 2.5 GB)
#  Needs: internet, ~15 GB free disk, 30-60 minutes.
# =====================================================================
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
WORK="${NOVA_WORK:-/root/novaos-iso-build}"     # build inside the Linux file system (faster, keeps permissions)
OUT="$HERE/out"
VERSION="1.5"

if [ "$(id -u)" -ne 0 ]; then echo "Please run with sudo: sudo bash build-iso.sh"; exit 1; fi

echo "==> Checking the build computer"
if [ -r /etc/os-release ]; then . /etc/os-release; echo "    Build host: $PRETTY_NAME"; fi
if [ "${ID:-}" = debian ] && [ "${VERSION_ID:-13}" -lt 13 ] 2>/dev/null; then
  echo "!! This computer runs Debian ${VERSION_ID}. Please build on Debian 13 (trixie) or newer."
  echo "   In WSL: wsl --install -d Debian   then inside it: sudo apt update && sudo apt full-upgrade"
  exit 1
fi
[ "${ID:-}" = debian ] || echo "   Note: building on Debian 13 is recommended; other systems may have an older live-build."

echo "==> Installing build tools"
apt-get update
apt-get install -y live-build debootstrap squashfs-tools xorriso isolinux syslinux-common grub-pc-bin grub-efi-amd64-bin mtools dosfstools rsync

echo "==> Preparing work folder: $WORK"
rm -rf "$WORK"; mkdir -p "$WORK"; cd "$WORK"

lb config \
  --distribution trixie \
  --security true \
  --updates true \
  --uefi-secure-boot enable \
  --architectures amd64 \
  --archive-areas "main contrib non-free non-free-firmware" \
  --binary-images iso-hybrid \
  --bootloaders "grub-efi,syslinux" \
  --debian-installer none \
  --iso-application "NovaOS $VERSION" \
  --iso-publisher "NovaOS project" \
  --iso-volume "NOVAOS" \
  --memtest none \
  --bootappend-live "boot=live components quiet loglevel=3 hostname=nova-pc username=nova locales=en_US.UTF-8 keyboard-layouts=us,ara keyboard-options=grp:alt_shift_toggle"

echo "==> Package list"
mkdir -p config/package-lists
cat > config/package-lists/novaos.list.chroot <<'EOF'
# --- graphics: X server, drivers, window manager for Windows programs ---
xserver-xorg-core
xserver-xorg-input-libinput
xserver-xorg-video-all
xinit
xauth
x11-xserver-utils
openbox
wmctrl
xdotool
# --- libraries Electron needs ---
libnss3
libgtk-3-0t64
libgbm1
libasound2t64
libxss1
libxtst6
libdrm2
libatspi2.0-0t64
libsecret-1-0
# --- NovaDOS + tools ---
python3
nano
less
pciutils
usbutils
# --- disks / USB sticks (NTFS so Windows drives can be opened) ---
udisks2
udiskie
ntfs-3g
exfatprogs
dosfstools
# --- sound, network, power ---
alsa-utils
pipewire-audio
network-manager
polkitd
pkexec
dbus-x11
sudo
# --- NovaOS 1.2: security (antivirus + firewall), Linux app store, control panel tools ---
clamav
clamav-daemon
clamav-freshclam
ufw
unattended-upgrades
apt-listchanges
flatpak
pulseaudio-utils
x11-xkb-utils
# --- drivers and firmware updates ---
isenkram-cli
fwupd
firmware-linux
firmware-linux-nonfree
firmware-misc-nonfree
firmware-realtek
firmware-iwlwifi
firmware-atheros
firmware-brcm80211
firmware-amd-graphics
intel-microcode
amd64-microcode
# --- installer (install NovaOS to the hard disk, also next to Windows) ---
calamares
calamares-settings-debian
os-prober
# --- fonts (emoji icons are used everywhere in NovaOS) ---
fonts-noto-core
fonts-noto-color-emoji
fonts-noto-ui-core
fonts-dejavu
# --- needed to install NovaOS + Wine during the build ---
nodejs
npm
ca-certificates
curl
EOF

echo "==> Copying NovaOS into the image"
mkdir -p config/includes.chroot/opt/novaos
rsync -a --exclude node_modules --exclude iso --exclude dist "$ROOT/app" "$ROOT/electron" "$ROOT/package.json" config/includes.chroot/opt/novaos/
# system files: NovaDOS, session, admin helper, auto sign-in, sudo/polkit rules, GRUB settings
rsync -a --chmod=D755,F644 "$HERE/rootfs/" config/includes.chroot/
# (kept as "novaos-bash_profile" in the project because Windows tools hide/skip dot-files)
mv config/includes.chroot/etc/skel/novaos-bash_profile config/includes.chroot/etc/skel/.bash_profile
# Windows-made copies may have CRLF line endings: fix them
find config/includes.chroot/usr/local config/includes.chroot/etc -type f -exec sed -i 's/\r$//' {} +

echo "==> Build hook"
mkdir -p config/hooks/normal
cat > config/hooks/normal/0900-novaos.hook.chroot <<'EOF'
#!/bin/sh
set -e
# permissions
chmod 755 /usr/local/bin/novados /usr/local/bin/novaos-session /usr/local/bin/novaos-setup-session /usr/local/sbin/novaos-admin /usr/local/sbin/novaos-getty
chown root:root /etc/sudoers.d/novaos && chmod 0440 /etc/sudoers.d/novaos
visudo -cf /etc/sudoers.d/novaos

# NovaOS desktop (Electron)
cd /opt/novaos
npm install --omit=dev --no-audit --no-fund
# Electron 41+ no longer downloads its program during npm install: do it now, and stop if it fails
node node_modules/electron/install.js
test -x /opt/novaos/node_modules/electron/dist/electron || { echo "Electron program missing"; exit 1; }
rm -rf /root/.npm

# Wine: Windows .exe / .msi programs (needs 32-bit support too)
dpkg --add-architecture i386
apt-get update
apt-get install -y wine wine32 wine64 libwine fonts-wine winetricks
apt-get clean

# NovaOS Store: Flathub as a second free-app source
flatpak remote-add --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo || true

# Security: firewall on at every start (block incoming, allow outgoing);
# antivirus database updates automatically; the 1 GB scanner service stays off until turned on
sed -i 's/^ENABLED=.*/ENABLED=yes/' /etc/ufw/ufw.conf
sed -i 's/^DEFAULT_INPUT_POLICY=.*/DEFAULT_INPUT_POLICY="DROP"/; s/^DEFAULT_OUTPUT_POLICY=.*/DEFAULT_OUTPUT_POLICY="ACCEPT"/' /etc/default/ufw
systemctl enable clamav-freshclam || true
systemctl disable clamav-daemon || true
mkdir -p /var/lib/novaos/quarantine && chmod 700 /var/lib/novaos/quarantine

# Gap protection (NovaOS 1.3):
#  - Debian security fixes installed automatically every day
#  - Flathub apps updated daily (systemd timer from rootfs)
#  - protective DNS (Quad9) blocks malware/phishing domains for every app
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\nAPT::Periodic::AutocleanInterval "7";\n' > /etc/apt/apt.conf.d/20auto-upgrades
systemctl enable novaos-flatpak-update.timer novaos-update.timer || true
mkdir -p /etc/NetworkManager/conf.d
printf '# NovaOS protective DNS (Quad9): blocks known malware and phishing domains for the whole system\n[global-dns-domain-*]\nservers=9.9.9.9,149.112.112.112,2620:fe::fe\n' > /etc/NetworkManager/conf.d/90-novaos-dns.conf

# live user groups (sound, video, USB, network, sudo)
mkdir -p /etc/live/config.conf.d
echo 'LIVE_USER_DEFAULT_GROUPS="audio cdrom dip floppy video plugdev netdev powerdev bluetooth scanner sudo"' > /etc/live/config.conf.d/novaos.conf

# Openbox (window manager for Windows programs): keep the 48 px NovaOS taskbar free,
# NovaOS itself without a title bar, Windows programs open in the middle
RC=/etc/xdg/openbox/rc.xml
if [ -f "$RC" ]; then
  sed -i '0,/<bottom>0<\/bottom>/s//<bottom>48<\/bottom>/' "$RC"
  sed -i 's#</applications>#  <application class="novaos"><decor>no</decor><fullscreen>yes</fullscreen></application>\n  <application class="Novaos"><decor>no</decor><fullscreen>yes</fullscreen></application>\n  <application class="NovaOS"><decor>no</decor><fullscreen>yes</fullscreen></application>\n  <application class="*.exe"><position force="no"><x>center</x><y>center</y></position></application>\n</applications>#' "$RC"
  sed -i 's#<name>Clearlooks</name>#<name>Onyx</name>#' "$RC"
fi

# Installer branding + no display manager step (NovaOS starts from NovaDOS)
B=/etc/calamares/branding/debian/branding.desc
if [ -f "$B" ]; then
  sed -i -E 's/^(\s*(productName|shortProductName|versionedName|shortVersionedName|bootloaderEntryName)\s*:).*/\1 "NovaOS"/' "$B"
  sed -i -E 's/^(\s*(version|shortVersion)\s*:).*/\1 "1.5"/' "$B"
fi
[ -f /etc/calamares/settings.conf ] && sed -i '/^\s*- displaymanager\s*$/d' /etc/calamares/settings.conf

# OS name
sed -i 's/^PRETTY_NAME=.*/PRETTY_NAME="NovaOS 1.5 (Debian 13 base)"/' /etc/os-release
printf '%s\n\n' 'NovaOS 1.5 \n \l' > /etc/issue
EOF
chmod +x config/hooks/normal/0900-novaos.hook.chroot

echo "==> Building the ISO (this takes a while)"
lb build 2>&1 | tee build.log

mkdir -p "$OUT"
ISO=$(ls -1 *.iso 2>/dev/null | head -1 || true)
if [ -z "$ISO" ]; then echo "!! Build failed - see $WORK/build.log"; exit 1; fi
cp "$ISO" "$OUT/NovaOS-$VERSION-amd64.iso"
echo
echo "==> Done: $OUT/NovaOS-$VERSION-amd64.iso"
echo "    Test it in VirtualBox (Linux / Debian 64-bit, 4 GB RAM, 2 CPUs, 40 GB disk)"
echo "    or write it to a USB stick with Rufus (DD image mode) and start the PC from it."
