// Card ids stay stable across saves, clients and languages.
export const districts = {
  brown:['Clock Tower','钟楼','#ac795d',[1,2]], sky:['Lighthouse','灯塔','#86bdcc',[1,2,3]],
  pink:['Carousel','旋转木马','#d695aa',[1,2,4]], orange:['Market Hall','市集大厅','#e8a366',[1,3,5]],
  red:['Theater','剧院','#dc7c69',[2,3,6]], yellow:['Ferris Wheel','摩天轮','#e4be55',[2,4,6]],
  green:['Greenhouse','玻璃温室','#82a582',[2,4,7]], blue:['Skyscraper','摩天大楼','#7890b7',[3,8]],
  rail:['Train Station','火车站','#90989b',[1,2,3,4]], utility:['Water Tower','水塔','#aa98b8',[1,2]]
};
const colors = Object.keys(districts);
export const terms={
  wild:['Flexible deed','换色地契'],money:['Banknote','钞票'],rent:['Rent','租金'],draw:['Payday','发薪日'],
  debt:['Debt collector','追讨欠款'],birthday:['Birthday','生日礼金'],steal:['Sly deal','顺手牵羊'],
  swap:['Forced trade','强制交易'],breaker:['Deal breaker','整套收购'],no:['Veto','拒绝交易'],
  double:['Double rent','双倍租金'],house:['House','房屋'],hotel:['Hotel','酒店']
};
export const cards=[];
function add(n,type,value,colors=[]){for(let i=0;i<n;i++)cards.push({type,value,colors});}
colors.forEach((c,i)=>add(districts[c][3].length,'deed',[1,1,2,2,3,3,4,4,2,2][i],[c]));
for(const [a,b,n,v] of [['brown','sky',1,1],['sky','rail',1,4],['pink','orange',2,2],['red','yellow',2,3],['green','blue',1,4],['green','rail',1,4],['rail','utility',1,2]])add(n,'wild',v,[a,b]);
add(2,'wild',0,colors);
for(const [a,b] of [['brown','sky'],['pink','orange'],['red','yellow'],['green','blue'],['rail','utility']])add(2,'rent',1,[a,b]);
add(3,'rent',3,colors);
for(const [v,n] of [[1,6],[2,5],[3,3],[4,3],[5,2],[10,1]])add(n,'money',v);
for(const [t,n,v] of [['draw',10,1],['debt',3,3],['birthday',3,2],['steal',3,3],['swap',3,3],['breaker',2,5],['no',3,4],['double',2,1],['house',3,3],['hotel',2,4]])add(n,t,v);
export const costs=['bank','place','action','rent','build','move'];
export const botDifficulties=['normal','medium','hard'];
export const botDifficulty=value=>botDifficulties.includes(value)?value:'normal';
export const bankTypes=['money','action','rent','build','deed','wild'];
export const defaults={draw:2,empty:5,hand:7,actions:3,start:5,goal:3,repeatSets:true,publicBank:true,cost:{bank:true,place:true,action:true,rent:true,double:true,build:true,move:false},bank:{money:true,action:true,rent:true,build:true,deed:false,wild:false}};
export const limits={draw:[1,8],empty:[1,10],hand:[1,15],actions:[1,10],start:[1,10],goal:[1,5]};
export function rulesFrom(raw={}){
  const r=structuredClone(defaults);
  for(const k of ['repeatSets','publicBank'])if(typeof raw[k]==='boolean')r[k]=raw[k];
  for(const k in limits){const v=raw[k];if(Number.isInteger(v))r[k]=Math.max(limits[k][0],Math.min(limits[k][1],v));}
  for(const k of ['cost','bank'])for(const key in r[k])if(typeof raw[k]?.[key]==='boolean')r[k][key]=raw[k][key];
  return r;
}
export function category(id){
  const t=cards[id].type;
  if(t==='hotel'||t==='house')return 'build';
  return bankTypes.includes(t)?t:'action';
}
// Each tracker row represents a printed face, including its colors or denomination.
export const faces=[];
const faceForCard=cards.map((card,id)=>{
  const key=[card.type,card.value,...card.colors].join('-');
  let face=faces.find(f=>f.key===key);
  if(!face){face={key,id,index:faces.length,total:0};faces.push(face);}
  face.total++;return face.index;
});
function newLedger(fromTurn=1){return {fromTurn,public:{},personal:{}};}
function recordPlay(s,who,id,privateDeposit=false){
  s.ledger??=newLedger(s.round);
  const row=faceForCard[id];
  const counts=privateDeposit?(s.ledger.personal[who]??={}):s.ledger.public;
  counts[row]=(counts[row]||0)+1;
}
export function trackerRows(snapshot){
  const visible=new Set(snapshot.discard||[]);
  for(const p of snapshot.players){
    if(Array.isArray(p.hand))for(const id of p.hand)visible.add(id);
    for(const id of p.bank||[])visible.add(id);
    for(const set of p.sets)for(const id of [...set.cards,...set.build])visible.add(id);
  }
  const known=faces.map(()=>0);
  for(const id of visible)known[faceForCard[id]]++;
  return faces.map((f,i)=>({...f,known:known[i],unknown:f.total-known[i],played:snapshot.counts?.[i]||0}));
}
export function shuffle(arr){for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;}
export const player=(id,name,bot=false,difficulty)=>({id,name,bot,...(bot?{difficulty:botDifficulty(difficulty)}:{}),hand:[],bank:[],sets:[]});
export function room(host,name,rules){return {phase:'lobby',host,players:[player(host,name)],rules:rulesFrom(rules),rev:0,log:[],round:0,serial:0};}
export const full=g=>g.cards.length>=districts[g.color][3].length;
// With distinct buildings, only the most developed group of each color contributes.
export function groupsForGoal(p,rules=defaults){
  if(rules.repeatSets!==false)return p.sets;
  const byColor=new Map();
  for(const group of p.sets){
    const best=byColor.get(group.color);
    if(!best||group.cards.length>best.cards.length)byColor.set(group.color,group);
  }
  return [...byColor.values()];
}
export const score=(p,rules)=>groupsForGoal(p,rules).filter(full).length;
const by=(s,id)=>s.players.find(p=>p.id===id);
function event(s,k,...args){s.log.push([k,...args]);if(s.log.length>18)s.log.shift();}
function draw(s,p,n){for(let i=0;i<n;i++){if(!s.deck.length&&s.discard.length){s.deck=shuffle(s.discard.splice(0));s.shuffles=(s.shuffles||0)+1;}if(!s.deck.length)break;p.hand.push(s.deck.pop());}}
function begin(s){s.left=s.rules.actions;s.round++;s.ending=false;const p=by(s,s.turn),before=p.hand.length;draw(s,p,before?s.rules.draw:s.rules.empty);s.turnDraw=p.hand.length-before;event(s,'turn',p.name);}
export function start(s){
  if(!['lobby','won'].includes(s.phase)||s.players.length<2||s.players.length>5)return false;
  s.players=s.players.map(p=>player(p.id,p.name,p.bot,p.difficulty));s.deck=shuffle(cards.map((_,i)=>i));s.discard=[];s.log=[];s.ledger=newLedger();s.shuffles=0;
  s.motion=null;s.receipts=[];s.phase='play';s.turn=s.players[Math.floor(Math.random()*s.players.length)].id;s.pending=null;s.winner=null;s.round=0;
  s.journal={match:s.rev+1,rows:[]};
  for(const p of s.players)draw(s,p,s.rules.start);begin(s);s.rev++;return true;
}
function pull(arr,id){const i=arr.indexOf(id);if(i>=0)arr.splice(i,1);}
function put(s,p,id,color){
  let g=p.sets.find(g=>g.color===color&&!full(g));
  if(!g){g={gid:++s.serial,color,cards:[],build:[]};p.sets.push(g);}
  g.cards.push(id);
}
export function assets(p){
  return [...p.bank,...p.sets.flatMap(g=>[...g.cards,...g.build])].filter(id=>cards[id].value>0);
}
function take(p,id){
  if(p.bank.includes(id)){pull(p.bank,id);return {bank:true};}
  const g=p.sets.find(g=>g.cards.includes(id)||g.build.includes(id));
  if(!g)return null;
  pull(g.cards,id);pull(g.build,id);
  if(!full(g)||(!g.build.some(i=>cards[i].type==='house')&&g.build.length))p.bank.push(...g.build.splice(0));
  if(!g.cards.length)p.sets=p.sets.filter(x=>x!==g);
  return {color:g.color,bank:category(id)==='build'};
}
function transfer(s,a,b,id){const src=take(a,id);if(src.bank)b.bank.push(id);else put(s,b,id,src.color);}
export function checkTurnWin(s){
  if(s.phase!=='play'||s.pending)return false;
  const p=by(s,s.turn);
  if(score(p,s.rules)<s.rules.goal)return false;
  s.phase='won';s.winner=p.id;event(s,'won',p.name);
  return true;
}
function next(s){s.turn=s.players[(s.players.findIndex(p=>p.id===s.turn)+1)%s.players.length].id;begin(s);checkTurnWin(s);}
function finishTurn(s){
  if(by(s,s.turn).hand.length>s.rules.hand)s.ending=true;
  else next(s);
}
// Called once by the authority after each accepted command, or when restoring an older save.
export function finishExhaustedTurn(s){
  if(s.phase!=='play'||s.left!==0||s.pending||s.ending)return false;
  finishTurn(s);
  return true;
}

