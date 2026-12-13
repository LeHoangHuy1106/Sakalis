# SAKALIS Reader — Web v1.6.0

**Web tĩnh**: Triển khai trực tiếp trên Netlify hoặc chạy local với `RUN_WINDOWS.bat`.
Xem `README_WEB.txt` để mở nhanh.

- 2.604 tác phẩm hoàn thành, 1.786 có nội dung, còn lại ghi rõ tình trạng.
- Gợi ý 10 bài mỗi ngày, Top 100 lượt xem (lượt xem cục bộ).
- Voice đọc tiếng Việt qua Web Speech API, bật/tắt tự động đọc bài sau.
- Cài đặt âm lượng Voice / tốc độ / âm lượng nhạc nền trong cùng giao diện.
- Tủ sách, tìm kiếm, dấu trang, trang đọc, giao diện cho điện thoại và desktop.

---

# Sakalis Reader v1.6.0 (Android + offline web)

- Am thanh gom 3 thanh truot: am luong Voice, toc do doc, am luong nhac nen.
- Checkbox tu dong doc bai ke tiep (mac dinh bat).
- Top luot xem: luot mo bai tho tren thiet bi, tu dong chuyen bai Voice khong tinh view.
- Goi y 10 bai co noi dung moi ngay, doi theo ngay dia phuong.
- Thong ke luu cuc bo, khong dong bo giua cac may.
- APK v1.6 cai song song v1.5 do khong co khoa ky ban truoc, khong can go ban cu.
- Gioi han am luong: thanh Voice 100% la muc phat toi da do engine TTS cung cap; muon to hon can tang Media cua thiet bi.

---

# SAKALIS Reader v1.2.1 — Bản mở đúng phiên bản

**Lỗi được xử lý:** Windows có thể vẫn chạy web v1.1 ở `http://127.0.0.1:5512`; lệnh chạy v1.2 trước đây không kiểm tra cổng, nên trình duyệt mở lại bản cũ. v1.2.1 KHÔNG dùng cổng 5500 và sẽ hiển thị rõ phiên bản.

## Chạy lần đầu trên Windows

1. Giải nén ZIP vào thư mục RIÊNG (không giải nén đè vào bản cũ).
2. Nhấp `RUN_WINDOWS.bat` trong thư mục mới.
3. Ứng dụng tự chọn cổng từ **5512 đến 5539**, và mở **trang THỐNG KÊ** để kiểm tra cập nhật. URL thường là `http://127.0.0.1:5512/?view=stats`.
4. Nhìn nhãn **v1.2.1** ở góc trên và dòng **READER v1.2.1** dưới logo. Nếu vẫn thấy `localhost:5500` thì đó là bản cũ.

**Không cần xóa dữ liệu cũ**. Cổng 5512 là một origin riêng, tránh cả service worker/cache của cổng 5500. Dấu trang của bản cũ lưu theo origin nên không tự chuyển qua cổng mới. Khi deploy lên cùng domain, dữ liệu localStorage trên domain được giữ.

## Các chỗ có thay đổi
- **Thống kê theo năm:** URL `?view=stats`, biểu đồ từ năm BẮT ĐẦU sáng tác.
- **Đọc cuộn:** bấm một bài thơ; trang đọc là giấy DỌC và CUỘN, không còn chia trái/phải.
- **Nhạc nền:** nút nốt nhạc trên thanh trên cùng. Nhấn để phát nhạc MP3 được đóng gói.
- **Tủ sách:** `?view=books`, mỗi tập thơ là một quyển sách.
- **Nguồn dữ liệu:** `assets/data/sakalis.json`, không sử dụng Google Sheets.

---

# SAKALIS READER — Tủ sách thơ & ứng dụng đọc thơ

Bản thiết kế lại hoàn toàn cho SAKALIS theo hướng **máy đọc sách điện tử**. Web app tĩnh (HTML + CSS + JavaScript), chạy độc lập, không cần backend, không yêu cầu đăng nhập, không kết nối Google Sheets.

## Mở và chạy

### Windows
1. Giải nén toàn bộ ZIP.
2. Chạy `RUN_WINDOWS.bat`.
3. Trình duyệt mở `http://127.0.0.1:5512/`. Nếu không tự mở, nhập địa chỉ trên.

Cần có Python 3 (lệnh `py` hoặc `python`). Nếu máy không có Python, có thể chạy với Node.js bằng `npx http-server -p 5500` (nếu gói http-server đã được cài), hoặc dùng VS Code Live Server.

### macOS / Linux

```sh
cd thu_muc_da_giai_nen
./RUN_MAC_LINUX.sh
# hoặc: python3 run_local.py
```

Mở http://127.0.0.1:5512/.

**Không mở `index.html` qua `file://`**: trình duyệt thường chặn `fetch` đọc file JSON cục bộ. Chạy server nội bộ như hướng dẫn ở trên.

### Deploy Netlify

Upload **tất cả file và thư mục bên trong ZIP** ở root site sao cho `index.html`, `_redirects` và `assets/` cùng cấp. Không cần environment variables, API keys hay backend. File `_redirects` hỗ trợ các đường dẫn thân thiện. Đây là bản thay thế cho giao diện đọc cũ, không dùng các script CSV/Apps Script cũ.

## Dữ liệu nội bộ

Nguồn duy nhất: **`assets/data/sakalis.json`**, được sao chép nguyên vẹn từ `SAKALIS_HOAN_THANH_KEM_NOI_DUNG.json` do SAKALIS chốt.

