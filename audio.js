import {districts,groupsForGoal} from './game.js';
import {scoreTime,stepAtOrAfter,openingStep,scoreBuses,scheduleScoreStep} from './score.js';
import {playCardSounds} from './card-sounds.js';

export function tableTension(s){
  if(!s||s.phase!=='play')return 0;
  const goal=s.rules.goal;
  const progress=s.players.map(player=>{
    const fractions=groupsForGoal(player,s.rules).map(group=>Math.min(1,group.cards.length/districts[group.color][3].length));
    return fractions.sort((a,b)=>b-a).slice(0,goal).reduce((sum,n)=>sum+n,0)/goal;
  }).sort((a,b)=>b-a);
  const request=s.pending;
  let stakes=0;
  if(request){
    if(request.effect==='charge')stakes=.08+.15*Math.min(1,request.amount/10);
    else stakes=request.effect==='breaker' ? .25 : .16;
    if(request.counter)stakes+=.08;
  }
  return Math.min(1,.8*(progress[0]||0)+.12*(progress[1]||0)+stakes);
}

const clamp=n=>Math.min(1,Math.max(0,n));
const accent=t=>Math.max(0,(t-.38)/.62);
function rampValue(line,time){
  if(time>=line.end)return line.to;
  return line.from+(line.to-line.from)*clamp((time-line.start)/(line.end-line.start));
}
// Anchor every change at the instantaneous level, including mid-ramp reversals.
function fade(node,line,to,now,duration){
  const from=rampValue(line,now);
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(from,now);
  node.gain.linearRampToValueAtTime(to,now+duration);
  return {start:now,end:now+duration,from,to};
}
const silence=()=>({start:0,end:0,from:0,to:0});
export class TableAudio{
  constructor(storage){
    this.storage=storage;
    let saved={},previous;
    try{previous=storage.getItem('bp-sound');saved=JSON.parse(storage.getItem('bp-mix'))||{};}catch{}
    const volume=(key,initial)=>typeof saved[key]==='number'&&Number.isFinite(saved[key])?clamp(saved[key]):initial;
    this.muted=typeof saved.muted==='boolean'?saved.muted:previous==='no';
    this.musicEnabled=saved.musicEnabled!==false;
    this.music=volume('music',.6);
    this.effects=volume('effects',.75);
    this.visible=true;this.playing=false;this.target=0;
    this.step=null;this.clock=null;this.idle=null;this.intensity=silence();
    this.musicLine=silence();this.effectsLine=silence();
  }
  save(){
    try{this.storage.setItem('bp-mix',JSON.stringify({muted:this.muted,musicEnabled:this.musicEnabled,music:this.music,effects:this.effects}));}catch{}
  }
  get audible(){return !this.muted&&(this.musicEnabled&&this.music>0||this.effects>0);}
  unlock(){
    if(!this.visible||!this.audible)return;
    if(!this.ctx){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio)return;
      try{
        const ctx=new Audio();
        const gain=(output,level)=>{const g=ctx.createGain();g.gain.value=level;g.connect(output);return g;};
        this.musicOut=gain(ctx.destination,0);this.effectsOut=gain(ctx.destination,0);
        this.promptFader=gain(this.musicOut,1);
        this.buses=scoreBuses(ctx,this.promptFader);
        this.ctx=ctx;
        ctx.onstatechange=()=>this.sync();
        this.mixLayers();
      }catch{return;}
    }
    this.wake();
    this.sync();
  }
  wake(){
    if(!this.ctx||!this.visible||!this.audible||this.ctx.state==='running'||this.waking)return;
    this.waking=this.ctx.resume().catch(()=>{}).finally(()=>{this.waking=null;});
  }
  mixLayers(){
    if(!this.ctx)return;
    const now=this.ctx.currentTime,from=rampValue(this.intensity,now),to=this.target;
    if(this.intensity.to===to)return;
    const step=this.step??0;
    const duration=Math.max(scoreTime(step+16)-scoreTime(step),Math.abs(to-from)*(to>from?14:18));
    const end=now+duration;
    this.intensity={start:now,end,from,to};
    const motion=this.buses.motion.gain,high=this.buses.accent.gain;
    motion.cancelScheduledValues(now);motion.setValueAtTime(from,now);motion.linearRampToValueAtTime(to,end);
    high.cancelScheduledValues(now);high.setValueAtTime(accent(from),now);
    if((from-.38)*(to-.38)<0)high.linearRampToValueAtTime(0,now+duration*(.38-from)/(to-from));
    high.linearRampToValueAtTime(accent(to),end);
  }
  scene(playing,tension=0){
    if(playing&&!this.playing&&!this.clock){
      this.next=null;
      if(this.ctx){
        const now=this.ctx.currentTime;
        for(const bus of [this.buses.motion,this.buses.accent]){
          bus.gain.cancelScheduledValues(now);bus.gain.setValueAtTime(0,now);
        }
      }
      this.intensity=silence();
    }
    this.playing=playing;this.target=tension;
    this.mixLayers();this.sync();
  }
  setMusicEnabled(on){
    this.musicEnabled=on;this.save();
    if(on)this.unlock();
    this.sync();
  }
  setVisible(visible){
    if(this.visible&&!visible)this.retireCues();
    this.visible=visible;this.sync();
  }
  setMuted(muted){
    if(muted)this.retireCues();
    this.muted=muted;this.save();
    if(!muted)this.unlock();
    this.sync();
  }
  setVolume(channel,value){
    if(channel==='effects'&&value===0)this.retireCues();
    this[channel]=clamp(value);this.save();this.unlock();this.sync();
  }
  tick(){
    if(this.ctx.state!=='running')return;
    this.step??=openingStep(this.storage);
    const now=this.ctx.currentTime;
    // If the UI stalls, skip missed subdivisions on the existing musical grid.
    if(this.next<now){
      const origin=scoreTime(this.step);
      this.step=stepAtOrAfter(origin+now-this.next);
      this.next+=scoreTime(this.step)-origin;
    }
    while(this.next<now+.22){
      scheduleScoreStep(this.ctx,this.buses,this.step,this.next);
      this.next+=scoreTime(this.step+1)-scoreTime(this.step);
      this.step++;
    }
  }
  stopClock(){
    clearInterval(this.clock);this.clock=null;
    clearTimeout(this.stopTimer);this.stopTimer=null;
  }
  sync(){
    const ctx=this.ctx;if(!ctx)return;
    const audible=this.visible&&this.audible,score=audible&&this.musicEnabled&&this.music>0&&this.playing;
    const music=score?this.music:0,effects=audible?this.effects:0;
    const now=ctx.currentTime,fadeTime=audible&&this.music>0 ? .95 : .055;
    if(music!==this.musicLine.to)this.musicLine=fade(this.musicOut,this.musicLine,music,now,score ? .32 : fadeTime);
    if(effects!==this.effectsLine.to)this.effectsLine=fade(this.effectsOut,this.effectsLine,effects,now,.035);
    if(score){
      if(this.stopTimer){clearTimeout(this.stopTimer);this.stopTimer=null;}
      if(!this.clock&&ctx.state==='running'){
        this.next??=now+.035;this.tick();this.clock=setInterval(()=>this.tick(),85);
      }
    }else if(this.clock&&!this.stopTimer){
      if(!this.visible)this.stopClock();
      else this.stopTimer=setTimeout(()=>this.stopClock(),fadeTime*1000+30);
    }
    if(audible&&this.playing){
      clearTimeout(this.idle);this.idle=null;this.wake();
    }else if(!this.idle&&ctx.state==='running'){
      // Allow queued victory notes / settings samples to ring out before idling.
      this.idle=setTimeout(()=>{
        this.idle=null;
        if(!this.visible||!this.audible||!this.playing)ctx.suspend().catch(()=>{});
      },this.visible?1550:65);
    }
  }
  // Detach scheduled replies too, so an old prompt cannot sound when a tab returns.
  retireCues(){
    const bus=this.cueBus;
    if(!bus)return;
    const now=this.ctx.currentTime;
    bus.gain.setValueAtTime(1,now);bus.gain.linearRampToValueAtTime(0,now+.035);
    setTimeout(()=>bus.disconnect(),55);this.cueBus=null;
  }
  cue(events,options={}){
    if(!this.ctx||!this.visible||this.muted||!this.effects)return;
    this.wake();
    clearTimeout(this.idle);this.idle=null;this.sync();
    if(!this.cueBus){
      this.cueBus=this.ctx.createGain();this.cueBus.connect(this.effectsOut);
    }
    const now=this.ctx.currentTime;
    if(options.prompt&&now>=(this.promptUntil??0)){
      // Leave a little room for the local response cue without moving any musical beat.
      const bed=this.promptFader.gain;
      bed.setValueAtTime(1,now);bed.linearRampToValueAtTime(.80,now+.045);
      bed.setValueAtTime(.80,now+.32);bed.linearRampToValueAtTime(1,now+.79);
      this.promptUntil=now+.79;
    }
    playCardSounds(this.ctx,this.cueBus,events,now+.025,options);
  }
}
