import {assets,cards,districts,full,score,previewTransfer,rent,rentAfterPlacement} from './game.js';

export const valueOf=ids=>ids.reduce((n,id)=>n+cards[id].value,0);
export const groupOf=(p,id)=>p.sets.find(g=>g.cards.includes(id)||g.build.includes(id));
export const groupRent=p=>p.sets.reduce((sum,g)=>sum+rent(g),0);
export function responseStep(s){
  const q=s.pending;
  if(!q)return null;
  // Rooms started by an older host also have a stable identity for each response.
  return q.step??JSON.stringify([s.round,q.from,q.card,q.effect,q.target,q.offer,q.targets[0],q.reply,q.counter,q.blocked]);
}
export function responsePrompt(s,me){
  if(s.phase!=='play'||s.pending?.reply!==me.id||!s.moves.length)return null;
  if(s.moves.length===1&&s.moves[0][0]==='pay'&&assets(me).length)return 'payment';
  return 'reaction';
}
export function actionCost(s,k,boost=0){
  const key=['bank','move','place','rent'].includes(k)?k:['house','hotel'].includes(k)?'build':'action';
  return !['pay','accept','pass','no','discard'].includes(k)&&s.rules.cost[key]?(k==='rent'?1+boost:1):0;
}
// put() always fills the first incomplete group of the chosen color.
export function placementPreview(p,move,rules){
  const [kind,id,color]=move;
  const from=kind==='move'?groupOf(p,id):null;
  const to=p.sets.find(g=>g.color===color&&!full(g));
  function change(group,color,step){
    const current=group?.cards.length??0,required=districts[color][3].length;
    const after=current+step;
    return {gid:group?.gid??null,color,current,after,required,
      nowRent:group?rent(group):0,
      nextRent:step>0?rentAfterPlacement(p,color):(districts[color][3][after-1]||0),
      newGroup:!group,emptied:after===0,broken:current===required&&after<required,completed:current<required&&after===required};
  }
  const source=from?change(from,from.color,-1):null,destination=change(to,color,1);
  const repeat=rules?.repeatSets!==false;
  const gained=destination.completed&&(repeat||!p.sets.some(g=>g.color===color&&full(g)));
  const lost=source?.broken&&(repeat||!p.sets.some(g=>g!==from&&g.color===from.color&&full(g)));
  const beforeSets=score(p,rules);
  return {source,destination,beforeSets,afterSets:beforeSets+Number(gained)-Number(!!lost)};
}
export function orderedDestinations(me,choices,rules){
  return [...choices].map(([value,option])=>({value,option,view:placementPreview(me,option.move,rules)}))
    .sort((a,b)=>Number(b.view.destination.completed)-Number(a.view.destination.completed)||
      b.view.destination.current-a.view.destination.current);
}
export function exchangePreview(s,me,m){
  const [effect,,target,card,offer]=m,other=s.players.find(p=>p.id===target);
  const next=previewTransfer(me,other,{effect,target:card,offer});
  return {other,next,score:score(next.source,s.rules),otherScore:score(next.other,s.rules),rentChange:groupRent(next.source)-groupRent(me)};
}
export function cardMoves(s,id){
  const doubler=cards[id].type==='double';
  const rentFaces=new Map();
  return s.moves.flatMap((move,index)=>{
    if(move[1]===id&&move[0]!=='pay')return [{move,index}];
    if(doubler&&move[0]==='rent'&&move[4]>0){
      const base=move[1],face=cards[base].colors.join('-');
      if(!rentFaces.has(face))rentFaces.set(face,base);
      if(rentFaces.get(face)===base)return [{move:[...move,id],index}];
    }
    return [];
  });
}
// Minimum overpayment, then preserve property, especially developed and complete sets.
export function suggestedPayment(p,due){
  const all=assets(p),total=valueOf(all);if(total<=due)return all;
  const cap=due+Math.max(...all.map(id=>cards[id].value))-1;
  const best=Array(cap+1);best[0]={loss:0,ids:[]};
  for(const id of all){
    const value=cards[id].value,g=groupOf(p,id);
    const loss=!g?0:g.build.includes(id)?25:full(g)?100+g.build.length*10:10;
    for(let sum=cap;sum>=value;sum--){
      const prev=best[sum-value];if(!prev)continue;
      const risk=prev.loss+loss,old=best[sum];
      if(!old||risk<old.loss||risk===old.loss&&prev.ids.length+1<old.ids.length)best[sum]={loss:risk,ids:[...prev.ids,id]};
    }
  }
  return best.slice(due).find(Boolean).ids;
}
// Recommend only distinguishable, legal choices, using the viewer's projected information.
export function suggestedMove(s,me,options){
  const meaningful=options.filter(o=>!['bank','discard'].includes(o.move[0]));
  if(!meaningful.length)return null;
  const compare=(a,b)=>b.rank-a.rank||a.rivalSets-b.rivalSets||a.rivalRent-b.rivalRent;
  const rated=meaningful.map(o=>{
    const [k,,a,b,n,amount]=o.move;let rank=0,reason='',rivalSets=0,rivalRent=0;
    if(k==='rent'||k==='debt'){
      const due=k==='debt'?5:amount,who=k==='debt'?a:b,targets=s.players.filter(p=>p.id!==me.id&&(who==='*'||p.id===who));
      const hidden=targets.some(p=>p.bank===null);
      const covered=targets.reduce((sum,p)=>sum+(hidden?due:Math.min(due,valueOf(assets(p)))),0);
      rank=covered*100-(k==='rent'?n:0);
      if(covered)reason=hidden?'request':'coverage';
    }else if(k==='place'||k==='move'){
      const d=placementPreview(me,o.move,s.rules),to=d.destination,from=d.source;
      const change=d.afterSets-d.beforeSets;
      rank=change*1000+to.nextRent-to.nowRent+(from?from.nextRent-from.nowRent:0);
      reason=change>0?(d.afterSets>=s.rules.goal?'win':'complete'):rank>0?'rentGain':'';
    }else if(['steal','swap','breaker'].includes(k)){
      const d=exchangePreview(s,me,o.move);
      rank=(d.score-score(me,s.rules))*1000+d.rentChange;
      rivalSets=d.otherScore-score(d.other,s.rules);
      rivalRent=groupRent(d.next.other)-groupRent(d.other);
      reason=d.score>score(me,s.rules)?(d.score>=s.rules.goal?'winIf':'completeIf'):d.rentChange>0?'rentGainIf':'';
    }else if(k==='house'||k==='hotel'){rank=rent(me.sets.find(g=>g.gid===a));reason='topStreet';}
    return {...o,rank,reason,rivalSets,rivalRent};
  }).sort(compare);
  const top=rated[0];if(!top?.reason)return null;
  if(rated.length>1&&compare(top,rated.at(-1))===0&&!['win','winIf','complete','completeIf'].includes(top.reason))return null;
  if(rated.length===1&&['request','coverage','topStreet','rentGain','rentGainIf'].includes(top.reason))return null;
  return top;
}