const singleProps=p=>p.sets.filter(g=>!full(g)).flatMap(g=>g.cards);
export const houseRent=3,hotelRent=4;
export function rent(g){return districts[g.color][3][g.cards.length-1]+g.build.reduce((a,id)=>a+(cards[id].type==='house'?houseRent:hotelRent),0);}
export function rentAfterPlacement(p,color){
  const open=p.sets.find(g=>g.color===color&&!full(g));
  return districts[color][3][open?.cards.length||0];
}
export function actionCost(s,kind,boost=0){
  if(['end','pay','accept','pass','no','discard'].includes(kind))return 0;
  const key=['house','hotel'].includes(kind)?'build':
    ['draw','debt','birthday','steal','swap','breaker'].includes(kind)?'action':kind;
  if(!s.rules.cost[key])return 0;
  return kind==='rent'&&s.rules.cost.double!==false?1+boost:1;
}
// A compact command is also the UI's description of a legal choice.
export function moves(s,who){
  if(s.phase!=='play')return [];
  const p=by(s,who);if(!p)return [];
  const q=s.pending;
  if(q){
    if(q.reply!==who)return [];
    const out=[[q.counter?'pass':q.effect==='charge'?'pay':'accept']];
    const card=p.hand.find(i=>cards[i].type==='no');if(card!==undefined)out.push(['no',card]);return out;
  }
  if(s.turn!==who)return [];
  if(s.ending)return p.hand.map(id=>['discard',id]);
  const out=[['end']],others=s.players.filter(x=>x!==p);
  const can=(kind,boost=0)=>s.left>=actionCost(s,kind,boost);
  for(const id of p.hand){
    const {type,colors:cs,value}=cards[id];
    if(can('bank')&&s.rules.bank[category(id)]&&value>0)out.push(['bank',id]);
    if((type==='deed'||type==='wild')&&can('place'))cs.forEach(c=>out.push(['place',id,c]));
    if(can('action')){
      if(type==='draw'||type==='birthday')out.push([type,id]);
      if(type==='debt')others.forEach(t=>out.push([type,id,t.id]));
      if(type==='steal'||type==='swap')for(const t of others)for(const target of singleProps(t)){
        if(type==='steal')out.push([type,id,t.id,target]);
        else for(const offer of singleProps(p))out.push([type,id,t.id,target,offer]);
      }
      if(type==='breaker')for(const t of others)for(const g of t.sets.filter(full))out.push([type,id,t.id,g.gid]);
    }
    if((type==='house'||type==='hotel')&&can('build')){
      for(const g of p.sets)if(full(g)&&!['rail','utility'].includes(g.color)&&g.build.length===(type==='house'?0:1))out.push([type,id,g.gid]);
    }
    if(type==='rent'){
      const doubles=p.hand.filter(x=>cards[x].type==='double').length;
      for(const g of p.sets.filter(g=>cs.includes(g.color)))for(let boost=0;boost<=doubles;boost++){
        if(!can('rent',boost))continue;
        for(const target of cs.length===2?['*']:others.map(t=>t.id))out.push(['rent',id,g.gid,target,boost,rent(g)*2**boost]);
      }
    }
  }
  if(can('move'))for(const g of p.sets.filter(g=>!g.build.length))for(const id of g.cards.filter(id=>cards[id].type==='wild'))for(const c of cards[id].colors)if(c!==g.color)out.push(['move',id,c]);
  return out;
}
function challenge(s,effect,targets,args){
  s.pending={effect,targets,totalTargets:targets.length,from:s.turn,reply:targets[0],counter:false,blocked:false,...args};
}
function advanceChallenge(s){
  const q=s.pending;q.targets.shift();
  if(!q.targets.length){s.pending=null;checkTurnWin(s);return;}
  q.reply=q.targets[0];q.blocked=false;q.counter=false;
}
function exchangeProperty(s,src,tar,q){
  if(q.effect==='steal')transfer(s,tar,src,q.target);
  if(q.effect==='swap'){const a=take(tar,q.target),b=take(src,q.offer);put(s,src,q.target,a.color);put(s,tar,q.offer,b.color);}
  if(q.effect==='breaker'){const g=tar.sets.find(x=>x.gid===q.target);tar.sets=tar.sets.filter(x=>x!==g);src.sets.push(g);}
}
// Project only the public deeds and buildings. The same transfer rules resolve a real payment or exchange.
export function previewTransfer(source,other,q,ids=[]){
  const copy=p=>({id:p.id,sets:p.sets.map(g=>({...g,cards:[...g.cards],build:[...g.build]})),bank:[...(p.bank||[])]});
  const src=copy(source),tar=copy(other),s={serial:Math.max(0,...[...src.sets,...tar.sets].map(g=>g.gid))};
  if(q.effect==='charge'){for(const id of ids)transfer(s,tar,src,id);}
  else exchangeProperty(s,src,tar,q);
  return {source:src,other:tar};
}
function settle(s,ids=[]){
  const q=s.pending,src=by(s,q.from),tar=by(s,q.targets[0]);
  let received=ids;
  if(q.effect==='breaker'){const g=tar.sets.find(g=>g.gid===q.target);received=[...g.cards,...g.build];}
  else if(q.effect!=='charge')received=[q.target];
  if(q.effect==='charge'){for(const id of ids)transfer(s,tar,src,id);event(s,'paid',tar.name,ids.reduce((n,id)=>n+cards[id].value,0),src.name,tar.id,src.id);}
  else exchangeProperty(s,src,tar,q);
  const arrival=(p,id)=>[id,p.bank.includes(id)?'bank':p.sets.find(g=>g.cards.includes(id)||g.build.includes(id)).color];
  const receipt={rev:s.rev+1,round:s.round,effect:q.effect,from:tar.id,to:src.id,
    received:received.map(id=>arrival(src,id)),returned:q.effect==='swap'?[arrival(tar,q.offer)]:[]};
  if(q.effect==='charge')Object.assign(receipt,{due:q.amount,card:q.card},q.rent?{rent:q.rent}:{});
  (s.receipts??=[]).push(receipt);if(s.receipts.length>12)s.receipts.shift();
  advanceChallenge(s);
}
export function validPay(s,p,ids){
  const a=assets(p);if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(i=>!a.includes(i)))return false;
  const sum=x=>x.reduce((n,id)=>n+cards[id].value,0),due=s.pending.amount,total=sum(ids);
  if(sum(a)<=due)return ids.length===a.length;
  return total>=due&&ids.every(id=>total-cards[id].value<due);
}
// When a player starts from a specific Double Rent card, reserve that exact physical card.
export function matchMove(legal,hand,command){
  if(!Array.isArray(command)||command.length>7)return null;
  let probe=command;
  if(command[0]==='rent'&&command.length===7){
    const booster=command[6];
    if(command[4]<1||cards[booster]?.type!=='double'||!hand.includes(booster))return null;
    probe=command.slice(0,6);
  }
  const key=JSON.stringify(probe);
  return legal.some(m=>JSON.stringify(m)===key)?command:null;
}
export function act(s,who,m){
  if(!Array.isArray(m)||m.length>7)return false;
  const k=m[0],pay=k==='pay',attempt=pay?['pay']:m;
  if(!matchMove(moves(s,who),by(s,who)?.hand||[],attempt))return false;
  const p=by(s,who),id=m[1],q=s.pending,round=s.round;
  if(pay&&!validPay(s,p,id))return false;
  s.journal??={match:0,rows:[],legacy:s.log.slice()};
  const before=tableAssets(s),oldShuffles=s.shuffles||0,blocked=q?.blocked;
  const parties=q?.targets.slice();
  const played={kind:k,player:who};
  if(Number.isInteger(id))played.card=id;
  if(q){
    played.target=who===q.from?q.targets[0]:q.from;
    played.effect=q.effect;
    if(k==='accept'&&q.effect!=='breaker')played.card=q.target;
    if(pay){
      played.amount=id.reduce((sum,i)=>sum+cards[i].value,0);
      played.cash=id.some(i=>p.bank.includes(i)||category(i)==='build');
      settle(s,id);
    }
    else if(k==='no'){recordPlay(s,who,id);pull(p.hand,id);s.discard.push(id);q.blocked=!q.blocked;q.counter=true;q.reply=who===q.from?q.targets[0]:q.from;event(s,'veto',p.name);}
    else if(k==='pass'){if(q.blocked)advanceChallenge(s);else {q.reply=q.targets[0];q.counter=false;}}
    else settle(s);
  }else if(k==='end'){finishTurn(s);}
  else if(k==='discard'){recordPlay(s,who,id);event(s,'played',p.name,k,id,who);pull(p.hand,id);s.discard.push(id);if(p.hand.length<=s.rules.hand)next(s);}
  else{
    if(k!=='move'){recordPlay(s,who,id,k==='bank'&&s.rules.publicBank===false);pull(p.hand,id);}
    s.left-=actionCost(s,k,m[4]);
    if(k==='bank')p.bank.push(id);
    else if(k==='place')put(s,p,id,m[2]);
    else if(k==='move'){played.fromGroup=p.sets.find(g=>g.cards.includes(id)).gid;take(p,id);put(s,p,id,m[2]);}
    else if(k==='house'||k==='hotel')p.sets.find(g=>g.gid===m[2]).build.push(id);
    else{
      s.discard.push(id);
      if(k==='draw'){const before=p.hand.length;draw(s,p,2);played.received=p.hand.length-before;}
      else if(['birthday','debt','rent'].includes(k)){
        const all=s.players.filter(x=>x!==p).map(x=>x.id);
        if(k==='rent'){
          const doubles=p.hand.filter(x=>cards[x].type==='double'&&x!==m[6]);
          if(m.length===7)doubles.unshift(m[6]);
          for(const d of doubles.slice(0,m[4])){recordPlay(s,who,d);pull(p.hand,d);s.discard.push(d);}
        }
        challenge(s,'charge',k==='debt'?[m[2]]:k==='rent'&&m[3]!=='*'?[m[3]]:all,{amount:k==='debt'?5:k==='birthday'?2:m[5],card:id});
        if(k==='rent'){
          const group=p.sets.find(g=>g.gid===m[2]);
          s.pending.rentGroup=group.gid;
          s.pending.rent={color:group.color,base:rent(group),boost:m[4]};
        }
      }else challenge(s,k,[m[2]],{target:m[3],offer:m[4],card:id});
    }
    if(s.pending){
      played.target=s.pending.targets[0];
      if(s.pending.amount!==undefined)played.amount=s.pending.amount;
      if(k==='rent')played.boost=m[4];
    }
    if(['place','move','house','hotel','rent'].includes(k)){
      const group=k==='rent'?p.sets.find(g=>g.gid===m[2]):p.sets.find(g=>g.cards.includes(id)||g.build.includes(id));
      played.group=group.gid;played.color=group.color;
    }
    event(s,'played',p.name,k,id,who);checkTurnWin(s);
  }
  finishExhaustedTurn(s);
  s.rev++;
  if(s.pending)s.pending.step=s.rev;
  const events=['end','pass'].includes(k)?[]:[played];
  if(s.round!==round&&s.turnDraw)events.push({kind:'turnDraw',player:s.turn,received:s.turnDraw});
  const row={...played,id:s.rev,round};
  if(k==='bank'){
    row.afterBalance=p.bank.reduce((sum,id)=>sum+cards[id].value,0);
    row.beforeBalance=row.afterBalance-cards[id].value;
  }
  if(['steal','swap','breaker'].includes(k)){
    row.deed=m[3];row.deedColor=before.groups.get(k==='breaker'?m[3]:before.lots.get(m[3]))?.color;
    if(k==='swap')row.offer=m[4];
  }
  if(['birthday','rent','debt'].includes(k)){
    row.targets=s.pending.targets.slice();row.due=s.pending.amount;
    if(s.pending.rent)row.base=s.pending.rent.base;
  }
  if(q){
    row.request=q.card;row.collector=q.from;row.responder=parties[0];
    if(q.amount!=null)row.due=q.amount;
    if(k==='pass'||k==='no')row.blocked=k==='no'?q.blocked:blocked;
  }
  if(s.round!==round){row.nextTurn=s.turn;row.drawn=s.turnDraw||0;}
  if(s.winner)row.winner=s.winner;
  if(s.ending)row.discardTo=s.rules.hand;
  if((s.shuffles||0)>oldShuffles)row.shuffled=true;
  const after=tableAssets(s);
  for(const gid of new Set([...before.groups.keys(),...after.groups.keys()])){
    const a=before.groups.get(gid),b=after.groups.get(gid);
    if(a&&b&&a.n===b.n&&a.r===b.r&&a.owner===b.owner)continue;
    (row.changes??=[]).push({gid,color:(b||a).color,from:a?.owner,to:b?.owner,was:a?.n||0,now:b?.n||0,oldRent:a?.r||0,rent:b?.r||0});
  }
  const receipt=s.receipts?.at(-1);
  if(receipt?.rev===s.rev){
    const route=([card],from,to)=>({card,from,to,fromGroup:before.lots.get(card)??null,toGroup:after.lots.get(card)??null});
    row.routes=[...receipt.received.map(item=>route(item,receipt.from,receipt.to)),...receipt.returned.map(item=>route(item,receipt.to,receipt.from))];
  }
  s.journal.rows.push(row);
  s.motion={rev:s.rev,events};return true;
}
function tableAssets(s){
  const groups=new Map(),lots=new Map();
  for(const p of s.players)for(const g of p.sets){
    groups.set(g.gid,{owner:p.id,color:g.color,n:g.cards.length,r:rent(g)});
    for(const id of [...g.cards,...g.build])lots.set(id,g.gid);
  }
  return {groups,lots};
}
function projectedRow(s,row,who){
  const privateBank=s.rules.publicBank===false,outsider=row.player!==who&&row.target!==who;
  if(privateBank&&(row.kind==='bank'&&row.player!==who||row.kind==='pay'&&outsider)){
    const {id,round,kind,player,target,nextTurn,drawn,winner}=row;
    return {id,round,kind,player,target,nextTurn,drawn,winner,private:true};
  }
  if(row.kind==='pay'&&outsider){const {routes,...publicRow}=row;return publicRow;}
  return row;
}
function projectedLog(s,items,who){
  return items.map(entry=>{
    const [kind,name,action,value,actor,recipient]=entry;
    if(s.rules.publicBank===false&&kind==='played'&&action==='bank'&&actor!==who)return ['deposit',name];
    if(s.rules.publicBank===false&&kind==='paid'&&actor!==who&&recipient!==who)return ['settled',name,value];
    return entry.slice(0,4);
  });
}
export function historyPage(s,who,before=Infinity){
  const journal=s.journal,all=journal?.rows||[];
  // Rows follow revision order, including gaps caused by seat changes.
  let lo=0,hi=all.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(all[mid].id<before)lo=mid+1;else hi=mid;}
  const start=Math.max(0,lo-32);
  return {match:journal?.match??0,rows:all.slice(start,lo).map(row=>projectedRow(s,row,who)),more:start>0,
    legacy:start?[]:projectedLog(s,journal?(journal.legacy||[]):s.log,who)};
}
function visibleEvents(s,who){
  if(s.motion?.rev!==s.rev)return [];
  return s.motion.events.map(e=>{
    if(s.rules.publicBank===false&&e.player!==who){
      if(e.kind==='bank')return {kind:e.kind,player:e.player,private:true};
      if(e.kind==='pay'&&e.target!==who)return {kind:e.kind,player:e.player,target:e.target,private:true};
    }
    return {...e};
  });
}
export function view(s,who){
  const privateBanks=s.rules.publicBank===false;
  const counts={...s.ledger?.public};
  for(const [face,n] of Object.entries(s.ledger?.personal[who]||{}))counts[face]=(counts[face]||0)+n;
  const log=projectedLog(s,s.log,who),j=s.journal;
  return {phase:s.phase,host:s.host,rules:s.rules,rev:s.rev,round:s.round,turn:s.turn,left:s.left,ending:s.ending,
    winner:s.winner,events:visibleEvents(s,who),receipts:(s.receipts||[]).filter(r=>r.from===who||r.to===who),log,
    activity:{match:j?.match??0,count:j?.rows.length||0,recent:(j?.rows||[]).slice(-3).map(r=>projectedRow(s,r,who)),
      legacy:j?.rows.length>=3?[]:projectedLog(s,j?(j.legacy||[]):s.log,who).filter(e=>e[0]!=='turn').slice(-3)},
    deck:s.deck?.length??0,discard:s.discard||[],shuffles:s.shuffles||0,
    counts,countFrom:s.ledger?.fromTurn??s.round,pending:s.pending,
    players:s.players.map(p=>({id:p.id,name:p.name,bot:p.bot,...(p.bot?{difficulty:botDifficulty(p.difficulty)}:{}),sets:p.sets,hand:p.id===who?p.hand:p.hand.length,
      bank:privateBanks&&p.id!==who?null:p.bank})),moves:moves(s,who)};
}
export function botMove(s,id,difficulty='normal'){
  const p=by(s,id),all=moves(s,id);if(!all.length)return null;
  if(difficulty==='medium'||difficulty==='hard')return strategicMove(s,p,all,difficulty==='hard');
  if(s.pending){const veto=all.find(x=>x[0]==='no');if(veto&&(s.pending.effect!=='charge'||s.pending.amount>=3))return veto;
    if(all[0][0]!=='pay')return all[0];const a=assets(p).sort((x,y)=>Number(p.bank.includes(y))-Number(p.bank.includes(x))||cards[y].value-cards[x].value);
    const picked=[];let sum=0;for(const x of a){if(sum>=s.pending.amount)break;picked.push(x);sum+=cards[x].value;}
    for(const x of [...picked])if(sum-cards[x].value>=s.pending.amount){pull(picked,x);sum-=cards[x].value;}
    return ['pay',picked];}
  const oneAway=score(p,s.rules)===s.rules.goal-1;
  function placementRank(color){
    const g=p.sets.find(g=>g.color===color&&!full(g));
    if(!g)return 8;
    const progress=(g.cards.length+1)/districts[color][3].length;
    if(progress===1&&oneAway&&(s.rules.repeatSets!==false||!fullColor(p,color)))return 25;
    return 8+progress*3;
  }
  const drawRank=!s.rules.cost.action&&!s.deck.length&&!s.discard.length?-1:6;
  const rank=m=>m[0]==='place'?placementRank(m[2]):({discard:10,breaker:15,steal:12,draw:drawRank,rent:5+(m[5]||0)*0.15,
    debt:5,birthday:5,house:4,hotel:4,bank:categorySafe(m[1])==='money'?4:2,swap:1,end:0,move:-1}[m[0]]??0);
  return all.reduce((best,m)=>rank(m)>rank(best)?m:best,all[0]);
}
function categorySafe(id){return cards[id]?category(id):'';}

