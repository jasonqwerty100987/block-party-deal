import {paintEstate} from './table-model.js';
import {rent} from './game.js';
import {dName,t} from './ui.js';
import {estateCounts,estateMotion} from './estate-state.js';
import {reducedMotion,watchMotion} from './motion.js';
import {districtSigns} from './estate-labels.js';

export function tabletopCamera(canvas,select,role){
  const signs=districtSigns(canvas);
  let forecast='',yaw=0,start=null,dragged=false,targets=[],snapshot,playerId,revision,locale,motion,previous=null,frame=0;
  let idleTimer=0,layoutDirty=true,measureDirty=true,framing=null,beforeRevision=null;
  function startMotion(transition){
    const lead=['upgrade','build','bank','pay'].includes(transition.kind)?220:0;
    return {...transition,start:performance.now()+lead};
  }
  function positionDraft(){
    const marker=canvas.parentElement.querySelector('.draft-landing');
    if(!marker)return;
    const at=targets.find(t=>t.key==='empty-'+playerId);
    marker.hidden=!at;
    if(at){marker.style.left=at.x+'px';marker.style.top=at.y+'px';}
  }
  const redraw=(now)=>{
    frame=0;
    clearTimeout(idleTimer);
    if(!snapshot||!canvas.isConnected||document.hidden)return;
    const started=performance.now();
    const hadMotion=!!motion;
    const progress=motion?(now-motion.start)/motion.duration:1;
    if(progress>=1||reducedMotion())motion=null;
    const transition=motion?{...motion,progress:Math.max(0,progress)}:null;
    if(measureDirty){framing=signs.measure();measureDirty=false;}
    const time=reducedMotion()?0:now/1000;
    const paint=()=>paintEstate(canvas,snapshot,playerId,yaw,transition,role,time,framing)||[];
    targets=paint();
    if(layoutDirty||hadMotion){
      layoutDirty=false;
      if(!signs.place(targets,framing?.packed)&&framing){
        framing.packed=true;targets=paint();signs.place(targets,true);
      }
      positionDraft();
    }
    if(motion)schedule();
    else if(!reducedMotion()){
      // Sparse streets can turn smoothly. Dense streets leave more time for taps and card transitions.
      const drawTime=performance.now()-started;
      idleTimer=setTimeout(queueFrame,Math.min(160,Math.max(50,drawTime*8)));
    }
  };
  function queueFrame(){if(!frame&&!document.hidden)frame=requestAnimationFrame(redraw);}
  function schedule(){
    clearTimeout(idleTimer);
    layoutDirty=true;
    queueFrame();
  }
  const resize=new ResizeObserver(()=>{measureDirty=true;schedule();});
  resize.observe(canvas);
  document.addEventListener('visibilitychange',schedule);
  const unwatch=watchMotion(schedule);
  function point(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    dragged=false;start={...point(e),id:e.pointerId,yaw,drag:false};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointerleave=()=>hover(null);
  canvas.onpointermove=e=>{
    if(!start&&e.pointerType==='mouse'){hover(hitAt(point(e)));return;}
    if(start?.id!==e.pointerId)return;
    const p=point(e),dx=p.x-start.x;
    if(Math.abs(dx)>5||Math.abs(p.y-start.y)>6)start.drag=true;
    if(start.drag){if(framing)framing.packed=false;yaw=start.yaw+dx*0.45;canvas.classList.add('dragging');schedule();}
  };
  const clear=()=>{start=null;canvas.classList.remove('dragging');};
  canvas.onpointercancel=()=>{dragged=true;clear();};
  canvas.onlostpointercapture=clear;
  canvas.onpointerup=e=>{
    if(start?.id!==e.pointerId)return;
    dragged=start.drag;clear();
  };
  canvas.onclick=e=>{
    if(dragged)return;
    const target=hitAt(point(e));
    if(target)select(target.key);
  };
  function hitAt(p){
    let best=null,distance=Infinity;
    for(const target of targets){
      if(target.departed||target.anchorOnly)continue;
      const d=Math.hypot(p.x-target.x,p.y-target.y);
      if(d<=target.r&&d<distance){distance=d;best=target;}
    }
    return best;
  }
  function hover(target){
    canvas.classList.toggle('over-piece',!!target);
    const player=snapshot?.players.find(p=>p.id===playerId),key=target?.key;
    let label='';
    if(key==='deck')label=t('Draw pile','摸牌堆')+' · '+snapshot.deck;
    else if(key==='discardPile')label=t('Discard pile','弃牌区')+' · '+(snapshot.discard?.length??'—');
    else if(key?.startsWith('bank-'))label=player.name+' · '+t('Bank','银行');
    else if(key?.startsWith('seat-'))label=player.name+' · '+t('Assets','资产明细');
    else if(key?.startsWith('group-')){
      const g=player.sets.find(g=>g.gid===Number(key.slice(6)));
      if(g)label=dName(g.color)+' · '+t('Rent','租金')+' Ⓜ '+rent(g);
    }
    if(canvas.title!==label)canvas.title=label;
  }
  return {
    update(s,id,events=[]){
      const switched=id!==playerId;
      if(switched){playerId=id;targets=[];motion=null;hover(null);}
      const changed=s.rev!==revision;
      if(switched||changed||locale!==document.documentElement.lang)measureDirty=true;
      if(changed){
        const continuous=revision!=null&&s.rev===revision+1;
        beforeRevision=continuous?previous:null;
        const nextMotion=!document.hidden&&!reducedMotion()?estateMotion(s,id,events,beforeRevision):null;
        if(nextMotion)motion=startMotion(nextMotion);
        else if(!continuous||switched||document.hidden||reducedMotion())motion=null;
        previous=estateCounts(s);
        revision=s.rev;
      }
      snapshot=s;
      if(switched||changed)layoutDirty=true;
      if(switched||changed&&events.length){cancelAnimationFrame(frame);redraw(performance.now());}
      else if(changed||locale!==document.documentElement.lang||forecast!==(canvas.parentElement.querySelector('.plot-forecast')?.textContent||''))schedule();
      forecast=canvas.parentElement.querySelector('.plot-forecast')?.textContent||'';
      locale=document.documentElement.lang;positionDraft();
    },
    replay(events){
      if(!snapshot||document.hidden||reducedMotion())return;
      const sameAction=events.some(e=>e.id===revision);
      const transition=estateMotion(snapshot,playerId,events,sameAction?beforeRevision:null);
      if(transition){
        motion=startMotion(transition);layoutDirty=true;cancelAnimationFrame(frame);redraw(performance.now());
      }
    },
    targetRect(key){
      const box=canvas.getBoundingClientRect(),hit=targets.find(t=>t.key===key);
      if(!box.width||!box.height||!hit)return null;
      return new DOMRect(box.left+hit.x-hit.r,box.top+hit.y-hit.r,hit.r*2,hit.r*2);
    },
    rotate(step){if(framing)framing.packed=false;yaw=(yaw+step)%360;schedule();},
    dispose(){clearTimeout(idleTimer);cancelAnimationFrame(frame);resize.disconnect();unwatch();document.removeEventListener('visibilitychange',schedule);}
  };
}
