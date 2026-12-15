/* SAKALIS report module v1.7.9.
 * Read-only review of the merged catalogue. Never writes to Firestore.
 * 'Missing text' means missing in the currently loaded catalogue, NOT proof that the original is lost.
 */
(function(root){
  'use strict';
  function hasText(poem){return typeof poem?.content==='string'&&poem.content.trim().length>0;}
  function year(poem){const m=String(poem?.started_at||'').match(/^(\d{4})(?=-|T|$)/);return m?m[1]:'unknown';}
  function classify(poem,original){
    if(hasText(poem))return original&&!hasText(original)?'restored':'available';
    if(String(poem?.storage||'').trim().toLowerCase()==='còn bản lưu'||poem?.source_file)return 'needs-extraction';
    if(String(poem?.storage||'').trim().toLowerCase()==='mất bản viết tay')return 'needs-verification';
    return 'missing-unknown';
  }
  function sourceKind(poem){
    if(poem?.source_file)return String(poem.source_file);
    if(poem?.source_id!==null&&poem?.source_id!==undefined)return 'Danh mục gốc (#'+poem.source_id+')';
    return 'Chưa có tham chiếu nguồn';
  }
  function aggregate(poems,baseline){
    const map=new Map((baseline||[]).map(p=>[Number(p.id),p]));
    const counts={total:0,available:0,restored:0,missing:0,needsExtraction:0,needsVerification:0,missingUnknown:0,year2018Missing:0,year2018Restored:0};
    const rows=[];
    for(const poem of poems||[]){
      if(!poem||!Number.isSafeInteger(Number(poem.id)))continue;
      const original=map.get(Number(poem.id));
      const type=classify(poem,original),yr=year(poem),text=hasText(poem);
      const row={id:Number(poem.id),source_id:poem.source_id??original?.source_id??null,title:String(poem.title||'').trim(),year:yr,
        started_at:poem.started_at??null,ended_at:poem.ended_at??null,collection:poem.collection??null,
        source_file:poem.source_file??original?.source_file??null,source_paragraph:poem.source_paragraph??original?.source_paragraph??null,
        storage:poem.storage??null,content_status:poem.content_status??null,
        content_length:text?poem.content.trim().length:0,report_status:type,baseline_had_text:hasText(original),
        source_label:sourceKind(poem)};
      rows.push(row);counts.total++;
      if(text){counts.available++;if(type==='restored'){counts.restored++;if(yr==='2018')counts.year2018Restored++;}}
      else{
        counts.missing++;if(yr==='2018')counts.year2018Missing++;
        if(type==='needs-extraction')counts.needsExtraction++;
        else if(type==='needs-verification')counts.needsVerification++;
        else counts.missingUnknown++;
      }
    }
    return {counts,rows};
  }
  function filterRows(rows,params){
    const yearFilter=params?.year||'all',status=params?.status||'missing';
    const search=String(params?.search||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim();
    return (rows||[]).filter(r=>{
      if(yearFilter!=='all'&&r.year!==yearFilter)return false;
      if(status==='missing'&&!(r.report_status.startsWith('needs-')||r.report_status==='missing-unknown'))return false;
      if(status==='restored'&&r.report_status!=='restored')return false;
      if(status==='needs-extraction'&&r.report_status!=='needs-extraction')return false;
      if(status==='needs-verification'&&r.report_status!=='needs-verification')return false;
      if(status==='available'&&!['available','restored'].includes(r.report_status))return false;
      if(search){const s=[r.title,r.id,r.source_id,r.source_file,r.started_at].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();if(!s.includes(search))return false;}
      return true;
    }).sort((a,b)=>(a.started_at||'').localeCompare(b.started_at||'')||a.id-b.id);
  }
  const labels={available:'Có nội dung',restored:'Đã bổ sung nội dung',
    'needs-extraction':'Có bản lưu, chưa trích nội dung',
    'needs-verification':'Danh mục cũ đánh dấu mất — cần xác minh',
    'missing-unknown':'Chưa có nội dung — cần đối chiếu'};
  function csvCell(x){const s=String(x??'');return '"'+s.replace(/"/g,'""')+'"';}
  function toCsv(rows){
    const keys=['id','source_id','title','year','started_at','ended_at','collection','report_status','source_file','source_paragraph','storage','content_status','content_length'];
    const header=['STT','STT nguồn','Tên bài','Năm','Bắt đầu','Hoàn thành','Tập','Tình trạng báo cáo','Nguồn Word/TXT','Đoạn nguồn','Tình trạng bản gốc','Trạng thái trích','Độ dài nội dung'];
    const lines=[header.map(csvCell).join(',')];
    for(const row of rows)lines.push(keys.map(key=>csvCell(key==='report_status'?labels[row[key]]:row[key])).join(','));
    return '\ufeff'+lines.join('\r\n');
  }
  function toJson(rows,params,counts,cloudStatus){
    return JSON.stringify({catalogue:'SAKALIS',kind:'content-audit-report',version:'1.7.9',
      exported_at:new Date().toISOString(),filter:params,cloud_status:cloudStatus,
      totals:counts,exported_count:rows.length,
      caveat:'Không có nội dung trong báo cáo không đồng nghĩa bản gốc đã mất. File báo cáo không chứa toàn văn và không tự cập nhật Firestore.',
      poems:rows.map(({source_label,baseline_had_text,...r})=>({...r,status_label:labels[r.report_status]}))},null,2);
  }
  root.SakalisAudit={hasText,year,classify,aggregate,filterRows,labels,toCsv,toJson};
})(typeof window!=='undefined'?window:globalThis);
