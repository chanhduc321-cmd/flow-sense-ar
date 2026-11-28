# Task triển khai FlowSense AR

**Đã xong Milestone 1 & Milestone 2.** Tiếp theo là **M3.1 — Khởi tạo Gemini Nano** (trên Desktop Chrome + Firebase App Check).

| Milestone | Kết quả cần đạt | Trạng thái |
| --- | --- | --- |
| [M1 · Camera & AR HUD](milestone-1-camera-ar-hud.md) | Nhận diện thực phẩm và hiển thị box ổn định khi lia camera. | Hoàn thành |
| [M2 · Visual Inventory](milestone-2-visual-inventory.md) | Thu thập nguyên liệu khi quét và giữ danh sách qua reload. | Hoàn thành |
| [M3 · Gemini Nano](milestone-3-gemini-nano.md) | Thay đổi inventory và nhận gợi ý mới từ Nano khi mất mạng. | Đang làm |
| [M4 · Gemini Cloud](milestone-4-gemini-cloud.md) | Tạo meal plan ban đầu và cooking plan cuối từ ngữ cảnh của phiên. | Chưa bắt đầu |
| [M5 · Demo Polish](milestone-5-demo-polish.md) | Demo trọn luồng online và offline với telemetry thực tế. | Chưa bắt đầu |

Dùng mã như `M1.2` để giao task cho agent. Cuối mỗi milestone, chạy `npm run typecheck`, `npm run lint` và `npm run build`, rồi kiểm tra tiêu chí hoàn thành trong checklist tương ứng trước khi chuyển tiếp.

## Ngữ cảnh cuộc thi (#BuildHybridAI 2026 — Google Firebase)

- **Hạn nộp bài (Devpost):** `30/11/2026, 2:00 PM PT` (05:00 sáng `01/12/2026` giờ VN).
- **4 tiêu chí chấm điểm:**
  1. **Technological Implementation:** Dùng **Firebase AI Logic** hybrid inference (`ONLY_ON_DEVICE` / `ONLY_IN_CLOUD` / `PREFER_ON_DEVICE`) + **Firebase App Check** mượt mà, đúng ngữ cảnh offline/online.
  2. **Design:** Trải nghiệm hoàn chỉnh, liền mạch qua 4 pha `PLAN → MARKET → ADAPT → COOK`, hiển thị rõ nguồn inference thật.
  3. **Potential Impact:** Giải quyết bài toán đi chợ & nấu ăn thực tế, không làm giả số liệu/calo.
  4. **Quality of the Idea:** Kết hợp hợp lý Computer Vision tại chỗ + Gemini Nano offline + Gemini Cloud.

## Lưu ý từ kiểm thử thực tế (M1)

- **Vision 2 tầng (`Lite0` + `Focus Scan`):** `EfficientDet-Lite0` chạy mượt trên điện thoại nhưng độ phủ nhãn hẹp (10 món COCO, nhạy nhất với `banana`). `EfficientDet-Lite2` bắt tốt hơn nhưng delay cao trên CPU điện thoại. Giữ `Lite0` cho quét nền realtime, dùng `Lite2` hoặc Cloud Vision cho **Focus Scan (1 frame)** và nhập tay ở M2.3. **TODO:** Tìm model nhận diện thực phẩm có tập nhãn rộng hơn để thay qua interface `FoodDetector`.
- **Chống detect sai:** Camera auto-collect chỉ ghi nhận ở trạng thái `detected` (chờ kiểm tra) kèm nút **Xác nhận / Bỏ / Undo**. Chỉ dữ liệu `confirmed` mới được tin cậy đưa sang **ADAPT (Nano)** và **COOK (Cloud)**.
- **Checklist thiếu món trên `/scan`:** Luôn hiển thị danh sách món **Còn thiếu** từ Plan gốc kèm thao tác xác nhận 1 chạm, tránh để người dùng tự đoán khi lia camera.
- **Thiết bị chạy Gemini Nano:** Điện thoại cấu hình thấp không chạy được Nano on-device; **Desktop Chrome** là nền tảng demo chính cho pha ADAPT offline (M3), còn trên thiết bị không hỗ trợ phải hiện rõ fallback UX.

Các yêu cầu sản phẩm nằm trong [master specification](../master-specification.md). Vị trí module nằm trong [source structure](../source-structure.md).
