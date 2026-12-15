@echo off
rem Updates Electron (the engine NovaOS and Nova Browser run on) to the newest version,
rem so the newest Chromium security fixes are included. Close NovaOS first.
cd /d "%~dp0"
echo Updating the NovaOS engine (Electron)...
call npm install electron@latest --save
if errorlevel 1 ( echo Update failed. & pause & exit /b 1 )
echo Done. Start NovaOS again with "Start NovaOS.bat".
pause
