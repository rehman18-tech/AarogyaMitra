@echo off
setlocal
cd /d "%~dp0"
echo Use only a fresh private key from a free-tier Gemini project.
echo Do not send the key in a prompt or share the .env file.
echo Put the key after GEMINI_API_KEY= in Notepad. Save and close Notepad.
echo Restart Start-Windows.cmd after saving. This shortcut does not start the server.
if not exist ".env" (
  >".env" echo GEMINI_API_KEY=
)
start "" /wait notepad.exe "%CD%\.env"
