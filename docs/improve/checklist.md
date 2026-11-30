# FlowSense AR — Improvement Checklist (v2)

> Deadline: **01/12/2026 05:00 SA (giờ VN)**. Còn ~38 tiếng (cập nhật chiều 29/11).  
> M1→M5 đã code xong. T1 (Nano offline) và T2 (dry run full flow) đã manual test thành công.

---

## So sánh plan cũ vs thực tế

| Plan cũ (hôm trước) | Thực tế hôm nay | Kết quả |
|---|---|---|
| M1 chạy thật Desktop Chrome | M1→M5 all checked | ✅ Vượt kỳ vọng |
| Nano offline verify | Đã verify thật (T1) | ✅ Done |
| End-to-end dry run | Đã manual test full flow (T2) | ✅ Done |
| Focus Scan (Gemini Flash) | Đã implement Freeze Frame + Gemini `box2d` + Auto-Tip (T11, T12) | ✅ Done |
| Context Evaluator (dynamic routing) | Đã implement 3 tầng + Score 0–100 (T7) | ✅ Done |
| Inference monitor với số thật | Đã implement + đồng bộ routing decision (T8) | ✅ Done |
| PREFER_ON_DEVICE mode | Đã chuẩn hóa SDK dynamic fallback thật (T6) | ✅ Done |
| Backbone concept vào README | Đã surface lên Landing page & README (T10) | ✅ Done |
| Video demo | Chưa có | ❌ Còn thiếu |
| Deploy HTTPS | Chưa làm | ❌ Còn thiếu |
| Devpost submission | Chưa làm | ❌ Còn thiếu |

---

## 🔴 MUST — Không có thì không nộp được

- [x] **T1** — Verify Nano offline thật: bật flag, tắt WiFi, chạy Adapt → Nano trả kết quả *(Done — đã verify)*
- [x] **T2** — Dry run end-to-end: `Plan → Scan → Adapt → Cook` không bị bug, không stuck *(Done — đã manual test full flow)*
- [x] **T3** — Deploy lên Vercel hoặc Firebase Hosting (HTTPS bắt buộc cho camera API) *(Done — `https://flow-sense-ar.vercel.app`)*
- [x] **T4** — Record video demo ≤3 phút: cover online flow + tắt WiFi → Nano vẫn chạy *(Done — `https://www.youtube.com/watch?v=Ap2MWHp73tY`, 2:10)*
- [ ] **T5** — Submit Devpost trước 01/12 05:00 SA

---

## 🟠 HIGH — Trực tiếp tăng điểm tiêu chí cuộc thi

- [x] **T6** — Chuẩn hóa `PREFER_ON_DEVICE` với dynamic fallback thật của Firebase AI Logic SDK (gỡ bỏ `forceCloud` bypass)
- [x] **T7** — Implement `evaluateContext(...)` 3 tầng + Orchestrator Score 0–100 + Cloud Consent 1 lần + Nano Basic Local cho Plan/Cook offline
- [x] **T8** — Hiển thị Routing Decision Badge (`Mode · Score/100 · Lý do`) trên Plan/Adapt/Cook + đồng bộ vào `InferenceMonitor`
- [x] **T9** — Verify model name `gemini-3.5-flash-lite` *(Done — `gemini-3.5-flash-lite` phản hồi ~2s rất nhanh; bản 3.8 flash >2 phút dễ timeout nên giữ nguyên `gemini-3.5-flash-lite`)*
- [x] **T10** — Backbone concept (`Plan → Sense → Adapt → Execute → QC`, Food là Demo Vertical #1) vào README chính + Landing page

---

## 🟡 MEDIUM — Chỉ làm nếu còn dư thời gian

- [x] **T11** — Focus Scan: Freeze Frame + `gemini-3.5-flash-lite` Vision (`box2d` + tên + qty) + Auto-Tip sau 4s không detect được → Confirm 1 chạm
- [x] **T12** — Focus Scan offline: tự disable nút + tooltip rõ khi mất mạng, dùng `ONLY_IN_CLOUD` (giữ YOLO11n + Lite2 chạy offline)

---

## 🟢 NICE — Nếu còn thời gian

- [x] **T13** — Checklist "Còn thiếu" realtime trên HUD: gạch tên khi detect/confirm, progress bar `X/N` (`ScannerHudChrome.tsx`)
- [x] **T14** — Responsive mobile (`360px+`): mobile menu header, camera height linh hoạt (`min-h-[340px]`), jump-bar cuộn xuống `InventoryTray`, checklist thu gọn mặc định trên mobile
- [x] **T15** — Devpost description: đã soạn sẵn tại `docs/improve/devpost.md` (hybrid inference, offline, Firebase stack + backbone pitch `Plan → Sense → Adapt → Execute → QC`)
- [x] **T16** — Ráp UI/UX mới (Smoked Forest Glass & Mint từ `demo/`) cho toàn bộ app FlowSense AR
- [x] **T17** — User Profile (Onboard) & Persistent Plan ID: lưu profile người dùng cục bộ, tự pre-fill `/plan`, hiện Active Plan ID + nút Resume phiên đang dở khi quay lại app

---

## Thứ tự làm cho 38 tiếng còn lại

```
Chiều/Tối 29/11:   T9 → T6/T7 → T8 → T10  (Verify model + Context Evaluator + UI badge + Backbone README/Landing)
Sáng/Chiều 30/11:  T3 → T4                 (Deploy HTTPS + test prod App Check/SW + Record video demo)
Tối 30/11 (<23h):  T15 → T5                (Viết Devpost + Submit sớm trước 01/12 05:00 SA)
```

---

## Điểm dự kiến sau khi hoàn thành

| Tiêu chí | Hiện tại | Sau MUST+HIGH | Sau full |
|---|---|---|---|
| Technological Implementation | 7.5 | **9.0** | 9.5 |
| Potential Impact | 7.0 | 7.5 | **8.5** |
| Quality of Idea | 7.5 | **9.0** | 9.5 |
| **Trung bình** | **7.3** | **8.5** | **9.2** |
