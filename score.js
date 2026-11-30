import {pieces} from './scorebook.js';
import {playNote,playBrush} from './ensemble.js';

export const beatSeconds=60/94;
const sixteenth=beatSeconds/4;
const programme=[];
let length=0;
for(let visit=0;visit<3;visit++){
  for(const piece of pieces){
    const end=length+(piece.bars.length+2)*piece.beats*4;
    programme.push({piece,visit,start:length,end});
    length=end;
  }
}

// Take turns opening the table, including on short visits when only one tune fits.
export function openingStep(storage){
  let opening=0;
  try{
    const previous=storage.getItem('bp-score-opener');
    const index=pieces.findIndex(piece=>piece.style===previous);
    opening=(index+1)%pieces.length;
    storage.setItem('bp-score-opener',pieces[opening].style);
  }catch{}
  return programme[opening].start;
}

export function scoreBuses(ctx,output){
  // A dry center with quiet left/right room reflections. All three stems share
  // the space and the same master fader, including their tails when muted.
  const room=ctx.createGain();room.connect(output);
  const wall=ctx.createBiquadFilter();wall.type='lowpass';wall.frequency.value=2450;
  room.connect(wall);
  const reflections=ctx.createChannelMerger(2);
  for(const [channel,seconds] of [.031,.047].entries()){
    const reflection=ctx.createDelay(.08);reflection.delayTime.value=seconds;
    const level=ctx.createGain();level.gain.value=channel ? .085 : .11;
    wall.connect(reflection).connect(level);level.connect(reflections,0,channel);
  }
  reflections.connect(output);
  function stem(gain){
    const node=ctx.createGain();node.gain.value=gain;node.connect(room);
    return node;
  }
  return {base:stem(1),motion:stem(0),accent:stem(0)};
}

// Each style has its own rhythm section and soloists for the four phrases.
const players={
  bossa:{comp:'guitar',leads:['piano','piano','reed','piano'],alternate:'vibes'},
  waltz:{comp:'piano',leads:['reed','guitar','reed','vibes'],alternate:'piano'},
  swing:{comp:'piano',leads:['vibes','reed','piano','vibes'],alternate:'guitar'},
  ballad:{comp:'guitar',leads:['reed','piano','guitar','reed'],alternate:'piano'}
};
const chordBeats={
  bossa:[[0,6,12],[2,8],[0,7,12],[2,10],[0,6],[3,8,14],[0,6,11],[2,8]],
  waltz:[[4,8],[4],[0,6],[4,9],[4,8],[2,8],[4,8],[4]],
  swing:[[3,10],[6],[0,10],[4,14],[2,8],[6,12],[3,10],[4]],
  ballad:[[0],[2,10],[0,8],[5],[0,10],[2],[0,8],[0]]
};
const phraseDynamics=[.91,.96,1,.86,.93,1.03,1.06,.90];
const percussion=new Set(['brush','rim','shaker']);
const pitchClass=n=>(n%12+12)%12;
const low=n=>36+pitchClass(n);
const nearest=(pitch,reference)=>pitch+12*Math.round((reference-pitch)/12);

function secondBass(bar,nextRoot){
  const intervals=bar.voicing.map(n=>pitchClass(n-bar.bass));
  // Keep altered fifths in diminished chords and melodic slash bass lines.
  const interval=[7,6,8,3,4].find(i=>intervals.includes(i))??7;
  const voice=nearest(bar.bass+interval,(bar.bass+nextRoot)/2);
  return voice<32?voice+12:voice;
}
function approach(current,target){
  return target+(current>target?1:-1);
}

