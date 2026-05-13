Set oShell = CreateObject("WScript.Shell")

' Chay start.ps1 hien thi 1 cua so duy nhat: "n8n EIOS host"
oShell.Run "powershell.exe -ExecutionPolicy Bypass -File ""d:\project\n8n\start.ps1""", 1, False
