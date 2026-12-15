SAKALIS NETLIFY v2.4 - DANG NHAP MOT LAN / NHO THIET BI
=======================================================

1) PHAN MAY CHU GOOGLE APPS SCRIPT (BAT BUOC)
  - Mo Apps Script dang dung cho SAKALIS.
  - Trong Code.gs: thay bang noi dung APPS_SCRIPT/Code.gs.
  - Ctrl+S -> Deploy -> Manage deployments -> Edit -> New version -> Deploy.
  - Giu nguyen URL /exec cu, khong can doi sheets-config.js.
  - Script Properties ADMIN_CODE/ADMIN_PASSWORD giu nguyen va KHONG dua vao client.
  - WEBSITE_ORIGIN duoc co dinh https://sakalis.netlify.app trong Code.gs.

2) PHAN WEB NETLIFY (BAT BUOC)
  - Giai nen SAKALIS_NETLIFY_UPLOAD_V2_4_NHO_DANG_NHAP.zip.
  - Upload folder chua index.html, admin.html, assets/ len Netlify.
  - KHONG upload Code.gs len Netlify (Code.gs chi o full source).
  - Sau khi deploy, mo https://sakalis.netlify.app/admin.html.
  - Dang nhap lai MOT LAN de cap phien ghi nho moi (old 6h token khong su dung).
  - Mo tab moi, reload, thoat trinh duyet va vao lai de thu.

THIET KE BAO MAT
  - Client chi luu token ngau nhien trong localStorage cua origin Netlify.
  - May chu luu ban bam token va han trong Script Properties.
  - Khong luu ADMIN_CODE hay ADMIN_PASSWORD trong web.
  - 365 ngay la han cho moi phien, tu gia han khi su dung gan het han.
  - Dang xuat thu hoi token, doi ADMIN_CODE/PASSWORD thu hoi tat ca phien cu.
  - Trinh duyet/ho so khac, an danh, hoac xoa du lieu site: can dang nhap lai.
  - Neu mang loi khi xac minh, token khong bi xoa; co nut 'Thu lai'.
  - KHONG xoa LocalStorage neu con bai tho nhap chua dong bo.
  - Neu dang xuat khong co mang, token duoc xoa cuc bo nhung server co the chua thu hoi.

BAN V2.4 GIU NGUYEN
  - Toan bo 2.604 bai tho trong snapshot, 10 SVG card, 3 font da chon.
  - Logic Google Sheets, danh sach tap tho, de xuat 10 bai/ngay, UI phong sang tac.
  - Netlify host static: khong can npm, Firebase CLI.

KIEM TRA
  - https://sakalis.netlify.app/assets/css/app.css phai la CSS.
  - https://sakalis.netlify.app/assets/js/admin.js phai la JavaScript.
  - Phai cap nhat BOTH Apps Script + Netlify; chi 1 phia se KHONG du de nho login.
  - Chua test duoc dang nhap tren tai khoan Apps Script that; su dung thiet bi that de xac nhan.
