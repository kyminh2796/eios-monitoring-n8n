# EBS Monitoring System — Khoi dong tat ca dich vu
# Su dung: .\start.ps1
# Yeu cau: Ollama, Node.js, n8n da duoc cai dat

$host.UI.RawUI.WindowTitle = "n8n EIOS host"
$root = $PSScriptRoot

function Test-Port([int]$Port) {
    try {
        $tcp = New-Object System.Net.Sockets.TcpClient
        $tcp.Connect("127.0.0.1", $Port)
        $tcp.Close()
        return $true
    } catch {
        return $false
    }
}

function Write-Ok($msg)   { Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-Run($msg)  { Write-Host "  [..] $msg" -ForegroundColor Yellow }
function Write-Err($msg)  { Write-Host "  [!!] $msg" -ForegroundColor Red }
function Write-Skip($msg) { Write-Host "  [--] $msg" -ForegroundColor Gray }

Clear-Host
Write-Host ""
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host "   HE THONG GIAM SAT DICH BENH - EBS Monitor  " -ForegroundColor Cyan
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host ""

# ------------------------------------------------------------------
# 1. Ollama (AI engine, port 11434)
# ------------------------------------------------------------------
Write-Host " [1/3] Ollama (AI Engine)" -ForegroundColor White
if (Test-Port 11434) {
    Write-Ok "Ollama dang chay  ->  http://localhost:11434"
} else {
    Write-Run "Dang khoi dong Ollama..."
    $ollamaExe = Get-Command ollama -ErrorAction SilentlyContinue
    if (-not $ollamaExe) {
        Write-Err "Chua cai Ollama. Tai tai: https://ollama.com"
        Write-Host "  Nhan phim bat ky de thoat..." -ForegroundColor Gray
        $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
        exit 1
    }
    Start-Process "ollama" -ArgumentList "serve" -WindowStyle Minimized
    $waited = 0
    while (-not (Test-Port 11434) -and $waited -lt 15) {
        Start-Sleep -Seconds 1
        $waited++
    }
    if (Test-Port 11434) { Write-Ok "Ollama da khoi dong" }
    else                 { Write-Err "Ollama khong phan hoi sau ${waited}s. Chay 'ollama serve' thu cong." }
}

# ------------------------------------------------------------------
# 2. SLM Bridge (Express API, port 3456)
# ------------------------------------------------------------------
Write-Host ""
Write-Host " [2/3] SLM Bridge (Express API)" -ForegroundColor White
if (Test-Port 3456) {
    Write-Ok "SLM Bridge dang chay  ->  http://localhost:3456"
} else {
    Write-Run "Dang khoi dong SLM Bridge..."
    $nodeExe = Get-Command node -ErrorAction SilentlyContinue
    if (-not $nodeExe) {
        Write-Err "Chua cai Node.js. Tai tai: https://nodejs.org"
    } elseif (-not (Test-Path "$root\server.js")) {
        Write-Err "Khong tim thay server.js trong $root"
    } else {
        Start-Process ($nodeExe.Source) -ArgumentList "`"$root\server.js`"" -WorkingDirectory $root -WindowStyle Hidden
        Start-Sleep -Seconds 3
        if (Test-Port 3456) { Write-Ok "SLM Bridge da khoi dong" }
        else                { Write-Err "SLM Bridge khong phan hoi. Chay 'npm start' thu cong." }
    }
}

# ------------------------------------------------------------------
# 3. n8n (Workflow engine, port 5678)
# ------------------------------------------------------------------
Write-Host ""
Write-Host " [3/3] n8n (Workflow Engine)" -ForegroundColor White
if (Test-Port 5678) {
    Write-Ok "n8n dang chay  ->  http://localhost:5678"
} else {
    Write-Run "Dang khoi dong n8n (co the mat 15-30 giay)..."
    $n8nCmd = "$env:APPDATA\npm\n8n.cmd"
    if (-not (Test-Path $n8nCmd)) {
        $n8nFound = Get-Command n8n.cmd -ErrorAction SilentlyContinue
        if ($n8nFound) { $n8nCmd = $n8nFound.Source }
    }
    if (-not $n8nCmd -or -not (Test-Path $n8nCmd)) {
        Write-Err "Chua cai n8n. Chay: npm install -g n8n"
    } else {
        Start-Process "cmd.exe" -ArgumentList "/c `"$n8nCmd`" start" -WindowStyle Hidden
        $waited = 0
        while (-not (Test-Port 5678) -and $waited -lt 45) {
            Start-Sleep -Seconds 1
            $waited++
            if ($waited % 5 -eq 0) { Write-Host "     ...cho ${waited}s" -ForegroundColor Gray }
        }
        if (Test-Port 5678) { Write-Ok "n8n da khoi dong" }
        else {
            Write-Host "  [~~] n8n co the van dang khoi dong." -ForegroundColor Yellow
            Write-Host "       Mo http://localhost:5678 sau 30 giay." -ForegroundColor Yellow
        }
    }
}

# ------------------------------------------------------------------
# Tong ket
# ------------------------------------------------------------------
Write-Host ""
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host "   n8n EIOS host dang chay                    " -ForegroundColor Cyan
Write-Host "   n8n:       http://localhost:5678            " -ForegroundColor Cyan
Write-Host "   SLM Bridge: http://localhost:3456/health    " -ForegroundColor Cyan
Write-Host "   Dong cua so nay de dung tat ca dich vu.    " -ForegroundColor Cyan
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host ""

# Giu cua so mo - dong cua so (hoac Ctrl+C) = dung toan bo he thong
try {
    while ($true) { Start-Sleep -Seconds 30 }
} finally {
    Write-Host ""
    Write-Host "  [..] Dang dung toan bo he thong..." -ForegroundColor Yellow
    # /F = force, /T = kill ca cay process con (n8n, SLM Bridge, ollama)
    & taskkill /F /T /IM node.exe   2>$null | Out-Null
    & taskkill /F /T /IM ollama.exe 2>$null | Out-Null
    Write-Host "  [OK] Tat ca dich vu da dung." -ForegroundColor Green
    Start-Sleep -Seconds 2
}
