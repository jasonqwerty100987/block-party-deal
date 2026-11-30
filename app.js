import {Table,loadScript} from './net.js';
import {TableAudio,tableTension} from './audio.js';
import {districts,cards,assets,matchMove,score,category,defaults,limits,costs,bankTypes,rulesFrom,botDifficulties} from './game.js';
import {brand,icon,esc,lang,t,switchLang,showcase,title,verb,dName,miniCard,typeBadge,faceTitle,rentScale,types,difficultyName} from './ui.js';

import {replaceMarkup,updateTable,districtDetail,seatDetails,bankDetails,pileDetails,counterDetails,rentGuide} from './table.js';

import {motionMode,reducedMotion,setMotionMode} from './motion.js';
import {captureFlightOrigins,animateEvents,latestEffects} from './turn-fx.js';
import {renderOptions,rentPlayHint,paymentMarkup,reactionPreview,responseOptions,receiptDetails,capturePicks,animatePicks,tuckPick} from './choices.js';
import {cardMoves,responsePrompt,responseStep,suggestedPayment,pickDraft} from './choice-model.js';
import {historyPanel,renderHistory} from './history-panel.js';
import {draftState,markDraft} from './board-draft.js';
import {victoryMarkup} from './victory.js';
import {followOpponent} from './opponent.js';
import {cardMark} from './card-marks.js';
import {faceEffect,effectNote} from './card-text.js';

const $=s=>document.querySelector(s), top=$('#top'),app=$('#app'),foot=$('#footer'),sheet=$('#sheet');
const invite=new URL(location.href).searchParams.get('room')||'';
let tab=invite?'join':'host',name=localStorage.getItem('bp-name')||'',code=invite.replace(/\D/g,'').slice(0,6);
let localRules=rulesFrom(),roomAI=null,game=null,working=false,modal=null,err='',timer,qrPromise,copyValue='';
let cameras={},opponentFocus={},focusBeforeFallback=null;
let victoryMatch=null,frameRev=null,frameMatch=null,dealOnEntry=false,reading=null,interrupted=null,parkedDraft=null;
const mixer=new TableAudio(localStorage);
let audioFrame=null,promptedStep=null;
const btn=(id,body,cls='',extra='')=>'<button type="button" data-do="'+id+'" class="'+cls+'" '+extra+'>'+body+'</button>';
const smallButton=(id,symbol,label)=>btn(id,icon(symbol), 'icon-btn','aria-label="'+esc(label)+'" title="'+esc(label)+'"');
const conf=(heading,body,ok,run)=>open({kind:'confirm',heading,body,ok,run});
const you=()=>game?.snapshot?.players.find(p=>p.id===game.id);
const pName=id=>game?.snapshot?.players.find(p=>p.id===id)?.name||'';
const state=()=>game?.snapshot;
const inviteUrl=()=>{const u=new URL(window.BLOCK_PARTY_INVITE||location.href);u.search='';u.hash='';u.searchParams.set('room',game.code);return u.href;};
// Unlock Web Audio on the first real interaction, including on a restored seat.
function unlockAudio(e){if(e.isTrusted&&(!mixer.ctx||mixer.playing&&mixer.ctx.state!=='running'))mixer.unlock();}
document.addEventListener('click',unlockAudio,true);
document.addEventListener('keydown',unlockAudio,true);
document.addEventListener('visibilitychange',()=>mixer.setVisible(!document.hidden));
window.addEventListener('pagehide',()=>mixer.setVisible(false));
window.addEventListener('pageshow',()=>mixer.setVisible(!document.hidden));
mixer.setVisible(!document.hidden);

function observeAudio(s,needsPrompt){
 const prev=audioFrame,match=s.activity?.match??0,live=!game.lost;
 audioFrame={match,rev:s.rev,round:s.round,phase:s.phase,turn:s.turn,live};
 mixer.scene(live&&s.phase!=='won',tableTension(s));
 if(!live||s.phase==='lobby')return;
 const opening=(!prev?dealOnEntry:prev.live&&(prev.phase==='lobby'||prev.match!==match))&&s.phase==='play'&&s.round===1&&s.activity?.count===0;
 const next=prev?.live&&prev.match===match&&s.rev===prev.rev+1;
 if(!opening&&!next)return;
 const row=s.activity?.recent?.at(-1);
 const events=opening?openingDeal(s):(s.events?.length||row?.id===s.rev)?latestEffects(s):[];
 if(next&&row?.id===s.rev&&(row.kind==='pass'||row.kind==='end'&&!events.length))events.unshift(row);
 mixer.cue(events,{prompt:!!needsPrompt,turn:s.phase==='play'&&s.turn===game.id&&(opening||prev.round!==s.round||prev.turn!==s.turn),
   win:next&&s.phase==='won'&&prev.phase!=='won'?(s.winner===game.id?'won':'lost'):null});
}
const errors={
 network:['Connection failed. Check your network and try again.','连接失败，请检查网络后重试。'],'peer-unavailable':['Room not found. Check the code and ask the host to keep the table open.','没找到房间，请核对房间号，并确认房主仍在线。'],
 'unavailable-id':['This room is already open in another tab.','该房间已在另一个标签页打开。'],started:['This game has already started.','牌局已开始，无法加入。'],
 full:['All five seats are taken.','五个座位都有人了。'],invalid:['This choice is unavailable.','当前无法这样操作。'],removed:['The host removed your seat.','房主已移除你的座位。'],
 closed:['The host closed the room.','房主已解散房间。'],stale:['The table changed. Please choose again.','桌面已更新，请重新选择。'],signal:['Lobby connection interrupted. Reconnecting…','房间服务暂时断开，正在重连…']};
