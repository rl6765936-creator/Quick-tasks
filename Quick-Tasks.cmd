@echo off
rem Double-click: starts the Quick Tasks server and opens the app in the browser.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-quick-tasks.ps1"
if errorlevel 1 pause
