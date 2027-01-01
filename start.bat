@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to run the local server. Install Node.js 18+ or serve this folder with any static web server.
  pause
  exit /b 1
)
node tools\server.mjs --open %*
if errorlevel 1 pause
