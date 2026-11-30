import {pieces} from './scorebook.js';
import {playNote,playBrush} from './ensemble.js';
import {chamberParts} from './chamber-parts.js';

const tempo={bossa:86,waltz:107,swing:104,ballad:76};
const programme=[],timeline=[0];
for(let visit=0;visit<3;visit++){
  for(const [i,piece] of pieces.entries()){
    const width=piece.beats*4,start=timeline.length-1;
    const body=piece.bars.length*width,bridge=2*width;
    const pulse=15/tempo[piece.style],next=15/tempo[pieces[(i+1)%pieces.length].style];
    for(let k=0;k<body+bridge;k++){
      const blend=Math.max(0,k-body)/(bridge-1);
      timeline.push(timeline.at(-1)+pulse+(next-pulse)*blend);
    }
    programme.push({piece,visit,start,end:timeline.length-1});
  }
}
const steps=timeline.length-1,period=timeline[steps];

// Score time includes the two-bar accelerando or ritardando between players' grooves.
export function scoreTime(step){
  const cycle=Math.floor(step/steps),position=step-cycle*steps,index=Math.floor(position);
  const fraction=position-index;
  return cycle*period+timeline[index]+fraction*(timeline[index+1]-timeline[index]);
}
export function stepAtOrAfter(time){
  const cycle=Math.floor(time/period),position=time-cycle*period;
  let lo=0,hi=steps;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(timeline[mid]<position-1e-8)lo=mid+1;
    else hi=mid;
  }
  return cycle*steps+lo;
}
export function openingStep(storage){
  let opening=0;
  try{
    const previous=storage.getItem('bp-score-opener');
    opening=(pieces.findIndex(piece=>piece.style===previous)+1)%pieces.length;
    storage.setItem('bp-score-opener',pieces[opening].style);
  }catch{}
  return programme[opening].start;
}

// One shared acoustic room: early wall reflections followed by a short, damped
// stereo tail. A direct signal keeps each instrument present in a mono downmix.
function roomReturn(ctx,input,output){
  const rate=ctx.sampleRate,impulse=ctx.createBuffer(2,Math.ceil(.48*rate),rate);
  const scale=.011*Math.sqrt(44100/rate);
  for(let ch=0;ch<2;ch++){
    const x=impulse.getChannelData(ch);
    let seed=9144+ch*77,wood=0;
    for(let i=Math.round(.026*rate);i<x.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      wood+=.34*(seed/2147483648-1-wood);
      const t=i/rate;
      x[i]=wood*scale*Math.exp(-12*t)*Math.min(1,(t-.025)*38);
    }
    const taps=ch?[.016,.031,.052,.076]:[.011,.038,.047,.069];
    taps.forEach((t,i)=>{x[Math.round(t*rate)]+=[.092,.063,-.042,.031][i];});
  }
  const verb=ctx.createConvolver();verb.normalize=false;verb.buffer=impulse;
  const highpass=ctx.createBiquadFilter();highpass.type='highpass';highpass.frequency.value=185;
  const damping=ctx.createBiquadFilter();damping.type='lowpass';damping.frequency.value=4700;
  input.connect(highpass).connect(damping).connect(verb).connect(output);
}

export function scoreBuses(ctx,output){
  const stage=ctx.createGain();stage.gain.value=1.12;stage.connect(output);roomReturn(ctx,stage,output);
  function fader(level){
    const g=ctx.createGain();g.gain.value=level;g.connect(stage);return g;
  }
  const base=fader(1),motion=fader(0),accent=fader(0);
  // Each desk has its own stereo seat. The sends give the quiet ensemble real
  // inner voices; the same performance opens out continuously with table tension.
  function desk(pan,dry,moving=0,high=0){
    const seat=ctx.createStereoPanner();seat.pan.value=pan;
    for(const [amount,bus] of [[dry,base],[moving,motion],[high,accent]]){
      if(!amount)continue;
      const send=ctx.createGain();send.gain.value=amount;seat.connect(send).connect(bus);
    }
    return seat;
  }
  return {base,motion,accent,parts:{
    lead:desk(-.045,.94),chords:desk(-.37,.89,.055),bass:desk(0,.91),
    cello:desk(.27,.59,.18),answer:desk(.37,.56,.29,.10),
    drums:desk(.09,.82,.10),walk:desk(0,.10,.75),brushes:desk(-.19,.43,.45,.13),
    fills:desk(.18,.04,.20,.60)
  }};
}

