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
  echo First start: installing Electron, please wait...
  call npm install
  if errorlevel 1 ( echo Install failed. & pause & exit /b 1 )
)
call npm start
