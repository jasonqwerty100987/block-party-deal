import {streetGrid} from './estate-state.js';

// Pack neighboring signs as a cluster centered over their roofs. A rotation can
// project several roofs onto one pixel, even when the actual lots are far apart.
const gap=3;
const clamp=(value,min,max)=>Math.min(Math.max(value,min),max);
function packRow(row,width){
  const clusters=[];
  let offset=0;
  for(const sign of row.sort((a,b)=>a.roof.x-b.roof.x||a.gid-b.gid)){
    sign.offset=offset;
    let sum=sign.roof.x-sign.w/2-offset,count=1;
    while(clusters.length&&clusters.at(-1).mean>sum/count){
      const prior=clusters.pop();sum+=prior.sum;count+=prior.count;
    }
    clusters.push({sum,count,mean:sum/count});
    offset+=sign.w+gap;
  }
  let i=0;
  for(const cluster of clusters){
    const start=clamp(cluster.mean,gap,width-offset);
    for(let j=0;j<cluster.count;j++,i++)row[i].left=Math.round(start+row[i].offset);
  }
}
function drawLeader(line,roof,x,y){
  const dx=x-roof.x,dy=y-roof.y;
  line.style.left=roof.x+'px';line.style.top=roof.y+'px';
  line.style.width=Math.hypot(dx,dy)+'px';
  line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
}
export function districtSigns(canvas){
  const stage=canvas.parentElement,panel=stage.closest('.estate-panel'),overlay=stage.querySelector('.estate-placards');
  let signs=[],rowCount=0,tagHeight=0;
  function measure(){
    const width=stage.clientWidth,height=stage.clientHeight,pins=[...overlay.children],n=pins.length;
    if(!n||!width||!height){signs=[];return null;}
    const {rows,columns}=streetGrid(n,width);
    const available=Math.floor((width-8)/(columns+.48))-2;
    const slim=rows*32>height*.68||height<63;
    const mode=height<100&&n<=3&&available>=87?'inline':slim?'slim':n>=3&&available<109?'compact':'full';
    const cap=mode==='full'||mode==='inline'?Math.min(145,Math.max(98,available)):Math.min(96,Math.max(54,available));
    stage.dataset.density=mode;stage.style.setProperty('--roof-width',cap+'px');
    signs=pins.map(el=>{
      const button=el.querySelector('.plot-label');
      return {gid:Number(el.dataset.gid),button,line:el.firstElementChild,w:button.offsetWidth,h:button.offsetHeight};
    });
    const widest=Math.max(...signs.map(s=>s.w));
    rowCount=Math.ceil(n/Math.max(1,Math.floor((width-gap)/(widest+gap))));
    tagHeight=Math.max(...signs.map(s=>s.h))+gap;
    return {tagHeight,rows,columns,lanes:rowCount};
  }
  function place(targets,packed=false){
    const roofs=new Map(targets.filter(t=>t.labelAnchor).map(t=>[t.key,t]));
    const ready=signs.length>0&&signs.every(s=>roofs.has('group-'+s.gid));
    panel.classList.toggle('model-labelled',ready);
    if(!ready){delete stage.dataset.signs;return true;}
    stage.dataset.signs='floating';
    for(const sign of signs)sign.roof=roofs.get('group-'+sign.gid);
    // Back buildings generally project higher and get the upper lane. Within a
    // lane the labels follow the projected horizontal order at every camera angle.
    const depthOrder=[...signs].sort((a,b)=>a.roof.y-b.roof.y||a.roof.x-b.roof.x);
    const spread=depthOrder.reduce((range,s)=>[Math.min(range[0],s.roof.x),Math.max(range[1],s.roof.x)],[Infinity,-Infinity]);
    const sideOn=signs.length>3&&spread[1]-spread[0]<stage.clientWidth*.24;
    const lanes=sideOn&&!packed&&depthOrder[0].roof.y>(tagHeight*2+gap)?Math.max(2,rowCount):rowCount;
    const boxes=[],obstacles=[],width=stage.clientWidth,perRow=Math.ceil(signs.length/lanes);
    const control=stage.querySelector('.model-control');
    if(control)obstacles.push({left:control.offsetLeft,right:control.offsetLeft+control.offsetWidth,top:control.offsetTop,bottom:control.offsetTop+control.offsetHeight});
    const bank=targets.findLast(t=>t.key.startsWith('bank-'));
    if(bank)obstacles.push({left:bank.x-bank.r,right:bank.x+bank.r,top:bank.y-9,bottom:bank.y+9});
    for(let lane=0;lane<lanes;lane++){
      const row=depthOrder.slice(lane*perRow,(lane+1)*perRow);
      packRow(row,width);
      for(const s of row){
        const top=packed?gap+lane*tagHeight:Math.max(gap,Math.floor(s.roof.y-5-s.h));
        boxes.push({s,left:s.left,right:s.left+s.w,top,bottom:top+s.h});
      }
    }
    // First try the edges of nearby signs, the vault, and the camera controls.
    // This keeps most leaders vertical, even above a nearly full second street.
    const overlap=(a,b)=>a.left<b.right+gap&&a.right+gap>b.left&&a.top<b.bottom+gap&&a.bottom+gap>b.top;
    for(const box of boxes){
      const {s}=box,blockers=[...obstacles,...boxes.filter(other=>other!==box)];
      if(!blockers.some(other=>overlap(box,other)))continue;
      const xs=[box.left,...blockers.flatMap(r=>[r.right+gap,r.left-gap-s.w])];
      blockers.sort((a,b)=>b.bottom-a.bottom);
      let best=null;
      for(const x of xs){
        const left=clamp(Math.round(x),gap,width-s.w-gap),right=left+s.w;
        let bottom=Math.floor(s.roof.y-5);
        for(const r of blockers){
          if(left<r.right+gap&&right+gap>r.left&&r.bottom+gap>bottom-s.h)bottom=Math.min(bottom,Math.floor(r.top-gap));
        }
        const top=bottom-s.h;
        if(top<gap)continue;
        const cost=Math.hypot(left+s.w/2-s.roof.x,bottom-s.roof.y);
        if(!best||cost<best.cost)best={left,right,top,bottom,cost};
      }
      if(best)Object.assign(box,best);
      else if(!packed)return false;
    }
    for(const {s,left,right,top,bottom} of boxes){
      s.button.style.left=left+'px';s.button.style.top=top+'px';
      drawLeader(s.line,s.roof,clamp(s.roof.x,left+3,right-3),bottom);
    }
    return true;
  }
  return {measure,place};
}
