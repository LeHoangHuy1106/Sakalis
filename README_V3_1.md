# Sakalis v3.1 - Van xuoi la tuy chon

## Deploy
1. Giai nen `SAKALIS_NETLIFY_V3_1_VAN_XUOI_TUY_CHON.zip`.
2. Keo thu muc chua `index.html` (hoac toan bo noi dung thu muc do) vao Netlify Deploys.
3. Kiem tra `https://sakalis.netlify.app/SAKALIS_READER_VERSION.txt` phai co `SAKALIS READER v3.1.0`.
4. Tai lai trang Phong sang tac va thu luu bai KHONG nhap van xuoi.

Khong can cap nhat Apps Script de luu bai tho khi van xuoi trong.
Neu muon luu/doi/xoa van xuoi cung len Google Sheets, phien ban backend phai co cot Q `prose` (Code.gs v2.7 tro len). `APPS_SCRIPT/Code.gs` la ban tham khao, KHONG phai buoc bat buoc trong patch nay.

## Fix
- Truong `prose` khong bat buoc khi luu bai.
- Khong gui `prose` khi khong co van xuoi va khong co van xuoi can xoa.
- Khi may chu da luu bai tho nhung chua luu van xuoi, hien dung trang thai va giu ban thao van xuoi theo ID bai vua tao; khong de bi luu trung.
- Khong sua noi dung tho, khong sua du lieu Google Sheets, khong can deploy lai APK.
