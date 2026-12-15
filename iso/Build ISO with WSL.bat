@echo off
rem Builds the NovaOS bootable ISO using WSL2 with Debian 13 (trixie).
rem First time only (PowerShell as administrator):  wsl --install -d Debian
rem   then open "Debian" from the Start menu once, create your user, and run:
rem   sudo apt update ^&^& sudo apt full-upgrade
cd /d "%~dp0"
wsl -d Debian -u root bash build-iso.sh
echo.
echo If it finished, the ISO is in the "out" folder next to this file.
pause
