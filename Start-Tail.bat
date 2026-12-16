@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist "main.js" goto missing
if exist "runtime\electron.exe" (
  start "" "%~dp0runtime\electron.exe" "%~dp0."
  exit /b 0
)
if not exist "node_modules\electron\dist\electron.exe" goto missing
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
exit /b 0
:missing
echo Extract the entire Tail ZIP before starting Tail.
echo For source code, run npm ci and npm start first.
pause
exit /b 1
