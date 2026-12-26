/* SAKALIS Reader — public site, offline catalogue fallback, Google Sheets API synchronization. */
(() => {
  'use strict';
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const tidy = value => String(value ?? '').trim();
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/\s+/g,' ').trim();
  const formatN = n => new Intl.NumberFormat('vi-VN').format(n);
  const normalizedBodies=new WeakMap();
  const containsPoetry=(poem,query)=>{let text=normalizedBodies.get(poem);if(text===undefined){text=normalize(poem.content||'');normalizedBodies.set(poem,text);}return text.includes(query);};
  const safeInt = (v, fallback) => v===null||v===undefined||v==='' ? fallback : (Number.isFinite(Number(v)) ? Number(v) : fallback);
  const safeGet = key => { try { return JSON.parse(localStorage.getItem('sakalis-reader:'+key)||'null'); } catch { return null; } };
  const safeSet = (key,value) => {try{localStorage.setItem('sakalis-reader:'+key,JSON.stringify(value));}catch{}};
  // A newer prose text explicitly saved in Google Sheets takes priority.
  // The 59 bundled 2026 adaptations remain read-only fallbacks until saved online.
  const PROSE_2026 = new Map();
  const normalizeProseTitle = value => normalize(value).replace(/[^a-z0-9 ]+/gi,' ').replace(/\s+/g,' ').trim();
  function companionProse(poem){
    if(!poem || !hasText(poem))return null;
    if(typeof poem.prose==='string' && poem.prose.trim())return {title:poem.title,prose:poem.prose,from:'sheets'};
    if(compositionYear(poem)!=='2026')return null;
    const entry=PROSE_2026.get(Number(poem.id));
    if(!entry || normalizeProseTitle(entry.title)!==normalizeProseTitle(poem.title))return null;
    return entry;
  }
  function renderProseCompanion(poem){
    const entry=companionProse(poem);
    if(!entry)return '';
    const paragraphs=String(entry.prose||'').split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);
    return `<article class="sakalis-longform-article sakalis-longform-prose" id="proseSection" aria-labelledby="proseHeading">
      <div class="sakalis-longform-overline"><span>SAKALIS · VĂN XUÔI</span><span>${escapeHTML(yearOf(poem))}</span></div>
      <header class="sakalis-longform-heading prose-heading">
        <span class="sakalis-longform-kicker">TỪ THƠ SANG VĂN XUÔI</span>
        <h2 class="sakalis-longform-title prose-title" id="proseHeading">${escapeHTML(poem.title)}</h2>
        <span class="sakalis-longform-subtitle">(Văn xuôi chuyển thể)</span>
        <button class="reader-listen-btn" type="button" data-action="voice-prose" aria-label="Đọc văn xuôi chuyển thể bằng giọng nói">${icon('volume','sm')} <span>Nghe văn xuôi</span></button>
      </header>
      <div class="sakalis-longform-prose-body" id="proseBody" aria-label="Nội dung văn xuôi chuyển thể">${paragraphs.map(x=>`<p>${escapeHTML(x)}</p>`).join('')}</div>
      <div class="sakalis-longform-end" aria-hidden="true">✦</div>
    </article>`;
  }
  const S = {
    poems:[], sorted:[], byId:new Map(), groups:[],
    currentId:null, view:'home', navStack:[], page:0, pages:[], mode:'scroll', readerPane:'poem', positions:safeGet('positions')||{},
    filter:'all', collection:'all', search:'', sort:'latest', yearFilter:'all',
    sideLimit:55, libraryLimit:16, bookLimit:24, bookQuery:'', bookSort:'popular', settingsOpen:false, sidebarOpen:false, focus:false,
    bookmarks:new Set((safeGet('bookmarks')||[]).map(Number)),
    finished:new Set((safeGet('finished')||[]).map(Number)),
    history:(safeGet('history')||[]).map(Number),
    poemViews:(()=>{const x=safeGet('poemViews');return x&&typeof x==='object'&&!Array.isArray(x)?x:{};})(),
    theme:safeGet('theme')||'paper',
    fontSize:Math.min(27,Math.max(15,safeInt(safeGet('fontSize'),19))),
    lineHeight:Math.min(2.4,Math.max(1.45,safeInt(safeGet('lineHeight'),1.90))),
    face:safeGet('face')||'serif',
    draft:safeGet('draft')||{title:'',body:''},
    musicPlaying:false, musicVolume:Math.min(1,Math.max(0,safeInt(safeGet('musicVolume'),0.38))),
    auditYear:'2018',auditStatus:'missing',auditSearch:'',auditLimit:30,
    auditCloudStatus:'Chưa xác minh đồng bộ Google Sheets · xem số liệu từ JSON và bản lưu trên thiết bị'
  };
  // Voice list: all poems with preserved text, chronological oldest -> newest.
  // Native Android uses TextToSpeech, web browsers use speechSynthesis as a fallback.
  const V={queue:[],index:0,chunks:[],chunk:0,active:false,paused:false,
    rate:(()=>{const v=safeGet('voiceRate');return Math.max(0.6,Math.min(1.5,(v===null||!Number.isFinite(Number(v)))?0.85:Number(v)));})(),
    volume:(()=>{const v=safeGet('voiceVolume');return Math.max(0,Math.min(1,(v===null||!Number.isFinite(Number(v)))?1:Number(v)));})(),
    autoNext:safeGet('voiceAutoNext')!==false,
    mode:null,poll:null,awaiting:false,seenSpeaking:false,chunkStarted:0,readySince:0,
    utterance:null,token:0,musicWasPlaying:false,webTimer:null,
    kind:'poem',webVoiceKey:(()=>{const saved=safeGet('webVoiceKey');return typeof saved==='string'?saved:'';})()};
  const nativeSpeech=()=>{try{return window.SakalisTTS&&typeof window.SakalisTTS.ttsSpeak==='function'?window.SakalisTTS:null;}catch{return null;}};
  const browserSpeech=()=>typeof window.speechSynthesis!=='undefined'&&typeof window.SpeechSynthesisUtterance!=='undefined';
  const voiceSupported=()=>!!nativeSpeech()||browserSpeech();
  // A browser's `utter.lang = "vi-VN"` is only a hint. It does not guarantee
  // a Vietnamese TTS voice. Never let an English/system-default voice read Vietnamese.
  const webVoiceId=voice=>String(voice.voiceURI||voice.name||'')+'|'+String(voice.lang||'');
  function availableVietnameseVoices(){
    if(!browserSpeech())return [];
    // Some Windows engines expose Microsoft An by name with an empty lang field.
    // Still never select an unverified English/default voice.
    try{return (speechSynthesis.getVoices()||[]).filter(v=>
      /^vi(?:-|$)/i.test(String(v.lang||'').trim().replace(/_/g,'-')) ||
      /(?:\bVietnamese\b|Tiếng Việt|Microsoft An\b)/i.test(String(v.name||''))
    );}
    catch{return [];}
  }
  function selectedVietnameseVoice(){
    const voices=availableVietnameseVoices();
    return voices.find(v=>webVoiceId(v)===V.webVoiceKey)
      ||voices.find(v=>/google.*(?:tiếng việt|vietnamese)|(?:tiếng việt|vietnamese).*google/i.test(v.name))
      ||voices.find(v=>v.default)
      ||voices[0]||null;
  }
  function refreshVietnameseVoicePicker(){
    const select=$('#webVoicePicker'),help=$('#webVoiceHelp');
    if(!select)return;
    const voices=availableVietnameseVoices();
    select.disabled=!voices.length;
    select.innerHTML=voices.length
      ?voices.map(v=>`<option value="${escapeHTML(webVoiceId(v))}">${escapeHTML(v.name)} (${escapeHTML(v.lang)})</option>`).join('')
      :'<option value="">Chưa tìm thấy giọng tiếng Việt</option>';
    const current=selectedVietnameseVoice();
    if(current)select.value=webVoiceId(current);
    if(help)help.textContent=voices.length
      ?'Đã nhận '+voices.length+' giọng đọc tiếng Việt. Mày có thể chọn giọng rồi bấm nghe.'
      :'Windows/Chrome chưa cung cấp giọng đọc tiếng Việt cho website. Xem hướng dẫn ngay bên dưới để cài giọng Việt.';
    const guide=$('#webVoiceGuide');if(guide)guide.hidden=!!voices.length;
  }
  function browserVoicesChanged(){
    refreshVietnameseVoicePicker();
    if(V.active&&V.mode==='web'&&V.awaiting&&!V.paused&&selectedVietnameseVoice()){
      if(V.webTimer){clearTimeout(V.webTimer);V.webTimer=null;}
      V.awaiting=false;voiceReadChunk();
    }
  }
  function initBrowserVoices(){
    if(!browserSpeech())return;
    try{
      // Voice enumeration is asynchronous in Chrome/Edge and some Android browsers.
      speechSynthesis.getVoices();
      if(typeof speechSynthesis.addEventListener==='function')speechSynthesis.addEventListener('voiceschanged',browserVoicesChanged);
      else speechSynthesis.onvoiceschanged=browserVoicesChanged;
    }catch(e){console.warn('No browser voice list',e);}
  }
  function waitForVietnameseVoice(){
    V.awaiting=true;voiceUpdate();
    if(V.webTimer)return;
    V.webTimer=setTimeout(()=>{
      V.webTimer=null;
      if(!V.active||V.mode!=='web'||V.paused)return;
      if(selectedVietnameseVoice()){V.awaiting=false;voiceReadChunk();return;}
      voiceStop(false);
      // Explain missing OS voice in the settings panel, without covering the poem with a toast.
      S.settingsOpen=true;settingsUI();
    },3500);
  }

  const ICONS=`
  <svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>
  <symbol id="s-home" viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v11H3V10Z"/><path d="M9 21v-8h6v8"/></symbol>
  <symbol id="s-book" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M8 7h8M8 11h6"/></symbol>
  <symbol id="s-library" viewBox="0 0 24 24"><path d="M3 4v16M7 4v16M12 4v16M16 4l5 16M2 20h20"/></symbol>
  <symbol id="s-heart" viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 1 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></symbol>
  <symbol id="s-heart-fill" viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 1 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" fill="currentColor"/></symbol>
  <symbol id="s-gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .2.2 1.5 1.3-1.5 2.6-1.9-.5a8 8 0 0 1-2.7 1.6l-.4 2h-3l-.5-2a8 8 0 0 1-2.7-1.6l-1.9.5L5 16.5l1.5-1.3a8 8 0 0 1 0-3.1L5 10.8l1.5-2.6 1.9.5a8 8 0 0 1 2.7-1.6l.5-2h3l.4 2a8 8 0 0 1 2.7 1.6l1.9-.5 1.5 2.6-1.5 1.3a8 8 0 0 1-.2 2.9Z" transform="translate(-1 -1) scale(.98)"/></symbol>
  <symbol id="s-search" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="7"/><path d="m16.1 16.1 5 5"/></symbol>
  <symbol id="s-chev-left" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></symbol>
  <symbol id="s-chev-right" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></symbol>
  <symbol id="s-menu" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></symbol>
  <symbol id="s-x" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></symbol>
  <symbol id="s-sliders" viewBox="0 0 24 24"><path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></symbol>
  <symbol id="s-maximize" viewBox="0 0 24 24"><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/></symbol>
  <symbol id="s-minimize" viewBox="0 0 24 24"><path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"/></symbol>
  <symbol id="s-shuffle" viewBox="0 0 24 24"><path d="m18 14 4 4-4 4M2 4h3c6 0 7 14 14 14h3M18 2l4 4-4 4M2 20h3c3 0 4-3 6-6m3-4c1-3 3-4 5-4h3"/></symbol>
  <symbol id="s-check" viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/></symbol>
  <symbol id="s-check-circle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></symbol>
  <symbol id="s-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7h.01"/></symbol>
  <symbol id="s-link" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.8 1.8M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 1 0 7.1 7.1l1.8-1.8"/></symbol>
  <symbol id="s-moon" viewBox="0 0 24 24"><path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/></symbol>
  <symbol id="s-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></symbol>
  <symbol id="s-feather" viewBox="0 0 24 24"><path d="M20 3C10 2 4 7 4 16l-2 5 5-2c9 0 14-6 13-16ZM5 19l11-11"/></symbol>
  <symbol id="s-file" viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM14 3v6h6M9 13h7M9 17h6"/></symbol>
  <symbol id="s-alert" viewBox="0 0 24 24"><path d="M12 3 2 21h20L12 3ZM12 10v4m0 4h.01"/></symbol>
  <symbol id="s-list" viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></symbol>
  <symbol id="s-download" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></symbol>
  <symbol id="s-arrow" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></symbol>
  <symbol id="s-eye" viewBox="0 0 24 24"><path d="M2 12c2.7-4.5 6-7 10-7s7.3 2.5 10 7c-2.7 4.5-6 7-10 7S4.7 16.5 2 12Z"/><circle cx="12" cy="12" r="3"/></symbol>
  <symbol id="s-trophy" viewBox="0 0 24 24"><path d="M7 3h10v9a5 5 0 0 1-10 0V3ZM7 5H3v4c0 3 2 5 5 5M17 5h4v4c0 3-2 5-5 5M12 17v4M8 21h8"/></symbol>
  <symbol id="s-chart" viewBox="0 0 24 24"><path d="M3 20.5h18M6 17v-6m6 6V5m6 12V9"/></symbol>
  <symbol id="s-music" viewBox="0 0 24 24"><path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/></symbol>
  <symbol id="s-volume" viewBox="0 0 24 24"><path d="M5 9H2v6h3l6 5V4L5 9ZM15 9a5 5 0 0 1 0 6M18 6a9 9 0 0 1 0 12"/></symbol>
  <symbol id="s-play" viewBox="0 0 24 24"><path d="m8 5 11 7-11 7V5Z" fill="currentColor" stroke="none"/></symbol>
  <symbol id="s-pause" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="3"/></symbol>
  <symbol id="s-stop" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/></symbol>
  <symbol id="s-skip-next" viewBox="0 0 24 24"><path d="m4 5 11 7-11 7V5ZM20 5v14"/></symbol>
  <symbol id="s-skip-prev" viewBox="0 0 24 24"><path d="m20 5-11 7 11 7V5ZM4 5v14"/></symbol>
  <symbol id="s-music-off" viewBox="0 0 24 24"><path d="M9 10V5l12-2v13M9 9l12-2M3 3l18 18"/><ellipse cx="6" cy="18" rx="3" ry="2"/></symbol>
  <symbol id="s-history" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2"/></symbol>
  </defs></svg>`;
  const icon = (name,cls='')=>`<svg class="icon ${cls}" aria-hidden="true"><use href="#s-${name}"></use></svg>`;
  const keyOf = p=>Number(p.id);
  // Composition year strictly follows the start date; never infer it from the finish date.
  const compositionYear = p => { const match=String(p.started_at||'').match(/^(\d{4})(?=-|T|$)/); return match?match[1]:null; };
  const yearOf = p=>compositionYear(p)||'—';
  const isLost = p=>p.storage==='mất bản viết tay';
  const hasText = p=>typeof p.content==='string' && p.content.trim().length>0;
  const bookLabel = p => p.collection||'Chưa xếp tập';
  const isRead = p=>S.finished.has(keyOf(p));
  // View counters belong to THIS device only, never to the poem's archive source.
  const viewCount=p=>Math.max(0,Math.floor(Number(S.poemViews[String(typeof p==='object'?p.id:p)]||0)));
  function recordPoemView(id){
    const key=String(id);S.poemViews[key]=Math.min(999999999,viewCount(id)+1);
    safeSet('poemViews',S.poemViews);
  }
  const viewRanking=()=>S.poems.filter(p=>viewCount(p)>0).sort((a,b)=>viewCount(b)-viewCount(a)||String(a.started_at||'').localeCompare(String(b.started_at||''))||a.id-b.id);
  const totalViews=()=>Object.values(S.poemViews).reduce((n,v)=>n+(Number.isFinite(Number(v))?Math.max(0,Math.floor(Number(v))):0),0);
  function dailyRecommendations(){
    const key=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const hash=text=>{let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return h>>>0;};
    return S.poems.filter(hasText).map(p=>({p,h:hash(key+':'+p.id)})).sort((a,b)=>a.h-b.h||a.p.id-b.p.id).slice(0,10).map(x=>x.p);
  }
  // The archive records loss of original text and availability of transcribed text separately.
  // Do not assume every missing end date means the poem was never completed.
  const poemState=p=>hasText(p)?'available':isLost(p)?'lost':'pending';
  const poemStateName=state=>({available:'Có nội dung',pending:'Chưa hoàn thành hoặc chưa xác minh nội dung',lost:'Thất lạc bản viết tay'}[state]);
  function statusDot(p){
    const state=poemState(p),label=poemStateName(state);
    return `<span class="poem-status-dot state-${state}" role="img" aria-label="${label}" title="${label}"><span class="poem-status-dot-core"></span></span>`;
  }
  const poemArtIndex=p=>{let h=Math.imul((Number(p.id)||1)^0x9e3779b9,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);return (h>>>0)%10;};
  function poemCard(p,opts={}){
    const art=poemArtIndex(p),hasCollection=!!tidy(p.collection), date=dateText(p.started_at).split(' · ')[0];
    return `<button type="button" class="poetry-card" data-art="${art}" data-poem="${p.id}" aria-label="Đọc ${escapeHTML(p.title)}, ${escapeHTML(date)}, ${poemStateName(poemState(p))}">
      <span class="poetry-card-head"><span class="poetry-mark">S<span>✳</span></span>${opts.rank!=null?`<span class="poetry-card-rank">${String(opts.rank).padStart(2,'0')}</span>`:''}${statusDot(p)}</span>
      <span class="poetry-card-content"><strong class="poetry-card-title">${escapeHTML(p.title)}</strong><time class="poetry-card-date">${escapeHTML(date)}</time></span>
      <span class="poetry-card-footer">${hasCollection?`<span class="poetry-card-collection" title="Tập thơ: ${escapeHTML(p.collection)}">${icon('library','sm')} ${escapeHTML(p.collection)}</span>`:'<span class="poetry-card-flourish" aria-hidden="true">✦ &nbsp; · &nbsp; ✦</span>'}${opts.views?`<span class="poetry-card-views">${icon('eye','sm')}${formatN(viewCount(p))}</span>`:''}</span>
    </button>`;
  }
  function latestPoems(){
    return [...S.poems].sort((a,b)=>String(b.started_at||'').localeCompare(String(a.started_at||''))||Number(b.id)-Number(a.id)).slice(0,10);
  }
  function renderHome(){
    const rec=dailyRecommendations(),latest=latestPoems(),today=new Intl.DateTimeFormat('vi-VN',{dateStyle:'long',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
    const section=(label,title,caption,items,kind)=>`<section class="home-poems-section" aria-label="${title}">
      <div class="home-section-header"><div><span class="home-section-kicker">${label}</span><h2>${title}</h2><p>${caption}</p></div><span class="home-count">${String(items.length).padStart(2,'0')} / 10</span></div>
      <div class="poetry-card-grid home-${kind}">${items.map(p=>poemCard(p)).join('')}</div>
    </section>`;
    $('#mainContent').innerHTML=`<section class="library-view home-view"><div class="library-inner home-inner">
      <div class="library-overline"><span class="rule"></span><span>SAKALIS · MỘT KHOẢNG LẶNG DÀNH CHO THƠ</span></div>
      <div class="home-hero"><div class="home-hero-copy"><span class="home-hero-eyebrow">YOUR QUIET CORNER · ${escapeHTML(today)}</span>
        <h1>Hôm nay, <em>đọc một bài thơ.</em></h1><p>Những câu chữ được giữ lại qua năm tháng, để ta tình cờ gặp lại vào một ngày thật chậm.</p>
        <div class="home-hero-actions"><button data-view="library" type="button" class="home-hero-primary">Khám phá bài thơ ${icon('arrow','sm')}</button><button data-view="books" type="button" class="home-hero-secondary">Các tập thơ ${icon('library','sm')}</button></div>
      </div><div class="home-hero-art" aria-hidden="true"><span class="home-art-script">Sakalis</span><span class="home-art-line">words to keep</span><div class="home-art-orbit"></div></div></div>
      <div class="home-state-legend" aria-label="Chú giải tình trạng thơ"><span>${statusDot({content:'Có nội dung'})} Có nội dung</span><span>${statusDot({storage:'còn bản lưu'})} Chưa hoàn thành / chưa xác minh</span><span>${statusDot({storage:'mất bản viết tay'})} Thất lạc</span></div>
      ${section('MỖI NGÀY MỘT KHÁM PHÁ','10 bài thơ gợi ý hôm nay','Chọn ngẫu nhiên từ những tác phẩm còn nội dung · đổi theo ngày.',rec,'daily')}
      ${section('THEO DÒNG THỜI GIAN','10 bài thơ mới nhất','Sắp theo ngày bắt đầu sáng tác được ghi nhận trong thư viện.',latest,'latest')}
      <div class="home-next"><span>✧ &nbsp; Có những câu thơ chờ được đọc lại.</span><button data-view="library" type="button">Xem tất cả bài thơ ${icon('arrow','sm')}</button></div>
    </div></section>`;
  }
  function renderRanking(){
    const all=viewRanking();
    $('#mainContent').innerHTML=`<section class="library-view ranking-view"><div class="library-inner"><div class="library-overline"><span class="rule"></span><span>SAKALIS · DẤU CHÂN NGƯỜI ĐỌC</span></div><span class="books-eyebrow">${icon('trophy','sm')} BẢNG XẾP HẠNG</span><h1 class="library-title">Những bài thơ được đọc nhiều.</h1><p class="library-desc">Thống kê trên thiết bị này. Mỗi lần mở một bài để đọc được tính một lượt; Voice tự chuyển bài không tự tăng lượt xem.</p><div class="ranking-totals"><div><strong>${formatN(totalViews())}</strong><small>Tổng lượt xem</small></div><div><strong>${formatN(all.length)}</strong><small>Bài đã được mở</small></div></div>${all.length?`<div class="ranking-grid poetry-card-grid">${all.slice(0,100).map((p,i)=>poemCard(p,{rank:i+1,views:true})).join('')}</div>${all.length>100?`<p class="ranking-footer">Đang hiển thị 100 bài có nhiều lượt xem nhất trong ${formatN(all.length)} bài đã mở.</p>`:''}`:'<div class="discovery-empty">Chưa có lượt xem trên điện thoại này. Mở một bài để tạo lượt xem đầu tiên.</div>'}<div class="ranking-footer">Dữ liệu nằm trong bộ nhớ ứng dụng; không được chia sẻ giữa các thiết bị.</div></div></section>`;
  }
  const dateText = value => {
    if(!value) return 'Chưa ghi';
    const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if(!m)return String(value);
    return `${m[3]}/${m[2]}/${m[1]}${m[4]?` · ${m[4]}:${m[5]}`:''}`;
  };
  const dateShort = value=>value?.slice(0,4)||'—';
  const setPrefs=()=>{
    document.body.dataset.theme=S.theme;
    document.documentElement.style.setProperty('--reading-size',S.fontSize+'px');
    document.documentElement.style.setProperty('--reading-line',S.lineHeight);
    document.documentElement.style.setProperty('--reading-face',S.face==='sans'?'-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif':'"Times New Roman",Cambria,"Noto Serif",Georgia,serif');
  };
  const getPoem=()=>S.byId.get(Number(S.currentId));
  // Google Sheets is authoritative for new/edited/deleted poems.
  // The bundled catalogue is a read-only fallback if remote access fails.
  function applyCloudPoems(changes,persist=true){
    if(!Array.isArray(changes))return;
    const byId=new Map((S.basePoems||[]).map(p=>[p.id,p]));
    for(const patch of changes){
      if(!patch||!Number.isSafeInteger(Number(patch.id))||Number(patch.id)<1)continue;
      const id=Number(patch.id);
      // Soft-deleted poems must not reappear from the bundled offline JSON.
      if(patch.deletedAt){byId.delete(id);continue;}
      const orig=byId.get(id)||{id,source_id:null,source_file:null,source_paragraph:null,note:''};
      if(typeof patch.title!=='string'||!patch.title.trim())continue;
      const result={...orig,...patch,id,title:patch.title.trim(),content:typeof patch.content==='string'?patch.content:null};
      byId.set(id,result);
    }
    S.poems=[...byId.values()];S.byId=byId;
    S.sorted=[...S.poems].sort((a,b)=>(a.started_at||'').localeCompare(b.started_at||'')||a.id-b.id);
    if(S.view==='read' && S.currentId!==null && !S.byId.has(Number(S.currentId))){S.currentId=S.sorted.find(hasText)?.id||S.sorted[0]?.id||null;S.view='home';history.replaceState(null,'',location.pathname+'?view=home');}
    sortGroups();
    if(persist)safeSet('cloudPoems',changes);
    if($('#shell')){renderSidebarControls();renderSideList();renderView();}
  }
  window.addEventListener('sakalis:cloud:poems',e=>applyCloudPoems(e.detail?.poems));
  window.addEventListener('sakalis:cloud:status',e=>{
    const d=e.detail||{};
    S.auditCloudStatus=d.status==='server'
      ?'Đã đồng bộ Google Sheets trong phiên này'
      :d.status==='cache'?'Đang lấy cập nhật từ Google Sheets · hiện hiển thị bản lưu gần nhất'
      :d.status==='error'?'Không đọc được Google Sheets · dữ liệu có thể chưa cập nhật'
      :'Khách đọc miễn phí · dùng dữ liệu công khai từ Google Sheets';
    const label=$('#auditCloudStatus');if(label)label.textContent=S.auditCloudStatus;
  });

  function sortGroups(){
    const map=new Map();
    for(const p of S.poems){const label=p.collection; if(!label)continue;const key=normalize(label);if(!map.has(key))map.set(key,{key,name:label,count:0,poems:[]});const g=map.get(key);g.count++;g.poems.push(p); if(label.length<g.name.length)g.name=label;}
    S.groups=[...map.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'vi'));
  }
  function matches(p, fullText=false){
    if(S.filter==='available'&&!hasText(p))return false;
    if(S.filter==='lost'&&!isLost(p))return false;
    if(S.filter==='saved'&&!S.bookmarks.has(keyOf(p)))return false;
    if(S.filter==='history'&&!S.history.includes(keyOf(p)))return false;
    if(S.filter==='unverified'&&(hasText(p)||isLost(p)))return false;
    if(S.collection!=='all' && normalize(bookLabel(p))!==S.collection)return false;
    if(S.yearFilter!=='all' && (compositionYear(p)||'unknown')!==S.yearFilter)return false;
    if(S.search){const q=normalize(S.search);if(normalize(`${p.title} ${p.collection||''} ${yearOf(p)}`).includes(q))return true;if(fullText&&q.length>2&&hasText(p))return containsPoetry(p,q);return false;}
    return true;
  }
  function filtered(fullText=true){const items=S.poems.filter(p=>matches(p,fullText));
    if(S.sort==='oldest')items.sort((a,b)=>(a.started_at||'').localeCompare(b.started_at||''));
    else if(S.sort==='title')items.sort((a,b)=>a.title.localeCompare(b.title,'vi'));
    else items.sort((a,b)=>(b.started_at||'').localeCompare(a.started_at||''));
    return items;
  }
  function recentList(){return S.sorted;}
  function related(p){return S.sorted.filter(q=>q.id!==p.id && (p.collection && normalize(q.collection)===normalize(p.collection) || yearOf(p)===yearOf(q) && hasText(q))).slice(0,3);}
  function bootShell(){
    $('#app').className='';$('#app').innerHTML=ICONS+`
    <div class="app-shell" id="shell">
      <nav class="rail" id="primaryNav" aria-label="Điều hướng chính">
        <a href="./index.html?view=home" class="rail-brand" data-view="home" title="Về trang chủ Sakalis">
          <span class="rail-brand-symbol">S<span>✳</span></span>
          <span class="rail-brand-copy"><strong>sakalis<sup>✦</sup></strong><small>Một khoảng lặng, dành cho thơ.</small></span>
        </a>
        <div class="rail-nav-heading">THƯ VIỆN SAKALIS</div>
        <div class="rail-icons">
          <button type="button" class="rail-link" data-view="home" title="Trang chủ" aria-label="Trang chủ Sakalis">${icon('home','lg')}<span class="rail-label">Trang chủ</span></button>
          <button type="button" class="rail-link" data-view="library" title="Danh sách bài thơ" aria-label="Danh sách bài thơ">${icon('list','lg')}<span class="rail-label">Bài thơ</span></button>
          <button type="button" class="rail-link" data-view="books" title="Các tập thơ" aria-label="Các tập thơ">${icon('library','lg')}<span class="rail-label">Tập thơ</span></button>
          <span class="rail-divider" aria-hidden="true"></span>
          <button type="button" class="rail-link" data-view="read" title="Phòng đọc" aria-label="Phòng đọc">${icon('book','lg')}<span class="rail-label">Phòng đọc</span></button>
          <button type="button" class="rail-link" data-view="saved" title="Tác phẩm đã lưu" aria-label="Tác phẩm đã lưu">${icon('heart','lg')}<span class="rail-label">Đã lưu</span></button>
          <button type="button" class="rail-link" data-view="history" title="Đã đọc gần đây" aria-label="Đã đọc gần đây">${icon('history','lg')}<span class="rail-label">Gần đây</span></button>
          <span class="rail-divider" aria-hidden="true"></span>
          <button type="button" class="rail-link" data-view="ranking" title="Xếp hạng lượt đọc" aria-label="Bảng xếp hạng lượt đọc">${icon('trophy','lg')}<span class="rail-label">Xếp hạng</span></button>
          <button type="button" class="rail-link" data-view="stats" title="Thống kê tác phẩm" aria-label="Thống kê tác phẩm">${icon('chart','lg')}<span class="rail-label">Thống kê</span></button>
          <button type="button" class="rail-link" data-view="studio" title="Phòng sáng tác" aria-label="Phòng sáng tác">${icon('feather','lg')}<span class="rail-label">Phòng sáng tác</span></button>
        </div>
        <div class="rail-bottom"><button class="rail-link" type="button" data-action="settings" title="Cài đặt đọc" aria-label="Mở cài đặt đọc">${icon('sliders','lg')}<span class="rail-label">Cài đặt đọc</span></button></div>
        <div class="rail-caption" aria-hidden="true">S A K A L I S · THƠ VÀ KÝ ỨC</div>
      </nav>
      <main class="main-shell" id="main-shell">
        <header class="topbar"><div class="topbar-start">
          <button class="icon-btn nav-back" data-action="back" type="button" title="Quay l&#7841;i" aria-label="Quay l&#7841;i">${icon('chev-left')}</button>
          <button class="nav-home" data-action="home" type="button" title="Trang ch&#7911;" aria-label="V&#7873; trang ch&#7911;">${icon('home','sm')}<span>Trang ch&#7911;</span></button>
          <button class="icon-btn mobile-menu" data-action="sidebar" title="Menu" aria-label="Mở menu điều hướng" aria-expanded="false" aria-controls="primaryNav">${icon('menu')}</button>
          <span class="mobile-top-brand">sakalis</span>
          <span class="topbar-section" id="topSection">PHÒNG ĐỌC</span><span class="topbar-slash">/</span><span class="topbar-detail" id="topDetail">Chậm lại một chút, và đọc</span>
        </div><div class="top-actions">
          <span class="build-pill" title="Sakalis · Thư viện thơ">SAKALIS</span><span class="top-hint">${formatN(S.poems.length)} tác phẩm</span>
          <button class="icon-btn top-books" type="button" data-view="books" title="Tủ sách" aria-label="Mở tủ sách">${icon('library')}</button>
          <button class="icon-btn top-ranking" data-view="ranking" type="button" title="Bảng xếp hạng lượt xem" aria-label="Bảng xếp hạng">${icon('trophy')}</button>
          <button class="icon-btn top-stats" type="button" data-view="stats" title="Thống kê và báo cáo nội dung" aria-label="Thống kê và báo cáo">${icon('chart')}</button>
          <button class="icon-btn music-toggle" id="musicToggle" data-action="music" type="button" title="Bật nhạc nền" aria-label="Bật nhạc nền" aria-pressed="false">${icon('music-off')}</button>
          <button class="icon-btn" type="button" data-action="focus" title="Chế độ tập trung" aria-label="Chế độ tập trung">${icon('maximize')}</button>
          <button class="icon-btn top-bookmark" id="topBookmark" type="button" data-action="bookmark" title="Lưu bài thơ" aria-label="Lưu bài thơ">${icon('heart')}</button>
          <button class="icon-btn" type="button" data-action="random" title="Đọc ngẫu nhiên" aria-label="Đọc bài ngẫu nhiên">${icon('shuffle')}</button>
          <button class="icon-btn" type="button" data-action="settings" title="Cài đặt đọc" aria-label="Mở cài đặt đọc">${icon('sliders')}</button>
        </div></header>
        <div class="main-content" id="mainContent"></div>
      </main>
      <aside class="inspector" id="inspector" aria-label="Chi tiết tác phẩm"></aside>
    </div><nav class="mobile-bottom-nav" aria-label="Thanh &#273;i&#7873;u h&#432;&#7899;ng">
      <button type="button" data-action="home" class="mobile-tab" data-tab="home">${icon('home')}<span>Trang ch&#7911;</span></button>
      <button type="button" data-view="library" class="mobile-tab" data-tab="library">${icon('list')}<span>B&#224;i th&#417;</span></button>
      <button type="button" data-view="books" class="mobile-tab" data-tab="books">${icon('library')}<span>Tập thơ</span></button>
      <button type="button" data-view="saved" class="mobile-tab" data-tab="saved">${icon('heart')}<span>&#272;&#227; l&#432;u</span></button>
      <button type="button" data-view="history" class="mobile-tab" data-tab="history">${icon('history')}<span>G&#7847;n &#273;&#226;y</span></button>
    </nav><section class="voice-player" id="voicePlayer" aria-label="Trình đọc thơ bằng giọng nói" hidden>
      <div class="voice-primary"><div class="voice-player-icon">${icon('volume')}</div><div class="voice-info"><span id="voiceCount">Đọc thơ bằng giọng Việt</span><strong id="voiceTitle">Chưa bắt đầu</strong></div><div class="voice-rate"><button type="button" data-action="voice-slower" title="Đọc chậm hơn" aria-label="Đọc chậm hơn">−</button><span id="voiceRateValue">0.85×</span><button type="button" data-action="voice-faster" title="Đọc nhanh hơn" aria-label="Đọc nhanh hơn">+</button></div></div>
      <div class="voice-controls"><button type="button" data-action="settings" title="Âm lượng và tốc độ đọc" aria-label="Cài đặt âm thanh">${icon('sliders')}</button><button type="button" data-action="voice-prev" aria-label="Đọc bài trước">${icon('skip-prev')}</button><button type="button" class="voice-main" id="voicePause" data-action="voice-pause" aria-label="Tạm dừng hoặc đọc tiếp">${icon('pause')}</button><button type="button" data-action="voice-next" aria-label="Đọc bài tiếp">${icon('skip-next')}</button><button type="button" data-action="voice-stop" aria-label="Dừng đọc">${icon('stop')}</button></div>
    </section><audio id="backgroundAudio" src="./assets/audio/sakalis-background.mp3" loop preload="none" aria-label="Nhạc nền thư viện"></audio><button type="button" class="shade" data-action="sidebar" aria-label="Đóng menu điều hướng"></button><div class="settings-popover" id="settings" hidden></div><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
    setPrefs();renderView();initMusic();
  }
  // V2.5: the redundant left poem list was removed. Catalogue controls live in the main library.
  function renderSidebarControls(){}
  function renderSideList(){}
  function navSnapshot(){
    return {view:S.view,currentId:S.currentId,collection:S.collection,yearFilter:S.yearFilter,filter:S.filter,search:S.search};
  }
  function rememberNav(){
    const previous=navSnapshot(),last=S.navStack[S.navStack.length-1];
    if(!last||JSON.stringify(last)!==JSON.stringify(previous))S.navStack.push(previous);
    if(S.navStack.length>75)S.navStack.shift();
  }
  function closePanels(){
    S.settingsOpen=false;settingsUI();S.sidebarOpen=false;document.body.classList.remove('sidebar-open');const menu=$('.mobile-menu');if(menu)menu.setAttribute('aria-expanded','false');
    if(S.focus){S.focus=false;document.body.classList.remove('focus-mode');}
  }
  function goHome(){
    S.navStack=[];closePanels();S.collection='all';S.yearFilter='all';S.filter='all';S.search='';
    S.view='home';renderSidebarControls();renderSideList();renderView();updateURL(true);
  }
  function goBack(){
    if(S.settingsOpen){S.settingsOpen=false;settingsUI();return;}
    if(S.sidebarOpen){toggleSidebar();return;}
    if(S.focus){S.focus=false;document.body.classList.remove('focus-mode');paginateSoon();return;}
    if(S.navStack.length){
      const previous=S.navStack.pop();Object.assign(S,previous);closePanels();
      renderSidebarControls();renderSideList();renderView();updateURL();return;
    }
    if(S.view!=='home'){goHome();return;}
    toast('B\u1ea1n \u0111ang \u1edf Trang ch\u1ee7.');
  }
  window.sakalisAndroidBack=goBack;
  function setView(view,{push=true}={}){
    if(push&&S.view!==view)rememberNav();
    S.view=view;closePanels();
    if(view==='saved') S.filter='saved';else if(view==='history') S.filter='history';
    else if(S.filter==='saved'||S.filter==='history')S.filter='all';
    renderSidebarControls();renderSideList();renderView();if(push)updateURL(true);
  }
  function updateURL(push=false){
    const q=new URLSearchParams();if(S.view==='read')q.set('poem',String(S.currentId));else q.set('view',S.view);if(S.collection!=='all'&&['library','collection'].includes(S.view))q.set('collection',S.collection);if(S.view==='library'&&S.yearFilter!=='all')q.set('year',S.yearFilter);
    const url=location.pathname+'?'+q.toString();try{history[push?'pushState':'replaceState']({},'',url);}catch{}
  }
  function openPoem(id,{push=true,countView=true}={}){
    const p=S.byId.get(Number(id));if(!p)return;
    if(push&&(S.view!=='read'||S.currentId!==keyOf(p)))rememberNav();
    if(countView && (S.view!=='read'||S.currentId!==keyOf(p)))recordPoemView(p.id);
    if(S.currentId!==keyOf(p))S.readerPane='poem';
    S.currentId=keyOf(p);S.view='read';S.page=0;S.pages=[];safeSet('lastPoem',S.currentId);
    S.history=[S.currentId,...S.history.filter(x=>x!==S.currentId)].slice(0,150);safeSet('history',S.history);
    S.sidebarOpen=false;document.body.classList.remove('sidebar-open');const menu=$('.mobile-menu');if(menu)menu.setAttribute('aria-expanded','false');
    renderSideList();renderView();if(push)updateURL(true);
  }
  function topbar(){
    const titles={home:'TRANG CHỦ',read:'PHÒNG ĐỌC',books:'TỦ SÁCH',ranking:'XẾP HẠNG LƯỢT XEM',stats:'THỐNG KÊ & BÁO CÁO',collection:'MỤC LỤC TẬP THƠ',library:'DANH SÁCH THƠ',saved:'ĐÃ LƯU',history:'GẦN ĐÂY',studio:'PHÒNG VIẾT'};
    $('#topSection').textContent=titles[S.view]||'SAKALIS';
    document.title=(S.view==='read'&&getPoem()?getPoem().title+' · SAKALIS':'SAKALIS · '+(titles[S.view]||'Phòng đọc thơ'));
    $('#topDetail').textContent=S.view==='read'?(getPoem()?.title||'Đọc thơ'):S.view==='home'?'Gợi ý mỗi ngày và những bài thơ mới nhất':S.view==='books'?'Những tập thơ được đóng thành sách':S.view==='ranking'?'Những bài thơ được mở nhiều trên thiết bị này':S.view==='stats'?'Thống kê năm sáng tác và báo cáo đối soát':S.view==='collection'?(S.groups.find(g=>g.key===S.collection)?.name||'Mục lục'):S.view==='library'?'Những bài thơ được giữ lại':S.view==='saved'?'Những bài thơ yêu thích':S.view==='history'?'Dấu trang đã đi qua':'Một trang giấy mới';
    $$('.rail-link[data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===S.view));
    $$('.mobile-tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===S.view));
    const back=$('.nav-back');if(back)back.disabled=S.view==='home'&&!S.navStack.length&&!S.sidebarOpen&&!S.settingsOpen;
    const b=$('#topBookmark');b.classList.toggle('selected',S.view==='read'&&S.bookmarks.has(S.currentId));b.disabled=S.view!=='read';b.innerHTML=icon(S.bookmarks.has(S.currentId)?'heart-fill':'heart');
  }
  function renderView(){
    topbar();
    const scrollRoot=$('#mainContent');
    if(scrollRoot)scrollRoot.classList.toggle('sakalis-longform-scroll',S.view==='read');
    if(S.view==='read')renderReader();
    else if(S.view==='studio')renderStudio();
    else if(S.view==='home')renderHome();
    else if(S.view==='books')renderBooks();
    else if(S.view==='stats')renderStats();
    else if(S.view==='ranking')renderRanking();
    else if(S.view==='collection')renderCollection();
    else renderLibrary();
    renderInspector();
  }
  function renderReader(){
    const p=getPoem();if(!p)return;
    const hasProse=!!companionProse(p);
    if(!hasProse)S.readerPane='poem';
    const pTitle=escapeHTML(p.title);
    const container=$('#mainContent');
    container.classList.add('sakalis-longform-scroll');
    container.innerHTML=`<section class="sakalis-longform-reader ${hasProse?'reader-has-prose':'reader-poem-only'}" aria-label="Phòng đọc Sakalis">
      <div class="reader-toolbar sakalis-longform-toolbar"><div class="reader-breadcrumb">${icon('book','sm')}${p.collection?`<button class="breadcrumb-book" type="button" data-book="${escapeHTML(normalize(p.collection))}" title="Mở tập thơ">${escapeHTML(p.collection)}</button>`:`<span>${escapeHTML(bookLabel(p))}</span>`}<span> / </span><strong>${pTitle}</strong></div>
      <div class="sakalis-longform-toolbar-actions"><span class="sakalis-longform-mark">ĐỌC LIỀN MẠCH · v3.0</span><div class="reader-tools"><button type="button" class="cloud-edit-current" data-action="edit-current" title="Sửa nội dung trong phòng sáng tác">${icon('feather','sm')}<span>Biên tập</span></button><button type="button" class="icon-btn reader-save-btn ${S.bookmarks.has(S.currentId)?'selected':''}" id="readerBookmark" data-action="bookmark" aria-label="Lưu bài thơ" aria-pressed="${S.bookmarks.has(S.currentId)}" title="Lưu bài thơ">${icon(S.bookmarks.has(S.currentId)?'heart-fill':'heart','sm')}</button><button type="button" class="icon-btn" data-action="share" title="Sao chép liên kết bài" aria-label="Sao chép liên kết">${icon('link','sm')}</button></div></div></div>
      ${hasProse?`<div class="reader-panel-switch sakalis-longform-switch" role="tablist" aria-label="Chọn bản để đọc"><button type="button" role="tab" aria-selected="${S.readerPane==='poem'}" data-action="show-poem" class="${S.readerPane==='poem'?'active':''}">Thơ gốc</button><button type="button" role="tab" aria-selected="${S.readerPane==='prose'}" data-action="show-prose" class="${S.readerPane==='prose'?'active':''}">Văn xuôi</button></div>`:''}
      <div class="sakalis-longform-columns ${hasProse?'has-prose':''}" data-active-pane="${S.readerPane}">
        <article class="sakalis-longform-article sakalis-longform-poem" id="paperSheet" aria-label="Bài thơ ${pTitle}">
          <div class="sakalis-longform-overline"><span>SAKALIS · THƠ & KÝ ỨC</span><span>${escapeHTML(yearOf(p))}</span></div>
          <header class="sakalis-longform-heading poem-heading"><div class="poem-context">${escapeHTML(p.collection||'Tác phẩm độc lập')}</div><h1 class="sakalis-longform-title">${pTitle}</h1><div class="poem-composed">${escapeHTML(dateText(p.started_at))}${p.ended_at?' — '+escapeHTML(dateText(p.ended_at)):''}</div><div class="poem-view-count">${icon('eye','sm')} ${formatN(viewCount(p))} lượt xem trên thiết bị</div><button type="button" class="reader-listen-btn" data-action="voice-poem" aria-label="Đọc bài thơ gốc bằng giọng nói">${icon('volume','sm')} <span>Nghe bài thơ</span></button><div class="ornament"><span>✦</span></div></header>
          <div class="sakalis-longform-poem-body" id="poemLines" aria-label="Nội dung bài thơ gốc"></div>
          <div class="sakalis-longform-end" aria-hidden="true">✦</div>
        </article>
        ${renderProseCompanion(p)}
      </div>
      <footer class="reader-bottom sakalis-longform-footer" style="position:relative;padding-bottom:17px"><small style="position:absolute;bottom:1px;right:5px;font:11px system-ui;opacity:.72">v3.2.1</small><div class="page-side"><button type="button" class="nav-button" data-action="prev" title="Đọc bài thơ trước">${icon('chev-left')}<span>Bài trước</span></button></div>
      <div class="reader-bottom-center"><div class="reader-progress" id="readerProgress" role="progressbar" aria-label="Tiến độ cuộn trang đọc" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="readerProgressBar" style="width:0%"></span></div><div class="page-indicator" id="pageIndicator">Cuộn xuống để đọc</div></div>
      <div class="page-side"><button type="button" class="nav-button" data-action="next" title="Đọc bài thơ kế tiếp"><span>Bài tiếp</span>${icon('chev-right')}</button></div></footer>
    </section>`;
    container.scrollTop=0;
    requestAnimationFrame(()=>paginate(p));
  }
  function tokenNode(token){
    const d=document.createElement('div');d.className=token===''?'stanza-space':'verse-line';
    if(token!=='')d.textContent=token;return d;
  }
  // One continuous reader scroll: verses and prose are never clipped.
  function paginate(p,keepPosition=false){
    const page=$('#paperSheet'),body=$('#poemLines'),stage=$('#mainContent');
    if(!page||!body||!stage||S.view!=='read'||getPoem()?.id!==p.id)return;
    const oldScroll=stage.scrollTop;
    page.classList.remove('scroll-mode','compact');
    S.pages=[];S.page=0;
    if(!hasText(p)){
      body.innerHTML=`<div class="empty-manuscript"><div class="empty-symbol">${icon(isLost(p)?'file':'info','xl')}</div><h2>${isLost(p)?'Một bản thảo đã thất lạc':'Nội dung đang được đối chiếu'}</h2><p>${isLost(p)?'Bài thơ này đã được xác nhận hoàn thành, nhưng bản viết tay hiện không còn lưu giữ. Tên bài và thời điểm sáng tác vẫn được bảo tồn.':'Bài thơ có ghi nhận bản lưu, nhưng nội dung chưa được trích xuất đủ chắc chắn để hiển thị. Không dùng văn bản của bài khác thay thế.'}</p>${p.source_file?`<div class="source-detail">Nguồn đối chiếu: ${escapeHTML(p.source_file)}</div>`:''}</div>`;
    }else{
      const tokens=p.content.replace(/\r\n?/g,'\n').trim().split('\n');
      const fragment=document.createDocumentFragment();for(const t of tokens)fragment.appendChild(tokenNode(t));
      body.replaceChildren(fragment);
    }
    requestAnimationFrame(()=>{
      if(S.view!=='read'||getPoem()?.id!==p.id)return;
      // When opening an article always display the beginning; old versions
      // stored a scroll ratio from the clipped inner textarea-like box.
      stage.scrollTop=keepPosition?oldScroll:0;
      updateReadProgress();
    });
  }
  function setReaderPanel(kind){
    if(!['poem','prose'].includes(kind))return;
    if(kind==='prose'&&!$('#proseBody'))return;
    S.readerPane=kind;
    const wrap=$('.sakalis-longform-columns');if(wrap)wrap.dataset.activePane=kind;
    $$('.reader-panel-switch [role="tab"]').forEach(btn=>{
      const active=btn.dataset.action==='show-'+kind;
      btn.classList.toggle('active',active);btn.setAttribute('aria-selected',String(active));
    });
    // On phones the two texts are tabs, both starting at the top of the paper.
    if(window.matchMedia('(max-width:980px)').matches){
      const stage=$('#mainContent');if(stage)stage.scrollTop=0;
    }
    updateReadProgress();
  }
  function updateReadProgress(){
    if(S.view!=='read')return;
    const stage=$('#mainContent');if(!stage)return;
    const total=Math.max(0,stage.scrollHeight-stage.clientHeight);
    const percent=total?Math.round(stage.scrollTop/total*100):100;
    const bar=$('#readerProgressBar'),label=$('#pageIndicator'),meter=$('#readerProgress');
    if(bar)bar.style.width=percent+'%';
    if(label)label.textContent='TRANG ĐỌC · '+percent+'%';
    if(meter)meter.setAttribute('aria-valuenow',String(percent));
    const p=getPoem();if(p){
      S.positions[p.id]={...(S.positions[p.id]||{}),pageRatio:total?stage.scrollTop/total:0};
      safeSet('positions',S.positions);
    }
  }
  function paginateSoon(){clearTimeout(paginateSoon.t);paginateSoon.t=setTimeout(()=>{if(S.view==='read')paginate(getPoem(),true);},70);}
  function neighbor(dir){
    const i=S.sorted.findIndex(p=>keyOf(p)===S.currentId);
    const n=S.sorted[i+dir];if(n)openPoem(n.id);else toast('Đây là bài '+(dir>0?'mới nhất':'đầu tiên')+' trong danh mục.');
  }
  function turn(dir){ if(S.view==='read')neighbor(dir); }
  function toggleBookmark(){
    if(S.view!=='read')return;const id=S.currentId;
    if(S.bookmarks.has(id)){S.bookmarks.delete(id);toast('Đã bỏ khỏi tủ sách yêu thích.');}else{S.bookmarks.add(id);toast('Đã lưu vào tủ sách yêu thích.');}
    safeSet('bookmarks',[...S.bookmarks]);topbar();renderSideList();renderInspector();const readerButton=$('#readerBookmark');if(readerButton){readerButton.classList.toggle('selected',S.bookmarks.has(id));readerButton.innerHTML=icon(S.bookmarks.has(id)?'heart-fill':'heart','sm');readerButton.setAttribute('aria-pressed',String(S.bookmarks.has(id)));}
  }
  function toggleFinished(){
    const id=S.currentId;if(S.finished.has(id)){S.finished.delete(id);toast('Đã bỏ dấu hoàn tất.');}else{S.finished.add(id);toast('Đã đánh dấu đã đọc.');}
    safeSet('finished',[...S.finished]);renderInspector();
  }
  function randomPoem(){const choices=(S.view==='saved'?S.sorted.filter(p=>S.bookmarks.has(p.id)):S.sorted).filter(hasText);if(!choices.length){toast('Chưa có bài nào có nội dung để đọc.');return;}const pick=choices[Math.floor(Math.random()*choices.length)];openPoem(pick.id);}
  function renderInspector(){
    const el=$('#inspector');if(!el)return;
    const p=getPoem();
    if(S.view!=='read'||!p){
      el.innerHTML=`<div class="inspector-kicker"><span>GÓC ĐỌC</span>${icon('info','sm')}</div><div class="inspector-book"><span class="book-monogram">S A K A L I S</span><div class="book-title">Một khoảng lặng dành cho thơ</div><span class="book-bottom">T H Ư   V I Ệ N</span></div>
      <section class="inspector-section"><h3>Thư viện của bạn</h3><div class="meta-row"><span class="meta-label">Tác phẩm</span><span class="meta-value">${formatN(S.poems.length)}</span></div><div class="meta-row"><span class="meta-label">Đã lưu</span><span class="meta-value">${formatN(S.bookmarks.size)}</span></div><div class="meta-row"><span class="meta-label">Đã đọc</span><span class="meta-value">${formatN(S.finished.size)}</span></div></section><p class="source-desc">Sách của bạn luôn ở đây. Dữ liệu thơ được đóng gói cùng ứng dụng; dấu trang và thiết lập đọc lưu trên trình duyệt này.</p><div class="inspector-footer">READ SLOWLY · FEEL DEEPLY</div>`;
      return;
    }
    const matches=related(p);
    el.innerHTML=`<div class="inspector-kicker"><span>TRANG THÔNG TIN</span>${icon('info','sm')}</div>
      <div class="inspector-book"><span class="book-monogram">S A K A L I S</span><div class="book-title">${escapeHTML(p.title)}</div><span class="book-bottom">${escapeHTML(yearOf(p))} · TUYỂN TẬP THƠ</span></div>
      <section class="inspector-section"><h3>Thông tin tác phẩm</h3>
        <div class="meta-row"><span class="meta-label">Mã lưu trữ</span><span class="meta-value">#${escapeHTML(p.id)}</span></div>
        <div class="meta-row"><span class="meta-label">Tập thơ</span><span class="meta-value">${escapeHTML(bookLabel(p))}</span></div>
        <div class="meta-row"><span class="meta-label">Bắt đầu</span><span class="meta-value">${escapeHTML(dateText(p.started_at))}</span></div>
        <div class="meta-row"><span class="meta-label">Kết thúc</span><span class="meta-value ${!p.ended_at?'soft':''}">${escapeHTML(dateText(p.ended_at))}</span></div>
        <div class="meta-row"><span class="meta-label">Lượt xem</span><span class="meta-value">${formatN(viewCount(p))}</span></div>
      </section>
      <section class="inspector-section"><h3>Bản thảo & lưu trữ</h3>
        <div class="source-pill ${isLost(p)?'lost':''}">${icon(isLost(p)?'alert':hasText(p)?'check-circle':'info')}
         <span>${isLost(p)?'Bản viết tay đã thất lạc':hasText(p)?escapeHTML(p.source_file||'Bản lưu đã số hóa'):'Có nguồn · Chưa xác minh văn bản'}</span></div>
        ${!isLost(p)&&p.source_paragraph?`<p class="source-desc">Đoạn nguồn: ${escapeHTML(p.source_paragraph)}</p>`:''}
        ${!hasText(p)&&!isLost(p)?`<p class="source-desc">Có nguồn ghi nhận, nhưng chưa trích xuất chắc chắn nội dung.</p>`:''}
      </section>
      <section class="inspector-section"><h3>Tủ sách của bạn</h3>
         <button type="button" class="studio-btn" data-action="mark-read">${icon(S.finished.has(p.id)?'check-circle':'check','sm')} ${S.finished.has(p.id)?'Đã đọc xong · Bỏ dấu':'Đánh dấu đã đọc'}</button>
      </section>
      ${matches.length?`<section class="inspector-section"><h3>Đọc tiếp</h3><div class="related-list">${matches.map((x,i)=>`<button class="related-item" data-poem="${x.id}" type="button"><span class="related-num">${String(i+1).padStart(2,'0')}</span><span><strong>${escapeHTML(x.title)}</strong><small>${escapeHTML(yearOf(x))} · ${escapeHTML(x.collection||'Bài thơ')}</small></span></button>`).join('')}</div></section>`:''}
      <div class="inspector-footer">SAKALIS · THE MEMORY OF WORDS · v3.2.1</div>`;
  }
  // A collection is a physical book in the UI; a poem is an individual leaf, not another book.
  const bookPalette=name=>{let hash=0;for(const c of normalize(name))hash=(hash*33+c.charCodeAt(0))>>>0;return hash%10;};
  const bookYears=g=>{const years=g.poems.map(yearOf).filter(y=>/^\d{4}$/.test(y)).sort();return years.length?(years[0]===years[years.length-1]?years[0]:years[0]+' — '+years[years.length-1]):'LƯU TRỮ';};
  const bookCover=g=>`<span class="book-volume" data-cover="${bookPalette(g.name)}" aria-hidden="true">
      <span class="book-spine"><span>SAKALIS</span></span><span class="book-pages-edge"></span>
      <span class="book-face"><span class="book-cover-brand">S A K A L I S</span><span class="book-cover-line"></span>
      <span class="book-cover-ornament"><span class="book-cover-orbit"></span><span class="book-cover-symbol">✦</span></span>
      <span class="book-cover-type">TẬP THƠ</span><span class="book-cover-title">${escapeHTML(g.name)}</span>
      <span class="book-cover-footer"><span>SAKALIS EDITION</span><span>${escapeHTML(bookYears(g))}</span></span></span></span>`;
  const bookCard=g=>`<button class="book-item" type="button" data-book="${escapeHTML(g.key)}" title="Mở tập thơ: ${escapeHTML(g.name)}" aria-label="Mở tập thơ ${escapeHTML(g.name)}, ${g.count} bài thơ">
      <span class="book-visual">${bookCover(g)}</span><span class="book-item-meta"><strong>${escapeHTML(g.name)}</strong><small>${formatN(g.count)} bài thơ ${icon('chev-right','sm')}</small></span></button>`;
  function renderBooks(){
    const uncategorized=S.poems.filter(p=>!p.collection).length;
    $('#mainContent').innerHTML=`<section class="library-view books-view"><div class="library-inner">
      <div class="library-overline"><span class="rule"></span><span>THE SAKALIS BOOKCASE · TỦ SÁCH THƠ</span></div>
      <div class="books-heading"><div><span class="books-eyebrow">TẬP THƠ · SAKALIS</span><h1 class="library-title">Tủ sách của những mùa nhớ.</h1><p class="library-desc">Mỗi tập thơ mang tên riêng và một câu chuyện. Chọn một quyển để khám phá những bài thơ bên trong.</p></div>
      <div class="books-summary"><strong>${formatN(S.groups.length)}</strong><span>quyển thơ<br>đã định tên tập</span></div></div>
      <div class="bookcase-toolbar"><label class="bookcase-search">${icon('search','sm')}<input type="search" id="bookSearch" value="${escapeHTML(S.bookQuery)}" placeholder="Tìm tên tập thơ..." aria-label="Tìm tên tập thơ" autocomplete="off" /></label>
      <select id="bookSort" class="select-wide" aria-label="Sắp xếp các tập thơ"><option value="popular">Nhiều bài nhất</option><option value="name">Theo tên tập</option><option value="oldest">Theo năm đầu</option></select></div>
      <div class="bookcase-count" id="bookcaseCount"></div><div class="bookcase-grid" id="bookcaseGrid" aria-label="Các tập thơ dạng quyển sách"></div>
      <button class="books-more" type="button" id="booksMore" data-action="books-more">Xem thêm những quyển sách ${icon('chev-right','sm')}</button>
      <div class="archival-section"><span class="archive-mark">${icon('file','lg')}</span><div><span class="archive-label">KHO BẢN THẢO</span><h2>Những bài thơ chưa xếp tập</h2><p>${formatN(uncategorized)} bài chưa có tên tập xác định trong dữ liệu. Đây là các tác phẩm độc lập, không phải một tập thơ mới.</p></div><button type="button" class="archive-button" data-action="show-unassigned">Xem các bài này ${icon('arrow','sm')}</button></div>
    </div></section>`;
    $('#bookSort').value=S.bookSort;updateBooks();
  }
  function updateBooks(){
    const grid=$('#bookcaseGrid');if(!grid)return;
    const q=normalize(S.bookQuery);
    let groups=S.groups.filter(g=>!q||normalize(g.name).includes(q));
    if(S.bookSort==='name')groups.sort((a,b)=>a.name.localeCompare(b.name,'vi'));
    else if(S.bookSort==='oldest')groups.sort((a,b)=>bookYears(a).localeCompare(bookYears(b))||a.name.localeCompare(b.name,'vi'));
    const shown=groups.slice(0,S.bookLimit);
    grid.innerHTML=shown.map(bookCard).join('')||`<div class="empty-books">Không tìm thấy quyển sách nào có tên này.</div>`;
    $('#bookcaseCount').textContent=`${formatN(groups.length)} tập thơ · Hiển thị ${formatN(shown.length)} quyển`;
    $('#booksMore').hidden=shown.length>=groups.length;
  }
  function renderCollection(){
    const g=S.groups.find(x=>x.key===S.collection);
    if(!g){S.view='books';renderBooks();return;}
    const works=[...g.poems].sort((a,b)=>(a.started_at||'').localeCompare(b.started_at||'')||a.id-b.id);
    const withText=works.filter(hasText).length,lost=works.filter(isLost).length;
    const first=works.find(hasText)||works[0];
    $('#mainContent').innerHTML=`<section class="library-view book-detail-view"><div class="library-inner">
      <nav class="book-breadcrumb" aria-label="Đường dẫn"><button type="button" data-action="show-books">${icon('chev-left','sm')} Tủ sách</button><span> / </span><span>${escapeHTML(g.name)}</span></nav>
      <div class="book-detail-hero"><div class="book-detail-visual">${bookCover(g)}</div><div class="book-detail-copy"><span class="books-eyebrow">SAKALIS · TẬP THƠ</span><h1>${escapeHTML(g.name)}</h1>
        <p>Những trang thơ được lưu lại thành một quyển sách. Chọn một bài trong mục lục để mở trang đọc.</p>
        <div class="book-detail-stats"><span><strong>${formatN(g.count)}</strong> bài thơ</span><span><strong>${formatN(withText)}</strong> có nội dung</span><span><strong>${formatN(lost)}</strong> bản thảo thất lạc</span></div>
        <div class="book-detail-years">${icon('clock','sm')} ${escapeHTML(bookYears(g))}</div>
        <button class="book-start" type="button" data-poem="${first.id}">Mở trang thơ đầu tiên ${icon('arrow','sm')}</button></div></div>
      <div class="book-toc-header"><div><span class="books-eyebrow">MỤC LỤC</span><h2>Các bài thơ trong tập</h2><p>Sắp theo ngày bắt đầu sáng tác. Chấm màu biểu thị tình trạng nội dung.</p></div><span>${formatN(g.count)} BÀI THƠ</span></div>
      <div class="poetry-card-grid collection-poems">${works.map(p=>poemCard(p)).join('')}</div>
      <div class="toc-footer"><button type="button" class="archive-button" data-action="show-books">${icon('chev-left','sm')} Trở lại tủ sách</button></div>
    </div></section>`;
  }
  function workCard(p){return poemCard(p);}
  function renderLibrary(){
    const saved=S.view==='saved',hist=S.view==='history';
    const title=saved?'Những bài thơ đã lưu.':hist?'Những trang vừa đọc.':'Thư viện của những ký ức.';
    const desc=saved?'Những bài thơ bạn đã giữ lại trên trình duyệt này.':hist?'Những bài vừa ghé qua, để một ngày nào đó đọc lại.':'Mỗi bài thơ là một tấm thẻ riêng, mang ngày sáng tác và dấu màu của bản lưu.';
    const yearOptions=yearRecords();
    $('#mainContent').innerHTML=`<section class="library-view" id="libraryView"><div class="library-inner">
       <div class="library-overline"><span class="rule"></span><span>SAKALIS · NHỮNG BÀI THƠ</span></div>
       <h1 class="library-title">${title}</h1><p class="library-desc">${desc}</p>
       <div class="section-head" id="worksTitle"><div><h2>${saved?'Bài thơ yêu thích':hist?'Đã mở gần đây':S.collection!=='all'?'Bài thơ trong tập':'Tất cả bài thơ'}</h2><div class="section-sub" id="libraryCount">${formatN(S.poems.length)} tác phẩm</div></div>${!saved&&!hist?`<button type="button" class="sub-link" data-view="books">Xem các tập thơ ${icon('chev-right','sm')}</button>`:''}</div>
       <div class="catalogue-controls"><label class="search-wide">${icon('search','sm')}<input id="librarySearch" type="search" value="${escapeHTML(S.search)}" placeholder="Tìm bài thơ, tập thơ, một câu thơ..." aria-label="Tìm trong thư viện"/></label>
         <select class="select-wide year-select" id="libraryYear" aria-label="Lọc theo năm bắt đầu"><option value="all">Tất cả năm</option>${yearOptions.years.map(y=>`<option value="${y.year}">${y.year} (${y.count})</option>`).join('')}${yearOptions.unknown?'<option value="unknown">Chưa rõ năm</option>':''}</select>
         <select class="select-wide" id="librarySort" aria-label="Sắp xếp"><option value="latest">Mới nhất</option><option value="oldest">Cũ nhất</option><option value="title">Theo tên</option></select>
         <select class="select-wide" id="libraryFilter" aria-label="Lọc tình trạng"><option value="all">Tất cả</option><option value="available">Có nội dung</option><option value="lost">Thất lạc</option><option value="unverified">Chưa có nội dung</option></select>
       </div><div class="home-state-legend library-status-legend"><span>${statusDot({content:'Có nội dung'})} Có nội dung</span><span>${statusDot({storage:'còn bản lưu'})} Chưa hoàn thành / chưa xác minh</span><span>${statusDot({storage:'mất bản viết tay'})} Thất lạc</span></div>
       <div class="work-grid poetry-card-grid" id="worksGrid"></div><button class="library-more" type="button" id="libraryMore" data-action="library-more">Xem thêm tác phẩm</button>
       </div></section>`;
    $('#librarySort').value=S.sort;$('#libraryYear').value=S.yearFilter;$('#libraryFilter').value=['available','lost','unverified'].includes(S.filter)?S.filter:'all';
    updateLibraryResults();
  }
  function updateLibraryResults(){
    const grid=$('#worksGrid');if(!grid)return;
    let items=filtered();
    if(S.view==='saved')items=items.filter(p=>S.bookmarks.has(p.id));
    if(S.view==='history')items=S.history.map(id=>S.byId.get(id)).filter(Boolean).filter(p=>matches(p,true));
    const shown=items.slice(0,S.libraryLimit);grid.innerHTML=shown.map(workCard).join('')||`<div class="empty-list">${icon('search','xl')}Không có tác phẩm phù hợp.<br>Hãy thử đổi từ khóa hoặc bộ lọc.</div>`;
    $('#libraryCount').textContent=`${formatN(items.length)} tác phẩm · ${formatN(Math.min(S.libraryLimit,items.length))} đang hiển thị`;
    $('#libraryMore').hidden=items.length<=S.libraryLimit;
  }
  function yearRecords(){
    const map=new Map();let unknown=0;
    for(const p of S.poems){const y=compositionYear(p);if(!y){unknown++;continue;}
      if(!map.has(y))map.set(y,{year:y,count:0,readable:0,lost:0,unverified:0});
      const row=map.get(y);row.count++;
      if(hasText(p))row.readable++;else if(isLost(p))row.lost++;else row.unverified++;
    }
    return {years:[...map.values()].sort((a,b)=>a.year.localeCompare(b.year)),unknown};
  }
  function auditSummary(){
    return window.SakalisAudit.aggregate(S.poems,S.basePoems||[]);
  }
  function auditParams(){return {year:S.auditYear,status:S.auditStatus,search:S.auditSearch};}
  function auditFiltered(){return window.SakalisAudit.filterRows(auditSummary().rows,auditParams());}
  function auditStatusBadge(r){
    const key=r.report_status;
    return `<span class="audit-badge audit-${escapeHTML(key)}">${escapeHTML(window.SakalisAudit.labels[key]||key)}</span>`;
  }
  function auditRowsHTML(rows){
    const items=rows.slice(0,S.auditLimit);
    if(!items.length)return '<div class="audit-empty">Không có bài phù hợp với bộ lọc. Thử chọn năm khác hoặc đổi tình trạng.</div>';
    return items.map(r=>`<div class="audit-poem-row">
      <span class="audit-poem-number">#${r.id}</span>
      <div class="audit-poem-main"><strong>${escapeHTML(r.title||'Chưa đặt tên')}</strong><small>${escapeHTML(dateText(r.started_at))}${r.source_file?' · '+escapeHTML(r.source_file):''}</small></div>
      <div class="audit-poem-status">${auditStatusBadge(r)}</div>
      <a class="audit-poem-edit" href="./admin.html?edit=${encodeURIComponent(String(r.id))}" title="Mở bài này trong Phòng sáng tác">Biên tập →</a>
    </div>`).join('');
  }
  function updateAuditRows(){
    const rows=auditFiltered();
    const root=$('#auditResults');if(!root)return;
    root.innerHTML=auditRowsHTML(rows);
    const count=$('#auditResultCount');if(count)count.textContent=`${formatN(rows.length)} bài phù hợp · Hiển thị ${formatN(Math.min(rows.length,S.auditLimit))}`;
    const more=$('#auditMore');if(more)more.hidden=rows.length<=S.auditLimit;
    const status=$('#auditFilterInfo');if(status)status.textContent=(S.auditStatus==='missing'?'Đây là các bài chưa có văn bản trong dữ liệu hiện tại; không phải danh sách xác nhận thất lạc.':'Kết quả phản ánh dữ liệu đã tải trên trình duyệt này.');
  }
  function downloadAudit(kind){
    const audit=auditSummary(),rows=window.SakalisAudit.filterRows(audit.rows,auditParams());
    const tag=S.auditYear==='all'?'tat-ca-nam':S.auditYear;
    const filename='SAKALIS_BAO_CAO_DOI_SOAT_'+tag+'_'+new Date().toISOString().slice(0,10)+'.'+(kind==='csv'?'csv':'json');
    const content=kind==='csv'?window.SakalisAudit.toCsv(rows):window.SakalisAudit.toJson(rows,auditParams(),audit.counts,S.auditCloudStatus);
    const blob=new Blob([content],{type:kind==='csv'?'text/csv;charset=utf-8':'application/json;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    toast('Đã xuất '+formatN(rows.length)+' bài trong báo cáo '+kind.toUpperCase());
  }
  function renderAuditPanel(){
    const {counts,rows}=auditSummary();
    const years=[...new Set(rows.map(r=>r.year))].sort();
    const opts=years.map(y=>`<option value="${escapeHTML(y)}" ${S.auditYear===y?'selected':''}>${y==='unknown'?'Chưa rõ năm':y}</option>`).join('');
    const recovered2018=counts.year2018Restored;
    return `<section class="audit-report" id="auditReport" aria-label="Báo cáo đối soát nội dung thơ">
      <div class="audit-overline">ĐỐI CHIẾU BẢN THẢO · CÓ THỂ TẢI BÁO CÁO</div>
      <div class="audit-report-head"><div><h2>Báo cáo nội dung tác phẩm</h2>
        <p>Kiểm tra bài nào <strong>chưa có văn bản</strong>, bài nào <strong>đã bổ sung</strong> so với JSON gốc. Đặc biệt dành cho những bài năm 2018 cần đối chiếu lại với Word/TXT.</p>
      </div><div class="audit-export-actions"><button type="button" data-audit-action="json">↓ JSON</button><button type="button" data-audit-action="csv">↓ CSV</button></div></div>
      <div class="audit-sync" id="auditCloudStatus" role="status">${escapeHTML(S.auditCloudStatus)}</div>
      <div class="audit-summary-grid">
        <div><span>CÓ NỘI DUNG</span><strong>${formatN(counts.available)}</strong><small>trên ${formatN(counts.total)} bài hiện tại</small></div>
        <div><span>CHƯA CÓ NỘI DUNG</span><strong>${formatN(counts.missing)}</strong><small>cần tiếp tục đối chiếu</small></div>
        <div><span>CÒN BẢN LƯU, CHƯA TRÍCH</span><strong>${formatN(counts.needsExtraction)}</strong><small>ưu tiên tìm trong Word/TXT</small></div>
        <div class="audit-summary-highlight"><span>NĂM 2018 CẦN RÀ</span><strong>${formatN(counts.year2018Missing)}</strong><small>${formatN(recovered2018)} bài 2018 đã bổ sung nội dung so với JSON gốc</small></div>
      </div>
      <div class="audit-callout"><strong>Phân biệt quan trọng:</strong> “Mất bản viết tay” là nhãn trong <em>danh mục cũ</em>, không chứng minh bài thơ đã thất lạc. Mục này chỉ xác nhận <strong>có hay chưa có nội dung trong dữ liệu web</strong>. Các bài mày vừa nhập trên Firebase chỉ phản ánh ở đây sau khi trình duyệt đồng bộ thành công.</div>
      <div class="audit-quick"><button type="button" data-audit-action="quick-2018">2018 · Chưa có nội dung</button><button type="button" data-audit-action="quick-source">Có bản lưu, chưa trích</button><button type="button" data-audit-action="quick-recovered">Đã bổ sung từ Firebase</button><button type="button" data-audit-action="quick-all">Toàn bộ</button></div>
      <div class="audit-filters"><label>Năm <select id="auditYear"><option value="all" ${S.auditYear==='all'?'selected':''}>Tất cả năm</option>${opts}</select></label>
        <label>Tình trạng <select id="auditStatus"><option value="missing" ${S.auditStatus==='missing'?'selected':''}>Chưa có nội dung</option><option value="needs-extraction" ${S.auditStatus==='needs-extraction'?'selected':''}>Có bản lưu, chưa trích</option><option value="needs-verification" ${S.auditStatus==='needs-verification'?'selected':''}>Nhãn cũ ghi mất — cần kiểm tra</option><option value="restored" ${S.auditStatus==='restored'?'selected':''}>Đã bổ sung nội dung</option><option value="available" ${S.auditStatus==='available'?'selected':''}>Có nội dung</option><option value="all" ${S.auditStatus==='all'?'selected':''}>Tất cả</option></select></label>
        <label class="audit-search">Tìm theo STT / tên bài <input id="auditSearch" type="search" value="${escapeHTML(S.auditSearch)}" placeholder="Tên bài, mã, file nguồn…" autocomplete="off"></label></div>
      <div class="audit-table-head"><span id="auditResultCount"></span><span>Bấm “Biên tập” để mở đúng bài thơ</span></div>
      <div class="audit-list" id="auditResults"></div>
      <button type="button" class="audit-more" id="auditMore" data-audit-action="more" hidden>Xem thêm 30 bài ↓</button>
      <p class="audit-filter-info" id="auditFilterInfo"></p>
      <div class="audit-report-foot">Báo cáo xuất JSON/CSV <strong>không chứa toàn văn thơ</strong> và <strong>không ghi gì vào Firebase</strong>. Dùng file này để tiếp tục đối chiếu nguồn Word/TXT, rồi cập nhật riêng các bài đã xác minh.</div>
    </section>`;
  }
  function renderStats(){
    const {years,unknown}=yearRecords();const peak=Math.max(1,...years.map(r=>r.count));
    const first=years[0]?.year||'—', last=years[years.length-1]?.year||'—';
    const lead=years.reduce((a,b)=>b.count>a.count?b:a,years[0]||{year:'—',count:0});
    const yearList=years.map(row=>{
      const availableWidth=(row.readable/peak*100).toFixed(3);
      const lostWidth=(row.lost/peak*100).toFixed(3);
      const missingWidth=(row.unverified/peak*100).toFixed(3);
      return `<button type="button" class="year-stat-row" data-year="${escapeHTML(row.year)}" aria-label="Xem ${row.count} bài thơ bắt đầu sáng tác năm ${row.year}">
        <span class="year-stat-label">${row.year}</span>
        <span class="year-stat-bar" role="img" aria-label="${row.readable} có nội dung, ${row.lost} nhãn mất trong danh mục cũ, ${row.unverified} chờ trích xuất">
          <span class="year-segment year-available" style="width:${availableWidth}%"></span><span class="year-segment year-lost" style="width:${lostWidth}%"></span><span class="year-segment year-unverified" style="width:${missingWidth}%"></span>
        </span><span class="year-stat-value">${formatN(row.count)}</span>${icon('chev-right','sm')}
      </button>`;
    }).join('');
    $('#mainContent').innerHTML=`<section class="stats-view"><div class="stats-inner">
      <div class="stats-overline">SAKALIS · NHỮNG NĂM THÁNG ĐỂ LẠI</div>
      <h1>Thời gian viết thành thơ.</h1><p class="stats-sub">Mỗi bài được tính theo <strong>năm bắt đầu sáng tác</strong>, không phải năm hoàn thành. Chọn một năm để mở danh sách các bài thơ của năm đó.</p>
      <div class="stats-cards">
        <div class="stats-card"><span>TỔNG TÁC PHẨM</span><strong>${formatN(S.poems.length)}</strong><small>Bài thơ hoàn thành</small></div>
        <div class="stats-card"><span>GIAI ĐOẠN</span><strong>${first}–${last}</strong><small>Theo ngày bắt đầu</small></div>
        <div class="stats-card"><span>NĂM NHIỀU NHẤT</span><strong>${lead.year}</strong><small>${formatN(lead.count)} bài thơ</small></div>
      </div>
      ${renderAuditPanel()}
      <div class="stats-panel"><div class="stats-panel-heading"><div><span class="stats-eyebrow">THỐNG KÊ THEO NĂM</span><h2>Mỗi năm, một phần ký ức</h2></div><div class="stats-legend"><span><i class="year-available"></i>Có nội dung</span><span><i class="year-lost"></i>Chưa có nội dung (danh mục cũ ghi mất)</span><span><i class="year-unverified"></i>Chưa trích nội dung</span></div></div>
        <div class="year-stats">${yearList}</div>
        ${unknown?`<button class="unknown-year" type="button" data-year="unknown">${unknown} bài chưa có ngày bắt đầu sáng tác · Xem danh sách</button>`:''}
      </div><p class="stats-footnote">Nguồn: <code>assets/data/sakalis.json</code> và bản đồng bộ Google Sheets (khi có đăng nhập). Biểu đồ tính theo năm bắt đầu sáng tác; nhãn trong danh mục cũ cần kiểm chứng độc lập với nội dung.</p>
    </div></section>`;
    updateAuditRows();
  }
  function renderStudio(){
    $('#mainContent').innerHTML=`<section class="studio-view"><div class="studio-container"><div class="studio-head"><div><span class="eyebrow">SAKALIS STUDIO · VIẾT CHO RIÊNG MÌNH</span><h1>Một trang giấy mới.</h1><p>Viết nháp offline hoặc xác thực quản trị để sửa và đồng bộ bài thơ.</p><p><a class="studio-cloud-link" href="./admin.html">${icon('feather','sm')} Mở trình quản lý & đồng bộ Google Sheets</a></p></div><div class="studio-actions"><button class="studio-btn rhyme-toggle" id="draftRhymeToggle" type="button" aria-pressed="false">${icon('feather','sm')}Gợi ý vần</button><button class="studio-btn spell-toggle" id="draftSpellToggle" type="button" aria-pressed="false">Chính tả</button><button class="studio-btn" type="button" data-action="draft-clear">${icon('x','sm')}Xóa nháp</button><button class="studio-btn primary" type="button" data-action="draft-export">${icon('download','sm')}Xuất .txt</button></div></div>
    <div class="draft-layout"><div class="draft-paper"><input id="draftTitle" type="text" placeholder="Tên bài thơ..." value="${escapeHTML(S.draft.title)}" maxlength="150" aria-label="Tên bài thơ"/><textarea id="draftBody" placeholder="Một dòng thơ bắt đầu từ đây..." aria-label="Nội dung bản nháp"></textarea></div><aside id="draftRhymes" hidden></aside></div><p class="draft-note">Bản nháp ở khung này chỉ lưu cục bộ. Mở “Quản lý & đồng bộ Google Sheets” để lưu tác phẩm lên đám mây.</p></div></section>`;
    $('#draftBody').value=S.draft.body;
    mountRhymes();mountSpell();
  }
  /* Gợi ý vần chỉ được tải khi mở phòng sáng tác, để phòng đọc không nặng thêm. */
  let rhymeAssets=null;
  function loadRhymeAssets(){
    return rhymeAssets||(rhymeAssets=new Promise((ok,fail)=>{
      const css=document.createElement('link');css.rel='stylesheet';css.href='./assets/css/rhyme-suggest.css?v=3.4.0';document.head.appendChild(css);
      const js=document.createElement('script');js.src='./assets/js/rhyme-suggest.js?v=3.4.0';js.onload=ok;js.onerror=()=>{js.remove();css.remove();rhymeAssets=null;fail(new Error('rhyme'));};document.head.appendChild(js);
    }));
  }
  /* Nhắc chính tả dùng chung kho từ với gợi ý vần nên nạp sau nó. */
  let spellAssets=null;
  function loadSpellAssets(){
    return spellAssets||(spellAssets=loadRhymeAssets().then(()=>new Promise((ok,fail)=>{
      const css=document.createElement('link');css.rel='stylesheet';css.href='./assets/css/spell-hint.css?v=3.4.0';document.head.appendChild(css);
      const js=document.createElement('script');js.src='./assets/js/spell-hint.js?v=3.4.0';js.onload=ok;js.onerror=()=>{js.remove();css.remove();fail(new Error('spell'));};document.head.appendChild(js);
    })).catch(e=>{spellAssets=null;throw e;}));
  }
  function mountSpell(){
    const textarea=$('#draftBody'),toggle=$('#draftSpellToggle');
    loadSpellAssets().then(()=>{if(textarea.isConnected)window.SakalisSpell.mount({fields:[textarea],toggle});}).catch(()=>{toggle.hidden=true;});
  }
  function mountRhymes(){
    const host=$('#draftRhymes'),textarea=$('#draftBody'),toggle=$('#draftRhymeToggle');
    loadRhymeAssets().then(()=>{
      if(!host.isConnected)return;
      // Đo bề rộng thật của khung viết, vì phòng đọc còn có các thanh bên.
      window.SakalisRhyme.mount({textarea,host,toggle,docked:()=>(host.closest('.studio-container')?.clientWidth||0)>=700});
    }).catch(()=>{toggle.hidden=true;toast('Không tải được phần gợi ý vần.');});
  }
  function draftSave(){S.draft={title:$('#draftTitle')?.value||'',body:$('#draftBody')?.value||''};safeSet('draft',S.draft);}
  function exportDraft(){draftSave();if(!tidy(S.draft.title)&&!tidy(S.draft.body)){toast('Chưa có nội dung để xuất.');return;}
    const blob=new Blob([(S.draft.title||'Bài thơ chưa đặt tên')+'\n\n'+S.draft.body],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download='sakalis-ban-nhap.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Đã xuất bản nháp .txt');}
  /* One narrator for the whole catalogue. Never invents text for lost originals. */
  function voiceItems(kind='poem'){return S.sorted.filter(p=>hasText(p)&&(kind!=='prose'||!!companionProse(p)));}
  function voiceChunks(poem){
    const source=V.kind==='prose'?companionProse(poem)?.prose:poem.content;
    if(!source)return [];
    const lines=(poem.title+'.\n\n'+source).replace(/\r\n?/g,'\n').split('\n');
    const chunks=[];let buffer='';
    function flush(){if(buffer.trim()){chunks.push(buffer.trim());buffer='';}}
    for(let line of lines){
      if(line.length>1100){flush();while(line.length>1100){let cut=line.lastIndexOf(' ',1050);if(cut<500)cut=1050;chunks.push(line.slice(0,cut).trim());line=line.slice(cut).trim();}}
      if(buffer.length+line.length+2>1000)flush();
      buffer+=(buffer?'\n':'')+line;
    }
    flush();return chunks;
  }
  function voiceCurrent(){return S.byId.get(V.queue[V.index]);}
  function voiceUpdate(){
    const dock=$('#voicePlayer');if(!dock)return;
    dock.hidden=!V.active;
    document.body.classList.toggle('voice-active',V.active);
    $$('.reader-listen-btn').forEach(b=>{
      const active=V.active&&b.dataset.action==='voice-'+V.kind;
      b.classList.toggle('is-speaking',active);b.setAttribute('aria-pressed',String(active));
    });
    if(!V.active)return;
    const p=voiceCurrent(),mode=V.paused?'Đã tạm dừng':V.awaiting?'Đang chuẩn bị giọng Việt':V.autoNext?'Đang đọc liên tục':'Đang đọc bài hiện tại';
    $('#voiceTitle').textContent=(V.kind==='prose'?'Văn xuôi · ':'Thơ · ')+(p?.title||'Đã hết danh sách');
    $('#voiceCount').textContent=mode+' · '+formatN(V.index+1)+'/'+formatN(V.queue.length)+' '+(V.kind==='prose'?'bản văn xuôi':'bài thơ');
    $('#voicePause').innerHTML=icon(V.paused?'play':'pause');
    $('#voicePause').setAttribute('aria-label',V.paused?'Đọc tiếp':'Tạm dừng');
    $('#voiceRateValue').textContent=V.rate.toFixed(2)+'×';
  }
  // Music and speech are independent. The listener controls music on/off and level.
  function voiceRelease(){
    V.token++;
    if(V.poll){clearInterval(V.poll);V.poll=null;}
    if(V.webTimer){clearTimeout(V.webTimer);V.webTimer=null;}
    if(V.mode==='android')try{nativeSpeech()?.ttsStop();}catch{}
    if(V.mode==='web')try{speechSynthesis.cancel();}catch{}
    V.utterance=null;
  }
  function voiceStop(showMessage=true){
    if(!V.active)return;
    voiceRelease();V.active=false;V.paused=false;V.awaiting=false;voiceUpdate();
    if(showMessage)toast('Đã dừng đọc thơ.');
  }
  function voiceStart(kind='poem'){
    if(!voiceSupported()){toast('Trình duyệt chưa hỗ trợ đọc thành tiếng. Hãy thử Chrome hoặc Edge và cài giọng tiếng Việt trên thiết bị.');return;}
    kind=kind==='prose'?'prose':'poem';
    if(kind==='prose'&&!companionProse(getPoem())){toast('Bài này chưa có văn xuôi chuyển thể.');return;}
    const items=voiceItems(kind);if(!items.length){toast('Chưa có nội dung để phát.');return;}
    const id=getPoem()?.id;
    let start=items.findIndex(p=>p.id===id);
    if(start<0){
      const currentAt=S.sorted.findIndex(p=>p.id===id);
      start=items.findIndex(p=>S.sorted.findIndex(x=>x.id===p.id)>currentAt);
      if(start<0)start=0;
      toast('Bài đang mở không có nội dung, chuyển sang bài có chữ tiếp theo.');
    }
    voiceStop(false);V.kind=kind;V.queue=items.map(p=>p.id);V.index=start;V.active=true;V.paused=false;
    setReaderPanel(kind);
    V.mode=nativeSpeech()?'android':'web';V.chunks=[];V.chunk=0;V.awaiting=true;V.readySince=Date.now();
    voiceLoadTrack();voiceUpdate();
    if(V.mode==='android')V.poll=setInterval(voiceTick,240);
  }
  function voiceLoadTrack(){
    if(!V.active)return;
    const p=voiceCurrent();if(!p){voiceStop(false);toast('Đã đọc hết toàn bộ danh sách thơ.');return;}
    V.chunks=voiceChunks(p);V.chunk=0;V.seenSpeaking=false;
    if(S.currentId!==p.id||S.view!=='read')openPoem(p.id,{push:false,countView:false});
    setReaderPanel(V.kind);voiceUpdate();voiceReadChunk();
  }
  function voiceReadChunk(){
    if(!V.active||V.paused)return;
    if(V.chunk>=V.chunks.length){voiceFinishTrack();return;}
    const chunk=V.chunks[V.chunk];V.seenSpeaking=false;V.chunkStarted=Date.now();
    const token=++V.token;
    if(V.mode==='android'){
      const native=nativeSpeech();if(!native){voiceStop(false);toast('Không tìm được bộ đọc Android.');return;}
      try{
        if(!native.ttsReady()){
          V.awaiting=true;
          if(!V.readySince)V.readySince=Date.now();
          voiceUpdate();return;
        }
        native.ttsRate(V.rate);
        const status=native.ttsSpeak(chunk,V.volume);
        if(status!==0){voiceStop(false);toast('Giọng Việt chưa sẵn sàng. Hãy cài gói Text-to-Speech tiếng Việt trên thiết bị.');return;}
        V.awaiting=false;V.readySince=0;voiceUpdate();
      }catch(e){console.warn('Android TTS error',e);voiceStop(false);toast('Không khởi động được giọng đọc Android.');}
    }else{
      try{
        if(!browserSpeech())throw Error('Speech API unavailable');
        const vi=selectedVietnameseVoice();
        if(!vi){waitForVietnameseVoice();return;}
        if(V.webTimer){clearTimeout(V.webTimer);V.webTimer=null;}
        // Set the actual vi/vi-VN voice. `lang` alone can fall back to English.
        speechSynthesis.cancel();
        const utter=new SpeechSynthesisUtterance(chunk);
        utter.lang='vi-VN';utter.voice=vi;utter.rate=V.rate;utter.volume=V.volume;
        utter.onend=()=>{if(token===V.token&&V.active&&!V.paused)voiceFinishChunk();};
        utter.onerror=ev=>{if(token!==V.token)return;voiceStop(false);toast('Giọng đọc bị gián đoạn: '+(ev.error||'không rõ nguyên nhân'));};
        V.utterance=utter;V.awaiting=false;speechSynthesis.speak(utter);voiceUpdate();
      }catch(e){console.warn(e);voiceStop(false);toast('Không phát được giọng đọc.');}
    }
  }
  function voiceTick(){
    if(!V.active||V.paused||V.mode!=='android')return;
    const native=nativeSpeech();if(!native){voiceStop(false);return;}
    if(V.awaiting){
      if(native.ttsReady()){V.awaiting=false;V.readySince=0;voiceReadChunk();}
      else if(Date.now()-V.readySince>15000){voiceStop(false);toast('Không có giọng Việt. Mở Cài đặt Android → Văn bản thành giọng nói → cài giọng Việt.');}
      return;
    }
    try{
      const speaking=!!native.ttsIsSpeaking();
      if(speaking){V.seenSpeaking=true;return;}
      const elapsed=Date.now()-V.chunkStarted;
      if(V.seenSpeaking && elapsed>350){voiceFinishChunk();return;}
      // An extremely short line may finish before the first 240ms poll.
      if(!V.seenSpeaking && elapsed>1400 && V.chunks[V.chunk]?.length<18){voiceFinishChunk();return;}
      if(!V.seenSpeaking && elapsed>12000){voiceStop(false);toast('Giọng đọc không phản hồi. Hãy kiểm tra bộ đọc tiếng Việt trong Android.');}
    }catch(e){console.warn(e);voiceStop(false);toast('Bộ đọc Android bị ngắt.');}
  }
  function voiceFinishChunk(){
    if(!V.active||V.paused)return;
    V.chunk++;voiceReadChunk();
  }
  function voiceFinishTrack(){
    if(!V.autoNext){voiceStop(false);toast('Đã đọc hết bài. Bật “Tự động đọc bài tiếp theo” để nghe liên tục.');return;}
    voiceNextTrack(1);
  }
  function voiceNextTrack(dir){
    if(!V.active)return;
    voiceRelease();V.index+=dir;
    if(V.index<0)V.index=0;
    if(V.index>=V.queue.length){voiceStop(false);toast('Đã đọc hết '+V.queue.length+' bài có nội dung.');return;}
    voiceLoadTrack();
    if(V.mode==='android'&&!V.poll)V.poll=setInterval(voiceTick,240);
  }
  function voicePauseToggle(){
    if(!V.active)return;
    if(!V.paused){
      V.paused=true;if(V.mode==='android')V.token++;
      if(V.mode==='android')try{nativeSpeech()?.ttsStop();}catch{}
      if(V.mode==='web')try{speechSynthesis.pause();}catch{}
      voiceUpdate();
    }else{
      V.paused=false;
      if(V.mode==='web' && V.utterance){try{speechSynthesis.resume();}catch{}}
      else voiceReadChunk(); // Android TTS has stop, not native pause: re-read current stanza.
      voiceUpdate();
    }
  }
  function voiceSpeed(delta){
    V.rate=Math.round(Math.max(.6,Math.min(1.5,V.rate+delta))*100)/100;
    safeSet('voiceRate',V.rate);voiceUpdate();const label=$('#voiceRateText'),input=$('#voiceRate');if(label)label.textContent=V.rate.toFixed(2)+'×';if(input)input.value=V.rate;
    if(V.mode==='android')try{nativeSpeech()?.ttsRate(V.rate);}catch{}
    if(V.active&&!V.paused){
      if(V.mode==='web'){try{speechSynthesis.cancel();}catch{}V.utterance=null;voiceReadChunk();}
      else{try{nativeSpeech()?.ttsStop();}catch{}voiceReadChunk();}
    }
  }
  function settingsUI(){
    const el=$('#settings');el.hidden=!S.settingsOpen;
    if(!S.settingsOpen)return;
    el.innerHTML=`<div class="settings-head"><h3>Không gian đọc</h3><button class="icon-btn" type="button" data-action="settings" aria-label="Đóng cài đặt">${icon('x','sm')}</button></div>
      <div class="audio-settings-panel" aria-label="Cài đặt âm thanh và voice"><div class="audio-head">${icon('volume','sm')} <strong>Âm thanh & Giọng đọc</strong></div>
      <label for="voiceVolume" class="audio-setting-label">Âm lượng Voice <strong id="voiceVolumeText">${Math.round(V.volume*100)}%</strong></label><input id="voiceVolume" class="settings-slider" type="range" min="0" max="1" step="0.05" value="${V.volume}" aria-label="Âm lượng giọng đọc">
      <label for="voiceRate" class="audio-setting-label">Tốc độ đọc <strong id="voiceRateText">${V.rate.toFixed(2)}×</strong></label><input id="voiceRate" class="settings-slider" type="range" min="0.6" max="1.5" step="0.05" value="${V.rate}" aria-label="Tốc độ đọc">
      <div class="web-voice-select" ${nativeSpeech()?'hidden':''}>
        <label for="webVoicePicker" class="audio-setting-label">Giọng đọc tiếng Việt</label>
        <select id="webVoicePicker" class="voice-choice" aria-label="Chọn giọng tiếng Việt"></select>
        <p id="webVoiceHelp" class="voice-setting-help" role="status" aria-live="polite"></p>
        <div id="webVoiceGuide" class="voice-install-guide" hidden>
          <strong>Máy Windows: cài giọng Tiếng Việt (An)</strong>
          <ol><li>Vào <b>Windows Settings → Time & language → Speech</b>.</li><li>Chọn <b>Manage voices → Add voices → Vietnamese (Tiếng Việt)</b> và cài.</li><li>Đóng hẳn Chrome rồi mở lại trang, bấm <b>Tìm lại giọng tiếng Việt</b>.</li></ol>
          <p>Không thấy giọng trong Chrome? Thử Microsoft Edge hoặc dùng Voice trong APK Android. Website không thể tự cài giọng nói của hệ điều hành.</p>
          <a href="https://support.microsoft.com/vi-vn/accessibility/windows/narrator/appendix-a-supported-languages-and-voices" target="_blank" rel="noopener noreferrer">Hướng dẫn chính thức từ Microsoft ↗</a>
        </div>
        <button class="voice-refresh" type="button" data-action="voice-refresh">${icon('volume','sm')} Tìm lại giọng tiếng Việt</button>
      </div>
      <label for="musicVolume" class="audio-setting-label">Âm lượng nhạc nền <strong id="musicVolumeText">${Math.round(S.musicVolume*100)}%</strong></label><input id="musicVolume" class="settings-slider" type="range" min="0" max="1" step="0.01" value="${S.musicVolume}" aria-label="Âm lượng nhạc nền">
      <label class="audio-check"><input id="voiceAutoNext" type="checkbox" ${V.autoNext?'checked':''}><span><strong>Tự động đọc bài tiếp theo</strong><small>${V.autoNext?'Đang bật: nghe hết bài sẽ chuyển sang bài kế tiếp.':'Đang tắt: nghe hết bài hiện tại thì dừng.'}</small></span></label>
      <div class="audio-actions"><button type="button" class="music-setting-toggle" data-action="music">${icon(S.musicPlaying?'music':'music-off','sm')} ${S.musicPlaying?'Tạm dừng nhạc':'Phát nhạc nền'}</button><button type="button" data-action="youtube-playlist">▶ Playlist YouTube</button></div>
      <p class="audio-hint">Voice 100% là mức tối đa của bộ đọc. Nếu vẫn nhỏ, tăng âm lượng <strong>Media</strong> trên điện thoại. Nhạc nền và Voice có thể phát cùng nhau. Dùng nút nhạc để bật/tắt độc lập và điều chỉnh âm lượng phù hợp.</p></div>
      <span class="settings-label">Màu trang giấy</span><div class="theme-swatches"><button type="button" class="theme-swatch ${S.theme==='paper'?'active':''}" data-theme="paper"><span class="swatch" style="background:#fffdf6"></span>Giấy trắng</button><button type="button" class="theme-swatch ${S.theme==='sepia'?'active':''}" data-theme="sepia"><span class="swatch" style="background:#f8ecd4"></span>Giấy ngà</button><button type="button" class="theme-swatch ${S.theme==='dark'?'active':''}" data-theme="dark"><span class="swatch" style="background:#26352f"></span>Ban đêm</button></div>
      <span class="settings-label">Cỡ chữ đọc</span><div class="size-controls"><button data-action="font-down" type="button" title="Giảm cỡ chữ">A−</button><span class="size-current" id="fontSizeText">${S.fontSize}px</span><button type="button" data-action="font-up" title="Tăng cỡ chữ">A+</button></div>
      <span class="settings-label">Giãn dòng · <span id="lineValue">${S.lineHeight.toFixed(2)}</span></span><input id="lineRange" class="settings-slider" type="range" min="1.45" max="2.4" step="0.05" value="${S.lineHeight}">
      <span class="settings-label">Kiểu chữ</span><div class="segmented"><button type="button" class="${S.face==='serif'?'active':''}" data-face="serif">Chữ sách</button><button type="button" class="${S.face==='sans'?'active':''}" data-face="sans">Hiện đại</button></div>
      <span class="settings-label">Kiểu đọc</span><div class="reader-setting-hint">Hai bản nằm cạnh nhau trên máy tính, cuộn độc lập; điện thoại chọn tab Thơ / Văn xuôi. Mỗi bản có nút nghe riêng.</div>
      <p class="settings-note"><strong>Phím tắt:</strong> ↑ ↓ cuộn để đọc · ← → chuyển bài thơ · Ctrl/⌘ K để tìm · Esc để đóng.</p>`;
    refreshVietnameseVoicePicker();
  }
  function initMusic(){
    const audio=$('#backgroundAudio');if(!audio)return;
    audio.volume=S.musicVolume;
    audio.addEventListener('play',()=>{S.musicPlaying=true;updateMusicUI();});
    audio.addEventListener('pause',()=>{S.musicPlaying=false;updateMusicUI();});
    audio.addEventListener('error',()=>{S.musicPlaying=false;updateMusicUI();toast('Không tải được file nhạc nền.');});
    window.addEventListener('sakalis:youtube-selected',()=>{if(!audio.paused)audio.pause();});
    updateMusicUI();
  }
  function updateMusicUI(){
    const btn=$('#musicToggle');if(!btn)return;
    btn.innerHTML=icon(S.musicPlaying?'music':'music-off');
    btn.classList.toggle('music-active',S.musicPlaying);
    btn.setAttribute('aria-pressed',String(S.musicPlaying));
    btn.title=S.musicPlaying?'Tạm dừng nhạc nền':'Bật nhạc nền';
    btn.setAttribute('aria-label',btn.title);
    const setting=$('.music-setting-toggle');if(setting)setting.innerHTML=icon(S.musicPlaying?'music':'music-off','sm')+' '+(S.musicPlaying?'Tạm dừng nhạc':'Phát nhạc nền');
  }
  async function toggleMusic(){
    const audio=$('#backgroundAudio');if(!audio)return;
    if(!audio.paused){audio.pause();return;}
    try{window.SakalisYouTube?.stop();audio.volume=S.musicVolume;await audio.play();}
    catch(e){S.musicPlaying=false;updateMusicUI();toast('Chạm nút phát để bật nhạc, hoặc kiểm tra âm thanh thiết bị.');}
  }
  let toastTimer=0;
  function toast(message){const t=$('#toast');if(!t)return;t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2800);}
  function toggleSettings(){S.settingsOpen=!S.settingsOpen;settingsUI();}
  function toggleSidebar(){S.sidebarOpen=!S.sidebarOpen;document.body.classList.toggle('sidebar-open',S.sidebarOpen);const menu=$('.mobile-menu');if(menu)menu.setAttribute('aria-expanded',String(S.sidebarOpen));}
  function toggleFocus(){S.focus=!S.focus;document.body.classList.toggle('focus-mode',S.focus);toast(S.focus?'Chế độ tập trung':'Đã trở lại giao diện đầy đủ');setTimeout(paginateSoon,180);}
  function searchFocus(){if(S.view!=='library')setView('library');setTimeout(()=>{const input=$('#librarySearch');if(input){input.focus();input.select();}},30);}
  function saveSettings(){safeSet('theme',S.theme);safeSet('fontSize',S.fontSize);safeSet('lineHeight',S.lineHeight);safeSet('face',S.face);}
  function startListener(){
    document.addEventListener('click',e=>{
      const btn=e.target.closest('button,a[data-view]');if(!btn){if(S.settingsOpen&&!e.target.closest('#settings')&&!e.target.closest('.settings-popover')){S.settingsOpen=false;settingsUI();}return;}
      if(btn.matches('[data-audit-action]')){
        e.preventDefault();const action=btn.dataset.auditAction;
        if(action==='json'||action==='csv'){downloadAudit(action);return;}
        if(action==='more'){S.auditLimit+=30;updateAuditRows();return;}
        S.auditSearch='';S.auditLimit=30;
        if(action==='quick-2018'){S.auditYear='2018';S.auditStatus='missing';}
        else if(action==='quick-source'){S.auditYear='all';S.auditStatus='needs-extraction';}
        else if(action==='quick-recovered'){S.auditYear='all';S.auditStatus='restored';}
        else if(action==='quick-all'){S.auditYear='all';S.auditStatus='all';}
        if(S.view==='stats')renderStats();return;
      }
      if(btn.matches('[data-view]')){e.preventDefault();setView(btn.dataset.view);return;}
      if(btn.matches('[data-poem]')){e.preventDefault();openPoem(btn.dataset.poem);return;}
      if(btn.matches('[data-book]')){rememberNav();S.collection=btn.dataset.book;S.filter='all';S.view='collection';S.libraryLimit=16;renderSidebarControls();renderSideList();renderView();updateURL(true);return;}
      if(btn.matches('[data-collection]')){rememberNav();S.collection=btn.dataset.collection;S.filter='all';S.view='library';S.libraryLimit=16;renderSidebarControls();renderSideList();renderView();updateURL();return;}
      if(btn.matches('[data-filter]')){S.filter=btn.dataset.filter;S.sideLimit=55;renderSidebarControls();renderSideList();if(['library','saved','history'].includes(S.view))updateLibraryResults();return;}
      if(btn.matches('[data-year]')){rememberNav();S.yearFilter=btn.dataset.year;S.search='';S.collection='all';S.filter='all';S.libraryLimit=16;S.view='library';renderSidebarControls();renderSideList();renderView();updateURL(true);return;}
      if(btn.matches('[data-theme]')){S.theme=btn.dataset.theme;setPrefs();saveSettings();settingsUI();paginateSoon();return;}
      if(btn.matches('[data-face]')){S.face=btn.dataset.face;setPrefs();saveSettings();settingsUI();paginateSoon();return;}

      const action=btn.dataset.action;if(!action)return;
      e.preventDefault();
      switch(action){
        case 'show-prose':setReaderPanel('prose');break;
        case 'show-poem':setReaderPanel('poem');break;
        case 'jump-prose':setReaderPanel('prose');break;
        case 'jump-poem':setReaderPanel('poem');break;
        case 'home':goHome();break;
        case 'back':goBack();break;
        case 'sidebar':toggleSidebar();break;
        case 'settings':toggleSettings();break;
        case 'music':toggleMusic();break;
        case 'youtube-playlist':window.SakalisYouTube?.open();break;
        case 'voice-from-current':voiceStart('poem');break;
        case 'voice-poem':voiceStart('poem');break;
        case 'voice-prose':voiceStart('prose');break;
        case 'voice-refresh':try{speechSynthesis.getVoices();}catch{}refreshVietnameseVoicePicker();if(availableVietnameseVoices().length)toast('Đã tìm thấy giọng tiếng Việt.');break;
        case 'voice-pause':voicePauseToggle();break;
        case 'voice-stop':voiceStop();break;
        case 'voice-next':voiceNextTrack(1);break;
        case 'voice-prev':voiceNextTrack(-1);break;
        case 'voice-slower':voiceSpeed(-0.1);break;
        case 'voice-faster':voiceSpeed(0.1);break;
        case 'focus':toggleFocus();break;
        case 'bookmark':toggleBookmark();break;
        case 'mark-read':toggleFinished();break;
        case 'random':randomPoem();break;
        case 'prev':turn(-1);break;
        case 'next':turn(1);break;
        case 'font-down':S.fontSize=Math.max(15,S.fontSize-1);setPrefs();saveSettings();settingsUI();paginateSoon();break;
        case 'font-up':S.fontSize=Math.min(27,S.fontSize+1);setPrefs();saveSettings();settingsUI();paginateSoon();break;
        case 'side-more':S.sideLimit+=65;renderSideList();break;
        case 'library-more':S.libraryLimit+=24;updateLibraryResults();break;
        case 'books-more':S.bookLimit+=24;updateBooks();break;
        case 'show-books':setView('books');break;
        case 'show-unassigned':S.collection=normalize('Chưa xếp tập');S.filter='all';S.search='';S.libraryLimit=16;setView('library');break;
        case 'reset-filter':S.collection='all';S.yearFilter='all';S.filter='all';S.search='';S.libraryLimit=16;renderSidebarControls();renderSideList();renderView();break;
        case 'share':{const link=new URL(location.href);link.search='?poem='+S.currentId;navigator.clipboard?.writeText(link.href).then(()=>toast('Đã sao chép liên kết bài thơ.')).catch(()=>toast('Sao chép đường dẫn trên thanh địa chỉ.'));break;}
        case 'edit-current':location.href='./admin.html?edit='+encodeURIComponent(String(S.currentId));break;
        case 'draft-export':exportDraft();break;
        case 'draft-clear':S.draft={title:'',body:''};safeSet('draft',S.draft);renderStudio();toast('Đã xóa bản nháp trên thiết bị.');break;
      }
    });
    document.addEventListener('input',e=>{
      if(e.target.id==='sideSearch'){S.search=e.target.value;S.sideLimit=55;renderSideList();if(S.view==='library'||S.view==='saved'||S.view==='history'){const in2=$('#librarySearch');if(in2)in2.value=S.search;updateLibraryResults();}}
      if(e.target.id==='librarySearch'){S.search=e.target.value;S.libraryLimit=16;const in2=$('#sideSearch');if(in2)in2.value=S.search;renderSideList();updateLibraryResults();}
      if(e.target.id==='bookSearch'){S.bookQuery=e.target.value;S.bookLimit=24;updateBooks();}
      if(e.target.id==='lineRange'){S.lineHeight=+e.target.value;$('#lineValue').textContent=S.lineHeight.toFixed(2);setPrefs();saveSettings();paginateSoon();}
      if(e.target.id==='voiceVolume'){V.volume=Number(e.target.value);safeSet('voiceVolume',V.volume);const label=$('#voiceVolumeText');if(label)label.textContent=Math.round(V.volume*100)+'%';}
      if(e.target.id==='voiceRate'){V.rate=Number(e.target.value);safeSet('voiceRate',V.rate);const label=$('#voiceRateText');if(label)label.textContent=V.rate.toFixed(2)+'×';voiceUpdate();}
      if(e.target.id==='musicVolume'){S.musicVolume=+e.target.value;const audio=$('#backgroundAudio');if(audio)audio.volume=S.musicVolume;safeSet('musicVolume',S.musicVolume);const label=$('#musicVolumeText');if(label)label.textContent=Math.round(S.musicVolume*100)+'%';}
      if(e.target.id==='auditSearch'){S.auditSearch=e.target.value;S.auditLimit=30;updateAuditRows();}
      if(e.target.id==='draftTitle'||e.target.id==='draftBody'){draftSave();}
    });
    document.addEventListener('change',e=>{
      if(e.target.id==='voiceAutoNext'){V.autoNext=e.target.checked;safeSet('voiceAutoNext',V.autoNext);const small=e.target.closest('label')?.querySelector('small');if(small)small.textContent=V.autoNext?'Đang bật: nghe hết bài sẽ chuyển sang bài kế tiếp.':'Đang tắt: nghe hết bài hiện tại thì dừng.';}
      if(e.target.id==='webVoicePicker'){V.webVoiceKey=e.target.value;safeSet('webVoiceKey',V.webVoiceKey);if(V.active&&V.mode==='web'&&!V.paused){try{speechSynthesis.cancel();}catch{}V.utterance=null;voiceReadChunk();}}
      if(e.target.id==='voiceRate'||e.target.id==='voiceVolume'){if(V.active&&!V.paused){try{if(V.mode==='android')nativeSpeech()?.ttsStop();else speechSynthesis.cancel();}catch{}voiceReadChunk();}}
      if(e.target.id==='sideCollection'){S.collection=e.target.value;S.sideLimit=55;renderSideList();if(['home','books','collection'].includes(S.view)){S.view='library';renderView();updateURL();}else if(S.view==='library')updateLibraryResults();}
      if(e.target.id==='auditYear'){S.auditYear=e.target.value;S.auditLimit=30;updateAuditRows();}
      if(e.target.id==='auditStatus'){S.auditStatus=e.target.value;S.auditLimit=30;updateAuditRows();}
      if(e.target.id==='librarySort'){S.sort=e.target.value;updateLibraryResults();renderSideList();}
      if(e.target.id==='libraryYear'){S.yearFilter=e.target.value;S.libraryLimit=16;updateLibraryResults();renderSideList();updateURL();}
      if(e.target.id==='bookSort'){S.bookSort=e.target.value;updateBooks();}
      if(e.target.id==='libraryFilter'){S.filter=e.target.value;renderSidebarControls();renderSideList();updateLibraryResults();}
    });
    document.addEventListener('keydown',e=>{
      const typing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchFocus();return;}
      if(e.key==='Escape'){if(S.settingsOpen){S.settingsOpen=false;settingsUI();}else if(S.sidebarOpen)toggleSidebar();else if(S.focus)toggleFocus();return;}
      if(typing||S.settingsOpen)return;
      if(S.view==='read'&&e.key==='ArrowRight'){e.preventDefault();turn(1);}
      if(S.view==='read'&&e.key==='ArrowLeft'){e.preventDefault();turn(-1);}
    });
    document.addEventListener('click',e=>{if(S.settingsOpen&&!e.target.closest('#settings')&&!e.target.closest('[data-action="settings"]')){S.settingsOpen=false;settingsUI();}},true);
    // Native vertical scrolling; horizontal swipes no longer turn pages.
    let readingFrame=false;
    document.addEventListener('scroll',e=>{if(S.view!=='read'||e.target?.id!=='mainContent'||readingFrame)return;readingFrame=true;requestAnimationFrame(()=>{readingFrame=false;updateReadProgress();});},true);
    window.addEventListener('resize',()=>{if(S.view==='read')paginateSoon();});
    window.addEventListener('popstate',()=>{const q=new URLSearchParams(location.search);const id=q.get('poem')||q.get('id');const view=q.get('view');if(id&&S.byId.has(Number(id)))openPoem(Number(id),{push:false,countView:false});else if(view){if(view==='collection')S.collection=normalize(q.get('collection')||'all');if(view==='library')S.yearFilter=q.get('year')||'all';setView(view,{push:false});}else setView('home',{push:false});});
  }
  function route(){
    const qs=new URLSearchParams(location.search);const view=qs.get('view');
    const id=qs.get('poem')||qs.get('id');
    if(id&&S.byId.has(Number(id))){S.currentId=Number(id);S.view='read';}
    else if(['home','library','read','books','stats','collection','saved','history','studio','ranking'].includes(view)){S.view=view;if(view==='collection')S.collection=normalize(qs.get('collection')||qs.get('name')||'all');if(view==='library')S.yearFilter=qs.get('year')||'all';}
    else if(location.pathname.endsWith('/list.html')||location.pathname.endsWith('/library'))S.view='library';
    else if(location.pathname.endsWith('/books'))S.view='books';
    else if(location.pathname.endsWith('/collection.html'))S.view='books';
    else if(location.pathname.endsWith('/create.html')||location.pathname.endsWith('/create'))S.view='studio';
    else if(location.pathname.endsWith('/collection-detail.html')){S.view='collection';S.collection=normalize(qs.get('name')||qs.get('collection')||'all');}
    if(!S.currentId||!S.byId.has(Number(S.currentId)))S.currentId=S.sorted.find(hasText)?.id||S.sorted[0]?.id;
  }
  async function main(){
    const url=new URL('assets/data/sakalis.json',document.baseURI);
    try{
      const data=window.__SAKALIS_DATA||await (async()=>{const response=await fetch(url.href,{cache:'default'});if(!response.ok)throw Error('HTTP '+response.status);return response.json();})();if(!Array.isArray(data.poems)||!data.poems.length)throw Error('JSON không có danh mục thơ.');
      S.basePoems=data.poems.map(p=>({...p,id:Number(p.id),title:tidy(p.title)||`Bài thơ #${p.id}`,content:typeof p.content==='string'?p.content:null}));
      // A missing companion JSON may never prevent the poetry library from opening.
      try{
        const response=await fetch(new URL('assets/data/van-xuoi-2026.json?v=2.9.0',document.baseURI),{cache:'no-cache'});
        if(response.ok){
          const companion=await response.json();
          if(companion && String(companion.year)==='2026' && companion.entries){
            for(const [id,entry] of Object.entries(companion.entries)){
              if(Number.isSafeInteger(Number(id)) && typeof entry?.title==='string' && typeof entry?.prose==='string')PROSE_2026.set(Number(id),entry);
            }
          }
        }
      }catch(error){console.warn('Không tải được bản văn xuôi chuyển thể, giữ nguyên nội dung thơ.',error);}

      applyCloudPoems(safeGet('cloudPoems')||[],false);
      const last=safeGet('lastPoem');S.currentId=last&&S.byId.has(last)?last:null;route();
      bootShell();startListener();initBrowserVoices();settingsUI();
      if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{if(S.view==='read')paginateSoon();}).catch(()=>{});
      /* Netlify v2.2: no service-worker registration to prevent stale HTML/CSS/JS caches. */
    }catch(error){
      console.error('SAKALIS failed to load',error);
      $('#app').className='boot-screen';$('#app').innerHTML=`<div class="boot-panel"><div class="boot-logo">S<span>✳</span></div><span class="boot-eyebrow">KHÔNG MỞ ĐƯỢC THƯ VIỆN</span><p class="boot-quote">Chưa tải được dữ liệu JSON.</p><p class="boot-caption">Hãy giải nén đầy đủ dự án và chạy <strong>RUN_WINDOWS.bat</strong> (Windows) hoặc <code>python3 -m http.server 5500</code> (Mac/Linux), sau đó mở <strong>localhost:5500</strong>.<br><br>${escapeHTML(error.message)}</p></div>`;
    }
  }
  main();
})();
