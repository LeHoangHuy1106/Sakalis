/* Sakalis v1.7.6. YouTube playlist embed is an opt-in, VISIBLE video player.
   No extraction, hidden audio, autoplay, or server credentials. Closing stops playback. */
(()=>{'use strict';
 const storeKey='sakalis:youtube-playlist-url';
 let panel=null,iframe=null,frameRoot=null,info=null,input=null;
 const get=()=>{try{return localStorage.getItem(storeKey)||'';}catch{return '';}};
 const save=v=>{try{localStorage.setItem(storeKey,v);}catch{}};
 function makeEmbed(raw){
   let u;try{u=new URL(String(raw||'').trim());}catch{return null;}
   if(u.protocol!=='https:')return null;
   const host=u.hostname.toLowerCase();
   if(!['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host))return null;
   const playlist=u.searchParams.get('list');
   if(playlist && /^[A-Za-z0-9_-]{6,128}$/.test(playlist))
     return 'https://www.youtube-nocookie.com/embed/videoseries?list='+encodeURIComponent(playlist)+'&rel=0&playsinline=1';
   let id='';
   if(host==='youtu.be')id=u.pathname.split('/')[1]||'';
   else if(u.pathname==='/watch')id=u.searchParams.get('v')||'';
   else if(u.pathname.startsWith('/shorts/'))id=u.pathname.split('/')[2]||'';
   else if(u.pathname.startsWith('/embed/'))id=u.pathname.split('/')[2]||'';
   return /^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube-nocookie.com/embed/'+id+'?rel=0&playsinline=1':null;
 }
 function stop(){if(iframe){iframe.remove();iframe=null;}if(info)info.textContent='Đã dừng YouTube. Nhạc có sẵn vẫn có nút bật/tắt riêng.';}
 function close(){stop();if(panel)panel.hidden=true;}
 function ensure(){if(panel)return;
   panel=document.createElement('section');panel.id='sakalisYouTubePanel';panel.className='sakalis-yt-panel';panel.hidden=true;
   panel.setAttribute('aria-label','Trình phát playlist YouTube có video hiển thị');
   panel.innerHTML=`<div class="sakalis-yt-heading"><div><strong>▶ Playlist YouTube</strong><small>Phát video có hình · cần Internet</small></div><button type="button" id="sakalisYtClose" aria-label="Đóng và dừng YouTube">×</button></div>
     <label for="sakalisYtUrl">Dán liên kết playlist hoặc video YouTube</label>
     <input id="sakalisYtUrl" type="url" inputmode="url" placeholder="https://www.youtube.com/playlist?list=..." autocomplete="url">
     <button id="sakalisYtLoad" type="button">Mở trình phát</button>
     <p id="sakalisYtStatus" role="status">YouTube phát bằng trình video chính thức. Đóng khung này là dừng phát.</p>
     <div id="sakalisYtFrame" class="sakalis-yt-frame"></div>
     <p class="sakalis-yt-note">Không phát âm thanh YouTube dưới dạng player ẩn. Chỉ phát khi cửa sổ video đang hiển thị; chuyển tab sẽ dừng.</p>`;
   document.body.appendChild(panel);
   input=panel.querySelector('#sakalisYtUrl');input.value=get();
   frameRoot=panel.querySelector('#sakalisYtFrame');info=panel.querySelector('#sakalisYtStatus');
   panel.querySelector('#sakalisYtClose').addEventListener('click',close);
   panel.querySelector('#sakalisYtLoad').addEventListener('click',()=>load(input.value));
   input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();load(input.value);}});
 }
 function open(){ensure();panel.hidden=false;input.focus();}
 function load(raw){ensure();const embed=makeEmbed(raw);
   if(!embed){info.textContent='Link chưa hợp lệ. Hãy dán URL playlist hoặc video trên youtube.com.';return false;}
   stop();panel.hidden=false;save(String(raw).trim());
   iframe=document.createElement('iframe');iframe.title='YouTube — Playlist Sakalis';
   iframe.src=embed;iframe.width='100%';iframe.height='225';
   iframe.setAttribute('allow','accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
   iframe.setAttribute('allowfullscreen','');iframe.referrerPolicy='strict-origin-when-cross-origin';
   frameRoot.appendChild(iframe);
   info.textContent='Trình phát sẵn sàng. Nhấn ▶ trực tiếp trên video để nghe.';
   window.dispatchEvent(new CustomEvent('sakalis:youtube-selected'));
   return true;
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&iframe)stop();});
 window.SakalisYouTube={open,close,stop,load,makeEmbed};
})();
