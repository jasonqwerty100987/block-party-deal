// The pitched percussion and strings are tiny instruments made in memory. A sample
// covers four adjacent semitones. Its overtones keep decaying while a key is held.
const rate=22050, contexts=new WeakMap();
const pitch=midi=>440*2**((midi-69)/12);
const shape={
  piano:{length:3.4,attack:.007,release:.20,level:.16,tone:2650},
  guitar:{length:2.65,attack:.004,release:.16,level:.16,tone:3550},
  bass:{length:2.4,attack:.009,release:.115,level:.19,tone:1900},
  vibes:{length:3.8,attack:.005,release:.30,level:.14,tone:4100}
};

function cache(ctx){
  let sounds=contexts.get(ctx);
  if(!sounds){sounds=new Map();contexts.set(ctx,sounds);}
  return sounds;
}

// A freely decaying resonant mode. The recurrence avoids per-sample trig or
// envelope lookup. The shortest-lived modes supply the changing attack color.
function resonance(samples,hz,strength,decay,phase=0){
  if(hz>rate*.45||Math.abs(strength)<.0003)return;
  const w=2*Math.PI*hz/rate,damp=Math.exp(-1/(rate*decay));
  const a=2*damp*Math.cos(w),b=damp*damp;
  let current=strength*Math.sin(phase),prior=strength*Math.sin(phase-w)/damp;
  const end=Math.min(samples.length,Math.ceil(rate*decay*8));
  for(let i=0;i<end;i++){
    samples[i]+=current;
    const next=a*current-b*prior;prior=current;current=next;
  }
}

function noise(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
}

// A fingertip displaces a nylon string at a particular point along its length.
// Release the two travelling waves into a fractional delay with bridge losses.
// Its actual vibration drives the wooden body, so its resonance follows the note.
function nylonString(out,f,firm,random){
  const period=rate/f,loss=firm ? .23 : .34;
  const n=Math.floor(period-loss),fraction=period-loss-n;
  const line=new Float32Array(n);
  const position=(firm ? .148 : .224)+random()*.024;
  for(let i=0;i<n;i++){
    const u=i/n;
    line[i]=(u<position?u/position:(1-u)/(1-position))-.5;
  }
  const decay=Math.exp(-1/(f*(firm?1.18:1.06)));
  let index=0,previous=line[n-1],priorFiltered=previous;
  for(let i=0;i<out.length;i++){
    const wave=line[index],filtered=wave+loss*(previous-wave);
    line[index]=decay*(filtered+fraction*(priorFiltered-filtered));
    out[i]=.52*wave+.48*(wave-previous)*Math.min(14,period*.16);
    previous=wave;priorFiltered=filtered;
    if(++index===n)index=0;
  }
  const bridge=new Float32Array(out);
  for(const [hz,q,weight] of [[106,4,.40],[196,6,.55],[405,4,.30],[780,3,.21]]){
    const w=2*Math.PI*hz/rate,alpha=Math.sin(w)/(2*q);
    const a=2*Math.cos(w)/(1+alpha),b=(1-alpha)/(1+alpha),drive=alpha/(1+alpha);
    let y1=0,y2=0,x1=0,x2=0;
    for(let i=0;i<out.length;i++){
      const x=bridge[i],y=drive*(x-x2)+a*y1-b*y2;
      out[i]+=weight*y;y2=y1;y1=y;x2=x1;x1=x;
    }
  }
}

