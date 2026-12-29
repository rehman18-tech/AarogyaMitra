@echo off
setlocal
cd /d "%~dp0"
set PORT=8137
node check-setup.cjs
pause
