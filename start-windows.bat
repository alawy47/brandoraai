@echo off
REM BRANDORA: double-click to install everything (first time) and run on http://localhost:5173
cd /d "%~dp0"
where npm.cmd >nul 2>nul || (echo Node.js is not installed. Download it from https://nodejs.org then run this file again. & pause & exit /b 1)
echo Starting BRANDORA... the browser opens in a few seconds. Close this window to stop.
start "" cmd /c "timeout /t 25 >nul & start http://localhost:5173"
if exist node_modules (call npm.cmd run all) else (call npm.cmd run go)
pause
