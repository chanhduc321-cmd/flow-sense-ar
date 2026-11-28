# FlowSense AR — Improvement Checklist

> Deadline: **01/12/2026 05:00 SA (giờ VN)**. Còn ~4 ngày. Tập trung vào proof-of-working, không add feature mới.

---

## 🔴 P0 — Phải làm (không có thì demo chết)

- [ ] **M1 chạy thật trên Desktop Chrome** — camera mở, EfficientDet detect banana/apple/orange ổn định, AR box không giật
- [ ] **M1 chạy được trên điện thoại qua HTTPS (ngrok)** — verify camera permission và canvas overlay đúng tỉ lệ
- [ ] **Record video demo M1** — lia camera qua 2–3 loại đồ ăn, box hiện đúng màu `SCANNING / MATCHED / EXTRA`

---

## 🟠 P1 — Focus Scan bằng Gemini Flash Vision (breakthrough thật)

> Lý do: EfficientDet-Lite0 chỉ nhận ~10 món COCO. Rau củ Việt Nam không detect được.  
> Fix: User tap vào item → gửi 1 frame ảnh lên Gemini Flash → trả về tên + ước lượng số lượng.

- [ ] Thêm nút **"Scan này"** (Focus Scan) trên HUD khi user tap vào vùng camera
- [ ] Gọi Gemini Flash với ảnh crop vùng tap → parse tên nguyên liệu + quantity ước tính
- [ ] Hiển thị kết quả dưới dạng card xác nhận (Confirm / Bỏ)
- [ ] Nếu offline → disable nút Focus Scan, hiện tooltip "Cần kết nối mạng"
- [ ] Đảm bảo Focus Scan dùng `InferenceMode.ONLY_IN_CLOUD` → đúng tiêu chí kỹ thuật

---

## 🟠 P1 — AR HUD thông minh hơn: Checklist realtime

> Giám khảo cần thấy *giá trị* ngay trên màn hình, không cần đọc UI.

- [ ] Hiển thị **sidebar "Còn thiếu"** bên cạnh camera — danh sách nguyên liệu từ Plan chưa detect được
- [ ] Khi detect được món trong plan → gạch tên khỏi list ngay lập tức (animation)
- [ ] Hiển thị `X/N nguyên liệu đã tìm thấy` dạng progress bar trên HUD
- [ ] Màu `MATCHED` (emerald) = có trong plan, `EXTRA` (amber) = ngoài plan — giữ đúng spec

---

## 🟡 P2 — Gemini Nano offline thật (killer demo)

> Đây là thứ không project nào fake được nếu chạy được.

- [ ] Verify Desktop Chrome hỗ trợ Gemini Nano (`chrome://flags` → `Prompt API for Gemini Nano`)
- [ ] Implement M3: khởi tạo Nano sau user interaction, hiện download progress
- [ ] Test luồng offline: tắt WiFi → thay đổi inventory → Nano trả về gợi ý mới trong <5s
- [ ] Hiển thị badge **"ON-DEVICE"** / **"CLOUD"** rõ ràng theo inference source thật từ SDK
- [ ] Record video demo: tắt WiFi trực tiếp trên màn hình → Nano vẫn chạy

---

## 🟡 P2 — Telemetry & Proof

> Tiêu chí "Technological Implementation" cần số liệu thật.

- [ ] Inference monitor hiện: source (device/cloud), latency ms, detection FPS, cache hits
- [ ] Không hardcode bất kỳ con số nào — chỉ dùng giá trị đo thực tế
- [ ] Offline readiness indicator hiện rõ trên mọi màn hình

---

## 🟢 P3 — Demo Polish (nếu còn thời gian)

- [ ] M4: Gemini Cloud sinh meal plan ban đầu và cooking plan cuối
- [ ] Màn hình Plan có form nhập người ăn, ngân sách, sở thích
- [ ] Màn hình Cook hiển thị cooking timeline + dependencies
- [ ] Error state rõ ràng khi model không khả dụng (không silent fail)
- [ ] README có link video demo + ảnh chụp màn hình

---

## 📦 Nộp bài (Devpost checklist)

- [ ] Deploy lên Vercel hoặc Firebase Hosting (HTTPS bắt buộc cho camera)
- [ ] `.env.example` đầy đủ, không commit key thật
- [ ] Video demo ≤3 phút: cover đủ 4 pha PLAN→MARKET→ADAPT→COOK
- [ ] Mô tả Devpost nêu rõ: hybrid inference, offline capability, Firebase stack
- [ ] Submit trước **01/12/2026 05:00 SA**
