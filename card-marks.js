// Small two-ink illustrations. Each printed deed keeps its original card ID and district.
import {cards,districts} from './game.js';

const paper='#fff6df',ink='#2e443b',accent='var(--mark-color)';
const shape=(d,fill=accent)=>'<path d="'+d+'" fill="'+fill+'"/>';
const line=d=>shape(d,'none');
const dot=(x,y,r,fill=paper)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
// The same silhouette appears on every deed, roof sign and color choice for a landmark.
export const districtLandmarks={
 brown:shape('M12 34V15h16v19zM10 15l10-11 10 11z')+dot(20,21,4)+line('M20 18v3l2 1m-5 12v-5h6v5M9 35h22'),
 sky:shape('M12 32l4-19h8l4 19z')+shape('M15 14V9h10v5zM13 9l7-6 7 6z',paper)+line('M15 20l10-3m-11 9 12-4M4 34q4-4 8 0t8 0 8 0 8 0M4 12l6 1m20 0 6-1'),
 pink:shape('M3 17 20 6l17 11-3 3-4-2-4 2-6-2-6 2-4-2-4 2z')+dot(20,5,1.8)+line('M9 19v14m12-14v6m10-6v14')+shape('m11 25 6 1 4-1 2-5 3 1 2 4-3 1-2 4-1 2-1-3h-5l-2 3-1-2 1-2z')+shape('M5 33h30v3H5z',paper),
 orange:shape('M5 34V15L20 6l15 9v19z')+shape('m6 16-3 8q2 3 5 0 3 3 6 0 3 3 6 0 3 3 6 0 3 3 6 0 3 3 5 0l-3-8z',paper)+line('M11 17l-2 6m8-6-1 6m8-6 1 6m6-6 2 6M9 32v-5h8v5m6 2v-7h6v7M3 35h34'),
 red:shape('M4 35V17h4V9l12-5 12 5v8h4v18z')+shape('M9 33V17q11-8 22 0v16z',paper)+shape('M10 17q4-3 9-3-1 8-6 11l2 7h-5zm20 0q-4-3-9-3 1 8 6 11l-2 7h5z')+line('M16 33h8M3 35h34'),
 yellow:dot(20,16,12)+line('M20 4v24M8 16h24M12 8l16 16m0-16L12 24')+dot(9,17,2)+dot(31,17,2)+dot(20,4,2)+shape('M12 36l8-20 8 20h-4l-4-12-4 12z')+dot(20,16,2)+line('M9 36h22'),
 green:shape('M3 32V20l6-6h5q0-8 6-10 6 2 6 10h5l6 6v12z')+line('M3 21h34M9 15v17m6-16v16m10-16v16m6-17v17M18 32v-6q2-4 4 0v6M20 5v15'),
 blue:shape('M5 35v-9h4v-8h4v-7h3V4l4 3 4-3v7h3v7h4v8h4v9z')+line('M15 12h10m-13 7h16M8 27h24m-19 3v3m7-11v2m5 6v3M3 36h34'),
 rail:shape('M3 33V19h7v-6l10-8 10 8v6h7v14z')+dot(20,15,4)+line('M20 12v3h2M15 33v-7q5-7 10 0v7M6 22v4m28-4v4m-21 10 4-4m10 4-4-4'),
 utility:shape('M8 12 20 5l12 7v9q-12 7-24 0z')+line('M8 13q12 5 24 0M13 25l-4 11m18-11 4 11m-18-4h14m-13-6 12 7')
};
export function landmarkName(id,lang){return districts[cards[id].colors[0]][lang==='zh'?1:0];}

