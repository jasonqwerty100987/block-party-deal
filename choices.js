import {reducedMotion} from './motion.js';
import {cards,category,districts,score,rent,houseRent,hotelRent,assets,previewTransfer,validPay} from './game.js';
import {esc,t,icon,dName,groupName,title,faceTitle,types,verb} from './ui.js';
import {cardMark,landmarkMark} from './card-marks.js';
import {actionCost,placementPreview,orderedDestinations,groupOf,suggestedMove,suggestedPayment,valueOf,resolveDraft} from './choice-model.js';
import {deedLabel,districtChanges,isTrade,receiverHolding,targetHoldings,tradeHoldings,tradePrompt,tradeResult} from './trade-view.js';

const M=n=>'Ⓜ '+n,by=(s,id)=>s.players.find(p=>p.id===id);
export function rentPlayHint(s,me,id,options){
 const fromDouble=cards[id].type==='double';
 const rentCards=fromDouble?me.hand.filter(i=>cards[i].type==='rent'):[id];
 if(!rentCards.length)return t('Keep this card until you have a Rent card to pair with it.','先留在手里，等拿到租金牌再一起打出。');
 const colors=new Set(rentCards.flatMap(i=>cards[i].colors));
 if(!me.sets.some(g=>colors.has(g.color))){
   if(colors.size===2){
     const [a,b]=[...colors].map(dName);
     return t('First lay a deed for '+a+' or '+b+'. One deed is enough.','先铺一张'+a+'或'+b+'的地契，就能收租。');
   }
   return t('Lay a deed matching one of your Rent cards. A single deed can earn rent.','先铺一张与手中租金牌同色的地契，就能收租。');
 }
 const held=me.hand.filter(i=>cards[i].type==='double').length;
 const available=options.reduce((max,o)=>o.move[0]==='rent'?Math.max(max,o.move[4]):max,0);
 if(available>=held)return '';
 const next=available+1,need=actionCost(s,'rent',next);
 if(s.left>=need)return '';
 const amount='×'+2**next;
 return t(amount+' rent needs '+need+' actions. You have '+s.left+' left.',amount+' 租金需要 '+need+' 次行动，你还剩 '+s.left+' 次。');
}
const colors=['#9fbea0','#dba873','#cf949a','#9cb5ce','#b69bc0'];
const chip=(tone,text,symbol='')=>'<span class="choice-chip" style="--tone:'+tone+'">'+(symbol?icon(symbol,13):'<i></i>')+esc(text)+'</span>';
const districtChip=color=>chip(districts[color][2],dName(color));
const playerChip=(s,p)=>chip(colors[s.players.indexOf(p)%colors.length],p.name,'user');
const groupLabel=(owner,g)=>groupName(owner,g)+' '+g.cards.length+'/'+districts[g.color][3].length;
const scoreLine=(p,after,rules)=>esc(p.name)+' '+t('sets','成套')+' '+score(p,rules)+' → '+score(after,rules)+'/'+rules.goal;
const tag=reason=>({
  win:t('Recommended · wins now','推荐 · 可直接获胜'),winIf:t('Recommended · wins if accepted','推荐 · 成交即可获胜'),
  complete:t('Recommended · completes a color','推荐 · 可新增成套'),completeIf:t('Recommended · completes a color if accepted','推荐 · 成交可新增成套'),
  rentGain:t('Recommended · raises rent','推荐 · 可提高租金'),rentGainIf:t('Recommended · higher rent if accepted','推荐 · 成交可提高租金'),
  topStreet:t('Recommended · highest current rent','推荐 · 当前租金最高'),request:t('Recommended · highest request','推荐 · 可索取金额最高'),
  coverage:t('Recommended · visible assets cover more, then fewer boosts','推荐 · 优先可覆盖金额，再省翻倍牌')
})[reason];
const unit=(n,max)=>n+'/'+max;
function status(change){
 if(change.emptied)return t('Group emptied','移空');
 if(change.broken)return t('Set broken','拆套');
 if(change.completed)return t('Set complete','成套');
 if(change.newGroup)return t('New group','新开一组');
 return '';
}
function placementRow(me,c,label){
 const mark=status(c);
 return '<div class="placement-row" style="--tone:'+districts[c.color][2]+'"><header><span>'+label+'</span><b>'+esc(groupName(me,c))+'</b>'+(mark?'<em>'+mark+'</em>':'')+'</header>'+
   '<span>'+t('Deeds','地契')+' '+unit(c.current,c.required)+' → <b>'+unit(c.after,c.required)+'</b></span>'+
   '<span>'+t('Rent','每次地租')+' '+M(c.nowRent)+' → <b>'+M(c.nextRent)+'</b></span></div>';
}
function placementResult(s,me,move){
 const d=placementPreview(me,move,s.rules),to=d.destination;
 return '<div class="placement-preview"><h3>'+t('If played','预计变化')+'</h3>'+
   (d.source?placementRow(me,d.source,t('Move out','移出')):'<p class="placement-source">'+t('From your hand','来自你的手牌')+' · '+esc(title(move[1]))+'</p>')+
   placementRow(me,to,d.source?t('Move in','移入'):t('Lay in','铺入'))+
   '<p>'+t('Your complete sets','你的成套数')+' <b>'+d.beforeSets+' → '+d.afterSets+'</b> / '+s.rules.goal+'</p></div>';
}
function preview(s,me,m,opened){
 const [k,id,a,b,n,amount]=m,style=types[category(id)],g=me.sets.find(g=>g.gid===a);
 let heading=verb(k),chips='',line='',accent=style[3];
 const bank=me.bank||[];
 if(k==='bank'){
   heading=t('Deposit ','存入 ')+M(cards[id].value);accent=types.money[3];chips=chip(accent,t('From your hand to your bank','从手牌存入我的银行'),'bank');
   line=t('Balance','余额')+' '+M(valueOf(bank))+' → '+M(valueOf(bank)+cards[id].value);
   if(cards[id].type!=='money')line+=' · '+t('This card becomes money.','这张牌将作为存款。');
 }else if(k==='place'||k==='move'){
   heading=(k==='move'?t('Move to ','移到'):t('Lay in ','铺入'))+dName(a);
   return {heading,body:placementResult(s,me,m)};
 }else if(k==='rent'){
   heading=n?t('Charge boosted rent','加倍收租'):t('Charge rent','收租');accent=districts[g.color][2];
   const targets=b==='*'?s.players.filter(p=>p.id!==me.id):[by(s,b)];
   chips=districtChip(g.color)+(b==='*'?chip('#c9a965',t('All opponents','所有对手')+' ×'+targets.length,'people'):playerChip(s,targets[0]));
   line=t('Current ','当前 ')+groupLabel(me,g)+' · '+t('Rent ','每次地租 ')+M(rent(g))+' × '+2**n+' = <b>'+M(amount)+'</b>'+t(' per player',' / 人')+' · '+t('Total requested','合计索取')+' '+M(amount*targets.length);
   if(n)line+=' · '+t('Consumes ','使用 ')+n+t(' Double Rent',' 张双倍租金');
   if(cards[opened].type==='double')line+=' · '+esc(faceTitle(id));
 }else if(isTrade(k)){
   return {heading,body:tradeResult(s,me,by(s,a),{effect:k,target:b,offer:n},me.id)};
 }else if(k==='house'||k==='hotel'){
   accent=districts[g.color][2];chips=districtChip(g.color)+chip(style[3],title(id),'blocks');
   heading=verb(k)+' · '+dName(g.color);
   line=t('Current ','当前 ')+groupLabel(me,g)+' · '+(g.build.map(title).join(' + ')||t('No house or hotel','无房屋或酒店'))+' · '+t('Rent after building','建成后租金')+' '+M(rent(g))+' → <b>'+M(rent(g)+(k==='house'?houseRent:hotelRent))+'</b>';
 }else if(k==='birthday'||k==='debt'){
   const targets=k==='debt'?[by(s,a)]:s.players.filter(p=>p.id!==me.id),due=k==='debt'?5:2;
   chips=k==='debt'?playerChip(s,targets[0]):chip('#ceaa72',t('All opponents','所有对手')+' ×'+targets.length,'people');
   line=M(due)+t(' per player',' / 人')+' · '+t('Total requested','合计索取')+' '+M(due*targets.length);
 }else if(k==='draw'){
   const available=s.deck+(s.discard?.length||0)+1,drawn=Math.min(2,available);
   chips=chip('#8eb0a1',t('Draw pile','摸牌堆'),'cards');
   line=t('Draw ','摸 ')+drawn+t(' cards',' 张')+' · '+t('Hand','手牌')+' '+me.hand.length+' → '+(me.hand.length-1+drawn);
 }else if(k==='discard'){
   chips=chip(style[3],t('Discard pile','弃牌区'),'cards');line=t('Hand','手牌')+' '+me.hand.length+' → '+(me.hand.length-1)+' · '+t('Limit','上限')+' '+s.rules.hand;
 }else if(k==='no'){
   chips=chip('#ca897a',t('Veto','反制'),'close');line=reactionLabel(s,k)[1];
 }
 return {heading,line,chips,accent};
}
const axes={
 base:['Rent card','租金牌'],group:['Your landmark','你的地标'],target:['Opponent','对手'],
 boost:['Multiplier','租金倍数'],take:['Receive','取得'],give:['Give','交出'],
 district:['Landmark','地标'],set:['Complete set','成套街区']
};
const axisLabel=key=>t(...axes[key]);
function paper({key,value,label,sub='',extra='',art,tone,corner='',chosen=false,best=false,attrs=''}) {
 const stamp=chosen?icon('check',13):'';
 return '<button type="button" class="pick-card" style="--tone:'+tone+'" data-pick-key="'+esc(key)+'" data-pick-value="'+esc(value)+'" aria-pressed="'+chosen+'" '+attrs+'><span class="pick-paper"><span class="pick-band"><span>'+esc(corner)+'</span><i class="pick-stamp">'+stamp+'</i></span><span class="pick-art">'+art+'</span><b>'+esc(label)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+extra+(best?'<em>'+esc(best)+'</em>':'')+'</span></button>';
}
function faceChoice(id,sub){
 const c=cards[id];
 return {label:title(id),sub:sub??(c.colors.length===2?c.colors.map(dName).join(' / '):''),art:cardMark(id,43),tone:c.type==='deed'?districts[c.colors[0]][2]:types[category(id)][3],corner:M(c.value)};
}
function describePick(s,me,key,o){
 const [kind,id,a,b,n]=o.move;
 if(key==='base')return faceChoice(id,faceTitle(id));
 if(key==='boost'){
   const cost=actionCost(s,'rent',n);
   return {label:n===2?t('Quadruple rent','四倍租金'):n?t('Double rent','双倍租金'):t('Base rent','基础租金'),sub:M(o.move[5])+t(' per player',' / 人'),art:'<strong class="pick-times">×'+2**n+'</strong>',tone:'#e4b663',corner:cost+t(cost===1?' action':' actions',' 次行动')};
 }
 if(key==='target'){
   const p=by(s,kind==='rent'?b:a);
   if(!p)return {label:t('All opponents','所有对手'),sub:t('Each pays','每人应付')+' '+M(o.move[5]),tone:'#d6b976',art:icon('people',38),corner:''};
   return {label:p.name,...(isTrade(kind)?{extra:targetHoldings(p,kind)}:{sub:t('Bank ','银行 ')+(p.bank===null?t('private','保密'):M(valueOf(p.bank)))}),art:'<span class="player-monogram">'+esc(Array.from(p.name)[0])+'</span>',tone:colors[s.players.indexOf(p)],corner:score(p,s.rules)+'/'+s.rules.goal+' '+t('sets','套')};
 }
 if(key==='take'||key==='give'){
   const asset=key==='take'?b:n,owner=key==='take'?by(s,a):me,g=groupOf(owner,asset);
   return {...faceChoice(asset,t('Current ','当前 ')+groupLabel(owner,g)),label:deedLabel(asset,g.color),tone:districts[g.color][2],corner:t('Rent ','地租 ')+M(rent(g)),extra:'<span class="pick-counterpart">'+esc(key==='take'?by(s,a).name:me.name)+' → '+esc(key==='take'?me.name:by(s,a).name)+'</span>'+receiverHolding(key==='take'?me:by(s,a),g.color,key==='take')};
 }
 const group=key==='group'?me.sets.find(g=>g.gid===a):key==='set'?by(s,a).sets.find(g=>g.gid===b):null;
 const color=group?group.color:a;
 const art=landmarkMark(color,43),tone=districts[color][2];
 if(group){
   const building=kind==='house'||kind==='hotel';
   const owner=key==='set'?by(s,a):me;
   const improvements=group.build.map(title).join(' + ')||t('No house or hotel','无房屋或酒店');
   return {label:groupName(owner,group),art,tone,
     extra:key==='set'?receiverHolding(me,color,true):'',
     sub:t('Rent ','每次地租 ')+M(rent(group))+(building?' → '+M(rent(group)+(kind==='house'?houseRent:hotelRent)):'')+((building||key==='set')?' · '+improvements:''),
     corner:t('Current ','当前 ')+group.cards.length+'/'+districts[color][3].length};
 }
 const d=placementPreview(me,o.move,s.rules),to=d.destination;
 return {label:groupName(me,to),tone,art,corner:t('Current ','当前 ')+unit(to.current,to.required),
   sub:t('If placed ','预计 ')+unit(to.after,to.required)+' · '+t('Rent ','地租 ')+M(to.nowRent)+' → '+M(to.nextRent),
   extra:'<span class="pick-counterpart">'+esc(d.source?groupName(me,d.source):t('Hand','手牌'))+' → '+esc(groupName(me,to))+'</span>'+'<small>'+t('Sets ','成套数 ')+d.beforeSets+' → '+d.afterSets+(status(to)?' · '+status(to):'')+'</small>'};
}
const modeIcons={bank:'bank',place:'blocks',move:'repeat',rent:'key',discard:'cards',no:'close',draw:'cards',house:'blocks',hotel:'blocks'};
function modeName(mode,id){return mode==='bank'?verb('bank'):mode==='rent'?t('Charge rent','收租'):['place','move','discard','no'].includes(mode)?verb(mode):title(id);}
const footer=(label,attrs,detail='',tools='')=>'<div class="pick-footer">'+tools+'<span class="footer-note">'+detail+'</span><button type="button" class="play-commit" '+attrs+'>'+label+'</button></div>';
export function renderOptions(s,me,id,m,all,disabled,print,tip,tools){
 if(m.ratedSnapshot!==s){m.recommendation=suggestedMove(s,me,all);m.ratedSnapshot=s;}
 const best=m.recommendation;
 const plan=resolveDraft(all,m);m.mode=plan.mode;
 const {steps,active,ready}=plan;
 const modes=plan.modes.length<2&&plan.mode?'':'<div class="play-modes" role="group" aria-label="'+t('Use this card','用牌方式')+'">'+plan.modes.map(k=>'<button type="button" data-pick-key="mode" data-pick-value="'+k+'" aria-pressed="'+(k===plan.mode)+'">'+icon(modeIcons[k]||'bolt',17)+modeName(k,id)+'</button>').join('')+'</div>';
 const slots=steps.length<2?'':'<div class="pick-steps">'+steps.map(step=>{
   const chosen=step.choices.get(step.chosen),name=!chosen?'':step.key==='boost'?'×'+2**Number(step.chosen):describePick(s,me,step.key,chosen).label;
   return '<button type="button" data-pick-key="axis" data-pick-value="'+step.key+'" aria-current="'+(step===active?'step':'false')+'">'+(chosen?icon('check',13):'')+axisLabel(step.key)+(name?' · '+esc(name):'')+'</button>';
 }).join('')+'</div>';
 let spread='';
 if(active){
   const keys={base:1,group:2,target:plan.mode==='rent'?3:2,boost:4,take:3,give:4,district:2,set:3};
   const preferred=best&&best.move[0]===plan.mode&&steps.every(step=>step===active||steps.indexOf(step)>steps.indexOf(active)||String(best.move[keys[step.key]])===step.chosen)?String(best.move[keys[active.key]]):null;
   const heading=isTrade(plan.mode)?tradePrompt(active.key,by(s,plan.fixed.target)):axisLabel(active.key);
   const renderPick=([value,o])=>paper({...describePick(s,me,active.key,o),key:active.key,value,chosen:active.chosen===value,best:preferred===value?tag(best.reason):null});
   let choices=[...active.choices],other=[];
   if(active.key==='district'&&cards[id].colors.length>2){
     const ordered=orderedDestinations(me,active.choices,s.rules);
     const cut=Math.max(3,ordered.filter(item=>item.view.destination.current>0).length);
     choices=ordered.slice(0,cut).map(item=>[item.value,item.option]);other=ordered.slice(cut).map(item=>[item.value,item.option]);
   }
   let source='';
   if(active.key==='district'&&choices.length){
     const d=placementPreview(me,choices[0][1].move,s.rules),cost=actionCost(s,plan.mode);
     source='<div class="pick-origin">'+(d.source?placementRow(me,d.source,t('Move from','移出来源')):t('Source · your hand','来源 · 你的手牌')+' · '+esc(title(id)))+
       '<small>'+t('Action cost ','行动消耗 ')+cost+'</small></div>';
   }
   const more=other.length?'<details class="other-districts" data-ledger="other-'+id+'" '+(other.some(([v])=>v===active.chosen)?'open':'')+'><summary>'+t('Other available landmarks','其他可选地标')+' ('+other.length+')</summary><div class="pick-spread">'+other.map(renderPick).join('')+'</div></details>':'';
   spread='<section class="pick-section"><h3>'+esc(heading)+'</h3>'+source+'<div class="pick-spread">'+choices.map(renderPick).join('')+'</div>'+more+'</section>';
 }
 const hint=active?t('Choose ','选择')+axisLabel(active.key):t('Choose how to use this card','选择用牌方式');
 const result=ready?preview(s,me,ready.move,id):null;
 const cost=ready?actionCost(s,ready.move[0],ready.move[4]):null;
 const detail=ready?'<div class="draft-result" aria-live="polite">'+(result.body??('<div class="move-chips">'+result.chips+'</div><p>'+result.line+'</p>'))+(best?.index===ready.index?'<small class="rec-badge">'+tag(best.reason)+'</small>':'')+'</div>':'';
 const commit=ready?('data-do="move-'+ready.index+'" data-command="'+esc(JSON.stringify(ready.move))+'"'):'';
 const holdings=isTrade(plan.mode)?tradeHoldings(s,me,plan):'';
 const controls=(tip?'<p class="choice-tip">'+tip+'</p>':'')+modes+slots;
 const submit=footer(ready?result.heading:hint,commit+(!ready||disabled?' disabled':''),ready?(cost?cost+t(cost===1?' action':' actions',' 次行动'):t('Free action','不耗行动')):'',tools);
 return '<div class="play-layout'+(holdings?' trade-layout':'')+'"><div class="card-reference">'+print+holdings+'</div><div class="decision-well"><div class="draft-controls">'+controls+'</div><div class="play-draft">'+spread+detail+'</div></div></div>'+submit;
}
export function reactionLabel(s,k){
 const q=s.pending,charge=q.effect==='charge';
 if(k==='pay'&&!assets(by(s,q.reply)).length)return [t('Confirm no assets','确认无可付资产'),t('Settle this request for Ⓜ 0.','本次付款以 Ⓜ 0 结清。')];
 if(k==='pay')return [t('Choose payment','选择付款'),t('Pay from your bank or the property on your table.','从银行或桌面地产中选择付款资产。')];
 if(k==='no')return [t('Play a veto','打出拒绝牌'),q.blocked?t('Spend one veto to reinstate this request. The other player may counter.','用一张拒绝牌恢复这项要求，对方仍可反制。'):t('Spend one veto to block this request against you. They may counter.','用一张拒绝牌阻止针对你的要求，对方仍可反制。')];
 if(k==='pass')return q.blocked?[t('Let the veto stand','接受拒绝'),charge?t('Skip this payer. Any remaining opponents still respond.','跳过这位付款人，其余对手仍需依次回应。'):t('Cancel this deal. The properties stay with their owners.','取消这笔交易，地产归属维持原状。')]:[t('Stop countering','停止反制'),charge?t('The charge stands. Next choose payment.','收款要求生效，下一步选择付款资产。'):t('The request stands. Next resolve the deal.','交易要求恢复，下一步处理地产交割。')];
 return [q.effect==='swap'?t('Accept exchange','同意交换'):t('Transfer property','交付地产'),t('Apply the property changes shown above.','按上方预览交割地产。')];
}
function chargeTerms(q){
 if(q.rent){
   const {color,base,boost}=q.rent;
   return districtChip(color)+' '+M(base)+' × '+2**boost+' = <b>'+M(q.amount??q.due)+'</b>';
 }
 return cards[q.card]?esc(title(q.card)):'';
}
export function reactionPreview(s,viewer){
 const q=s.pending,source=by(s,q.from),other=by(s,q.targets[0]);
 if(q.effect==='charge')return '<div class="preview-headline"><span class="move-chips">'+playerChip(s,other)+' → '+playerChip(s,source)+'</span><p>'+t('Requested from this player','向此玩家索取')+' <b>'+M(q.amount)+'</b> · '+chargeTerms(q)+'</p></div>';
 return '<div class="preview-headline">'+tradeResult(s,source,other,q,viewer)+'</div>';
}
export function paymentMarkup(s,me,selected,disabled=false){
 const q=s.pending,receiver=by(s,q.from),all=assets(me),total=valueOf(all),due=q.amount,sum=valueOf(selected);
 const ok=validPay(s,me,selected);
 const suggested=suggestedPayment(me,due),equal=selected.length===suggested.length&&selected.every(id=>suggested.includes(id));
 const next=previewTransfer(receiver,me,q,selected);
 const balance=M(valueOf(me.bank))+' → '+M(valueOf(next.other.bank));
 const meter='<div class="bill-head"><span>'+t('Pay to','付给')+' '+playerChip(s,receiver)+'</span><span>'+chargeTerms(q)+'</span><b>'+t('Amount due','应付')+' '+M(due)+'</b></div>';
 function assetSpread(ids,bank){
   if(!ids.length)return '';
   return '<section class="pick-section"><h3>'+t(...(bank?['Your bank','我的银行']:['Your property','我的地产']))+'</h3><div class="pick-spread">'+ids.map(id=>{
     const g=groupOf(me,id),style=faceChoice(id,g?groupLabel(me,g):t('Bank','银行'));
     return paper({...style,tone:g?districts[g.color][2]:types.money[3],key:'pay',value:id,chosen:selected.includes(id),attrs:'data-pay="'+id+'"'});
   }).join('')+'</div></section>';
 }
 const suggestion='<button type="button" data-do="suggest-pay" class="suggest-payment">'+icon('adjust',16)+t('Suggested payment','推荐组合')+' · '+M(valueOf(suggested))+(equal?' ✓':'')+'</button>';
 const balanceNote=sum>due?t('Overpay ','多付 ')+M(sum-due)+t(' · no change',' · 不找零'):sum<due?t('Still owed ','尚差 ')+M(due-sum):t('Exact payment','金额刚好');
 const tip=!ok&&sum>=due?t('Remove redundant cards.','请退回多选的牌。'):total<due?t('All available assets settle the debt.','交付全部可付资产后结清。'):balanceNote;
 const propertyColors=selected.map(id=>groupOf(me,id)?.color).filter(Boolean),setLoss=score(me,s.rules)-score(next.other,s.rules);
 const detached=me.sets.flatMap(g=>g.build).filter(id=>next.other.bank.includes(id));
 const detachment=detached.length?'<p>'+esc(detached.map(title).join(' + '))+' → '+t('your bank','你的银行')+'</p>':'';
 const stats='<details class="pick-details payment-impact" data-ledger="payment"><summary>'+t('After payment','付款后')+' · '+t('Your bank','我的银行')+' '+balance+(setLoss>0?' · '+t('Sets lost ','失去成套 ')+setLoss:'')+'</summary>'+(propertyColors.length?districtChanges(s,me.id,receiver,me,next,propertyColors):'<p>'+scoreLine(me,next.other,s.rules)+' · '+scoreLine(receiver,next.source,s.rules)+'</p>')+detachment+'</details>';
 const other=s.moves.some(m=>m[0]==='no')?'<button type="button" class="other-response" data-do="react">'+t('Other responses','其他回应')+'</button>':'';
 return meter+'<div class="pay-tools">'+suggestion+other+'</div><small class="pay-reason">'+t('Least overpayment, then protect your properties.','优先少多付，同额时优先保留地产。')+'</small>'+assetSpread(all.filter(id=>me.bank.includes(id)),true)+assetSpread(all.filter(id=>!me.bank.includes(id)),false)+stats+
   footer(t('Pay ','支付 ')+M(sum),'data-do="submitPay" '+(ok&&!disabled?'':'disabled'),'<span role="status">'+selected.length+t(' selected',' 张已选')+' · '+tip+'</span>');

}

