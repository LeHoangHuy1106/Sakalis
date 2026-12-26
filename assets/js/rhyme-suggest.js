/* Sakalis - gợi ý vần cho phòng sáng tác. Chạy hoàn toàn trên trình duyệt.
   Dữ liệu từ: assets/data/rhyme-words.js (nạp khi mở phòng sáng tác). */
(function(root){
  'use strict';
  const TONES={'\u0300':'huyền','\u0301':'sắc','\u0303':'ngã','\u0309':'hỏi','\u0323':'nặng'};
  const ONSET=/^(ngh|ng|nh|gh|kh|ph|th|tr|ch|qu|[bcdđghklmnprstvx])?(.*)$/u;
  const RIMES=new Set(('a ă â e ê i o ô ơ u ư ia ua ưa ai ay ây ao au âu eo êu iu iêu oi ôi ơi ui ưi uôi ươi ưu ươu '+
    'am ăm âm em êm im iêm om ôm ơm um uôm ươm ap ăp âp ep êp ip iêp op ôp ơp up ươp '+
    'an ăn ân en ên in iên on ôn ơn un uôn ươn at ăt ât et êt it iêt ot ôt ơt ut ưt uôt ươt '+
    'ang ăng âng eng iêng ong ông ung ưng uông ương ac ăc âc ec iêc oc ôc uc ưc uôc ươc anh ênh inh ach êch ich').split(' '));
  RIMES.delete('ă');RIMES.delete('â');
  // Vần thông: các vần gần âm, thơ Việt vẫn cho hiệp với nhau.
  const NEAR=['a ơ','ơ ư ưa','e ê','ê i ia','o ô','ô u ua','ai ay','ay ây','ai oi ơi','oi ôi ơi ui ưi uôi ươi','ao au','au âu',
    'ao eo','eo êu iêu iu','âu ưu ươu','am ơm ươm','am ăm âm','em êm im iêm','om ôm um uôm','an ơn ươn','an ăn ân','en ên in iên',
    'on ôn un uôn','ang ương uông','ang ăng âng ưng','ong ông ung uông','anh ênh inh','eng iêng','at ơt ươt','at ăt ât','ât ưt','et êt it iêt',
    'ot ôt ut uôt','ac ươc','ac ăc âc ưc','oc ôc uc uôc','ec iêc','ach êch ich','ap ơp ươp','ap ăp âp','ep êp ip iêp','op ôp up'].map(g=>g.split(' '));

  /* Tách một tiếng thành vần (bỏ âm đệm: hoài, ngoài hiệp với tài) và thanh. */
  function parse(word){
    let tone='ngang',plain='';
    for(const c of String(word||'').toLowerCase().normalize('NFD')){if(TONES[c]){if(tone!=='ngang')return null;tone=TONES[c];}else plain+=c;}
    plain=plain.normalize('NFC');
    let onset,rime;
    if(/^gi./u.test(plain)&&/^gi[aăâeêoôơuư]/u.test(plain)){onset='gi';rime=plain.slice(2);if(rime[0]==='ê'&&rime.length>1)rime='i'+rime;}
    else{const m=plain.match(ONSET);onset=m[1]||'';rime=m[2];}
    if(onset==='qu'){if(rime==='ôc')rime='uôc';}
    else if(/^o[aăe]/u.test(rime)||/^u[âêyơ]/u.test(rime))rime=rime.slice(1);
    if(rime.startsWith('oo'))rime=rime.slice(1);
    if(rime[0]==='y')rime='i'+rime.slice(1);
    if(!RIMES.has(rime))return null;
    if(/(?:[ptc]|ch)$/u.test(rime)&&tone!=='sắc'&&tone!=='nặng')return null;
    return {rime,tone,level:tone==='ngang'||tone==='huyền',onset};
  }
  /* "hoà" và "hòa" là một tiếng: so sánh theo chữ không dấu + thanh. */
  function key(word){
    let mark='',plain='';
    for(const c of String(word).toLowerCase().normalize('NFD')){if(TONES[c])mark=c;else plain+=c;}
    return plain.normalize('NFC')+mark;
  }
  const nearRimes=rime=>{const s=new Set();for(const g of NEAR)if(g.includes(rime))g.forEach(r=>s.add(r));s.delete(rime);return [...s];};

  let index=null;
  function buildIndex(data){
    const make=text=>{
      const byRime=new Map();
      String(text||'').split('|').forEach((word,rank)=>{
        const last=word.slice(word.lastIndexOf(' ')+1),p=parse(last);if(!p)return;
        if(!byRime.has(p.rime))byRime.set(p.rime,[]);
        byRime.get(p.rime).push({word,rank,level:p.level,last:key(last)});
      });
      return byRime;
    };
    index={single:make(data.single),compound:make(data.compound)};
  }
  /* Trả về từ đơn và từ ghép hiệp vần với tiếng cuối của `word`. */
  function find(word,{sameTone=true,near=false}={}){
    const last=lastWord(word),p=parse(last);
    if(!p||!index)return null;
    const self=key(last);
    const take=(map,rimes)=>rimes.flatMap(r=>map.get(r)||[]).filter(e=>e.last!==self&&(!sameTone||e.level===p.level)).sort((a,b)=>a.rank-b.rank);
    // Không để một tiếng cuối chiếm hết đầu danh sách từ ghép.
    const spread=list=>{const seen=new Map();return list.map(e=>{const n=seen.get(e.last)||0;seen.set(e.last,n+1);return {e,s:(e.rank+150)*(1+n*.6)};}).sort((a,b)=>a.s-b.s).map(x=>x.e);};
    const words=list=>list.map(e=>e.word);
    const nr=near?nearRimes(p.rime):[];
    return {word:last,rime:p.rime,level:p.level,single:words(take(index.single,[p.rime])),compound:words(spread(take(index.compound,[p.rime]))),
      nearSingle:words(take(index.single,nr)),nearCompound:words(spread(take(index.compound,nr)))};
  }
  function lastWord(line){const m=String(line||'').normalize('NFC').match(/\p{L}+(?=[^\p{L}]*$)/u);return m?m[0]:'';}

  const api={parse,key,find,lastWord,buildIndex};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}

  const base=(document.currentScript&&document.currentScript.src)||'';
  const DATA_URL=base?new URL('../data/rhyme-words.js?v=3.3.0',base).href:'./assets/data/rhyme-words.js?v=3.3.0';
  let loading=null,words=null;
  function load(){
    if(index)return Promise.resolve();
    return loading||(loading=new Promise((ok,fail)=>{
      const s=document.createElement('script');s.src=DATA_URL;
      s.onload=()=>{const data=root.__SAKALIS_RHYME_WORDS;if(!data){loading=null;fail(new Error('empty'));return;}words=data;buildIndex(data);delete root.__SAKALIS_RHYME_WORDS;ok();};
      s.onerror=()=>{s.remove();loading=null;fail(new Error('network'));};
      document.head.appendChild(s);
    }));
  }
  const PREF='sakalis:rhyme-prefs';
  const readPrefs=()=>{try{return JSON.parse(localStorage.getItem(PREF)||'{}')||{};}catch{return {};}};
  const FIRST={single:36,compound:36},MORE=60;

  /* textarea: khung thơ; host: chỗ đặt bảng; toggle: nút ẩn/hiện.
     docked(): bảng đang nằm cố định trong cột phải (true) hay là khay nổi (false). */
  function mount({textarea,host,toggle,docked=()=>true}){
    const prefs={sameTone:true,near:false,open:true,...readPrefs()};
    const savePrefs=()=>{try{localStorage.setItem(PREF,JSON.stringify(prefs));}catch{}};
    let word='',manual=false,floating=false,limits={},timer=null,holdOnce=false,state='loading';
    host.classList.add('rhyme-panel');
    host.setAttribute('aria-label','Gợi ý vần');
    host.innerHTML=`<div class="rhyme-head"><strong>Gợi ý vần</strong><button type="button" class="rhyme-close" aria-label="Ẩn gợi ý vần" title="Ẩn gợi ý vần">×</button></div>
      <div class="rhyme-search"><input type="text" class="rhyme-input" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ chữ cần tìm vần..." aria-label="Chữ cần tìm vần"></div>
      <div class="rhyme-mode"><span class="rhyme-mode-text"></span><button type="button" class="rhyme-auto" hidden>Theo câu đang viết</button></div>
      <div class="rhyme-ends" role="group" aria-label="Chữ cuối các câu gần đây" hidden></div>
      <div class="rhyme-filters"><button type="button" data-pref="sameTone"></button><button type="button" data-pref="near">Thêm vần gần</button></div>
      <div class="rhyme-results"></div>`;
    const q=s=>host.querySelector(s),input=q('.rhyme-input'),results=q('.rhyme-results');
    input.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});

    function lineEnds(){
      const text=textarea.value.normalize('NFC'),caret=Math.min(textarea.selectionStart??text.length,text.length);
      const stop=text.indexOf('\n',caret);
      return text.slice(0,stop<0?text.length:stop).split('\n').map(lastWord).filter(w=>w&&parse(w));
    }
    function currentLineEnd(){
      const text=textarea.value,caret=textarea.selectionStart??text.length,stop=text.indexOf('\n',caret);
      const lines=text.slice(0,stop<0?text.length:stop).split('\n');
      while(lines.length&&!lines[lines.length-1].trim())lines.pop(); // dòng mới còn trống: giữ vần của câu trên
      return lastWord(lines[lines.length-1]||'');
    }
    const section=(title,list,kind)=>{
      if(!list.length)return '';
      const n=limits[kind]||FIRST[kind.startsWith('c')?'compound':'single'];
      return `<section class="rhyme-group"><h3>${title} <small>${list.length.toLocaleString('vi-VN')}</small></h3><div class="rhyme-words">${list.slice(0,n).map(w=>`<button type="button" class="rhyme-word" data-word="${w}">${w}</button>`).join('')}</div>${list.length>n?`<button type="button" class="rhyme-more" data-more="${kind}" data-n="${n+MORE}">Xem thêm</button>`:''}</section>`;
    };
    function render(){
      const parsed=parse(lastWord(word)),tone=q('[data-pref=sameTone]'),near=q('[data-pref=near]');
      tone.textContent=parsed?(parsed.level?'Chỉ thanh bằng':'Chỉ thanh trắc'):'Chỉ cùng thanh';
      tone.setAttribute('aria-pressed',String(prefs.sameTone));near.setAttribute('aria-pressed',String(prefs.near));
      q('.rhyme-mode-text').textContent=manual?'Đang giữ vần này':'Theo chữ cuối câu đang viết';
      q('.rhyme-auto').hidden=!manual;
      const ends=[...new Map(lineEnds().slice(-8).reverse().map(w=>[key(w),w.toLowerCase()])).values()].slice(0,5);
      const box=q('.rhyme-ends');box.hidden=ends.length<2;
      box.innerHTML='<span>Cuối câu:</span>'+ends.map(w=>`<button type="button" data-end="${w}" aria-pressed="${manual&&key(w)===key(word)}">${w}</button>`).join('');
      const note=t=>{results.innerHTML=`<p class="rhyme-note">${t}</p>`;};
      if(state==='loading')return note('Đang mở kho vần...');
      if(state==='error'){note('Không tải được kho vần.');const b=document.createElement('button');b.type='button';b.className='rhyme-more';b.dataset.retry='1';b.textContent='Thử lại';results.appendChild(b);return;}
      if(!word.trim())return note('Viết một câu thơ, hoặc gõ một chữ vào ô phía trên để xem các từ cùng vần.');
      const r=find(word,prefs);
      if(!r)return note('Chữ này chưa phải một tiếng Việt hoàn chỉnh nên chưa tìm được vần.');
      results.innerHTML=(section('Từ đơn',r.single,'single')+section('Từ ghép',r.compound,'compound')+
        section('Từ đơn vần gần',r.nearSingle,'singleNear')+section('Từ ghép vần gần',r.nearCompound,'compoundNear'))||
        '<p class="rhyme-note">Không có từ nào khớp. Thử bật “Thêm vần gần” hoặc bỏ lọc thanh.</p>';
    }
    function setWord(next){if(key(next)!==key(word)){word=next;limits={};results.scrollTop=0;}render();}
    function follow(){
      if(manual){render();return;}
      const next=currentLineEnd();
      if(!textarea.value.trim()){if(document.activeElement!==input)input.value='';setWord('');return;}
      if(!next||!parse(next)){render();return;} // đang gõ dở một chữ: giữ gợi ý cũ
      if(document.activeElement!==input)input.value=next.toLowerCase();
      setWord(next.toLowerCase());
    }
    function schedule(){clearTimeout(timer);timer=setTimeout(()=>{if(!host.isConnected)return;if(holdOnce){holdOnce=false;return;}follow();},160);}
    function pin(value){manual=true;input.value=value;setWord(value);}
    function insert(value){
      if(textarea.readOnly||textarea.disabled)return;
      const start=textarea.selectionStart,end=textarea.selectionEnd,text=textarea.value,before=text.slice(0,start),after=text.slice(end);
      let out=value;
      if(/(?:^|\n)[ \t]*$/u.test(before))out=out[0].toLocaleUpperCase('vi-VN')+out.slice(1);
      if(before&&!/[\s(“"'‘\-]$/u.test(before))out=' '+out;
      if(/^[\p{L}\p{N}]/u.test(after))out+=' ';
      const top=textarea.scrollTop;
      textarea.focus({preventScroll:true});textarea.setSelectionRange(start,end);
      holdOnce=true; // danh sách đứng yên để còn chọn tiếp
      if(!document.execCommand('insertText',false,out)){textarea.setRangeText(out,start,end,'end');textarea.dispatchEvent(new Event('input',{bubbles:true}));}
      textarea.scrollTop=top;schedule();
    }
    function sync(){
      const isDocked=docked(),shown=isDocked?prefs.open:floating;
      host.classList.toggle('is-floating',!isDocked);host.hidden=!shown;
      if(toggle){toggle.setAttribute('aria-pressed',String(shown));toggle.title=shown?'Ẩn gợi ý vần':'Hiện gợi ý vần';}
      document.body.classList.toggle('rhyme-docked',isDocked&&shown);document.body.classList.toggle('rhyme-floating',!isDocked&&shown);
    }
    function setShown(value){if(docked()){prefs.open=value;savePrefs();}else floating=value;sync();}
    function start(){state='loading';render();load().then(()=>{state='ready';follow();},()=>{state='error';render();});}

    host.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();}); // không làm mất con trỏ trong bài
    host.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.dataset.word)insert(b.dataset.word);
      else if(b.dataset.end)pin(b.dataset.end);
      else if(b.dataset.more){limits[b.dataset.more]=Number(b.dataset.n);render();}
      else if(b.dataset.pref){prefs[b.dataset.pref]=!prefs[b.dataset.pref];savePrefs();limits={};render();}
      else if(b.dataset.retry)start();
      else if(b.classList.contains('rhyme-auto')){manual=false;input.blur();follow();}
      else if(b.classList.contains('rhyme-close'))setShown(false);
    });
    input.addEventListener('input',()=>{if(input.value.trim()){manual=true;setWord(input.value);}else{manual=false;follow();}});
    for(const type of ['input','click','keyup','focus'])textarea.addEventListener(type,e=>{
      if(type==='keyup'&&!/^(Arrow|Home|End|Page)/.test(e.key||''))return;schedule();});
    toggle?.addEventListener('click',()=>setShown(host.hidden));
    const onResize=()=>{if(!host.isConnected){cleanup();return;}sync();};
    // Bàn phím ảo che đáy màn hình: đẩy khay lên trên bàn phím.
    const vv=root.visualViewport,onViewport=()=>{if(!host.isConnected){cleanup();return;}const covered=Math.max(0,Math.round(root.innerHeight-vv.height-vv.offsetTop));host.style.setProperty('--rhyme-keyboard',covered+'px');host.style.setProperty('--rhyme-view',Math.round(vv.height)+'px');host.classList.toggle('is-tight',vv.height<560);};
    function cleanup(){document.body.classList.remove('rhyme-docked','rhyme-floating');root.removeEventListener('resize',onResize);vv?.removeEventListener('resize',onViewport);vv?.removeEventListener('scroll',onViewport);}
    root.addEventListener('resize',onResize);vv?.addEventListener('resize',onViewport);vv?.addEventListener('scroll',onViewport);
    sync();if(vv)onViewport();start();
    return {refresh(){manual=false;holdOnce=false;word='';follow();},sync};
  }
  root.SakalisRhyme={...api,mount,words:()=>load().then(()=>words)}; // words: kho từ thô, spell-hint.js dùng chung
})(typeof window!=='undefined'?window:globalThis);
