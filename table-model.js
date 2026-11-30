import {cards,districts} from './game.js';
import {parcelOrder,districtPriority,streetGrid} from './estate-state.js';

const orders=new WeakMap();

const floor=8, tau=Math.PI*2;
const ownStone=['#e1cfaa','#b5ab92','#f7e7c6'];
const copper=['#589789','#407c73','#87b3a0'];
const slate=['#6d8587','#536b71','#91a29a'];
const clay=['#ce835c','#a8664d','#e4a378'];
const brass=['#c69b51','#a37d43','#f0d997'];
const paving=['#aeaaa0','#908d86','#dfd8be'];
const seatPaint=[copper,clay,['#ad8ba4','#876e8d','#c9aeca'],slate,['#c6aa68','#9b8558','#e3cb8b']];
const heights={brown:36,sky:39,pink:26,orange:24,red:28.5,yellow:40.5,green:21,blue:38.5,rail:19.6,utility:33};
function blend(hex,apart,toward){
  const rgb=Number.parseInt(hex.slice(1),16);
  const end=Number.parseInt(toward.slice(1),16);
  return '#'+[16,8,0].map(shift=>{
    const base=rgb>>shift&255,target=end>>shift&255;
    return Math.round(base+(target-base)*apart).toString(16).padStart(2,'0');
  }).join('');
}
const finishes=Object.fromEntries(Object.entries(districts).map(([key,[,,color]])=>{
  // The lit elevation carries the printed deed ink. Shadow and roof finishes
  // share that pigment even when an upgrade adds brass, planting or a hotel sign.
  const wall=[color,blend(color,.25,'#29333b'),blend(color,.34,'#faf1dd')];
  const cap=[blend(color,.14,'#3a3441'),blend(color,.39,'#262a35'),color];
  const plinth=[color,wall[1],blend(color,.58,'#fbf3dd')];
  return [key,{wall,cap,plinth}];
}));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=t=>t*t*(3-2*t);
const stage=(t,lo,hi)=>ease(clamp((t-lo)/(hi-lo),0,1));
function rectangle(x,y,w,d,z,chamfer=0){
  if(!chamfer)return [[x-w,y-d,z],[x+w,y-d,z],[x+w,y+d,z],[x-w,y+d,z]];
  const c=Math.min(chamfer,w,d);
  return [[-w+c,-d],[w-c,-d],[w,-d+c],[w,d-c],[w-c,d],[-w+c,d],[-w,d-c],[-w,-d+c]].map(([u,v])=>[x+u,y+v,z]);
}
function oval(x,y,z,rx,ry,n=16,offset=0){
  return Array.from({length:n},(_,i)=>[x+rx*Math.cos(offset+tau*i/n),y+ry*Math.sin(offset+tau*i/n),z]);
}

