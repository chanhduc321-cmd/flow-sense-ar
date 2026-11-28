# M1 · Camera & AR HUD

[Danh sách milestone](README.md) · [Master specification](../master-specification.md) · [Source structure](../source-structure.md)

## Task

- [x] **M1.0 — Camera preview.** Mở và tắt camera tại `/scan`. Đã xác nhận preview chạy trên điện thoại qua ngrok.
- [x] **M1.1 — Chuẩn bị model và WASM.** Chạy `npm run setup:vision` và kiểm tra trình duyệt tải được EfficientDet-Lite0 cùng WASM từ `/mediapipe/`.
- [x] **M1.2 — Viết detector.** Tạo `FoodDetector` và MediaPipe adapter. Chạy ở chế độ `VIDEO`, đặt ngưỡng `0.45`, tối đa `8` kết quả. Lọc nhãn thực phẩm và hiển thị các nhãn được hỗ trợ.
- [x] **M1.3 — Viết tracker.** Ghép box bằng IoU `0.35`, giữ track khi mất tín hiệu tối đa `300 ms`, khóa sau khoảng `750 ms` ổn định. Tách nhịp detect khỏi nhịp vẽ.
- [x] **M1.4 — Vẽ AR HUD.** Map tọa độ video lên canvas theo `object-fit`, resize và mirror. Vẽ bằng `requestAnimationFrame`, làm mượt box bằng LERP `0.25` và chuyển động nhẹ cho nhãn, số kcal. Hiển thị kcal **ước tính theo khẩu phần chuẩn**. Chuẩn bị `SCANNING`, `MATCHED`, `EXTRA` và `COLLECTED` để nối với inventory ở M2 và meal plan ở M4.

## Tiêu chí hoàn thành

Desktop Chrome nhận diện được nhiều thực phẩm hỗ trợ cùng lúc. Box bám ổn định khi lia camera, và overlay khớp với hình ảnh trên điện thoại qua HTTPS.
