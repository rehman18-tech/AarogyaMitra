@echo off
cd /d "%~dp0"
set PORT=8137
echo Open http://127.0.0.1:8137/ after startup. Both / and /#patient are the same app.
node server.cjs
pause
