# Creates ONE icon on the Desktop: "Quick Tasks". Double-click = start the server and open the app.
# Run once, from the quick-tasks folder, in PowerShell:
#   powershell -ExecutionPolicy Bypass -File .\make-desktop-shortcut.ps1
# It only creates a shortcut file on your Desktop; it changes nothing else.
$target  = Join-Path $PSScriptRoot "Quick-Tasks.cmd"
$desktop = [Environment]::GetFolderPath("Desktop")
$link    = Join-Path $desktop "Quick Tasks.lnk"
$shell   = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($link)
$s.TargetPath       = $target
$s.WorkingDirectory = $PSScriptRoot
$s.WindowStyle      = 1                                   # normal window, so an error message can be read
$s.IconLocation     = (Join-Path $PSScriptRoot "assets\quick-tasks.ico") + ",0"
$s.Description      = "Quick Tasks - start and open"
$s.Save()
Write-Host "Created: $link"
