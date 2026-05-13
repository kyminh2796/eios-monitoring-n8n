# EBS Monitor — Roadmap phát triển Dashboard

## Trạng thái hiện tại (v1 — đã có)
- [x] Service status: Ollama, SLM Bridge, n8n
- [x] Danh sách workflow + nút chạy thủ công
- [x] Activity log theo thời gian thực
- [x] n8n API key lưu localStorage

---

## Phase 1 — Quản lý cơ bản (ưu tiên cao)

### 1.1 Tab Quản lý Email ✅ DONE (2026-05-12)
- [x] Đọc danh sách email từ tab `AlertEmails` trong Google Sheets
- [x] Hiển thị bảng: Email | Toggle bật/tắt | Xóa
- [x] Thêm email mới → ghi thẳng vào Sheets
- [x] Toggle bật/tắt email nhận cảnh báo (cập nhật is_active)
- [x] Xóa email (xóa hẳn row khỏi Sheets)
- [x] n8n proxy workflow: `EBS Sheets Proxy` (4 webhook endpoints)
- **Nguồn data:** n8n webhook proxy → Google Sheets `AlertEmails`

### 1.2 Tab Quản lý Feeds (RSS Config) ✅ DONE (2026-05-12)
- [x] Đọc danh sách feeds từ tab `Config` trong Google Sheets
- [x] Bảng: Dashboard name | RSS URL | Active | Hành động
- [x] Thêm feed mới (name + URL)
- [x] Toggle bật/tắt feed
- [x] Xóa feed (confirm dialog)
- **Nguồn data:** n8n webhook proxy → Google Sheets `Config`

### 1.3 Tab Lịch sử & Lỗi ✅ DONE (2026-05-12)
- [x] Gọi n8n API `/api/v1/executions?limit=50`
- [x] Bảng: Thời gian | Workflow | Kết quả | Thời lượng
- [x] Highlight dòng lỗi màu đỏ, hiển thị thông báo lỗi
- [x] Link "Mở n8n" cho từng execution
- [x] Filter: Tất cả / Chỉ lỗi / Thành công + chọn số lượng
- [x] Badge đỏ trên tab khi có lỗi gần đây
- **Nguồn data:** n8n API (đã có API key)

---

## Phase 2 — Thống kê & Biểu đồ

### 2.1 KPI Cards (Tổng quan) ✅ DONE (2026-05-12)
- [x] Số feed đang active (trên tổng số)
- [x] Số email nhận cảnh báo (trên tổng số)
- [x] Lần chạy gần nhất: thời điểm + trạng thái + tên workflow
- [ ] Tổng bài báo tháng này → Phase 2.2 (đọc tab EIOSraw_YYYY_MM động)
- [ ] Tổng sự kiện EBS tháng này → Phase 2.2
- **Nguồn data:** GET /api/stats (tổng hợp từ proxy emails + feeds + executions API)

### 2.2 Biểu đồ số bài/ngày ✅ DONE (2026-05-12)
- [x] Bar chart: số bài báo mỗi ngày trong tháng hiện tại
- [x] Thư viện: Chart.js 4.4 (CDN)
- [x] n8n webhook `ebs-get-tab` (đọc tab động theo tên)
- [x] GET /api/stats/articles (server.js)
- **Ghi chú:** Cần cột pubDate/pub_date/date trong tab EIOSraw_YYYY_MM

### 2.3 Biểu đồ EBS events theo tháng ✅ DONE (2026-05-12)
- [x] Line chart: số sự kiện EBS mỗi tháng (6 tháng gần nhất)
- [x] GET /api/stats/ebs (server.js, đọc 6 tab Checked_YYYY_MM song song)
- **Ghi chú:** Mỗi row trong Checked = 1 sự kiện EBS

### 2.4 Biểu đồ phân loại ✅ DONE (2026-05-12)
- [x] Doughnut chart: EBS events vs bài thường (tháng hiện tại)
- [x] Hiển thị tỉ lệ % phát hiện EBS
- **Nguồn data:** /api/stats/articles + /api/stats/ebs (tái dụng, không cần webhook mới)

---

## Phase 3 — Nâng cao

### 3.1 Điều hướng tab đầy đủ
- [ ] Refactor index.html sang layout tab 6 mục:
  `Tổng quan | Thống kê | Quản lý Feeds | Quản lý Email | Lịch sử | Hệ thống`

### 3.2 Cảnh báo trực tiếp trên dashboard ✅ DONE (2026-05-12)
- [x] Banner đỏ khi execution gần nhất thất bại (tên workflow + thời điểm + lỗi)
- [x] Banner vàng khi OAuth/credential error phát hiện trong lịch sử
- [x] Banner vàng khi không có lần chạy thành công nào trong 25 giờ
- [x] Nút "Ẩn" để dismiss từng alert (chỉ ẩn trong session, hiện lại khi reload)
- [x] Tự kiểm tra lại mỗi 5 phút
- **Nguồn data:** GET /api/executions (n8n API đã có)

### 3.3 Tìm kiếm & lọc bài báo ✅ DONE (2026-05-12)
- [x] Tab "Tìm kiếm bài báo" riêng
- [x] Tìm theo từ khóa trong tất cả cột (title, source, description...)
- [x] Chọn tháng cần tìm (6 tháng gần nhất)
- [x] Highlight từ khóa trong kết quả
- [x] Kết quả: tiêu đề (link), ngày, nguồn feed
- [x] GET /api/search (server.js, tái dụng ebs-get-tab webhook)
- **Ghi chú:** Tối đa 100 kết quả mỗi lần tìm

---

## Kiến trúc kỹ thuật

### Nguồn data
| Tab | Dùng cho |
|-----|----------|
| `Config` | Quản lý feeds/RSS |
| `AlertEmails` | Quản lý email cảnh báo |
| `EIOSraw_YYYY_MM` | Thống kê bài báo theo ngày |
| `Checked_YYYY_MM` | Thống kê EBS events theo tháng |

### Cách server.js lấy data từ Google Sheets
**Phương án đã chọn: n8n webhook proxy**
- Tạo workflow n8n có Webhook trigger
- Workflow đọc/ghi Google Sheets bằng OAuth credential đã có
- server.js gọi webhook này, trả kết quả về dashboard
- Ưu điểm: không cần thêm credential, tái dụng OAuth sẵn có

### Stack
- Frontend: HTML/CSS/JS thuần (không framework)
- Charts: Chart.js từ CDN
- Backend: Express (server.js hiện tại, thêm endpoints mới)
- Data bridge: n8n webhook → Google Sheets

---

## Thứ tự triển khai gợi ý

```
Phase 1.3 (Lịch sử lỗi)   ← dễ nhất, chỉ cần n8n API đã có
Phase 1.1 (Quản lý Email)  ← giá trị cao, hay dùng nhất
Phase 1.2 (Quản lý Feeds)  ← tương tự 1.1
Phase 2.1 (KPI Cards)      ← cần n8n proxy webhook
Phase 2.2 (Biểu đồ bài)   ← cần đọc GSheets monthly tab
Phase 2.3 (Biểu đồ EBS)   ← tương tự 2.2
Phase 3.x  (Nâng cao)      ← sau khi stable
```