export function receiptDetails(s){
 const list=s.receipts||[];
 if(!list.length)return '<p>'+t('Your completed payments and trades will appear here.','已完成的收付款与地产交割会记录在这里。')+'</p>';
 const route=(sender,receiver,items)=>'<p class="receipt-route">'+playerChip(s,by(s,sender))+' → '+playerChip(s,by(s,receiver))+'</p>'+(items.length?items.map(([id,zone])=>'<div class="receipt-item">'+(zone==='bank'?chip(types.money[3],t('Bank','银行'),'bank'):cards[id].type==='deed'?'':districtChip(zone))+' <span>'+cardMark(id,18)+esc(faceTitle(id))+'</span> <b>'+M(cards[id].value)+'</b></div>').join(''):'<p>'+t('No payable assets.','没有可支付的资产。')+'</p>');
 return [...list].reverse().map(r=>'<article class="receipt"><strong>'+t('Turn ','回合 ')+r.round+' · '+(r.effect==='charge'?t('Payment','付款')+' '+M(valueOf(r.received.map(([id])=>id)))+' / '+M(r.due):verb(r.effect))+'</strong>'+(r.effect==='charge'&&r.card!=null?'<div>'+chargeTerms(r)+'</div>':'')+route(r.from,r.to,r.received)+(r.returned.length?route(r.to,r.from,r.returned):'')+'</article>').join('');
}

