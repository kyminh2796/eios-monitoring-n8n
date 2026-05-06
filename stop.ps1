# EBS Monitoring System — Dung tat ca dich vu
# Su dung: .\stop.ps1

function Stop-OnPort([int]$Port, [string]$Name) {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($conn) {
        $pid_ = $conn[0].OwningProcess
        Stop-Process -Id $pid_ -Force -ErrorAction SilentlyContinue
        Write-Host "  [OK] $Name (port $Port) da dung (PID $pid_)" -ForegroundColor Yellow
    } else {
        Write-Host "  [--] $Name (port $Port) khong chay" -ForegroundColor Gray
    }
}

Write-Host ""
Write-Host "  Dang dung tat ca dich vu EBS..." -ForegroundColor Cyan
Write-Host ""

Stop-OnPort 5678 "n8n"
Stop-OnPort 3456 "SLM Bridge"

$ollama = Get-Process -Name "ollama" -ErrorAction SilentlyContinue
if ($ollama) {
    Stop-Process -Name "ollama" -Force -ErrorAction SilentlyContinue
    Write-Host "  [OK] Ollama da dung" -ForegroundColor Yellow
} else {
    Write-Host "  [--] Ollama khong chay" -ForegroundColor Gray
}

Write-Host ""
Write-Host "  Tat ca dich vu da dung." -ForegroundColor Green
Write-Host ""
