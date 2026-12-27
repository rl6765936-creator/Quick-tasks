@echo off
rem Quick Tasks demo: scripted model replies, no API key, and your real tasks are not touched.
chcp 65001 >nul
title Quick Tasks - demo
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto notready
if not exist "frontend\dist\index.html" goto notready
".venv\Scripts\python.exe" server.py --demo
pause
exit /b
:notready
echo Open Quick Tasks once with Quick-Tasks.cmd first. It installs and builds everything.
pause
