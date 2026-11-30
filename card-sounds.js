import {cards, districts} from './game.js';
import {playNote} from './ensemble.js';

const textures=new WeakMap(), recent=new WeakMap();
const hz=note=>440*2**((note-69)/12);
// Each public building has a stable wooden pitch when its deed lands.
const deedNotes={brown:51,sky:67,pink:70,orange:60,red:63,yellow:72,green:58,blue:65,rail:53,utility:55};

// One short, repeatable noise sample per audio context supplies paper and brushed attacks.
function paperTexture(ctx){
  if(textures.has(ctx))return textures.get(ctx);
  const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.3),ctx.sampleRate);
  const wave=buffer.getChannelData(0);
  let seed=293817;
  for(let i=0;i<wave.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    wave[i]=seed/2147483648-1;
  }
  textures.set(ctx,buffer);
  return buffer;
}

// Short acoustic phrases share the table's instruments; the coin and paper sounds stay distinct.
function voices(ctx,out){
  function envelope(time,length,level,attack){
    const gain=ctx.createGain();
    gain.gain.setValueAtTime(0,time);
    gain.gain.linearRampToValueAtTime(level,time+attack);
    gain.gain.exponentialRampToValueAtTime(.00008,time+length);
    gain.gain.linearRampToValueAtTime(0,time+length+.005);
    gain.connect(out);
    return gain;
  }
  function tone(time,start,end,length,level,type='sine',attack=.006){
    const osc=ctx.createOscillator(), gain=envelope(time,length,level,attack);
    osc.type=type;
    osc.frequency.setValueAtTime(start,time);
    if(end!==start)osc.frequency.exponentialRampToValueAtTime(end,time+length*.8);
    osc.connect(gain);
    osc.start(time);osc.stop(time+length+.006);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  function brush(time,start,end,length,level){
    const noise=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
    const gain=envelope(time,length,level,Math.min(.018,length/4));
    noise.buffer=paperTexture(ctx);
    filter.type='bandpass';filter.Q.value=.85;
    filter.frequency.setValueAtTime(start,time);
    filter.frequency.exponentialRampToValueAtTime(end,time+length);
    noise.connect(filter).connect(gain);
    noise.start(time);noise.stop(time+length+.006);
    noise.onended=()=>{noise.disconnect();filter.disconnect();gain.disconnect();};
  }
  function knock(time,freq,level=.16){
    tone(time,freq*1.6,freq,.095,level,'triangle',.002);
    tone(time,freq*3.65,freq*2.8,.033,level*.23,'sine',.002);
  }
  function ring(time,note,length=.29,level=.115){
    const f=hz(note);
    tone(time,f,f,length,level);
    tone(time,f*2.68,f*2.67,length*.38,level*.27,'sine',.003);
  }
  function reed(time,note,length,level){
    playNote(ctx,out,'reed',note,time,length,level*5.9);
  }
  return {tone,brush,knock,ring,reed};
}

function deal(v,time,soft=false){
  v.brush(time,1350,3900,.078,soft ? .17 : .27);
  v.brush(time+.067,1900,3300,.074,soft ? .14 : .22);
  v.knock(time+.125,370,soft ? .045 : .075);
}

function playAction(v,e,t){
  switch(e.kind){
    case 'bank':
      v.brush(t,1700,890,.11,.22);
      v.ring(t+.058,82,.26);
      v.ring(t+.12,87,.3,.085);
      break;
    case 'pay':
      // Private settlements and zero-asset payments use just the receipt stamp.
      if(!e.private&&e.amount>0){
        v.ring(t,77,.19,.095);
        v.ring(t+.052,70,.22,.09);
      }
      v.knock(t+.13,205);
      break;
    case 'place':case 'move':{
      const change=e.changes?.find(c=>c.gid===e.group);
      const setSize=districts[e.color]?.[3].length;
      if(e.kind==='move'||cards[e.card]?.type==='wild'){
        const descending=e.kind==='move';
        v.brush(t,descending?3400:1600,descending?950:3000,.125,.23);
        v.tone(t+.012,hz(descending?75:70),hz(descending?70:75),.115,.082,'triangle');
      }else v.brush(t,2400,1120,.073,.17);
      v.knock(t+.085,hz(deedNotes[e.color]??58));
      if(change&&setSize&&change.was<setSize&&change.now>=setSize){
        v.ring(t+.15,75,.31,.1);v.ring(t+.23,82,.4,.09);
      }
      break;
    }
    case 'house':case 'hotel':
      v.knock(t,205);v.knock(t+.1,295,.13);
      if(e.kind==='hotel'){v.knock(t+.195,395,.13);v.ring(t+.29,82,.33,.105);}
      break;
    case 'discard':
      v.brush(t,3550,660,.135,.27);v.knock(t+.11,168,.095);
      break;
    case 'draw':
      v.reed(t,72,.17,.106);v.reed(t+.063,75,.22,.093);
      if(e.received!==0)deal(v,t+.14,true);
      break;
    case 'rent':
      v.knock(t,276,.12);v.ring(t+.036,70,.24,.14);
      v.ring(t+.15,77,.26,.105);
      if(e.boost>0){
        v.ring(t+.225,82,.29,.12);
        if(e.boost>1)v.ring(t+.30,87,.31,.085);
      }
      break;
    case 'debt':
      v.knock(t,152,.20);v.knock(t+.128,137,.19);
      v.reed(t+.15,58,.21,.10);
      break;
    case 'birthday':
      v.ring(t,75,.20,.11);v.ring(t+.083,79,.21,.105);v.ring(t+.185,82,.36,.1);
      break;
    case 'steal':
      v.brush(t,1100,4100,.12,.21);
      v.tone(t+.045,hz(70),hz(82),.14,.11,'triangle');
      break;
    case 'swap':
      v.tone(t,hz(70),hz(77),.11,.125,'triangle');
      v.tone(t+.115,hz(77),hz(70),.13,.125,'triangle');
      break;
    case 'breaker':
      v.knock(t,158,.21);
      v.reed(t+.045,55,.29,.115);v.reed(t+.108,58,.25,.11);v.reed(t+.182,63,.32,.12);
      break;
    case 'no':
      v.knock(t,435,.17);v.knock(t+.036,302,.145);
      v.tone(t+.058,hz(70),hz(e.blocked===false?75:63),.175,.15,'triangle');
      break;
    case 'pass':
      v.knock(t,196,.10);
      v.reed(t+.064,e.blocked?63:67,.18,.072);
      break;
    case 'end':
      v.brush(t,1600,820,.115,.15);v.knock(t+.095,205,.085);
      break;
    case 'accept':
      v.brush(t,2600,1040,.12,.19);v.knock(t+.098,240,.14);
      if(e.effect==='swap')v.knock(t+.165,352,.12);
      else if(e.effect==='breaker')v.ring(t+.16,75,.31,.12);
      break;
  }
}

export function playCardSounds(ctx,destination,events=[],time,{prompt=false,turn=false,win=null}={}){
  const t=Math.max(ctx.currentTime,time??ctx.currentTime), v=voices(ctx,destination);
  if(win){
    const phrase=win==='won'?[63,67,70,75]:[70,67,63];
    phrase.forEach((note,i)=>v.reed(t+i*.145,note,i===phrase.length-1 ? .68 : .29,.15));
    if(win==='won'){
      v.ring(t+.43,82,.52,.10);
      v.reed(t+.44,58,.56,.10);
    }
    return;
  }
  const action=events.find(e=>e.kind!=='turnDraw');
  if(action){
    const last=recent.get(destination);
    if(!last||last.kind!==action.kind||t-last.time>=.14){
      playAction(v,action,t);
      recent.set(destination,{kind:action.kind,time:t});
    }
  }
  const autoDraw=events.some(e=>e.kind==='turnDraw'&&e.received!==0);
  if(autoDraw){
    const afterAction=action?.kind==='draw' ? .31 : .20;
    deal(v,action ? t+afterAction : t,!!action);
  }
  if(prompt){
    // A held two-note question rises above a request without repeating its own motif.
    const afterAction=action?.kind==='rent'&&action.boost>0 ? .37 : .23;
    const at=action ? t+afterAction : t;
    v.reed(at,75,.235,.14);v.reed(at+.135,77,.33,.14);
  }else if(turn){
    const at=t+(action ? .30 : autoDraw ? .14 : 0);
    playNote(ctx,destination,'piano',70,at,.21,.69);
    playNote(ctx,destination,'piano',75,at+.115,.30,.65);
  }
}
