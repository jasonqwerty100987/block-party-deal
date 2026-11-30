// Enlarged district seal, with an engraved sun and ground shared by all three lobby cards.
import {districts} from './game.js';
import {districtLandmarks} from './card-marks.js';

export function art(color) {
  const drawing=districtLandmarks[color];
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" style="--mark-color:'+districts[color][2]+'">'+
    '<g opacity=".55" stroke-width=".8"><circle cx="34" cy="32" r="10"/><path d="M27 29h14m-17 3h20m-18 3h16m-11 3h8m72-17h21m-15 4h10M9 53h18m5 0h6m81 9h20m-14 3h13"/></g>'+
    '<g transform="translate(38 3) scale(2.1)" stroke-width="1.6">'+drawing+'</g>'+
    '<path stroke-width="1" d="M8 85h144m-134 4h26m6 0h62m7 0h20m-105 4h31m15 0h44M53 97h42"/></svg>';
}
