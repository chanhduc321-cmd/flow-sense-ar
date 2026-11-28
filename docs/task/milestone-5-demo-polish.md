# M5 · Demo Polish

[Danh sách milestone](README.md) · [Master specification](../master-specification.md) · [Source structure](../source-structure.md)

## Task

- [ ] **M5.1 — Offline readiness.** Cache app shell, model và WASM, lưu các cài đặt ứng dụng cục bộ và hiển thị trạng thái offline readiness. Kiểm tra mở lại app khi offline sau khi đã chuẩn bị assets, quét ở Market khi mất mạng và kết nối lại trước Cook.
- [ ] **M5.2 — Inference monitor.** Tạo panel có thể mở rộng, hiển thị nguồn inference thật, model availability, số lượt device/cloud, latency, detection FPS, canvas FPS, cache hits và trạng thái online/offline. Dùng số liệu đo thực tế.
- [ ] **M5.3 — Hoàn thiện demo.** Rà responsive, lỗi quyền camera, lỗi tải model và trạng thái mất mạng. Chuẩn bị kịch bản demo, cập nhật README và tài liệu kiến trúc.

## Tiêu chí hoàn thành

Demo được một lượt online và một lượt ngắt mạng giữa chừng. Camera và inventory tiếp tục hoạt động khi offline, Nano tạo gợi ý nếu model sẵn sàng, Cook chạy sau khi có mạng lại, và telemetry hiển thị đúng nguồn inference.
