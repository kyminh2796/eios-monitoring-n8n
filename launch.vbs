Set oShell = CreateObject("WScript.Shell")

' Chạy start.ps1 ẩn (không hiện cửa sổ terminal)
oShell.Run "powershell.exe -ExecutionPolicy Bypass -WindowStyle Hidden -File ""d:\project\n8n\start.ps1""", 0, False

' Chờ SLM Bridge khởi động (5 giây nếu chưa chạy)
WScript.Sleep 5000

' Mở dashboard trong trình duyệt mặc định
oShell.Run "http://localhost:3456", 1, False
