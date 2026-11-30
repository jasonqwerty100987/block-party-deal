import {districts,full,groupsForGoal} from './game.js';
import {districtLandmarks} from './card-marks.js';
import {groupName,esc,t} from './ui.js';

const trophy = `<svg class="victory-trophy" viewBox="0 0 264 220" fill="none" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="victory-metal" x1="0" y1="0" x2="1" y2=".25" gradientUnits="objectBoundingBox">
      <stop stop-color="#9b6534"/><stop offset=".21" stop-color="#e2ab58"/><stop offset=".42" stop-color="#fff2b8"/>
      <stop offset=".61" stop-color="#edc571"/><stop offset=".82" stop-color="#cf9246"/><stop offset="1" stop-color="#fae1a0"/>
    </linearGradient>
    <path id="victory-sprig" d="M100 178Q61 161 53 112M57 134Q43 127 44 116Q55 120 57 134ZM64 149Q47 147 44 135Q57 136 64 149ZM77 162Q61 166 52 155Q64 151 77 162ZM90 173Q76 180 65 173Q74 165 90 173ZM57 133Q56 120 63 114Q70 127 57 133ZM65 149Q60 134 68 129Q75 140 65 149ZM78 162Q69 151 75 141Q85 149 78 162ZM91 173Q83 164 86 154Q99 160 91 173Z"/>
    <path id="victory-spark" d="m0-8 1.8 5.8L7 0 1.8 1.7 0 7-1.7 1.7-7 0l5.3-2.2Z"/>
  </defs>
  <g stroke="#b3a66a" opacity=".57">
    <circle cx="132" cy="106" r="74" stroke-dasharray="1 4"/>
    <path d="M22 101a111 111 0 0 1 220 0M28 101a105 105 0 0 1 208 0M76 23l3 5m26-16 2 6m25-9v6m27-3-2 6m31 5-3 5m24 12-4 4"/>
    <path d="M3 109h20m-12 4h20m204-4h26m-31 4h15M44 194h176m-156 5h136m-103 5h70"/>
  </g>
  <g class="victory-glints" fill="#f3d891">
    <use href="#victory-spark" x="56" y="71"/><use href="#victory-spark" transform="translate(205 70) scale(.65)"/>
    <use href="#victory-spark" transform="translate(217 138) scale(.82)"/><use href="#victory-spark" transform="translate(78 48) scale(.5)"/>
  </g>
  <g fill="#ceaa65" stroke="#e0bd79" stroke-width="1.2" stroke-linejoin="round">
    <use href="#victory-sprig"/><use href="#victory-sprig" transform="translate(264 0) scale(-1 1)"/>
  </g>
  <g class="victory-cup" stroke-linejoin="round">
    <path d="M97 81H77v9c0 18 12 28 32 30m58-39h20v9c0 18-12 28-32 30" stroke="#8f653b" stroke-width="9"/>
    <path d="M97 79H77v9c0 18 12 28 32 30m58-39h20v9c0 18-12 28-32 30" stroke="url(#victory-metal)" stroke-width="6"/>
    <path d="M92 73h80l-4 22c-4 23-14 39-36 46-22-7-32-23-36-46Z" fill="url(#victory-metal)" stroke="#fae6a4" stroke-width="1.6"/>
    <path d="M101 82h19l3 42c-12-8-19-22-22-42Z" fill="#fff2b2" opacity=".48"/>
    <path d="M145 82h16c-4 21-10 35-22 45Z" fill="#a86d37" opacity=".37"/>
    <path d="M91 70h82v7H91zM128 139h8l2 17 9 9h-30l9-9z" fill="url(#victory-metal)" stroke="#e8c780" stroke-width="1.4"/>
    <path d="m132 87 9 13-9 13-9-13Z" fill="#305747" stroke="#846333" stroke-width="1.6"/>
    <path d="m132 91 5 9-5 7-5-7Z" fill="none" stroke="#d8be77"/>
    <path d="M115 166h34l3 5h-40Zm-5 7h44v7h-44Zm-5 8h54l4 6h-62Z" fill="url(#victory-metal)" stroke="#efcf88"/>
    <g fill="#426653" stroke="#d8c188" stroke-width=".85">
      <path d="M81 188v-24l6-5 6 5v24m-9-19h2m2 0h2m-6 6h2m2 0h2m-6 6h2m2 0h2"/>
      <path d="M92 188v-15h8v15m63 0v-20h7v20m2 0v-27l6-5 6 5v27m-9-22h2m2 0h2m-6 6h2m2 0h2m-6 6h2m2 0h2"/>
    </g>
    <path d="M77 189h110" stroke="#dfc883" stroke-width="2"/>
  </g>
</svg>`;

function districtSeal(winner,group){
  const color=group.color;
  return `<li style="--district:${districts[color][2]}"><span class="victory-seal" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${districtLandmarks[color]}</svg></span>${esc(groupName(winner,group))}</li>`;
}

export function victoryMarkup(s,viewerId){
  const winner=s.players.find(player=>player.id===s.winner);
  if(!winner)return '';
  const own=winner.id===viewerId;
  const name='<bdi>'+esc(winner.name)+'</bdi>';
  const sets=groupsForGoal(winner,s.rules).filter(full);
  const goal=s.rules.goal;
  const target=s.rules.repeatSets===false?t('Distinct buildings · '+goal,'不同建筑 '+goal+' 种'):t('Goal · '+goal+(goal===1?' set':' sets'),'目标 '+goal+' 套');
  const title=own?t('You won!','你赢了！'):name+t(' wins!',' 获胜！');
  const round=t('Turn '+s.round,'第 '+s.round+' 回合');
  return `<section class="victory-paper">
    <div class="victory-medal" aria-hidden="true">${trophy}</div>
    <div class="victory-result${!own&&Array.from(winner.name).length>12?' long-name':''}">
      <p class="victory-turn">${own?name+' · ':''}${round}</p>
      <h2 id="sheet-title" tabindex="-1">${title}</h2>
      <div class="victory-rule"><strong>${t('Winning sets','获胜套组')}</strong><span>${target}</span></div>
      <ul class="victory-districts">${sets.map(group=>districtSeal(winner,group)).join('')}</ul>
      <button class="victory-return" type="button" data-do="cancel">${t('Back to the table','返回牌桌')}</button>
    </div>
  </section>`;
}