const band={
  bossa:{comp:'guitar',leads:['piano','flute','piano','guitar'],other:'piano',reply:'flute'},
  waltz:{comp:'piano',leads:['flute','guitar','reed','piano'],other:'guitar',reply:'guitar'},
  swing:{comp:'guitar',leads:['reed','piano','guitar','reed'],other:'piano',reply:'guitar'},
  ballad:{comp:'guitar',leads:['piano','flute','guitar','piano'],other:'flute',reply:'flute'}
};
const chordBeats={
  bossa:[[0,6,12],[2,8],[0,7,12],[2,10],[0,6],[3,8,14],[0,6,11],[2,8]],
  waltz:[[4,8],[4],[0,6],[4,9],[4,8],[2,8],[4,8],[4]],
  swing:[[3,10],[6],[0,10],[4,14],[2,8],[6,12],[3,10],[4]],
  ballad:[[1,9],[2],[0,10],[4],[0,9],[2,10],[0,8],[0]]
};
const dynamics=[.91,.96,1,.86,.93,1.03,1.06,.90];
const drums=new Set(['frame','sweep','brush','rim','shaker']);
const pitchClass=n=>(n%12+12)%12;
const nearest=(pitch,reference)=>pitch+12*Math.round((reference-pitch)/12);
const approach=(current,target)=>target+(current>target?1:-1);
function secondBass(bar,next){
  const intervals=bar.voicing.map(n=>pitchClass(n-bar.bass));
  const interval=[7,6,8,3,4].find(i=>intervals.includes(i))??7;
  const voice=nearest(bar.bass+interval,(bar.bass+next)/2);
  return voice<32?voice+12:voice;
}

// A pickup swings with the rest of the phrase. The bass anchors the beat, while
// picked strings, bow and breath retain slightly different onset timing.
function pocket(style,at,bar,part){
  const beat=60/tempo[style],sub=at%4;
  if(style==='swing')return [0,.071,.151,.069][sub]*beat;
  if(style==='waltz')return (at===4?.022:at===8?.009:0)+(part==='lead'?.010:0);
  if(style==='bossa')return (sub===2?.009:0)+(bar%2&&part==='chords'?.008:0);
  return part==='lead'?.019:sub===2?.012:0;
}

