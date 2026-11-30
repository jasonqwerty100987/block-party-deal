import {cardMoves,resolveDraft,placementPreview,groupOf} from './choice-model.js';
import {groupName,t} from './ui.js';
import {districts} from './game.js';

export function draftState(s,me,modal){
  if(modal?.kind!=='card'||!['hand','wild'].includes(modal.source)||!me)return null;
  const plan=resolveDraft(cardMoves(s,modal.id),modal);
  const {mode,fixed,ready}=plan;
  const target=s.players.find(p=>p.id===fixed.target),marks=[];
  if((mode==='place'||mode==='move')&&ready){
    const preview=placementPreview(me,ready.move,s.rules);
    for(const p of [preview.source,preview.destination].filter(Boolean))marks.push({
      owner:me.id,gid:p.gid,color:p.color,text:t('Preview ','预计 ')+groupName(me,p)+' '+p.current+'/'+p.required+' → '+p.after+'/'+p.required+' · Ⓜ'+p.nowRent+' → Ⓜ'+p.nextRent});
  }else{
    const mark=(p,gid,label)=>{if(gid!=null)marks.push({owner:p.id,gid,text:label});};
    mark(me,fixed.group,t('Selected district','已选街区'));
    mark(me,groupOf(me,Number(fixed.give))?.gid,t('Offering','拟交出'));
    if(target)mark(target,fixed.set??groupOf(target,Number(fixed.take))?.gid,t('Requesting','拟索取'));
  }
  return {target:target?.id,marks};
}
export function markDraft(board,draft,s){
  const q=s.pending,request=new Map();
  if(q&&['steal','swap','breaker'].includes(q.effect)){
    const from=s.players.find(p=>p.id===q.from),other=s.players.find(p=>p.id===q.targets[0]);
    const requested=q.effect==='breaker'?q.target:groupOf(other,q.target)?.gid;
    const waiting=q.blocked?t('Under veto','反制中'):t('Pending','待回应');
    if(requested!=null)request.set(requested,waiting+' · '+other.name+' → '+from.name);
    const offered=q.effect==='swap'?groupOf(from,q.offer)?.gid:null;
    if(offered!=null)request.set(offered,waiting+' · '+from.name+' → '+other.name);
  }
  for(const p of board.querySelectorAll('.estate-panel')){
    const marks=(draft?.marks||[]).filter(m=>m.owner===p.dataset.player);
    for(const pin of p.querySelectorAll('.plot-pin')){
      const gid=Number(pin.dataset.gid),pending=request.get(gid),label=marks.find(m=>m.gid===gid)?.text;
      const button=pin.querySelector('.plot-label'),references=[];
      if(label)references.push('forecast-'+p.dataset.side);
      if(pending)references.push('request-'+gid);
      if(references.length)button.setAttribute('aria-describedby',references.join(' '));else button.removeAttribute('aria-describedby');
      pin.classList.toggle('request-target',!!pending);
      let note=pin.querySelector('.plot-request');
      if(pending){
        if(!note){note=document.createElement('strong');note.className='plot-request';note.id='request-'+gid;button.append(note);}
        note.textContent=pending;
      }else note?.remove();
      pin.classList.toggle('draft-target',!!label);
      if(label)pin.dataset.forecast=label;else delete pin.dataset.forecast;
    }
    let landing=p.querySelector('.draft-landing');
    const empty=marks.find(m=>m.gid===null)&&!p.querySelector('.plot-pin');
    if(!empty)landing?.remove();
    else if(!landing){landing=document.createElement('i');landing.className='draft-landing';landing.textContent='+';landing.hidden=true;landing.setAttribute('aria-hidden','true');p.querySelector('.estate-stage').append(landing);}
    let info=p.querySelector('.plot-forecast');
    if(!marks.length){info?.remove();continue;}
    if(!info){info=document.createElement('div');info.className='plot-forecast';info.id='forecast-'+p.dataset.side;p.querySelector('.estate-stage').append(info);}
    info.textContent=marks.map(m=>m.text).join('　·　');
    const col=marks.at(-1).color;
    if(col)info.style.setProperty('--district',districts[col][2]);else info.style.removeProperty('--district');
  }
}
