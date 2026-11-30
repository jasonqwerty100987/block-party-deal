import {cards,districts} from './game.js';

// The same face text is used in the hand and in the inspector.
const fixed={
  draw:['Draw 2 extra cards.','额外抽 2 张牌。'],
  debt:['Collect Ⓜ5 from one opponent.','向一位对手收取 Ⓜ5。'],
  birthday:['Collect Ⓜ2 from each opponent.','向每位对手收取 Ⓜ2。'],
  steal:['Take 1 deed from an incomplete set.','拿走对手未成套的一张地契。'],
  swap:['Swap 1 loose deed each with an opponent.','与对手各出一张未成套地契交换。'],
  breaker:['Take a full set, buildings included.','拿走对手一套完整地产及其建筑。'],
  no:['Cancel an action against you or counter a veto.','拒绝针对你的行动，或反制拒绝牌。'],
  double:['Play with any Rent card for ×2 rent.','搭配任意租金牌，本次租金 ×2。'],
  house:['Build on a full street. Add Ⓜ3 rent.','建在完整街区，租金加 Ⓜ3。'],
  hotel:['Build after a house. Add another Ⓜ4 rent.','建在已有房屋的街区，租金再加 Ⓜ4。']
};
export function faceEffect(id,lang){
  const c=cards[id],zh=lang==='zh';
  switch(c.type){
    case 'deed':{const scale=districts[c.colors[0]][3];
      return zh?scale.length+' 张成套。租金 Ⓜ'+scale.join(' / ')+'。':'Set of '+scale.length+'. Rent Ⓜ'+scale.join(' / ')+'.';}
    case 'money':return zh?'存入银行，可支付 Ⓜ'+c.value+'。':'Bank this to pay Ⓜ'+c.value+'.';
    case 'wild':return c.colors.length>2?(zh?'选任意颜色，充当一张地契。':'Use as 1 deed of any color.'):(zh?'选牌面两色之一，充当一张地契。':'Use as 1 deed of either color.');
    case 'rent':return c.colors.length>2?(zh?'任选自己的一个地组，向一人收租。':'Charge one opponent rent for any set you own.'):(zh?'选自己对应颜色的地组，向每位对手收租。':'Charge every opponent rent for one matching set.');
    default:return fixed[c.type][zh?1:0];
  }
}
export function buildingRestriction(lang){
  const [station,water]=[districts.rail,districts.utility];
  return lang==='zh'?station[1]+'和'+water[1]+'不能加建房屋或酒店。':'The '+station[0]+' and '+water[0]+' cannot take houses or hotels.';
}
export function effectNote(id,lang){
  const c=cards[id],zh=lang==='zh';
  if(c.type==='wild'){
    const move=zh?'同时只算一张地契。在自己的回合，若所在街区没有建筑，可以更换色组。':'Counts as one deed at a time. On your turn you can change its color if its group has no building.';
    return move+(c.value===0?(zh?'全色地契面值为零，不能用来抵债。':' The any-color deed has no cash value to pay debts.'):'');
  }
  if(c.type==='deed')return zh?'按组内地契张数从左到右读租金。你可以用相应的租金牌向对手收租。':'Read the rent scale from left to right by deed count. Use a matching rent card to collect.';
  if(c.type==='house'||c.type==='hotel')return buildingRestriction(lang);
  if(c.type==='rent')return zh?'按当前地组和建筑计算租金。收租后，对手可以出拒绝牌，或从自己的桌面资产中选择付款。':'Rent includes buildings. Each opponent can play a veto or choose which table assets to pay with.';
  if(c.type==='double')return zh?'选自己的一个匹配地组，未成套也能收租。搭配一张翻倍牌收 ×2，两张收 ×4。默认每张打出的牌各扣 1 次行动。':'Choose a matching property group you own, even an incomplete one. One Double Rent gives ×2, two give ×4. By default each card uses one action.';
  return '';
}
