# Cấu trúc dữ liệu ProjectHanzi (GitHub & Google Drive)

Toàn bộ dữ liệu bài học và từ vựng nằm trong thư mục `public/data/`:

- `manifest.json`: Danh mục toàn bộ bài học (Bài 1–5 đang hoạt động, Bài 6–15 chờ kích hoạt).
- `vocabulary.json`: Bảng từ vựng đầy đủ 432 từ của giáo trình *Luyện nói tiếng Trung Quốc cấp tốc — Tập 1*.
- `vocabulary-source.csv`: Bản sao CSV gốc để lưu trữ và đối chiếu trên Google Drive.
- `lessons/lesson-01.json` ... `lessons/lesson-05.json`: Ngân hàng câu hỏi độc lập cho từng bài (tối đa 20 câu/bài).

## Cách thêm bài mới (ví dụ Bài 6)

1. Tạo file `public/data/lessons/lesson-06.json` (có thể tải mẫu JSON trực tiếp từ mục **Mở rộng** trên website).
2. Mở `public/data/manifest.json`, đổi `"status": "planned"` của Bài 6 thành `"status": "ready"` và cập nhật `"questionCount"`.
3. Chạy lệnh kiểm tra tự động để bảo đảm mọi từ trong câu đều thuộc Bảng từ vựng và tổng số câu ≤ 20, đồng thời tạo file âm thanh MP3 tiếng Trung chuẩn cho bài mới:
   ```bash
   node scripts/validate-data.mjs
   node scripts/generate-audio.mjs
   ```
4. Đẩy lên GitHub (`https://github.com/The-1490/ProjectHanzi.git`) hoặc lưu bản sao vào thư mục Google Drive của dự án.

## Nâng cấp lưu trữ tiến độ người dùng sau này

Thay thế `SessionOnlyProgressAdapter` trong `src/services/progressAdapter.ts` bằng adapter kết nối Firebase, Supabase hoặc API riêng mà không cần chỉnh sửa giao diện.
