@echo off
echo Stopping SSH / Cloudflare tunnels...
taskkill /IM ssh.exe /F >nul 2>&1
taskkill /IM cloudflared.exe /F >nul 2>&1
echo Tunnel stopped. External access is now closed.
pause