function stringSample(ctx,name,root,firm){
  const bank=cache(ctx),key=name+root+(firm?'f':'');
  if(bank.has(key))return bank.get(key);
  const spec=shape[name],buf=ctx.createBuffer(1,Math.ceil(spec.length*rate),rate);
  const x=buf.getChannelData(0),f=pitch(root),random=noise(root+317*name.length+(firm?57:0));
  if(name==='piano'){
    // Hammer position and felt hardness shape the struck modes. The energy
    // briefly enters the soundboard; detuned unisons then ring more gently.
    const strike=.116+.012*random(),detune=root<51 ? .00065 : .00115;
    for(let h=1;h<=12;h++){
      const freq=f*h*Math.sqrt(1+.000065*(h*h-1));
      const felt=1/(1+(h*f/(firm?2450:1490))**2);
      const weight=Math.sin(h*Math.PI*strike)/(h*Math.sin(Math.PI*strike))*felt/h**.58;
      const decay=(1.45/(1+.28*(h-1)**1.34))*(220/f)**.19;
      const angle=random()*.13;
      resonance(x,freq,weight,decay,angle);
      resonance(x,freq*(1+detune),weight*.50,decay*1.14,angle+.18);
      if(h<6)resonance(x,freq*(1-detune*.83),weight*.27,.20*decay,angle+.43);
    }
    resonance(x,146,.05,.046);resonance(x,285,.043,.06,.6);
  }else if(name==='guitar'){
    nylonString(x,f,firm,random);
  }else if(name==='bass'){
    // A pizzicato string initially speaks through the bridge before the body
    // settles into its fundamental. Keep its low mids present on phone speakers.
    const highs=[.78,.72,.49,.30,.13,.035,-.023,-.035];
    for(let h=1;h<=highs.length;h++){
      resonance(x,f*h,highs[h-1],.83/(1+.25*(h-1)**1.37),.47+h*.24);
    }
    resonance(x,104,.29,.084);resonance(x,171,.19,.054,.8);resonance(x,273,-.09,.037);
  }else{
    // The first tuned bending overtone of a vibraphone bar is two octaves up.
    resonance(x,f,1,1.47);resonance(x,f*4.006,.32,.32,.36);
    resonance(x,f*9.92,.073,.09);resonance(x,f*15.1,.027,.035,.7);
  }
  // Contact, bloom and eventual damping are common to each sampled note. The
  // contact is brief enough that it never becomes part of the held timbre.
  let peak=0,low=0;
  for(let i=0;i<x.length;i++){
    const t=i/rate;
    if(t<.042&&name!=='vibes'){
      low+=.19*(random()-low);
      x[i]+=low*.25*(1-t/.042)**3;
    }
    const attack=Math.min(1,t/spec.attack),tail=Math.min(1,(x.length-1-i)/(rate*.065));
    const tremolo=name==='vibes'?1-.040*(1-Math.cos(t*28.6)):1;
    x[i]*=attack*tail*tremolo;
    peak=Math.max(peak,Math.abs(x[i]));
  }
  for(let i=0;i<x.length;i++)x[i]/=peak;
  bank.set(key,buf);
  return buf;
}

function gate(ctx,bus,time,hold,attack,release,level){
  const envelope=ctx.createGain(),g=envelope.gain,lift=time+hold;
  g.setValueAtTime(0,time);g.linearRampToValueAtTime(level,time+Math.min(attack,hold*.55));
  g.setValueAtTime(level,lift);
  g.exponentialRampToValueAtTime(Math.max(level*.001,.0000001),lift+release);
  g.linearRampToValueAtTime(0,lift+release+.006);
  envelope.connect(bus);
  return envelope;
}

// The sustained sources model a bowed bridge and two blown bores. Body
// resonances stay at their acoustic frequencies as the player changes notes.
function sustainedWave(ctx,kind,root){
  const bank=cache(ctx),key=kind+root;
  if(bank.has(key))return bank.get(key);
  const f=pitch(root),harmonics=kind==='cello'?32:16;
  const real=new Float32Array(harmonics+1),imag=new Float32Array(harmonics+1);
  const resonanceAt=(hz,center,width)=>1/(1+((hz-center)/width)**2);
  for(let h=1;h<=harmonics;h++){
    const hz=f*h;
    if(hz>=ctx.sampleRate*.45)break;
    if(kind==='cello'){
      // Stick-slip at the bridge feeds the air cavity, ribs and bridge hill.
      const box=.34+.57*resonanceAt(hz,115,46)+1.30*resonanceAt(hz,215,83)
        +.95*resonanceAt(hz,505,150)+.46*resonanceAt(hz,1050,280)+.50*resonanceAt(hz,2310,460);
      const contact=.76+.24*Math.cos(2*Math.PI*h*.097);
      imag[h]=box*contact/h**.91;
      real[h]=imag[h]*.17*Math.sin(h*.64);
    }else if(kind==='flute'){
      // The open bore has even as well as odd modes. The air jet chiefly
      // feeds the fundamental, with a small breath formant just above it.
      const jet=.72+.56*resonanceAt(hz,1160,640);
      imag[h]=jet*(h%2 ? .88 : 1.08)/h**1.8;
    }else{
      const throat=.64+1.10*resonanceAt(hz,1270,380)+.62*resonanceAt(hz,2440,440);
      const even=f<410 ? .17 : .47;
      imag[h]=throat*(h%2?1:even)/h**1.12;
    }
  }
  const wave=ctx.createPeriodicWave(real,imag);bank.set(key,wave);return wave;
}

