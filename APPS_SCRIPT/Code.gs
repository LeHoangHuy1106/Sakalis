/* SAKALIS Sheets API v3.2.1 — remember trusted browsers; public reads, protected writes.
 * Set Script Properties: ADMIN_CODE, ADMIN_PASSWORD.
 * Netlify origin is fixed below, outside credentials.
 * Never include admin credentials in website source. */
const DB_ID = '1qmnaBC_ecwh7-9x4ENtqq68qBp0BnDDpSoODeQu8Fbw';
const TAB = 'Database_sakalis';
const HEADERS = ['id','source_id','title','collection','started_at','ended_at','storage','source_file','source_paragraph','content','content_status','source_range','note','restoration_2018','deletedAt','updatedAt','prose'];
const SESSION_SEC = 365 * 24 * 60 * 60; // 365 days; renew when active near expiry.
const SESSION_PREFIX = 'sakalis_device_v1_';
const SESSION_RENEW_WINDOW_MS = 60 * 24 * 60 * 60 * 1000;
const MAX_TRUSTED_BROWSERS = 25;
const WEBSITE_ORIGIN = 'https://sakalis.netlify.app';
function sheet_(){const sh=SpreadsheetApp.openById(DB_ID).getSheetByName(TAB);if(!sh)throw Error('Không tìm thấy tab '+TAB);return sh;}
function ensureProseColumn_(sh){
  if(sh.getMaxColumns()<17)sh.insertColumnsAfter(sh.getMaxColumns(),17-sh.getMaxColumns());
  const header=String(sh.getRange(1,17).getValue()||'').trim();
  if(header && header!=='prose')throw Error('Cột Q đang chứa dữ liệu khác; không thể ghi văn xuôi.');
  if(!header)sh.getRange(1,17).setValue('prose');
}
function properties_(){return PropertiesService.getScriptProperties();}
function json_(v,callback){
  const body=JSON.stringify(v);
  if(callback && /^sakalisJsonp_[a-zA-Z0-9_]{1,90}$/.test(callback))return ContentService.createTextOutput(callback+'('+body+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
function serialize_(v){return v instanceof Date?Utilities.formatDate(v,'Asia/Ho_Chi_Minh',"yyyy-MM-dd'T'HH:mm"):v==null?'':String(v);}
function poem_(row){const p={};HEADERS.forEach((k,i)=>{p[k]=serialize_(row[i]);});p.id=Number(p.id);p.source_id=p.source_id===''?null:Number(p.source_id);p.source_paragraph=p.source_paragraph===''?null:Number(p.source_paragraph);for(const k of ['collection','started_at','ended_at','source_file','content_status','note','storage','deletedAt','updatedAt'])if(p[k]==='')p[k]=null;
  if(!p.content)p.content=null;
  for(const k of ['source_range','restoration_2018']){try{if(p[k])p[k]=JSON.parse(p[k]);else p[k]=null;}catch{ /* preserve original text */ }}
  return p;}
function all_(){const sh=sheet_(),n=sh.getLastRow();if(n<=1)return [];return sh.getRange(2,1,n-1,Math.min(HEADERS.length,sh.getMaxColumns())).getValues().filter(r=>Number(r[0])>0).map(poem_);}
function doGet(e){try{const a=(e&&e.parameter)||{};if(a.action==='ping')return json_({ok:true,service:'SAKALIS Sheets',version:'3.2.1',timestamp:new Date().toISOString()},a.callback);
  if(a.action==='list'||!a.action)return json_({ok:true,poems:all_(),serverTime:new Date().toISOString()},a.callback);
  return json_({ok:false,error:'Unknown action'},a.callback);
}catch(err){return json_({ok:false,error:String(err.message||err)},e&&e.parameter&&e.parameter.callback);}}
function hash_(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(s),Utilities.Charset.UTF_8).map(x=>('0'+(x&255).toString(16)).slice(-2)).join('');}
function expected_(a,b){
 // Equal-length SHA-256 digests; avoid short-circuiting byte comparisons.
 if(a.length!==b.length)return false;
 let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=a.charCodeAt(i)^b.charCodeAt(i);
 return mismatch===0;
}
function sessionKey_(t){return SESSION_PREFIX+hash_(t).slice(0,48);}
function authVersion_(code,password){return hash_(String(code)+'\u0000'+String(password));}
function pruneSessions_(props,authVersion){
 const now=Date.now(),all=props.getProperties(),valid=[];
 for(const key of Object.keys(all)){
  if(!key.startsWith(SESSION_PREFIX))continue;
  let r;try{r=JSON.parse(all[key]);}catch{}
  if(!r||!Number.isFinite(Number(r.expiresAt))||Number(r.expiresAt)<=now||r.authVersion!==authVersion){
   props.deleteProperty(key);continue;
  }
  valid.push({key,createdAt:Number(r.createdAt)||0});
 }
 valid.sort((a,b)=>a.createdAt-b.createdAt);
 while(valid.length>=MAX_TRUSTED_BROWSERS){props.deleteProperty(valid.shift().key);}
}
function validSession_(token){
 if(!/^[a-f0-9]{64}$/.test(String(token||'')))return false;
 const props=properties_(),key=sessionKey_(token),stored=props.getProperty(key);
 if(!stored)return false;
 let record;try{record=JSON.parse(stored);}catch{props.deleteProperty(key);return false;}
 const code=props.getProperty('ADMIN_CODE')||'',password=props.getProperty('ADMIN_PASSWORD')||'';
 if(!code||!password||!record||record.authVersion!==authVersion_(code,password)){
  props.deleteProperty(key);return false;
 }
 const now=Date.now(),expiresAt=Number(record.expiresAt);
 if(!Number.isFinite(expiresAt)||expiresAt<=now){props.deleteProperty(key);return false;}
 // A returning browser continues to be trusted without another password prompt.
 if(expiresAt-now<SESSION_RENEW_WINDOW_MS){
  record.expiresAt=now+SESSION_SEC*1000;
  props.setProperty(key,JSON.stringify(record));
 }
 return true;
}
function login_(v){
 const props=properties_(),code=props.getProperty('ADMIN_CODE')||'',password=props.getProperty('ADMIN_PASSWORD')||'';
 if(!code||!password)throw Error('Chưa thiết lập Script Properties cho quản trị.');
 const cache=CacheService.getScriptCache(),fails=Number(cache.get('loginFails')||0);
 if(fails>=8)throw Error('Quá nhiều lượt thử. Đăng nhập lại sau 15 phút.');
 if(!expected_(hash_(v.code||''),hash_(code))||!expected_(hash_(v.password||''),hash_(password))){
  cache.put('loginFails',String(fails+1),900);throw Error('Sai mã hoặc mật khẩu.');
 }
 cache.remove('loginFails');
 const now=Date.now(),token=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');
 const version=authVersion_(code,password);
 pruneSessions_(props,version);
 props.setProperty(sessionKey_(token),JSON.stringify({createdAt:now,expiresAt:now+SESSION_SEC*1000,authVersion:version}));
 return {ok:true,token,persistent:true,expiresIn:SESSION_SEC};
}
function assertOwner_(v){if(!validSession_(v.token))throw Error('Phiên quản trị hết hạn hoặc đã đăng xuất. Đăng nhập lại.');}
function indexOf_(sh,id){const last=sh.getLastRow();if(last<2)return -1;const values=sh.getRange(2,1,last-1,1).getValues();for(let i=0;i<values.length;i++)if(Number(values[i][0])===id)return i+2;return -1;}
function asText_(v,max){const s=v==null?'':String(v);if(s.length>max)throw Error('Trường dữ liệu quá dài.');return s;}
function syncProse_(v){
  assertOwner_(v);
  const id=Number(v.id);
  if(!Number.isSafeInteger(id)||id<1||typeof v.prose!=='string'||!v.prose.trim())throw Error('Cần ID bài và nội dung văn xuôi.');
  const prose=asText_(v.prose,48000);
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sh=sheet_(),row=indexOf_(sh,id);
    if(row<2)throw Error('Không tìm thấy bài #'+id);
    ensureProseColumn_(sh);
    const read=()=>poem_(sh.getRange(row,1,1,17).getValues()[0]);
    const old=read();
    if(old.deletedAt||old.id!==id||old.title!==v.originalTitle)throw Error('Bài đã thay đổi. Hãy kiểm tra lại #'+id);
    if(old.prose===prose)return {ok:true,poem:old};
    if(old.prose!==v.previous)throw Error('Văn xuôi đã thay đổi trên Sheets. Hãy sao lưu nháp và tải lại trước khi sửa.');
    sh.getRange(row,16,1,2).setValues([[new Date().toISOString(),proseCell_(prose)]]);
    SpreadsheetApp.flush();
    const saved=read();
    if(saved.id!==id||saved.prose!==prose)throw Error('Chưa xác nhận được văn xuôi ở cột Q.');
    return {ok:true,poem:saved};
  }finally{lock.releaseLock();}
}
function proseCell_(text){return /^[=']/.test(text)?"'"+text:text;}
function write_(v){assertOwner_(v);const p=v.poem;if(!p||typeof p!=='object')throw Error('Thiếu bài thơ.');
 const title=asText_(p.title,150).trim(),content=asText_(p.content,150000),prose=p.prose===undefined?undefined:asText_(p.prose,48000);if(!title||!content.trim())throw Error('Thiếu nhan đề hoặc nội dung.');
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try{const sh=sheet_();ensureProseColumn_(sh);let id=p.id==null?null:Number(p.id);let row;
  if(v.create){const n=sh.getLastRow();const values=n>1?sh.getRange(2,1,n-1,1).getValues().map(x=>Number(x[0])||0):[];id=Math.max(2716,...values.filter(x=>x<10000000))+1;row=-1;}
  else {if(!Number.isSafeInteger(id)||id<1)throw Error('ID không hợp lệ.');row=indexOf_(sh,id);if(row<0)throw Error('Không tìm thấy bài #'+id);}
  const prev=row>=2?poem_(sh.getRange(row,1,1,HEADERS.length).getValues()[0]):{};
  if(prev.deletedAt)throw Error('Bài nằm trong thùng rác. Hãy khôi phục trước.');
  const data={...prev,...p,id,title,content,updatedAt:new Date().toISOString()};
  if(prose!==undefined)data.prose=prose;
  if(data.prose)data.prose=proseCell_(data.prose);
  const cells=HEADERS.map(k=>{let x=data[k];if(x==null)return '';if(typeof x==='object')return JSON.stringify(x);return String(x);});
  if(row<0){sh.appendRow(cells);row=sh.getLastRow();}else sh.getRange(row,1,1,HEADERS.length).setValues([cells]);
  SpreadsheetApp.flush();const verified=poem_(sh.getRange(row,1,1,HEADERS.length).getValues()[0]);
  if(verified.id!==id || verified.content!==content || (prose!==undefined && verified.prose!==prose))throw Error('Kiểm chứng ghi dữ liệu thất bại.');
  return {ok:true,poem:verified};
 }finally{lock.releaseLock();}}
function trash_(v,restore){assertOwner_(v);const id=Number(v.id);if(!Number.isSafeInteger(id)||id<1)throw Error('ID sai');const lock=LockService.getScriptLock();lock.waitLock(30000);
 try{const sh=sheet_(),row=indexOf_(sh,id);if(row<2)throw Error('Không thấy bài '+id);sh.getRange(row,15).setValue(restore?'':new Date().toISOString());sh.getRange(row,16).setValue(new Date().toISOString());SpreadsheetApp.flush();return {ok:true,poem:poem_(sh.getRange(row,1,1,Math.min(HEADERS.length,sh.getMaxColumns())).getValues()[0])};}finally{lock.releaseLock();}}
function postResult_(result,nonce){
 const data={type:'SAKALIS_SHEETS_REPLY',nonce:String(nonce||''),result};
 // Prevent poem text containing </script> from breaking HTML script context.
 const safeMessage=JSON.stringify(data).replace(/</g,'\\u003c');
 const html='<!doctype html><html><body><script>window.top.postMessage('+safeMessage+','+JSON.stringify(WEBSITE_ORIGIN)+');<\/script></body></html>';
 return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function doPost(e){let data={},response;try{data=JSON.parse(e&&e.parameter&&e.parameter.payload||'{}');if(!data||typeof data!=='object')throw Error('Payload sai');
  switch(data.action){case 'syncProse':response=syncProse_(data);break;case 'saveWithProse':response=write_(data);break;case 'login':response=login_(data);break;case 'save':response=write_(data);break;case 'trash':response=trash_(data,false);break;case 'restore':response=trash_(data,true);break;case 'logout':assertOwner_(data);properties_().deleteProperty(sessionKey_(data.token));response={ok:true};break;case 'verify':assertOwner_(data);response={ok:true,persistent:true};break;default:throw Error('Hành động không hợp lệ.');}
 }catch(ex){response={ok:false,error:String(ex.message||ex)};}return postResult_(response,data.nonce);}
