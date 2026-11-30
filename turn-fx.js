import {reducedMotion} from './motion.js';
// Flight plans are built only from the already personalized snapshot.
const previousAssets=new WeakMap(),batches=new WeakMap();
const hand=(player,card)=>({zone:'hand',player,card});
const seat=player=>({zone:'seat',player});
const property=(player,group)=>group==null?{zone:'bank',player}:{zone:'group',player,group};

function assetIndex(s){
  const index=new Map();
  for(const p of s.players){
    for(const id of p.bank||[])index.set(id,property(p.id,null));
    for(const g of p.sets)for(const id of [...g.cards,...g.build])index.set(id,property(p.id,g.gid));
  }
  return index;
}
function settledRoutes(s,e,old,now){
  if(e.routes?.length)return e.routes;
  const receipt=s.receipts?.find(r=>r.rev===s.rev);
  const ids=receipt?[...receipt.received,...receipt.returned].map(([id])=>id):[...now.keys()];
  const routes=[];
  for(const card of ids){
    const a=old.get(card),b=now.get(card);
    if(a&&b&&a.player!==b.player)routes.push({card,from:a.player,to:b.player,fromGroup:a.group,toGroup:b.group});
    // A permitted receipt can identify a private bank that was hidden in the previous frame.
    else if(receipt&&(!a||!b)){
      const received=receipt.received.some(([id])=>id===card);
      routes.push({card,from:received?receipt.from:receipt.to,to:received?receipt.to:receipt.from,fromGroup:a?.group,toGroup:b?.group});
    }
  }
  return routes;
}
export function flightPlan(s,me,e,old=new Map(),now=assetIndex(s)){
  const out=[],fromHand=hand(e.player,e.card),discard={zone:'discardPile'},deck={zone:'deck'};
  const push=(from,to,fields={})=>out.push({from,to,event:{...e,...fields}});
  if(e.private){
    if(e.kind==='bank')push(hand(e.player),property(e.player,null),{concealed:true});
    if(e.kind==='pay')push(seat(e.player),seat(e.target),{concealed:true});
    return out;
  }
  if(e.kind==='pay'||e.kind==='accept'){
    const outsider=e.kind==='pay'&&me!==e.player&&me!==e.target;
    const routes=outsider?[]:settledRoutes(s,e,old,now);
    if(e.effect==='breaker'&&routes.length){
      const r=routes[0],stack=routes.map(x=>x.card);
      const group=e.changes?.find(g=>g.gid===r.toGroup)??s.players.find(p=>p.id===r.to)?.sets.find(g=>g.gid===r.toGroup);
      push(property(r.from,r.fromGroup),property(r.to,r.toGroup),{card:r.card,stack,color:group?.color});
    }else{
      // Keep both directions of a swap; a large payment gets a few representative card flights.
      for(const [i,r] of routes.slice(0,4).entries()){
        push(property(r.from,r.fromGroup),property(r.to,r.toGroup),{card:r.card,asset:true,lane:e.effect==='swap'&&i%2===1?-1:1});
      }
    }
    if(!out.length)push(seat(e.player),seat(e.target),{concealed:e.kind==='pay'&&s.rules.publicBank===false});
    return out;
  }
  if(e.kind==='turnDraw'||e.kind==='draw'){
    if(e.kind==='draw')push(fromHand,discard);
    const p=s.players.find(p=>p.id===e.player),ids=e.player===me&&Array.isArray(p?.hand)?p.hand.slice(-e.received):[];
    for(let i=0;i<Math.min(e.received||0,3);i++){
      push(deck,hand(e.player,ids[i]),{kind:'drawn',card:ids[i],concealed:ids[i]===undefined});
    }
    return out;
  }
  if(e.kind==='bank')push(fromHand,property(e.player,null));
  else if(e.kind==='place'||e.kind==='house'||e.kind==='hotel')push(fromHand,property(e.player,e.group));
  else if(e.kind==='move')push(property(e.player,e.fromGroup),property(e.player,e.group));
  else if(['rent','birthday','debt','steal','swap','breaker','no'].includes(e.kind)){
    push(fromHand,discard);
    if(e.target)push(e.kind==='rent'?property(e.player,e.group):discard,seat(e.target),{notice:true});
  }else if(e.kind==='discard')push(fromHand,discard);
  return out;
}