const message=k=>t(...(errors[k]||errors.network));
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('show'),3500);}
function notice(k){if(game?.closed){game=null;close();render();}toast(message(k));}
function header(){document.documentElement.lang=lang==='zh'?'zh-CN':'en';top.innerHTML='<div class="wrap top-row"><div class="brand">'+brand+'</div><div class="nav">'+btn('help',icon('book')+'<span>'+t('How to play','玩法指南')+'</span>','nav-btn')+smallButton('sound',mixer.audible?'sound':'mute',t('Sound settings','声音设置'))+btn('lang',icon('globe',17)+' '+t('中文','English'),'lang-btn')+'</div></div>';}
function winRule(r){
 return r.repeatSets===false?t('Complete '+r.goal+' different building types on your turn to win.','在自己的回合集齐 '+r.goal+' 种不同建筑的完整套组即获胜。'):t('Complete '+r.goal+' sets on your turn. Repeated buildings count.','在自己的回合集齐 '+r.goal+' 套即获胜，同种建筑可重复计套。');
}
const refSteps=()=>[
 ['cards','mint',t('Draw your hand','抽取手牌'),t('Start each turn by drawing cards.','每回合开始时，自动补充手牌。')],
 ['bank','sun',t('Make your moves','经营街区'),t('Play deeds, bank cash, or collect rent.','铺地契、存现金，也可以收租。')],
 ['blocks','clay',t('Complete your sets','集齐地产'),winRule(state()?.rules||localRules)]
];
function home(){
 const join=tab==='join',saved=Table.saved(),resume=saved&&(!invite||saved.code===invite);
 const rulesButton=btn('config',icon('adjust',16)+t('Rules','房规')+'<span>'+t(...(JSON.stringify(localRules)===JSON.stringify(defaults)?['Default','默认']:['Custom','自定义']))+'</span>','setup-option');
 const aiButton=btn('room-ai',icon('bot',17)+t('AI seat','AI 对手')+'<span>'+(roomAI?difficultyName(roomAI):t('None','无'))+'</span>','setup-option','aria-haspopup="dialog"');
 const roomOptions='<div class="room-options">'+rulesButton+aiButton+'</div>';
 return '<section class="hero"><div class="felt-lines"></div><div class="hero-left"><div class="overline"><i></i>'+t('THE PROPERTY CARD GAME','地产交易卡牌游戏')+'<i></i></div><h1 lang="en">Block Party<span>.</span></h1><p class="hero-sub">'+t('Build a block. Collect the rent.','收集地契，把整条街收入囊中。')+'</p>'+showcase()+'<div class="game-meta"><span>'+icon('people',17)+t('2–5 players','2–5 人')+'</span><b>◆</b><span>'+icon('clock',16)+t('15–25 min','15–25 分钟')+'</span></div></div><section class="desk"><div class="desk-head"><span class="eyebrow"><i></i>'+t('GAME LOBBY','游戏大厅')+'</span><h2>'+t('Take a seat.','入座开局')+'</h2><p>'+t('Open a table or join your friends.','开一桌新局，或加入朋友的房间。')+'</p></div><div class="tabs" role="group">'+btn('host',icon('plus',16)+t('Create','创建房间'),join?'':'selected','aria-pressed="'+!join+'"')+btn('join',icon('key',16)+t('Join','加入房间'),join?'selected':'','aria-pressed="'+join+'"')+'</div><form id="entry"><label for="nick">'+t('Player name','玩家昵称')+'</label><div class="input-wrap">'+icon('user',18)+'<input id="nick" name="nickname" autocomplete="nickname" required maxlength="20" placeholder="'+t('Your name at the table','你在牌桌上的名字')+'" value="'+esc(name)+'"></div>'+(join?'<label for="code">'+t('Six-digit room code','六位房间号')+'</label><div class="input-wrap">'+icon('key',18)+'<input id="code" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6" placeholder="000000" value="'+esc(code)+'"></div>':roomOptions)+(err?'<p class="err" role="alert">'+esc(err)+'</p>':'')+'<button class="primary full-width" '+(working?'disabled':'')+'>'+icon(join?'key':'plus',19)+(working?t('Connecting…','连接中…'):join?t('Join room','加入房间'):t('Create room','创建房间'))+'</button></form><div class="divider"><span>'+t('or','或')+'</span></div>'+btn('practice',icon('bot',18)+t('Quick 1v1','快速 1V1'),'practice quick-duel',working?'disabled':'')+(resume?btn('resume',icon('repeat',16)+t('Resume previous table','恢复上次牌局'),'text-btn'): '')+'</section></section><section class="quick"><h2>'+t('At a glance','玩法速览')+'</h2><div class="step-grid">'+refSteps().map(([ico,cl,h,b])=>'<article><span class="step-icon '+cl+'">'+icon(ico,25)+'</span><div><h3>'+h+'</h3><p>'+b+'</p></div></article>').join('')+'</div></section>';
}
async function enter(mode,restore){
 if(working)return;
 if(mode!=='solo'&&!restore&&!$('#entry').reportValidity())return;
 if(!restore&&mode!=='solo'&&!name.trim()){err=t('Enter a name to take a seat.','请输入昵称再入座。');render();$('#nick').focus();return;}
 const prev=Table.saved();
 if(!restore&&prev){conf(t('Start a new session?','开始新的牌局？'),t('This replaces the saved seat in this tab.','本标签页保存的上次座位会被替换。'),t('Continue','继续'),()=>launch(mode));return;}
 await launch(mode,restore);
}
async function launch(mode,restore,difficulty){
 working=true;err='';const n=restore?.name||name.trim()||t('You','你');if(name.trim())localStorage.setItem('bp-name',name.trim());
 audioFrame=null;promptedStep=null;dealOnEntry=!restore;
 const table=new Table(()=>{
   if(game!==table)return;
   const s=state(),step=responseStep(s),prompt=responsePrompt(s,you());
   if((modal?.kind==='endTurn'&&modal.rev!==s.rev)||(modal?.step!=null&&modal.step!==step))close();
   if(!prompt||game.lost)promptedStep=null;
   const needsPrompt=prompt&&!game.busy&&!game.lost&&promptedStep!==step;
   observeAudio(s,needsPrompt);render();
   if(needsPrompt){
     promptedStep=step;
     if(modal?.kind!=='reaction'&&modal?.kind!=='payment'){
       if(parkedDraft||modal?.kind==='card'&&['hand','wild'].includes(modal.source))interrupted={match:s.activity?.match,card:parkedDraft||modal};
       parkedDraft=null;
       if(prompt==='payment')openPayment();else open({kind:'reaction'});
       sheet.querySelector('h2')?.focus({preventScroll:true});
     }
   }else if(interrupted&&!s.pending&&!game.lost&&!game.busy){
     const saved=interrupted;interrupted=null;
     const m=saved.card,owner=you(),valid=m.source==='hand'?owner?.hand.includes(m.id):owner?.sets.some(g=>g.cards.includes(m.id));
     if(s.phase==='play'&&saved.match===s.activity?.match&&!modal){
       if(valid)open(m);else toast(t('The card changed hands. Review the updated table.','这张牌的归属已改变，请查看更新后的牌桌。'));
     }
   }
 },notice);
 game=table;render();
 try{await table.open({mode:restore?.mode||mode,name:n,code:restore?.code||(mode==='join'?code:undefined),rules:localRules,restore,difficulty:mode==='host'?roomAI:difficulty});}
 catch(e){table.shutdown(false,false);game=null;err=message(e.message);}
 finally{working=false;render();}
}
function lobby(s){
 const h=game.host,ready=s.players.length>=2&&s.players.every(p=>p.bot||game.online.has(p.id));
 const people=s.players.map(p=>{
   const status=p.bot?'AI · '+difficultyName(p.difficulty):p.id===s.host?t('Host','房主'):game.online.has(p.id)?t('Ready','已就绪'):t('Offline','离线');
   const remove=h&&p.id!==s.host?smallButton('remove-'+p.id,'close',t('Remove ','移除 ')+p.name):'';
   return '<div class="person"><i class="avatar">'+(p.bot?icon('bot',16):esc(Array.from(p.name)[0]))+'</i><b>'+esc(p.name)+'</b><small>'+status+'</small>'+remove+'</div>';
 }).join('');
 const addAI=h?btn('add-ai',icon('plus',14)+t('Add AI','添加 AI'),'lobby-add-ai','aria-haspopup="dialog"'+(s.players.length>=5?' disabled':'')):'';
 return '<div class="lobby-grid"><section class="paper lobby-invite"><div class="lobby-caption"><h1>'+t('The waiting room','等待入座')+'</h1>'+btn('leave',icon('exit',15)+t('Leave','离开'),'text-btn')+'</div><div class="invite-number"><span>'+t('Room code','房间号')+'</span><strong class="room-code">'+esc(game.code)+'</strong></div><div class="actions">'+btn('copy',icon('copy',16)+t('Copy link','复制邀请链接'),'primary')+btn('qr',icon('qr',16)+t('QR code','二维码'),'secondary')+'</div><p>'+t('Share the code or QR with friends. Keep the host tab open while playing.','把房间号或二维码发给朋友，游戏期间请房主保持页面在线。')+'</p>'+btn('config',icon('adjust',16)+t('Room rules','房间规则'),'text-btn')+'</section><section class="paper lobby-players"><div class="section-line"><h2>'+t('Players','已入座')+'</h2><span class="lobby-count">'+s.players.length+' / 5</span>'+addAI+'</div>'+people+(h?btn('start',icon('cards',16)+t('Deal the cards','发牌开局'),'primary full-width',ready?'':'disabled'):'')+(!ready||!h?'<small class="lobby-status">'+(h?t('Invite friends or add AI. All human players must be online to start.','可邀请朋友或添加 AI。至少两席、真人全部在线即可发牌。'):t('Waiting for the host to start.','等待房主开始。'))+'</small>':'')+'</section></div>';
}
function turnHeader(s){
 const me=you(),won=s.phase==='won',q=s.pending,my=s.turn===me.id;
 const who=q?q.reply:s.turn,actNow=who===me.id&&!game.lost&&!game.busy;
 const showTitle=won?(s.winner===me.id?t('You won!','你赢了！'):esc(pName(s.winner))+t(' wins!',' 获胜！')):q?(q.reply===me.id?(q.counter?t('Respond to veto','回应拒绝牌'):q.effect==='charge'?t('Payment due','轮到你付款')+' Ⓜ'+q.amount:t('Review trade','回应交易')):t('Waiting for ','等待 ')+esc(pName(q.reply))):my?t('Your turn','你的回合'):esc(pName(s.turn))+t('’s turn','的回合');
 const pips='<span class="action-pips" aria-hidden="true">'+Array.from({length:Math.min(s.rules.actions,10)},(_,i)=>'<i'+(i<s.left?' class="on"':'')+'></i>').join('')+'</span>';
 const primary=q&&s.moves[0]?.[0]==='pay'&&actNow?
   btn('response-0',assets(me).length?t('Pay ','付款 ')+'Ⓜ '+q.amount:t('No assets · pass','无资产 · 跳过'),'gold','data-command="[&quot;pay&quot;]"'):'';
 const response=q?(primary+(primary&&s.moves.length===1?'':btn('react',primary?t('Options','其他回应'):actNow?t('Respond','选择回应'):t('View request','查看要求'),primary||!actNow?'secondary':'gold'))):'';
 const rematch=won&&game.host?btn('start',icon('repeat',16)+t('Play again','再来一局'),'gold',s.players.every(p=>p.bot||game.online.has(p.id))?'':'disabled'):'';
 const controls=won?btn('victory',icon('trophy',16)+t('Results','战报'),'result-link')+rematch:q?response:!won&&my&&!s.ending?btn('end',icon('flag',16)+t('End turn','结束回合'),'gold',!actNow?'disabled':''):'';
 const note=game.lost?t('Reconnecting…','正在重连…'):won?t('Complete sets ','已成套 ')+score(s.players.find(p=>p.id===s.winner),s.rules)+'/'+s.rules.goal:q?pendingText(q):s.ending?t('Discard to ','请弃至 ')+s.rules.hand+t(' cards',' 张手牌')+(my?' · '+t('Discard ','还需弃 ')+(me.hand.length-s.rules.hand)+t(' more',' 张'):''):pips+t('Actions left','剩余行动')+' <b>'+s.left+' / '+s.rules.actions+'</b>';
 return '<div class="board-top '+(won?'victory':'')+'"><div class="turn-id"><span class="eyebrow light">'+(game.solo?'1V1 · '+difficultyName(s.players.find(p=>p.bot)?.difficulty):t('ROOM ','房间 ')+game.code)+' · '+t('TURN ','回合 ')+s.round+'</span><h1>'+showTitle+'</h1></div><p class="turn-note" data-disconnected="'+(game.lost?'true':'false')+'" role="status">'+note+'</p><div class="actions">'+controls+smallButton('tools','dots',t('Table menu','牌桌菜单'))+'</div></div>';
}
function renderHand(s,me){
 const hand=app.querySelector('.hand'),isMyTurn=s.turn===me.id;
 const hint=s.ending&&isMyTurn?t('Choose a card to discard','选择要弃掉的牌'):t('Select a card','点牌查看');
 replaceMarkup(app.querySelector('.hand-zone .section-line'),'<h2>'+t('Your hand','我的手牌')+' <small>'+me.hand.length+'</small></h2><div class="hand-controls">'+(parkedDraft?btn('resume-card',t('Resume card','继续选牌'),'resume-card'):'<span>'+hint+'</span>')+btn('hand-prev','‹','page-hand','aria-label="'+t('Previous cards','上一组手牌')+'"')+btn('hand-next','›','page-hand','aria-label="'+t('Next cards','下一组手牌')+'"')+'</div>');
 if(!me.hand.length){replaceMarkup(hand,'<p class="muted">'+t('Your hand is empty.','你的手牌为空。')+'</p>');return;}
 hand._markup=null;
 const ids=new Set(me.hand);
 const allowed=new Set(s.moves.map(m=>m[1])),boosts=new Map();
 for(const m of s.moves){if(m[0]==='rent'&&m[4]>0)boosts.set(m[1],Math.max(boosts.get(m[1])||0,m[4]));}
 const maxBoost=Math.max(0,...boosts.values());
 if(maxBoost)for(const id of me.hand)if(cards[id].type==='double')allowed.add(id);
 for(const node of Array.from(hand.children))if(!node.hasAttribute('data-card')||!ids.has(Number(node.dataset.card))||hand.dataset.lang!==lang)node.remove();
 hand.dataset.lang=lang;
 const existing=new Map(Array.from(hand.children,node=>[Number(node.dataset.card),node]));
 for(const [index,id] of me.hand.entries()){
   let node=existing.get(id);
   if(!node){
     const template=document.createElement('template');template.innerHTML=miniCard(id);
     node=template.content.firstElementChild;
   }
   if(hand.children[index]!==node)hand.insertBefore(node,hand.children[index]||null);
   const boost=cards[id].type==='double'?maxBoost:boosts.get(id);
   let hint=node.querySelector('.combo-hint');
   if(boost){if(!hint){hint=document.createElement('em');hint.className='combo-hint';node.querySelector('.hc-top>span').append(hint);}
     hint.textContent='×'+2**boost;hint.title=t('Available rent multiplier','当前可用的收租倍数');
   }else hint?.remove();
   node.setAttribute('aria-expanded',String(modal?.kind==='card'&&modal.source==='hand'&&modal.id===id));
   node.classList.toggle('playable',allowed.has(id)&&!game.busy&&!game.lost);
 }
}
const bookmarkKey='blockparty.history.v1';
function reviewFrom(bookmark){
 const table=game;
 return historyPanel(table,()=>{if(game===table&&reading?.match===(state()?.activity?.match??0))renderPlay(state());},bookmark);
}
window.addEventListener('pagehide',()=>{
 try{
   const list=app.querySelector('.review-scroll');
   if(!reading||!list){sessionStorage.removeItem(bookmarkKey);return;}
   const {match,count,anchor,rows,legacy,more,firstLoaded}=reading;
   sessionStorage.setItem(bookmarkKey,JSON.stringify({seat:game.id,code:game.code,match,count,anchor,rows,legacy,more,firstLoaded,top:list.scrollTop,open:[...list.querySelectorAll('details[open]')].map(el=>el.dataset.historyId)}));
 }catch{}
});
function showHistory(){
 reading=reviewFrom();
 renderPlay(state());
 app.querySelector('.review-scroll')?.focus({preventScroll:true});
 if(reading.more)reading.load();
}
function openingDeal(s){
 const count=you()?.hand.length;
 return s.activity?.count===0&&s.round===1&&count?[{kind:'turnDraw',player:game.id,received:Math.min(count,3)}]:[];
}
function replayLast(){
 const s=state();if(!s||s.phase==='lobby')return;
 const last=latestEffects(s),events=last.length?last:openingDeal(s);
 if(!events.length)return;
 if(reducedMotion()){open({kind:'motion',replay:true});return;}
 mixer.cue(events);
 const plans=captureFlightOrigins(app,cameras,game.id,events,s);
 for(const camera of Object.values(cameras))camera.replay(events);
 animateEvents(app,cameras,game.id,events,plans,true).catch(()=>{});
}
function renderPlay(s){
 if(!app.querySelector('.turn-area')){
   if(!reducedMotion())import('./card-fx.js').catch(()=>{});
   app.innerHTML='<div class="turn-area" id="turn-area"></div><section class="table-felt"></section><section class="hand-zone" id="my-hand" tabindex="-1"><div class="section-line"></div><div class="hand"></div></section><div class="action-layer" aria-hidden="true"></div>';
 }
 replaceMarkup(app.querySelector('.turn-area'),turnHeader(s));
 const table=app.querySelector('.table-felt');
 const match=s.activity?.match??0;
 const deal=frameMatch!==match&&(dealOnEntry||frameMatch!==null)?openingDeal(s):[];
 dealOnEntry=false;
 let bookmark=null;
 if(frameMatch!==match){
   reading=null;opponentFocus={};frameRev=null;interrupted=null;parkedDraft=null;
   try{
     const b=JSON.parse(sessionStorage.getItem(bookmarkKey));sessionStorage.removeItem(bookmarkKey);
     if(b?.match===match&&b.code===game.code&&b.seat===game.id&&Array.isArray(b.rows)&&Array.isArray(b.legacy)){
       reading=reviewFrom(b);bookmark=b;
     }
   }catch{}
 }
 frameMatch=match;
 const latest=latestEffects(s);
 const events=deal.length?deal:frameRev!==null&&s.rev===frameRev+1&&!game.lost&&s.events?.length?latest:[];
 frameRev=game.lost?null:s.rev;
 const origins=captureFlightOrigins(app,cameras,game.id,events,s);
 if(parkedDraft&&!s.pending&&!cardMoves(s,parkedDraft.id).length)parkedDraft=null;
 const draft=s.pending?null:draftState(s,you(),parkedDraft);
 const next=followOpponent(s,game.id,opponentFocus);
 if((opponentFocus.manual||reading||['card','seat','bank','group'].includes(modal?.kind))&&s.players.some(p=>p.id===opponentFocus.selected)){
   next.selected=opponentFocus.selected;next.manual=!!opponentFocus.manual;
 }
 opponentFocus=next;
 const q=s.pending,responding=q?.reply===game.id?(q.from===game.id?q.targets[0]:q.from):null;
 const displayed={...next,selected:responding||draft?.target||next.selected};
 updateTable(table,s,game.id,game.online,displayed,!!reading,!!(latest.length||openingDeal(s).length));
 markDraft(table,draft,s);
 if(reading){
   renderHistory(table.querySelector('.history-review'),reading,s,game.id);
   if(bookmark){
     const list=table.querySelector('.review-scroll');
     for(const id of bookmark.open||[])if(/^\d+$/.test(id))list.querySelector('[data-history-id="'+id+'"]')?.setAttribute('open','');
     list.scrollTop=bookmark.top||0;
     if(reading.more&&!reading.firstLoaded)queueMicrotask(()=>reading?.load());
   }
 }
 for(const canvas of table.querySelectorAll('canvas')){
   const panel=canvas.closest('.estate-panel'),role=panel.dataset.side;
   if(events.length&&!cameras[role])canvas._pendingMotion={rev:s.rev,events};
   if(!canvas.dataset.loading){
     canvas.dataset.loading='true';
     import('./scene.js').then(({tabletopCamera})=>{
       if(!canvas.isConnected)return;
       if(!canvas.getContext('2d')){canvas.parentElement.hidden=true;return;}
       const camera=tabletopCamera(canvas,doIt,role);
       cameras[role]=camera;const now=state();camera.update(now,panel.dataset.player,canvas._pendingMotion?.rev===now.rev?canvas._pendingMotion.events:[]);delete canvas._pendingMotion;
     }).catch(()=>{if(canvas.isConnected)canvas.parentElement.hidden=true;});
   }else cameras[role]?.update(s,panel.dataset.player,events);
 }
 renderHand(s,you());
 const receipt=s.receipts?.at(-1);
 if(events.length&&receipt?.rev===s.rev){
   const incoming=game.id===receipt.to?receipt.received:receipt.returned;
   if(incoming.length)toast(t('Received from ','收到 ')+pName(game.id===receipt.to?receipt.from:receipt.to)+' · '+faceTitle(incoming[0][0])+(incoming.length>1?' +'+(incoming.length-1):''));
 }
 if(events.length)animateEvents(app,cameras,game.id,events,origins).catch(()=>{});
 const hand=app.querySelector('.hand');
 if(!hand.onkeydown){
   const updatePager=()=>{const left=app.querySelector('[data-do="hand-prev"]'),right=app.querySelector('[data-do="hand-next"]');if(!left||!right)return;left.disabled=hand.scrollLeft<2;right.disabled=hand.scrollWidth-hand.clientWidth-hand.scrollLeft<2;};
   hand.onscroll=updatePager;
   hand.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;const node=e.key==='ArrowLeft'?e.target.previousElementSibling:e.target.nextElementSibling;if(node?.matches('.hand-card')){e.preventDefault();node.focus();}};
   hand._pager=new ResizeObserver(updatePager);hand._pager.observe(hand);
 }
 hand.onscroll();
}

