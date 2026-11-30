import {cards,districts} from './game.js';

// Older rooms stored the color and rent, but did not identify the charging lot.
export function collectingRent(s,p,g){
  const q=s.pending;
  if(q?.from!==p.id||!q.rent)return null;
  if(q.rentGroup!=null)return q.rentGroup===g.gid?q:null;
  const matching=p.sets.filter(h=>h.color===q.rent.color);
  if(matching.length===1)return matching[0].gid===g.gid?q:null;
  // A preceding payer can add deeds to the charging player's groups mid-request.
  // With duplicated colors in a legacy room, even a matching rent is ambiguous.
  return null;
}

export function estateCounts(s){
  const groups=new Map(),banks=new Map();
  for(const p of s.players){
    if(Array.isArray(p.bank))banks.set(p.id,p.bank.reduce((sum,id)=>sum+cards[id].value,0));
    p.sets.forEach((g,index)=>groups.set(g.gid,{owner:p.id,index,
      group:{gid:g.gid,color:g.color,cards:g.cards.slice(),build:g.build.slice()}}));
  }
  return {groups,banks};
}

export function estateMotion(s,id,events,previous){
  const player=s.players.find(p=>p.id===id);
  if(!player||!events.length)return null;
  const record=events.find(e=>e.changes?.length)||events[0];
  const lots=[],departed=[],incoming=[];
  for(const g of player.sets){
    const change=record.changes?.find(c=>c.gid===g.gid&&c.to===id);
    const old=previous?.groups.get(g.gid);
    if(!previous&&!change)continue;
    if(!previous&&change.from&&change.from!==id){incoming.push(g.gid);continue;}
    if(old&&old.owner!==id){incoming.push(g.gid);continue;}
    const fromCount=old?.group.cards.length??change?.was??0,toCount=g.cards.length;
    if(fromCount!==toCount)lots.push({gid:g.gid,fromCount,toCount,kind:toCount>fromCount?'upgrade':'downgrade'});
  }
  for(const [gid,old] of previous?.groups||[]){
    if(old.owner!==id||player.sets.some(g=>g.gid===gid))continue;
    const intact=s.players.some(p=>p.id!==id&&p.sets.some(g=>g.gid===gid));
    departed.push({group:old.group,index:old.index,intact});
  }
  const deposit=events.find(e=>e.player===id&&e.kind==='bank');
  const pay=events.find(e=>e.kind==='pay'&&(e.player===id||e.target===id));
  const oldBank=previous?.banks.get(id)??deposit?.beforeBalance;
  const newBank=Array.isArray(player.bank)?player.bank.reduce((sum,c)=>sum+cards[c].value,0):null;
  let bank=null;
  if(deposit||(pay&&oldBank!=null&&newBank!=null&&newBank!==oldBank)){
    if(newBank==null||deposit?.private)bank={direction:'in',private:true};
    else {
      const increase=newBank>=(oldBank??newBank);
      bank={direction:increase?'in':'out',before:deposit?.beforeBalance??oldBank,after:deposit?.afterBalance??newBank};
      if(deposit&&Number.isInteger(deposit.card))bank.value=cards[deposit.card].value;
    }
  }
  const details={player:id,lots,departed,incoming,bank};
  const build=events.find(e=>e.player===id&&['house','hotel'].includes(e.kind));
  if(build)return {...build,...details,kind:'build',gid:build.group,duration:1160};
  if(lots.length)return {...(lots.find(l=>l.kind==='upgrade')||lots[0]),...details,duration:1160};
  if(departed.length||incoming.length)return {...details,kind:'transfer',duration:740};
  if(bank)return {...details,kind:bank.direction==='out'?'pay':'bank',duration:1040};
  return null;
}

// Plan the same number of lots per street for the camera and its roof signs.
export function streetGrid(count,width){
  const lot=width<360?53:width<670?62:76;
  const across=Math.max(1,Math.floor((width-34)/lot));
  const rows=Math.max(1,Math.ceil(count/across));
  return {rows,columns:Math.max(1,Math.ceil(count/rows))};
}

// Compare completion fractions across colors, then distinguish developed sets.
export function districtPriority(a,b){
  const progress=b.cards.length*districts[a.color][3].length-a.cards.length*districts[b.color][3].length;
  return progress||b.build.length-a.build.length||a.gid-b.gid;
}

// Keep the places of surviving groups during reordering, and retain a departed place
// until the transfer finishes. Once settled, holes close without swapping neighbors.
export function parcelOrder(previous,groups,departed=[]){
  const live=new Map(groups.map(g=>[g.gid,{g}]));
  const requested=[...previous];
  for(const departure of departed){
    const {group:g,index,intact}=departure;
    if(!live.has(g.gid))live.set(g.gid,{g,departed:true,intact});
    if(!requested.includes(g.gid))requested.splice(index,0,g.gid);
  }
  for(const g of groups)if(!requested.includes(g.gid))requested.push(g.gid);
  return requested.filter(id=>live.has(id)).map(id=>live.get(id));
}