function airSample(ctx){
  const bank=cache(ctx);
  if(bank.has('air'))return bank.get('air');
  const b=ctx.createBuffer(1,rate,rate),x=b.getChannelData(0),random=noise(599817);
  for(let i=0;i<x.length;i++)x[i]=random();
  bank.set('air',b);return b;
}

function sustain(ctx,bus,kind,midi,time,hold,v){
  const bow=kind==='cello',flute=kind==='flute',f=pitch(midi);
  const shade=.5+.5*Math.sin(midi*1.41+time*2.19);
  const onset=bow ? .085+.055*shade : flute ? .065 : .042;
  const attack=Math.min(hold*.44,onset);
  const release=bow ? .17 : flute ? .115 : .092,lift=time+hold,end=lift+release+.008;
  const level=(bow ? .17 : flute ? .152 : .139)*v*(midi>79 ? .91 : 1);
  const env=ctx.createGain(),g=env.gain;
  const join=time+attack,crest=join+(lift-join)*.49;
  g.setValueAtTime(0,time);g.linearRampToValueAtTime(level*(bow ? .81 : .91),join);
  g.linearRampToValueAtTime(level,crest);g.linearRampToValueAtTime(level*(hold>.5 ? .80 : .91),lift);
  g.exponentialRampToValueAtTime(.000015,end-.006);g.linearRampToValueAtTime(0,end);
  env.connect(bus);

  const voice=ctx.createOscillator(),tone=ctx.createBiquadFilter();
  voice.setPeriodicWave(sustainedWave(ctx,kind,2*Math.round(midi/2)));voice.frequency.value=f;
  voice.detune.setValueAtTime((bow?-13:flute?-17:-7)-4*shade,time);
  voice.detune.linearRampToValueAtTime(1.4*shade,join+.012);
  voice.detune.linearRampToValueAtTime(-1-.9*shade,Math.max(crest,join+.013));
  voice.detune.linearRampToValueAtTime(flute?-9:-3,end);
  tone.type='lowpass';tone.Q.value=.60;
  const open=(bow?1360:flute?1750:1200)+f*.92+v*(bow?1170:820);
  tone.frequency.setValueAtTime(Math.min(open*.61,f*2.8+500),time);
  tone.frequency.exponentialRampToValueAtTime(open,join);
  tone.frequency.exponentialRampToValueAtTime(.77*open,lift);
  voice.connect(tone);

  // Grow vibrato after the note speaks; slight changes in bow/breath pressure
  // also affect loudness. A very short answer ends before the vibrato begins.
  const vibrato=ctx.createOscillator(),depth=ctx.createGain(),pressure=ctx.createGain();
  const rateHz=(bow?4.75:flute?4.35:4.82)+.50*shade;
  vibrato.frequency.setValueAtTime(rateHz,time);
  vibrato.frequency.linearRampToValueAtTime(rateHz+.32,end);
  depth.gain.setValueAtTime(0,time+.13);
  depth.gain.linearRampToValueAtTime((bow?13:flute?5:7)+3*shade,time+.50);
  vibrato.connect(depth).connect(voice.detune);vibrato.connect(pressure);
  // Apply the tremolo before the envelope, so it dies with the released note.
  const ripple=ctx.createGain();ripple.gain.value=1;
  pressure.gain.value=flute ? .042 : bow ? .026 : .018;
  pressure.connect(ripple.gain);tone.connect(ripple).connect(env);

  const air=ctx.createBufferSource(),airFilter=ctx.createBiquadFilter(),airGain=ctx.createGain();
  air.buffer=airSample(ctx);air.loop=true;airFilter.type='bandpass';
  airFilter.frequency.value=bow?1450+f*.46:flute?1860+f*.53:1160+f;
  airFilter.Q.value=bow ? .69 : flute ? .75 : .88;
  const friction=airGain.gain;
  friction.setValueAtTime(bow ? .53 : flute ? .85 : .25,time);
  friction.exponentialRampToValueAtTime(bow ? .077 : flute ? .15 : .053,join+.035);
  air.connect(airFilter).connect(airGain).connect(env);
  voice.start(time);air.start(time,.8*shade);vibrato.start(time);
  voice.stop(end);air.stop(end);vibrato.stop(end);
  voice.onended=()=>{for(const node of [voice,tone,vibrato,depth,pressure,ripple,air,airFilter,airGain,env])node.disconnect();};
}

