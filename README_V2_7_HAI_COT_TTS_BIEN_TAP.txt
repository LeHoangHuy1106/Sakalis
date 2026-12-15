SAKALIS 2.7 — HAI CỘT THƠ / VĂN XUÔI, TTS RIÊNG, SOẠN VĂN XUÔI
=================================================================
Netlify:
  Kéo và thả toàn bộ thư mục NETLIFY_UPLOAD lên Netlify. index.html nằm ở gốc.
  Trên desktop bài có văn xuôi sẽ hiển thị 2 trang song song, mỗi trang cuộn độc lập.
  Trên điện thoại chọn tab Thơ gốc / Văn xuôi; không ép hai cột chật.
  Nút Nghe bài thơ và Nghe văn xuôi đọc 2 nguồn tách biệt, không nối hai văn bản.
  TTS trên WebView Android vẫn cần ứng dụng tích hợp bridge SakalisTTS để có giọng native.

QUAN TRỌNG - lưu văn xuôi vào Google Sheets:
  1. Trong Apps Script đang dùng, mở Code.gs.
  2. Sao lưu bản trước, thay mã bằng thư mục APPS_SCRIPT/Code.gs của bản FULL SOURCE.
  3. Deploy > Manage deployments > Edit > New version > Deploy. Giữ nguyên URL /exec.
  4. Sau khi có quyền ghi, Code.gs tự thêm nhãn 'prose' tại ô Q1 của tab Database_sakalis;
     giữ nguyên A:P và tất cả nội dung thơ. Nếu Q1 đang chứa dữ liệu không phải 'prose',
     hệ thống từ chối để tránh ghi đè.
  5. Các bản chuyển thể 2026 đang có sẵn trong JSON và được tự đưa vào form biên tập;
     khi bấm Hoàn thành & đồng bộ, văn xuôi mới được ghi vào cột Q.
  6. Không cần cập nhật khóa/mã quản trị. API không chứa mật khẩu trong frontend.

Thứ tự triển khai khuyến nghị: APPS_SCRIPT Code.gs v2.7 TRƯỚC, rồi Netlify v2.7.
Nếu chỉ deploy Netlify mà chưa cập nhật Apps Script, giao diện đọc vẫn hoạt động,
nhưng lưu văn xuôi sẽ từ chối xác minh và giữ bản nháp trên thiết bị.
Nếu bài thơ không có văn xuôi, nó vẫn mở 1 trang như cũ.
