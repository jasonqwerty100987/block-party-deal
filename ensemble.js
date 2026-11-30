// The pitched percussion and strings are tiny instruments made in memory. A sample
// covers four adjacent semitones. Its overtones keep decaying while a key is held.
const rate=22050, contexts=new WeakMap();
const pitch=midi=>440*2**((midi-69)/12);
const shape={
  piano:{length:3.4,attack:.007,release:.20,level:.16,tone:2650},
  guitar:{length:2.65,attack:.004,release:.13,level:.155,tone:3200},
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

function stringSample(ctx,name,root){
  const bank=cache(ctx),key=name+root;
  if(bank.has(key))return bank.get(key);
  const spec=shape[name],buf=ctx.createBuffer(1,Math.ceil(spec.length*rate),rate);
  const x=buf.getChannelData(0),f=pitch(root),random=noise(root+317*name.length);
  if(name==='piano'){
    // Hammer close to the end of the strings, two unisons, a short soundboard knock.
    const highs=[1,.64,.44,.27,.18,.12,.065,.027,.016,.024];
    for(let h=1;h<=highs.length;h++){
      const freq=f*h*Math.sqrt(1+.00008*(h*h-1));
      const decay=(1.36/(1+.29*(h-1)**1.55))*(220/f)**.19;
      const phase=random()*.16;
      resonance(x,freq,highs[h-1],decay,phase);
      resonance(x,freq*1.00155,highs[h-1]*.46,decay*1.14,phase+.30);
    }
    resonance(x,160,.070,.044);resonance(x,319,.042,.036,.7);
  }else if(name==='guitar'){
    // Initial triangular string displacement from a fingertip pluck. Keeping
    // signed harmonics preserves the spectral notch at the plucking point.
    const position=.18+.021*random();
    for(let h=1;h<=13;h++){
      const amp=Math.sin(Math.PI*h*position)/(h**1.82*Math.sin(Math.PI*position));
      resonance(x,f*h*Math.sqrt(1+.000018*(h*h-1)),amp,.91/(1+.18*(h-1)**1.35),Math.PI/2);
    }
    resonance(x,104,.18,.09);resonance(x,197,-.19,.075,.2);
    resonance(x,390,.087,.047);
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

function reedWave(ctx,root){
  const bank=cache(ctx),key='reed'+root;
  if(bank.has(key))return bank.get(key);
  const real=new Float32Array(19),imag=new Float32Array(19),f=pitch(root);
  for(let h=1;h<imag.length;h++){
    const hz=f*h;
    const throat=Math.exp(-((hz-1280)**2)/(2*360**2));
    const bell=Math.exp(-((hz-2450)**2)/(2*490**2));
    imag[h]=(h%2?1:.34)*(.84+throat*1.15+bell*.62)/(h**1.28);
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

function reed(ctx,bus,midi,time,hold,v){
  const f=pitch(midi),end=time+hold+.109,root=4*Math.round(midi/4);
  const shade=.5+.5*Math.sin(midi*2.4+time*1.67);
  const env=gate(ctx,bus,time,hold,.048,.10,.142*v);
  const voice=ctx.createOscillator(),filter=ctx.createBiquadFilter();
  voice.setPeriodicWave(reedWave(ctx,root));voice.frequency.value=f;
  voice.detune.setValueAtTime(-9-3*shade,time);
  voice.detune.linearRampToValueAtTime(0,time+.062);
  filter.type='lowpass';filter.Q.value=.54;
  filter.frequency.setValueAtTime(Math.min(1750,1.8*f),time);
  filter.frequency.exponentialRampToValueAtTime(1050+f*1.65+v*830,time+.075);
  voice.connect(filter).connect(env);
  const vibrato=ctx.createOscillator(),depth=ctx.createGain();
  vibrato.frequency.value=4.6+.53*shade;
  depth.gain.setValueAtTime(0,time+.13);
  depth.gain.linearRampToValueAtTime(8+6*shade,time+.42);
  vibrato.connect(depth).connect(voice.detune);
  const air=ctx.createBufferSource(),airFilter=ctx.createBiquadFilter(),airGain=ctx.createGain();
  air.buffer=airSample(ctx);air.loop=true;airFilter.type='bandpass';
  airFilter.frequency.value=1400+f;airFilter.Q.value=.72;
  airGain.gain.setValueAtTime(.20,time);
  airGain.gain.exponentialRampToValueAtTime(.047,time+.11);
  air.connect(airFilter).connect(airGain).connect(env);
  voice.start(time);air.start(time,shade*.8);vibrato.start(time);
  voice.stop(end);air.stop(end);vibrato.stop(end);
  voice.onended=()=>{for(const node of [voice,filter,vibrato,depth,air,airFilter,airGain,env])node.disconnect();};
}

export function playNote(ctx,bus,instrument,midi,time,durationSeconds,velocity=1){
  if(velocity<=0||durationSeconds<=0)return;
  const v=Math.min(1.25,velocity),hold=Math.max(.024,durationSeconds);
  if(instrument==='reed'){reed(ctx,bus,midi,time,hold,v);return;}
  const spec=shape[instrument],root=4*Math.round(midi/4);
  const source=ctx.createBufferSource(),tone=ctx.createBiquadFilter();
  source.buffer=stringSample(ctx,instrument,root);
  source.playbackRate.value=2**((midi-root)/12);
  tone.type='lowpass';tone.Q.value=.57;
  tone.frequency.value=Math.min(ctx.sampleRate*.45,spec.tone*(.47+1.12*v)+pitch(midi)*1.1);
  const env=gate(ctx,bus,time,hold,.002,spec.release,spec.level*v);
  source.connect(tone).connect(env);source.start(time);source.stop(time+hold+spec.release+.008);
  source.onended=()=>{source.disconnect();tone.disconnect();env.disconnect();};
}

function percussion(ctx,kind){
  const bank=cache(ctx);
  if(bank.has(kind))return bank.get(kind);
  const length={brush:.25,rim:.103,shaker:.13}[kind];
  const buf=ctx.createBuffer(1,Math.ceil(rate*length),rate),x=buf.getChannelData(0);
  const random=noise(kind.charCodeAt(0)*4253);
  let slow=0,fast=0;
  for(let i=0;i<x.length;i++){
    const t=i/rate,p=t/length,z=random();
    slow+=.09*(z-slow);fast+=.51*(z-fast);
    if(kind==='brush'){
      const swipe=Math.min(1,t/.030)*(1-p)**1.75*(1+.15*Math.sin(p*15));
      x[i]=(fast-slow)*swipe;
    }else if(kind==='shaker'){
      const grains=.65+.35*Math.sin(t*235)**2;
      x[i]=(z-fast)*Math.min(1,t/.013)*(1-p)**2.7*grains;
    }else x[i]=(fast-slow)*Math.min(1,t/.0016)*Math.exp(-t*220)*.43;
  }
  if(kind==='rim'){
    resonance(x,518,.46,.024);resonance(x,812,-.21,.013);resonance(x,1640,.12,.007);
  }
  bank.set(kind,buf);return buf;
}
export function playBrush(ctx,bus,time,velocity=1,kind='brush'){
  if(velocity<=0)return;
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  const shade=Math.sin(time*13+kind.length);
  source.buffer=percussion(ctx,kind);source.playbackRate.value=1+.063*shade;
  gain.gain.value=velocity*(kind==='rim'?.14:kind==='brush'?.22:.18);
  source.connect(gain).connect(bus);source.start(time);
  source.onended=()=>{source.disconnect();gain.disconnect();};
}
