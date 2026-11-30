// The preference belongs to this device, independently of room rules and other seats.
const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const modes=['system','full','reduced'];
const key='bp-table-motion';
const changes=new EventTarget();
let preference='system';
try{const saved=globalThis.localStorage?.getItem(key);if(modes.includes(saved))preference=saved;}catch{}
export function motionMode(){return preference;}
export function reducedMotion(){return preference==='reduced'||preference==='system'&&!!media?.matches;}
function apply(){
  if(globalThis.document)document.documentElement.dataset.motion=reducedMotion()?'reduced':'full';
  changes.dispatchEvent(new Event('change'));
}
export function setMotionMode(mode){
  if(!modes.includes(mode)||mode===preference)return;
  preference=mode;try{globalThis.localStorage?.setItem(key,mode);}catch{}
  apply();
}
export function watchMotion(handler){
  changes.addEventListener('change',handler);
  return ()=>changes.removeEventListener('change',handler);
}
media?.addEventListener?.('change',()=>{if(preference==='system')apply();});
apply();
