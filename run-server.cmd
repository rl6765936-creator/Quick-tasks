@echo off
rem Runs the Quick Tasks server in this window. Close the window (or Ctrl+C) to stop it.
chcp 65001 >nul
title Quick Tasks - server
cd /d "%~dp0"
".venv\Scripts\python.exe" server.py
echo.
echo The server stopped. If there is an error above, send it to Claude.
pause
