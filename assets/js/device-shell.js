(() => {
  const content = document.querySelector('#app, #studio-app');
  if (!content) return;
  const shell = document.createElement('div');
  shell.className = 'reader-console';
  shell.innerHTML = `<header class="console-bar"><button type="button" class="console-menu" aria-haspopup="dialog">☰　Thư viện</button><span class="console-caption"></span><div class="console-type"><button type="button" aria-label="Giảm cỡ chữ">A−</button><button type="button" aria-label="Tăng cỡ chữ">A+</button></div></header>
  <div class="console-device"><div class="console-glass"></div><div class="console-logo">sakalis</div></div>
  <nav class="console-keys" aria-label="Điều hướng màn hình"><button type="button" aria-label="Trang trước">‹</button><span class="console-position" role="status"></span><button type="button" aria-label="Trang sau">›</button></nav>
  <dialog class="console-drawer"><header><strong>Thư viện Sakalis</strong><button type="button" aria-label="Đóng">×</button></header>
  <a href="./index.html">Đọc thơ</a><a href="./list.html">Tìm bài thơ</a><a href="./collection.html?type=collection">Tập thơ</a><a href="./collection.html?type=topic">Chủ đề</a><a href="./list.html?filter=saved">Bài đã lưu</a><a href="./index.html?view=overview">Trang giới thiệu</a><a href="./create.html" data-external-page>Sáng tác</a>
  <div class="console-reading-options"><button type="button" data-choice="info">Chi tiết bài thơ</button><button type="button" data-choice="stack">Thiệp thơ</button><button type="button" data-choice="eink">Đọc giấy</button><button type="button" data-choice="save">Lưu bài thơ</button></div></dialog>`;
  content.before(shell);
  const glass = shell.querySelector('.console-glass');
  glass.append(content);
  const drawer = shell.querySelector('dialog');
  const [previous,next] = shell.querySelectorAll('.console-keys button');
  const status = shell.querySelector('.console-position');
  const tools = shell.querySelector('.console-type');
  const caption = shell.querySelector('.console-caption');
  const options = shell.querySelector('.console-reading-options');
  const menu = shell.querySelector('.console-menu');
  menu.onclick = () => drawer.showModal();
  drawer.querySelector('header button').onclick = () => drawer.close();
  drawer.addEventListener('click',event => {
    const link = event.target.closest('a');
    const choice = event.target.closest('[data-choice]')?.dataset.choice;
    if (link || choice) drawer.close();
    if (choice === 'save') content.querySelector('.toolbar-save')?.click();
    else if (choice) content.querySelector('[data-reader-mode="'+(choice === 'info' ? 'scroll' : choice)+'"]')?.click();
    if (choice && choice !== 'save') glass.scrollTop = 0;
  });
  const paged = () => content.querySelector('.paper-stack-reader.is-eink:not([hidden])');
  function turn(step) {
    if (paged()) content.querySelector(step < 0 ? '#stack-prev' : '#stack-next')?.click();
    else glass.scrollBy({top:step*(glass.clientHeight-24),behavior:'instant'});
  }
  previous.onclick = () => turn(-1);
  next.onclick = () => turn(1);
  tools.querySelectorAll('button').forEach((button,i) => button.onclick = () => content.querySelector(i ? '#larger-font' : '#smaller-font')?.click());
  const labels = {home:'Sakalis',list:'Thư viện thơ',collection:'Tủ sách','collection-detail':'Tập thơ',detail:'Đọc thơ'};
  let frame = 0;
  function sync() {
    frame = 0;
    const reading = !!paged();
    shell.classList.toggle('is-reading',reading);
    options.hidden = !content.querySelector('[data-reader-mode]');
    tools.hidden = !reading;
    caption.textContent = content.querySelector('.detail-title-block h1')?.textContent || labels[document.body.dataset.page] || 'Sáng tác';
    options.querySelector('[data-choice="save"]').textContent = content.querySelector('.toolbar-save')?.getAttribute('aria-pressed') === 'true' ? 'Bỏ lưu bài thơ' : 'Lưu bài thơ';
    const extent = glass.scrollHeight-glass.clientHeight;
    status.textContent = reading ? content.querySelector('#stack-label').textContent : (extent>1 ? Math.round(glass.scrollTop/extent*100)+'%' : caption.textContent);
    previous.disabled = reading ? content.querySelector('#stack-prev').disabled : glass.scrollTop<1;
    next.disabled = reading ? content.querySelector('#stack-next').disabled : glass.scrollTop>=extent-1;
  }
  function schedule(){if (!frame) frame=requestAnimationFrame(sync);}
  new MutationObserver(schedule).observe(content,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','disabled','aria-pressed']});
  new ResizeObserver(schedule).observe(content);
  glass.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  shell.addEventListener('click',event=>{if(event.target.closest('a[href]'))glass.scrollTop=0;});
  schedule();
})();