export function responseOptions(s,m,disabled){
 if(!s.moves.length)return '';
 const only=s.moves.length===1;
 const selected=only&&m.response===undefined?s.moves[0]:s.moves.find(o=>JSON.stringify(o)===m.response);
 const picks=s.moves.map(move=>{
   const k=move[0],[label,sub]=reactionLabel(s,k);
   const art=k==='no'?cardMark(move[1],42):icon(k==='pay'?'bank':k==='accept'?'repeat':'check',34);
   return paper({key:'response',value:JSON.stringify(move),label,sub,art,tone:k==='no'?'#cc8f86':'#98bba4',chosen:move===selected,attrs:disabled?'disabled':''});
 }).join('');
 const index=s.moves.indexOf(selected),attrs=selected?'data-do="response-'+index+'" data-command="'+esc(JSON.stringify(selected))+'"':'';
 return '<div class="pick-spread response-spread">'+picks+'</div>'+footer(selected?reactionLabel(s,selected[0])[0]:t('Choose a response','选择回应'),attrs+(!selected||disabled?' disabled':''),'');
}

export function capturePicks(root){
 const before=new Map();
 for(const b of root.querySelectorAll('[data-pick-key]')){
   before.set(JSON.stringify([b.dataset.pickKey,b.dataset.pickValue]),b.getAttribute('aria-pressed'));
 }
 return before;
}
export function animatePicks(root,before){
 if(reducedMotion()||!Element.prototype.animate)return;
 for(const b of root.querySelectorAll('[data-pick-key]')){
   const state=b.getAttribute('aria-pressed'),old=before.get(JSON.stringify([b.dataset.pickKey,b.dataset.pickValue]));
   if(state===old)continue;
   const surface=b.querySelector('.pick-paper')||b;
   const pose=on=>on?'translateY(-5px) rotate(-1.4deg)':'translateY(0) rotate(0)';
   const first=old===undefined?'translateY(7px) rotate(2deg)':pose(old==='true');
   const last=b.classList.contains('pick-card')?pose(state==='true'):'none';
   surface.animate([{transform:first,opacity:old===undefined ? .6 : 1},{transform:last,opacity:1}],{duration:210,easing:'cubic-bezier(.2,.85,.25,1)'});
 }
}

