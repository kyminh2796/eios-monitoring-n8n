$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = "$desktop\EBS Monitor.lnk"

$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($shortcutPath)
$lnk.TargetPath   = "wscript.exe"
$lnk.Arguments    = """d:\project\n8n\launch.vbs"""
$lnk.Description  = "Khoi dong he thong EBS Monitor"
$lnk.WorkingDirectory = "d:\project\n8n"
$lnk.IconLocation = "C:\Windows\System32\shell32.dll, 14"
$lnk.Save()

Write-Host ""
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host "   Shortcut da duoc tao thanh cong!" -ForegroundColor Green
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "   Vi tri: $shortcutPath" -ForegroundColor White
Write-Host ""
Write-Host "   Cach dung:" -ForegroundColor Yellow
Write-Host "   1. Double-click 'EBS Monitor' tren Desktop" -ForegroundColor White
Write-Host "   2. Cho 5 giay de dich vu khoi dong" -ForegroundColor White
Write-Host "   3. Trinh duyet tu mo http://localhost:3456" -ForegroundColor White
Write-Host ""
