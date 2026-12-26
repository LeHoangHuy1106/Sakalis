/* Sakalis Poetry Studio - Netlify v3.2.1; prose optional.
   Drafts remain local until explicitly saved; server-side Apps Script checks each write.
   Legacy localStorage keys are preserved to protect unsynced drafts from older versions. */
const $ = q => document.querySelector(q);
const clean = value => String(value ?? '').trim();
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim();
const legacyPrefix = 'sakalis-firebase:edit:';
const newDraftPrefix = 'sakalis-firebase:studio-draft:';
const fontSizeKey = 'sakalis-firebase:studio-font';
const deviceTokenKey = 'sakalis:sheets-token'; // Per-browser remembered login; contains NO password.
let restoreInProgress=false;
const sheets = window.SakalisSheets;
const ownerUid = window.SAKALIS_FIREBASE_OWNER_UID || '';
let base=[],remote=[],catalog=[],trash=[],selectedId=null,activeDraftId=null,selectedTrashed=false,sidebarTab='recent';
let currentUser=null,busy=false;
let edited=false,autosaveTimer=null,fontSize=21;
let poemImeComposing=false;
let rhymes=null; // bảng gợi ý vần, xem rhyme-suggest.js
let spell=null; // nhắc chính tả, xem spell-hint.js
const companionFallback=new Map();
const yearOfPoem=p=>String(p?.started_at||'').slice(0,4);
function editorProse(p){
  if(typeof p.prose==='string'&&p.prose.trim())return p.prose;
  const bundled=yearOfPoem(p)==='2026'?companionFallback.get(Number(p.id)):null;
  if(bundled && norm(bundled.title)===norm(p.title))return bundled.prose;
  return typeof p.prose==='string'?p.prose:'';
}
const vietnameseGraphemes=(typeof Intl!=='undefined' && typeof Intl.Segmenter==='function')
  ? new Intl.Segmenter('vi',{granularity:'grapheme'}) : null;

// Only capitalize a newly typed letter. Never reformat previously saved verses or pasted poetry.
function shouldCapitalizePoetryAt(text,index){
  const before=text.slice(0,index);
  return /(?:^|[\r\n])[ \t]*$/u.test(before) || /\.[ \t]+$/u.test(before);
}
function upperFirstVietnameseLetter(value){
  const found=value.match(/^\p{Ll}/u);
  return found?found[0].toLocaleUpperCase('vi-VN')+value.slice(found[0].length):value;
}
function capitalizeJustTypedPoetry(event){
  if(poemImeComposing || event.isComposing || event.inputType!=='insertText')return;
  const value=event.currentTarget;
  const typed=event.data;
  if(typeof typed!=='string' || !/^\p{Ll}$/u.test(typed))return;
  const caret=value.selectionStart;
  if(caret!==value.selectionEnd)return;
  const start=caret-typed.length;
  if(start<0 || value.value.slice(start,caret)!==typed || !shouldCapitalizePoetryAt(value.value,start))return;
  const uppercase=typed.toLocaleUpperCase('vi-VN');
  if(uppercase!==typed)value.setRangeText(uppercase,start,caret,'end');
}
function capitalizeCompletedComposition(value,composedText){
  // Respect Vietnamese IMEs (Unikey/Telex): change text only after composition has ended.
  if(!composedText || value.selectionStart!==value.selectionEnd)return false;
  const end=value.selectionStart, start=end-composedText.length;
  if(start<0 || value.value.slice(start,end)!==composedText || !shouldCapitalizePoetryAt(value.value,start))return false;
  const capped=upperFirstVietnameseLetter(composedText);
  if(capped===composedText)return false;
  value.setRangeText(capped,start,end,'end');
  return true;
}
function characterCount(value){
  if(vietnameseGraphemes){let n=0;for(const _ of vietnameseGraphemes.segment(value))n++;return n;}
  return Array.from(value).length;
}

