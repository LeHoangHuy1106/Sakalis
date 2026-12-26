/* Sakalis - nhắc lỗi chính tả cho phòng sáng tác. Chạy hoàn toàn trên trình duyệt.
   Chỉ tô sáng chữ nghi sai; bài viết chỉ đổi khi người viết tự bấm chọn cách viết khác.
   Kho từ dùng chung với bảng gợi ý vần (rhyme-suggest.js nạp assets/data/rhyme-words.js). */
(function(root){
  'use strict';
  const TONE=/[\u0300\u0301\u0303\u0309\u0323]/u,HOI='\u0309',NGA='\u0303';
  const ONSET=/^(ngh|ng|nh|gh|gi(?=[aăâeêoôơuư])|kh|ph|th|tr|ch|qu|[bcdđghklmnprstvx])?(.*)$/u;
  const BARE_RIME=/^(?:[aeiouy]|ai|ao|au|ay|eo|eu|ia|ie|ieu|iu|oa|oai|oay|oe|oi|ua|uay|ue|ui|uoi|uou|uu|uy|uya|(?:a|e|i|o|u|ie|uo|oa|ua|uye|ue|ye|oe)(?:m|n|p|t|c|ng|nh|ch))$/;
  /* Tiếng khẩu ngữ có thật nhưng kho từ không có. */
  const EXTRA='dùm tíc nhá nhé nha á à ạ ớ ờ ừ ừm hử hở hỡi ơi ui ôi hả hic hihi haha ok';
  /* Tiếng Anh viết giống tiếng Việt không dấu. */
  const ENGLISH=new Set(('a i me my we he she the then them than that this thing not hot cat let met get hat top pop hit bit hut hurt art part '+
    'moon soon room been see seen too good days is as his has was are for or of off if boy toy joy may day way say buy hey bye ex mix box sex next '+
    'sad mad bad bed red god dog car bar far war her sir girl us bus yes chat chip shop stop hop hip rap tap map cap lap tip trip cup up pub club '+
    'dream team tea sea ran run fun sun son won gun man men pen ten hen can pan fan van win pin tin sin in on an no so go to do you your '+
    'out about look book cool food foot mood door poor feel need keep deep sleep sweet meet free tree three rain pain gain again train').split(' '));

  /* Cặp hỏi/ngã mà cả hai cách viết đều có thể đúng: không nhắc. */
  const SKIP=new Set(('của nổi|giờ nghỉ|nhìn nổi|đả thương|đả động|lôi đả|chạm nổi|in nổi|nổi cơn|cầu nổi|chữ nổi|âu nổi|nên nổi|nên nỗi|'+
    'nửa lời|nửa là|nữa là|nửa ngày|nửa đường|mải vui|chẳng bõ|đến đỗi|thâm thẫm|tâm ngẩm|giãi tỏ|phải lẽ|vẻ người|mắt bão|tĩnh lặng').split('|'));
  /* Từ hay viết lẫn phụ âm hoặc âm cuối (ch/tr, s/x, d/gi, n/ng, c/t...). Chỉ nhắc quanh danh sách này,
     vì đoán rộng hơn sẽ báo nhầm rất nhiều câu thơ viết đúng. */
  const GUARD=('vô vàn|muôn vàn|màn đêm|chứa chan|chan chứa|chan hòa|cố gắng|van xin|buông lơi|buông tay|buông xuôi|buông lời|rung động|hụt hẫng|'+
    'tràn đầy|tràn ngập|than vãn|thở than|san sẻ|vươn mình|vươn lên|man mác|lành lặn|miên man|mơ màng|mênh mang|quằn quại|đắn đo|lỡ làng|'+
    'thiên đường|thế gian|trần gian|thời gian|không gian|nhân gian|phũ phàng|tan tành|tin tưởng|niềm tin|lênh đênh|thênh thang|than thở|chín chắn|'+
    'mảnh đời|bỏ mặc|mặc kệ|mặc dù|vượt qua|vượt lên|nhức nhói|đau nhức|giây phút|phút giây|đau thắt|quặn thắt|thắt lòng|hối tiếc|thương tiếc|luyến tiếc|'+
    'tiếc nuối|tiếc thương|nuối tiếc|tích tắc|hạnh phúc|mất mát|nức tiếng|nức nở|đặc biệt|biền biệt|biệt ly|tạm biệt|từ biệt|giã biệt|đúc kết|chặt tay|'+
    'lừa gạt|gieo rắc|lạc lõng|lạc loài|hiu hắt|bật khóc|ngõ cụt|cung bậc|khát khao|khao khát|khoảnh khắc|khắc khoải|day dứt|dai dẳng|'+
    'dại khờ|đắng cay|ray rứt|may mắn|che giấu|cất giấu|giấu giếm|giấu kín|giày vò|giày xéo|giãy giụa|dĩ vãng|vấn vương|vương vấn|vùi dập|dập vùi|dằn vặt|'+
    'gánh chịu|say sưa|xa xưa|ngày xưa|sa ngã|xuýt xoa|xót xa|xót thương|thương xót|sâu sắc|sắc son|sơ sài|xơ xác|xao xuyến|'+
    'sẵn sàng|sáng suốt|suốt đời|sợ sệt|khúc khích|ích kỷ|mù mịt|mịt mờ|mịt mù|chuyện tình|câu chuyện|trò chuyện|kể chuyện|nói chuyện|chuyện trò|truyện ngắn|'+
    'trống trải|trống vắng|trống rỗng|trân trọng|trân quý|chân thành|chân thật|chân trời|trăn trở|trằn trọc|chông chênh|chơi vơi|chênh vênh|chới với|'+
    'chậm trễ|trễ nải|trốn tránh|trong trẻo|tròn trịa|trôi dạt|trưởng thành|xúc động|xuất sắc|xem xét|xinh xắn|sinh sôi|sum vầy|sụt sùi|'+
    'sững sờ|xanh xao|xôn xao|xào xạc|xốn xang|sương mù|sương khói|giọt sương|màn sương|lung linh|long lanh|lấp lánh|lạnh lẽo|lạnh lùng|'+
    'lặng lẽ|lặng im|lo lắng|lắng nghe|nồng nàn|nâng niu|nỗi niềm|nỗi lòng|nỗi buồn|nỗi đau|nỗi nhớ|lỗi lầm|lầm lỗi|lầm lỡ|nát tan|tan nát|'+
    'bàng hoàng|bẽ bàng|ngỡ ngàng|bâng khuâng|bàn tay|bạt ngàn|ngút ngàn|dịu dàng|vội vàng|rõ ràng|nhẹ nhàng|phai tàn|lụi tàn|điêu tàn|úa tàn|'+
    'mỏng manh|mong manh|yếu đuối|run rẩy|rung rinh|rưng rưng|dửng dưng|dừng chân|dỗ dành|dang dở|dở dang|giận dỗi|giận hờn|giông bão|giằng xé|giản dị|'+
    'dìu dắt|dòng đời|dòng sông|dấu vết|dấu yêu|yêu dấu|gian nan|gian khổ|gian dối|dối gian|dối trá|giả dối|giả vờ|bao giờ|bây giờ|lang thang|'+
    'hoang mang|hoang vắng|hoang tàn|bình yên|yên bình|bình minh|linh hồn|tâm hồn|cô đơn|đơn côi|muộn màng|muộn phiền|phiền muộn|ngốc nghếch|nghẹn ngào|ngậm ngùi|bùi ngùi|'+
    'nghiêng ngả|ngượng ngùng|thiêng liêng|tan biến|tận cùng|cuối cùng|chung thủy|chung tình|thủy chung|chờ trông|trông chờ|trông ngóng|trông mong|ngóng trông|'+
    'kiên cường|vết thương|vết xước|hẹn ước|ước mơ|ước nguyện|cánh diều|bất chợt|thổn thức|thao thức|đánh thức|thức trắng|đánh mất|biến mất|bắt đầu|mắc kẹt|ngột ngạt|'+
    'chật vật|chật chội|nhạt nhòa|phai nhạt|nhạt phai|lướt qua|bước qua|bước chân|cất bước|ngọt ngào|mật ngọt').split('|');
  /* Trông giống lỗi của danh sách trên nhưng viết vậy vẫn đúng. */
  const ALSO=['vòng đời','dùi dập','không van'];
  const FINALS=[['c','t'],['n','ng'],['ch','t'],['nh','n']];
  const ONSETS=[['ch','tr'],['s','x'],['d','gi','r','v'],['l','n'],['ng','ngh'],['g','gh']];

  /* Tách tiếng thành phần chữ (giữ ă â ê ô ơ ư đ), thanh và chỗ đặt dấu. */
  function split(word){
    let plain='',tone='',at=-1;
    for(const c of String(word).toLowerCase().normalize('NFD')){if(TONE.test(c)){tone+=c;at=plain.normalize('NFC').length-1;}else plain+=c;}
    return {plain:plain.normalize('NFC'),tone,at};
  }
  /* Đặt dấu thanh đúng chỗ, theo kiểu "hoà, khoẻ, thuỷ". */
  function place(plain,tone){
    if(!tone)return plain;
    const m=plain.match(ONSET),start=(m[1]||'').length,r=m[2],v=(r.match(/^[aăâeêioôơuưy]+/u)||[''])[0];
    if(!v)return plain+tone;
    let i=Math.max(...[...'ăâêôơ'].map(c=>v.lastIndexOf(c)));
    if(i<0)i=v.lastIndexOf('ư');
    if(i<0){
      if(v.length===1)i=0;
      else if(r.length>v.length)i=v.length-1;
      else if(v.length>2)i=1;
      else i=/^(?:oa|oe|uy)$/.test(v)?1:0;
    }
    const p=start+i+1;
    return (plain.slice(0,p)+tone+plain.slice(p)).normalize('NFC');
  }
  /* "kỷ" và "kỉ", "mỹ" và "mĩ" đều được chấp nhận. */
  const yi=plain=>plain.replace(/^([hklmst])y$/u,'$1i');
  const cache=new Map();
  function norm(word){
    let n=cache.get(word);
    if(n===undefined){const s=split(word);n=place(yi(s.plain),s.tone);if(cache.size>20000)cache.clear();cache.set(word,n);}
    return n;
  }
  /* Kiểu cũ "hòa, khỏe, thủy" cũng đúng; "hòang", "cuả" thì không. */
  function misplaced(word){
    const s=split(word);if(s.tone.length!==1)return false;
    if(String(word).toLowerCase().normalize('NFC')===place(s.plain,s.tone))return false;
    return !(/(?:oa|oe|uy)$/.test(s.plain)&&!/^qu/.test(s.plain)&&s.at===s.plain.length-2);
  }
  const swapTone=word=>{const s=split(word);return s.tone===HOI?place(s.plain,NGA):s.tone===NGA?place(s.plain,HOI):null;};
  function confusions(word){
    const {plain,tone}=split(word),m=plain.match(ONSET),o=m[1]||'',r=m[2],out=new Set(),add=p=>out.add(norm(place(p,tone)));
    for(const g of ONSETS)if(g.includes(o))for(const x of g)if(x!==o)add(x+r);
    for(const g of FINALS)for(const f of g){
      if(!r.endsWith(f)||r.length===f.length)continue;
      for(const x of g)if(x!==f)add(o+r.slice(0,-f.length)+x);
    }
    if(r==='ay'||r==='ai')add(o+(r==='ay'?'ai':'ay'));
    const sw=swapTone(word);if(sw)out.add(norm(sw));
    return [...out];
  }

  let syllables=null,rank=null,pairs=null,wrongPairs=null;
  function build(data){
    syllables=new Map();rank=new Map();pairs=new Map();wrongPairs=new Map();
    const learn=(w,r)=>{
      const n=norm(w);if(!n||split(w).tone.length>1)return;
      if(!rank.has(n)||rank.get(n)>r)rank.set(n,r);
      if(!syllables.has(n))syllables.set(n,misplaced(w)?n:w);
    };
    String(data.single||'').split('|').forEach(learn);
    EXTRA.split(' ').forEach(w=>learn(w,5000));
    String(data.compound||'').split('|').forEach((c,i)=>{
      const w=c.split(' ');w.forEach(s=>learn(s,6000+i));
      // Từ hai tiếng dùng để đoán; cặp nằm trong cụm dài hơn chỉ để biết là đã đúng.
      for(let j=0;j+1<w.length;j++){const k=norm(w[j])+' '+norm(w[j+1]);if(w.length===2?!pairs.get(k):!pairs.has(k))pairs.set(k,w.length===2?c:'');}
    });
    const guard=GUARD.map(good=>[good,...good.split(' ').map(norm)]);
    for(const [good,a,b] of guard)pairs.set(a+' '+b,good);
    for(const ok of ALSO)pairs.set(ok,'');
    for(const [good,a,b] of guard)
      for(const k of [...confusions(a).map(x=>x+' '+b),...confusions(b).map(x=>a+' '+x)])if(!pairs.has(k)&&!wrongPairs.has(k))wrongPairs.set(k,good);
  }

  /* Đoán theo ngữ cảnh: các cặp chữ hay đi liền nhau trong thơ (assets/data/spell-pairs.js).
     Một chữ có thật nhưng lạc lõng ("xim lỗi") bị nhắc khi một chữ viết gần giống hợp với hai bên hơn hẳn. */
  let model=null;
  const MARGIN=6.5,SMOOTH=60,COMPOUND=20,SPAN=16384;
  const DIGITS='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+,-./:;<=>?@[]^_{}~';
  /* words: "chữ số-lần|...", xếp theo mức hay gặp. next: mỗi chữ một đoạn, trong đó các nhóm cách nhau bằng dấu cách
     ứng với số lần base*1.5^k; mỗi nhóm là các chữ đứng sau, ghi bằng khoảng cách giữa hai số thứ tự
     (nửa đầu DIGITS: hết số; nửa sau: còn chữ số tiếp theo). */
  function learnPairs(data){
    const id=new Map(),count=[],bi=new Map(),forms=new Map(),half=DIGITS.length>>1,value=new Map([...DIGITS].map((c,i)=>[c,i]));let total=0;
    data.words.split('|').forEach((x,i)=>{const [w,c]=x.split(' ');id.set(w,i);count.push(+c);total+=+c;});
    data.next.split('|').forEach((part,left)=>part.split(' ').forEach((group,k)=>{
      const n=Math.round(data.base*Math.pow(1.5,k));let at=-1,num=0;
      for(const c of group){const v=value.get(c);if(v>=half){num=num*half+v-half;continue;}at+=num*half+v+1;num=0;bi.set(left*SPAN+at,n);}
    }));
    for(const w of syllables.keys()){const {o,r,t}=parts(w),k=o+'|'+t;if(!forms.has(k))forms.set(k,[]);forms.get(k).push([r,w]);}
    const plain=new Map();
    for(const w of syllables.keys()){const k=w.normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d');if(k===w)continue;if(!plain.has(k))plain.set(k,[]);plain.get(k).push(w);}
    model={id,count,bi,total,forms,plain,near:new Map(),rimes:new Map()};
  }
  function parts(n){const s=split(n),m=s.plain.match(ONSET);return {o:m[1]||'',r:m[2],t:s.tone};}
  const KEYS=['qwertyuiop','asdfghjkl','zxcvbnm'];
  const adjacent=(a,b)=>KEYS.some((row,y)=>{const x=row.indexOf(a);if(x<0)return false;return [[y,x-1],[y,x+1],[y+1,x],[y+1,x-1],[y-1,x],[y-1,x+1]].some(([j,i])=>KEYS[j]?.[i]===b);});
  /* Các chữ có thật chỉ khác một lỗi nhỏ, kèm mức phạt: càng ít gặp kiểu lỗi đó thì càng phải chắc mới nhắc. */
  function neighbours(n){
    let list=model.near.get(n);if(list)return list;
    const out=new Map(),{o,r,t}=parts(n),add=(w,c)=>{if(w!==n&&syllables.has(w)&&!(out.get(w)<=c))out.set(w,c);};
    const sw=swapTone(n);if(sw)add(norm(sw),-1.5);
    if(ascii(n))for(const w of model.plain.get(n)||[])add(w,0); // quên bỏ dấu
    for(const w of confusions(n))add(w,.5);
    for(const x of ['','\u0300','\u0301',HOI,NGA,'\u0323'])add(norm(place(o+r,x)),1.5);
    for(const [x,w] of model.forms.get(o+'|'+t)||[]){
      const k=r<x?r+' '+x:x+' '+r;let d=model.rimes.get(k);
      if(d===undefined){d=distance(spread(r),spread(x),1.1);model.rimes.set(k,d);}
      if(d<=1.1)add(w,d<.6?1:d<=.7?1:1.8);
    }
    if(o.length===1)for(const x of 'bcdđghklmnpqrstvx')if(x==='đ'&&o==='d'||x==='d'&&o==='đ'||adjacent(o,x))add(norm(place(x+r,t)),1.5);
    list=[...out];model.near.set(n,list);return list;
  }
  const wordCount=w=>model.count[model.id.get(w)]||0;
  function pairCount(a,b){
    const i=model.id.get(a),j=model.id.get(b);
    return (i===undefined||j===undefined?0:model.bi.get(i*SPAN+j)||0)+(pairs.get(a+' '+b)?COMPOUND:0);
  }
  function fit(left,w,right){
    const p=(wordCount(w)+3)/model.total;
    let s=left?Math.log((pairCount(left,w)+SMOOTH*p+.5)/(wordCount(left)+SMOOTH)):Math.log(p);
    if(right)s+=Math.log((pairCount(w,right)+SMOOTH*(wordCount(right)+3)/model.total+.5)/(wordCount(w)+SMOOTH));
    return s;
  }
  function guess(left,n,right,margin){
    if(!left&&!right||left===n||right===n||left&&pairs.has(left+' '+n)||right&&pairs.has(n+' '+right))return null;
    const base=fit(left,n,right);let best=null;
    for(const [w,cost] of neighbours(n)){
      const l=left?pairCount(left,w):0,r=right?pairCount(w,right):0;if(Math.max(l,r)<20)continue;
      const gain=fit(left,w,right)-base-cost;
      if(gain>margin&&(!best||gain>best.gain))best={w,gain,side:l>=r?-1:1};
    }
    return best;
  }

  /* Gõ Telex bị sót: "khoong", "ddau". */
  function telex(word){
    const m=word.toLowerCase().match(/^([^aeiouyw]*)([a-z]+)$/);
    if(!m||!/^[a-z]+$/.test(word))return null;
    let head=m[1].replace(/^dd/,'đ'),tail=m[2],tone='';
    if(head==='d'&&/d$/.test(tail)){head='đ';tail=tail.slice(0,-1);}
    const t=tail.match(/[fsrxj]/);
    if(t){tone={f:'\u0300',s:'\u0301',r:HOI,x:NGA,j:'\u0323'}[t[0]];tail=tail.replace(t[0],'');}
    tail=tail.replace(/uwow?|uow/,'ươ').replace('aa','â').replace('ee','ê').replace('oo','ô').replace('aw','ă').replace('ow','ơ').replace(/uw|w/,'ư');
    const out=norm(place(head+tail,tone));
    return out!==norm(word)&&syllables.has(out)?out:null;
  }
  const bare=w=>BARE_RIME.test(w.match(ONSET)[2]);
  const ascii=w=>/^[a-z]+$/i.test(w);

  function tokens(line){
    const out=[];
    for(const m of line.matchAll(/[\p{L}\p{M}\p{N}]+/gu))out.push({raw:m[0],low:m[0].toLowerCase().normalize('NFC'),start:m.index,end:m.index+m[0].length,n:norm(m[0])});
    return out;
  }
  /* Trả về các chữ nghi sai: {start,end,word,fix,ignoreKey}. fix chỉ có khi đoán theo cả cụm hai chữ. */
  function check(text,{ignored=new Set(),margin=MARGIN}={}){
    if(!syllables)return [];
    const found=[];let offset=0;
    for(const line of text.split('\n')){
      const t=tokens(line),done=new Set();
      const flag=(a,b,ignoreKey,fix)=>found.push({start:offset+a.start,end:offset+b.end,word:line.slice(a.start,b.end),ignoreKey,fix});
      const joined=i=>i>=0&&i+1<t.length&&/^[ \t\u00a0]+$/.test(line.slice(t[i].end,t[i+1].start));
      const foreign=t.filter(x=>ascii(x.low)&&!syllables.has(x.n)&&(ENGLISH.has(x.low)||!bare(x.low))).length;
      t.forEach((x,i)=>{
        if(!/^[\p{Script=Latin}\p{M}]+$/u.test(x.raw)||x.raw.length<2&&ascii(x.raw)||ignored.has(x.low))return;
        if(syllables.has(x.n)&&!misplaced(x.raw))return;
        if(/^[ivxlc]{2,}$/.test(x.low))return; // số La Mã
        if(!/\p{Ll}/u.test(x.raw)&&x.raw.length<5&&ascii(x.raw))return; // viết tắt
        const named=/^\p{Lu}\P{Lu}*$/u.test(x.raw)&&!/(?:^|[.!?…:;"“”'‘’()\-–—])\s*$/u.test(line.slice(0,x.start));
        if(named)return; // tên riêng giữa câu
        if(ascii(x.low)&&(ENGLISH.has(x.low)||foreign>1||!bare(x.low)&&!telex(x.low)))return; // tiếng nước ngoài
        done.add(i);flag(x,x,x.low);
      });
      for(let i=0;i+1<t.length;i++){
        if(!joined(i)||done.has(i)||done.has(i+1))continue;
        const a=t[i],b=t[i+1],k=a.n+' '+b.n;
        if(pairs.has(k))continue;
        let good=wrongPairs.get(k);
        if(!good){
          const sa=swapTone(a.n),sb=swapTone(b.n);
          for(const [p,q] of [[sa,b.n],[a.n,sb],[sa,sb]]){
            const c=p&&q&&pairs.get(p+' '+q);
            if(c&&!SKIP.has(c.normalize('NFC'))){good=c;break;}
          }
        }
        if(!good)continue;
        const [ga,gb]=good.split(' '),da=norm(ga)!==a.n,db=norm(gb)!==b.n;
        // Chữ này đã đi thành từ với chữ bên kia ("của nỗi buồn") thì thôi.
        if(da&&!db&&joined(i-1)&&pairs.has(t[i-1].n+' '+a.n))continue;
        if(db&&!da&&joined(i+1)&&pairs.has(b.n+' '+t[i+2].n))continue;
        const key=a.low+' '+b.low;if(ignored.has(key))continue;
        flag(da?a:b,db?b:a,key,{phrase:good,text:da&&db?good:da?ga:gb});
        done.add(i);done.add(i+1);
      }
      if(model)for(let i=0;i<t.length;i++){
        const x=t[i];if(done.has(i)||!syllables.has(x.n)||ignored.has(x.low))continue;
        if(/^\p{Lu}\P{Lu}*$/u.test(x.raw)&&i&&!/[.!?…:;"“”'‘’()\-–—]\s*$/u.test(line.slice(0,x.start)))continue; // tên riêng
        const l=joined(i-1)&&!done.has(i-1)?i-1:-1,r=joined(i)&&!done.has(i+1)?i+1:-1;
        const g=guess(l<0?'':t[l].n,x.n,r<0?'':t[r].n,margin);if(!g)continue;
        const j=g.side<0?l:r,text=syllables.get(g.w),key=j<i?t[j].low+' '+x.low:x.low+' '+t[j].low;
        if(ignored.has(key))continue;
        flag(x,x,key,{phrase:j<i?t[j].low+' '+text:text+' '+t[j].low,text});
        done.add(i);
      }
      offset+=line.length+1;
    }
    return found.sort((x,y)=>x.start-y.start);
  }

  const SIMILAR=['sx','dr','ln','iy','nm','ct','vd','bv'];
  const near=(a,b)=>SIMILAR.some(p=>p.includes(a)&&p.includes(b));
  const isMark=c=>/\p{M}/u.test(c),weight=c=>isMark(c)?.55:1;
  const spread=w=>{const s=split(w);return [...s.plain.replace(/đ/g,'d\u0335').normalize('NFD'),...s.tone];};
  function distance(a,b,limit){
    let two=null,prev=[0];for(let j=0;j<b.length;j++)prev.push(prev[j]+weight(b[j]));
    for(let i=1;i<=a.length;i++){
      const x=a[i-1],row=[prev[0]+weight(x)];let low=row[0];
      for(let j=1;j<=b.length;j++){
        const y=b[j-1],change=x===y?0:isMark(x)&&isMark(y)?.55:isMark(x)||isMark(y)?1.4:near(x,y)?.7:1.1;
        let c=Math.min(prev[j]+weight(x),row[j-1]+weight(y),prev[j-1]+change);
        if(two&&j>1&&x===b[j-2]&&a[i-2]===y)c=Math.min(c,two[j-2]+.6);
        row.push(c);if(c<low)low=c;
      }
      if(low>limit)return Infinity;
      two=prev;prev=row;
    }
    return prev[b.length];
  }
  /* Các cách viết gần nhất, ưu tiên chữ hay gặp và chữ ghép được với hai chữ bên cạnh. */
  function suggest(word,{before='',after='',max=4}={}){
    if(!syllables)return [];
    const low=word.toLowerCase().normalize('NFC'),self=norm(low);
    if(syllables.has(self))return [syllables.get(self)];
    const out=new Map(),left=before&&norm(before),right=after&&norm(after);
    const add=(n,cost)=>{
      let s=cost+Math.log10(1+rank.get(n))*.16;
      if(left&&pairs.has(left+' '+n)||right&&pairs.has(n+' '+right))s-=.45;
      if(!out.has(n)||out.get(n)>s)out.set(n,s);
    };
    const t=ascii(low)&&telex(low);if(t)add(t,0);
    for(const n of confusions(self))if(syllables.has(n))add(n,.6);
    const letters=spread(self);
    for(const n of syllables.keys()){if(Math.abs(n.length-low.length)>2)continue;const d=distance(letters,spread(n),1.7);if(d<=1.7)add(n,d);}
    if(low.length>4)for(let i=2;i<=low.length-2;i++){ // hai chữ dính liền: "khôngvì"
      const l=norm(low.slice(0,i)),r=norm(low.slice(i));
      if((rank.get(l)??9e9)<1500&&(rank.get(r)??9e9)<1500)out.set(l+' '+r,pairs.has(l+' '+r)?.55:.75);
    }
    const best=[...out].sort((a,b)=>a[1]-b[1]);
    return best.filter(x=>x[1]<best[0][1]+1).slice(0,max).map(x=>x[0].split(' ').map(n=>syllables.get(n)).join(' '));
  }
  function likeCase(source,target){
    if(source.length>1&&!/\p{Ll}/u.test(source))return target.toLocaleUpperCase('vi-VN');
    return /^\p{Lu}/u.test(source)?target[0].toLocaleUpperCase('vi-VN')+target.slice(1):target;
  }

  const api={build,learnPairs,tokens,check,suggest,norm,misplaced,telex,likeCase};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}

  const base=(document.currentScript&&document.currentScript.src)||'';
  const PAIRS_URL=base?new URL('../data/spell-pairs.js?v=3.5.0',base).href:'./assets/data/spell-pairs.js?v=3.5.0';
  let pairsLoading=null;
  function loadPairs(){
    return pairsLoading||(pairsLoading=new Promise((ok,fail)=>{
      const s=document.createElement('script');s.src=PAIRS_URL;
      s.onload=()=>{const data=root.__SAKALIS_SPELL_PAIRS;if(!data)return fail(new Error('empty'));learnPairs(data);delete root.__SAKALIS_SPELL_PAIRS;ok();};
      s.onerror=()=>{s.remove();pairsLoading=null;fail(new Error('network'));};
      document.head.appendChild(s);
    }));
  }
  const PREF='sakalis:spell-on',IGNORED='sakalis:spell-ignored';
  const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}};
  const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
  const COPY=['fontFamily','fontSize','fontWeight','fontStyle','fontStretch','fontKerning','fontVariantLigatures','fontFeatureSettings','lineHeight',
    'letterSpacing','wordSpacing','textIndent','textAlign','textTransform','tabSize','direction','paddingTop','paddingRight','paddingBottom','paddingLeft',
    'borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth'];
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};

  /* fields: các textarea cần nhắc; toggle: nút bật/tắt, kèm số chữ nghi sai. */
  function mount({fields,toggle}){
    let on=read(PREF,true)!==false,ready=false;
    const saved=read(IGNORED,[]),ignored=new Set(Array.isArray(saved)?saved:[]);
    const saveIgnored=()=>write(IGNORED,[...ignored].slice(-500));
    const badge=toggle?.appendChild(el('span','spell-count'));
    const views=[];

    function status(){
      if(!toggle)return;
      const n=views.reduce((s,v)=>s+v.count(),0);
      toggle.setAttribute('aria-pressed',String(on));
      badge.textContent=n||'';badge.hidden=!n;
      toggle.title=!on?'Bật nhắc chính tả':n?`${n} chỗ nghi sai chính tả. Bấm vào chữ được tô để xem gợi ý; bấm nút này để tắt nhắc.`:'Tắt nhắc chính tả';
    }
    /* Lớp gương nằm dưới textarea, chữ trong suốt, chỉ hiện vệt tô. Nội dung textarea không bị đụng tới. */
    function view(field){
      const nativeSpell=field.getAttribute('spellcheck');
      const wrap=el('div','spell-wrap'),mirror=el('div','spell-mirror'),pop=el('div','spell-pop');
      mirror.setAttribute('aria-hidden','true');pop.hidden=true;pop.setAttribute('role','group');pop.setAttribute('aria-label','Gợi ý chính tả');
      field.before(wrap);wrap.append(mirror,field,pop);
      let marks=[],shown=field.value,timer=null,composing=false,typing=false,active=null;

      function layout(){
        const cs=getComputedStyle(field);
        for(const p of COPY)mirror.style[p]=cs[p];
        mirror.style.left=field.offsetLeft+'px';mirror.style.top=field.offsetTop+'px';
        mirror.style.width=field.clientWidth+parseFloat(cs.borderLeftWidth)+parseFloat(cs.borderRightWidth)+'px';
        mirror.style.height=field.offsetHeight+'px';mirror.scrollTop=field.scrollTop;
      }
      function paint(){
        const text=field.value,parts=[];let at=0;
        for(const m of marks){m.node=el('mark','',text.slice(m.start,m.end));parts.push(text.slice(at,m.start),m.node);at=m.end;}
        mirror.replaceChildren(...(marks.length?[...parts,text.slice(at)+'\n']:[]));
        if(marks.length)layout();
        status();
      }
      function run(){
        clearTimeout(timer);
        if(!field.isConnected||!ready)return;
        close();shown=field.value;
        marks=on&&!field.readOnly?check(shown,{ignored}):[];
        // Chữ đang gõ dở thì chưa nhắc.
        if(typing&&document.activeElement===field)marks=marks.filter(m=>m.end!==field.selectionStart);
        paint();
      }
      /* Dời các vệt tô theo chữ ngay khi gõ, rồi mới dò lại sau khi ngừng tay. */
      function changed(){
        const now=field.value,max=Math.min(shown.length,now.length);let a=0,b=0;
        while(a<max&&shown[a]===now[a])a++;
        while(b<max-a&&shown[shown.length-1-b]===now[now.length-1-b])b++;
        const tail=shown.length-b,move=now.length-shown.length;
        marks=marks.filter(m=>m.end<a||m.start>tail).map(m=>m.start>tail?{...m,start:m.start+move,end:m.end+move}:m);
        shown=now;close();paint();later(450);
      }
      function later(ms){clearTimeout(timer);timer=setTimeout(()=>composing?later(450):run(),ms);}

      function close(){pop.hidden=true;pop.replaceChildren();active?.node.classList.remove('is-open');active=null;}
      function position(node){
        const w=wrap.getBoundingClientRect(),r=node.getClientRects()[0]||node.getBoundingClientRect(),vv=root.visualViewport;
        pop.style.left=Math.max(0,Math.min(r.left-w.left,w.width-pop.offsetWidth))+'px';
        const tray=document.querySelector('.rhyme-panel.is-floating:not([hidden])')?.getBoundingClientRect();
        let floor=vv?vv.offsetTop+vv.height:root.innerHeight;
        if(tray&&tray.left<r.right&&tray.top>r.bottom)floor=Math.min(floor,tray.top);
        const up=r.bottom+8+pop.offsetHeight>floor&&r.top-8-pop.offsetHeight>0;
        pop.style.top=(up?r.top-w.top-pop.offsetHeight-6:r.bottom-w.top+6)+'px';
      }
      function open(m){
        close();active=m;m.node.classList.add('is-open');
        const text=field.value,before=(text.slice(0,m.start).match(/([\p{L}\p{M}]+)[ \t]+$/u)||[])[1],after=(text.slice(m.end).match(/^[ \t]+([\p{L}\p{M}]+)/u)||[])[1];
        const options=m.fix?[{text:m.fix.text,label:m.fix.phrase}]:suggest(m.word,{before,after}).map(s=>({text:s,label:s}));
        pop.append(el('p','spell-title',options.length?'Có phải là:':'Chữ này có vẻ chưa đúng chính tả.'));
        if(options.length){const box=el('div','spell-options');for(const o of options)box.append(button(/\p{Ll}/u.test(m.word)?o.label:o.label.toLocaleUpperCase('vi-VN'),'spell-option',()=>replace(m,o.text)));pop.append(box);}
        const foot=el('div','spell-foot');
        foot.append(button('Giữ nguyên, đừng nhắc nữa','spell-ignore',()=>ignore(m)),button('Đóng','spell-close',close));
        pop.append(foot);pop.hidden=false;position(m.node);
      }
      function replace(m,value){
        close();
        if(field.readOnly||field.value.slice(m.start,m.end)!==m.word){run();return;}
        const out=likeCase(m.word,value),top=field.scrollTop;
        field.focus({preventScroll:true});field.setSelectionRange(m.start,m.end);
        // execCommand giữ được Ctrl+Z.
        if(!document.execCommand('insertText',false,out)){field.setRangeText(out,m.start,m.end,'end');field.dispatchEvent(new Event('input',{bubbles:true}));}
        field.scrollTop=top;typing=false;run();
      }
      function ignore(m){
        const key=m.ignoreKey,left=pop.style.left,top=pop.style.top;
        ignored.add(key);saveIgnored();views.forEach(v=>v.run());
        const foot=el('div','spell-foot');
        foot.append(button('Hoàn tác','spell-ignore',()=>{ignored.delete(key);saveIgnored();views.forEach(v=>v.run());}),button('Đóng','spell-close',close));
        pop.append(el('p','spell-title',`Sẽ không nhắc “${key}” nữa.`),foot);
        pop.style.left=left;pop.style.top=top;pop.hidden=false;
      }

      field.addEventListener('compositionstart',()=>{composing=true;});
      field.addEventListener('compositionend',()=>{composing=false;later(450);});
      field.addEventListener('input',()=>{typing=true;changed();});
      field.addEventListener('blur',()=>{if(typing){typing=false;later(150);}});
      field.addEventListener('scroll',()=>{mirror.scrollTop=field.scrollTop;if(!pop.hidden)close();});
      field.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){e.stopPropagation();close();}});
      field.addEventListener('keyup',e=>{if(typing&&/^(Arrow|Home|End|Page)/.test(e.key||'')){typing=false;later(150);}});
      field.addEventListener('click',e=>{
        if(field.selectionStart!==field.selectionEnd)return;
        const hit=marks.find(m=>[...m.node.getClientRects()].some(r=>e.clientX>=r.left-2&&e.clientX<=r.right+2&&e.clientY>=r.top-3&&e.clientY<=r.bottom+3));
        if(hit&&hit!==active)open(hit);else close();
      });
      pop.addEventListener('mousedown',e=>e.preventDefault()); // không làm mất con trỏ trong bài
      const outside=e=>{if(!field.isConnected)document.removeEventListener('pointerdown',outside,true);else if(!pop.hidden&&!wrap.contains(e.target))close();};
      document.addEventListener('pointerdown',outside,true);
      if(root.ResizeObserver)new ResizeObserver(()=>{if(marks.length)layout();}).observe(field);
      return {run,layout,count:()=>marks.length,refresh(){typing=false;run();},
        native(){if(on&&ready)field.setAttribute('spellcheck','false');else if(nativeSpell===null)field.removeAttribute('spellcheck');else field.setAttribute('spellcheck',nativeSpell);}};
    }

    views.push(...fields.map(view));
    const apply=()=>{views.forEach(v=>{v.native();v.refresh();});status();};
    toggle?.addEventListener('click',()=>{on=!on;write(PREF,on);apply();});
    status();
    root.SakalisRhyme.words().then(data=>{if(!syllables)build(data);ready=true;apply();
      // Chưa có kho cặp chữ thì vẫn nhắc theo từ điển; có rồi thì dò lại kỹ hơn.
      loadPairs().then(()=>views.forEach(v=>v.run()),()=>{});
    },()=>{if(toggle)toggle.hidden=true;});
    document.fonts?.ready.then(()=>views.forEach(v=>v.layout()));
    return {refresh:()=>views.forEach(v=>v.refresh()),layout:()=>views.forEach(v=>v.layout())};
  }
  root.SakalisSpell={...api,mount};
})(typeof window!=='undefined'?window:globalThis);
