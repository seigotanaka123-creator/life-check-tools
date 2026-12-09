// Keep the original wind, choreography and both riders' state. Checkpoints keep
// switching between jumps cheap without starting a new random run.
const interval = 240;

export function createSlopeTape(step, advance) {
  let inputs = [], checkpoints = [], cursor = 0, replay = null;
  let sections = [], landings = [], clock = 0, clockPhase=0;
  function reset(game) {
    inputs = [];
    checkpoints = [structuredClone(game)];
    sections = Array.from({length:3},()=>({start:null,land:null,player:null,partner:null,gap:null}));
    cursor = 0;
    replay = null;
    clock = Date.now();clockPhase=performance.now();landings=[];
  }
  function record(game, input) {
    inputs.push(input);
    if(inputs.length % interval === 0)checkpoints.push(structuredClone(game));
    if(game.contest.contactBeat===game.time)landings.push({at:game.time,kind:'contact'});
    for(const role of ['player','partner']){
      const run=game.contest[role], flight=run.flight, hit=run.lastLanding;
      const touch=game[role].touchdown, brush=game[role].boardActions?.fall?.brushed;
      if(brush?.time===game.time && hit?.fall && hit.time===game[role].boardActions.fall.time){
        const section=sections[hit.feature.section];
        section.recoveryEnd=Math.max(section.recoveryEnd??0,brush.time+1);
      }
      if(touch?.time===game.time)landings.push({at:touch.time,strength:touch.strength});
      if(flight?.feature){
        const section=sections[flight.feature.section];
        section.start=Math.min(section.start??Infinity,flight.start);
      }
      if(hit && hit.time===game.time){
        const section=sections[hit.feature.section];
        section.land=Math.max(section.land??0,hit.time);
        section[role]=hit;
      }
    }
    const match=game.contest.lastMatch;
    if(match)sections[match.section].gap=Math.abs(match.gap);
  }
  function read(t) {
    const tick=Math.max(0,Math.min(inputs.length,Math.round(t/step)));
    if(!replay || tick<cursor || tick-cursor>=interval){
      const index=Math.floor(tick/interval);
      replay=structuredClone(checkpoints[index]);
      cursor=index*interval;
    }
    while(cursor<tick)advance(replay,inputs[cursor++],step);
    return replay;
  }
  function range(index){
    const duration=inputs.length*step;
    const mark=sections[index];
    if(index<0 || !mark || mark.start===null)return [0,duration];
    return [Math.max(0,mark.start-3.2),Math.min(duration,Math.max(mark.recoveryEnd??0,(mark.land??mark.start+3)+2.8))];
  }
  function caption(t,index,role){
    const landingTime=mark=>role?mark?.[role]?.time:mark?.land;
    const section=index===-1?sections.findLast(mark=>landingTime(mark)!=null && landingTime(mark)<=t):sections[index];
    const hit=section?.[role??'player'];
    const landed=landingTime(section);
    if(landed==null || t<landed || t-landed>3)return '';
    const flip=hit?.fall?.flip;
    const trick=hit?.move || (flip ? (flip<0?'前回転':'後ろ回転') : hit?'ストレート':'');
    return [trick,hit?.fall?'着地失敗':hit?.balance?'踏ん張って着地':'',
      section.gap!==null?'回転の開始差 '+section.gap.toFixed(2)+' 秒':''].filter(Boolean).join('　');
  }
  return {reset,record,read,range,caption,get sections(){return sections;},get clock(){return clock;},get clockPhase(){return clockPhase;},
    sounds(from,to){return landings.filter(m=>m.at>=from && m.at<to).map(m=>({...m,at:m.at-from}));},
    get duration(){return inputs.length*step;}};
}
