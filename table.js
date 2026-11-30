import {cards,category,districts,full,score,rent,houseRent,hotelRent,trackerRows} from './game.js';
import {collectingRent,districtPriority} from './estate-state.js';
import {historyHeader,recentList} from './history.js';
import {buildingRestriction} from './card-text.js';
import {esc,t,lang,icon,dName,groupName,title,faceTitle,typeBadge,typeLabel,types,difficultyName} from './ui.js';
import {piece} from './pieces.js';
import {banknoteMark,cardMark,landmarkMark} from './card-marks.js';

const models={house:piece('house'),hotel:piece('hotel')};
const money=n=>'Ⓜ '+n;
const total=ids=>ids.reduce((sum,id)=>sum+cards[id].value,0);
const groupSize=g=>districts[g.color][3].length;
const dot=g=>'<i class="district-dot" style="--district:'+districts[g.color][2]+'"></i>';
const nHand=p=>Array.isArray(p.hand)?p.hand.length:p.hand;
const hidden=p=>p.bank===null;
const btn=(key,body,cls='')=>'<button type="button" class="'+cls+'" data-do="'+esc(key)+'">'+body+'</button>';
function denominations(ids,limit=Infinity){
  const counts=new Map();
  for(const id of ids)counts.set(cards[id].value,(counts.get(cards[id].value)||0)+1);
  const sorted=[...counts].sort((a,b)=>b[0]-a[0]);
  return sorted.slice(0,limit).map(([v,n])=>'<span class="note"><span role="img" aria-label="'+money(v)+'">'+banknoteMark(v,42)+'</span> ×'+n+'</span>').join('')+(sorted.length>limit?'<small>+'+(sorted.length-limit)+'</small>':'');
}
function balance(p){return hidden(p)?t('Private','保密'):money(total(p.bank));}
function playerStatus(s,p,online){
 if(s.phase==='won'&&s.winner===p.id)return t('Winner','获胜');
 if(s.phase==='play'&&s.pending?.reply===p.id)return t('Responding','待回应');
 if(s.phase==='play'&&s.turn===p.id)return t('Taking turn','行动中');
 if(!p.bot&&!online.has(p.id))return t('Offline','离线');
 return '';
}
function summary(s,p,showPeak=false){
 const stat=(name,label,value)=>{
   const body=icon(name,14)+'<small>'+label+'</small><b>'+value+'</b>';
   return !showPeak&&name==='bank'?btn('bank-'+p.id,body,'bank-stat'):'<span data-stat="'+name+'" title="'+esc(label)+'">'+body+'</span>';
 };
 return stat('bank',t('Bank','银行'),balance(p))+stat('cards',t('Hand','手牌'),nHand(p))+stat('flag',t('Sets','成套'),score(p,s.rules)+'/'+s.rules.goal)+(showPeak?stat('key',t('Top rent','最高租金'),money(Math.max(0,...p.sets.map(rent)))):'');
}
function shortcut(s,p,i,focus,online){
 const selected=p.id===focus.selected,status=playerStatus(s,p,online);
 return '<button class="rival-tab" type="button" aria-pressed="'+selected+'" data-do="watch-'+esc(p.id)+'"><span class="rival-identity"><i class="avatar a'+i+'">'+esc(Array.from(p.name)[0])+'</i><strong>'+esc(p.name)+'</strong>'+(status?'<em>'+status+'</em>':'')+'<span class="view-check" aria-hidden="true">'+(selected?'✓':'')+'</span></span><span class="rival-stats">'+summary(s,p,true)+'</span></button>';
}
function panel(role){
 return '<article class="estate-panel '+role+'" data-side="'+role+'"><div class="estate-topline"></div><div class="estate-stage"><canvas class="estate-canvas" aria-hidden="true"></canvas><div class="estate-placards"></div><div class="model-control"></div></div><div class="estate-inventory"></div></article>';
}
function placard(s,p,g){
 const size=groupSize(g),count=g.cards.length,value=rent(g),charge=collectingRent(s,p,g);
 const progress=count+'/'+size,done=full(g),name=groupName(p,g);
 const rate=charge?.rent.boost?' ×'+2**charge.rent.boost:'';
 const chargeText=charge?(charge.blocked?t('Vetoed','反制中'):t('Collecting','收租中'))+rate+' · Ⓜ'+charge.amount:'';
 const label=[p.name,name,progress+' '+t('deeds','张地契'),done?t('Complete set','已成套'):'',t('Rent ','租金 ')+'Ⓜ'+value,...g.build.map(title),chargeText].filter(Boolean).join(' · ');
 const hotel=g.build.some(id=>cards[id].type==='hotel');
 const building=g.build.length?(hotel?t('Hotel','酒店'):t('House','房屋')):'';
 const level=building?'<small class="plot-building" title="'+building+'">'+icon(hotel?'hotel':'house',13)+'<span>'+building+'</span></small>':done?icon('check',12):'';
 const rentNumber=charge?charge.amount:value;
 const status=charge?'<strong class="plot-charge">'+chargeText+'</strong>':'';
 return '<div class="plot-pin'+(done?' is-full':'')+(charge?' collecting':'')+'" style="--district:'+districts[g.color][2]+'" data-gid="'+g.gid+'"><i class="plot-line" aria-hidden="true"></i><button class="plot-label" type="button" data-do="group-'+g.gid+'" aria-haspopup="dialog" aria-label="'+esc(label)+'" title="'+esc(label)+'"><span class="plot-name"><span class="plot-full-name">'+esc(name)+'</span><span class="plot-glyph">'+landmarkMark(g.color,14)+'</span>'+level+'</span><span class="plot-data"><b>'+progress+'</b><span><i>'+t('Rent','租金')+' </i>Ⓜ'+rentNumber+'</span></span>'+status+'</button></div>';
}
function drawPanel(el,s,p,role,online){
 if(!p)return;
 if(el.dataset.player&&el.dataset.player!==p.id){
   el.classList.remove('switched');void el.offsetWidth;el.classList.add('switched');
 }
 el.dataset.player=p.id;
 const own=role==='own',status=playerStatus(s,p,online);
 replaceMarkup(el.querySelector('.estate-topline'),'<div class="district-title"><span class="district-label">'+icon(own?'user':'people',14)+t(...(own?['Your district','我的街区']:['Opponent district','对手街区']))+'</span><h2><span class="seat-plain-name">'+esc(p.name)+'</span><button type="button" class="seat-name" data-do="seat-'+esc(p.id)+'" aria-haspopup="dialog" aria-label="'+esc(p.name+' · '+t('Assets','资产明细'))+'"><span>'+esc(p.name)+'</span><i aria-hidden="true">›</i></button></h2></div><div class="district-actions">'+(status?'<span class="state-tag">'+status+'</span>':'')+btn('seat-'+p.id,t('Assets','资产明细'),'assets-link')+'</div>');
 const turn=(direction,symbol,label)=>'<button type="button" data-do="rotate-'+role+'-'+direction+'" aria-label="'+label+'" title="'+label+'">'+symbol+'</button>';
 replaceMarkup(el.querySelector('.model-control'),turn('left','↶',t('Rotate left','向左旋转'))+turn('right','↷',t('Rotate right','向右旋转')));
 const pins=el.querySelector('.estate-placards');
 const focused=pins.contains(document.activeElement)?document.activeElement.dataset.do:null;
 const groups=[...p.sets].sort(districtPriority);
 replaceMarkup(pins,groups.map(g=>placard(s,p,g)).join(''));
 if(focused&&!pins.contains(document.activeElement))pins.querySelector('[data-do="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
 const chips=groups.map(g=>btn('group-'+g.gid,dot(g)+groupName(p,g)+' <small>'+g.cards.length+'/'+groupSize(g)+'</small> <b>'+money(rent(g))+'</b>','deed-chip')).join('');
 replaceMarkup(el.querySelector('.estate-inventory'),'<div class="estate-stats">'+summary(s,p)+'</div><div class="district-holdings"><span>'+t('Rent','租金')+'</span>'+(chips||'<small>'+t('No deeds in play','尚未铺地契')+'</small>')+'</div>');
}
export function replaceMarkup(element,html){
 if(element._markup===html)return;
 element.innerHTML=html;
 element._markup=html;
}
export function updateTable(root,s,me,online,focus,reading=false,canReplay=false){
 if(!root.firstElementChild){
   root.innerHTML='<div class="estate-layout">'+panel('opponent')+'<nav class="watch-bar" id="rival-picker"></nav>'+panel('own')+'<section class="board-history"><div class="history-controls"><div class="history-heading"></div><div class="replay-slot"></div></div><ol class="history-recent" aria-live="polite" aria-relevant="text additions"></ol><div id="activity-review" class="history-review" hidden></div></section></div><div class="table-strip"><div class="table-reference"></div></div>';
 }
 const others=s.players.filter(p=>p.id!==me),selected=others.find(p=>p.id===focus.selected),own=s.players.find(p=>p.id===me);
 const boardHistory=root.querySelector('.board-history');
 boardHistory.classList.toggle('reading',reading);
 replaceMarkup(boardHistory.querySelector('.history-heading'),historyHeader(reading));
 replaceMarkup(boardHistory.querySelector('.replay-slot'),canReplay?'<button class="history-replay" data-do="replay" type="button" title="'+t('Replay last action','重播上一步动画')+'" aria-label="'+t('Replay last action','重播上一步动画')+'">'+icon('repeat',14)+'<span>'+t('Replay','重播')+'</span></button>':'');
 replaceMarkup(boardHistory.querySelector('.history-recent'),recentList(s,me));
 boardHistory.querySelector('.history-review').hidden=!reading;
 const nav=root.querySelector('.watch-bar');
 nav.setAttribute('aria-label',t('Choose an opponent to view','选择要查看的对手'));
 // Updating individual buttons keeps keyboard focus in the selector as the match changes.
 if(!nav.firstElementChild)nav.innerHTML='<div class="watch-heading"></div><div class="rival-list"></div>';
 replaceMarkup(nav.firstElementChild,'<strong>'+t('Opponents','对手席')+' <small>'+others.length+'</small></strong>'+(focus.manual?btn('follow',icon('repeat',14)+t('Resume auto-follow','恢复自动跟随'),'restore-follow'):'<span>'+icon('repeat',14)+t('Following play','自动跟随回合')+'</span>'));
 const list=nav.lastElementChild;
 const oldKey=list.contains(document.activeElement)?document.activeElement.closest('button')?.dataset.do:null;
 replaceMarkup(list,others.map(p=>shortcut(s,p,s.players.indexOf(p),focus,online)).join(''));
 if(oldKey&&!list.contains(document.activeElement))Array.from(list.children).find(b=>b.dataset.do===oldKey)?.focus({preventScroll:true});
 drawPanel(root.querySelector('[data-side="own"]'),s,own,'own',online);
 drawPanel(root.querySelector('[data-side="opponent"]'),s,selected,'opponent',online);
 const tool=(key,symbol,label,value='',short=label)=>btn(key,icon(symbol,17)+'<span class="tool-label">'+label+'</span><span class="tool-short" aria-hidden="true">'+short+'</span>'+(value!==''?'<b>'+value+'</b>':''),'table-tool');
 replaceMarkup(root.querySelector('.table-reference'),tool('deck','cards',t('Draw pile','摸牌堆'),s.deck,t('Deck','摸牌堆'))+tool('discardPile','repeat',t('Discard','弃牌区'),s.discard?.length??'—')+tool('counter','book',t('Card tracker','记牌器'),'',t('Tracker','记牌器'))+tool('rentGuide','blocks',t('Rent guide','建筑租金'))+tool('config','adjust',t('Rules','房规')));
}
const inspect=(id,label)=>'<button type="button" class="inspect-link" data-inspect="'+id+'" aria-haspopup="dialog">'+label+'</button>';
export function bankDetails(p){
 return hidden(p)?'<p class="private-note">'+t('Only this player can see their balance and bank cards.','仅该玩家可见余额和银行牌。')+'</p>':
 '<div class="bank-notes">'+denominations(p.bank)+'</div>'+(p.bank.length?'<ul class="bank-lines">'+p.bank.map(id=>'<li>'+typeBadge(id)+inspect(id,faceTitle(id))+'<b>'+money(cards[id].value)+'</b></li>').join('')+'</ul>':'<p>'+t('The bank is empty.','银行里还没有牌。')+'</p>');
}
export function districtDetail(s,p,g,me,focused=false){
   const base=districts[g.color][3][g.cards.length-1];
   const ordinary=g.cards.filter(id=>cards[id].type==='deed');
   const faces=g.cards.filter(id=>cards[id].type!=='deed'||id===ordinary[0]).map(id=>{
     const copies=id===ordinary[0]&&ordinary.length>1?' ×'+ordinary.length:'';
     return inspect(id,cardMark(id,19)+faceTitle(id)+copies);
   });
   const charge=focused&&collectingRent(s,p,g),payer=charge&&s.players.find(o=>o.id===charge.targets[0]);
   const invoice=payer?'<p class="district-invoice">'+esc(payer.name)+' · '+t('Rent requested','本次应付租金')+' <b>Ⓜ'+charge.rent.base+' × '+2**charge.rent.boost+' = Ⓜ'+charge.amount+'</b></p>':'';
   const ladder=focused?'<div class="district-ladder">'+districts[g.color][3].map((n,i)=>'<div'+(i+1===g.cards.length?' aria-current="step"':'')+'><span>'+(i+1)+t(i?' deeds':' deed',' 张地契')+'</span><b>Ⓜ'+n+'</b></div>').join('')+'</div>':'';
   return '<article class="estate-detail" data-group="'+g.gid+'" style="--district:'+districts[g.color][2]+'"><div class="estate-head"><h4>'+groupName(p,g)+'</h4><b>'+g.cards.length+'/'+groupSize(g)+(full(g)?' ✓':'')+'</b></div>'+
   '<div class="estate-rent"><strong>'+t('Rent','租金')+' '+money(rent(g))+'</strong><small>'+t('Base','基础')+' '+base+g.build.map(id=>' + '+(cards[id].type==='house'?houseRent:hotelRent)+' '+title(id)).join('')+'</small></div>'+ladder+invoice+
   (g.build.length?'<div class="built-lots">'+g.build.map(id=>inspect(id,models[cards[id].type]+title(id))).join('')+'</div>':'')+
   '<div class="deed-list">'+faces.join(' · ')+'</div>'+
   (p.id===me?g.cards.filter(id=>s.moves.some(m=>m[0]==='move'&&m[1]===id)).map(id=>'<button class="wild-move" data-card="'+id+'">'+icon('repeat',14)+t('Move','移动')+' '+faceTitle(id)+'</button>').join(''):'')+'</article>';
}
export function seatDetails(s,p,me,host,online){
 const deeds=[...p.sets].sort(districtPriority).map(g=>districtDetail(s,p,g,me)).join('');
 const sets=score(p,s.rules),built=p.sets.filter(full).length;
 const repeated=built>sets?'<p>'+t(built+' complete sets across '+sets+' building types. This room counts each type once.','共 '+built+' 套完整建筑，涵盖 '+sets+' 种。本桌每种建筑只算一套。')+'</p>':'';
 return '<p class="detail-summary">'+(p.bot?icon('bot',16)+' AI · '+difficultyName(p.difficulty)+'　':'')+icon('cards',16)+' '+t('Hand','手牌')+' '+nHand(p)+'　'+icon('flag',16)+' '+t('Sets','成套')+' '+sets+'/'+s.rules.goal+'</p>'+repeated+
 '<h3>'+t('Bank','银行')+' <em>'+(hidden(p)?t('Private','保密'):money(total(p.bank)))+'</em></h3>'+bankDetails(p)+
 '<h3>'+t('Property groups','地产组')+' <em>'+p.sets.length+'</em></h3>'+(deeds||'<p>'+t('No deeds on the table yet.','尚未放置地契。')+'</p>')+
 (host&&!p.bot&&!online.has(p.id)&&s.phase==='play'?btn('sub-'+p.id,icon('bot')+t('Let Milo cover this seat','请米洛代打'),'text-btn'):'');
}
export function pileDetails(s,kind){
 if(kind==='deck')return '<div class="pile-summary"><i class="pile-back"></i><strong>'+s.deck+'</strong><span>'+t('cards left to draw','张牌可摸')+'</span></div><p>'+t('When empty, the discard pile is shuffled back into the draw pile.','摸牌堆用尽时，把弃牌洗回摸牌堆。')+'</p><div class="pile-row"><span>'+t('Reshuffles this game','本局重洗次数')+'</span><b>'+(s.shuffles||0)+'</b></div>';
 const pile=s.discard||[];
 if(!Array.isArray(s.discard))return '<p>'+t('Refresh the host to enable the discard view.','请房主刷新以启用弃牌区。')+'</p>';
 return '<p>'+t('Newest first','最新弃牌在前')+' · '+pile.length+' '+t('cards','张')+'</p>'+(pile.length?'<ol class="discard-list">'+pile.slice().reverse().map((id,i)=>'<li>'+typeBadge(id)+inspect(id,faceTitle(id))+'<small>'+(i===0?t('Top','堆顶'):'')+'</small></li>').join('')+'</ol>':'<div class="empty">'+t('No discarded cards.','弃牌堆为空。')+'</div>');
}
export function counterDetails(s,filter){
 if(!Array.isArray(s.discard))return '<p>'+t('Refresh the host to enable the tracker for this game.','请房主刷新页面，启用本局记牌器。')+'</p>';
 const rows=trackerRows(s).filter(f=>filter==='all'||category(f.id)===filter);
 const filters=['all','action','rent','build','deed','wild','money'].map(k=>'<button type="button" class="'+(filter===k?'on':'')+'" aria-pressed="'+(filter===k)+'" data-do="filter-'+k+'">'+(k==='all'?t('All','全部'):typeLabel(k))+'</button>').join('');
 return '<p>'+t('Unlocated includes the draw pile, opponents’ hands and their private banks. Plays count visible plays and discards across reshuffles.','未知张数包括摸牌堆、他人手牌及其私有银行。出牌次数累计你可见的打出与弃牌，重洗后继续计数。')+'</p>'+
 (s.countFrom>1?'<p>'+t('Play counts start on turn ','出牌次数从回合 ')+s.countFrom+t(' in this saved game.',' 起记录。')+'</p>':'')+
 '<div class="tracker-filters">'+filters+'</div><table class="tracker"><thead><tr><th>'+t('Card face','牌面')+'</th><th>'+t('Total','总数')+'</th><th>'+t('Unlocated','未知')+'</th><th>'+t('Plays','出牌次')+'</th></tr></thead><tbody>'+
 rows.map(f=>'<tr><th>'+inspect(f.id,cardMark(f.id,18)+faceTitle(f.id))+'</th><td>'+f.total+'</td><td><b>'+f.unknown+'</b></td><td>'+f.played+'</td></tr>').join('')+'</tbody></table>';
}
export function rentGuide(angle){
 return '<div class="model-showcase">'+['house','hotel'].map((k,i)=>'<figure>'+piece(k,angle)+'<figcaption>'+t(...(i?['Hotel','酒店']:['House','房屋']))+' <b>+Ⓜ '+(i?4:3)+'</b></figcaption></figure>').join('')+'</div>'+
 '<div class="rotate-controls">'+btn('rotate-left','↶ '+t('Rotate left','向左旋转'),'secondary')+btn('rotate-right','↷ '+t('Rotate right','向右旋转'),'secondary')+'</div>'+
 '<p>'+t('Build a house on a complete street, then add a hotel. Both bonuses count. ','完整街区先建房屋，再建酒店。两项加成可叠加。')+buildingRestriction(lang)+'</p>'+
 '<table class="tracker rent-table"><thead><tr><th>'+t('Landmark','地标')+'</th><th>'+t('Base rent by number of deeds','按地契张数的基础租金')+'</th></tr></thead><tbody>'+
 Object.keys(districts).map(color=>'<tr><th>'+dot({color})+dName(color)+'</th><td>'+districts[color][3].join(' / ')+'</td></tr>').join('')+'</tbody></table>';
}
