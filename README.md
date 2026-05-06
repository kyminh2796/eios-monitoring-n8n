# Hệ thống Giám sát Dịch bệnh EBS (Early Biosurveillance)

Hệ thống tự động thu thập tin tức dịch bệnh từ nguồn WHO-EIOS, phân tích bằng AI (Qwen2.5-7B chạy local), và ghi nhận sự kiện EBS theo **Quyết định 2018/QĐ-BYT ngày 28/3/2018** vào Google Sheets — không cần cloud AI, không tốn phí API.

---

## Kiến trúc hệ thống

```
WHO EIOS RSS Feed  (https://eios.who.int)
         │
         ▼
  n8n (port 5678)  ─── Schedule Trigger lúc 8h sáng
         │
         ├─ Đọc GUIDs đã xử lý (Google Sheets "EIOSraw")
         ├─ Lọc tin mới (loại bỏ trùng lặp)
         ├─ Lưu tin thô vào Google Sheets "EIOSraw"
         │
         └─ Vòng lặp từng tin mới
                  │
                  ▼
         Ollama (port 11434)  ─── Qwen2.5-7B phân tích EBS
                  │
                  ▼
         Phân tích JSON kết quả AI
                  │
          isEBS?  ├─ TRUE  → Ghi vào Google Sheets "Checked EIOS"
                  └─ FALSE → Bỏ qua, tin kế tiếp

SLM Bridge (port 3456)  ─── API phụ để tóm tắt/phân loại văn bản (tuỳ chọn)
```

**Tiêu chí EBS** (theo QĐ 2018/QĐ-BYT):
1. Bệnh truyền nhiễm nhóm A (bại liệt, cúm A/H5N1, SARS, Ebola, dịch hạch, tả, đậu mùa...)
2. Bệnh truyền nhiễm có số mắc/tử vong tăng bất thường so với cùng kỳ năm trước
3. Bệnh/hội chứng lạ chưa rõ nguyên nhân, tỷ lệ tử vong cao
4. Ngộ độc thực phẩm từ 5 người trở lên hoặc có tử vong
5. Cụm ca bệnh bất thường (trường học, khu công nghiệp, cộng đồng)
6. Nguy cơ lây lan nhanh hoặc ảnh hưởng sức khỏe cộng đồng diện rộng

---

## Yêu cầu phần mềm

| Phần mềm | Phiên bản | Tải về |
|----------|-----------|--------|
| Windows  | 10/11     | —      |
| Node.js  | 18+       | https://nodejs.org |
| Ollama   | mới nhất  | https://ollama.com |
| n8n      | mới nhất  | `npm install -g n8n` |

> **Lưu ý:** Máy cần ít nhất 8 GB RAM (Qwen2.5-7B cần ~5 GB VRAM/RAM)

---

## Cài đặt lần đầu (chỉ làm 1 lần)

### Bước 1 — Cài Node.js và n8n

```bash
# Cài n8n toàn cục sau khi cài Node.js
npm install -g n8n
```

### Bước 2 — Cài Ollama và tải model AI (~4.7 GB)

```bash
# Cài Ollama từ https://ollama.com, sau đó:
ollama pull qwen2.5:7b
```

### Bước 3 — Cài dependencies SLM Bridge

```bash
cd d:\project\n8n
npm install
```

### Bước 4 — Tạo Google Sheets

Tạo 1 file Google Sheets với **2 sheet**:

| Sheet | Mục đích |
|-------|----------|
| `EIOSraw` | Lưu toàn bộ tin RSS thô (cột: title, link, pubDate, guid, date, content) |
| `Checked EIOS` | Lưu các tin được AI xác nhận là EBS (cột: Ngày, Stt, Nội dung, Nguồn thông báo, Thời gian xảy ra, Địa điểm xảy ra, Số mắc/chết/nhập viện, Khu vực, Link) |

> Cột GUID ở sheet `EIOSraw` phải nằm ở cột **E** (hệ thống đọc `E1:E` để lọc trùng)

