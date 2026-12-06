/* One continuous book for every poem in a volume. */
function initializeVolumeBook(poems, volumeName) {
  const mount = document.getElementById('volume-book-mount');
  if (!mount || !poems?.length) return;
  const safe = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const pages = [{ type: 'cover', title: volumeName }];
  const capacity = () => matchMedia('(max-width: 640px)').matches ? 12 : 16;
  const makePages = () => {
    pages.splice(1);
    const max = capacity();
    poems.forEach((poem, poemIndex) => {
      const lines = String(poem.content || 'Bài thơ chưa có nội dung.').normalize('NFC').replace(/\r\n?/g, '\n').split('\n');
      let chunks = [], chunk = [];
      for (const line of lines) {
        if (!line.trim()) { if (chunk.length && chunk.at(-1) !== '') chunk.push(''); continue; }
        if (chunk.filter(Boolean).length >= max) { while (chunk.at(-1) === '') chunk.pop(); chunks.push(chunk); chunk = []; }
        chunk.push(line);
      }
      while (chunk.at(-1) === '') chunk.pop();
      if (chunk.length) chunks.push(chunk);
      if (!chunks.length) chunks = [['Bài thơ chưa có nội dung.']];
      chunks.forEach((chunkLines, part) => pages.push({type:'poem', poem, poemIndex, part, lines:chunkLines}));
    });
    pages.push({ type: 'end', title: volumeName });
  };
  makePages();
  mount.innerHTML = `<section class="volume-reader" id="volume-reader" aria-label="Đọc tập thơ ${safe(volumeName)}">
    <div class="volume-reader-heading"><div><span class="eyebrow">MỞ SÁCH / ĐỌC LIỀN MẠCH</span><h2>Một cuốn sách,<br><em>${safe(poems.length)} bài thơ.</em></h2><p>Các bài thơ được xếp theo thứ tự trong tập. Lật trang để đi từ bài này sang bài tiếp theo.</p></div><button class="volume-toc-toggle" id="volume-toc-toggle" type="button" aria-expanded="false" aria-controls="volume-toc">Mục lục <span>+</span></button></div>
    <div class="volume-reader-layout"><nav class="volume-book-toc" id="volume-toc" aria-label="Mục lục tập thơ"><span class="volume-toc-label">TRONG CUỐN SÁCH</span>${poems.map((p,i)=>`<button type="button" data-poem-index="${i}"><span>${String(i+1).padStart(2,'0')}</span><strong>${safe(p.title)}</strong></button>`).join('')}</nav>
    <div class="volume-book-area"><div class="volume-book-scene" id="volume-book-scene"><div class="volume-book-shadow"></div><div class="volume-book-object"><div class="volume-book-back"></div><article class="volume-book-page" id="volume-book-page" aria-live="polite"></article><button class="volume-book-cover" id="volume-book-cover" type="button" aria-label="Mở sách"><span>SAKALIS<br><small>TUYỂN TẬP THƠ</small></span><strong>${safe(volumeName)}</strong><i>❦</i><span class="volume-cover-byline">BNA · ${poems.length} BÀI THƠ</span></button></div><button class="volume-page-zone volume-page-zone--prev" type="button" aria-label="Trang trước"></button><button class="volume-page-zone volume-page-zone--next" type="button" aria-label="Trang sau"></button><span class="volume-book-halo" aria-hidden="true"></span></div>
    <div class="volume-book-controls"><button type="button" id="volume-page-prev" aria-label="Trang trước">‹</button><span id="volume-page-status" role="status" aria-live="polite"></span><button type="button" id="volume-page-next" aria-label="Trang sau">›</button><button type="button" id="volume-book-fullscreen" aria-label="Toàn màn hình">⛶</button></div><input class="volume-book-seek" id="volume-book-seek" type="range" min="1" max="${pages.length}" value="1" aria-label="Chọn trang trong sách"><p class="volume-book-hint">Vuốt hoặc dùng phím mũi tên để lật trang</p></div></div>
  </section>`;
  const scene=document.getElementById('volume-book-scene'), book=mount.querySelector('.volume-book-object'), cover=document.getElementById('volume-book-cover'), paper=document.getElementById('volume-book-page'), toc=document.getElementById('volume-toc'), toggle=document.getElementById('volume-toc-toggle'), status=document.getElementById('volume-page-status'), seek=document.getElementById('volume-book-seek'), prev=document.getElementById('volume-page-prev'), next=document.getElementById('volume-page-next');
  let index=0, opened=false, busy=false, timer=0, startX=0;
  const render = () => {
    const page=pages[index];
    if(page.type==='cover') paper.innerHTML=`<div class="volume-paper-cover"><span>SAKALIS · THƯ VIỆN THƠ</span><i>❦</i><strong>${safe(volumeName)}</strong><small>TUYỂN TẬP THƠ · BNA</small><b>✦</b></div>`;
    else if(page.type==='end') paper.innerHTML=`<div class="volume-paper-end"><span>❦</span><strong>Hết một tập thơ.</strong><small>Cảm ơn bạn đã đọc đến trang cuối.</small><a href="#volume-poem-grid">Trở về mục lục</a></div>`;
    else { const first=page.part===0; paper.innerHTML=`<header class="volume-paper-head"><span>${safe(volumeName)}</span><b>✦</b></header>${first?`<div class="volume-poem-heading"><small>BÀI THƠ ${String(page.poemIndex+1).padStart(2,'0')} / ${safe(page.poem.collection||'SAKALIS')}</small><h3>${safe(page.poem.title)}</h3><time>${safe(compositionDate(page.poem))}</time></div>`:`<div class="volume-poem-continuation"><span>${safe(page.poem.title)}</span><small>TIẾP THEO</small></div>`}<div class="volume-poem-lines">${page.lines.map(line=>line?`<span>${safe(line)}</span>`:'<i aria-hidden="true"></i>').join('')}</div><footer class="volume-paper-foot"><span>BNA</span><span>${String(index).padStart(2,'0')}</span></footer>`; }
    status.textContent=`${index+1} / ${pages.length}`; seek.value=String(index+1); prev.disabled=index===0; next.disabled=index===pages.length-1;
  };
  render();
  const turn = (step) => { if (!opened) { cover.click(); return; } const target=Math.max(0,Math.min(pages.length-1,index+step)); if(target===index||busy)return; busy=true; const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches; if(reduced){index=target;render();busy=false;return;} paper.classList.remove('is-turning-forward','is-turning-back'); void paper.offsetWidth; paper.classList.add(step>0?'is-turning-forward':'is-turning-back'); timer=setTimeout(()=>{paper.classList.remove('is-turning-forward','is-turning-back');index=target;render();busy=false;},430); };
  cover.addEventListener('click',()=>{ if(opened)return; opened=true; scene.classList.add('is-open'); book.classList.add('is-open'); cover.setAttribute('aria-label','Đã mở sách'); timer=setTimeout(()=>{index=1;render();},360); });
  prev.addEventListener('click',()=>turn(-1));next.addEventListener('click',()=>turn(1));
  scene.querySelector('.volume-page-zone--prev').addEventListener('click',()=>turn(-1));scene.querySelector('.volume-page-zone--next').addEventListener('click',()=>turn(1));
  seek.addEventListener('input',()=>{clearTimeout(timer);busy=false;opened=true;scene.classList.add('is-open');book.classList.add('is-open');index=Math.max(0,Math.min(pages.length-1,Number(seek.value)-1));render();});
  toc.querySelectorAll('[data-poem-index]').forEach(button=>button.addEventListener('click',()=>{opened=true;scene.classList.add('is-open');book.classList.add('is-open');index=pages.findIndex(page=>page.type==='poem'&&page.poemIndex===Number(button.dataset.poemIndex));render();if(innerWidth<760){toc.classList.remove('is-expanded');toggle.setAttribute('aria-expanded','false');}}));
  toggle.addEventListener('click',()=>{const expanded=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(expanded));toc.classList.toggle('is-expanded',expanded);});
  scene.addEventListener('pointerdown',event=>{if(event.isPrimary)startX=event.clientX;});scene.addEventListener('pointerup',event=>{const dx=event.clientX-startX;if(Math.abs(dx)>55)turn(dx<0?1:-1);});
  document.addEventListener('keydown',event=>{if(!mount.isConnected||/INPUT|SELECT|TEXTAREA/.test(event.target.tagName))return;if(event.key==='ArrowRight')turn(1);if(event.key==='ArrowLeft')turn(-1);});
  document.getElementById('volume-book-fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement===mount)await document.exitFullscreen();else await mount.requestFullscreen();}catch{mount.classList.toggle('is-reader-fullscreen');}});
  const resize=()=>{const wasOpen=opened;makePages();seek.max=String(pages.length);index=Math.min(index,pages.length-1);render();if(wasOpen){book.classList.add('is-open');scene.classList.add('is-open');}};
  let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(resize,180);},{passive:true});
}