const ringColor=Object.values(districts).map(x=>x[2]);
const compass=ringColor.map((color,i)=>{
  const point=j=>[20+15*Math.sin(j*2*Math.PI/10),20-15*Math.cos(j*2*Math.PI/10)].map(n=>n.toFixed(1)).join(' ');
  return '<path d="M20 20L'+point(i)+'A15 15 0 0 1 '+point(i+1)+'Z" fill="'+color+'" stroke="none"/>';
}).join('')+dot(20,20,10)+shape('m25 10-2 13-9 7 3-13z',ink)+shape('m20 19 5-9-2 13z',paper);
function splitMap(colors){
  return shape('M4 10l13-4v23L4 34z',districts[colors[0]][2])+shape('m17 6 6 4v23l-6-4z',paper)+shape('m23 10 13-4v23l-13 4z',districts[colors[1]][2])+line('m7 25 5-2v-6l-5 2m20-2 5-2m-5 7 5-2');
}
const seals={
 draw:shape('m4 12 17-5 5 21-17 5z')+shape('M14 10h19v23H14z',paper)+line('M18 21h11m-5-5v10'),
 debt:shape('M9 4h22v32l-4-3-4 3-4-3-5 3-5-3z')+line('M14 10h12m-12 5h8m-2 12h6m-3-4 4 4-4 4'),
 birthday:shape('M6 18h28v16H6zM4 13h32v6H4z')+line('M18 14v20m4-20v20')+shape('M20 13Q6 14 9 7q3-6 11 6 8-12 11-6 3 7-11 6z',paper),
 steal:shape('m15 9 13-4 5 15-13 4z',paper)+shape('m3 25 8-6 8 3 8-3q5-1 3 3l-12 9H9l-3 3z')+line('m10 23 9 3 5-3'),
 swap:shape('M4 14h21V8l10 9-10 8v-6H4z')+shape('M36 23H15v-5l-10 8 10 8v-6h21z',paper),
 breaker:shape('M4 33V15l12-9 4 4-5 6 5 5-6 12z')+shape('m23 11 4-4 10 8v18H19l6-13-5-5z',paper),
 no:shape('m20 4 14 5v10q0 10-14 17Q6 29 6 19V9z')+shape('m11 25 15-15 4 4-15 15z',paper),
 double:shape('M3 11h34v19H3z')+line('m8 17 7 7m0-7-7 7m13-7q1-4 6-2 4 2-2 6l-4 4h9'),
 rent:shape('M17 20 31 6l4 4-4 4 2 2-4 4-2-2-6 6z')+dot(13,26,8)+dot(12,27,3),
 house:shape('M7 19 20 7l13 12v15H7z')+line('M3 21 20 5l17 16m-20 13V23h6v11'),
 hotel:shape('M6 34V13h5V7h18v6h5v21z')+line('M11 17h3m4 0h3m5 0h3m-18 6h3m4 0h3m5 0h3m-12 11v-6h6v6')
};
const noteInks={1:'#bfce9b',2:'#9ec3ba',3:'#a6bed3',4:'#c4b2ce',5:'#e0bf86',10:'#d6a697'};
export function banknoteMark(value,size){
  const small=size<=20;
  const engraving=small?'':'<path d="M6 12q5 0 5-5h42q0 5 5 5v18q-5 0-5 5H11q0-5-5-5z M10 16l5 5-5 5-3-5z M54 16l3 5-3 5-5-5z" fill="none" stroke-width="1"/><ellipse cx="32" cy="21" rx="18" ry="16" fill="'+paper+'" stroke-width="1.2"/>';
  return '<svg class="card-mark banknote-mark" aria-hidden="true" focusable="false" width="'+size+'" height="'+Math.round(size*42/64)+'" viewBox="0 0 64 42" stroke="'+ink+'"><rect x="1.5" y="2" width="61" height="38" rx="4" fill="'+noteInks[value]+'" stroke-width="2.4"/>'+engraving+'<text x="32" y="31" text-anchor="middle" fill="#213b31" stroke="none" font-family="Georgia,serif" font-size="'+(small?34:30)+'" font-weight="bold">'+value+'</text></svg>';
}
const typeInk={wild:'#c3a4cc',rent:'#edc573',house:'#8bb89b',hotel:'#d29280'};
function printedMark(drawing,color,size){
  return '<svg class="card-mark" aria-hidden="true" focusable="false" width="'+size+'" height="'+size+'" viewBox="0 0 40 40" fill="none" stroke="'+ink+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="--mark-color:'+color+'">'+drawing+'</svg>';
}
export function landmarkMark(color,size=40){return printedMark(districtLandmarks[color],districts[color][2],size);}
export function cardMark(id,size=40){
  const card=cards[id];
  if(card.type==='deed')return landmarkMark(card.colors[0],size);
  if(card.type==='money')return banknoteMark(card.value,size);
  const drawing=card.type==='wild'?(card.colors.length===2?splitMap(card.colors):compass):seals[card.type];
  return printedMark(drawing,typeInk[card.type]||'#e5a483',size);
}
