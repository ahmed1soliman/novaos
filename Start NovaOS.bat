@echo off
title NovaOS launcher
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed.
  echo Download the LTS version from https://nodejs.org , install it, then run this file again.
  echo.
  echo Meanwhile you can try NovaOS in your browser with "Open in browser.bat".
  pause
  exit /b 1
)
if not exist node_modules\electron (
  echo First start: installing the NovaOS engine ^(Electron^), please wait...
  call npm install --no-audit --no-fund
  if errorlevel 1 ( echo Install failed. & pause & exit /b 1 )
)
if not exist .engine-update goto engine_ok
set /p NOVA_ENGINE=<.engine-update
echo Updating the NovaOS engine to Electron %NOVA_ENGINE% (security fixes)...
call npm install --no-audit --no-fund electron@%NOVA_ENGINE%
del .engine-update
:engine_ok
if not exist node_modules\electron\dist\electron.exe (
  echo Downloading the NovaOS engine program, please wait...
  call node node_modules\electron\install.js
)
start "" node_modules\electron\dist\electron.exe . %*
