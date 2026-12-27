# Optional: start the Quick Tasks server with Windows (minimized), so alerts work even before the app is opened.
#   Turn on:   powershell -ExecutionPolicy Bypass -File .\autostart.ps1
#   Turn off:  powershell -ExecutionPolicy Bypass -File .\autostart.ps1 -Off
# It only adds (or removes) one shortcut in your Startup folder. After moving the folder, run it again.
param([switch]$Off)
$link = Join-Path ([Environment]::GetFolderPath("Startup")) "Quick Tasks server.lnk"
if ($Off) {
    if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link }
    Write-Host "Quick Tasks will not start with Windows."
    exit 0
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot ".venv\Scripts\python.exe"))) {
    Write-Host "Open Quick Tasks once from the desktop icon first, and then run this again."
    exit 1
}
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$s.TargetPath       = Join-Path $PSScriptRoot "run-server.cmd"
$s.WorkingDirectory = $PSScriptRoot
$s.WindowStyle      = 7                                   # minimized
$s.IconLocation     = (Join-Path $PSScriptRoot "assets\quick-tasks.ico") + ",0"
$s.Description      = "Quick Tasks - server for alerts"
$s.Save()
Write-Host "Quick Tasks will start with Windows: $link"
