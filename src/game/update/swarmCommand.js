import { Sfx } from '../../audio/sfx.js';
import { C } from '../../config.js';
import { Input } from '../../core/input.js';
import { Bridge } from '../../platform/bridge.js';

export function updateSwarmCommand(game, q) {
  // === SWARM COMMAND ===
  // 6-0 select a caste (press again to deselect); 1-5 then take a fraction
  // of the current scope — so 6 then 2 commands half the soldiers.
  const CASTE_KEYS={Digit6:'soldier',Digit7:'forager',Digit8:'guard',Digit9:'nurse',Digit0:'worker'};
  const CASTE_PLURAL={soldier:'SOLDIERS',nurse:'NURSES',forager:'FORAGERS',guard:'GUARDS',worker:'WORKERS'};
  for(let n=1;n<=5;n++){
    if(Input.pressed('Digit'+n)){
      game.swarmSel.div=n;
      const scope=game.swarmSel.caste?'THE '+CASTE_PLURAL[game.swarmSel.caste]:'THE SWARM';
      game.showPopup('SWARM COMMAND: '+(n===1?'ALL OF '+scope:'1/'+n+' OF '+scope));
      Sfx.play('menuMove');
      break;
    }
  }
  for(const code in CASTE_KEYS){
    if(Input.pressed(code)){
      const cs=CASTE_KEYS[code];
      if(game.swarmSel.caste===cs){
        game.swarmSel={caste:null,div:1};
        game.showPopup('SWARM COMMAND: THE WHOLE SWARM');
      } else {
        game.swarmSel={caste:cs,div:1};
        const nAlive=game.drones.filter(d=>d.alive&&!d.committed&&d.caste===cs).length;
        game.showPopup('SWARM COMMAND: ALL '+CASTE_PLURAL[cs]+(nAlive?' ('+nAlive+')':' — NONE ALIVE'));
      }
      Sfx.play('menuMove');
      break;
    }
  }
  // + commits the rallied group: they act on their own until recalled
  if(Input.pressed('Equal')||Input.pressed('NumpadAdd')){
    if(!game.swarm.attached){
      let n=0;
      game.drones.forEach(d=>{
        if(d.alive&&d.station){d.committed=true;d.commitX=game.swarm.x;d.commitY=game.swarm.y;d.station=null;n++}
      });
      if(n>0){
        game.swarm.attached=true;
        game.showPopup('SQUAD COMMITTED — '+n+' ACT ON THEIR OWN');
        game.particles.emit(game.swarm.x,game.swarm.y,12,'#ffaa00',{speed:2,up:1,life:18,sz:2});
        Sfx.play('breed');Bridge.vibrate(20);
      }
    } else game.showPopup('RALLY A GROUP FIRST (ARROWS), THEN +');
  }
  // − recalls every committed squad
  if(Input.pressed('Minus')||Input.pressed('NumpadSubtract')){
    let n=0;
    game.drones.forEach(d=>{if(d.alive&&d.committed){d.committed=false;n++}});
    if(n>0){game.showPopup('ALL SQUADS RECALLED — '+n+' RETURN');Sfx.play('menuSel')}
  }
  let swx=0,swy=0;
  if(Input.swarmLeft())swx=-1;
  if(Input.swarmRight())swx=1;
  if(Input.swarmUp())swy=-1;
  if(Input.swarmDown())swy=1;
  if(swx||swy){
    if(game.swarm.attached){game.swarm.attached=false;game.swarm.x=q.x+7;game.swarm.y=q.y+7;Sfx.play('menuSel')}
    if(swx&&swy){swx*=0.707;swy*=0.707}
    game.swarm.x+=swx*2.4;game.swarm.y+=swy*2.4;
    const swRoom=game.world.rooms[game.world.curKey];
    const swW=(swRoom?swRoom.rw||C.ROOM_W:C.ROOM_W)*C.TILE, swH=(swRoom?swRoom.rh||C.ROOM_H:C.ROOM_H)*C.TILE;
    game.swarm.x=Math.max(8,Math.min(swW-8,game.swarm.x));
    game.swarm.y=Math.max(8,Math.min(swH-8,game.swarm.y));
  } else if(!game.swarm.attached&&Math.hypot(game.swarm.x-(q.x+7),game.swarm.y-(q.y+7))<20){
    game.swarm.attached=true;
    game.showPopup('THE SWARM RETURNS');
    Sfx.play('menuSel');
  }
  // Who answers the rally: the selected scope (caste and/or fraction).
  // Committed drones are out of the pool — they have their own orders.
  const aliveD=game.drones.filter(d=>d.alive&&!d.committed);
  if(game.swarm.attached){
    aliveD.forEach(d=>{d.station=null});
  } else {
    const pool=game.swarmSel.caste?aliveD.filter(d=>d.caste===game.swarmSel.caste):aliveD;
    const K=Math.ceil(pool.length/game.swarmSel.div);
    const chosen=new Set(pool.slice(0,K));
    aliveD.forEach(d=>{d.station=chosen.has(d)?game.swarm:null});
  }
}
