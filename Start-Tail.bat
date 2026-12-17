@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if exist "Tail.exe" (
  start "" "%CD%\Tail.exe"
  exit /b 0
)
if not exist "main.js" if exist "Tail\main.js" cd /d "%~dp0Tail"
if not exist "main.js" goto missing
if exist "runtime\electron.exe" (
  start "" "%CD%\runtime\electron.exe" "%CD%\."
  exit /b 0
)
if not exist "node_modules\electron\dist\electron.exe" goto missing
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
exit /b 0
:missing
echo Download Tail-Windows-x64.zip and extract the entire folder.
echo https://github.com/matvey-tytarenko/Tail-browser/releases/latest
echo For source code, run npm ci and npm start first.
pause
exit /b 1
