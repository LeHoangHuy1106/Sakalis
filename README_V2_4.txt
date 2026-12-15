SAKALIS v2.4 - GHI NHO DANG NHAP TREN THIET BI (NETLIFY)

Cai dat (PHAI cap nhat CA HAI noi):
1. Mo Google Apps Script dang su dung -> dan TOAN BO APPS_SCRIPT/Code.gs.
   Save -> Deploy -> Manage deployments -> Edit -> New version -> Deploy.
   Giu nguyen deployment URL /exec dang duoc website su dung.
   Script Properties: ADMIN_CODE va ADMIN_PASSWORD giu nguyen; website origin
   duoc co dinh https://sakalis.netlify.app trong Code.gs.
2. Deploy NOI DUNG THU MUC NETLIFY_UPLOAD len Netlify (khong upload folder cha).
3. Mo https://sakalis.netlify.app/admin.html va dang nhap MOT LAN nua.
   Tu nhung lan sau, browser profile do tu mo phien khong can nhap lai.

Quy tac:
- Chi luu token ngau nhien tren localStorage cua trinh duyet, KHONG luu mat khau.
- Apps Script luu ban bam SHA-256 cua token trong Script Properties (khong luu token goc).
- Phien ton tai toi da 365 ngay va duoc gia han khi quay lai gan ngay het han.
- Dang xuat: xoa token trinh duyet va thu hoi phien tren may chu neu co mang.
- Doi ADMIN_CODE/ADMIN_PASSWORD: tat ca thiet bi cu tu mat quyen.
- Dung tab an danh / trinh duyet khac / xoa site data thi phai dang nhap lai.
- KHONG xoa site data/LocalStorage tren may cu neu con ban nhap chua dong bo.
- Doi version Apps Script ma KHONG deploy New version thi API cu van chi han 6 gio.

Khong thay doi cac tep tho, Google Sheets data, logic viet nhap, font hay UI card.