export function paintEstate(canvas,snapshot,playerId,yaw=0,motion=null,role='own',seconds=0,signs=null){
  const ctx=canvas.getContext('2d'),width=canvas.clientWidth,height=canvas.clientHeight;
  if(!ctx||width<2||height<2)return [];
  const ratio=Math.min(2,globalThis.devicePixelRatio||1);
  const px=Math.round(width*ratio),py=Math.round(height*ratio);
  if(canvas.width!==px)canvas.width=px;
  if(canvas.height!==py)canvas.height=py;
  ctx.setTransform(px/width,0,0,py/height,0,0);ctx.clearRect(0,0,width,height);
  ctx.lineJoin='round';ctx.lineCap='round';
  const player=snapshot.players?.find(p=>p.id===playerId);
  if(!player)return [];
  const mine=role==='own',seat=Math.max(0,snapshot.players.indexOf(player));
  const accent=seatPaint[seat%seatPaint.length],plots=player.sets||[];
  const bankVisible=Array.isArray(player.bank)&&(mine||snapshot.rules?.publicBank!==false);
  const balance=bankVisible?player.bank.reduce((n,id)=>n+(cards[id]?.value||0),0):0;
  const motionHere=motion?.player===playerId?motion:null;
  let buildingCard=motionHere?.card;
  if(motionHere?.kind==='build'&&buildingCard==null){
    const recent=snapshot.log?.findLast(entry=>entry[0]==='played'&&entry[1]===player.name&&(entry[2]==='house'||entry[2]==='hotel'));
    buildingCard=recent?.[3];
  }
  const phase=clamp(motionHere?.progress??1,0,1);
  const wave=motionHere?Math.sin(phase*Math.PI):0;
  const aspect=width/height;
  let owners=orders.get(canvas);
  if(!owners){owners=new Map();orders.set(canvas,owners);}
  const prior=owners.get(playerId)||[];
  const ranked=[...plots].sort(districtPriority);
  const ordered=parcelOrder(phase<1?prior:[],ranked,phase<1?motionHere?.departed:[]);
  if(phase===1||!prior.length)owners.set(playerId,ordered.map(({g})=>g.gid));
  const population=ordered.length;
  const maxColumns=population<=3?3:clamp(Math.floor(aspect*1.65),3,8);
  const hasGhost=ordered.some(entry=>entry.departed);
  const grid=hasGhost&&signs?streetGrid(population,width):signs;
  const rows=grid?.rows??Math.max(1,Math.ceil(population/maxColumns));
  const columns=grid?.columns??Math.max(1,Math.ceil(population/rows));
  const angle=(Number.isFinite(yaw)?yaw:0)*Math.PI/180;
  const co=Math.cos(angle),si=Math.sin(angle);
  const tag=signs?.tagHeight??0;
  const extraLanes=population>3?Math.max(1,(signs?.lanes??1)-1):0;
  const sideSpace=tag*extraLanes*Math.abs(si);
  const signSpace=signs?Math.min(signs.packed?tag*signs.lanes+6:tag+sideSpace,Math.max(0,height-16)):0;
  // Give each street enough depth for a roof sign and a façade. Wide, shallow
  // tables spread their lots horizontally without stretching individual models.
  const streetGap=signs?.packed?0:tag;
  const unit=Math.max(.30,(height-signSpace-10-(rows-1)*streetGap)/(52*rows));
  const slot=signs&&population>=3?clamp((width-14)/(columns+.75)/unit,46,175):population<=3?52:46;
  const spacing=signs&&rows>1?Math.max(43,(streetGap/unit+38)/.50):35;
  const spread=aspect>=2.6;
  const stagger=rows>1?slot*.17:0;
  const minX=-slot/2-6,fieldRight=(columns-.5)*slot+stagger;
  const bankX=fieldRight+25,bankY=mine&&!spread?-13:-3;
  const stationX=spread?bankX+45:bankX,stationY=spread?1:20;
  const maxX=mine&&spread?stationX+23:bankX+23;
  const center=(minX+maxX)/2,boardW=(maxX-minX)/2;
  const boardD=Math.max((rows-1)*spacing/2+22,mine&&!spread?34:22);
  const seatX=minX+4,seatY=population?boardD-9:-boardD+5;
  const slotAt=i=>{
    const row=Math.floor(i/columns);
    return {x:(i%columns)*slot+(row%2?stagger:0),y:(row-(rows-1)/2)*spacing-2};
  };
  const travel=phase<1&&!motionHere?.departed?.length?stage(phase,.60,1):0;
  const cells=(population?ordered:[{g:null}]).map((entry,i)=>{
    const start=slotAt(i);
    if(!travel||!entry.g)return {...entry,...start};
    const end=slotAt(ranked.findIndex(g=>g.gid===entry.g.gid));
    return {...entry,x:start.x+(end.x-start.x)*travel,y:start.y+(end.y-start.y)*travel};
  });
  const parcels=cells.filter(cell=>cell.g);
  // Both streets face the player. A low elevation shows roof depth without twisting the façades.
  const pitch=rows>1?(signs ? .50 : .43):clamp(.24+height/width*.18,.27,.35),rise=Math.sqrt(1-pitch*pitch);
  const depth=(x,y)=>x*si+y*co;
  const project=([x,y,z])=>[x*co-y*si,depth(x,y)*pitch-z*rise];
  const bounds=[...rectangle(center,0,boardW,boardD,0,4),...rectangle(center,0,boardW,boardD,floor+2,4),
    ...rectangle(bankX,bankY,16,10,floor+30),
    ...parcels.flatMap(({x,y,g})=>{
      // Frame the skyline on the table, including either end of an animated upgrade.
      const change=motionHere?.lots?.find(lot=>lot.gid===g.gid)??(motionHere?.gid===g.gid?motionHere:null);
      const deeds=Math.max(g.cards.length,change?.fromCount||0,change?.toCount||0);
      const additions=g.build.reduce((h,id)=>h+(cards[id].type==='hotel'?7.5:4.2),0);
      const roof=floor+1.25+(heights[g.color]+Math.max(0,deeds-1)*4.35+additions)*.79;
      return rectangle(x,y,Math.min(slot*.39,19),9,roof);
    }),
    ...rectangle(seatX,seatY,2.5,2.5,floor+17)].map(project);
  const bx=bounds.map(v=>v[0]),by=bounds.map(v=>v[1]);
  const left=Math.min(...bx),right=Math.max(...bx),top=Math.min(...by),bottom=Math.max(...by);
  const scale=Math.min((width-14)/(right-left),(height-signSpace-13)/(bottom-top));
  if(scale<=0)return [];
  const ox=(width-scale*(left+right))*.5,oy=(height+signSpace-scale*(top+bottom))*.5-2;
  const screen=p=>{const [x,y]=project(p);return [ox+x*scale,oy+y*scale];};
  let ceiling=Infinity;
  function path(points,fill,stroke,weight=.45,closed=true){
    if(ceiling!==Infinity&&points.some(p=>p[2]>ceiling)){
      if(points.every(p=>p[2]>ceiling))return;
      const cut=(a,b)=>{
        const t=(ceiling-a[2])/(b[2]-a[2]);
        return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,ceiling];
      };
      if(!closed){
        ctx.beginPath();
        for(let j=1;j<points.length;j++){
          const a=points[j-1],b=points[j],aIn=a[2]<=ceiling,bIn=b[2]<=ceiling;
          if(!aIn&&!bIn)continue;
          ctx.moveTo(...screen(aIn?a:cut(a,b)));ctx.lineTo(...screen(bIn?b:cut(a,b)));
        }
        ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(.36,weight*scale);ctx.stroke();return;
      }
      const clipped=[];
      let a=points.at(-1);
      for(const b of points){
        if((a[2]<=ceiling)!==(b[2]<=ceiling))clipped.push(cut(a,b));
        if(b[2]<=ceiling)clipped.push(b);
        a=b;
      }
      points=clipped;
    }
    ctx.beginPath();
    points.forEach((p,i)=>{const [x,y]=screen(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
    if(closed)ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(.36,weight*scale);ctx.stroke();}
  }
  const line=(p,c,w=.5)=>path(p,null,c,w,false);
  function loft(low,high,palette,edge){
    for(let i=0;i<low.length;i++){
      const j=(i+1)%low.length,dx=low[j][0]-low[i][0],dy=low[j][1]-low[i][1];
      if(dy*si-dx*co>=0)path([low[i],low[j],high[j],high[i]],dy-dx*.7>0?palette[0]:palette[1],edge,.33);
    }
    path(high,palette[2],edge,.38);
  }
  const block=(x,y,w,d,z,h,p,c=0,edge)=>loft(rectangle(x,y,w,d,z,c),rectangle(x,y,w,d,z+h,c),p,edge);
  const flat=(x,y,w,d,z,c,fill,stroke,lw)=>path(rectangle(x,y,w,d,z,c),fill,stroke,lw);
  function shapeShadow(x,y,w,d,h){
    // Late afternoon shadows fall onto the ground before any vertical geometry.
    const lo=rectangle(x,y,w,d,floor+.23,1.4),hi=lo.map(([u,v,z])=>[u+h*.24,v+h*.14,z]);
    path([lo[0],lo[1],hi[1],hi[2],hi[3],lo[3]],'#263f4538');
    path(oval(x+.7,y+1,floor+.24,w+1.5,d+.8,24),'#283c4224');
  }
  const objects=[],targets=[];
  function add(x,y,draw){objects.push({order:depth(x,y),draw});}
  function hit(x,y,z,r,key,labelAnchor=false){
    const [cx,cy]=screen([x,y,z]),target={x:cx,y:cy,r:Math.max(11,r*scale),key};
    if(labelAnchor)target.labelAnchor=true;
    targets.push(target);
  }
  function faces(x,y,w,d,draw){
    for(const axis of [0,1]){
      const facing=axis===0?co:si;
      if(Math.abs(facing)<.035)continue;
      const sign=Math.sign(facing),span=axis===0?w:d;
      const at=(u,z,offset=0)=>axis===0?[x+u,y+sign*(d+offset),z]:[x+sign*(w+offset),y+u,z];
      draw(at,span,axis);
    }
  }
  function arcade(at,u,z,w,h,arch,color){
    const p=[at(u-w,z),at(u+w,z),at(u+w,z+h-arch)];
    if(arch){
      for(let i=1;i<=8;i++){const b=Math.PI*i/8;p.push(at(u+Math.cos(b)*w,z+h-arch+Math.sin(b)*arch));}
    }else p.push(at(u-w,z+h));
    path(p,color);
  }
  function marker(x,y,z,text,bg,fg='#fff7da'){
    const [sx,sy]=screen([x,y,z]),font=clamp(scale*6.3,8,12);
    ctx.save();ctx.font='bold '+font+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    const w=ctx.measureText(text).width+font*.8,h=font*1.45;
    ctx.beginPath();ctx.roundRect(sx-w/2,sy-h/2,w,h,Math.min(3,h/4));
    ctx.fillStyle=bg;ctx.fill();ctx.strokeStyle='#cbb88b';ctx.lineWidth=.65;ctx.stroke();
    ctx.fillStyle=fg;ctx.fillText(text,sx,sy+.3);ctx.restore();
    return w/2;
  }
  function tree(x,y,r,h,seed){
    shapeShadow(x,y,r*.8,r*.7,h);
    add(x,y,()=>{
      block(x,y,1,1,floor+.4,h*.75,['#a27e54','#836c4e','#a78c61'],.35);
      const z=floor+h;
      const lower=oval(x,y,z-r*.52,r*.78,r*.73,9,seed);
      const equator=oval(x-.35,y,z,r,r*.9,9,seed);
      const crown=oval(x-r*.12,y-r*.1,z+r*.64,r*.62,r*.52,9,seed);
      const top=oval(x-r*.19,y-r*.12,z+r*.91,r*.2,r*.17,9,seed);
      const shades=seed>1?['#779c73','#548575','#97b780']:['#759f7b','#51856f','#96b990'];
      loft(lower,equator,shades);loft(equator,crown,shades);loft(crown,top,shades);
    });
  }
  function streetLamp(x,y){
    add(x,y,()=>{
      line([[x,y,floor+.5],[x,y,floor+8.4]],'#405d5a',.72);
      const [sx,sy]=screen([x,y,floor+9.15]);ctx.beginPath();ctx.arc(sx,sy,1.25*scale,0,tau);
      ctx.fillStyle='#f9df9e';ctx.fill();ctx.strokeStyle='#8d8466';ctx.lineWidth=.4*scale;ctx.stroke();
    });
  }
  function car(x,y,color){
    shapeShadow(x,y,5,2,2.4);add(x,y,()=>{
      block(x,y,4.3,1.8,floor+.2,.8,['#4d5b55','#4d5850','#65736e'],.9);
      block(x,y,4.7,1.95,floor+1,1.35,color,1);
      loft(rectangle(x-.2,y,2.9,1.7,floor+2.35,.6),rectangle(x-.4,y,2.1,1.38,floor+3.8,.6),['#607e83','#536c71',color[2]]);
    });
  }
  function streetcar(y){
    const left=minX+13,right=maxX-13;
    const trip=4+(right-left)/52;
    const leg=(seconds/trip+.23+seat*.58)%2;
    const journey=1-Math.abs(1-leg);
    // Slow down only near either terminus. A stop still reads as a passing car on a small screen.
    const terminal=Math.min(journey,1-journey),ramp=.075;
    const travel=(terminal<ramp?terminal*terminal/(2*ramp):terminal-ramp/2)/(1-ramp);
    const x=left+(right-left)*(journey<.5?travel:1-travel);
    const z=floor+.52;
    for(const v of [-1.6,1.6])line([[minX+4,y+v,z-.30],[maxX-4,y+v,z-.30]],'#717e74',.38);
    shapeShadow(x,y,8.1,2.45,6);
    add(x,y,()=>{
      block(x,y,7.4,2.1,z,.94,slate,.7);
      block(x,y,8.1,2.6,z+.84,2.04,['#bd513a','#8e3933','#dd7955'],.85);
      block(x,y,7.8,2.43,z+2.85,3.35,['#e4bb78','#cc965e','#f1d499'],.68);
      faces(x,y,7.8,2.44,(at,span,axis)=>{
        const panes=axis?2:5,step=(span*2-1.4)/panes;
        for(let i=0;i<panes;i++){
          const u=-span+.76+step*(i+.5),w=step*.39;
          path([at(u-w,z+3.45),at(u+w,z+3.45),at(u+w,z+5.66),at(u-w,z+5.66)],'#365762');
        }
        if(axis)line([at(-.45,z+1.89),at(.45,z+1.89)],'#ffedac',.84);
      });
      block(x,y,8.2,2.67,z+6.12,.7,['#763f36','#593a36','#a95841'],.8);
      line([[x-2.2,y,z+6.9],[x+.5,y,z+8.35],[x+2.2,y,z+6.9]],'#54665f',.48);
    });
  }
  // A short stone promenade joins only the lots that exist, the vault and the piles.
  ctx.save();ctx.shadowColor='#3a493b73';ctx.shadowBlur=scale*4.5;ctx.shadowOffsetY=scale*2.6;
  path(rectangle(center,0,boardW-3,boardD-3,.2,5),'#787e6750');ctx.restore();
  loft(rectangle(center,0,boardW-3,boardD-3,.3,5),rectangle(center,0,boardW-1,boardD-1,2.7,5),['#a4a293','#878b80','#bbb8a1']);
  block(center,0,boardW-1,boardD-1,2.7,1,brass,5);
  loft(rectangle(center,0,boardW-1,boardD-1,3.7,5),rectangle(center,0,boardW,boardD,6.5,5),['#cdc8ad','#b4b19a','#dfd7bc']);
  block(center,0,boardW,boardD,6.5,1.5,['#dfd7b9','#c8c3aa','#ebe2c6'],5);
  flat(center,0,boardW-1.2,boardD-1.1,floor+.04,4,'#d9dac2','#bdbca5',.4);
  const promenade=boardD-(mine&&!spread?3.2:5.3);
  flat(center,promenade,boardW-3,2.65,floor+.12,1.8,'#a4b1a6');
  for(let u=minX+8;u<maxX-4;u+=11)line([[u,promenade-2.55,floor+.15],[u,promenade+2.55,floor+.15]],'#c2c8af',.45);
  streetcar(promenade);
  if(rows>1){
    for(let row=1;row<rows;row++){
      const avenue=(row-rows/2)*spacing-2;
      flat((fieldRight+minX)/2,avenue,(fieldRight-minX)/2-2,3,floor+.12,1,'#83938f');
      for(let u=minX+5;u<fieldRight-4;u+=12)
        line([[u,avenue,floor+.16],[u+4.4,avenue,floor+.16]],'#ede3b9',.48);
      car(Math.min(20,fieldRight-6),avenue+.8,accent);
    }
  }
  for(const {x,y,g,departed} of cells){
    const w=slot*.448,d=13;
    flat(x,y,w,d,floor+.19,2.1,'#b0bea2','#9da990',.62);
    flat(x,y,w-1.2,d-1.1,floor+.22,1.35,g?'#c4ccac':'#b7c59c');
    if(g)flat(x,y+d-1.55,w-1.7,1.25,floor+.27,.6,departed?'#bab69c':districts[g.color][2]);
    else {
      for(const dx of [-1,1])for(const dy of [-1,1]){
        const u=x+dx*(w-2.7),v=y+dy*(d-2.7);
        line([[u-dx*3,v,floor+.29],[u,v,floor+.29],[u,v-dy*3,floor+.29]],'#ece5bf',.67);
      }
      for(let k=-2;k<=2;k++)line([[x+k*6-3.3,y-10,floor+.24],[x+k*6+4,y+9,floor+.24]],'#c4cead',1.3);
    }
  }
  const zh=(canvas.ownerDocument?.documentElement.lang||'').startsWith('zh');
  if(!population){
    const [cx,cy]=screen([0,-2,floor+1.8]);
    targets.push({x:cx,y:cy,r:Math.max(11,13*scale),key:'empty-'+playerId,anchorOnly:true});
    add(0,-2,()=>marker(0,-2,floor+1.8,zh?'尚无地产':'No properties','#61795e'));
  }
  add(seatX,seatY,()=>{
    block(seatX,seatY,2,2,floor+.23,1.6,ownStone,.4);
    block(seatX,seatY,.7,.7,floor+1.7,7.8,slate,.2);
    marker(seatX,seatY,floor+11,'P'+(seat+1),accent[1]);
  });
  hit(seatX,seatY,floor+11,7,'seat-'+playerId);
  tree(population?minX+4.7:fieldRight-5,-boardD+5.1,3.25,7.1,.35);
  tree(maxX-5,Math.min(boardD-8,bankY+13),3.1,6.4,1.8);
  for(let col=1;col<columns;col++){
    tree((col-.5)*slot,-boardD+5.3,3.3,7.1,.65*col);
    streetLamp((col-.5)*slot,promenade-1.8);
  }
  streetLamp(bankX-19,promenade-1.5);
  const lanternGlass=['#659a9f','#45717c','#b3d8c8'], foliage=['#63a77a','#3c795f','#a8ca82'];
  const hotelRoof=['#bc5142','#90443f','#e6875a'],warmGlass='#ffd786', darkGlass='#325766';
  function landmark({g,x,y,departed=false,intact=false}){
    const type=g.color,capacity=districts[type][3].length,owned=g.cards.length;
    const change=departed?null:motionHere?.lots?.find(lot=>lot.gid===g.gid)
      ??(motionHere?.gid===g.gid?motionHere:null);
    const growing=change?.kind==='upgrade'||change?.kind==='downgrade';
    const n=growing?change.fromCount+(change.toCount-change.fromCount)*stage(phase,.07,.86):owned;
    const fresh=growing&&change.fromCount===0;
    const incoming=!departed&&motionHere?.incoming?.includes(g.gid);
    const completion=growing&&change.kind==='upgrade'&&change.fromCount<capacity&&change.toCount>=capacity;
    const time=seconds+g.gid*.41;
    const peak=heights[type];
    let house=0,hotel=0,building='';
    for(const id of g.build){
      const kind=cards[id].type;
      const moving=motionHere?.kind==='build'&&(motionHere.gid==null||motionHere.gid===g.gid)&&(buildingCard===id||buildingCard===kind||buildingCard==null&&kind===cards[g.build.at(-1)].type);
      const t=moving?stage(phase,.09,.83):1;
      if(kind==='house')house=t;
      else if(kind==='hotel')hotel=t;
      if(moving)building=kind;
    }
    const finished=n>=capacity-.0001,detail=Math.max(1,Math.floor(n+.0001));
    const sx=Math.min(slot*.419,22)/12,sy=1.2,sz=.79;
    const h0=floor+.45,foundation=sz*(fresh?stage(phase,0,.19):1);
    // Existing floors stay put. A new, storey-height arcade is assembled between
    // the foundation and the landmark's original structure, raising its roofline.
    const levels=Math.max(0,n-1),story=4.35,under=h0+foundation;
    const base=under+sz*(story*levels+4.2*house+2.8*hotel);
    const warm=building==='hotel'?stage(phase,.51,.80):hotel;
    const crown=building==='hotel'?stage(phase,.70,.97):hotel;
    const crest=peak+4.7*crown;
    const cut=fresh&&phase<.90?under+sz*(crest+1)*stage(phase,.13,.9):Infinity;
    if(departed)x-=stage(phase,.1,.91)*(intact?5.6:2.4);
    if(incoming)x+=(1-stage(phase,.04,.82))*5.3;
    const opacity=departed?1-stage(phase,.10,.86):incoming?(.33+.67*stage(phase,.02,.80)):1;
    const point=([u,v,t])=>[x+u*sx,y+v*sy,base+t*sz];
    const key='group-'+g.gid;
    if(departed){
      const [cx,cy]=screen([x,y,base+sz*peak*.43]);
      targets.push({x:cx,y:cy,r:Math.max(11,12*scale),key,departed:true});
    }else{
      hit(x,y,Math.min(cut,base+sz*peak*.43),Math.min(slot*.30,13),key);
      hit(x,y+7.5,floor+.5,Math.min(slot*.28,10),key);
      hit(x,y,Math.min(cut,base+sz*crest),7,key,true);
    }
    if(opacity<=0||fresh&&phase===0)return;
    const {wall,cap,plinth}=finishes[type];
    const glass=warm?blend(darkGlass,warm,warmGlass):darkGlass;
    const ridge=finished?'#f5d78b':'#f2dfbb';
    const shape=(p,fill,edge,weight)=>path(p.map(point),fill,edge,weight);
    const pen=(p,color,w=.52)=>line(p.map(point),color,w);
    const box=(u,v,w,d,z,h,p,c=0)=>block(x+u*sx,y+v*sy,w*sx,d*sy,base+z*sz,h*sz,p,c*Math.min(sx,sy));
    const ring=(z,rx,ry,n=12,angle=0)=>oval(x,y,base+z*sz,rx*sx,ry*sy,n,angle);
    const drum=(z,end,r0,r1,p,n=12,depthRatio=1,offset=0)=>loft(ring(z,r0,r0*depthRatio,n,offset),ring(end,r1,r1*depthRatio,n,offset),p);
    const hip=(z,end,w,d,tw,td,p)=>loft(rectangle(x,y,w*sx,d*sy,base+z*sz),rectangle(x,y,tw*sx,td*sy,base+end*sz),p);
    const gable=(w,d,z,h,p)=>{
      const sign=Math.sign(co)||1;
      shape([[-w,-d*sign,z],[w,-d*sign,z],[w,0,z+h],[-w,0,z+h]],p[1]);
      shape([[-w,d*sign,z],[w,d*sign,z],[w,0,z+h],[-w,0,z+h]],p[sign>0?0:2]);
      const end=(Math.sign(si)||1)*w;
      shape([[end,-d,z],[end,d,z],[end,0,z+h]],p[1]);
      pen([[-w,0,z+h],[w,0,z+h]],ridge,.55);
    };
    // Façade details are drawn on the two faces visible from the current camera.
    function facade(w,d,paint,centerV=0){
      for(const axis of [0,1]){
        const sign=Math.sign(axis?si:co);
        if(!sign)continue;
        const at=(u,h,off=0)=>point(axis?[sign*(w+off),centerV+u,h]:[u,centerV+sign*(d+off),h]);
        paint(at,axis?d:w,axis);
      }
    }
    function bays(w,d,z,h,count,arch=false,centerV=0){
      facade(w,d,(at,span,axis)=>{
        const cols=axis?Math.max(1,Math.round(count*d/w)):count;
        for(let k=0;k<cols;k++){
          const u=((k+.5)*2/cols-1)*span,half=span/cols*.48;
          arcade(at,u,z,half,h,arch?Math.min(1.5,h*.33):0,glass);
          if(detail>1)line([at(u-half,z+h*.42),at(u+half,z+h*.42)],ridge,.38);
        }
      },centerV);
    }
    function clock(at,u,z,r,axis){
      const horizontal=r*sz/(axis?sy:sx);
      const loop=Array.from({length:22},(_,i)=>at(u+horizontal*Math.cos(tau*i/22),z+r*Math.sin(tau*i/22),.15));
      path(loop,'#f6e6b8','#775c47',.73);
      const hand=(angle,length)=>at(u+horizontal*length*Math.sin(angle),z+r*length*Math.cos(angle),.2);
      line([hand(-.98+time*.038,.56),at(u,z,.2),hand(.17+time*.46,.8)],'#374d4d',.8);
    }
    ctx.save();ctx.globalAlpha*=opacity*(fresh?stage(phase,.03,.6):1);
    shapeShadow(x,y,Math.min(10.5*sx,slot*.4),6.4*sy,sz*(peak*.88+story*levels+4*house));
    ctx.restore();
    if((incoming||change?.kind==='upgrade'||building)&&phase>.30&&phase<1){
      const t=stage(phase,.30,1),alpha=.85*Math.sin(Math.PI*t);
      path(oval(x,y,h0, (10+4*t)*sx,(6.4+3.4*t)*sy,36),null,'rgba(174,116,38,'+alpha+')',1.25);
    }
    add(x,y,()=>{
      ctx.save();ctx.globalAlpha*=opacity;
      block(x,y,11.7*sx,7.1*sy,h0,foundation,plinth,1.2);
      if(finished)path(rectangle(x,y,11.7*sx,7.1*sy,h0+foundation,1.2),null,brass[0],.38);
      for(let level=0;level<Math.ceil(levels);level++){
        const portion=clamp(levels-level,0,1),bottom=under+story*level*sz;
        const height=story*portion*sz,w=10.9*sx,d=6.4*sy;
        block(x,y,w+.42,d+.42,bottom,Math.min(.6,height),paving,.5);
        if(height>.48){
          block(x,y,w,d,bottom+.45,height-.45,wall,.4);
          const glazed=stage(portion,.27,.80);
          if(glazed)faces(x,y,w,d,(at,span)=>{
            const count=Math.max(2,Math.round(span/3.15));
            for(let j=0;j<count;j++){
              const u=(2*(j+.5)/count-1)*span;
              arcade(at,u,bottom+.63,span/count*.52,(story*sz-1.0)*glazed,.3*glazed,glass);
              line([at(u-span/count*.68,bottom+.55),at(u+span/count*.68,bottom+.55)],'#d9c895',.37);
            }
          });
          if(portion>.76)block(x,y,w+.3,d+.3,bottom+height-.3,.3,finished?brass:ownStone,.45);
        }
      }
      const ground=under+sz*story*levels;
      if(house>.001){
        const hz=ground,hh=4.2*sz*house;
        block(x,y,11*sx,6.7*sy,hz,hh,foliage,1.1);
        if(house>.48)faces(x,y,11*sx,6.7*sy,(at,span)=>{
          for(let k=-2;k<=2;k++)arcade(at,span*k*.365,hz+.35,Math.min(sx,sy)*.80,Math.max(.4,hh-.7),.6,'#d7ebae');
        });
        block(x,y,11.35*sx,6.95*sy,hz+hh*.81,hh*.19,copper,1);
      }
      if(hotel>.001){
        const hz=ground+sz*4.2*house,hh=2.8*sz*hotel;
        block(x,y,10.65*sx,6.65*sy,hz,hh,hotelRoof,.8);
        if(warm>.1)faces(x,y,10.65*sx,6.65*sy,(at,span)=>{
          for(let i=-2;i<=2;i++)line([at(i*span*.36,hz+.52),at(i*span*.36,hz+hh-.2)],warmGlass,.98*warm);
        });
      }
      ceiling=cut;
      switch(type){
        case 'brown': {
          box(0,0,7.6,6,0,2.1,ownStone,.45);
          box(0,0,5.5,4.6,2.1,13.5,wall,.4);
          bays(5.5,4.6,3.1,7+2.1*clamp((n-1)/(capacity-1),0,1),detail+1,true);
          // A glazed opening in the clock tower exposes the pendulum below the dial.
          facade(5.5,4.6,(at,span)=>{
            const swing=Math.sin(time*2.55)*.56,arm=span*.81;
            arcade(at,0,2.8,span*.77,11.2,2.8,'#314b50');
            const end=arm*Math.sin(swing),z=12.6-7.2*Math.cos(swing);
            line([at(0,12.6,.2),at(end,z,.2)],'#e3ca8a',.82);
            const bob=Array.from({length:12},(_,j)=>at(end+span*.24*Math.cos(tau*j/12),z+1.8*Math.sin(tau*j/12),.25));
            path(bob,'#e7b950','#865b37',.39);
            line([at(end-span*.15,z+.54,.3),at(end+span*.03,z+.94,.3)],'#fff3c6',.54);
          });
          if(house>.001){
            box(0,0,5.85,4.95,10.8,3.1*house,foliage,.32);
            facade(5.85,4.95,(at,span)=>{
              for(let j=-1;j<=1;j++)arcade(at,j*span*.58,10.85,.65,2.3*house,.38*house,glass);
            });
          }
          box(0,0,6.25,5.25,15.6,1.55,brass,.3);
          box(0,0,6.05,5.05,17.15,9.9,wall,.3);
          facade(6.05,5.05,(at,span,axis)=>clock(at,0,22.1,Math.min(span*.72,3.95),axis));
          box(0,0,6.7,5.6,27.05,1.25,ownStone,.25);
          hip(28.3,34.2,6.65,5.55,1.3,1.05,cap);
          drum(34.2,36,1.1,.05,brass,8);
          break;
        }
        case 'sky': {
          drum(0,2.1,7.4,7.05,ownStone,14);
          for(const [lo,hi,ro,ri,p] of [[2.1,9,5.4,4.8,wall],[9,13,4.8,4.4,ownStone],[13,20,4.4,3.8,wall],[20,24,3.8,3.55,ownStone],[24,28,3.55,3.3,wall]])drum(lo,hi,ro,ri,p,14);
          pen([[0,4.6,8.4],[0,4.3,10.3]],glass,.98);
          if(detail>1)pen([[0,3.9,17.2],[0,3.8,19.1]],glass,.94);
          if(house>.001){
            drum(24,24+.8*house,3.75,3.8+house*1.65,foliage,14);
            path(ring(24+3.1*house,3.8+house*1.65,3.8+house*1.65,14),null,'#83af88',.58);
            for(let j=0;j<8;j++){
              const a=j*tau/8,r=3.8+house*1.65;
              pen([[r*Math.cos(a),r*Math.sin(a),24],[r*Math.cos(a),r*Math.sin(a),24+3.1*house]],'#658b74',.48);
            }
          }
          // Paired Fresnel beams cross the lantern in depth order as its optic turns.
          const bearing=time*1.2,beam=(r,a,z)=>[r*Math.cos(a),r*Math.sin(a),z];
          function sweep(a,bright){
            shape([beam(2.4,a,32),beam(14.6,a-.20,28.5),beam(15.4,a+.19,34.2)],bright?'rgba(252,205,102,.48)':'rgba(160,211,196,.37)');
            shape([beam(2.4,a,32),beam(13.6,a-.078,30.25),beam(14.2,a+.072,32.9)],bright?'rgba(255,241,180,.74)':'rgba(214,232,207,.5)');
          }
          const facingLight=depth(sx*Math.cos(bearing),sy*Math.sin(bearing))>=0;
          sweep(facingLight?bearing+Math.PI:bearing,!facingLight);
          drum(28,29.3,4.8,5.4,brass,14);
          drum(29.3,34.4,3.45,3.45,hotel?lanternGlass.map(c=>blend(c,hotel*.8,warmGlass)):lanternGlass,12);
          const front=facingLight?bearing:bearing+Math.PI;
          shape([beam(3.53,front-.77,29.6),beam(3.53,front+.77,29.6),beam(3.53,front+.77,34.15),beam(3.53,front-.77,34.15)],facingLight?'#ffe2a0':'#a6d9cd');
          for(let j=0;j<8;j++){
            const a=j*tau/8;
            if(Math.sin(a)*co+Math.cos(a)*si>-.1)
              pen([[3.46*Math.cos(a),3.46*Math.sin(a),29.4],[3.46*Math.cos(a),3.46*Math.sin(a),34.4]],'#f4d69a',.55);
          }
          sweep(front,facingLight);
          drum(34.4,37.8,4.85,.5,cap,14);
          pen([[0,0,37.8],[0,0,39]],'#d0a85b',.55);
          break;
        }
        case 'pink': {
          const facets=12,rotation=time*.68;
          const radial=(a,r,z)=>[r*Math.cos(a),r*.78*Math.sin(a),z];
          const order=([u,v])=>depth(u*sx,v*sy);
          drum(0,1.3,9.3,9.4,cap,24,.78);
          drum(1.3,2.1,9.4,9.2,ownStone,24,.78);
          const riders=[];
          const place=(at,draw)=>riders.push({depth:order(at),draw});
          place([0,0],()=>{
            drum(2.1,13.8,1.7,1.35,cap,8);
            drum(3.9,4.7,1.9,1.9,brass,8);
          });
          for(let j=0;j<4;j++){
            const a=Math.PI/4+j*tau/4,[u,v]=radial(a,8,0);
            place([u,v],()=>{
              pen([[u,v,2.1],[u,v,14.5]],'#936949',1.1);
              pen([[u,v,2.1],[u,v,14.5]],'#efd29b',.56);
              if(house>.001)box(u,v,.85,.78,2.1,1.8*house,foliage,.25);
            });
          }
          const coats=['#f9e2bd','#89b5a0','#f3ac71','#d48a99'];
          const horse=[[-2.48,1.88],[-2.05,.32],[-1.62,.19],[-1.54,-.55],[-2.05,-1.32],
            [-1.52,-1.26],[-.85,-.54],[-.74,-.17],[.42,-.18],[1.31,-.86],[1.84,-.55],
            [1.07,.27],[1.45,1.42],[2.26,1.29],[2.42,1.76],[1.65,2.36],[1.37,2.95],
            [1.04,2.48],[.54,2.27],[.18,1.35],[-1.12,1.48],[-1.61,.97]];
          for(let j=0;j<4;j++){
            const a=rotation+j*tau/4,[u,v]=radial(a,6.45,0);
            const z=5.55+1.05*Math.sin(2*rotation+j*Math.PI/2);
            const ca=Math.cos(a),sa=Math.sin(a),side=depth(ca/sx,sa/(sy*.78))>=0?1:-1;
            const at=(t,r,h)=>[u-t*sa+r*ca,v+(t*ca+r*sa)*.78,z+h*1.27];
            place([u,v],()=>{
              pen([[u,v,2.1],[u,v,14.6]],'#a47b48',.62);
              const far=horse.map(([t,h])=>at(t,-side*.43,h));
              const near=horse.map(([t,h])=>at(t,side*.43,h));
              shape(far,'#9e7257');
              // Bridge the upper contour so an end-on horse retains a visible body.
              for(const k of [21,20,19,18,17,16,15,14,13,12]){
                const next=(k+1)%horse.length;
                shape([far[k],far[next],near[next],near[k]],'#c59672');
              }
              shape(near,coats[j],'#936d5d',.19);
              shape([at(-.96,side*.48,1.42),at(-.49,side*.48,.58),at(.12,side*.48,.8),at(.15,side*.48,1.35)],'#99576c');
            });
          }
          for(const rider of riders.sort((a,b)=>a.depth-b.depth))rider.draw();
          // Shared circular seams keep the canopy, fascia and scallops joined throughout the orbit.
          const panels=Array.from({length:facets},(_,i)=>{
            const a=rotation+i*tau/facets,b=rotation+(i+1)*tau/facets,m=(a+b)/2;
            return {a,b,m,striped:i%2,depth:order(radial(m,1,0))};
          }).sort((a,b)=>a.depth-b.depth);
          const rose=wall[0],cloth=['#fff0d7',rose],trim=['#dfb981',cap[1]];
          const edge=9.8;
          drum(13.7,15.8,edge,edge,brass,facets,.78,rotation);
          drum(15.8,18.3,edge,5.25,[rose,rose,rose],facets,.78,rotation);
          drum(18.3,22.9,5.25,.7,[rose,rose,rose],facets,.78,rotation);
          for(const {a,b,m,striped} of panels){
            const crownA=radial(a,.7,22.9),crownB=radial(b,.7,22.9);
            const hipA=radial(a,5.25,18.3),hipB=radial(b,5.25,18.3);
            const lipA=radial(a,edge,15.8),lipB=radial(b,edge,15.8);
            shape([crownA,crownB,hipB,hipA],cloth[striped]);
            shape([hipA,hipB,lipB,lipA],cloth[striped]);
            const mid=radial(m,edge*Math.cos(Math.PI/facets),12.85);
            shape([lipA,lipB,radial(b,edge,14),mid,radial(a,edge,14)],trim[striped]);
            pen([lipA,lipB],'#ebc780',.38);
          }
          drum(22.75,24.1,1.05,1.35,brass,10);
          drum(24.1,26,1.35,.06,brass,10);
          break;
        }
        case 'orange': {
          box(0,0,10,5.75,0,10.5,wall,.35);
          bays(10,5.75,.45,7,detail+2,true);
          facade(10,5.75,(at,span,axis)=>{
            const stripes=axis?4:6+detail*2;
            const unfurl=(1-Math.cos(time*1.38+axis*.62))*.5,reach=.65+3.05*unfurl;
            for(let k=0;k<stripes;k++){
              const l=-span+2*k*span/stripes,r=l+2*span/stripes,c=k%2?'#fff1c5':cap[0];
              const hem=u=>9.2-4.1*unfurl+.44*unfurl*Math.sin(time*2.25+u*.32);
              path([at(l,9.7),at(r,9.7),at(r,hem(r),reach),at(l,hem(l),reach)],c);
              const lz=hem(l),rz=hem(r);
              path([at(l,lz,reach),at(r,rz,reach),at(r,rz-.7,reach),at((l+r)/2,(lz+rz)*.5-1.65,reach),at(l,lz-.7,reach)],k%2?'#e6cea9':'#b96743');
            }
            line([at(-span,9.8,.1),at(span,9.8,.1)],'#a27052',.66);
          });
          if(house>.001)facade(10,5.8,(at,span,axis)=>{
            if(axis)return;
            const w=3.45*house,e=4.1*house;
            path([at(-w,8.6),at(w,8.6),at(w,6.85,e),at(-w,6.85,e)],'#6eab87');
            line([at(-w,6.85,e),at(w,6.85,e)],'#e7d597',.64);
            for(const side of [-1,1])line([at(w*side,6.85,e),at(w*side,6.85-6*house,e)],'#998a62',.48);
          });
          gable(10.8,6.5,10.5,7.6,cap);
          box(0,0,6.6,1.9,16.65,3.45,ownStone,.2);
          facade(6.6,1.9,(at,span,axis)=>{if(!axis)for(let k=-1;k<=1;k++)arcade(at,k*3.6,17.2,1.3,2,0,glass);});
          gable(7.1,2.65,20.1,3.9,wall);
          break;
        }
        case 'red': {
          for(let k=0;k<3;k++)box(0,0,11-k*.59,6.9-k*.48,k*.85,.87,ownStone,.32);
          box(0,0,8.6,4.6,2.55,12.1,wall,.35);
          bays(8.6,4.6,3.1,8.9,detail+1,true);
          facade(9.1,5.95,(at,span,axis)=>{
            const bulbs=axis?4:7;
            for(let j=0;j<bulbs;j++){
              const u=span*((j+.5)*2/bulbs-1),lit=.5+.5*Math.cos(time*2.5-j*.83);
              line([at(u-.29,13.82),at(u+.29,13.82)],blend('#967057',lit,'#fff1aa'),.88);
            }
            if(axis)return;
            for(let k=0;k<detail+3;k++){
              const u=(k/(detail+2)*2-1)*span*.91;
              line([at(u,2.6),at(u,14.55)],'#f6d9a8',1.19);
              line([at(u-.66,13.97),at(u+.66,13.97)],'#f9e6bc',.75);
            }
            if(house>.001)for(const sign of [-1,1]){
              const u=sign*span*.71,bot=13-6.5*house;
              path([at(u-1,13),at(u+1,13),at(u+1,bot),at(u,bot+.7*house),at(u-1,bot)],'#59977d');
            }
            // The proscenium stays fixed while pleated curtains uncover a lit stage.
            const opening=.5+.5*Math.sin(time*1.12),side=span*.54,part=side*(.04+.76*ease(opening));
            path([at(-side,3.25),at(side,3.25),at(side,12.65),at(-side,12.65)],'#394d59','#ac865c',.56);
            const moonX=side*.43*Math.sin(time*.78);
            const moon=Array.from({length:14},(_,j)=>at(moonX+1.0*Math.cos(tau*j/14),9.3+.68*Math.cos(time*.78)+1.50*Math.sin(tau*j/14),.12));
            path(moon,'#f9d890');
            path([at(-side,3.4),at(-side,6.4),at(-1.8,8.2),at(.1,5.7),at(1.6,7.1),at(side,4.8),at(side,3.4)],'#73a49b');
            for(const sign of [-1,1]){
              const edge=sign*side,top=sign*part*.67,tie=sign*(part+.18*side*(1-opening)),hem=sign*part;
              path([at(edge,12.5,.18),at(top,12.5,.18),at(tie,7.3,.18),at(hem,3.7,.18),at(edge,3.45,.18)],'#ad4149','#873e49',.36);
              line([at((edge+top)*.5,12.25,.3),at((edge+tie)*.5,7.35,.3),at((edge+hem)*.5,3.85,.3)],'#e28572',.6);
            }
            line([at(-side,12.8,.22),at(side,12.8,.22)],'#e1ba73',.8);
            path([at(-span,14.7),at(span,14.7),at(0,19.7)],'#f2d09f','#b78066',.48);
          });
          box(0,0,9.3,6.05,14.55,1.1,ownStone,.2);
          drum(16.1,20.8,6.85,6.35,wall,16,.7);
          drum(20.8,24.5,6.35,4.5,cap,16,.7);
          drum(24.5,26,4.5,1.25,cap,16,.7);
          drum(26,28.5,1.18,.25,brass,8);
          break;
        }
        case 'yellow': {
          box(0,0,10.2,5.25,0,1.2,wall,.45);
          const hub=22.75,rz=17.75,rx=rz*sz/sx;
          const axle=1.3,feet=4.15,front=co>=0?1:-1;
          // Use the same world-space radius horizontally and vertically. Other
          // landmarks intentionally stretch across the lot's wider footprint.
          const rim=(a,v,r=1)=>[rx*r*Math.cos(a),v,hub+rz*r*Math.sin(a)];
          const hoop=(v,r,ink,weight)=>shape(Array.from({length:40},(_,i)=>rim(i*tau/40,v,r)),null,ink,weight);
          const frame=side=>{
            const v=side*feet;
            for(const sign of [-1,1]){
              box(sign*6.6,v,1.2,.87,1.2,1.15,ownStone,.18);
              shape([[sign*7.16,v,2.35],[sign*6.03,v,2.35],[-sign*.36,v,hub+.25],[sign*.49,v,hub+.56]],side===front?wall[0]:wall[1],cap[1],.35);
            }
            pen([[-4.34,v,8.85],[4.34,v,8.85]],wall[1],.65);
          };
          frame(-front);
          if(house>.001)box(0,0,4.3,2.7,1.2,2.3*house,foliage,.4);
          // A fixed mast behind the ride supports the hotel sign above the turning rim.
          if(crown>.001)pen([[0,-feet,hub],[0,-feet,hub+(peak-hub)*crown],[0,0,hub+(peak-hub)*crown]],'#aa8650',.84);
          const count=4+detail*2,rotation=time*.39;
          const angles=Array.from({length:count},(_,k)=>rotation+k*tau/count);
          const back=-front*axle,near=front*axle;
          hoop(back,1,cap[1],1.08);
          for(const a of angles){
            pen([[0,back,hub],rim(a,back)],wall[1],.47);
            pen([rim(a,back),rim(a,near)],'#af945e',.82);
          }
          hoop(near,1,'#c9923c',1.32);
          hoop(near,.85,wall[2],.68);
          for(const a of angles){
            pen([[0,near,hub],rim(a,near)],wall[0],.83);
            pen([rim(a,near,.85),rim(a+tau/count,near)],'#d5ac59',.39);
          }
          // The pivot travels around the rim, while each cabin hangs level beneath it.
          const cabins=angles.map((a,k)=>({position:rim(a,0),k}))
            .sort((a,b)=>(a.position[0]-b.position[0])*si);
          for(const {position:[u,,h],k} of cabins){
            const swing=.13*Math.sin(rotation*2.05+k*1.54);
            const cab=u+swing,paint=k%2?wall:cap;
            pen([[u,near,h],[cab,near,h-1.05]],'#796644',.61);
            box(cab,0,1.04,1.52,h-3.8,1.57,paint,.43);
            box(cab,0,.90,1.32,h-2.25,.89,lanternGlass,.27);
            box(cab,0,1.08,1.53,h-1.42,.45,hotel>.3?hotelRoof:brass,.35);
          }
          pen([[0,back,hub],[0,front*feet,hub]],'#b88d4c',1.95);
          frame(front);
          const boss=(rad,ink,edge)=>shape(Array.from({length:16},(_,i)=>rim(tau*i/16,front*(feet+.05),rad)),ink,edge,.42);
          boss(.14,'#bb8d45','#8b754c');
          boss(.073,'#f9df8d');
          break;
        }
        case 'green': {
          box(0,0,10.45,6.5,0,2.6,ownStone,.4);
          box(0,0,9.9,5.9,2.6,5.4,wall,.25);
          bays(9.9,5.9,3.2,3.9,detail+2,false);
          const ribs=detail+2,segments=8;
          const arch=(u,a)=>[u,6.2*Math.cos(a),8+11.6*Math.sin(a)];
          const angles=Array.from({length:segments},(_,i)=>[i*Math.PI/segments,(i+1)*Math.PI/segments])
            .sort((a,b)=>(Math.cos((a[0]+a[1])/2)-Math.cos((b[0]+b[1])/2))*co);
          for(const [a,b] of angles){
            const tint=(Math.cos((a+b)/2)*.5+.5);
            shape([arch(-10.1,a),arch(10.1,a),arch(10.1,b),arch(-10.1,b)],blend(cap[1],.28+.63*tint,wall[2]));
            pen([arch(-10.1,a),arch(10.1,a)],'#c5d9af',.32);
          }
          for(let j=0;j<=ribs;j++){
            const u=-10.1+j*20.2/ribs;
            pen(Array.from({length:segments+1},(_,i)=>arch(u,Math.PI*i/segments)),'#e3dfb2',.55);
          }
          if(Math.abs(si)>.03){
            const end=Math.sign(si)*10.1;
            shape(Array.from({length:segments+1},(_,i)=>arch(end,i*Math.PI/segments)),wall[0],cap[1],.4);
            for(let j=1;j<4;j++)pen([[end,0,8],arch(end,j*Math.PI/4)],wall[2],.5);
          }
          // Long glass sashes hinge along the ridge; the dark openings stay on the roof.
          const front=co<0?-1:1;
          for(const side of Math.abs(co)<.35?[-front,front]:[front]){
            for(let j=0;j<2;j++){
              const l=-9.1+j*9.25,r=l+8.45,hinge=1.2,z=19.4;
              const lift=stage(.5+.5*Math.sin(time*1.28-j*.82),.06,.94);
              const angle=-.96+lift*1.20;
              const pane=(u,f)=>[u,side*(hinge+7.4*f*Math.cos(angle)),z+7.4*f*Math.sin(angle)];
              const sill=u=>[u,side*5.52,13.20];
              shape([pane(l,0),pane(r,0),sill(r),sill(l)],'#315f55','#afbf92',.42);
              pen([sill(l+.8),pane(l+.8,.94)],'#b79359',.57);
              shape([pane(l,0),pane(r,0),pane(r,1),pane(l,1)],blend(wall[0],lift*.78,wall[2]),cap[1],.58);
              shape([pane(l+.7,.16),pane(l+1.9,.16),pane(l+4.85,.85),pane(l+3.7,.85)],'#dcf3dc');
              pen([pane((l+r)/2,0),pane((l+r)/2,1)],'#e3dfad',.48);
              pen([pane(l,1),pane(r,1)],'#eee0ac',.66);
            }
          }
          if(house>.001){
            for(const u of [-4.3,4.3]){
              box(u,0,1.25,1.15,19.0,1.85*house,foliage,.15);
              pen([[u-1.35,0,19+1.9*house],[u+1.35,0,19+1.9*house]],'#d2dfab',.6);
            }
          }
          box(0,0,6.8,.68,19.35,1.65,cap,.25);
          break;
        }
        case 'blue': {
          const tiers=[[8,5.9,0,9],[6.45,4.9,9,8.6],[4.8,3.75,17.6,8.2],[3.15,2.65,25.8,5.6]];
          const nightGlass=blend(cap[1],warm*.34,wall[0]);
          const officeLight=warm?blend('#e7b96c',warm,'#ffda8d'):'#e7b96c';
          for(let tier=0;tier<tiers.length;tier++){
            const [w,d,z,h]=tiers[tier];
            box(0,0,w,d,z,h,wall,.45);
            facade(w,d,(at,span,axis)=>{
              const cols=detail+1;
              const facing=axis?si:co,face=axis+(facing<0?2:0);
              for(let j=0;j<cols;j++){
                const u=((j+.5)/cols*2-1)*span;
                // Offices on successive setbacks catch the evening light a bay at a time.
                const phase=time/8+tier*.21+j*.42+face*.18;
                const light=stage(.5-.5*Math.cos(phase*Math.PI*2),.24,.93);
                const pane=blend(nightGlass,light,officeLight),half=span/cols*.51;
                arcade(at,u,z+.9,half,h-2.05,0,pane);
                if(tier<3)line([at(u-half,z+h*.48),at(u+half,z+h*.48)],'#496477',.35);
              }
            });
            if(house>.001&&z>0)for(const sign of [-1,1])
              box(sign*(w+.18),0,.34,Math.max(1,d*.70),z,.27*h*house,foliage,.14);
            box(0,0,w+.24,d+.24,z+h-.85,.85,tier===3?brass:cap,.35);
          }
          const crown=[[-3.78,-2.95], [3.78,-2.95], [3.78,2.95], [-3.78,2.95]];
          const low=crown.map(([u,v])=>point([u*.74,v*.74,31.4]));
          const high=crown.map(([u,v])=>point([u,v,33.4]));
          loft(low,high,brass);
          for(let j=0;j<4;j++){
            const [u,v]=crown[j],[a,b]=crown[(j+1)%4];
            shape([[u,v,33.32],[a,b,33.32],[a,b,37.4],[(u+a)/2,(v+b)/2,34.4],[u,v,37.4]],hotel?hotelRoof[2]:'#eccb79');
          }
          pen([[0,0,33.4],[0,0,38.5]],'#e2bd68',.73);
          break;
        }
        case 'rail': {
          box(0,0,11.2,6.65,0,.7,paving,.45);
          for(let j=-10;j<=10;j+=2.35)box(j,4.45,.34,2.02,.7,.22,slate);
          for(const v of [3.2,5.6])pen([[-11,v,.95],[11,v,.95]],'#526567',.77);
          box(0,-1.65,10.8,4.2,.7,1.15,ownStone,.48);
          box(0,-1.7,6.8,3.1,1.85,7.9,wall,.22);
          bays(6.8,3.1,2.25,5.4,detail+1,true,-1.7);
          for(const v of [-4.6,2.5])for(let k=0;k<detail+2;k++){
            const u=-9.1+k*18.2/(detail+1);
            pen([[u,v,1.85],[u,v,10.6]],'#5b756d',.72);
            pen([[u-1.55,v,10.6],[u,v,8.45],[u+1.55,v,10.6]],'#8da18a',.48);
          }
          if(house>.001)for(const s of [-1,1]){
            const u=s*7.65;
            box(u,.1,2.15,1.2,1.95,2.8*house,foliage,.28);
            pen([[u-2.15,.1,1.95+3.1*house],[u+2.15,.1,1.95+3.1*house]],'#b5cfab',.74);
          }
          const run=stage(.5-.5*Math.cos(time*1.04),.12,.88),train=-6.5+13*run;
          if(co>-.12){
            box(train,4.45,3.65,1.13,1.12,.58,slate,.27);
            box(train,4.45,3.55,1.06,1.70,3.3,cap,.42);
            for(let j=-1;j<=1;j++){
              const u=train+j*1.93;
              shape([[u-.69,5.54,2.72],[u+.69,5.54,2.72],[u+.69,5.54,4.22],[u-.69,5.54,4.22]],'#eae6bb');
            }
            box(train,4.45,3.43,1.12,4.82,.48,ownStone,.4);
          }
          gable(11.25,5.45,10.55,3.75,wall);
          box(0,0,2.5,1.55,13.9,3.40,ownStone,.2);
          facade(2.5,1.55,(at,span,axis)=>{if(!axis)clock(at,0,15.65,1.28,axis);});
          gable(2.9,1.95,17.3,2.3,cap);
          // The rooftop semaphore changes aspect while the shuttle dwells at a terminus.
          const signal=stage(.5-.5*Math.cos(time*1.04-.78),.30,.72);
          const angle=-.26+.85*signal,u=-7.35,v=0,h=17.35;
          pen([[u,v,12.5],[u,v,h+.9]],'#745a43',1.08);
          const blade=(n,c)=>[u+n*Math.cos(angle)-c*Math.sin(angle),v,h+n*Math.sin(angle)+c*Math.cos(angle)];
          shape([blade(-.65,-.76),blade(5.10,-.76),blade(5.10,.76),blade(-.65,.76)],'#c96145','#895943',.39);
          shape([blade(3.36,-.76),blade(4.22,-.76),blade(4.22,.76),blade(3.36,.76)],'#fff0c8');
          box(u,v,.78,.62,h-.5,1.14,brass,.22);
          break;
        }
        case 'utility': {
          box(0,0,7.9,6.55,0,1.25,paving,.45);
          for(const v of [-4.1,4.1]){
            for(const u of [-6.1,6.1])pen([[u,v,1.25],[u*.69,v*.71,16.2]],cap[1],1.12);
            pen([[-5.8,v,2.8],[4.6,v*.77,13],[ -4.6,v*.77,13],[5.8,v,2.8]],wall[0],.63);
          }
          facade(4.6,3.5,(at,span,axis)=>{
            if(Math.abs(axis?si:co)<.64)return;
            const r=2.35,crank=time*2.15;
            const wheel=(a,radius)=>at(-span*.18+radius*Math.cos(a),6.05+radius*Math.sin(a),.16);
            path(Array.from({length:14},(_,k)=>wheel(tau*k/14,r)),'#597f81','#d3a95d',.68);
            for(let j=0;j<3;j++)line([wheel(crank+j*tau/3,0),wheel(crank+j*tau/3,r)],'#f1cd8f',.58);
            const slide=6.1+1.58*Math.sin(crank);
            line([wheel(crank,r*.75),at(span*.54,slide,.26),at(span*.54,slide+3.3,.26)],'#855c46',1.08);
            path([at(span*.54-.70,9.35),at(span*.54+.70,9.35),at(span*.54+.70,12.45),at(span*.54-.70,12.45)],'#b58a57');
          });
          if(house>.001){
            const r=4.9+house*2.7;
            drum(13.6,13.6+house*.85,4.9,r,foliage,14,.85);
            path(ring(13.6+house*2.6,r,r*.85,14),null,'#8baa87',.64);
          }
          drum(14.7,17.6,4.65,7.25,cap,14,.85);
          drum(17.6,27,7.25,7.25,wall,14,.85);
          const level=21.8+2.85*Math.sin(time*1.17);
          const water=(a,h)=>[7.28*Math.cos(a),6.20*Math.sin(a),h];
          const ripple=a=>level+.49*Math.sin(2*a+time*2.05);
          for(let j=0;j<14;j++){
            const a=j*tau/14,b=(j+1)*tau/14,mid=(a+b)/2;
            if(si*sy*.85*Math.cos(mid)+co*sx*Math.sin(mid)<=0)continue;
            const l=a+.042,r=b-.042;
            shape([water(l,18.6),water(r,18.6),water(r,25.6),water(l,25.6)],wall[2]);
            shape([water(l,18.6),water(r,18.6),water(r,ripple(r)),water(l,ripple(l))],Math.cos(mid)>.5?'#657e9c':'#7b91a9');
            pen([water(l,ripple(l)),water(r,ripple(r))],'#e3edf0',.58);
            for(const h of [18.9,24.8])
              shape([water(a,h),water(b,h),water(b,h+.46),water(a,h+.46)],'#caa66b');
          }
          if(detail>1){
            for(const u of [-1.05,1.05])pen([[u,6.2,8],[u,6.2,26.6]],'#6b8580',.43);
            for(let h=8.8;h<26;h+=2.2)pen([[-1.05,6.2,h],[1.05,6.2,h]],'#d5cda3',.45);
          }
          drum(27,31.9,7.95,.85,wall,14,.85);
          drum(31.9,33,.85,.25,brass,8);
          break;
        }
      }
      // The green veranda is attached to the house storey and remains in service after a hotel is added.
      if(house>.01){
        const eave=ground+4.1*sz*house;
        faces(x,y,11.35*sx,6.95*sy,(at,span,axis)=>{
          const open=.5-.5*Math.cos(time*1.18+axis*.8);
          const reach=house*(1+5.6*open),lip=eave-house*(.4+1.45*open);
          const width=span*.70,panels=axis?3:5;
          for(const end of [-width,width]){
            line([at(end,eave-1.8*house),at(end,lip-.45*house,reach*.56),at(end,lip,reach)],'#a88348',.53*house);
          }
          for(let k=0;k<panels;k++){
            const l=width*(2*k/panels-1),r=width*(2*(k+1)/panels-1);
            path([at(l,eave),at(r,eave),at(r,lip,reach),at(l,lip,reach)],k%2?'#b5dca0':'#397d60');
            path([at(l,lip,reach),at(r,lip,reach),at(r,lip-.65*house,reach),at((l+r)/2,lip-1.45*house,reach),at(l,lip-.65*house,reach)],k%2?'#8dbb89':'#246947');
          }
          line([at(-width,lip,reach),at(width,lip,reach)],'#e9d79c',.38);
        });
      }
      if(warm>.01){
        const lintel=ground+sz*(4.2*house+2.5*hotel);
        faces(x,y,10.8*sx,6.85*sy,(at,span,axis)=>{
          const w=span*.80,depth=1.4*hotel;
          path([at(-w,lintel,depth),at(w,lintel,depth),at(w,lintel-2.25*hotel,depth),at(-w,lintel-2.25*hotel,depth)],'#873f37');
          const lights=axis?4:7;
          for(let k=0;k<lights;k++){
            const lamp=w*((k+.5)*2/lights-1),glow=(.5+.5*Math.cos(time*1.78-k*.83-axis))**2*warm;
            line([at(lamp-.55,lintel-.95*hotel,depth+.1),at(lamp+.55,lintel-.95*hotel,depth+.1)],blend('#c78b4f',glow,'#fff4ad'),.8+glow*.42);
          }
        });
      }
      if(crown>.001){
        const bottom=peak-.6,top=bottom+4.15*crown;
        const hub=top-.95*crown,spin=time*.90;
        drum(bottom,hub,.95,1.8*crown+.3,brass,8);
        // A motorised hotel sign. Draw the far blades before the near blades as it turns.
        const blades=Array.from({length:5},(_,j)=>spin+j*tau/5)
          .sort((a,b)=>depth(sx*Math.cos(a)-sx*Math.cos(b),sy*Math.sin(a)-sy*Math.sin(b)));
        for(const a of blades){
          const tip=[3.9*crown*Math.cos(a),3.9*crown*Math.sin(a),top+1.4*crown];
          const foot=b=>[1.65*crown*Math.cos(b),1.65*crown*Math.sin(b),hub];
          shape([foot(a-.63),foot(a+.63),tip],Math.cos(a-.8)>0?'#ffe39b':'#bd8641','#a87b41',.27);
          pen([foot(a-.63),tip],'#ffeca8',.42);
        }
        drum(hub,top+.75*crown,1.06*crown,.25*crown,['#53847e','#47716f','#b7d7ae'],6);
      }
      ceiling=Infinity;
      const scaffolding=(growing||building==='house')&&phase>.035&&phase<.83;
      if(scaffolding){
        const presence=stage(phase,.035,.20)*(1-stage(phase,.66,.83));
        const wx=10.8*sx,dy=6.8*sy;
        const low=fresh?h0:under+Math.max(0,Math.min(change?.fromCount??owned,change?.toCount??owned)-1)*story*sz;
        const span=fresh?Math.min(crest*sz*.83,23):building==='house'?9:11.3;
        const high=low+span*presence;
        ctx.save();ctx.globalAlpha*=presence*.82;
        for(const a of [-wx,wx])for(const b of [-dy,dy])line([[x+a,y+b,low],[x+a,y+b,high]],'#a17c4f',.75);
        const front=co>=0?dy:-dy;
        for(let i=0;i<3;i++){
          const from=x-wx+i*wx*2/3,to=from+wx*2/3;
          line([[from,y+front,low],[to,y+front,high],[from,y+front,high]],'#c2a268',.58);
        }
        path(rectangle(x,y,wx,dy,high),null,building?'#9ece8e':'#dfb66e',.72);
        ctx.restore();
      }
      const burst=building==='hotel'?stage(phase,.68,.83)*(1-stage(phase,.84,1))
        :completion?stage(phase,.67,.81)*(1-stage(phase,.81,1)):0;
      if(burst>.001){
        const color='rgba('+(building?'243,164,74':'245,195,54')+','+burst+')';
        for(let k=0;k<8;k++){
          const a=(k+.5)*tau/8,dx=Math.cos(a),dy=Math.sin(a);
          pen([[dx*6.3,0,crest+dy*5.8],[dx*8.2,0,crest+dy*7.9]],color,.84);
        }
        path(oval(x,y,h0+.9,11*sx,7*sy,28),null,color,.93);
      }
      if((incoming||departed)&&wave>.001){
        path(rectangle(x,y,11.9*sx,7.25*sy,h0+.85,.8),null,'rgba(90,149,147,'+wave+')',1.08);
      }
      ctx.restore();
    });
  }
  parcels.forEach(landmark);
  // The communal card station is mounted on its own dark felt tray beside the road.
  if(mine){
    flat(stationX,stationY,18.8,10.2,floor+.24,2,'#62776c','#ad976a',.65);
    function stationPile(x,key,count,topCard){
      const y=stationY,h=count?Math.min(7.5,1.1+Math.sqrt(count)*.64):0;
      flat(x,y,7,8.6,floor+.28,1.3,'#53695f','#acb395',.48);
      if(h)add(x,y,()=>{
        block(x,y,6.4,8,floor+.35,h,['#e8d8b1','#c6b797','#f4e7c7'],1.1);
        faces(x,y,6.4,8,(at,span)=>{for(let k=1.3;k<h-.1;k+=1.3)line([at(-span+.8,floor+.35+k),at(span-.8,floor+.35+k)],'#ab9c804f',.4);});
        const z=floor+.38+h;
        if(key==='deck'){
          flat(x,y,5.8,7.4,z,.8,'#496876');
          flat(x,y,4.9,6.45,z+.01,.55,null,'#c9d0ac',.45);
          path([[x-3,y,z],[x,y-4.5,z],[x+3,y,z],[x,y+4.5,z]],null,'#e2c880',.65);
          path([[x-1.4,y,z],[x,y-2.1,z],[x+1.4,y,z],[x,y+2.1,z]],'#e0c57e');
        }else{
          const color=topCard?.colors?.length?districts[topCard.colors[0]][2]:'#d79b72';
          flat(x,y-4.9,5.35,1.55,z,.4,color);
          path([[x-2.5,y+1,z],[x,y-1.9,z],[x+2.5,y+1,z],[x,y+3.9,z]],color);
        }
      });
      hit(x,y,floor+.35+h,7.5,key);
    }
    stationPile(stationX-9.2,'deck',snapshot.deck||0);
    stationPile(stationX+9.2,'discardPile',snapshot.discard?.length||0,cards[snapshot.discard?.at(-1)]);
  }
  // The bank is a distinct civic institution, separate from deed lots. A private bank always
  // uses the same closed vault, regardless of its owner's balance and last transaction.
  // A local delivery into the safe is separate from the cross-table card flight.
  // A sealed deposit always uses one envelope of the same size, color and timing.
  const payment=motionHere?.bank;
  const transact=!!payment;
  const showBalance=bankVisible&&!payment?.private;
  const before=showBalance&&Number.isFinite(payment?.before)?payment.before:balance;
  const visibleFunds=transact&&phase<.70?before:balance;
  const door=transact?stage(phase,.13,.45)*(1-stage(phase,.71,.91)):0;
  // The vault has one physical entrance on the +y wall. Everything on its apron
  // is closer than that wall when seen from the front, and farther from the rear.
  function forecourt(){
    if(bankVisible&&visibleFunds){
      const rolls=amount=>[amount%5,Math.floor(amount/5)%4,Math.min(6,Math.floor(amount/20))];
      const piles=rolls(visibleFunds),oldPiles=rolls(before);
      const metals=[['#b18361','#986d50','#e4b895'],brass,['#91a399','#758d83','#cdd9c5']];
      for(const k of (si<0?[2,1,0]:[0,1,2])){
        const n=piles[k];
        if(!n)continue;
        const cx=bankX-8+k*7.2,cy=bankY+14.7,r=2.55+k*.25;
        path(oval(cx+.35,cy+.35,floor+.26,r+.35,r+.25),'#33463a32');
        for(let j=0;j<n;j++){
          const landing=transact&&phase>=.70&&piles[k]>oldPiles[k]&&j===n-1;
          const lift=landing?4*(1-stage(phase,.70,.92))**2:0;
          const base=floor+.28+j*.87+lift,top=base+.87;
          loft(oval(cx,cy,base,r,r),oval(cx,cy,top,r,r),metals[k]);
          if(j===n-1){
            path(oval(cx,cy,top,r*.78,r*.78),null,metals[k][0],.27);
            path([[cx-r*.40,cy,top],[cx,cy-r*.46,top],[cx+r*.40,cy,top],[cx,cy+r*.46,top]],metals[k][0]);
          }
        }
      }
    }
    if(!transact||phase<=.08||phase>=.80)return;
    const outward=payment.direction==='out'&&showBalance;
    const travel=stage(phase,.10,.74),inserted=outward?1-travel:travel;
    const slotY=bankY+8.68,tipY=slotY+12*(1-inserted)-5*inserted;
    const first=Math.max(0,slotY-tipY),length=4.8;
    if(first>=length)return;
    const x=bankX-6*(1-inserted),z=floor+10.3+4*Math.sin(inserted*Math.PI);
    const slope=.38+.20*(1-inserted);
    // Map the printed face to its plane, clipping the part fed through the slot.
    const a=screen([x,tipY,z]),u=screen([x+1,tipY,z]),v=screen([x,tipY+1,z-slope]);
    ctx.save();
    ctx.globalAlpha*=stage(phase,.08,.15)*(1-stage(phase,.72,.80));
    ctx.transform(u[0]-a[0],u[1]-a[1],v[0]-a[0],v[1]-a[1],a[0],a[1]);
    ctx.beginPath();ctx.rect(-3.45,first,6.9,length-first);ctx.clip();
    ctx.fillStyle=showBalance?'#f4e7b7':'#eee5c7';ctx.strokeStyle=showBalance?'#977c46':'#94896d';
    ctx.lineWidth=.27;ctx.fillRect(-3.45,0,6.9,length);ctx.strokeRect(-3.32,.13,6.64,length-.26);
    if(showBalance){
      ctx.strokeStyle='#9da678';ctx.strokeRect(-2.94,.52,5.88,length-1.04);
      ctx.fillStyle='#536d57';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold 2.3px system-ui';ctx.fillText('Ⓜ'+(payment.value??Math.abs(balance-before)),0,length/2);
    }else{
      ctx.beginPath();ctx.moveTo(-3.3,.15);ctx.lineTo(0,2.8);ctx.lineTo(3.3,.15);ctx.stroke();
      ctx.beginPath();ctx.arc(0,2.8,.44,0,tau);ctx.fillStyle='#a75e4e';ctx.fill();
    }
    ctx.restore();
  }
  shapeShadow(bankX,bankY,15,10,23);
  add(bankX,bankY,()=>{
    const x=bankX,y=bankY,z=floor+2.05,w=13.2,d=8.5;
    if(co<0)forecourt();
    block(x,y,16.2,11.3,floor+.15,1.1,paving,1.1);
    block(x,y,14.9,10.1,floor+1.25,.8,ownStone,.8);
    block(x,y,w,d,z,13.7,bankVisible?ownStone:slate,.55);
    faces(x,y,w,d,(at,span,axis)=>{
      if(axis===1||co<0){
        for(let k=-1;k<=1;k++)arcade(at,k*span*.55,z+3,1.5,5.2,1.1,bankVisible?'#4c6d6b':'#516467');
        return;
      }
      arcade(at,0,z+.2,3.85,10,2.5,bankVisible?'#587d76':'#3b5157');
      const ring=(r)=>Array.from({length:20},(_,k)=>at(r*Math.cos(tau*k/20),z+5.1+r*Math.sin(tau*k/20),.16));
      path(ring(2.52),bankVisible?'#adbd9a':'#7c8d89',bankVisible?'#577469':'#bbc2a7',.55);
      if(door>.015){
        path(ring(2.65+1.2*door),null,'rgba(226,195,112,'+door+')',.86);
        path([at(-3.15,z+7.6),at(3.15,z+7.6),at(3.15,z+7.6+1.35*door),at(-3.15,z+7.6+1.35*door)],'#324844');
      }
      const handle=seconds*.76+seat*.8;
      for(let k=0;k<3;k++){
        const a=handle+k*tau/3,tip=at(2.55*Math.cos(a),z+5.1+2.55*Math.sin(a),.36);
        line([at(0,z+5.1,.3),tip],'#e4c77f',.73);
        line([tip,at(2.55*Math.cos(a+.32),z+5.1+2.55*Math.sin(a+.32),.36)],'#f4dda1',.67);
      }
      for(const sign of [-1,1])for(const step of [6.3,10.1]){
        const u=sign*step;
        line([at(u,z+1.2,.55),at(u,z+12,.55)],bankVisible?'#f3deb3':'#9caaa1',1.55);
        line([at(u-1.15,z+1),at(u+1.15,z+1)],'#ac9d7a',.7);
      }
    });
    block(x,y,w+1,d+.8,z+13.3,1.8,bankVisible?ownStone:slate,.5);
    for(const sgn of [-1,1]){
      const yy=y+sgn*(d+.8);
      if(sgn*co>0)path([[x-w-1,yy,z+15.1],[x+w+1,yy,z+15.1],[x,yy,z+21.2]],bankVisible?'#e6cc96':'#849990','#9f8f70',.5);
      if(sgn*si*6/(w+1)*rise+pitch>0)path([[x+sgn*(w+1),y-d-.9,z+15.2],[x+sgn*(w+1),y+d+.9,z+15.2],[x,y+d+.9,z+21.2],[x,y-d-.9,z+21.2]],bankVisible?accent[sgn>0?0:1]:slate[sgn>0?0:1]);
    }
    if(co>=0)forecourt();
  });
  const bankReading=transact&&phase>.15&&phase<.94&&showBalance&&before!==balance?'Ⓜ'+before+' → '+balance:'Ⓜ'+visibleFunds;
  const bankTag=(zh?'银行':'Bank')+' · '+(bankVisible?bankReading:zh?'保密':'Private');
  hit(bankX,bankY,floor+12,16,'bank-'+playerId);
  objects.sort((a,b)=>a.order-b.order).forEach(o=>o.draw());
  const bankTagWidth=marker(bankX,bankY,floor+28,bankTag,bankVisible?accent[1]:'#596a65');
  hit(bankX,bankY,floor+28,bankTagWidth/scale,'bank-'+playerId);
  return targets;
}
