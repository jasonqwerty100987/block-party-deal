import {room,player,view,act,start,rulesFrom,botMove,botDifficulty,checkTurnWin,finishExhaustedTurn,historyPage} from './game.js';

const sessionKey='blockparty.session.v1';
const saved=()=>{try{return JSON.parse(sessionStorage.getItem(sessionKey));}catch{return null;}};
const remember=data=>{try{data?sessionStorage.setItem(sessionKey,JSON.stringify(data)):sessionStorage.removeItem(sessionKey);}catch{}};
const random=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(36)).join('-');
const roomCode=()=>String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
const prefix='blockparty-deal-v1-';
let peerScript;
export function loadScript(file){
  return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL(file,import.meta.url);s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('network'));};document.head.append(s);});
}
async function loadPeer(){if(!window.Peer){peerScript??=loadScript('peerjs.min.js').catch(e=>{peerScript=null;throw e;});await peerScript;}}
const cleanName=n=>typeof n==='string'?n.trim().slice(0,20):'';
function aiSeat(players,difficulty){
  const name=['Milo','Cleo','Otto','Ruby','Finn'].find(name=>!players.some(p=>p.name===name));
  return player('ai-'+random(),name,true,difficulty);
}
export class Table {
  constructor(update,notice){this.update=update;this.notice=notice;this.links=new Map();this.online=new Set();this.state=null;this.busy=false;this.closed=false;}
  static saved(){return saved();}
  async open({mode,name,code,rules,restore,difficulty}){
    this.name=cleanName(name);this.code=code||roomCode();this.token=restore?.token||random();this.id=restore?.id||random();
    this.mode=mode;this.host=mode!=='join';this.solo=mode==='solo';this.vault=restore?.vault||{};
    if(this.host){
      this.state=restore?.state||room(this.id,this.name,rules);
      this.state.rules=rulesFrom(this.state.rules);
      if(restore&&(checkTurnWin(this.state)||finishExhaustedTurn(this.state)))this.state.rev++;
      if(this.solo&&!restore){this.state.players.push(player('bot','Milo',true,difficulty));start(this.state);}
      if(mode==='host'&&!restore&&difficulty)this.state.players.push(aiSeat(this.state.players,difficulty));
      this.online.add(this.id);
    }
    if(this.solo){this.emit();return;}
    await loadPeer();
    if(this.closed)throw Error('network');
    for(let attempt=0;;attempt++){
      try{await this.openPeer();break;}catch(e){
        if(e.message!=='unavailable-id'||!this.host||restore||attempt>=3)throw e;
        this.peer?.destroy();this.code=roomCode();
      }
    }
    if(this.host){this.emit();}else await this.connect();
  }
  openPeer(){
    return new Promise((resolve,reject)=>{
      const opts=window.BLOCK_PARTY_PEER||{};
      const peer=new window.Peer(this.host?prefix+this.code:undefined,opts);this.peer=peer;
      let ready=false;
      const timer=setTimeout(()=>reject(Error('network')),14000);
      peer.on('open',()=>{clearTimeout(timer);ready=true;if(this.host&&this.snapshot)this.emit();resolve();});
      peer.on('connection',c=>{if(this.host)this.receive(c);else c.close();});
      peer.on('error',e=>{clearTimeout(timer);if(!ready)reject(Error(e.type));
        else if(this.joinReject)this.joinReject(Error(e.type));else if(e.type!=='peer-unavailable'&&!this.closed)this.notice('network');});
      peer.on('disconnected',()=>{if(!this.closed&&ready){this.notice('signal');this.reopenSignal();}});
    });
  }
  reopenSignal(){clearTimeout(this.signalTimer);this.signalTimer=setTimeout(()=>{
    if(this.closed||!this.peer?.disconnected)return;
    try{this.peer.reconnect();}catch{}this.reopenSignal();
  },3000);}
  save(){remember({mode:this.mode,name:this.name,code:this.code,id:this.id,token:this.token,...(this.host?{state:this.state,vault:this.vault}:{})});}
  receive(conn){
    let who=null;
    const timeout=setTimeout(()=>{if(!who)conn.close();},8000);
    conn.on('data',msg=>{
      if(!msg||typeof msg!=='object')return;
      const reject=error=>{conn.send({error});};
      if(!who){
        if(msg.type!=='hello'||typeof msg.token!=='string'||!/^[a-z0-9]{1,8}(?:-[a-z0-9]{1,8}){3}$/.test(msg.token)||!cleanName(msg.name)){reject('invalid');return;}
        who=Object.hasOwn(this.vault,msg.token)?this.vault[msg.token]:null;
        if(!who){
          if(this.state.phase!=='lobby'){reject('started');return;}
          if(this.state.players.length>=5){reject('full');return;}
          who=random();this.vault[msg.token]=who;this.state.players.push(player(who,cleanName(msg.name)));this.state.rev++;
        }
        clearTimeout(timeout);conn.historyDelta=msg.historyDelta===1;
        const old=this.links.get(who);this.links.set(who,conn);old?.close();
        const p=this.state.players.find(p=>p.id===who);p.bot=false;delete p.difficulty;
        this.online.add(who);this.emit();return;
      }
      if(this.links.get(who)!==conn)return;
      if(msg.type==='history'){
        if(msg.match===(this.state.journal?.match??0)&&(msg.before==null||Number.isSafeInteger(msg.before)))
          conn.send({history:historyPage(this.state,who,msg.before??Infinity),request:msg.request});
        return;
      }
      if(msg.type==='leave'){
        if(this.state.phase==='lobby')this.remove(who);
        else conn.close();return;
      }
      if(msg.type==='act'&&msg.rev===this.state.rev&&act(this.state,who,msg.move))this.emit();
      else {reject('stale');this.sendView(who,conn);}
    });
    conn.on('close',()=>{clearTimeout(timeout);if(who&&this.links.get(who)===conn){this.links.delete(who);this.online.delete(who);this.emit();}});
    conn.on('error',()=>conn.close());
  }
  connect(){
    return new Promise((resolve,reject)=>{
      let ready=false,settled=false;
      const conn=this.peer.connect(prefix+this.code,{reliable:true,serialization:'json'});this.conn=conn;
      const fail=e=>{if(settled)return;settled=true;clearTimeout(timer);this.joinReject=null;reject(e);};
      this.joinReject=fail;
      const timer=setTimeout(()=>{fail(Error('network'));conn.close();},14000);
      conn.on('open',()=>conn.send({type:'hello',name:this.name,token:this.token,historyDelta:1}));
      conn.on('data',m=>{
        if(m.history){if(this.conn===conn&&this.historyPending?.id===m.request)this.historyPending.finish(m.history);return;}
        if(m.error){if(!ready)fail(Error(m.error));else if(m.error==='removed'||m.error==='closed'){this.shutdown(false);this.notice(m.error);}else{this.busy=false;this.notice(m.error);}return;}
        if(!m.state||this.closed||this.conn!==conn)return;
        // A still-running older host enforces distinct colors. Match its authoritative count.
        m.state.rules.repeatSets??=false;
        if(m.activityDelta&&this.snapshot?.activity?.match===m.state.activity.match){
          const rows=new Map(this.snapshot.activity.recent.map(r=>[r.id,r]));
          for(const row of m.state.activity.recent)rows.set(row.id,row);
          m.state.activity.recent=[...rows.values()].slice(-3);
        }
        ready=true;settled=true;clearTimeout(timer);this.joinReject=null;this.retries=0;this.id=m.id;this.snapshot=m.state;this.online=new Set(m.online);
        this.busy=false;this.lost=false;this.save();this.update();resolve();
      });
      conn.on('error',()=>{if(!ready)fail(Error('network'));});
      conn.on('close',()=>{if(this.conn!==conn||this.closed)return;if(!ready){fail(Error('network'));return;}
        this.historyPending?.finish(null);
        this.lost=true;this.busy=false;this.update();this.retry();});
    });
  }
  retry(){if(this.closed)return;clearTimeout(this.retryTimer);
    this.retryTimer=setTimeout(async()=>{if(this.closed)return;try{await this.connect();}catch(e){if(['started','removed','closed'].includes(e.message)){this.shutdown(false);this.notice(e.message);}else this.retry();}},Math.min(6000,1200*(1+(this.retries=(this.retries||0)+1))));}
  sendView(who,conn){
    if(!conn.open)return;
    const state=view(this.state,who),activity=state.activity;
    if(conn.historyDelta)delete state.log;
    const delta=conn.historyDelta&&conn.historyMatch===activity.match;
    if(delta)activity.recent=activity.recent.filter(r=>r.id>conn.historyRevision);
    conn.send({id:who,online:[...this.online],state,...(delta?{activityDelta:true}:{})});
    conn.historyMatch=activity.match;conn.historyRevision=state.rev;
  }
  emit(){
    if(this.closed)return;this.snapshot=view(this.state,this.id);this.save();
    for(const [id,conn] of this.links)this.sendView(id,conn);
    this.update();
    const who=this.state.pending?.reply||this.state.turn;
    const seat=this.state.players.find(p=>p.id===who);
    if(this.state.phase!=='play'||!seat?.bot){
      clearTimeout(this.botTimer);this.botStep=null;return;
    }
    const step=this.state.rev+'-'+who;
    if(this.botStep===step)return; // Presence updates must not restart the reading interval.
    clearTimeout(this.botTimer);this.botStep=step;
    const last=this.state.journal?.rows.at(-1);
    const involved=this.state.pending||['house','hotel','rent','steal','swap','breaker','accept','pay','no'].includes(last?.kind);
    const wait=involved?3800:2800;
    this.botTimer=setTimeout(()=>{
      if(this.closed||this.botStep!==step)return;
      this.botStep=null;
      const m=botMove(this.state,who,seat.difficulty);
      if(m&&act(this.state,who,m))this.emit();
    },wait);
  }
  play(move){if(this.closed||this.busy||this.lost)return;
    if(this.host){if(act(this.state,this.id,move))this.emit();else this.notice('invalid');}
    else if(this.conn?.open){this.busy=true;this.conn.send({type:'act',rev:this.snapshot.rev,move});this.update();}}
  async history(before=null){
    if(this.host)return historyPage(this.state,this.id,before??Infinity);
    if(this.lost||!this.conn?.open||!this.snapshot.activity)return null;
    this.historyPending?.finish(null);
    return new Promise(resolve=>{
      const id=this.historySerial=(this.historySerial||0)+1;
      const finish=page=>{clearTimeout(timer);this.historyPending=null;resolve(page);};
      const timer=setTimeout(()=>finish(null),6500);
      this.historyPending={id,finish};
      this.conn.send({type:'history',match:this.snapshot.activity.match,before,request:id});
    });
  }
  config(raw){if(this.host&&this.state.phase==='lobby'){this.state.rules=rulesFrom(raw);this.state.rev++;this.emit();}}
  addBot(difficulty){
    if(!this.host||this.solo||this.state.phase!=='lobby'||this.state.players.length>=5)return;
    this.state.players.push(aiSeat(this.state.players,difficulty));this.state.rev++;this.emit();
  }
  deal(){if(this.host&&this.state.players.every(p=>p.bot||this.online.has(p.id))&&start(this.state))this.emit();}
  remove(id){if(!this.host||id===this.id||this.state.phase!=='lobby')return;
    this.state.players=this.state.players.filter(p=>p.id!==id);for(const [k,v] of Object.entries(this.vault))if(v===id)delete this.vault[k];
    const conn=this.links.get(id);if(conn?.open)conn.send({error:'removed'});this.links.delete(id);this.online.delete(id);
    if(conn)setTimeout(()=>conn.close(),200);this.state.rev++;this.emit();}
  substitute(id,difficulty){
    if(!this.host||this.state.phase!=='play'||this.online.has(id))return;
    const p=this.state.players.find(p=>p.id===id);if(!p||p.bot)return;
    p.bot=true;p.difficulty=botDifficulty(difficulty);this.state.rev++;this.emit();
  }
  shutdown(notify=true,forget=true){
    this.historyPending?.finish(null);
    this.closed=true;clearTimeout(this.botTimer);clearTimeout(this.retryTimer);clearTimeout(this.signalTimer);
    if(notify){if(this.host){for(const c of this.links.values())if(c.open)c.send({error:'closed'});}else if(this.conn?.open)this.conn.send({type:'leave'});}
    const peer=this.peer;if(peer)setTimeout(()=>peer.destroy(),150);
    if(forget)remember(null);
  }
}
