/* SAKALIS Sheets API — no passwords in public JS. */
(function(){'use strict';
 const endpoint=String(window.SAKALIS_SHEETS_API_URL||'').trim();
 function apiUrl(params){if(!endpoint)throw Error('Chưa cấu hình URL Apps Script trong sheets-config.js');const u=new URL(endpoint);Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,v));return u.href;}
 function list(){return new Promise((resolve,reject)=>{let cb='sakalisJsonp_'+Math.random().toString(36).slice(2)+Date.now();let tag=document.createElement('script'),timer;
   const done=(error,data)=>{clearTimeout(timer);delete window[cb];tag.remove();error?reject(error):resolve(data);};
   window[cb]=data=>data&&data.ok?done(null,data):done(Error(data&&data.error||'Không đọc được Google Sheets'));
   tag.onerror=()=>done(Error('Không kết nối được Google Apps Script'));timer=setTimeout(()=>done(Error('Google Sheets phản hồi quá chậm')),45000);
   tag.src=apiUrl({action:'list',callback:cb,t:Date.now()});document.head.appendChild(tag);
 });}
 function post(payload){return new Promise((resolve,reject)=>{if(!endpoint)return reject(Error('Chưa cấu hình URL Apps Script'));let iframe=document.createElement('iframe'),form=document.createElement('form');const nonce=Math.random().toString(36).slice(2)+Date.now(),target='sakalis-frame-'+nonce;let timer;
   iframe.name=target;iframe.hidden=true;iframe.style.display='none';form.method='POST';form.action=endpoint;form.target=target;form.style.display='none';
   const field=document.createElement('input');field.type='hidden';field.name='payload';field.value=JSON.stringify({...payload,nonce});form.appendChild(field);
   const cleanup=()=>{clearTimeout(timer);window.removeEventListener('message',listener);setTimeout(()=>{iframe.remove();form.remove();},100);};
   const listener=e=>{const d=e.data;if(!d||d.type!=='SAKALIS_SHEETS_REPLY'||d.nonce!==nonce)return;cleanup();d.result&&d.result.ok?resolve(d.result):reject(Error(d.result&&d.result.error||'Máy chủ từ chối yêu cầu'));};
   window.addEventListener('message',listener);document.body.appendChild(iframe);document.body.appendChild(form);
   timer=setTimeout(()=>{cleanup();reject(Error('Chưa nhận được xác nhận. Nếu mới chuyển sang Netlify, hãy cập nhật WEBSITE_ORIGIN trong Apps Script thành tên miền Netlify. Kiểm tra Google Sheets trước khi thử lại để tránh ghi trùng.'));},45000);
   form.submit();
 });}
 window.SakalisSheets={configured:()=>Boolean(endpoint),list,post};
})();
