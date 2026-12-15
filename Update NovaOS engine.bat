@echo off
rem Updates Electron (the engine NovaOS and Nova Browser run on) to the newest version,
rem so the newest Chromium security fixes are included. Close NovaOS first.
rem (NovaOS also does this by itself with every NovaOS update.)
cd /d "%~dp0"
echo Updating the NovaOS engine (Electron)...
call npm install --no-audit --no-fund electron@latest
if errorlevel 1 ( echo Update failed. & pause & exit /b 1 )
call node node_modules\electron\install.js
echo Done. Start NovaOS again with "Start NovaOS.bat".
pause
