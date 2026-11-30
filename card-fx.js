import {cards,category,districts} from './game.js';
import {cardMark,landmarkMark} from './card-marks.js';
import {dName,esc,icon,t,title,typeLabel,types,verb} from './ui.js';

import {reducedMotion,watchMotion} from './motion.js';

const running=new Set();
const midpoint=r=>({x:r.left+r.width/2,y:r.top+r.height/2});
const shift=(x,y,tilt,scale)=>'translate('+x+'px,'+y+'px) rotate('+tilt+'deg) scale('+scale+')';
const trade=['steal','swap','breaker','accept'];
function remove(root){
  clearTimeout(root.timer);
  for(const a of root.getAnimations?.({subtree:true})||[])a.cancel();
  root.remove();running.delete(root);
}
export function clearCardFx(layer){for(const root of running)if(!layer||root.parentNode===layer)remove(root);}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearCardFx();});
watchMotion(()=>{if(reducedMotion())clearCardFx();});

function flight(root,html,a,b,{angle=1,small=false,reveal=false}={}){
  const carrier=document.createElement('div');carrier.className='fx-travel'+(small?' fx-small':'');
  carrier.innerHTML=html;root.append(carrier);
  const middle={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const reach=small?38:Math.min(110,Math.max(78,innerHeight*.13)),inset=small?43:68;
  // Show the played face to one side of its destination so the building remains in view.
  const sideways=small?angle*18:(b.x<innerWidth/2?1:-1)*Math.min(122,innerWidth*.25);
  const crest={
    x:Math.max(inset,Math.min(innerWidth-inset,middle.x+sideways)),
    y:Math.max(inset,Math.min(innerHeight-inset,middle.y+(middle.y-reach<inset?reach:-reach)))
  };
  const time=small?790:1190;
  const start=shift(a.x,a.y,-9*angle,.52),up=shift(crest.x,crest.y,-3*angle,small?.88:1.06),land=shift(b.x,b.y,3*angle,.66);
  const cover=carrier.querySelector('.fx-cover');
  if(reveal)cover?.animate?.([{opacity:1,offset:0},{opacity:1,offset:.33},{opacity:0,offset:.50},{opacity:0}],{duration:time,fill:'both'});
  if(carrier.animate){
    carrier.animate([
      {offset:0,opacity:.18,transform:start,easing:'ease-out'},
      {offset:.10,opacity:1,transform:shift(a.x+(crest.x-a.x)*.30,a.y+(crest.y-a.y)*.30,-6*angle,.84)},
      {offset:.32,opacity:1,transform:up},{offset:.60,opacity:1,transform:up,easing:'ease-in-out'},
      {offset:.86,opacity:1,transform:land},{offset:1,opacity:0,transform:shift(b.x,b.y,3*angle,.43)}
    ],{duration:time,fill:'both'});
  }else{
    carrier.style.setProperty('--flight-start',start);carrier.style.setProperty('--flight-up',up);carrier.style.setProperty('--flight-end',land);
    carrier.style.animation='table-card-flight '+time+'ms both';
    if(cover)setTimeout(()=>cover.remove(),time*.39);
  }
}
function impact(root,e,b,symbol){
  const seal=document.createElement('div');seal.className='fx-impact';seal.style.left=b.x+'px';seal.style.top=b.y+'px';root.append(seal);
  const stamp=document.createElement('span');stamp.className='fx-stamp';stamp.innerHTML=icon(symbol,22);seal.append(stamp);
  stamp.animate([{opacity:0,transform:'translate(-50%,-50%) scale(.4) rotate(-13deg)'},{opacity:.96,offset:.33,transform:'translate(-50%,-50%) scale(1.12)'},{opacity:0,transform:'translate(-50%,-50%) scale(1.48)'}],{duration:470,delay:900,fill:'both'});
  const bill=['rent','debt','birthday'].includes(e.kind);
  if(!bill&&!['house','hotel','place'].includes(e.kind))return;
  for(let i=0;i<4;i++){
    const chip=document.createElement('i');chip.className=bill?'fx-tick':'fx-tile';seal.append(chip);
    const angle=Math.PI*(i+.25)/2,x=Math.cos(angle)*36,y=Math.sin(angle)*24;
    chip.animate([{opacity:0,transform:shift(0,0,0,.5)},{offset:.24,opacity:1,transform:shift(x*.5,y*.7-8,i*16,1)},{opacity:0,transform:shift(x,y+5,i*42,.52)}],{duration:390,delay:935+i*17,fill:'both'});
  }
}
const back='<span class="fx-card fx-back"><i>◆</i></span>';
function trail(root,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,distance=Math.hypot(dx,dy);
  if(distance<45)return;
  const trail=document.createElement('i');trail.className='fx-trail';
  Object.assign(trail.style,{left:a.x+'px',top:a.y+'px',width:distance+'px',transform:'rotate('+Math.atan2(dy,dx)+'rad)'});
  root.append(trail);
  trail.animate([{clipPath:'inset(0 100% 0 0)',opacity:0},{offset:.35,clipPath:'inset(0 15% 0 0)',opacity:.72},{offset:.65,clipPath:'inset(0 0 0 0)',opacity:.6},{clipPath:'inset(0 0 0 100%)',opacity:0}],{duration:1160,fill:'both'});
}
export function playCardFx(layer,e,fromRect,toRect){
  if(!layer?.isConnected||!fromRect||!toRect||document.hidden||reducedMotion())return;
  while(running.size>=8)remove([...running].find(el=>el.dataset.kind==='drawn')||running.values().next().value);
  const root=document.createElement('div');root.className='card-fx';root.dataset.kind=e.kind;root.setAttribute('aria-hidden','true');
  layer.append(root);running.add(root);
  const a=midpoint(fromRect),b=midpoint(toRect),hidden=e.private||e.concealed;
  const card=!hidden&&Number.isInteger(e.card)?cards[e.card]:null,cat=card?category(e.card):null;
  const symbols={bank:'bank',house:'blocks',hotel:'blocks',rent:'key',birthday:'people',debt:'bank',draw:'cards',drawn:'cards',no:'close',pay:'bank',discard:'cards',move:'repeat',place:'blocks'};
  const symbol=symbols[e.kind]||(trade.includes(e.kind)?'repeat':'cards'),isCash=e.asset&&cat==='money';
  const color=isCash||e.kind==='bank'?'#b28b42':e.kind==='no'?'#ad5749':e.color&&districts[e.color]?districts[e.color][2]:card?.type==='deed'?districts[card.colors[0]][2]:cat?types[cat][3]:'#567e75';
  root.style.setProperty('--fx-ink',color);
  const improved=e.stack?.filter(id=>['house','hotel'].includes(cards[id].type))||[];
  const name=e.stack?t('Complete set','整套地产')+(improved.length?' + '+improved.map(title).join(' + '):''):card?title(e.card):e.kind==='pay'?t('Payment','付款'):verb(e.kind);
  const stackColor=e.stack&&e.color;
  const top=e.notice?t('Awaiting response','待回应'):stackColor?dName(stackColor):cat?typeLabel(cat):t('Settlement','交割');
  const marker=e.notice&&e.amount!==undefined?'Ⓜ '+e.amount:card?'Ⓜ '+card.value:e.kind==='pay'&&!hidden&&Number.isFinite(e.amount)?'Ⓜ '+e.amount:'';
  const emblem=stackColor?landmarkMark(stackColor,30):card?cardMark(e.card,isCash?50:30):icon(symbol,26);
  const face='<span class="fx-card'+(isCash?' fx-note':'')+(e.stack?' fx-stack':'')+'"><span class="fx-heading">'+esc(top)+'<b>'+marker+'</b></span><span class="fx-emblem">'+emblem+'</span><strong>'+esc(name)+'</strong></span>';
  if(!e.private&&Element.prototype.animate)trail(root,a,b);
  if(!(e.kind==='pay'&&e.amount===0&&!e.asset&&!hidden)){
    const reveal=e.kind==='drawn'&&!hidden&&card;
    const print=hidden?back:face+(reveal?'<span class="fx-cover">'+back+'</span>':'');
    flight(root,print,a,b,{angle:e.lane??1,small:e.kind==='drawn'||e.notice||e.effect==='swap',reveal});
  }
  if(e.kind!=='drawn'&&!e.notice&&Element.prototype.animate)impact(root,e,b,symbol);
  root.timer=setTimeout(()=>remove(root),1480);
  return root;
}
