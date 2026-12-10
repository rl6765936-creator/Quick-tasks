# Quick Tasks - start the server (in its own window) and open the app in the browser.
# Used by the "Quick Tasks" desktop shortcut (see make-desktop-shortcut.ps1).
# First run: creates .venv, installs the packages and builds the interface by itself.
# If the server is already running, it only opens the browser.
# Everything this window prints is also saved to data\launcher.log, and on any error
# the window stays open until Enter is pressed, so the message can be read.
# The folder can be moved anywhere: after moving, run make-desktop-shortcut.ps1 again.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$logDir = Join-Path $root "data"
if (-not (Test-Path -LiteralPath $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
try { Start-Transcript -Path (Join-Path $logDir "launcher.log") -Force | Out-Null } catch { }

function Stop-WithError([string]$text) {
    Write-Host ""
    Write-Host "Quick Tasks could not start:" -ForegroundColor Red
    Write-Host $text -ForegroundColor Red
    Write-Host ""
    Write-Host "(This message is also saved in data\launcher.log)"
    try { Stop-Transcript | Out-Null } catch { }
    Read-Host "Press Enter to close"
    exit 1
}

# Checks the local server directly, without any system proxy or web filter (such as NetFree) in between.
function Test-Server([string]$url) {
    try {
        $req = [System.Net.WebRequest]::Create("$url/api/health")
        $req.Proxy = $null
        $req.Timeout = 2000
        $resp = $req.GetResponse()
        $ok = [int]$resp.StatusCode -eq 200
        $resp.Close()
        return $ok
    } catch {
        return $false
    }
}

# True when the .venv Python runs and has the packages (also catches a .venv broken by moving the folder).
function Test-Venv([string]$python) {
    if (-not (Test-Path -LiteralPath $python)) { return $false }
    try {
        & $python -c "import fastapi, uvicorn, openai, dotenv" 2>$null
        return $LASTEXITCODE -eq 0
    } catch {
        return $false
    }
}

try {
    Write-Host "Quick Tasks folder: $root"
    $venv = Join-Path $root ".venv"
    $python = Join-Path $venv "Scripts\python.exe"

    $port = 8010
    $envFile = Join-Path $root ".env"
    if (Test-Path -LiteralPath $envFile) {
        $line = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^\s*QUICK_PORT\s*=\s*(\d+)' } | Select-Object -First 1
        if ($line -and ($line -match '(\d+)')) { $port = [int]$Matches[1] }
    }
    $url = "http://127.0.0.1:$port"

    if (Test-Server $url) {
        Write-Host "Quick Tasks is already running."
    } else {
        # Python packages: create or repair the .venv when needed
        if (-not (Test-Venv $python)) {
            if (Test-Path -LiteralPath $python) {
                Write-Host "Repairing .venv (packages missing, or the folder was moved)..."
                & $python -m pip install -r (Join-Path $root "requirements.txt")
            }
            if (-not (Test-Venv $python)) {
                Write-Host "Creating .venv and installing packages (first time only)..."
                if (Test-Path -LiteralPath $venv) { Remove-Item -LiteralPath $venv -Recurse -Force }
                $made = $false
                try { & py -3 -m venv $venv; $made = Test-Path -LiteralPath $python } catch { }
                if (-not $made) { & python -m venv $venv }
                if (-not (Test-Path -LiteralPath $python)) { Stop-WithError "Could not create .venv. Is Python installed? (python --version)" }
                & $python -m pip install -r (Join-Path $root "requirements.txt")
                if (-not (Test-Venv $python)) { Stop-WithError "Installing the Python packages failed (see the messages above)." }
            }
        }

        # Build the interface once if it was never built
        if (-not (Test-Path -LiteralPath (Join-Path $root "frontend\dist\index.html"))) {
            Write-Host "Building the interface (first time only)..."
            Push-Location -LiteralPath (Join-Path $root "frontend")
            if (-not (Test-Path "node_modules")) { & npm install }
            & npm run build
            Pop-Location
            if (-not (Test-Path -LiteralPath (Join-Path $root "frontend\dist\index.html"))) { Stop-WithError "Building the interface failed (see the messages above)." }
        }

        # The server runs in its own window, so its log stays visible. Close that window (or Ctrl+C) to stop it.
        $rootQuoted = $root.Replace("'", "''")
        $cmd = "`$Host.UI.RawUI.WindowTitle = 'Quick Tasks - server'; Set-Location -LiteralPath '$rootQuoted'; & '.\.venv\Scripts\python.exe' 'server.py'"
        $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
        Start-Process -FilePath (Join-Path $PSHOME "powershell.exe") -ArgumentList "-NoExit -EncodedCommand $encoded" | Out-Null

        Write-Host "Starting Quick Tasks..."
        for ($i = 0; $i -lt 60 -and -not (Test-Server $url); $i++) { Start-Sleep -Seconds 1 }
        if (-not (Test-Server $url)) { Stop-WithError "The server did not answer at $url. Look at the 'Quick Tasks - server' window for the error." }
    }

    Write-Host "Opening $url ..."
    Start-Process $url
    Write-Host "Done. This window closes in a few seconds."
    try { Stop-Transcript | Out-Null } catch { }
    Start-Sleep -Seconds 4
} catch {
    Stop-WithError ($_ | Out-String)
}
