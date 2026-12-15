/* SAKALIS Netlify v2.2 — public Google Sheets snapshot with conservative refresh. */
(function(){
  'use strict';
  let running=false,lastSuccess=0,lastAttempt=0;
  const MIN_REFRESH=10*60*1000; // Full spreadsheet snapshot can be several megabytes.
  async function refresh(force=false){
    if(!window.SakalisSheets?.configured()||running)return;
    const now=Date.now();
    if(!force && now-lastSuccess<MIN_REFRESH)return;
    if(!force && now-lastAttempt<90*1000)return;
    running=true;lastAttempt=now;
    window.dispatchEvent(new CustomEvent('sakalis:cloud:status',{detail:{status:'cache'}}));
    try{
      const response=await window.SakalisSheets.list();
      if(!Array.isArray(response.poems))throw Error('Phản hồi Sheets không có danh sách thơ.');
      window.dispatchEvent(new CustomEvent('sakalis:cloud:poems',{detail:{poems:response.poems}}));
      lastSuccess=Date.now();
      window.dispatchEvent(new CustomEvent('sakalis:cloud:status',{detail:{status:'server'}}));
    }catch(error){
      console.warn('[SAKALIS] Google Sheets chưa thể cập nhật:',error);
      window.dispatchEvent(new CustomEvent('sakalis:cloud:status',{detail:{status:'error'}}));
    }finally{running=false;}
  }
  window.addEventListener('load',()=>refresh(true));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  window.addEventListener('sakalis:cloud:refresh',()=>refresh(true));
})();
