# FlowSense AR

FlowSense AR là ứng dụng web giúp bạn lên thực đơn dựa trên nguyên liệu thực sự có sẵn. Bạn bắt đầu với một danh sách mua sắm, dùng camera để ghi nhận nguyên liệu, rồi điều chỉnh món ăn và lên kế hoạch nấu.

> **Bản hiện tại đang ở Milestone 1.** Bạn có thể mở và tắt camera tại `/scan`. Camera preview đã được thử trên điện thoại qua ngrok. Nhận diện nguyên liệu, khung AR, kho nguyên liệu và các tính năng Gemini đang nằm trong lộ trình.

## Luồng sử dụng dự kiến

| Bước | Bạn có thể làm gì |
| --- | --- |
| **Plan** | Nh?p ngu?i an v� t�y ch?n. Gemini Cloud t?o th?c don v� danh s�ch mua s?m. |
| **Sense** | Lia camera qua nguy�n li?u. MediaPipe nh?n di?n realtime, hi?n th? AR v� thu th?p inventory. |
| **Adapt** | Gemini Nano so s�nh inventory th?c t? v?i plan � g?i � thay th?, offline OK. |


## Chạy thử camera

Cần Node.js **20.9 trở lên** và npm. Dùng Chrome trên máy tính để thử trước.

```sh
npm install
npm run dev
```

Mở [trang camera](http://localhost:3000/scan), bấm **Start camera** và cấp quyền cho trình duyệt. Bấm **Stop camera** để dừng. Camera preview chạy ngay sau khi cài dependencies.

### Thử trên điện thoại qua ngrok

1. Tạo tunnel HTTPS trỏ vào cổng `3000` của máy chạy ứng dụng.
2. Thêm `flowsense_DEV_TUNNEL_HOST` vào `.env.local`. Giá trị chỉ gồm hostname của tunnel, ví dụ `abc123.ngrok-free.app`.
3. Khởi động lại `npm run dev`, rồi mở đường dẫn `/scan` trên URL HTTPS của tunnel và cấp quyền camera.

### Chuẩn bị cho bước nhận diện

```sh
npm run setup:vision
```

Lệnh này tải model EfficientDet-Lite0 và chép WASM từ phiên bản MediaPipe đã cài vào `public/mediapipe/`. Cần kết nối mạng khi tải model lần đầu. Ở các milestone Gemini, dùng [`.env.example`](.env.example) làm mẫu cho cấu hình Firebase trong `.env.local`.

## Tiến độ triển khai

| Milestone | Phạm vi | Trạng thái |
| --- | --- | --- |
| **M1** | Camera, nhận diện và AR HUD | Camera preview đã có. Bước kế tiếp là **M1.1**, chuẩn bị model và WASM rồi xác nhận Chrome tải được assets. Sau đó đến detector, tracker và canvas HUD. |
| **M2** | Thu thập nguyên liệu, xác nhận số lượng và lưu qua lần tải lại | Chưa bắt đầu |
| **M3** | Gemini Nano và kiểm chứng gợi ý thực đơn khi offline | Chưa bắt đầu |
| **M4** | Gemini Cloud cho bước Plan và Cook | Chưa bắt đầu |
| **M5** | Hoàn thiện giao diện, số liệu đo thực tế và demo online/offline | Chưa bắt đầu |

## Phát triển

Nền tảng hiện tại là Next.js App Router, TypeScript và Tailwind CSS. Các milestone tiếp theo dùng MediaPipe Tasks Vision cho nhận diện, IndexedDB để lưu dữ liệu trên thiết bị và Firebase AI Logic cho Gemini.

```sh
npm run typecheck
npm run lint
npm run build
```

- [Đặc tả sản phẩm và tiêu chí nghiệm thu](docs/master-specification.md)
- [Checklist triển khai theo milestone](docs/task/README.md)
- [Cấu trúc mã nguồn](docs/source-structure.md)
