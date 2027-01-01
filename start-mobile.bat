@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to run the mobile server. Install Node.js 18+.
  pause
  exit /b 1
)
node tools\serve-mobile.mjs --open %*
if errorlevel 1 pause