function phraseEvents(entry,barNumber,nextPiece){
  const {piece,visit}=entry,{bars,style,beats}=piece,width=beats*4;
  const events=Array.from({length:width},()=>[]);
  const add=(part,instrument,pitch,at,hold,level,delay=0)=>{
    events[at].push({part,instrument,pitch,hold,level,delay:delay+pocket(style,at,barNumber,part)});
  };
  const hit=(part,instrument,at,level)=>add(part,instrument,0,at,1,level);
  const chord=(instrument,notes,at,hold,level,roll=.014)=>{
    notes.forEach((n,i)=>add('chords',instrument,n,at,hold,level*(i===notes.length-1?1:.88),i*roll));
  };
  const players=band[style];
  if(barNumber>=bars.length){
    const last=bars.at(-1),first=nextPiece.bars[0];
    if(barNumber===bars.length){
      add('bass','bass',last.bass,0,width-3,.66);
      chord(players.comp,last.voicing,0,width*.65,.37,.031);
      add('cello','cello',nearest(last.voicing[1],55),2,width-2,.44);
    }else{
      const dom=36+pitchClass(first.bass+7);
      const pivot=[nearest(dom+10,53),nearest(dom+4,60),nearest(dom+14,66)].sort((a,b)=>a-b);
      add('bass','bass',dom,0,width*.58,.63);
      chord(band[nextPiece.style].comp,pivot,2,width*.57,.36,.023);
      add('cello','cello',pivot[0],0,width-4,.46);
      add('walk','bass',approach(dom,first.bass),width-2,1.4,.57);
      hit('brushes','sweep',width-4,.45);
    }
    return events;
  }

  const bar=bars[barNumber],next=bars[barNumber+1]||bar;
  const section=Math.floor(barNumber/8)%4,line=barNumber%8,closing=line===7;
  const variation=visit%2===1||visit===2&&section%2===1;
  const melody=variation&&bar.alternate?bar.alternate:bar.melody;
  const lead=visit>0&&(section+visit)%3===0?players.other:players.leads[section];
  const comp=lead===players.comp?(lead==='piano'?'guitar':'piano'):players.comp;
  const level=dynamics[line]*(section===2?1.02:1),wind=lead==='flute'||lead==='reed';
  for(const [i,[at,midi,hold]] of melody.entries()){
    const detached=style==='swing'&&hold<=3;
    const touch=(i===0?.95:i===melody.length-1?.85:1)*(at%4===0?1:.94);
    add('lead',lead,midi,at,hold*(detached?.83:wind?.99:.94),level*touch*(wind?.76:.94),.010);
  }

  const parts=chamberParts(style,barNumber,visit);
  for(const [at,midi,hold,touch] of parts.cello)add('cello','cello',midi,at,hold,touch*.74*level,.012);
  const reply=lead===players.reply?(lead==='flute'?'guitar':'flute'):players.reply;
  for(const [at,midi,hold,touch] of parts.answer){
    add('answer',reply,midi,at,hold,touch*level*(reply==='flute'?.89:1.07),.021);
  }

  const rhythm=(line+(section===2?2:0)+(visit===1&&section!==0?4:0))%8;
  const positions=chordBeats[style][closing?7:rhythm];
  for(const [i,at] of positions.entries()){
    const v=bar.voicing;
    if(style==='ballad'){
      // Thumb, inner notes, treble: let the strings resonate across each other.
      const room=(positions[i+1]??width)-at;
      const picking=i?[1,v.length-1]:[0,1,v.length-1];
      const spacing=room>=7?2:1;
      picking.forEach((n,j)=>add('chords',comp,v[n],at+j*spacing,Math.min(7,room-j*spacing+.8),(.48-j*.023)*level,.010));
    }else if(style==='bossa'&&i===0&&at===0){
      add('chords',comp,v[0],at,4.6,.47*level);
      chord(comp,v.slice(1),at+1,3.0,.45*level,.009);
    }else{
      const notes=i?[v[1],v.at(-1)]:v;
      const hold=style==='waltz'?(i?2.8:3.6):style==='swing'?2.6:i?2.1:3.45;
      chord(comp,notes,at,hold,(i?.36:.43)*level,style==='waltz'?.021:.011);
    }
  }

  const root=bar.bass,other=secondBass(bar,next.bass),pickup=approach(other,next.bass);
  const bass=(at,pitch,hold,touch,part='bass')=>add(part,'bass',pitch,at,hold,touch*level);
  if(style==='bossa'){
    bass(0,root,6.15,.92);
    if(!closing)bass(line%3===2?7:8,other,5.0,.78);
    if(line%4===1||line===6)bass(14,pickup,1.45,.65,'walk');
    hit('drums','frame',0,.48);
    if(!closing){
      const accents=line%2?[2,8,14]:[0,6,12];
      for(const at of accents)hit('brushes','shaker',at,at===6||at===8?.60:.42);
      hit('drums','rim',line%2?10:6,.40);
      if(line===3||line===6)hit('fills','sweep',12,.52);
    }
  }else if(style==='waltz'){
    bass(0,root,closing?8:6.3,.85);
    if(line%2===0)bass(8,other,2.7,.63);
    else if(!closing)bass(8,pickup,2.5,.56,'walk');
    if(!closing){
      hit('drums','sweep',4,.46);
      if(line%2===0)hit('brushes','brush',8,.54);
      if(line===5||line===6)hit('fills','frame',0,.46);
    }
  }else if(style==='swing'){
    bass(0,root,3.7,.91);bass(8,other,closing?5.0:3.55,.82);
    if(!closing){
      bass(4,nearest(bar.voicing[0],root+3),3.4,.67,line>=4?'bass':'walk');
      bass(12,pickup,3.5,.71,'walk');
      hit('drums','sweep',line%2?4:0,.48);
      hit('brushes','brush',4,.54);hit('drums','brush',12,.53);
      if(line%4===1||line===6)hit('fills','rim',14,.51);
    }
  }else{
    bass(0,root,closing?13:10.3,.80);
    if(line===2||line===6)bass(10,other,4.8,.63);
    if(line===1||line===4)hit('drums','frame',0,.39);
    if(!closing)hit('brushes','sweep',8,.48);
    if(line===3||line===6)bass(14,pickup,1.6,.53,'walk');
  }
  return events;
}

let cachedStart=-1,cachedEvents;
export function scheduleScoreStep(ctx,buses,step,time){
  const at=step%steps;
  const index=programme.findIndex(item=>at<item.end);
  const entry=programme[index],width=entry.piece.beats*4;
  const relative=at-entry.start,pulse=relative%width,start=at-pulse;
  if(start!==cachedStart){
    cachedEvents=phraseEvents(entry,Math.floor(relative/width),programme[(index+1)%programme.length].piece);
    cachedStart=start;
  }
  const origin=scoreTime(step);
  for(const {part,instrument,pitch,hold,level,delay} of cachedEvents[pulse]){
    const bus=buses.parts[part];
    if(drums.has(instrument))playBrush(ctx,bus,time+delay,level,instrument);
    else playNote(ctx,bus,instrument,pitch,time+delay,scoreTime(step+hold)-origin,level);
  }
}