function phraseEvents(entry,barNumber,nextPiece){
  const {piece,visit}=entry,{bars,style,beats}=piece;
  const width=beats*4,events=Array.from({length:width},()=>[]);
  const add=(stem,instrument,pitch,at,hold,velocity,delay=0)=>{
    let offset=delay;
    if(style==='swing'&&at%4===2)offset+=.13*beatSeconds;
    if(style==='waltz'&&at===4)offset+=.018;
    events[at].push({stem,instrument,pitch,hold:hold*sixteenth,velocity,offset});
  };
  const chord=(instrument,notes,at,hold,level,roll=.011,stem='base')=>{
    notes.forEach((n,i)=>add(stem,instrument,n,at,hold,level*(i===notes.length-1?1:.85),i*roll));
  };
  // Two-bar handoff. Let the ending ring, then use the dominant of the incoming
  // first chord. The next tune's comping instrument introduces its sound here.
  if(barNumber>=bars.length){
    const last=bars.at(-1),first=nextPiece.bars[0];
    if(barNumber===bars.length){
      add('base','bass',last.bass,0,width-3,.64);
      chord(players[style].comp,last.voicing,0,width*.63,.34,.032);
      add('base','piano',nearest(last.bass,68),width-4,3,.34,.02);
    }else{
      const dominant=low(first.bass+7);
      const pivot=[nearest(dominant+10,53),nearest(dominant+4,60),nearest(dominant+14,66)].sort((a,b)=>a-b);
      add('base','bass',dominant,0,width*.5,.63);
      chord(players[nextPiece.style].comp,pivot,2,width*.55,.39,.022);
      add('motion','bass',approach(dominant,first.bass),width-2,1.4,.47);
      add('base','brush',0,width-3,1,.24);
    }
    return events;
  }

  const bar=bars[barNumber],next=bars[barNumber+1]||bar;
  const section=Math.floor(barNumber/8)%4,line=barNumber%8;
  const band=players[style],closing=line===7;
  const variation=visit%2===1||visit===2&&section%2===1;
  const melody=variation&&bar.alternate?bar.alternate:bar.melody;
  const lead=visit>0&&(section+visit)%3===0?band.alternate:band.leads[section];
  // Make the returning head familiar while changing the ensemble around it.
  const comp=lead===band.comp?(band.comp==='piano'?'guitar':'piano'):band.comp;
  const dynamic=phraseDynamics[line]*(section===2?1.02:1);
  const leadLevel=lead==='reed' ? .77 : .93;
  for(const [i,[at,midi,hold]] of melody.entries()){
    const singing=lead==='reed'||lead==='vibes';
    const articulation=singing?.998:style==='swing'?.88:.96;
    const touch=(i===0?.91:i===melody.length-1?.86:1)*(at%4===0?1:.94);
    add('base',lead,midi,at,hold*articulation,leadLevel*dynamic*touch,.012+(singing?.009:0));
  }

  const rhythmIndex=(line+(section===2?2:0)+(visit===1&&section!==0?4:0))%8;
  const beatsToPlay=chordBeats[style][closing?7:rhythmIndex];
  for(const [i,at] of beatsToPlay.entries()){
    let voicing=bar.voicing;
    // Shell voicings and the occasional single upper answer clear the lead's space.
    if(i>0&&voicing.length>2)voicing=[voicing[0],voicing.at(-1)];
    const hold=style==='ballad'?(i?4:7):style==='bossa'?(i?2.4:3.4):style==='waltz'?3.4:2.2;
    chord(comp,voicing,at,hold,(i?.34:.42)*dynamic,style==='ballad'?.037:.010);
  }

  const root=bar.bass,other=secondBass(bar,next.bass),pickup=approach(other,next.bass);
  const bass=(at,pitch,hold,touch,stem='base')=>add(stem,'bass',pitch,at,hold,touch*dynamic);
  if(style==='bossa'){
    bass(0,root,5.9,.91);
    if(!closing)bass(line%3===2?7:8,other,4.8,.78);
    if(line%4===1||line===6)bass(14,pickup,1.45,.60,'motion');
    if(!closing){
      add('base','shaker',0,6,1,.31);
      add('motion','rim',0,line%2?6:12,1,.51);
      for(const at of [2,10,14])add('accent','shaker',0,at,1,at===10?.55:.41);
    }
  }else if(style==='waltz'){
    bass(0,root,closing?8:5.3,.89);
    if(line%2===0)bass(8,other,2.7,.64);
    else if(!closing)bass(8,pickup,2.5,.56,'motion');
    if(!closing){
      add('motion','brush',0,4,1,.50);
      add('accent','brush',0,8,1,.56);
    }
  }else if(style==='swing'){
    bass(0,root,3.6,.92);
    bass(8,other,closing?5.1:3.4,.83);
    if(!closing){
      bass(4,nearest(bar.voicing[0],root+3),3.3,.67,line>=4?'base':'motion');
      bass(12,pickup,3.35,.70,'motion');
      add('base','brush',0,4,1,.34);
      add('motion','brush',0,12,1,.62);
      if(line%2===0)add('accent','rim',0,10,1,.47);
      add('accent','shaker',0,14,1,.45);
    }
  }else{
    bass(0,root,closing?12:9.6,.88);
    if(line===2||line===6)bass(10,other,4.7,.66);
    if(line===3||line===6)add('base','brush',0,12,1,.28);
    if(!closing)add('motion','brush',0,8,1,.48);
    if(line%2===1&&!closing)bass(14,pickup,1.6,.55,'accent');
  }

  // Answer a phrase when the soloist leaves the end of the bar open.
  const release=melody.reduce((end,[at,,hold])=>Math.max(end,at+hold),0);
  if(release<=width-4&&(line%2===1||section===2)){
    const answer=lead==='vibes'?'piano':'vibes';
    const top=bar.voicing.at(-1);
    add(closing?'base':'motion',answer,nearest(top,70),width-4,2.4,closing?.47:.55);
    if(!closing)add('accent',answer,nearest(next.voicing.at(-1),70),width-2,1.6,.49);
  }
  if(!closing&&line%2===0){
    const at=style==='waltz'?6:style==='ballad'?10:14;
    const note=bar.voicing[1];
    add('accent',comp,nearest(note,65),at,style==='ballad'?4:1.9,.48,.021);
  }
  return events;
}

let cachedStart=-1,cachedEvents;
export function scheduleScoreStep(ctx,buses,step,time){
  const at=step%length;
  const index=programme.findIndex(item=>at<item.end);
  const entry=programme[index],width=entry.piece.beats*4;
  const relative=at-entry.start,pulse=relative%width,start=at-pulse;
  if(start!==cachedStart){
    cachedEvents=phraseEvents(entry,Math.floor(relative/width),programme[(index+1)%programme.length].piece);
    cachedStart=start;
  }
  for(const event of cachedEvents[pulse]){
    const {stem,instrument,pitch,hold,velocity,offset}=event;
    if(percussion.has(instrument))playBrush(ctx,buses[stem],time+offset,velocity,instrument);
    else playNote(ctx,buses[stem],instrument,pitch,time+offset,hold,velocity);
  }
}
