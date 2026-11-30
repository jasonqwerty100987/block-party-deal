import {historyRows} from './history.js';
import {t,lang} from './ui.js';
import {replaceMarkup} from './table.js';

export function historyPanel(table,redraw,bookmark){
  const s=table.snapshot,a=s.activity;
  const review={match:a?.match??0,count:a?.count??0,anchor:a?.recent.at(-1)?.id??s.rev,rows:[...(a?.recent||[])].reverse(),legacy:a?[]:s.log.slice(),more:!!a?.count,loading:false};
  if(bookmark)Object.assign(review,bookmark,{loading:false});
  async function load(){
    const before=review.firstLoaded?review.rows.at(-1)?.id:review.anchor+1;
    if(review.loading)return;
    review.loading=true;review.failed=false;redraw();
    let page;
    try{page=await table.history(before);}catch{}
    review.loading=false;
    if(page?.match===review.match){
      const found=new Set(review.rows.map(r=>r.id));
      review.rows.push(...[...page.rows].reverse().filter(r=>!found.has(r.id)));
      review.legacy=page.legacy;review.more=page.more;review.firstLoaded=true;
    }else review.failed=true;
    redraw();
  }
  review.load=load;
  return review;
}
export function renderHistory(panel,review,s,me){
  if(!panel.querySelector('.review-scroll'))panel.innerHTML='<div class="review-head"></div><div class="review-scroll" tabindex="0"></div>';
  const newer=Math.max(0,(s.activity?.count||0)-review.count);
  const button=(key,label,cls='')=>'<button type="button" data-do="'+key+'" class="'+cls+'">'+label+'</button>';
  replaceMarkup(panel.firstElementChild,'<strong>'+t('Table history','牌局记录')+'</strong>'+(newer?button('history-refresh','+'+newer+t(' new plays',' 条新操作'),'history-new'):'')+button('history-toggle',t('Close','收起')));
  const list=panel.lastElementChild,old=list.scrollTop;
  const stamp=[lang,review.rows.length,review.rows[0]?.id,review.rows.at(-1)?.id,review.legacy.length,review.loading,review.failed,review.more].join('/');
  if(list._review===review&&list._stamp===stamp)return;
  list._review=review;list._stamp=stamp;
  const opened=new Set(Array.from(list.querySelectorAll('details[open]'),el=>el.dataset.historyId));
  const selected=list.contains(document.activeElement)?document.activeElement.closest('[data-history-id]')?.dataset.historyId:null;
  const html=historyRows(s,me,review.rows,review.legacy);
  replaceMarkup(list,(html||'<p>'+t('No plays yet','等待第一手出牌')+'</p>')+(review.loading?'<small role="status">'+t('Loading…','读取中…')+'</small>':review.more?button('history-more',review.failed?t('Retry loading','重新读取'):t('Earlier plays','更早的操作')):''));
  for(const id of opened)list.querySelector('[data-history-id="'+id+'"]')?.setAttribute('open','');
  if(selected&&!list.contains(document.activeElement))list.querySelector('[data-history-id="'+selected+'"] summary')?.focus({preventScroll:true});
  list.scrollTop=old;
}