export function playNote(ctx,bus,instrument,midi,time,durationSeconds,velocity=1){
  if(velocity<=0||durationSeconds<=0)return;
  const v=Math.min(1.25,velocity),hold=Math.max(.024,durationSeconds);
  if(['reed','flute','cello'].includes(instrument)){sustain(ctx,bus,instrument,midi,time,hold,v);return;}
  const spec=shape[instrument],root=4*Math.round(midi/4);
  const source=ctx.createBufferSource(),tone=ctx.createBiquadFilter();
  const firm=(instrument==='piano'||instrument==='guitar')&&v>.61;
  source.buffer=stringSample(ctx,instrument,root,firm);
  source.playbackRate.value=2**((midi-root)/12);
  tone.type='lowpass';tone.Q.value=.57;
  const brightness=Math.min(ctx.sampleRate*.45,spec.tone*(.47+1.12*v)+pitch(midi));
  tone.frequency.setValueAtTime(brightness,time);
  if(instrument==='guitar'||instrument==='piano')tone.frequency.exponentialRampToValueAtTime(brightness*(firm ? .63 : .73),time+.17);
  const env=gate(ctx,bus,time,hold,.002,spec.release,spec.level*v);
  source.connect(tone).connect(env);source.start(time);source.stop(time+hold+spec.release+.008);
  source.onended=()=>{source.disconnect();tone.disconnect();env.disconnect();};
}

function percussion(ctx,kind,returnStroke){
  const bank=cache(ctx),key=kind+(returnStroke?2:1);
  if(bank.has(key))return bank.get(key);
  const length={brush:.25,rim:.103,shaker:.13,frame:.47,sweep:.52}[kind];
  const buf=ctx.createBuffer(1,Math.ceil(rate*length),rate),x=buf.getChannelData(0);
  const random=noise(kind.charCodeAt(0)*4253+(returnStroke?37:0));
  let slow=0,fast=0;
  for(let i=0;i<x.length;i++){
    const t=i/rate,p=t/length,z=random();
    slow+=.09*(z-slow);fast+=.51*(z-fast);
    if(kind==='frame'){
      x[i]=((fast-slow)*.65+slow)*Math.min(1,t/.004)*Math.exp(-t*93);
    }else if(kind==='sweep'){
      // A circular wire pass accelerates over the skin and lifts at its rim.
      const pressure=Math.sin(Math.PI*p)**1.5;
      const bristles=.75+.15*Math.sin((returnStroke?39:32)*p+p*p*25)+.10*Math.sin(97*p);
      x[i]=(fast-slow+.19*(z-fast))*pressure*bristles;
    }else if(kind==='brush'){
      const swipe=Math.min(1,t/.030)*(1-p)**1.75*(1+.15*Math.sin(p*15));
      x[i]=(fast-slow)*swipe;
    }else if(kind==='shaker'){
      const grains=.65+.35*Math.sin(t*235)**2;
      x[i]=(z-fast)*Math.min(1,t/.013)*(1-p)**2.7*grains;
    }else x[i]=(fast-slow)*Math.min(1,t/.0016)*Math.exp(-t*220)*.43;
  }
  if(kind==='frame'){
    const center=returnStroke?108:103;
    for(const [ratio,amp,decay] of [[1,.94,.13],[1.59,.45,.082],[2.14,.24,.06],[2.30,.19,.053],[2.72,.12,.043],[3.08,.09,.032]]){
      resonance(x,center*ratio,amp,decay,0);
    }
    for(let i=0;i<x.length;i++)x[i]*=Math.min(1,i/(rate*.003), (x.length-1-i)/(rate*.022));
  }else if(kind==='rim'){
    resonance(x,518,.46,.024);resonance(x,812,-.21,.013);resonance(x,1640,.12,.007);
  }
  bank.set(key,buf);return buf;
}
export function playBrush(ctx,bus,time,velocity=1,kind='brush'){
  if(velocity<=0)return;
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  const shade=Math.sin(time*13+kind.length);
  source.buffer=percussion(ctx,kind,(kind==='frame'||kind==='sweep')&&shade>0);source.playbackRate.value=1+.044*shade;
  gain.gain.value=velocity*({frame:.105,sweep:.18,rim:.14,brush:.22,shaker:.18}[kind]);
  source.connect(gain).connect(bus);source.start(time);
  source.onended=()=>{source.disconnect();gain.disconnect();};
}