// Resolve the draft against this player's current legal moves. A sole legal target needs no extra tap.
const moveAxes={
  rent:[['base',1],['group',2],['target',3],['boost',4]],
  debt:[['target',2]],steal:[['target',2],['take',3]],
  swap:[['target',2],['take',3],['give',4]],breaker:[['target',2],['set',3]],
  place:[['district',2]],move:[['district',2]],house:[['group',2]],hotel:[['group',2]]
};
export function resolveDraft(options,draft={}){
  const modes=[...new Set(options.map(o=>o.move[0]))].sort((a,b)=>Number(a==='bank')-Number(b==='bank'));
  const mode=draft.mode===undefined?modes[0]:modes.includes(draft.mode)?draft.mode:null;
  let remaining=options.filter(o=>o.move[0]===mode);
  const steps=[];
  for(const [key,index] of moveAxes[mode]||[]){
    const choices=new Map();
    for(const o of remaining){
      const value=String(o.move[index]);
      if(!choices.has(value))choices.set(value,o);
    }
    if(choices.size<=1)continue;
    const value=draft.picks?.[key],chosen=choices.has(value)?value:null;
    steps.push({key,choices,chosen});
    if(chosen===null)break;
    remaining=remaining.filter(o=>String(o.move[index])===chosen);
  }
  const active=steps.find(x=>x.key===draft.axis)||steps.find(x=>x.chosen===null)||steps.at(-1);
  // An automatic choice is just as relevant to the player as a manually selected one.
  const fixed={};
  for(const [key,index] of moveAxes[mode]||[]){
    if(remaining.length&&remaining.every(o=>o.move[index]===remaining[0].move[index]))fixed[key]=remaining[0].move[index];
  }
  return {modes,mode,steps,active,fixed,ready:remaining.length===1?remaining[0]:null};
}
export function pickDraft(draft,step,value){
  const axes=moveAxes[draft.mode]||[];
  const start=axes.findIndex(([key])=>key===step);if(start<0)return;
  draft.picks??={};
  const deselect=draft.picks[step]===value;
  for(const [key] of axes.slice(start))delete draft.picks[key];
  if(!deselect)draft.picks[step]=value;
  draft.axis=deselect?step:null;
}
