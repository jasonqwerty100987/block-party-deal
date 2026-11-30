import {cards,districts} from './game.js';
import {t,esc,title,verb,dName,icon} from './ui.js';

const money=n=>'Ⓜ'+n;
const player=(s,id,me)=>id===me?t('You','你'):s.players.find(p=>p.id===id)?.name||'';
const progress=(n,color)=>n+'/'+districts[color][3].length;
function primary(s,r,me){
  const a=player(s,r.player,me),b=player(s,r.target,me);
  const group=r.changes?.find(c=>c.gid===r.group);
  const card=cards[r.card]?title(r.card):'';
  switch(r.kind){
    case 'bank':return a+' · '+(r.private?t('Private deposit','存入一张银行牌'):t('Deposit ','存款 ')+money(cards[r.card].value)+' · '+money(r.beforeBalance)+' → '+money(r.afterBalance));
    case 'place':case 'move':{
      const old=r.changes?.find(c=>c.gid===r.fromGroup);
      const origin=old?dName(old.color)+' → ':'';
      const destination=r.color?dName(r.color):card;
      return a+' · '+(r.kind==='place'?t('Laid in ','铺入 '):t('Moved ','移牌 '))+origin+destination+(group?' '+progress(group.was,group.color)+' → '+progress(group.now,group.color):'')+(group&&group.now===districts[group.color][3].length?t(' ✓ Complete',' ✓ 成套'):'');
    }
    case 'house':case 'hotel':return a+' · '+card+' · '+dName(r.color)+(group?' · '+t('Rent ','租金 ')+money(group.oldRent)+' → '+money(group.rent):'');
    case 'draw':return a+' · '+t('Drew ','摸了 ')+r.received+t(' cards',' 张牌');
    case 'rent':case 'debt':case 'birthday':{
      const targets=r.targets?.length>1?t('all ','全体 ')+r.targets.length+t(' opponents',' 人'):b;
      const kind=r.kind==='rent'?dName(r.color)+' '+t('rent','收租'):card;
      return a+' · '+kind+' → '+targets+' · '+(r.base!=null?money(r.base)+' ×'+2**(r.boost||0)+' = ':'')+money(r.due)+t(' due',' 应付');
    }
    case 'steal':case 'swap':case 'breaker':{
      const asset=r.kind==='breaker'?r.deedColor&&dName(r.deedColor):cards[r.deed]&&title(r.deed);
      return a+' · '+verb(r.kind)+' → '+b+(asset?' · '+asset:'')+' · '+t('Requested','提出要求');
    }
    case 'no':return a+' · '+(r.blocked?t('Vetoed the request','拒绝本次要求'):t('Countered the veto','反制拒绝牌'))+' → '+b;
    case 'pass':return a+' · '+(r.blocked?t('Veto stands','接受拒绝，本次要求取消'):t('Request stands','要求恢复，等待结算'))+' · '+b;
    case 'pay':return a+' · '+(r.private?t('Payment settled','已付款'):t('Paid ','实付 ')+money(r.amount))+' → '+b;
    case 'accept':return a+(r.effect==='swap'?' ⇄ ':' → ')+b+' · '+verb(r.effect)+' · '+t('Settled','已交割');
    case 'discard':return a+' · '+t('Discarded ','弃掉 ')+card;
    case 'end':return a+' · '+t('Ended turn','结束回合');
    default:return a+' · '+verb(r.kind);
  }
}
function detail(s,r,me){
  const lines=[];
  if(Number.isInteger(r.request)&&r.collector&&r.responder)lines.push(player(s,r.collector,me)+' → '+player(s,r.responder,me)+' · '+title(r.request)+(r.due!=null?' · '+t('Due ','应付 ')+money(r.due):''));

  if(r.kind==='pay'&&!r.private)lines.push(t('Requested ','应付 ')+money(r.due)+' · '+t('Settled ','实付 ')+money(r.amount));
  if(r.kind==='swap'&&cards[r.offer])lines.push(t('Offered ','提出交出 ')+title(r.offer));
  for(const route of r.routes||[])lines.push(player(s,route.from,me)+' → '+player(s,route.to,me)+' · '+title(route.card));
  for(const c of r.changes||[])lines.push(player(s,c.to||c.from,me)+' · '+dName(c.color)+'　'+progress(c.was,c.color)+' → '+progress(c.now,c.color)+' · '+t('Rent ','租金 ')+money(c.oldRent)+' → '+money(c.rent));
  if(r.discardTo!=null)lines.push(t('Discard down to ','需弃至 ')+r.discardTo+t(' cards',' 张'));
  if(r.nextTurn)lines.push(player(s,r.nextTurn,me)+' · '+t('Next turn, drew ','新回合，摸 ')+r.drawn+t(' cards',' 张'));
  if(r.shuffled)lines.push(t('Discard pile reshuffled','弃牌重洗'));
  if(r.winner)lines.push(player(s,r.winner,me)+' · '+t('Won the game','赢得牌局'));
  return lines;
}
export function legacyLine(entry){
  const [k,n,a,b]=entry;
  let text;
  if(k==='deposit')text=t('Private deposit','存入一张银行牌');
  else if(k==='settled')text=t('Paid ','已付款给 ')+a;
  else if(k==='turn'||k==='won')text=k==='turn'?t('Started a turn','开始回合'):t('Won the game','赢得牌局');
  else if(k==='veto')text=verb('no');
  else if(k==='paid')text=t('Paid ','实付 ')+money(a)+' → '+b;
  else text=verb(a)+(cards[b]?' · '+title(b):'');
  return n+' · '+text;
}
export function recentList(s,me){
  const rows=s.activity?.recent||[],legacy=s.activity?.legacy||s.log.filter(e=>e[0]!=='turn');
  const lines=[...legacy.slice(-3).map(e=>[e[1],legacyLine(e)]),...rows.map(r=>[player(s,r.player,me),primary(s,r,me)])].slice(-3).reverse();
  return lines.length?lines.map(([who,line])=>'<li title="'+esc(line)+'"><b class="recent-actor">'+esc(who)+'</b> '+esc(line.slice(who.length).trim().replace(/^·\s*/,''))+'</li>').join(''):'<li class="history-empty">'+t('No plays yet','等待第一手出牌')+'</li>';
}
export function historyRows(s,me,rows,legacy){
  let lastRound=null;
  let out='';
  for(const r of rows){
    if(r.round!==lastRound){lastRound=r.round;out+='<h3>'+t('Turn ','回合 ')+r.round+'</h3>';}
    const extra=detail(s,r,me),label=esc(primary(s,r,me));
    out+=extra.length?'<details data-history-id="'+r.id+'"><summary>'+label+'</summary>'+extra.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'<p class="history-entry">'+label+'</p>';
  }
  if(legacy.length)out+='<h3>'+t('Earlier table notes','早前牌局摘要')+'</h3>'+[...legacy].reverse().map(l=>'<p class="history-entry">'+esc(legacyLine(l))+'</p>').join('');
  return out;
}
export function historyHeader(expanded){
  return '<button class="history-toggle" type="button" aria-controls="activity-review" aria-expanded="'+expanded+'" data-do="history-toggle">'+icon('clock',15)+'<b>'+t('Recent plays','最近操作')+'</b><span>'+t(expanded?'Collapse':'Expand',expanded?'收起':'展开')+'</span></button>';
}
