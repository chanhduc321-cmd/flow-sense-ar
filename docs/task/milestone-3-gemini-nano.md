# M3 · Gemini Nano on-device

[Danh sách milestone](README.md) · [Master specification](../master-specification.md) · [Source structure](../source-structure.md)

## Task

- [x] **M3.1 — Khởi tạo Nano.** Kiểm tra API trong Firebase SDK đã cài và tài liệu chính thức. Cấu hình Firebase và App Check. Khởi tạo Nano sau thao tác người dùng, hiển thị trạng thái model và tiến độ tải nếu SDK cung cấp.
- [x] **M3.2 — Viết `adaptMenuLocally`.** Dùng `ONLY_ON_DEVICE`, truyền meal plan, inventory đã xác nhận, nguyên liệu thiếu và sở thích. Xác thực JSON đầu ra gồm món gợi ý, phương án thay thế, nguyên liệu thiếu và giải thích ngắn. Dùng một meal plan mẫu để kiểm thử trước khi Cloud PLAN có ở M4.
- [x] **M3.3 — Điều phối inference.** Chỉ chạy khi người dùng yêu cầu và inventory chuẩn hóa đã thay đổi. Debounce, dùng cache cho request tương đương, chặn request trùng đang chạy và bỏ kết quả cũ nếu inventory đổi trong lúc suy luận.
- [x] **M3.4 — Màn hình Adapt và test offline.** Hiển thị nguồn inference thực tế, cho chấp nhận và lưu gợi ý, báo rõ khi Nano không khả dụng. Nếu dùng `?mockNano=1` để phát triển UI, gắn nhãn `SIMULATED` và loại lượt mock khỏi telemetry.

## Tiêu chí hoàn thành

Trên desktop Chrome, chuẩn bị model và assets, ngắt mạng, thay đổi inventory và nhận gợi ý mới từ Nano thật. Kiểm tra riêng trường hợp Nano không khả dụng.