function pendingText(q){
 const from=esc(pName(q.from)),target=esc(pName(q.targets[0]));
 if(q.counter)return t('Veto played. ','已打出拒绝牌。')+esc(pName(q.reply))+t(' can counter or accept.',' 可以反制或接受。');
 if(q.effect==='charge'){
   const count=q.totalTargets??q.targets.length,next=q.targets[1];
   return from+t(' requests Ⓜ ',' 向 ')+(lang==='zh'?target+' 收取 Ⓜ '+q.amount:q.amount+' from '+target)+(count>1?' · '+(count-q.targets.length+1)+'/'+count+(next?' · '+t('Next ','下一位 ')+esc(pName(next)):''):'');
 }
 return from+' · '+verb(q.effect)+' · '+target+' · '+(q.effect==='breaker'?dName(state().players.find(p=>p.id===q.targets[0]).sets.find(g=>g.gid===q.target).color):title(q.target))+(q.effect==='swap'?' ⇄ '+title(q.offer):'');
}
function render(){
 header();const s=state();document.body.classList.toggle('at-table',!!s&&s.phase!=='lobby');app.className='wrap '+(s?'in-room':'');
 if(s&&s.phase!=='lobby')renderPlay(s);
 else{mixer.scene(!game?.lost);reading=null;interrupted=null;parkedDraft=null;frameRev=null;frameMatch=null;app.querySelector('.hand')?._pager?.disconnect();for(const camera of Object.values(cameras))camera.dispose();cameras={};opponentFocus={};app.innerHTML=s?lobby(s):home();}
 foot.innerHTML=s?'':'<div class="wrap footer-row"><span>'+icon('cards',17)+' Block Party <b>◆</b> '+t('Property Card Club','地产卡牌俱乐部')+'</span><span>'+t('A table for friends','朋友们的牌桌')+'</span></div>';
 if(s?.phase==='won'){
   const match=s.activity?.match??0;
   if(victoryMatch!==match){
     victoryMatch=match;parkedDraft=null;interrupted=null;
     open({kind:'victory'});return;
   }
 }else{
   victoryMatch=null;
   if(modal?.kind==='victory')close();
 }
 if(modal)drawModal();
}
const ruleLabels={draw:['Draw per turn','每回合抽牌'],empty:['Draw with empty hand','空手时抽牌'],start:['Opening hand','起手张数'],hand:['Hand limit','回合末手牌上限'],actions:['Actions per turn','每回合行动数'],goal:['Sets to win','获胜所需套数'],bank:['Bank a card','存入银行'],place:['Lay a deed','放置地契'],action:['Action cards','行动牌'],rent:['Rent cards','租金牌'],build:['Buildings','建筑牌'],move:['Change a deed’s color','更换地契色组'],money:['Money','现金牌'],deed:['Deeds','普通地契'],wild:['Flexible deeds','换色地契']};
function soundSettings(){
 const music=t('Background music','背景音乐'),effects=t('Card & action sounds','卡牌与行动音效');
 const controls=[['music',music],['effects',effects]].map(([key,label])=>{
   const value=Math.round(mixer[key]*100);
   return '<div class="mix-channel"><label for="mix-'+key+'">'+label+'</label><output for="mix-'+key+'">'+value+'%</output><input id="mix-'+key+'" data-volume="'+key+'" type="range" min="0" max="100" value="'+value+'" aria-valuetext="'+value+'%"'+(mixer.muted?' disabled':'')+'></div>';
 }).join('');
 const musicSwitch=btn('audio-music',icon(mixer.musicEnabled?'sound':'mute',16)+(mixer.musicEnabled?t('Music on','音乐已开启'):t('Music off','音乐已关闭')),'secondary','aria-pressed="'+mixer.musicEnabled+'" '+(mixer.muted?'disabled':''));
 return '<div class="mix-panel"><div class="mix-master">'+btn('audio-mute',icon(mixer.muted?'mute':'sound',19)+t('Mute all','全部静音'),'secondary','aria-pressed="'+mixer.muted+'"')+musicSwitch+'</div>'+controls+'<p>'+t('The arrangement builds as sets fill up and rivals demand rent or challenge a deal.','成套在即、有人催租或出牌反制时，配乐的节奏层次会逐渐丰富。')+'</p></div>';
}
function motionSettings(){
 const description=reducedMotion()?t('Reduced motion is active on this device.','这台设备当前使用精简动效。'):t('Full animation is active on this device.','这台设备当前使用完整动画。');
 return '<fieldset class="motion-choices"><legend>'+t('Table animation','牌桌动效')+'</legend><div>'+[
   ['system',t('Use device setting','跟随系统')],['full',t('Full animation','完整动画')],['reduced',t('Reduced motion','精简动效')]
 ].map(([k,label])=>btn('motion-'+k,label,'','aria-pressed="'+(motionMode()===k)+'"')).join('')+'</div><p>'+description+'</p></fieldset>';
}
function openPayment(){
 const all=assets(you()),allOwed=all.reduce((sum,id)=>sum+cards[id].value,0)<=state().pending.amount;
 open({kind:'payment',ids:allOwed?all:[]});
}
function markHand(m){
 const next=m?.kind==='card'&&m.source==='hand'?app.querySelector('.hand [data-card="'+m.id+'"]'):null;
 const previous=app.querySelector('.hand-card[aria-expanded="true"]');
 if(previous===next)return;
 previous?.setAttribute('aria-expanded','false');next?.setAttribute('aria-expanded','true');
 if(reducedMotion())return;
 const lifted='translateY(-4px) rotate(-1deg)';
 previous?.animate?.([{transform:lifted},{transform:'none'}],{duration:180,easing:'ease-out'});
 next?.animate?.([{transform:'none'},{transform:lifted}],{duration:180,easing:'ease-out'});
}
function open(m){
 markHand(m);
 if(m.kind==='reaction'||m.kind==='payment')m.step=responseStep(state());
 modal=m;drawModal();
 if(modal!==m)return;
 if(!sheet.open){
   if(typeof sheet.showModal==='function'){
     try{sheet.showModal();}catch{/* Some embedded browsers can only show an in-page dialog. */}
   }
   if(!sheet.open){
     focusBeforeFallback=document.activeElement;
     sheet.setAttribute('open','');sheet.setAttribute('aria-modal','true');
     document.body.classList.add('fallback-modal');
     for(const area of [top,app,foot])area.inert=true;
     sheet.querySelector('button')?.focus();
   }
 }
 sheet.scrollTop=0;
 if(m.kind==='difficulty')sheet.querySelector('.duel-option')?.focus({preventScroll:true});
 if(m.kind==='card'||m.kind==='victory')sheet.querySelector('#sheet-title')?.focus({preventScroll:true});
}
function dismiss(){
 if(modal?.kind==='card'&&modal.parent){const {parent,id}=modal;open(parent);sheet.querySelector('[data-card="'+id+'"],[data-inspect="'+id+'"]')?.focus({preventScroll:true});return;}
 const origin=modal?.kind==='card'&&modal.source==='hand'?app.querySelector('.hand [data-card="'+modal.id+'"]'):null;
 const result=modal?.kind==='victory';
 close();
 (result?app.querySelector('[data-do="victory"]'):origin)?.focus({preventScroll:true});
}
function close(){
 markHand(null);modal=null;
 if(sheet.open&&typeof sheet.close==='function')sheet.close();
 else sheet.removeAttribute('open');
 if(document.body.classList.contains('fallback-modal')){
   document.body.classList.remove('fallback-modal');sheet.removeAttribute('aria-modal');
   for(const area of [top,app,foot])area.inert=false;
   if(focusBeforeFallback?.isConnected)focusBeforeFallback.focus({preventScroll:true});
   focusBeforeFallback=null;
 }
 sheet.replaceChildren();sheet._markup=null;delete sheet.dataset.inspectedId;delete sheet.dataset.printId;
}
function drawModal(){
 const m=modal;if(!m)return;let h='',body='';
 const keepRentTableOpen=m.kind==='card'&&sheet.dataset.inspectedId===String(m.id)&&sheet.querySelector('.all-rents')?.open;
 sheet.dataset.inspectedId=m.kind==='card'?String(m.id):'';
 if(m.kind==='difficulty'){
   if(m.mode==='add'&&(!game?.host||state()?.phase!=='lobby'||state().players.length>=5)){close();return;}
   if(m.mode==='cover'&&(!game?.host||state()?.phase!=='play'||game.online.has(m.seat)||!state().players.some(p=>p.id===m.seat&&!p.bot))){close();return;}
   const copy={
     quick:[t('Quick 1v1','快速 1V1'),t('Choose Milo’s difficulty to start playing.','选择米洛的难度，立即开局。')],
     setup:[t('AI opponent','AI 对手'),t('Choose an AI for your room. You can add more before dealing.','选择一位 AI 一起入座。发牌前还可以添加其他 AI。')],
     add:[t('Add an AI player','添加 AI 对手'),t('Choose a difficulty for this seat.','为这个座位选择难度。')],
     cover:[t('Choose AI cover','选择代打难度'),t('Milo will play for '+pName(m.seat)+' until they reconnect.','米洛将为'+pName(m.seat)+'代打，直到对方重新连接。')]
   };
   const [heading,lead]=copy[m.mode];h=heading;
   const warning=m.replacesSeat?'<p class="duel-replace">'+t('Starting a duel replaces the seat saved in this tab.','开局将替换本标签页保存的上次座位。')+'</p>':'';
   const tactics={
     normal:t('Plays deeds, banks cash and collects rent.','铺地契、存现金，遇到机会就收租。'),
     medium:t('Finishes sets first and checks what you can pay.','优先凑齐地契，按你能支付的资产收租。'),
     hard:t('Plans trades and wild deeds to complete key sets.','组合换色和交易，抢先成套并保护关键地产。')
   };
   body='<p class="duel-lead">'+esc(lead)+'</p>'+warning+'<div class="duel-options">'+botDifficulties.map((level,i)=>
     btn('duel-'+level,'<span class="duel-emblem" aria-hidden="true">'+'<i></i>'.repeat(i+1)+'</span><span class="duel-copy"><strong>'+difficultyName(level)+'</strong><small>'+tactics[level]+'</small></span>','duel-option '+level,m.mode==='setup'?'aria-pressed="'+(roomAI===level)+'"':'')
   ).join('')+'</div>'+(m.mode==='setup'&&roomAI?btn('room-ai-none',t('Remove AI from setup','取消预设 AI'),'text-btn duel-none'):'');
 }
 if(m.kind==='help'){h=t('How to play','玩法指南');
 body=refSteps().map(([ico,cl,title,desc])=>'<div class="help-step"><i class="step-icon '+cl+'">'+icon(ico)+'</i><div><h3>'+title+'</h3><p>'+desc+'</p></div></div>').join('')+
 '<p>'+t('Default rules start with 5 cards. Draw 2 per turn (5 if empty), take up to 3 actions and discard down to 7.','默认起手 5 张，每回合抽 2 张（空手抽 5 张），可行动 3 次。结束时保留最多 7 张手牌。')+'</p><p>'+t('Use free moves before your final action. The turn passes automatically after any payments, vetoes or required discards.','免费行动可在最后一次计费行动之前使用。付款、反制和必要的弃牌完成后，回合会自动交给下一位玩家。')+'</p><p>'+t('Pay from your bank or table. There is no change. If you cannot cover the bill, pay all assets with value. Veto cards can be countered.','用银行或桌面资产付款，多付不找零。若总资产不足，交出全部有面值的资产。拒绝牌可以被另一张拒绝牌反制。')+'</p><p>'+t('Table conventions: buildings on a broken set become bank funds, as do buildings given in payment. A flexible deed can change color only while its group has no buildings. House rules are visible throughout play.','本桌约定：地组拆散时，附属建筑转入银行。用建筑付款时也按现金入账。地契所在的街区没有建筑时，才能更换色组。对局中随时可以查看房规。')+'</p>';}
 if(m.kind==='config'){
  h=t('House rules','房间规则');const lock=!m.edit,r=lock?(state()?.rules||m.draft):m.draft;
  const checks=(base,keys)=>'<div class="rule-tokens">'+keys.map(k=>'<label><input type="checkbox" data-rule="'+base+'.'+k+'" '+(r[base][k]?'checked':'')+' '+(lock?'disabled':'')+'><span><i>'+icon('check',13)+'</i>'+t(...ruleLabels[k])+'</span></label>').join('')+'</div>';
  const ruleOptions=(key,title,options,current=r[key]!==false)=>'<fieldset class="privacy rule-privacy"><legend>'+title+'</legend>'+options.map(([value,symbol,label])=>'<label><input type="radio" name="'+key+'" data-rule="'+key+'" value="'+value+'" '+(current===value?'checked':'')+' '+(lock?'disabled':'')+'><span>'+icon(symbol,22)+label+'<i>'+icon('check',13)+'</i></span></label>').join('')+'</fieldset>';
  const sets=ruleOptions('repeatSets',t('Which complete sets count?','同种建筑如何计套？'),[[true,'blocks',t('Count every set','每套都算')],[false,'flag',t('Once per building type','每种只算一套')]]);
  const privacy=ruleOptions('publicBank',t('Bank visibility','银行可见范围'),[[true,'people',t('Public at the table','全桌公开')],[false,'user',t('Owner only','仅本人可见')]]);
  const rentBilling=ruleOptions('rentBilling',t('Actions per rent charge','收租消耗几次行动？'),[
    ['card','cards',t('1 per card','每张牌 1 次')],['charge','key',t('1 even with boosts','含翻倍共 1 次')],['free','bolt',t('Free','收租免费')]
  ],!r.cost.rent?'free':r.cost.double===false?'charge':'card');
  const counters=Object.entries(limits).map(([k,[lo,hi]])=>{
    const label=t(...ruleLabels[k]),adjust=(direction,glyph)=>'<button type="button" data-do="rule-'+direction+'-'+k+'" aria-label="'+t(direction==='up'?'Increase ':'Decrease ',direction==='up'?'增加':'减少')+label+'" '+(lock?'disabled':'')+'>'+glyph+'</button>';
    return '<div class="rule-counter"><label for="rule-'+k+'">'+label+'</label><div>'+adjust('down','−')+'<input id="rule-'+k+'" type="number" data-rule="'+k+'" min="'+lo+'" max="'+hi+'" value="'+r[k]+'" '+(lock?'disabled':'')+'>'+adjust('up','+')+'</div></div>';
  }).join('');
  body=sets+'<div class="number-grid">'+counters+'</div>'+privacy+rentBilling+'<h3>'+t('Uses an action','消耗行动次数')+'</h3>'+checks('cost',costs.filter(k=>k!=='rent'))+'<h3>'+t('Allowed in the bank','允许存入银行')+'</h3>'+checks('bank',bankTypes)+'<p class="muted">'+t('Zero-value deeds cannot pay debts.','零面值地契无法抵债。')+'</p>'+(lock?'':'<div class="actions">'+btn('resetRules',t('Reset to defaults','恢复默认'),'secondary')+btn('saveRules',t('Save rules','保存规则'),'primary')+'</div>');
 }
 if(m.kind==='qr'){h=t('Scan to join','扫码入座');body='<div class="invite-qr">'+(m.svg||t('Generating…','生成中…'))+'</div><div class="qr-code">'+esc(game.code)+'</div><p class="center-text">'+t('Scan with your phone camera.','使用手机相机扫描二维码。')+'</p>'+btn('copy',icon('copy',17)+t('Copy invite link','复制邀请链接'),'secondary full-width');}
 if(m.kind==='copy'){h=t('Invite link','邀请链接');body='<input id="manual-copy" readonly value="'+esc(copyValue)+'">';}
 if(m.kind==='confirm'||m.kind==='endTurn'){
   h=m.heading;body='<p>'+m.body+'</p><div class="actions">'+btn('cancel',t('Cancel','取消'),'secondary')+btn('confirm',m.ok,'primary')+'</div>';
 }
 if(m.kind==='card'){
   const id=m.id,c=cards[id],g=state();
   const handCard=m.source==='hand'&&you()?.hand.includes(id);
   const moveWild=m.source==='wild'&&you()?.sets.some(set=>set.cards.includes(id));
   const options=handCard||moveWild?cardMoves(g,id):[];
   const colors=c.type==='deed'?'':c.colors.map(col=>'<span class="color-tag" style="--stripe:'+districts[col][2]+'">'+dName(col)+'</span>').join(' ');
   const note=effectNote(id,lang);
   const unavailable=g?.phase==='won'?t('The game has ended.','本局已结束。'):g?.pending?t('Waiting for the current response.','正在等待当前交易的回应。'):g?.turn!==game?.id?t('You can play on your turn.','轮到你时可以出牌。'):g?.left===0?t('No actions left this turn.','本回合的行动次数已用完。'):t('No legal play for this card on this table yet.','当前桌面没有符合条件的出法。');
   let tip='';
   const playing=handCard&&g.phase==='play'&&g.turn===game.id&&!g.pending&&!g.ending;
   if(playing&&(c.type==='double'||c.type==='rent'))tip=rentPlayHint(g,you(),id,options);
   else if(playing&&options.every(o=>o.move[0]==='bank')){
     if(c.type==='no')tip=t('Keep this to respond when someone targets you.','留在手中，可在对手对你使用行动牌时反制。');
     else if(g.left===0)tip=t('You have used all your actions this turn.','本回合的行动次数已用完。');
     else if(c.type==='house'||c.type==='hotel')tip=t('You have no eligible street for this building.','目前没有可以放置这栋建筑的街区。');
     else if(['steal','swap','breaker'].includes(c.type))tip=t('There is no eligible trade on the table yet.','桌面上还没有符合条件的交易对象。');
   }
   const tone=c.type==='deed'?districts[c.colors[0]][2]:types[category(id)][3];
   const info=rentScale(id),identity=c.colors.length===2?c.colors.map(dName).join(' / '):'';
   const print='<aside class="source-pile"><div class="source-face" style="--tone:'+tone+'"><div class="source-index">'+typeBadge(id)+'<b>Ⓜ '+c.value+'</b></div><div class="source-art" aria-hidden="true">'+cardMark(id,82)+'</div><div class="source-caption"><h2 tabindex="-1" id="sheet-title">'+title(id)+'</h2>'+(identity?'<small>'+identity+'</small>':'')+'<p>'+faceEffect(id,lang)+'</p></div></div>'+
     (note||info?'<details class="print-details"><summary>'+t('Card details','牌面细则')+'</summary>'+(note?'<p>'+note+'</p>':'')+info+'</details>':'')+'</aside>';
   if(options.length){
     const peek=btn('peek-board',icon('blocks',17)+t('View table','查看牌桌'),'card-peek');
     body=renderOptions(g,you(),id,m,options,game.busy||game.lost,print,tip,peek);
   }else{
     body='<div class="play-layout read-layout"><div class="card-reference">'+print+'</div><div class="read-notes">'+
       (colors&&!info?'<div class="inspect-colors">'+colors+'</div>':'')+
       (handCard||moveWild?'<p>'+(tip||unavailable)+'</p>':'')+'</div></div>';
   }
 }
 if(m.kind==='reaction'){
   const s=state();if(!s.pending){close();return;}
   const q=s.pending;
   h=q.reply===game.id?(q.counter?t('Respond to the veto','回应拒绝牌'):t('Your response','轮到你回应')):t('Review request','查看本次要求');
   const veto=q.counter?'<p>'+esc(pName(q.reply===q.from?q.targets[0]:q.from))+t(' played a veto.',' 打出了拒绝牌。')+'</p>':'';
   body='<div class="response-table">'+veto+reactionPreview(s,game.id)+responseOptions(s,m,game.busy||game.lost)+'</div>';
 }
 if(m.kind==='payment'){h=t('Choose payment','选择付款资产');body=paymentMarkup(state(),you(),m.ids,game.busy||game.lost);}
 if(m.kind==='receipts'){h=t('Your receipts','我的交割明细');body=receiptDetails(state());}
 if(m.kind==='tools'){
   h=t('Table menu','牌桌菜单');
   const item=(k,sym,label)=>btn(k,icon(sym,18)+label,'secondary');
   body='<div class="tools-grid">'+item('config','adjust',t('Room rules','房规'))+item('rentGuide','blocks',t('Building rent','建筑租金'))+item('counter','book',t('Card tracker','记牌器'))+item('log','clock',t('History','牌局记录'))+item('receipts','bank',t('Receipts','交割明细'))+item('help','book',t('How to play','玩法指南'))+item('lang','globe',t('中文','English'))+item('sound',mixer.audible?'sound':'mute',t('Sound settings','声音设置'))+item('leave','exit',t('Leave table','离开牌桌'))+'</div>';
 }
 if(m.kind==='sound'){h=t('Sound settings','声音设置');body=soundSettings();}
 if(m.kind==='tools')body+=motionSettings();
 if(m.kind==='motion'){h=t('Replay animation','重播动画');body=motionSettings()+(reducedMotion()?'':btn('play-replay',t('Replay last action','重播上一步'),'primary'));}
 if(m.kind==='bank'){const p=state().players.find(p=>p.id===m.id);if(!p){close();return;}h=esc(p.name)+' · '+t('Bank','银行');body=bankDetails(p);}
 if(m.kind==='seat'){const s=state(),p=s.players.find(p=>p.id===m.id);if(!p){close();return;}h=esc(p.name);body=seatDetails(s,p,game.id,game.host,game.online);}
 if(m.kind==='group'){const s=state(),p=s.players.find(p=>p.sets.some(g=>g.gid===m.gid));if(!p){close();return;}const g=p.sets.find(g=>g.gid===m.gid);h=esc(p.name)+' · '+t('District','街区');body=districtDetail(s,p,g,game.id,true);}
 if(m.kind==='deck'||m.kind==='discardPile'){h=m.kind==='deck'?t('Draw pile','摸牌堆'):t('Discard pile','弃牌区');body=pileDetails(state(),m.kind);}
 if(m.kind==='counter'){h=t('Card tracker','记牌器');body=counterDetails(state(),m.filter);}
 if(m.kind==='rentGuide'){h=t('Building rent','建筑租金');body=rentGuide(m.angle);}
 if(state()?.pending?.reply===game?.id&&game&&!['reaction','payment','confirm'].includes(m.kind)){
   body='<div class="response-notice">'+icon('clock',15)+t('Your response is needed','轮到你回应')+btn('react',t('Review','查看要求'),'secondary')+'</div>'+body;
 }
 sheet.dataset.view=m.kind;
 sheet.classList.toggle('card-table-sheet',['card','payment','reaction'].includes(m.kind));
 sheet.setAttribute('aria-labelledby','sheet-title');
 let markup;
 if(m.kind==='victory'){
   markup=victoryMarkup(state(),game.id);
 }else if(m.kind==='card'){
   const s=state(),back=m.parent?t('Back to ','返回')+m.parentLabel:s?t('Back to table','返回牌桌'):t('Back to lobby','返回大厅');
   const context=s?.phase==='play'?(s.pending?t('Response pending','等待回应'):s.ending?t('Discard phase','弃牌阶段'):s.turn===game.id?t('Actions left ','剩余行动 ')+s.left+' / '+s.rules.actions:esc(pName(s.turn))+t('’s turn','的回合')):'';
   markup='<div class="modal-head card-navigation">'+btn('cancel',icon('back',18)+back,'card-back')+'<span>'+context+'</span></div><div class="modal-body">'+body+'</div>';
 }else{
   markup='<div class="modal-head"><h2 tabindex="-1" id="sheet-title">'+h+'</h2>'+smallButton('cancel','close',t('Close','关闭'))+'</div><div class="modal-body">'+body+'</div>';
 }
 if(m.kind==='sound'){replaceMarkup(sheet,markup);}
 else if(['card','seat','group','log','counter','reaction','payment','victory'].includes(m.kind)){
   const before=sheet.contains(document.activeElement)?document.activeElement:null;
   const restoreDetails=sheet.dataset.printId===String(m.id)&&sheet.querySelector('.print-details')?.open;
   const otherDistricts=sheet.dataset.printId===String(m.id)&&sheet.querySelector('.other-districts')?.open;
   const openLedger=sheet.querySelector('details[data-ledger][open]')?.dataset.ledger;
   const scroll=sheet.dataset.printId===String(m.id)?sheet.querySelector('.play-layout')?.scrollTop:0;
   sheet.dataset.printId=String(m.id);
   replaceMarkup(sheet,markup);
   if(otherDistricts)sheet.querySelector('.other-districts')?.setAttribute('open','');
   const ledger=sheet.querySelector('details[data-ledger]');
   if(ledger&&ledger.dataset.ledger===openLedger)ledger.open=true;
   if(restoreDetails&&sheet.querySelector('.print-details'))sheet.querySelector('.print-details').open=true;
   const rents=sheet.querySelector('.all-rents');if(keepRentTableOpen&&rents)rents.open=true;
   if(scroll&&sheet.querySelector('.play-layout'))sheet.querySelector('.play-layout').scrollTop=scroll;
   if(before&&!before.isConnected&&sheet.open){
     const key=['pickValue','command','pay','do'].find(k=>before.dataset[k]!==undefined);
     const next=key&&Array.from(sheet.querySelectorAll('button,[data-pay]')).find(b=>b.dataset[key]===before.dataset[key]&&b.dataset.pickKey===before.dataset.pickKey);
     (next||sheet.querySelector('h2')).focus({preventScroll:true});
   }
 }
 else{sheet._markup=null;sheet.innerHTML=markup;}
}
function endTurn(){
 if(!state().moves.some(m=>m[0]==='end'))return;
 const me=you(),s=state();
 if(s.left===0||me.hand.length>s.rules.hand){game.play(['end']);return;}
 open({kind:'endTurn',rev:s.rev,heading:t('End your turn?','结束回合？'),
   body:t('Unused actions','剩余行动')+' · '+s.left+'<br>'+t('Hand limit','手牌上限')+' · '+s.rules.hand,ok:t('End turn','结束回合'),run:()=>game.play(['end'])});
}
async function doIt(key,command){
 if(/^rotate-(own|opponent)-(left|right)$/.test(key)){
   const [,role,direction]=key.split('-');cameras[role]?.rotate(direction==='left'?-20:20);return;
 }
 if(key==='receipts'){open({kind:'receipts'});return;}
 if(key==='react'){if(state()?.pending)open({kind:'reaction'});return;}
 if(key==='suggest-pay'){if(modal?.kind==='payment'){const before=capturePicks(sheet);modal.ids=suggestedPayment(you(),state().pending.amount);drawModal();animatePicks(sheet,before);sheet.querySelector('[data-do="suggest-pay"]').focus({preventScroll:true});}return;}
 if(key==='replay'){replayLast();return;}
 if(key==='play-replay'){close();replayLast();return;}
 if(key.startsWith('motion-')){
   setMotionMode(key.slice(7));
   if(modal?.kind==='motion'&&modal.replay&&!reducedMotion()){close();replayLast();}
   else if(modal){drawModal();sheet.querySelector('[data-do="'+key+'"]')?.focus({preventScroll:true});}
   return;
 }
 if(key==='tools'){open({kind:'tools'});return;}
 if(key.startsWith('bank-')){open({kind:'bank',id:key.slice(5)});return;}
 if(key==='hand-prev'||key==='hand-next'){
   const hand=app.querySelector('.hand');
   hand.scrollBy({left:(key==='hand-prev'?-1:1)*Math.max(110,hand.clientWidth*.8),behavior:reducedMotion()?'instant':'smooth'});return;
 }
 if(key.startsWith('watch-')||key==='follow'){
   const s=state(),id=key.slice(6);
   if(key==='follow')opponentFocus=followOpponent(s,game.id);
   else if(s.players.some(p=>p.id===id&&id!==game.id))opponentFocus={...opponentFocus,selected:id,manual:true};
   renderPlay(s);return;
 }
 if(key.startsWith('group-')){
   const gid=Number(key.slice(6)),p=state().players.find(p=>p.sets.some(g=>g.gid===gid));
   if(p)open({kind:'group',gid});return;
 }
 if(key==='victory'){if(state()?.phase==='won')open({kind:'victory'});return;}
 if(key==='peek-board'&&modal?.kind==='card'){
   parkedDraft=modal;close();renderPlay(state());
   app.querySelector('[data-do="resume-card"]')?.focus({preventScroll:true});return;
 }
 if(key==='resume-card'&&parkedDraft){const draft=parkedDraft;parkedDraft=null;open(draft);renderPlay(state());return;}
 if(key==='lang'){switchLang();if(modal?.kind==='confirm'||modal?.kind==='endTurn')close();render();return;}
 if(key==='sound'){open({kind:'sound'});return;}
 if(key==='audio-mute'){mixer.setMuted(!mixer.muted);header();drawModal();sheet.querySelector('[data-do="audio-mute"]')?.focus();return;}
 if(key==='audio-music'){mixer.setMusicEnabled(!mixer.musicEnabled);header();drawModal();sheet.querySelector('[data-do="audio-music"]')?.focus();return;}
 if(key==='help'){open({kind:'help'});return;}
 if(key==='cancel'){dismiss();return;}
 if(key==='confirm'){const run=modal.run;close();run();return;}
 if(key==='host'||key==='join'){if(!working){tab=key;err='';render();}return;}
 if(key==='practice'&&!working&&!state()){open({kind:'difficulty',mode:'quick',replacesSeat:!!Table.saved()});return;}
 if(key==='room-ai'&&!working&&!state()){open({kind:'difficulty',mode:'setup'});return;}
 if(key==='room-ai-none'&&modal?.kind==='difficulty'&&modal.mode==='setup'){roomAI=null;close();render();app.querySelector('[data-do="room-ai"]')?.focus();return;}
 if(key==='add-ai'&&game?.host){open({kind:'difficulty',mode:'add'});return;}
 if(key.startsWith('duel-')&&modal?.kind==='difficulty'){
   const level=key.slice(5),{seat,mode}=modal;
   if(working||!botDifficulties.includes(level))return;
   close();
   if(mode==='setup'){roomAI=level;render();app.querySelector('[data-do="room-ai"]')?.focus();}
   else if(mode==='add'){game.addBot(level);app.querySelector('[data-do="add-ai"]:enabled,[data-do="start"]:enabled')?.focus();}
   else if(mode==='cover')game.substitute(seat,level);
   else if(!state())await launch('solo',null,level);
   return;
 }
 if(key==='resume'){const s=Table.saved();if(s)await enter(s.mode,s);return;}
 if(key==='config'){open({kind:'config',edit:!state()||game.host&&state().phase==='lobby',draft:structuredClone(state()?.rules||localRules)});return;}
 if(key.startsWith('rule-')&&modal?.kind==='config'&&modal.edit){
   const [,direction,field]=key.split('-'),input=sheet.querySelector('#rule-'+field);
   if(direction==='up')input.stepUp();else input.stepDown();
   modal.draft[field]=input.valueAsNumber;return;
 }
 if(key==='resetRules'){modal.draft=rulesFrom();drawModal();return;}
 if(key==='saveRules'){if(![...sheet.querySelectorAll('input[type=number]')].every(i=>i.reportValidity()))return;const r=rulesFrom(modal.draft);close();if(state())game.config(r);else{localRules=r;render();}return;}
 if(key==='copy'){copyValue=inviteUrl();try{await navigator.clipboard.writeText(copyValue);toast(t('Invite link copied','已复制邀请链接'));}catch{open({kind:'copy'});$('#manual-copy').select();}return;}
 if(key==='qr'){const m={kind:'qr'};open(m);try{if(!window.qrcode){qrPromise??=loadScript('qr.min.js').catch(e=>{qrPromise=null;throw e;});await qrPromise;}
   const qr=window.qrcode(0,'M');qr.addData(inviteUrl());qr.make();m.svg=qr.createSvgTag({cellSize:4,margin:16,scalable:true});if(modal===m)drawModal();}catch{close();toast(message('network'));}return;}
 if(key==='start'){game.deal();return;}
 if(key==='leave'){conf(t('Leave the table?','离开牌桌？'),game.host?t('Leaving will close this room for everyone.','房主离开后，这个房间将解散。'):t('You will leave this seat.','你将离开当前座位。'),t('Leave table','离开牌桌'),()=>{game.shutdown();game=null;audioFrame=null;history.replaceState(null,'',location.pathname);render();});return;}
 if(key.startsWith('sub-')){open({kind:'difficulty',mode:'cover',seat:key.slice(4)});return;}
 if(key.startsWith('remove-')){const id=key.slice(7);
   conf(t('Remove seat?','移除座位？'),esc(pName(id))+' · '+t('This player will leave the lobby.','这位玩家将离开房间。'),t('Confirm','确认'),()=>game.remove(id));return;}
 if(key.startsWith('seat-')){open({kind:'seat',id:key.slice(5)});return;}
 if(key==='deck'||key==='discardPile'){open({kind:key});return;}
 if(key==='rentGuide'){open({kind:key,angle:0});return;}
 if(key==='rotate-left'||key==='rotate-right'){modal.angle+=(key==='rotate-left'?-30:30);drawModal();sheet.querySelector('[data-do="'+key+'"]').focus({preventScroll:true});return;}
 if(key==='counter'){open({kind:key,filter:'all'});return;}
 if(key.startsWith('filter-')){modal.filter=key.slice(7);drawModal();sheet.querySelector('[data-do="'+key+'"]').focus({preventScroll:true});return;}
 if(key==='log'||key==='history-toggle'||key==='history-refresh'){
   if(modal)close();
   if(reading&&key==='history-toggle'){reading=null;renderPlay(state());app.querySelector('.history-toggle')?.focus({preventScroll:true});}
   else showHistory();
   return;
 }
 if(key==='history-more'){if(reading?.more&&!reading.loading)reading.load();return;}
 if(key==='end'){endTurn();return;}
 if(key.startsWith('move-')||key.startsWith('response-')){if(game.busy||game.lost)return;
   const m=command?matchMove(state().moves,you().hand,JSON.parse(command)):state().moves[Number(key.split('-')[1])];if(!m)return;
   if(m[0]==='pay'){
     if(assets(you()).length){openPayment();return;}
     promptedStep=null;close();game.play(['pay',[]]);return;
   }
   if(state().pending)promptedStep=null;
   close();game.play(m);return;}
 if(key==='submitPay'&&!game.busy&&!game.lost){const ids=modal.ids;promptedStep=null;close();game.play(['pay',ids]);}
}
document.addEventListener('click',e=>{
 const pick=e.target.closest('[data-pick-key]');
 if(pick&&sheet.contains(pick)&&modal&&!pick.disabled){
   const {pickKey:key,pickValue:value}=pick.dataset,before=capturePicks(sheet);
   const from=modal.kind==='card'&&pick.classList.contains('pick-card')?pick.getBoundingClientRect():null;
   if(key==='pay'&&modal.kind==='payment'){
     const id=Number(value);modal.ids=modal.ids.includes(id)?modal.ids.filter(x=>x!==id):[...modal.ids,id];
   }else if(key==='response'&&modal.kind==='reaction'){
     const cmd=matchMove(state().moves,you().hand,JSON.parse(value));if(!cmd||game.lost||game.busy)return;
     if(cmd[0]==='pay'&&assets(you()).length){openPayment();return;}
     modal.response=pick.getAttribute('aria-pressed')==='true'?null:value;
   }else if(modal.kind==='card'){
     if(key==='mode'){modal.mode=modal.mode===value?null:value;modal.axis=null;modal.picks={};}
     else if(key==='axis')modal.axis=value;
     else pickDraft(modal,key,value);
   }else return;
   drawModal();animatePicks(sheet,before);tuckPick(sheet,pick,from);
   const buttons=Array.from(sheet.querySelectorAll('[data-pick-key]'));
   const next=buttons.find(b=>b.dataset.pickKey===key&&b.dataset.pickValue===value)||sheet.querySelector('.pick-spread button')||sheet.querySelector('.play-commit:enabled');
   next?.focus({preventScroll:true});return;
 }
 const b=e.target.closest('[data-do]');if(b&&!b.disabled){doIt(b.dataset.do,b.dataset.command);return;}
 const card=e.target.closest('[data-card],[data-inspect]');
 if(card){
   const id=Number(card.dataset.card??card.dataset.inspect);if(!cards[id])return;
   const source=card.hasAttribute('data-inspect')?'reference':card.classList.contains('wild-move')?'wild':'hand';
   const parent=sheet.open&&sheet.contains(card)&&modal?.kind!=='card'?modal:null;
   const parentLabel=parent?sheet.querySelector('h2').textContent:'';
   if(source!=='reference'&&parkedDraft){
     const draft=parkedDraft;parkedDraft=null;renderPlay(state());
     if(draft.id===id&&draft.source===source){open(draft);return;}
   }
   open({kind:'card',id,source,parent,parentLabel:esc(parentLabel)});
 }

});
document.addEventListener('submit',e=>{if(e.target.id==='entry'){e.preventDefault();enter(tab);}});
document.addEventListener('input',e=>{const el=e.target;if(el.id==='nick')name=el.value;if(el.id==='code'){code=el.value.replace(/\D/g,'').slice(0,6);el.value=code;}
 if(el.dataset.volume){
   mixer.setVolume(el.dataset.volume,el.valueAsNumber/100);
   const value=el.value+'%';el.previousElementSibling.textContent=value;el.setAttribute('aria-valuetext',value);
   sheet._markup=null;header();
 }
 if(el.dataset.rule==='rentBilling'){
   modal.draft.cost.rent=el.value!=='free';
   modal.draft.cost.double=el.value==='card';
 }else if(el.dataset.rule){const [k,v]=el.dataset.rule.split('.');if(v)modal.draft[k][v]=el.checked;else if(el.type==='radio'){if(el.checked)modal.draft[k]=el.value==='true';}else modal.draft[k]=el.valueAsNumber;}
});
sheet.addEventListener('change',e=>{if(e.target.dataset.volume==='effects')mixer.cue([{kind:'bank'}]);});
sheet.addEventListener('keydown',e=>{
 const spread=e.target.closest('.pick-spread');if(!spread)return;
 const buttons=Array.from(spread.querySelectorAll('.pick-card:not(:disabled)')),index=buttons.indexOf(e.target);
 if(index<0)return;
 const columns=getComputedStyle(spread).gridTemplateColumns.split(' ').length;
 const offsets={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns,Home:-index,End:buttons.length-1-index};
 if(Object.hasOwn(offsets,e.key)){e.preventDefault();buttons[Math.min(buttons.length-1,Math.max(0,index+offsets[e.key]))].focus();}
});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;
 if(sheet.open&&document.body.classList.contains('fallback-modal')){e.preventDefault();dismiss();}
 else if(reading&&!sheet.open)doIt('history-toggle');});
sheet.addEventListener('cancel',e=>{e.preventDefault();dismiss();});sheet.addEventListener('click',e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();}});
render();
const previous=Table.saved();if(previous&&(!invite||previous.code===invite))launch(previous.mode,previous);
