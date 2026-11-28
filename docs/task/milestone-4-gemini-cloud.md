# M4 · Gemini Cloud — PLAN & COOK

[Danh sách milestone](README.md) · [Master specification](../master-specification.md) · [Source structure](../source-structure.md)

## Task

- [ ] **M4.1 — PLAN.** Tạo form số người, ngân sách, thời gian và sở thích. Dùng `generateInitialPlan` với `ONLY_IN_CLOUD` để sinh menu, recipe, định lượng và shopping checklist. Xác thực kết quả và lưu plan gốc trước khi vào `/scan`.
- [ ] **M4.2 — Nối PLAN → MARKET → ADAPT.** Dùng plan gốc để hiển thị `MATCHED`, `EXTRA` và tiến độ mua hàng. Nút **Finish Shopping** chuyển sang Adapt với plan và inventory của phiên hiện tại.
- [ ] **M4.3 — COOK.** Dùng `generateFinalCookingPlan` với `ONLY_IN_CLOUD`, truyền plan gốc, inventory đã xác nhận và adaptation đã chấp nhận. Sinh menu cuối, khẩu phần, nguyên liệu bổ sung, quan hệ phụ thuộc giữa các bước và timeline nấu. Xác thực và lưu cooking plan. Khi offline, hiển thị trạng thái chờ mạng cho thao tác cloud.

## Tiêu chí hoàn thành

Chạy trọn **PLAN → MARKET → ADAPT → COOK**. Cooking plan phản ánh thay đổi đã chấp nhận ở Adapt và UI hiển thị đúng nguồn inference.