- 2.604 bài xác nhận hoàn thành.
- 1.820 bài có ghi nhận bản lưu, trong đó **1.786 bài có nội dung đã trích xuất**.
- 784 bài đã thất lạc bản viết tay. Những bài này vẫn ở thư viện với `content: null`.
- 34 bài có nguồn ghi nhận nhưng chưa trích chắc chắn nội dung, cũng được hiển thị minh bạch, không ghép nội dung khác.
- Bảo toàn ID gốc, tiêu đề, tập, ngày/giờ sáng tác, file và vị trí nguồn, ghi chú, nội dung thơ và dấu xuống dòng.

Để cập nhật kho thơ, thay **toàn bộ** `assets/data/sakalis.json` bằng JSON cùng cấu trúc (`{ "poems": [...] }`). Service worker hoạt động theo cách **ưu tiên bản dữ liệu mới từ mạng** và chỉ dùng cache khi offline. Bài từ nguồn thất lạc không có nội dung sẽ không được tạo lại.

## Tủ sách mới (v1.1)

- **Tủ sách (`?view=books`):** mỗi tên tập thơ thật trong JSON là một quyển sách có bìa và gáy riêng, hiện đủ các tập; tìm theo tên tập, sắp xếp và xem thêm. Không tạo tên tập mới cho bài chưa phân nhóm.
- **Mục lục quyển sách (`?view=collection&collection=...`):** bấm một quyển để xem bìa lớn, khoảng năm sáng tác và toàn bộ bài thuộc tập, rồi mở từng trang để đọc.
- **Tác phẩm chưa xếp tập:** tách riêng dưới nhãn kho bản thảo, không gộp thành một tập thơ giả.
- **Biểu tượng bài thơ:** mỗi bài trong danh sách là một tờ giấy, không phải một quyển sách; chỉ tập thơ mới hiển thị như sách.
- Không đổi nguồn JSON, dấu trang hay dữ liệu người đọc.

## Tính năng mới (v1.2)

- **Thống kê năm sáng tác** (`?view=stats`): số bài theo từng năm **căn cứ ngày bắt đầu**, phân màu có nội dung / mất bản gốc / chưa trích chắc chắn. Chạm một năm để xem các bài năm đó.
- **Trang giấy dọc cuộn liên tục**: bỏ kiểu trang ngang, phân trang trái/phải. Tờ giấy có khổ dọc, chiều cao theo bài thơ, cuộn trong phòng đọc, thanh đọc theo tỷ lệ cuộn; mũi tên trái/phải hoặc hai nút cuối bài để chuyển sang **bài khác**.
- **Nhạc nền**: tích hợp nguyên bản MP3 do người dùng cung cấp tại `assets/audio/sakalis-background.mp3`; bật/tắt tại thanh trên, chỉnh âm lượng trong Cài đặt, phát lặp. Trình duyệt yêu cầu **người đọc bấm phát** lần đầu (không phát tự động).
- Toàn bộ thơ vẫn đọc trực tiếp từ `assets/data/sakalis.json`; không sử dụng Google Sheets.

## Chức năng chính

- **Phòng đọc:** một tờ giấy dọc, cuộn liên tục trên máy tính và điện thoại; ← / → chuyển **bài**, không chia trang ngang.
- **Thư viện:** tìm kiếm tên bài, tập thơ, năm hoặc *nội dung thơ* (không dấu), lọc nội dung còn lưu / bản thảo thất lạc / chưa trích; sắp xếp theo thời gian hoặc tên.
- **Theo tập:** gom các tập thơ cùng tên khi khác chữ hoa/thường, không tự đoán tên tập nếu dữ liệu gốc thiếu.
- **Đánh dấu:** lưu yêu thích, danh sách gần đây, đánh dấu đã đọc, nhớ bài và trang đang xem — tất cả lưu vào `localStorage` của thiết bị.
- **Cá nhân hóa:** nền trắng/ngà/tối, cỡ chữ, giãn dòng, serif/sans-serif, chế độ cuộn dọc, chế độ tập trung.
- **Phòng viết:** bản nháp cá nhân cục bộ, tự lưu trên trình duyệt và xuất TXT. Không có đồng bộ / tài khoản / upload.
- **PWA:** có manifest và service worker giúp cài app và đọc offline sau khi tải ứng dụng lần đầu qua HTTPS hoặc localhost.
- **Đường dẫn bài thơ:** có thể chia sẻ URL dạng `?poem=2716`. Các đường dẫn `.html` cũ được hỗ trợ ở mức chuyển vào ứng dụng mới.

## Cấu trúc

```
index.html                       # Ứng dụng chính
assets/css/app.css              # Giao diện responsive e-reader
assets/js/app.js                # Data adapter + tủ sách + thống kê + đọc cuộn + nhạc nền
assets/data/sakalis.json        # Cơ sở dữ liệu tĩnh nội bộ
(font đọc sách dùng Georgia/Noto Serif có sẵn trên thiết bị)
assets/images/                  # Họa tiết giấy + icon
assets/audio/sakalis-background.mp3  # Nhạc nền do người dùng cung cấp
service-worker.js              # Offline cache, network-first
manifest.webmanifest           # PWA
RUN_WINDOWS.bat / RUN_MAC_LINUX.sh
_redirects
```

## Lưu ý

- Bản JSON đã chốt *chỉ chứa bài hoàn thành*. App không bao gồm các bài được đánh dấu chưa hoàn thành.
- Cờ `content: null` khác nhau theo `storage` và `content_status`; UI phân biệt rõ **thất lạc** với **còn nguồn nhưng chưa trích**.
- Dấu trang, trang đang đọc và bản nháp chỉ lưu trên từng trình duyệt, không đồng bộ giữa thiết bị.
- Để chạy lâu dài trên domain riêng, nên deploy qua HTTPS (Netlify mặc định cung cấp HTTPS).
