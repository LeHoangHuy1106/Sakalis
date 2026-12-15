# SAKALIS v3.2.0 - FIX LUU THO KHI VAN XUOI TRONG

DUNG BAN NETLIFY: Giai nen SAKALIS_NETLIFY_V3_2_VAN_XUOI_TUY_CHON.zip, tai thu muc co index.html len Netlify.
DUNG FULL SOURCE: Co thu muc NETLIFY_UPLOAD va APPS_SCRIPT/Code.gs tham khao.

DA SUA:
- Tho chi can ten + noi dung. Van xuoi KHONG bat buoc.
- Khong yeu cau API luu cot prose neu van xuoi de trong HOAC nguoi dung khong sua van xuoi co san.
- Khi chinh sua van xuoi, luu vao cot Q neu backend ho tro. Neu backend cu khong ho tro, giu van xuoi trong nhap va khong bao sai rang bai tho chua luu.
- Doi ten JS admin thanh admin-studio-v3.2.js de tranh cache cua v2.7/v3.0.
- Khong xoa localStorage, ban nhap, du lieu tho, tai khoan va phien dang nhap.

XAC NHAN:
1. Mo https://sakalis.netlify.app/SAKALIS_READER_VERSION.txt => v3.2.0.
2. Mo https://sakalis.netlify.app/admin.html bang tab moi. View Source phai co admin-studio-v3.2.js.
3. Tho moi chi nhap title + content, bo trong van xuoi, nhan Hoan thanh & dong bo.
4. Neu truoc day da hien toast 'May chu chua luu van xuoi', hay KIEM TRA bai trong Sheets truoc khi luu lai; API cu co the da luu bai tho roi.

Khong can sua Code.gs khi VAN XUOI TRONG. Neu muon dong bo van xuoi co noi dung, APPS_SCRIPT/Code.gs v3.1 can trien khai nhu phien ban moi cua deployment hien tai.