// When the next choice opens, send the picked card to its place in the draft.
export function tuckPick(sheet,pick,from){
 if(!from||!pick.classList.contains('pick-card')||reducedMotion()||!Element.prototype.animate)return;
 const key=pick.dataset.pickKey;
 const slot=Array.from(sheet.querySelectorAll('[data-pick-key="axis"]')).find(el=>el.dataset.pickValue===key);
 if(!slot||sheet.querySelector('.pick-spread [data-pick-key="'+key+'"]'))return;
 const to=slot.getBoundingClientRect(),ghost=pick.firstElementChild.cloneNode(true);
 ghost.classList.add('pick-ghost');ghost.setAttribute('aria-hidden','true');
 Object.assign(ghost.style,{top:from.top+'px',left:from.left+'px',width:from.width+'px',height:from.height+'px'});
 ghost.style.setProperty('--tone',pick.style.getPropertyValue('--tone'));sheet.append(ghost);
 const dx=to.left+to.width/2-from.left-from.width/2,dy=to.top+to.height/2-from.top-from.height/2;
 const animation=ghost.animate([{transform:'scale(1)',opacity:.95},{transform:'translate('+dx+'px,'+dy+'px) scale(.23) rotate(-5deg)',opacity:0}],{duration:245,easing:'cubic-bezier(.25,.72,.35,1)'});
 animation.finished.catch(()=>{}).finally(()=>ghost.remove());
}
