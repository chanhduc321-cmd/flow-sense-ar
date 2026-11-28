# M2 · Visual Inventory

[Danh sách milestone](README.md) · [Master specification](../master-specification.md) · [Source structure](../source-structure.md)

## Task

- [x] **M2.1 — Inventory store.** Tạo `IngredientMemory` và dùng canonical ingredient ID để gộp nguyên liệu. Track ID chỉ có ý nghĩa trong phiên quét.
- [x] **M2.2 — Sweep-to-collect.** Thu thập khi track ổn định vào trạng thái `detected` (chờ xác nhận) để tránh detect sai làm hỏng dữ liệu, giữ nguyên liệu khi khuất khỏi camera và nối trạng thái `COLLECTED` với inventory. Quét lại cùng loại nguyên liệu không tự tăng số lượng.
- [x] **M2.3 — Inventory tray & Checklist.** Hiển thị rõ món **Còn thiếu** (khi có Plan) và món **Đã thu thập**; hỗ trợ nút **Focus Scan** (1 frame) hoặc nhập thủ công cho món model bỏ sót. Hỗ trợ xác nhận (`confirmed`), sửa số lượng/đơn vị, xóa, undo và reset.
- [x] **M2.4 — IndexedDB.** Lưu inventory và khôi phục khi reload hoặc quay lại `/scan`.

## Tiêu chí hoàn thành

Quét nhiều nguyên liệu, lia camera đi, quét lại rồi reload. Danh sách vẫn đủ và số lượng đã xác nhận không bị cộng trùng.
