// The view belongs to this browser, independently of what the room is doing.
export function followOpponent(s,me,previous={}){
  const others=s.players.filter(p=>p.id!==me);
  const valid=id=>others.some(p=>p.id===id);
  const q=s.pending;
  const active=[s.winner,q?.reply,q?.from,q?.targets[0],s.turn].find(valid);
  const next=s.players[(s.players.findIndex(p=>p.id===me)+1)%s.players.length]?.id;
  const target=q?.targets[0];
  const changed=s.round!==previous.round||active!==previous.active||target!==previous.target;
  if(!valid(previous.selected)||s.round<previous.round||(active&&changed))
    return {selected:active||next,active,round:s.round,target,manual:false};
  return {...previous,active,round:s.round,target};
}