function rectOf(node){
  const r=node?.getBoundingClientRect();
  if(!r?.width||!r?.height||r.right<0||r.bottom<0||r.left>=innerWidth||r.top>=innerHeight)return null;
  return r;
}
function endpoint(board,cameras,me,mark){
  const action=key=>rectOf(board.querySelector('[data-do="'+CSS.escape(key)+'"]'));
  const hasView=r=>r&&r.right>=0&&r.left<innerWidth&&r.bottom>=0&&r.top<innerHeight;
  function playerAnchor(p,key){
    const panel=board.querySelector('.estate-panel[data-player="'+CSS.escape(p)+'"]');
    const exact=panel&&key&&cameras[panel.dataset.side]?.targetRect(key);
    if(hasView(exact))return exact;
    return action('watch-'+p)||rectOf(panel?.querySelector('canvas'))||action('seat-'+p);
  }
  if(mark.zone==='deck'||mark.zone==='discardPile'){
    const r=cameras.own?.targetRect(mark.zone);return hasView(r)?r:action(mark.zone);
  }
  if(mark.zone==='hand'&&mark.player===me){
    const strip=rectOf(board.querySelector('.hand')),face=Number.isInteger(mark.card)&&rectOf(board.querySelector('.hand-card[data-card="'+mark.card+'"]'));
    const x=face&&face.left+face.width/2;
    return strip&&face&&x>=strip.left&&x<=strip.right?face:strip||rectOf(board.querySelector('.hand-zone'));
  }
  if(mark.zone==='hand'){
    const panel=board.querySelector('.estate-panel[data-player="'+CSS.escape(mark.player)+'"]');
    if(panel){
      const origin=rectOf(panel.querySelector('.estate-stats [data-stat="cards"]'))||rectOf(panel.querySelector('.district-title'));
      if(origin)return origin;
    }
  }
  const key=mark.zone==='group'?'group-'+mark.group:mark.zone==='bank'?'bank-'+mark.player:null;
  return playerAnchor(mark.player,key)||rectOf(board.querySelector('.turn-area'));
}
export function latestEffects(s){
  const last=s.activity?.recent.at(-1);
  if(s.events?.length)return s.events.map(e=>last?.id===s.rev&&last.kind===e.kind?{...last,...e}:e);
  if(!last)return [];
  const events=['pass','end'].includes(last.kind)?[]:[last];
  if(last.nextTurn&&last.drawn)events.push({kind:'turnDraw',player:last.nextTurn,received:last.drawn});
  return events;
}
export function captureFlightOrigins(board,cameras,me,events,s){
  const old=previousAssets.get(board)||new Map(),now=assetIndex(s);
  previousAssets.set(board,now);
  if(!events.length||document.hidden||reducedMotion())return [];
  return events.flatMap(e=>flightPlan(s,me,e,old,now)).map(p=>({...p,origin:endpoint(board,cameras,me,p.from)}));
}
export async function animateEvents(board,cameras,me,events,plans,replay=false){
  if(!events.length||document.hidden||reducedMotion())return;
  const layer=board.querySelector('.action-layer');
  if(!layer)return;
  // Dropped visual work never delays the corresponding command or changes the table state.
  const token={};batches.set(layer,token);
  const {playCardFx,clearCardFx}=await import('./card-fx.js');
  const current=()=>batches.get(layer)===token&&layer.isConnected&&!document.hidden&&!reducedMotion();
  requestAnimationFrame(()=>{
    if(!current())return;
    if(replay)clearCardFx(layer);
    plans.forEach((p,i)=>{
      if(!p?.event)return;
      const play=()=>{if(!current())return;
        const from=p.origin||endpoint(board,cameras,me,p.from),to=endpoint(board,cameras,me,p.to);
        if(from&&to)playCardFx(layer,p.event,from,to);
      };
      const afterPlay=p.event.kind==='drawn'&&events.some(e=>e.kind!=='turnDraw');
      const delay=(afterPlay?650:0)+Math.min(340,i*84);
      if(delay)setTimeout(play,delay);else play();
    });
  });
}
