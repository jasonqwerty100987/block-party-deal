import {art} from './art.js';
import {cardMark,landmarkName} from './card-marks.js';
import {faceEffect} from './card-text.js';
import {piece} from './pieces.js';
import {cards,districts,terms,category,houseRent,hotelRent,botDifficulty} from './game.js';
const paths={
 house:'<path d="m2 11 10-8 10 8M5 10v10h14V10m-9 10v-6h4v6"/>',
 hotel:'<path d="M3 21h18M5 21V6h14v15M8 6V3h8v3m-7 4h1m4 0h1m-6 4h1m4 0h1m-5 7v-4h4v4"/>',
 back:'<path d="m11 5-7 7 7 7M5 12h15"/>',
 book:'<path d="M3 4q5-2 9 2 4-4 9-2v15q-5-2-9 1-4-3-9-1zM12 6v14"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4.2" ry="9"/><path d="M3 12h18"/>',
 people:'<circle cx="9" cy="8" r="3"/><path d="M3 19v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 2a5 5 0 0 1 3 5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 user:'<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',key:'<circle cx="8" cy="9" r="5"/><path d="m12 12 7 7 3-3m-6 0 2-2"/>',
 adjust:'<path d="M3 7h5m6 0h7M3 17h11m6 0h1"/><circle cx="11" cy="7" r="3"/><circle cx="17" cy="17" r="3"/>',
 cards:'<path d="m7 17-3 1-3-12 7-2"/><rect x="8" y="4" width="12" height="17" rx="2"/><path d="m14 9 2 3-2 3-2-3z"/>',
 bank:'<path d="m2 9 10-6 10 6zM3 21h18M4 18h16M6 11v5m6-5v5m6-5v5"/>',
 blocks:'<path d="M2 20h20M4 20V9l5-3v14m0-11h4v11m0-14 4-3 3 2v15m-4-12h1m-1 3h1m-1 3h1"/>',
 flag:'<path d="M5 21V3m0 1q4-3 8 0t7 0v10q-4 3-8 0t-7 0"/>',
 bot:'<rect x="3" y="7" width="18" height="13" rx="4"/><path d="M12 4v3m-4 6h1m6 0h1m-7 4h6"/><circle cx="12" cy="3" r="1"/>',
 sound:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
 mute:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l5 6m0-6-5 6"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v12h5"/>',
 qr:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v4h4m-7 3h3m4-8v2"/>',
 check:'<path d="m4 12 5 5L20 6"/>',exit:'<path d="M10 4H4v16h6m4-13 5 5-5 5m-6-5h11"/>',
 trophy:'<path d="M7 3h10v5a5 5 0 0 1-10 0zM7 5H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 1v7m-5 1h10"/>',
 hand:'<path d="m3 8 3-2 4 7V4l2-2 2 2v7-5l3-1 1 2v5l2-2 2 2-2 6q-2 4-7 4h-2q-3 0-5-4z"/>',
 bolt:'<path d="M14 2 4 14h7l-1 8 10-13h-7z"/>',repeat:'<path d="M4 10a8 8 0 0 1 13-5l3 3m0-5v5h-5M20 14a8 8 0 0 1-13 5l-3-3m0 5v-5h5"/>',
 dots:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
};
export function icon(key,size=20){return '<svg class="icon" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(paths[key]||'')+'</svg>';}
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export let lang=localStorage.getItem('bp-lang')||(navigator.language.toLowerCase().startsWith('zh')?'zh':'en');
export function switchLang(){lang=lang==='zh'?'en':'zh';localStorage.setItem('bp-lang',lang);}
export const t=(en,zh)=>lang==='zh'?zh:en;
const difficultyNames={normal:['Normal','普通'],medium:['Medium','中等'],hard:['Hard','困难']};
export const difficultyName=level=>t(...difficultyNames[botDifficulty(level)]);
export const dName=c=>t(...districts[c]);
export function groupName(owner,g){
  const duplicate=g.gid!=null&&owner.sets.some(other=>other.color===g.color&&other.gid!==g.gid);
  return dName(g.color)+(duplicate?' #'+g.gid:'');
}
export function title(id){
  const c=cards[id],pair=c.colors.length===2;
  if(c.type==='deed')return landmarkName(id,lang);
  if(c.type==='wild')return pair?t('Two-color deed','双色地契'):t('Any-color deed','全色地契');
  if(c.type==='rent')return pair?t('Two-color rent','双色租金'):t('Any-color rent','全色租金');
  return t(...terms[c.type]);
}
export const brand='<img src="./mark.svg" alt="" width="37" height="37"><b>Block Party<span class="brand-dot">.</span></b>';
export function showcase(){
  function face(cl,col,index=0){
    const id=cards.findIndex(c=>c.type==='deed'&&c.colors[0]===col)+index;
    return '<button type="button" class="specimen '+cl+'" style="--stock:color-mix(in srgb,'+districts[col][2]+' 52%,#fff6df);--inkcard:#34463d" data-inspect="'+id+'" aria-label="'+faceTitle(id)+' · '+t('Inspect card','查看牌面')+'"><span class="border"><span class="card-index"><span>'+cardMark(id,18)+'</span><span>Ⓜ '+cards[id].value+'</span></span><span class="spec-name">'+title(id)+'</span><span class="artwell">'+art(col)+'</span><span class="spec-foot face-rent">'+t('Rent ','租金 ')+'Ⓜ'+districts[col][3].join('/')+'</span></span></button>';
  }
  return '<div class="hero-art"><i aria-hidden="true" class="spark star-one">✧</i><i aria-hidden="true" class="spark star-two">✦</i><i aria-hidden="true" class="spark star-three">✧</i><div class="fan">'+face('side-a','rail',2)+face('side-b','brown')+face('center','blue')+'</div></div>';
}
export const actionNames={bank:['Deposit','存入银行'],place:['Lay a deed','放置地契'],move:['Change deed color','更换地契色组'],end:['End turn','结束回合'],pay:['Pay','支付'],pass:['Accept outcome','接受结果'],accept:['Accept deal','接受交易'],discard:['Discard','弃牌'],...terms};
export const verb=k=>t(...(actionNames[k]||[k,k]));
export const types={
 deed:['Deed','地契','blocks','#b3cacc'],wild:[...terms.wild,'repeat','#cdb7df'],
 money:['Cash','现金','bank','#acd1ae'],action:['Action','行动','bolt','#e8ad96'],
 rent:['Rent','租金','key','#edca76'],build:['Building','建筑','blocks','#a7bbdf']
};
export function typeLabel(cat){return t(...types[cat]);}
export function faceTitle(id){
 const c=cards[id];
 if(c.type==='money')return title(id)+' Ⓜ'+c.value;
 if((c.type==='wild'||c.type==='rent')&&c.colors.length===2)return title(id)+' · '+c.colors.map(dName).join(' / ');
 return title(id);
}
export function typeBadge(id){
 const cat=category(id),tone=cat==='deed'?districts[cards[id].colors[0]][2]:types[cat][3];
 return '<span class="type-badge" style="--type:'+tone+'">'+cardMark(id,17)+typeLabel(cat)+'</span>';
}
export function rentScale(id,compact=false){
  const card=cards[id];
  if(!['wild','rent'].includes(card.type))return '';
  if(compact&&card.colors.length>2)return '<span class="card-colors">'+t('Any color · see rent table','全色通用 · 点牌看租金表')+'</span>';
  if(compact)return '<span class="rent-strips">'+card.colors.map(color=>'<span class="rent-strip" style="--district:'+districts[color][2]+'"><span>'+dName(color)+'</span><b>Ⓜ '+districts[color][3].join('/')+'</b></span>').join('')+'</span>';
  const rows=card.colors.map(color=>{
    const scale=districts[color][3],buildable=!['rail','utility'].includes(color);
    return '<tr><th><i style="--district:'+districts[color][2]+'"></i>'+dName(color)+'</th><td>'+scale.join(' / ')+'</td><td>'+(buildable?scale.at(-1)+houseRent:'—')+'</td><td>'+(buildable?scale.at(-1)+houseRent+hotelRent:'—')+'</td></tr>';
  });
  const table='<table class="wild-ladder"><caption>'+t('Rent by landmark · Ⓜ','各地标租金 · Ⓜ')+'</caption><thead><tr><th>'+t('Landmark','地标')+'</th><th>'+t('By deed count','按地契张数')+'</th><th>'+t('With house','有房屋')+'</th><th>'+t('+ hotel','再加酒店')+'</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
  return card.colors.length>2?'<details class="all-rents"><summary>'+t('Rent for all 10 landmarks','查看十种地标的租金')+'</summary>'+table+'</details>':table;
}
const buildingArt={house:piece('house'),hotel:piece('hotel')};
export function miniCard(id){
  const c=cards[id],cat=category(id),style=types[cat];
  const district=c.type==='deed'?c.colors[0]:null;
  const stripe=district?districts[district][2]:style[3];
  const illustration=buildingArt[c.type]||cardMark(id);
  return '<button type="button" class="hand-card" aria-haspopup="dialog" data-card="'+id+'" data-type="'+cat+'" style="--stripe:'+stripe+'"><span class="hc-top"><span>'+cardMark(id,16)+typeLabel(cat)+'</span><b>Ⓜ '+c.value+'</b></span><strong>'+title(id)+'</strong><span class="hc-art" aria-hidden="true">'+illustration+'</span><span class="face-rule">'+faceEffect(id,lang)+'</span>'+rentScale(id,true)+'</button>';
}