### Bước 5 — Kết nối Google Sheets trong n8n

1. Khởi động n8n (`n8n start`), mở http://localhost:5678
2. Vào **Credentials** → **Add credential** → chọn **Google Sheets OAuth2**
3. Làm theo hướng dẫn đăng nhập Google

### Bước 6 — Import workflow

1. Mở n8n tại http://localhost:5678
2. **Workflows** → **Import** → chọn file `my_workflow_fixed5.json`
3. Trong workflow, mở từng node Google Sheets và cập nhật:
   - **Document ID**: URL của Google Sheets bạn tạo ở Bước 4
   - **Sheet name**: `EIOSraw` hoặc `Checked EIOS`
4. Nhấn **Save**, sau đó bật công tắc **Active** (góc trên phải)

---

## Chạy hệ thống hàng ngày — 1 lệnh duy nhất

Mở PowerShell từ thư mục project và chạy:

```powershell
cd d:\project\n8n
.\start.ps1
```

Hoặc qua npm:

```bash
npm run start:all
```

Script sẽ tự động:
- Kiểm tra từng dịch vụ (Ollama, SLM Bridge, n8n)
- Khởi động nếu chưa chạy
- Báo trạng thái từng dịch vụ

**Kết quả mong đợi:**
```
  =============================================
   HE THONG GIAM SAT DICH BENH - EBS Monitor
  =============================================

 [1/3] Ollama (AI Engine)
  [OK] Ollama dang chay  ->  http://localhost:11434

 [2/3] SLM Bridge (Express API)
  [OK] SLM Bridge dang chay  ->  http://localhost:3456

 [3/3] n8n (Workflow Engine)
  [OK] n8n dang chay  ->  http://localhost:5678

  =============================================
   Mo trinh duyet:  http://localhost:5678
  =============================================
```

### Dừng hệ thống

```powershell
.\stop.ps1
# hoặc: npm run stop:all
```

---

## Cơ chế hoạt động của Workflow

```
Schedule Trigger (8h sáng)
  │
  ├─[A]─ EIOS RSS read ─── Đọc ~250 tin mới nhất từ WHO EIOS
  │         │
  │         ├── Lấy thông tin trong file google sheet ─── Đọc cột GUID đã lưu
  │         │         │
  │         │         └── Danh sách Guid trong sheet ─── Tập hợp GUID thành Set
  │         │                      │
  │         └──────────────────────┴── Lọc trùng ─── Chỉ giữ tin GUID chưa có
  │                                                         │
  │                                                  Append row in sheet1
  │                                                  (Lưu raw vào EIOSraw)
  │                                                         │
  │                                                  Loop Over Items
  │                                          ┌────────────┤
  │                                          │            └─[tin kế]── Message a model
  │                                       [xong]                          │
  │                                       (done)                    EBScheck (parse JSON)
  │                                                                        │
  │                                                                  If (isEBS?)
  │                                                           ┌──────────┤
  │                                                        [TRUE]     [FALSE]
  │                                                           │           │
  │                                                 Append row       No Operation
  │                                                 (Checked EIOS)       │
  │                                                           └─────────►Loop Over Items
  │                                                                    (tin tiếp theo)
```

**Ghi chú quan trọng:**
- Mỗi tin RSS chỉ được xử lý **1 lần** (GUID dùng để lọc trùng)
- Nếu AI không trả về JSON hợp lệ → tin được ghi `isEBS=false` với field `ai_parse_error` để dễ debug
- Loop dùng `reset: false` để tránh vòng lặp vô hạn khi feedback từ các nhánh True/False trở về

---

## Bảng cổng và dịch vụ

| Dịch vụ    | Địa chỉ                          | Vai trò                    |
|------------|-----------------------------------|----------------------------|
| Ollama     | http://localhost:11434            | AI engine (Qwen2.5-7B)     |
| SLM Bridge | http://localhost:3456             | API tóm tắt/phân loại      |
| n8n        | http://localhost:5678             | Giao diện quản lý workflow |
| Webhook    | http://localhost:5678/webhook/process-text | Endpoint SLM Bridge |

