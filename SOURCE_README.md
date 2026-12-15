# Sakalis v2.6 — Chuyển thể 59 bài thơ năm 2026 thành văn xuôi

**Hướng dẫn triển khai:** Giải nén gói `SAKALIS_NETLIFY_UPLOAD_V2_6_VAN_XUOI_2026.zip` và thả toàn bộ thư mục chứa `index.html` vào site Netlify đang dùng. Không cần cập nhật Google Apps Script hay Script Properties.

**Tác phẩm:** `NETLIFY_UPLOAD/assets/data/van-xuoi-2026.json` có 59 bản chuyển thể ~500 từ, gắn với các bài #2659–#2717, chỉ được hiển thị ở trang đọc nếu khớp ID, tên bài và năm 2026. Thơ gốc xuất hiện trước, phần văn xuôi ở sau; nút điều hướng hai chiều giúp đọc liền mạch. `#2717` được thêm vào bản JSON đọc ngoại tuyến từ dữ liệu Sheets ngày 15-12-2026.

**Bảo toàn dữ liệu và quyền riêng tư:** Không có thay đổi về API Google Sheets, cơ chế đăng nhập hay nội dung thơ gốc trước 2026. Bản JS được kiểm tra cú pháp; 59/59 bản chuyển thể được kiểm chứng tên bài, ngày sáng tác, độ dài. Chưa tự deploy lên Netlify.

**Nguồn cập nhật:** Google Sheets vẫn là nguồn dữ liệu chính, JSON đi kèm chỉ làm bản dự phòng. Khi bài thơ được sửa đổi về sau, nên rà soát cập nhật bản chuyển thể tương ứng; bản này không tự tạo văn xuôi cho thơ mới.

## Sakalis v2.7
Xem README_V2_7_HAI_COT_TTS_BIEN_TAP.txt.


## V2.8 – Fix khung thơ chỉ hiện hai dòng

- **Reader:** Toàn bài thơ được hiển thị liên tục, cuộn toàn trang thay vì cuộn mini trong khung thơ.
- **Desktop 2026:** Giữ hai cột thơ/văn xuôi, cùng theo chiều dài tự nhiên.
- **Mobile:** Giữ hai tab; chuyển tab trở lại đầu trang đọc.
- **Data/API/TTS:** Không sửa cấu trúc Sheets hay Apps Script; thơ gốc nguyên trạng.
