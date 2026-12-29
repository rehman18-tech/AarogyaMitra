@echo off
title AarogyaMitra Private Demo Access Code
echo =========================================
echo   PRIVATE HACKATHON DEMO ACCESS CODE
echo   Do NOT share publicly or commit to Git.
echo =========================================
echo.
if exist "%~dp0.demo-code" (
  type "%~dp0.demo-code"
) else (
  echo Code not generated yet. Start the demo server first.
)
echo.
pause