---

## Xem kết quả

Mở Google Sheets:
- **Sheet `EIOSraw`**: Tất cả tin RSS đã đọc (để kiểm tra coverage)
- **Sheet `Checked EIOS`**: Các sự kiện EBS được AI phát hiện

Cột `ai_parse_error` trong sheet (nếu có) → AI trả về JSON lỗi, cần xem lại `ai_raw`.


### Đẩy cập nhật workflow lên n8n qua API

Sau khi sửa `my_workflow_fixed5.json`, chạy lệnh sau để cập nhật workflow đang chạy:

```powershell
# Thay <API_KEY> bằng key từ: n8n Settings → API → Create API Key
# Thay <WORKFLOW_ID> bằng ID trong URL khi mở workflow
$headers = @{ "X-N8N-API-KEY" = "<API_KEY>"; "Content-Type" = "application/json" }
$wf = (Get-Content "my_workflow_fixed5.json" | ConvertFrom-Json)[0]
$body = @{ name=$wf.name; nodes=$wf.nodes; connections=$wf.connections; settings=$wf.settings } | ConvertTo-Json -Depth 50
Invoke-RestMethod -Method PUT -Uri "http://localhost:5678/api/v1/workflows/<WORKFLOW_ID>" -Headers $headers -Body $body
```

---

## Kiểm tra sức khỏe hệ thống

```bash
# Ollama OK?
curl http://localhost:11434/api/tags

# SLM Bridge OK?
curl http://localhost:3456/health

# Test phân tích nhanh qua SLM Bridge
curl -X POST http://localhost:3456/classify `
  -H "Content-Type: application/json" `
  -d '{"text":"Dịch Ebola bùng phát tại Congo, 50 người tử vong","categories":["EBS","Không EBS"]}'
```

---

## Xử lý lỗi thường gặp

### n8n báo lỗi kết nối Ollama
```
Error: connect ECONNREFUSED 127.0.0.1:11434
```
→ Ollama chưa chạy. Chạy `.\start.ps1` hoặc `ollama serve`

### Loop chạy quá nhiều lần
→ Kiểm tra node **Loop Over Items** → đảm bảo `reset: false` (không phải `true`)

### AI trả về JSON lỗi (cột `ai_parse_error` trong sheet)
→ Xem cột `ai_raw` để biết model trả về gì. Thường xảy ra khi:
- Model dùng tiếng Trung trong giá trị JSON
- Model bọc JSON trong ``` ```json ``` block
- Model giải thích thêm trước/sau JSON

Hệ thống có 4 lớp bảo vệ — parse error hiếm khi xảy ra nhưng khi có, tin vẫn được ghi với `isEBS=false` (không mất dữ liệu).

### Model chưa tải
```bash
npm run model:pull
# tương đương: ollama pull qwen2.5:7b
```

### Workflow không tự chạy lúc 8h sáng
→ Đảm bảo:
1. Workflow đã được **Activate** (công tắc xanh góc trên phải trong n8n)
2. n8n đang chạy lúc 8h sáng (chạy `.\start.ps1` trước 8h)
3. Máy tính không trong chế độ Sleep

### Xem log n8n
→ Mở n8n → **Executions** → xem lịch sử chạy và lỗi chi tiết từng node

---

## SLM Bridge API (tùy chọn)

SLM Bridge cung cấp API độc lập để tóm tắt và phân loại văn bản:

```bash
# Tóm tắt văn bản
curl -X POST http://localhost:3456/summarize `
  -H "Content-Type: application/json" `
  -d '{"text": "Nội dung cần tóm tắt..."}'

# Phân loại văn bản
curl -X POST http://localhost:3456/classify `
  -H "Content-Type: application/json" `
  -d '{"text":"...","categories":["tích cực","tiêu cực","trung tính"]}'
```

Workflow riêng: import `workflow_summarize_classify.json`, webhook tại:
```
POST http://localhost:5678/webhook/process-text
Body: { "text": "...", "categories": ["..."] }
```