function status(message,style='') {
  const el=$('#cloudStatus');
  el.textContent=message;
  el.className='sync-status '+style;
  if(style==='error') showToast(message,'error');
  if(style==='success' && /Đã lưu bài|HOÀN TẤT/.test(message)) showToast(message,'success');
}
function showToast(message,kind='success') {
  let el=$('#studioToast');
  if(!el){el=document.createElement('div');el.id='studioToast';el.setAttribute('role','status');document.body.appendChild(el);}
  el.className='studio-toast '+kind;
  el.textContent=message;
  el.hidden=false;
  clearTimeout(showToast.timer);
  showToast.timer=setTimeout(()=>{el.hidden=true;},5100);
}
function parseLocal(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch{return null;}}
function putLocal(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch(e){showToast('Không lưu được bản nháp trên thiết bị. Hãy kiểm tra dung lượng hoặc chế độ riêng tư.','error');return false;}}
function removeLocal(k){try{localStorage.removeItem(k);}catch{}}
function nowLocal(){const d=new Date();const p=x=>String(x).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;}
function formatDate(v){if(!v)return '';const s=String(v);const m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}/${m[2]}/${m[1]}`:s.slice(0,10);}
function formatClock(v){if(!v)return '';const m=String(v).match(/T(\d{2}:\d{2})/);return m?.[1]||'';}
function getStamp(v){if(!v)return 0;if(typeof v.toMillis==='function')return v.toMillis();if(v.seconds)return v.seconds*1000;const d=new Date(v);return Number.isFinite(d.getTime())?d.getTime():0;}
function editorFields(){return {title:clean($('#poemTitle').value),content:$('#poemContent').value,prose:$('#proseContent').value,collection:clean($('#collection').value)||null,started_at:clean($('#startedAt').value)||null,ended_at:clean($('#endedAt').value)||null,storage:$('#storage').value};}
// Calendar and 24-hour clock are separate for ease of use; Google Sheets keeps the existing ISO-local strings.
function decodePoemDate(raw){
  const m=String(raw||'').match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  return m?{date:m[1],time:m[2]||''}:{date:'',time:''};
}
function showDatePreview(prefix){
  const date=$('#'+prefix+'Date').value,time=$('#'+prefix+'Time').value;
  const el=$('#'+prefix+'Preview');
  if(!date){el.textContent=prefix==='startedAt'?'Chưa có ngày bắt đầu':'Chưa có thời gian hoàn thành';return;}
  const [year,month,day]=date.split('-').map(Number);
  const value=new Date(year,month-1,day);
  const text=Number.isNaN(value.getTime())?date:new Intl.DateTimeFormat('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}).format(value);
  el.textContent=text+(time?' · '+time:' · Chưa rõ giờ');
}
function setPoemDate(prefix,raw){
  const parsed=decodePoemDate(raw);
  $('#'+prefix).value=raw||'';
  $('#'+prefix+'Date').value=parsed.date;
  $('#'+prefix+'Time').value=parsed.time;
  $('#'+prefix+'Time').disabled=!parsed.date||selectedTrashed;
  showDatePreview(prefix);
}
function syncPoemDate(prefix){
  const date=$('#'+prefix+'Date').value;
  if(!date)$('#'+prefix+'Time').value='';
  const time=$('#'+prefix+'Time').value;
  $('#'+prefix+'Time').disabled=!date;
  // Keep a date without an hour date-only, never invent 00:00 for historical poems.
  $('#'+prefix).value=date?(time?date+'T'+time:date):'';
  showDatePreview(prefix);
  markDirty();
}
function setPoemDateOffset(prefix,days,withCurrentTime=true){
  const d=new Date();d.setDate(d.getDate()+days);
  const p=x=>String(x).padStart(2,'0');
  setPoemDate(prefix,`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}${withCurrentTime?'T'+p(d.getHours())+':'+p(d.getMinutes()):''}`);
  markDirty();
}

function currentDraftKey(){return selectedId!==null ? legacyPrefix+selectedId : newDraftPrefix+(activeDraftId||'unspecified');}
function contentExists(x){return Boolean(clean(x?.title)||clean(x?.content)||clean(x?.prose));}
function draftList(){
  const arr=[];
  try{
    for(let i=0;i<localStorage.length;i++){
      const storageKey=localStorage.key(i)||'';
      if(storageKey.startsWith(newDraftPrefix)){
        const data=parseLocal(storageKey);if(data && contentExists(data))arr.push({key:storageKey,id:storageKey.slice(newDraftPrefix.length),poemId:null,data,savedAt:data.savedAt||''});
      }else if(storageKey.startsWith(legacyPrefix)){
        const part=storageKey.slice(legacyPrefix.length),data=parseLocal(storageKey);
        if(data && contentExists(data))arr.push({key:storageKey,id:part,poemId:/^\d+$/.test(part)?Number(part):null,data,savedAt:data.savedAt||''});
      }
    }
  }catch{}
  return arr.filter(d=>d.poemId===null||!remote.some(p=>Number(p.id)===d.poemId&&p.deletedAt)).sort((a,b)=>String(b.savedAt).localeCompare(String(a.savedAt)) || String(b.id).localeCompare(String(a.id)));
}
function getActiveDraft(){return parseLocal(currentDraftKey());}
function savedLabel(message,dirtyState=false){const el=$('#draftInfo');el.textContent=message;el.classList.toggle('dirty',dirtyState);}
function saveLocalDraft(show=false){
  if(!$('#poemTitle')||selectedTrashed)return false;
  const values=editorFields();
  if(!contentExists(values)){
    if(show)showToast('Viết ít nhất một dòng hoặc đặt tên để lưu bản nháp.','error');
    edited=false;savedLabel('● Trang viết chưa có nội dung',false);return false;
  }
  const payload={...values,savedAt:new Date().toISOString(),existingId:selectedId};
  const ok=putLocal(currentDraftKey(),payload);
  if(ok){$('#discardDraft').hidden=false;edited=false;savedLabel('● Đã tự lưu bản nháp · '+new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}),false);renderResults();if(show)showToast('Bản nháp đã được lưu trên thiết bị này.');}
  return ok;
}
function flushDraft(){clearTimeout(autosaveTimer);if(edited)saveLocalDraft();}
function markDirty(){if(selectedTrashed)return;edited=true;savedLabel('● Đang viết · chưa lưu',true);updateWritingStats();updatePaperDate();clearTimeout(autosaveTimer);autosaveTimer=setTimeout(()=>saveLocalDraft(),650);}
function fitPoemPage(){
  // The composition page follows the text, instead of scrolling inside a textarea.
  for(const [id,minimum] of [['poemContent',window.matchMedia('(max-width:540px)').matches?320:425],['proseContent',window.matchMedia('(max-width:540px)').matches?230:310]]){
    const field=$('#'+id);if(!field)return;
    field.style.height='auto';field.style.height=Math.max(minimum,field.scrollHeight+3)+'px';
  }
}
function updateWritingStats(){
  fitPoemPage();
  const content=$('#poemContent').value;
  const nonEmpty=content.split(/\r?\n/).filter(v=>v.trim()).length;
  const words=content.trim()?content.trim().split(/\s+/u).length:0;
  const characters=characterCount(content);
  const nonWhitespace=characterCount(content.replace(/\s/gu,''));
  const fmt=n=>n.toLocaleString('vi-VN');
  $('#liveStats').textContent=`${fmt(nonEmpty)} dòng · ${fmt(words)} từ · ${fmt(characters)} ký tự`;
  $('#liveStats').title='Ký tự tính cả khoảng trắng và xuống dòng.';
  $('#liveCharsNoSpaces').textContent=`${fmt(nonWhitespace)} không tính khoảng trắng`;
  const prose=$('#proseContent').value;$('#proseStats').textContent=`${fmt(prose.trim()?prose.trim().split(/\s+/u).length:0)} từ · ${fmt(characterCount(prose))} ký tự`;
}
function updatePaperDate(){
  const date=$('#startedAt').value;
  $('#paperDate').textContent=date?`BẮT ĐẦU · ${formatDate(date)}`:'TRANG VIẾT MỚI';
}
function updateCollections(){
  const count=new Map();catalog.forEach(p=>{if(p.collection)count.set(p.collection,(count.get(p.collection)||0)+1);});
  $('#collectionSuggestions').innerHTML=[...count].sort((a,b)=>b[1]-a[1]).slice(0,30).map(([name])=>`<option value="${escapeHTML(name)}"></option>`).join('');
}
function updateCatalog(){
  const map=new Map(base.map(p=>[Number(p.id),p]));
  trash=[];
  for(const p of remote){
    const id=Number(p.id);if(!Number.isSafeInteger(id)||id<1)continue;
    if(p.deletedAt){trash.push({...p,id});map.delete(id);continue;}
    map.set(id,{...(map.get(id)||{id}),...p,id});
  }
  catalog=[...map.values()].sort((a,b)=>String(b.started_at||'').localeCompare(String(a.started_at||''))||b.id-a.id);
  trash.sort((a,b)=>getStamp(b.deletedAt)-getStamp(a.deletedAt)||b.id-a.id);
  $('#archiveCount').textContent=`${catalog.length.toLocaleString('vi-VN')} bài đang lưu · ${trash.length} trong thùng rác`;
  $('#trashCount').textContent=String(trash.length);
  updateCollections();renderResults();
}
function draftItem(d){
  const title=clean(d.data.title)||'Bản nháp chưa đặt tên';
  const active= selectedId!==null? d.poemId===selectedId : activeDraftId===d.id;
  const hint=d.poemId!==null ? `Đang sửa #${d.poemId}`:'Bản thảo chưa hoàn thành';
  return `<button type="button" class="poem-result is-draft ${active?'selected':''}" data-draft="${escapeHTML(d.id)}"><span class="item-symbol">✎</span><span class="poem-text"><strong>${escapeHTML(title)}</strong><small>${escapeHTML(hint)}</small></span><span class="item-chevron">›</span></button>`;
}
function poemItem(p){
  const selected=selectedId===p.id;
  const recentCloud=remote.some(r=>Number(r.id)===p.id);
  const label=`#${p.id} · ${formatDate(p.started_at)||'Chưa có ngày'}${recentCloud?' · Đã đồng bộ':''}`;
  return `<button type="button" class="poem-result ${selected?'selected':''}" data-id="${p.id}"><span class="item-symbol">${recentCloud?'✦':'♧'}</span><span class="poem-text"><strong>${escapeHTML(p.title||'Không có tiêu đề')}</strong><small>${escapeHTML(label)}</small></span><span class="item-chevron">›</span></button>`;
}
function trashItem(p){
  const selected=selectedId===p.id&&selectedTrashed;
  return `<button type="button" class="poem-result is-trash ${selected?'selected':''}" data-trash="${p.id}"><span class="item-symbol">↶</span><span class="poem-text"><strong>${escapeHTML(p.title||'Bài chưa có tên')}</strong><small>#${p.id} · Đã chuyển vào thùng rác · Bấm để khôi phục</small></span><span class="item-chevron">›</span></button>`;
}
function renderResults(){
  if(!$('#searchResults'))return;
  const query=norm($('#search').value);
  const drafts=draftList();
  let html='';
  if(sidebarTab==='trash'){
    const results=trash.filter(p=>!query||norm(p.title).includes(query)||String(p.id).includes(query));
    html=`<div class="result-group-title">THÙNG RÁC GOOGLE SHEETS <small>${results.length}</small></div>`+(results.length?results.slice(0,80).map(trashItem).join(''):'<div class="results-empty">Thùng rác đang trống.<br>Bài xóa sẽ được giữ lại ở đây.</div>');
  }else if(query){
    const matchedDrafts=drafts.filter(d=>norm(d.data.title).includes(query)||norm(d.data.content).includes(query)&&query.length>2);
    const matchedPoems=catalog.filter(p=>norm(p.title).includes(query)||String(p.id).includes(query));
    if(matchedDrafts.length)html+=`<div class="result-group-title">BẢN NHÁP <small>${matchedDrafts.length}</small></div>`+matchedDrafts.slice(0,20).map(draftItem).join('');
    if(matchedPoems.length)html+=`<div class="result-group-title">BÀI THƠ <small>${matchedPoems.length.toLocaleString('vi-VN')}</small></div>`+matchedPoems.slice(0,60).map(poemItem).join('');
    if(!html)html='<div class="results-empty"><span class="empty-icon">✧</span>Không tìm thấy bài nào.<br>Thử tìm bằng tên hoặc STT.</div>';
  }else if(sidebarTab==='drafts'){
    html=`<div class="result-group-title">NHỮNG DÒNG VIẾT DỞ <small>${drafts.length}</small></div>` + (drafts.length?drafts.slice(0,60).map(draftItem).join(''):'<div class="results-empty"><span class="empty-icon">✎</span>Chưa có bản nháp.<br>Bấm “Viết bài thơ mới” để bắt đầu.</div>');
  }else if(sidebarTab==='library'){
    html=`<div class="result-group-title">THƯ VIỆN SÁNG TÁC <small>${catalog.length.toLocaleString('vi-VN')}</small></div>`+catalog.slice(0,60).map(poemItem).join('');
  }else{
    if(drafts.length)html+=`<div class="result-group-title">ĐANG VIẾT <small>${drafts.length} bản nháp</small></div>`+drafts.slice(0,7).map(draftItem).join('');
    html+=`<div class="result-group-title">TÁC PHẨM GẦN ĐÂY <small>Gần nhất</small></div>`;
    // Newly edited cloud poems first; then remaining poems ordered by time of composition.
    const recentCloud=remote.filter(p=>!p.deletedAt).sort((a,b)=>getStamp(b.updatedAt)-getStamp(a.updatedAt));
    const seen=new Set(recentCloud.map(p=>Number(p.id)));
    const recent=[...recentCloud,...catalog.filter(p=>!seen.has(p.id))];
    html+=recent.slice(0,18).map(poemItem).join('');
  }
  $('#searchResults').innerHTML=html;
}
function setEditor(values,{id=null,draftId=null,draft=null,trashed=false}={}){
  selectedId=id;selectedTrashed=Boolean(trashed);activeDraftId=id===null?(draftId||makeDraftId()):null;edited=false;
  const v=values||{};
  $('#poemTitle').value=v.title||'';
  $('#poemContent').value=v.content||'';
  $('#proseContent').value=draft && typeof v.prose==='string'?v.prose:editorProse(v);
  $('#syncProse').hidden=id===null||trashed;
  $('#syncProse').textContent='Chỉ đồng bộ văn xuôi #'+id;
  setPoemDate('startedAt',v.started_at|| (id===null?nowLocal():''));
  setPoemDate('endedAt',v.ended_at||'');
  $('#collection').value=v.collection||'';
  $('#storage').value=['còn bản lưu','mất bản viết tay','chưa xác định'].includes(v.storage)?v.storage:'còn bản lưu';
  $('#editorCaption').textContent=id===null?'NHỮNG DÒNG CHƯA HOÀN THÀNH':`TÁC PHẨM LƯU TRỮ · #${id}`;
  $('#editorHeading').textContent=id===null?'Một trang giấy mới':'Biên tập tác phẩm';
  if(draft){savedLabel('● Đã khôi phục bản nháp cục bộ',false);}else{savedLabel('● Tự lưu khi đang viết',false);}
  const remoteFound=id!==null&&remote.some(p=>Number(p.id)===id);
  $('#poemState').textContent=trashed?'Đã chuyển vào thùng rác':id===null?'Đang sáng tác':draft?'Có bản nháp mới hơn':remoteFound?'Đã đồng bộ Google Sheets':'Đã có trong tủ sách';
  $('#poemStateDescription').textContent=trashed?'Bài vẫn được giữ trên Google Sheets. Bấm Khôi phục để viết hoặc đọc lại.':id===null?'Lưu nháp tại máy, đồng bộ khi bài hoàn thành.':draft?'Mày có thay đổi chưa đưa lên Google Sheets.':remoteFound?'Bài thơ đã có trên Google Sheets.':'Bản lưu có trong danh mục gốc.';
  $('#poemIdLabel').textContent=id===null?'Cấp khi hoàn thành':'#'+id;
  $('#poemSourceLabel').textContent=id===null?'Bản sáng tác mới':v.source_file||'Thư viện Sakalis';
  $('#discardDraft').hidden=!draft||trashed;
  updateEditorActions();
  updateWritingStats();updatePaperDate();renderResults();
  rhymes?.refresh();spell?.refresh();
}
function updateEditorActions(){
  const trashed=selectedTrashed;
  $('#moveToTrash').hidden=trashed;
  $('#moveToTrash').textContent=selectedId===null?'Xóa bản nháp':'Đưa vào thùng rác';
  $('#restorePoem').hidden=!trashed;
  $('#saveDraft').hidden=trashed;
  $('#publishButton').hidden=trashed;
  for(const id of ['poemTitle','poemContent','proseContent'])$('#'+id).readOnly=trashed;
  for(const id of ['startedAtDate','startedAtTime','endedAtDate','endedAtTime','collection','storage','nowStart','nowEnd','todayStart','yesterdayStart','clearEnd'])$('#'+id).disabled=trashed;
}
function selectTrash(id,{skipFlush=false}={}){
  if(!skipFlush)flushDraft();
  const p=trash.find(p=>p.id===id);if(!p)return;
  setEditor(p,{id,trashed:true});
  $('#editorCaption').textContent=`THÙNG RÁC · #${id}`;
  $('#editorHeading').textContent='Bài thơ đã lưu trữ';
}
function cloudPayload(p,id){
  return {id,title:clean(p.title),content:typeof p.content==='string'?p.content:'',prose:typeof p.prose==='string'?p.prose:'',
    collection:p.collection??null,started_at:p.started_at??null,ended_at:p.ended_at??null,
    storage:p.storage??'chưa xác định',source_id:p.source_id??null,source_file:p.source_file??null,
    source_paragraph:p.source_paragraph??null,note:p.note??null,
    content_status:p.content_status??null,source_range:p.source_range??null};
}
async function moveToTrash(){
 if(selectedTrashed)return;
 if(selectedId===null){if(!contentExists(editorFields())){startNew({skipFlush:true});return;}
   if(!confirm('Xóa bản nháp trên thiết bị?'))return;
   clearTimeout(autosaveTimer);edited=false;removeLocal(currentDraftKey());startNew({skipFlush:true});return;}
 if(!canSave()||!navigator.onLine){status('Đăng nhập và kết nối Internet để chuyển vào Thùng rác.','error');return;}
 const id=selectedId,p=catalog.find(p=>p.id===id);if(!p||!confirm('Chuyển bài #'+id+' vào Thùng rác?'))return;
 flushDraft();busy=true;$('#moveToTrash').disabled=true;
 try{const r=await sheets.post({action:'trash',token:currentUser.token,id});remote=remote.filter(p=>Number(p.id)!==id).concat([r.poem]);updateCatalog();setSidebarTab('trash');selectTrash(id,{skipFlush:true});status('Đã đưa bài #'+id+' vào Thùng rác Google Sheets.','success');}
 catch(e){if(!expiredWhileEditing(e))status('Lỗi: '+errorText(e),'error');}finally{busy=false;$('#moveToTrash').disabled=false;}
}
async function restoreFromTrash(){
 if(!selectedTrashed||selectedId===null||!canSave())return;
 const id=selectedId;busy=true;$('#restorePoem').disabled=true;
 try{const r=await sheets.post({action:'restore',token:currentUser.token,id});remote=remote.filter(p=>Number(p.id)!==id).concat([r.poem]);updateCatalog();setSidebarTab('recent');selectPoem(id,{skipFlush:true});status('Đã khôi phục bài #'+id+'.','success');}
 catch(e){if(!expiredWhileEditing(e))status('Khôi phục thất bại: '+errorText(e),'error');}finally{busy=false;$('#restorePoem').disabled=false;}
}
function makeDraftId(){return 'new-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);}
function selectPoem(id,{skipFlush=false}={}){
  if(!skipFlush)flushDraft();
  const p=catalog.find(p=>p.id===id);if(!p)return;
  const draft=parseLocal(legacyPrefix+id);
  setEditor(draft||p,{id,draft:!!draft});
}
function startNew({focus=true,skipFlush=false}={}){
  if(!skipFlush)flushDraft();
  setEditor({title:'',content:'',collection:'',started_at:nowLocal(),ended_at:'',storage:'còn bản lưu'},{});
  if(focus)$('#poemTitle').focus();
}
function selectDraft(draftId){
  flushDraft();
  const rec=draftList().find(d=>d.id===draftId);if(!rec)return;
  if(rec.poemId!==null){selectPoem(rec.poemId,{skipFlush:true});return;}
  setEditor(rec.data,{draftId,draft:true});
}
function saveFile(name,obj){const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function errorText(e){const code=String(e?.code||'');const messages={
  'auth/invalid-credential':'Email hoặc mật khẩu không đúng.',
  'auth/too-many-requests':'Đăng nhập sai quá nhiều lần, thử lại sau.',
  'auth/operation-not-allowed':'Chưa bật Email/Password trong Google Sheets Authentication.',
  'auth/unauthorized-domain':'Chưa thêm domain web vào Authentication → Authorized domains.',
  'permission-denied':'Google Sheets từ chối. Kiểm tra Security Rules và UID quản trị.',
  'unavailable':'Chưa có mạng hoặc dịch vụ Google Sheets không sẵn sàng.'
};return messages[code]||e?.message||'Không xác định lỗi.';}
function canSave(){return !!currentUser&&sheets?.configured()&&!busy;}
function nextArchiveId(){return Math.max(2716,...catalog.filter(p=>p.id<10000000).map(p=>p.id),...trash.filter(p=>p.id<10000000).map(p=>p.id))+1;}
function syncError(err){
 const message=errorText(err);
 return /hành động không hợp lệ|unknown action|invalid action/i.test(message)
 ? 'Máy chủ chưa hỗ trợ đồng bộ văn xuôi. Cập nhật bản triển khai Apps Script lên v3.2.1.'
 : message;
}
async function syncProse(){
 const id=selectedId;
 if(!canSave()||selectedTrashed||!id)return;
 const old=remote.find(p=>Number(p.id)===id);
 if(!old||old.deletedAt)return status('Chưa tải được bài từ Sheets. Kiểm tra kết nối.','error');
 const prose=$('#proseContent').value;
 if(!prose.trim())return status('Nhập văn xuôi trước khi đồng bộ riêng.','error');
 if(!saveLocalDraft())return;
 busy=true;$('#syncProse').disabled=true;$('#publishButton').disabled=true;
 try{
   const {poem}=await sheets.post({action:'syncProse',token:currentUser.token,id,prose,previous:old.prose||'',originalTitle:old.title});
   if(Number(poem?.id)!==id||poem.prose!==prose)throw Error('Chưa xác nhận được cột Q.');
   remote=remote.filter(p=>Number(p.id)!==id).concat([poem]);updateCatalog();
   const msg='Đã đồng bộ văn xuôi #'+id+'. Giữ nguyên thơ và bản nháp trên máy.';
   status(msg,'success');showToast(msg,'success');
 }catch(err){if(!expiredWhileEditing(err))status(syncError(err),'error');}
 finally{busy=false;$('#syncProse').disabled=false;$('#publishButton').disabled=false;}
}
async function submitPoem(e){
 e.preventDefault();if(selectedTrashed){status('Hãy khôi phục bài thơ trước khi sửa.','error');return;}flushDraft();
 if(!canSave()){saveLocalDraft();status('Cần đăng nhập quản trị Google Sheets. Nháp còn lưu trên thiết bị.','error');return;}
 if(!navigator.onLine){saveLocalDraft();status('Không có Internet. Nháp còn trên thiết bị.','error');return;}
 if(selectedId===null&&!$('#endedAt').value)setPoemDate('endedAt',nowLocal());
 const form=editorFields();if(!form.title){status('Hãy đặt tên bài thơ.','error');return;}
 if(!clean(form.content)){status('Hãy nhập nội dung bài thơ. Văn xuôi không bắt buộc.','error');return;}
 if(form.title.length>150||form.content.length>150000||form.prose.length>48000){status('Dữ liệu vượt giới hạn cho phép.','error');return;}
 const original=selectedId!==null?catalog.find(p=>p.id===selectedId):null;
 // Văn xuôi hoàn toàn tùy chọn, kể cả khi một bài thơ có bản văn xuôi
 // được gợi ý từ dữ liệu tĩnh. Chỉ đồng bộ Q khi tác giả thêm/sửa/xóa văn xuôi.
 // Đặc biệt: bấm Lưu mà không sửa văn xuôi KHÔNG được yêu cầu máy chủ
 // xác nhận cột prose, vì Apps Script cũ chỉ hỗ trợ 16 cột A-P.
 const initialProse=original?editorProse(original):'';
 const hasProseChange=selectedId===null?Boolean(clean(form.prose)):form.prose!==initialProse;
 const patch={...form,source_id:original?.source_id??null,source_file:original?.source_file??null,source_paragraph:original?.source_paragraph??null,note:original?.note??null,content_status:original?.content_status??null,source_range:original?.source_range??null};
 if(!hasProseChange)delete patch.prose; // No prose => independent poetry save.
 if(selectedId!==null)patch.id=selectedId;
 if(hasProseChange&&!saveLocalDraft())return;
 const priorDraftKey=currentDraftKey();busy=true;$('#publishButton').disabled=true;
 status('Đang ghi vào Google Sheets, chưa được rời trang...');
 try{const result=await sheets.post({action:hasProseChange?'saveWithProse':'save',token:currentUser.token,create:selectedId===null,poem:patch});
   const saved=result?.poem,id=Number(saved?.id);
   if(!Number.isSafeInteger(id)||id<1)throw Error('Google Sheets chưa xác nhận ID của bài thơ. Hãy kiểm tra trang tính trước khi lưu lại.');
   // Máy chủ đã xác nhận LƯU THƠ. Không coi việc thiếu trường prose là lỗi
   // lưu thơ, vì có thể máy chủ vẫn dùng phiên bản API cũ.
   const proseSaved=!hasProseChange||(typeof saved.prose==='string' && saved.prose===form.prose);
   remote=remote.filter(p=>Number(p.id)!==id).concat([saved]);updateCatalog();
   if(proseSaved){
     // Chỉ bỏ nháp khi toàn bộ phần được người dùng yêu cầu lưu đều đã được xác nhận.
     removeLocal(priorDraftKey);selectPoem(id,{skipFlush:true});
     status('Đã lưu bài #'+id+' vào Google Sheets thành công.','success');
   }else{
     // Giữ bản văn xuôi chưa đồng bộ gắn với ID bài VỪA LƯU.
     // Không để người dùng nhấn lưu lại thành một bài mới trùng nội dung.
     const newDraftKey=legacyPrefix+id;
     const retained=putLocal(newDraftKey,{...form,existingId:id,savedAt:new Date().toISOString()});
     if(retained && priorDraftKey!==newDraftKey)removeLocal(priorDraftKey);
     selectPoem(id,{skipFlush:true});
     const notice='Bài thơ #'+id+' đã lưu. Phần văn xuôi chưa được máy chủ xác nhận; '+(retained?'đã giữ trong bản nháp để đồng bộ sau.':'hãy sao lưu phần văn xuôi trước khi rời trang.');
     status(notice,'warning');showToast(notice,'error');
   }
 }catch(err){saveLocalDraft();if(!expiredWhileEditing(err))status('Chưa xác nhận lưu dữ liệu: '+syncError(err),'error');}
 finally{busy=false;$('#publishButton').disabled=false;}
}
async function listenPoems(){
 if(!sheets?.configured()){status('Thiếu URL Apps Script trong sheets-config.js','error');return;}
 try{const result=await sheets.list();remote=(result.poems||[]).map(p=>({...p,id:Number(p.id)}));
   updateCatalog();
   const target=Number(new URLSearchParams(location.search).get('edit'));
   if(target && selectedId===null && !edited && !contentExists(editorFields()) && remote.some(p=>p.id===target&&!p.deletedAt))selectPoem(target);
   status('Đã tải '+remote.length.toLocaleString('vi-VN')+' bài trực tiếp từ Google Sheets.','success');
 }catch(e){status('Không đọc được Google Sheets: '+errorText(e),'error');}
}
function readDeviceToken(){
 let token='';
 try{token=localStorage.getItem(deviceTokenKey)||'';}catch{}
 if(!token)try{token=sessionStorage.getItem(deviceTokenKey)||'';}catch{}
 return /^[a-f0-9]{64}$/.test(token)?token:null;
}
function rememberDeviceToken(token){
 if(!/^[a-f0-9]{64}$/.test(String(token||'')))return false;
 try{
  localStorage.setItem(deviceTokenKey,token);
  if(localStorage.getItem(deviceTokenKey)!==token)throw Error('Không thể lưu phiên.');
  try{sessionStorage.removeItem(deviceTokenKey);}catch{}
  return true;
 }catch{
  // Browser privacy settings can reject persistent storage. Keep this tab usable.
  try{sessionStorage.setItem(deviceTokenKey,token);}catch{}
  return false;
 }
}
function forgetDeviceToken(){
 try{localStorage.removeItem(deviceTokenKey);}catch{}
 try{sessionStorage.removeItem(deviceTokenKey);}catch{}
}
function expiredDeviceSession(err){
 return /Phiên quản trị.*(hết hạn|đăng xuất|không hợp lệ)|Đăng nhập lại\.?/i.test(String(err?.message||''));
}
function expiredWhileEditing(err){
 if(!expiredDeviceSession(err))return false;
 forgetDeviceToken();authState(null);
 status('Phiên đăng nhập đã bị thu hồi hoặc hết hạn. Đăng nhập một lần để lưu lại thiết bị.','error');
 return true;
}
async function restoreDeviceSession(){
 if(restoreInProgress||currentUser)return;
 const token=readDeviceToken();if(!token){authState(null);return;}
 restoreInProgress=true;
 $('#retryDeviceLogin').hidden=true;
 status('Đang nhận diện thiết bị đã đăng nhập...');
 try{
  const result=await sheets.post({action:'verify',token});
  if(result.persistent!==true){
   forgetDeviceToken();authState(null);
   status('Cần cập nhật Code.gs và đăng nhập lại một lần để bật ghi nhớ thiết bị.','error');
   return;
  }
  const stored=rememberDeviceToken(token);
  authState({token});
  if(!stored)showToast('Trình duyệt đang chặn lưu đăng nhập. Hãy bật lưu dữ liệu trang web để không phải đăng nhập lại.','error');
 }catch(err){
  if(expiredDeviceSession(err)){
   forgetDeviceToken();authState(null);
   status('Phiên cũ đã hết hạn hoặc bị thu hồi. Hãy đăng nhập lại một lần.','error');
  }else{
   // Do not throw away a valid saved token merely because network/API is temporarily down.
   authState(null);
   $('#retryDeviceLogin').hidden=false;
   status('Chưa kiểm tra được phiên đã nhớ do lỗi kết nối. Phiên vẫn được giữ trên thiết bị; bấm Thử lại.','error');
  }
 }finally{restoreInProgress=false;}
}
function authState(user){
 currentUser=user;$('#workspace').hidden=!user;$('#authPanel').hidden=!!user;
 $('#accountName').textContent=user?'Quản trị Sakalis':'';
 if(user){requestAnimationFrame(fitPoemPage);status('Đã xác thực. Đang đọc Google Sheets...');listenPoems();}
 else status('Chưa đăng nhập · chỉ quản trị viên được ghi dữ liệu.');
}
/* Bảng đã được nhập từ CSV; khóa nút import cũ để tránh ghi trùng. */
async function importBaseLibrary(){
 status('Google Sheets đã có dữ liệu gốc. Không nhập lại để tránh trùng bài.','error');
}

function initStudioMusic(){
  const audio=$('#studioBackgroundAudio'),toggle=$('#studioMusicToggle'),volume=$('#studioMusicVolume');
  if(!audio||!toggle||!volume)return;
  const val=(()=>{try{const n=JSON.parse(localStorage.getItem('sakalis-reader:musicVolume'));return Number.isFinite(n)?Math.min(1,Math.max(0,n)):0.38;}catch{return 0.38;}})();
  volume.value=String(val);audio.volume=val;
  const update=()=>{const playing=!audio.paused;toggle.classList.toggle('is-playing',playing);toggle.setAttribute('aria-pressed',String(playing));toggle.innerHTML=playing?'♫ <span>Nhạc: Đang bật</span>':'♫ <span>Bật nhạc nền</span>';};
  toggle.addEventListener('click',async()=>{
    if(!audio.paused){audio.pause();return;}
    window.SakalisYouTube?.stop();
    try{audio.volume=Number(volume.value);await audio.play();}
    catch{showToast('Trình duyệt chưa phát được nhạc. Hãy kiểm tra âm thanh hoặc thao tác phát lại.','error');}
    update();
  });
  volume.addEventListener('input',()=>{audio.volume=Number(volume.value);try{localStorage.setItem('sakalis-reader:musicVolume',JSON.stringify(audio.volume));}catch{}});
  audio.addEventListener('play',update);audio.addEventListener('pause',update);
  audio.addEventListener('error',()=>{update();showToast('Không tải được nhạc nền có sẵn.','error');});
  $('#studioYouTubeOpen')?.addEventListener('click',()=>window.SakalisYouTube?.open());
  window.addEventListener('sakalis:youtube-selected',()=>{if(!audio.paused)audio.pause();});
  update();
}

function setSidebarTab(tab){sidebarTab=tab;for(const button of document.querySelectorAll('#sidebarTabs button')){const current=button.dataset.tab===tab;button.classList.toggle('active',current);button.setAttribute('aria-pressed',String(current));}renderResults();}
function adjustFont(n){fontSize=Math.max(17,Math.min(28,fontSize+n));document.documentElement.style.setProperty('--poem-font-size',fontSize+'px');$('#fontSizeValue').textContent=fontSize;try{localStorage.setItem(fontSizeKey,String(fontSize));}catch{}spell?.layout();}
async function setup(){
  try{
    const response=await fetch('./assets/data/sakalis.json',{cache:'default'});
    if(!response.ok)throw Error('Không đọc được assets/data/sakalis.json');
    const j=await response.json();base=(j.poems||[]).map(p=>({...p,id:Number(p.id)}));
    try{
      const response=await fetch('./assets/data/van-xuoi-2026.json?v=2.7.0',{cache:'default'});
      if(response.ok){const json=await response.json();if(json?.entries)for(const [id,record] of Object.entries(json.entries)){
        if(typeof record?.prose==='string'&&typeof record?.title==='string')companionFallback.set(Number(id),record);
      }}
    }catch(err){console.warn('Không tải được văn xuôi 2026; có thể nhập thủ công.',err);}
    remote=parseLocal('sakalis-reader:cloudPoems')||[];updateCatalog();
  }catch(err){status('Không tải được thư viện gốc: '+errorText(err),'error');return;}
  initStudioMusic();
  $('#search').addEventListener('input',renderResults);
  $('#searchResults').addEventListener('click',e=>{const button=e.target.closest('[data-draft],[data-id],[data-trash]');if(!button)return;if(button.dataset.trash)selectTrash(Number(button.dataset.trash));else if(button.dataset.draft)selectDraft(button.dataset.draft);else selectPoem(Number(button.dataset.id));});
  $('#newPoem').addEventListener('click',()=>startNew());
  $('#sidebarTabs').addEventListener('click',e=>{const button=e.target.closest('[data-tab]');if(button)setSidebarTab(button.dataset.tab);});
  $('#poemForm').addEventListener('submit',submitPoem);
  const poemField=$('#poemContent');
  poemField.addEventListener('compositionstart',()=>{poemImeComposing=true;});
  poemField.addEventListener('compositionend',event=>{
    poemImeComposing=false;
    if(capitalizeCompletedComposition(poemField,event.data||''))markDirty();
  });
  poemField.addEventListener('input',capitalizeJustTypedPoetry);
  for(const el of document.querySelectorAll('#poemForm input,#poemForm textarea,#detailsPane input,#detailsPane select')){
    el.addEventListener('input',markDirty);el.addEventListener('change',markDirty);
  }
  $('#syncProse').addEventListener('click',syncProse);
  $('#saveDraft').addEventListener('click',()=>saveLocalDraft(true));
  $('#moveToTrash').addEventListener('click',moveToTrash);
  $('#restorePoem').addEventListener('click',restoreFromTrash);
  $('#discardDraft').addEventListener('click',()=>{
    if(!window.confirm('Xóa bản nháp cục bộ này? Bài đã lưu trên Google Sheets hoặc trong thư viện gốc vẫn được giữ nguyên.'))return;
    clearTimeout(autosaveTimer);edited=false;
    const oldId=selectedId;
    removeLocal(currentDraftKey());
    if(oldId!==null)selectPoem(oldId,{skipFlush:true});else startNew({skipFlush:true});
    renderResults();showToast('Đã xóa bản nháp khỏi trình duyệt.');
  });
  for(const prefix of ['startedAt','endedAt'])for(const suffix of ['Date','Time'])$('#'+prefix+suffix).addEventListener('input',()=>syncPoemDate(prefix));
  $('#nowStart').addEventListener('click',()=>setPoemDateOffset('startedAt',0));
  $('#nowEnd').addEventListener('click',()=>setPoemDateOffset('endedAt',0));
  $('#todayStart').addEventListener('click',()=>setPoemDateOffset('startedAt',0,false));
  $('#yesterdayStart').addEventListener('click',()=>setPoemDateOffset('startedAt',-1,false));
  $('#clearEnd').addEventListener('click',()=>{setPoemDate('endedAt','');markDirty();});
  $('#fontSmaller').addEventListener('click',()=>adjustFont(-1));
  $('#fontLarger').addEventListener('click',()=>adjustFont(1));
  $('#focusToggle').addEventListener('click',()=>{const active=document.body.classList.toggle('focus-mode');$('#focusToggle').setAttribute('aria-pressed',String(active));$('#focusToggle').title=active?'Thoát chế độ tập trung':'Ẩn các thanh bên để tập trung viết';rhymes?.sync();requestAnimationFrame(fitPoemPage);});
  // Cột phải cố định khi đủ rộng; màn hình nhỏ hoặc chế độ tập trung thì mở bằng nút Vần.
  rhymes=window.SakalisRhyme?.mount({textarea:poemField,host:$('#rhymePanel'),toggle:$('#rhymeToggle'),docked:()=>window.matchMedia('(min-width:1081px)').matches&&!document.body.classList.contains('focus-mode')})||null;
  spell=window.SakalisRhyme&&window.SakalisSpell?.mount({fields:[poemField,$('#proseContent')],toggle:$('#spellToggle')})||null;
  $('#detailsToggle').addEventListener('click',()=>$('#detailsPane').classList.toggle('open'));
  $('#closeDetails').addEventListener('click',()=>$('#detailsPane').classList.remove('open'));
  $('#importBasePoems').addEventListener('click',importBaseLibrary);$('#importBasePoems').disabled=true;
  $('#exportJson').addEventListener('click',()=>saveFile('SAKALIS_SAO_LUU_SHEETS_'+new Date().toISOString().slice(0,10)+'.json',{catalogue:'SAKALIS',exportedAt:new Date().toISOString(),poems:catalog.slice().sort((a,b)=>a.id-b.id),trash:trash.slice().sort((a,b)=>a.id-b.id)}));
  $('#loginForm').addEventListener('submit',async e=>{
    e.preventDefault();$('#loginButton').disabled=true;
    try{
      const r=await sheets.post({action:'login',code:$('#email').value,password:$('#password').value});
      $('#password').value='';
      if(r.persistent!==true){
        // Old Apps Script deployments only support a six-hour session.
        try{sessionStorage.setItem(deviceTokenKey,r.token);}catch{}
        authState({token:r.token});
        showToast('Máy chủ chưa hỗ trợ ghi nhớ thiết bị. Hãy triển khai Code.gs v2.4 để bật tính năng.','error');
      }else{
        const saved=rememberDeviceToken(r.token);
        authState({token:r.token});
        if(!saved)showToast('Trình duyệt chặn lưu phiên lâu dài. Đăng nhập chỉ tồn tại trong tab hiện tại.','error');
      }
      $('#retryDeviceLogin').hidden=true;
    }catch(err){status('Đăng nhập thất bại: '+errorText(err),'error');}
    finally{$('#loginButton').disabled=false;}
  });
  $('#retryDeviceLogin').addEventListener('click',restoreDeviceSession);
  window.addEventListener('online',()=>{if(!currentUser&&readDeviceToken())restoreDeviceSession();});
  $('#logoutButton').addEventListener('click',async()=>{
    flushDraft();const token=currentUser?.token;
    forgetDeviceToken();authState(null);$('#retryDeviceLogin').hidden=true;
    if(token)try{await sheets.post({action:'logout',token});}
    catch{status('Đã đăng xuất khỏi trình duyệt. Chưa xác nhận thu hồi phiên trên máy chủ do lỗi kết nối.','error');}
  });
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveLocalDraft(true);return;}
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('#poemForm').requestSubmit();return;}
    if(e.key==='/' && document.activeElement?.tagName!=='INPUT' && document.activeElement?.tagName!=='TEXTAREA' && !e.ctrlKey && !e.metaKey){e.preventDefault();$('#search').focus();}
    if(e.key==='Escape'){if(document.body.classList.contains('focus-mode'))$('#focusToggle').click();$('#detailsPane').classList.remove('open');}
  });
  window.addEventListener('beforeunload',flushDraft);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flushDraft();});
  const fs=Number(localStorage.getItem(fontSizeKey));if(Number.isFinite(fs)&&fs>=17&&fs<=28)fontSize=fs;
  document.documentElement.style.setProperty('--poem-font-size',fontSize+'px');$('#fontSizeValue').textContent=fontSize;
  window.addEventListener('resize',()=>requestAnimationFrame(fitPoemPage));
  // Keep previous v1.7.4 single-new-draft data when upgrading to multiple drafts.
  const legacyNew=parseLocal(legacyPrefix+'new');
  if(legacyNew&&contentExists(legacyNew)&&!parseLocal(newDraftPrefix+'legacy-new')){
    if(putLocal(newDraftPrefix+'legacy-new',{...legacyNew,savedAt:legacyNew.savedAt||new Date().toISOString()}))removeLocal(legacyPrefix+'new');
  }
  const target=new URLSearchParams(location.search).get('edit');
  if(target && catalog.some(p=>p.id===Number(target)))selectPoem(Number(target),{skipFlush:true});
  else {startNew({focus:false,skipFlush:true});}
  if(!sheets?.configured()){status('Chưa cấu hình API Apps Script. Đọc SETUP_WINDOWS.txt','error');return;}
  await restoreDeviceSession();

}
setup();

console.info('[Sakalis] Phòng sáng tác v3.2.1 - thơ lưu độc lập, văn xuôi tùy chọn.');
