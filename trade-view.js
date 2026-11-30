import {cards,districts,full,previewTransfer,rent,score} from './game.js';
import {groupOf} from './choice-model.js';
import {dName,groupName,esc,t,title} from './ui.js';

export const isTrade=k=>['steal','swap','breaker'].includes(k);
const owner=(p,viewer)=>p.id===viewer?t('You','你'):p.name;
const required=color=>districts[color][3].length;
const tally=g=>g.cards.length+'/'+required(g.color);
const dot=color=>'<i class="district-ink" style="--district:'+districts[color][2]+'" aria-hidden="true"></i>';
const badge=(p,g)=>'<span class="holding-badge">'+dot(g.color)+esc(groupName(p,g))+' <b>'+tally(g)+'</b></span>';
const canTake=(g,mode)=>mode==='breaker'?full(g):!full(g);
export function deedLabel(id,color){
  const c=cards[id];
  if(c.type==='wild'&&c.colors.length===2)return title(id)+' ('+dName(c.colors.find(other=>other!==color))+t(' also fits','也可')+')';
  return title(id);
}
const deed=(p,id)=>{const g=groupOf(p,id);return groupName(p,g)+(cards[id].type==='wild'?' · '+deedLabel(id,g.color):'');};
function badges(p,groups,limit=2){
  return groups.slice(0,limit).map(g=>badge(p,g)).join('')+(groups.length>limit?'<small>+'+(groups.length-limit)+'</small>':'');
}
export function targetHoldings(p,mode){
  return '<span class="target-holdings">'+badges(p,p.sets.filter(g=>canTake(g,mode)))+'</span>';
}
export function tradePrompt(key,other){
  if(key==='give')return t('Choose a deed to give from your table','从你的街区选一张交出');
  if(key==='target')return t('Whose property will you take?','从谁的街区取得地产？');
  if(!other)return '';
  if(key==='set')return t('Take a complete set from '+other.name,'从'+other.name+'取得一整套');
  return t('Choose a deed to take from '+other.name,'从'+other.name+'的街区选一张取得');
}
export function tradeHoldings(s,me,plan){
  const {mode,fixed,active}=plan,other=s.players.find(p=>p.id===fixed.target);
  const field=active?.key,eligible=field==='target'?[...active.choices.keys()]:[];
  const players=[me,...(field==='target'?s.players.filter(p=>eligible.includes(p.id)):other?[other]:[])];
  const affected=[other&&fixed.take!==undefined?groupOf(other,fixed.take)?.color:null,
    fixed.give!==undefined?groupOf(me,fixed.give)?.color:null];
  const ordered=p=>[...p.sets].sort((a,b)=>Number(affected.includes(b.color))-Number(affected.includes(a.color))||Number(canTake(b,mode))-Number(canTake(a,mode)));
  const names=p=>p===me?t('Your districts','你的街区'):t(p.name+'’s districts',p.name+'的街区');
  const row=p=>'<div class="holding-row"><div class="holding-owner"><strong>'+esc(names(p))+'</strong><small>'+score(p,s.rules)+'/'+s.rules.goal+' '+t('sets','套')+'</small></div><div>'+(
    p.sets.length?badges(p,ordered(p)):t('No deeds','暂无地契'))+'</div></div>';
  const inventory=p=>'<section><b>'+esc(names(p))+'</b>'+(p.sets.length?ordered(p).map(g=>
    '<div class="ledger-group">'+badge(p,g)+'<span>'+t('Rent ','租金 ')+'Ⓜ '+rent(g)+'</span><small>'+esc([...g.cards,...g.build].map(id=>deedLabel(id,g.color)).join(' · '))+'</small></div>').join(''):'<small>'+t('No deeds','暂无地契')+'</small>')+'</section>';
  let fixedDeed='';
  if(mode==='swap'){
    if(field==='give'&&other&&fixed.take!==undefined)fixedDeed=t('You will receive ','你将取得 ')+deed(other,fixed.take);
    if((field==='take'||field==='target')&&fixed.give!==undefined)fixedDeed=t('You will give ','你将交出 ')+deed(me,fixed.give);
  }
  return '<div class="trade-holdings">'+row(me)+(other?row(other):'')+
    '<details class="trade-ledger" data-ledger="'+esc(JSON.stringify(players.map(p=>p.id)))+'"><summary>'+t('View district details','查看街区明细')+'</summary><div>'+players.map(inventory).join('')+'</div></details>'+
    (fixedDeed?'<p class="fixed-deed">'+esc(fixedDeed)+'</p>':'')+'</div>';
}
function holding(p,color){
  const groups=p.sets.filter(g=>g.color===color);
  return {progress:groups.map(tally).sort().join(' + ')||'0/'+required(color),rent:groups.reduce((sum,g)=>sum+rent(g),0)};
}
export function receiverHolding(p,color,mine){
  const h=holding(p,color);
  return '<span class="pick-counterpart">'+t(mine?'You hold ':'They hold ',mine?'你有 ':'对方有 ')+esc(h.progress)+' · '+t('rent ','地租 ')+'Ⓜ '+h.rent+'</span>';
}
const delta=(a,b)=>a===b?esc(a):esc(a)+' → <strong>'+esc(b)+'</strong>';
export function districtChanges(s,viewer,source,other,next,colors){
  const parties=[{p:source,after:next.source},{p:other,after:next.other}];
  if(other.id===viewer)parties.reverse();
  let changed=false;
  const cell=(p,after,color)=>{
    const prior=p.sets.filter(g=>g.color===color),later=after.sets.filter(g=>g.color===color);
    const ids=[...new Set([...prior,...later].map(g=>g.gid))];
    if(!ids.length)return '<td>0/'+required(color)+'<small>'+t('Rent ','地租 ')+'Ⓜ 0</small></td>';
    const text=ids.map(gid=>{
      const old=prior.find(g=>g.gid===gid),next=later.find(g=>g.gid===gid);
      const countA=old?.cards.length||0,countB=next?.cards.length||0,rentA=old?rent(old):0,rentB=next?rent(next):0;
      if(countA!==countB||rentA!==rentB)changed=true;
      const which=ids.length>1?'<small>'+esc(title((old||next).cards[0]))+'</small>':'';
      return '<div>'+which+delta(countA+'/'+required(color),countB+'/'+required(color))+'<small>'+t('Rent ','地租 ')+'Ⓜ '+delta(rentA,rentB)+'</small></div>';
    });
    return '<td>'+text.join('')+'</td>';
  };
  const scores=parties.filter(({p,after})=>score(p,s.rules)!==score(after,s.rules)).map(({p,after})=>
    esc(owner(p,viewer))+' · '+t('sets ','成套 ')+delta(score(p,s.rules),score(after,s.rules))+'/'+s.rules.goal);
  return '<table class="district-changes"><thead><tr><th scope="col">'+t('District','街区')+'</th>'+parties.map(({p})=>'<th scope="col">'+esc(owner(p,viewer))+'</th>').join('')+'</tr></thead><tbody>'+
    [...new Set(colors)].map(color=>'<tr><th scope="row">'+dot(color)+esc(dName(color))+'</th>'+parties.map(({p,after})=>cell(p,after,color)).join('')+'</tr>').join('')+
    '</tbody></table>'+(!changed?'<small>'+t('Both players keep the same set progress and rent.','双方的成套进度和租金均保持原值。')+'</small>':'')+(scores.length?'<div class="trade-scores">'+scores.join(' · ')+'</div>':'');
}
export function tradeResult(s,source,other,q,viewer){
  const whole=q.effect==='breaker',swap=q.effect==='swap',g=whole?other.sets.find(g=>g.gid===q.target):groupOf(other,q.target);
  const next=previewTransfer(source,other,q),colors=[g.color];
  const what=whole?groupName(other,g)+' '+tally(g)+(g.build.length?' + '+g.build.map(title).join(' + '):''):deed(other,q.target);
  function route(sender,receiver,color,item){
    return '<div class="trade-route"><span>'+esc(owner(sender,viewer))+' → '+esc(owner(receiver,viewer))+'</span><b>'+dot(color)+esc(item)+'</b></div>';
  }
  const routes=[route(other,source,g.color,what)];
  if(swap){
    const color=groupOf(source,q.offer).color;colors.push(color);routes.push(route(source,other,color,deed(source,q.offer)));
    if(viewer===other.id)routes.reverse();
  }
  return '<div class="trade-result"><h3>'+t('If accepted','若成交')+'</h3>'+routes.join('')+districtChanges(s,viewer,source,other,next,colors)+'</div>';
}