const bankValue=p=>(p.bank||[]).reduce((sum,id)=>sum+cards[id].value,0);
function estateValue(p,rules){
  let value=p.sets.reduce((n,g)=>n+g.cards.length*1.5+rent(g)*.45,0);
  for(const g of groupsForGoal(p,rules)){
    const fraction=g.cards.length/districts[g.color][3].length;
    value+=9*fraction*fraction+(full(g)?12:0);
  }
  return value;
}
function handValue(p,id,rules){
  const c=cards[id];
  if(c.type==='wild')return 12+c.colors.length*.2;
  if(c.type==='deed')return rules.repeatSets===false&&fullColor(p,c.colors[0])?2:8;
  if(c.type==='rent')return p.sets.some(g=>c.colors.includes(g.color))?6:3;
  return ({breaker:15,no:13,steal:11,draw:9,swap:7,debt:6,double:5,birthday:4,house:3,hotel:2,money:0}[c.type]??1);
}
function fullColor(p,color){return p.sets.some(g=>g.color===color&&full(g));}
function chargeValue(p,due){
  // With a private bank, use the same modest reserve estimate for every opponent.
  const cash=p.bank===null?3:bankValue(p);
  const property=p.sets.reduce((sum,g)=>sum+[...g.cards,...g.build].reduce((n,id)=>n+cards[id].value,0),0);
  const covered=Math.min(due,cash+property);
  return covered+Math.min(property,Math.max(0,covered-cash))*1.2;
}
function strategicPayment(p,collector,due,hard,rules){
  const available=assets(p),total=available.reduce((sum,id)=>sum+cards[id].value,0);
  if(total<=due)return available;
  // A minimal legal payment can exceed the bill by at most one banknote minus one.
  const cap=Math.min(total,due+Math.max(...available.map(id=>cards[id].value))-1);
  const best=Array(cap+1);best[0]={loss:0,ids:[]};
  for(const id of available){
    const value=cards[id].value,g=p.sets.find(g=>g.cards.includes(id)||g.build.includes(id));
    let loss=0;
    if(g){
      if(g.build.includes(id))loss=4;
      else{
        loss=hard?5+6*g.cards.length/districts[g.color][3].length:1;
        if(full(g))loss+=hard?26+g.build.length*4:5;
        if(hard&&cards[id].type==='wild')loss+=4;
        const theirs=collector.sets.find(set=>set.color===g.color&&!full(set));
        if(hard&&theirs&&(rules.repeatSets!==false||!fullColor(collector,g.color))&&theirs.cards.length+1===districts[g.color][3].length)loss+=9;
      }
    }
    for(let amount=cap;amount>=value;amount--){
      const prev=best[amount-value];if(!prev)continue;
      const risk=prev.loss+loss+.04,old=best[amount];
      if(!old||risk<old.loss)best[amount]={loss:risk,ids:[...prev.ids,id]};
    }
  }
  let payment=null,lowest=Infinity;
  for(let amount=due;amount<=cap;amount++)if(best[amount]){
    const cost=best[amount].loss+(amount-due)*(hard?1:8);
    if(cost<lowest){lowest=cost;payment=best[amount].ids;}
  }
  return payment;
}
function strategicMove(s,me,all,hard){
  // Hand identities and deck order never enter the opponent model.
  const opponents=s.players.filter(p=>p.id!==me.id).map(p=>({id:p.id,sets:p.sets,bank:s.rules.publicBank?p.bank:null}));
  const goal=s.rules.goal,sets=score(me,s.rules),cash=bankValue(me),ownValue=estateValue(me,s.rules);
  const rival=id=>opponents.find(p=>p.id===id);
  function tradeValue(other,q){
    const next=previewTransfer(me,other,q);
    if(score(next.source,s.rules)>=goal)return 220;
    if(score(next.other,s.rules)>=goal)return -120;
    return estateValue(next.source,s.rules)-ownValue+(estateValue(other,s.rules)-estateValue(next.other,s.rules))*(hard?.85:.35);
  }
  if(s.pending){
    const q=s.pending,collecting=q.from===me.id,other=rival(collecting?q.targets[0]:q.from),veto=all.find(m=>m[0]==='no');
    const payment=q.effect==='charge'&&!collecting?strategicPayment(me,other,q.amount,hard,s.rules):null;
    if(veto){
      let worth;
      if(q.effect==='charge'){
        worth=collecting?chargeValue(other,q.amount):payment.reduce((n,id)=>n+cards[id].value+(me.bank.includes(id)?0:5),0);
      }else if(collecting)worth=tradeValue(other,q);
      else{
        const next=previewTransfer(other,me,q);
        worth=ownValue-estateValue(next.other,s.rules)+(estateValue(next.source,s.rules)-estateValue(other,s.rules))*.65;
        if(score(next.source,s.rules)>=goal)worth=220;
      }
      if(worth>=(hard?5:3))return veto;
    }
    return all[0][0]==='pay'?['pay',payment]:all[0];
  }
  if(s.ending)return all.reduce((best,m)=>handValue(me,m[1],s.rules)<handValue(me,best[1],s.rules)?m:best);
  const drawPile=s.deck.length+s.discard.length;
  function rank(m){
    const [kind,id,target,asset,offer,amount]=m;
    if(kind==='end')return 0;
    if(kind==='place'||kind==='move'){
      const next={...me,bank:[],sets:me.sets.map(g=>({...g,cards:[...g.cards],build:[...g.build]}))};
      const required=districts[target][3].length,group=me.sets.find(g=>g.color===target&&!full(g));
      const count=(group?.cards.length||0)+1;
      if(kind==='move'){
        // Only consider a free move if it increases the number of scoring sets.
        if(!hard||count!==required)return -1;
        take(next,id);
      }
      put({serial:s.serial},next,id,target);
      const nextScore=score(next,s.rules);
      if(kind==='move'&&nextScore<=sets)return -1;
      if(nextScore>=goal)return 250;
      let value=estateValue(next,s.rules)-ownValue+(kind==='place'?1.5:0);
      if(hard&&(s.rules.repeatSets!==false||!fullColor(me,target))&&count<required){
        const missing=required-count;
        const follow=me.hand.filter(i=>i!==id&&['wild','deed'].includes(cards[i].type)&&cards[i].colors.includes(target)).length;
        if(follow>=missing&&(!s.rules.cost.place||s.left>missing))value+=sets===goal-1?35:8;
        else value+=Math.min(follow,missing)*1.1;
      }
      if(hard&&kind==='place'&&cards[id].type==='wild')value-=.35;
      return value;
    }
    if(kind==='steal'||kind==='swap'||kind==='breaker'){
      const gain=tradeValue(rival(target),{effect:kind,target:asset,offer});
      return gain-(hard&&kind==='breaker'?2.5:.25);
    }
    if(kind==='draw')return drawPile?(hard?8.9:6.4)+(me.hand.length<4?1.6:0):-1;
    if(kind==='debt'||kind==='birthday'||kind==='rent'){
      const due=kind==='debt'?5:kind==='birthday'?2:amount;
      const targets=kind==='debt'?[rival(target)]:kind==='rent'&&asset!=='*'?[rival(asset)]:opponents;
      const pressure=targets.reduce((sum,p)=>sum+chargeValue(p,due),0);
      if(!pressure)return -1;
      const boostPenalty=kind==='rent'?offer+1.7*(actionCost(s,'rent',offer)-actionCost(s,'rent')):0;
      return Math.min(100,pressure*(hard?1.65:1.1))+.6-boostPenalty;
    }
    if(kind==='house'||kind==='hotel'){
      const g=me.sets.find(g=>g.gid===target),canBill=me.hand.some(i=>cards[i].type==='rent'&&cards[i].colors.includes(g.color));
      return 2+(canBill?3:0)+(kind==='hotel'?.6:0);
    }
    if(kind==='bank'){
      const strength=handValue(me,id,s.rules);
      const shield=cash<5?Math.min(5-cash,cards[id].value)*.65:0;
      return 2.1+shield+cards[id].value*.12-strength*(hard?.78:.35);
    }
    return -1;
  }
  let choice=all[0],highest=-Infinity;
  for(const move of all){
    const value=rank(move);
    if(value>highest){highest=value;choice=move;}
  }
  return choice;
}
