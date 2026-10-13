import { Sfx } from '../../audio/sfx.js';
import { C } from '../../config.js';
import { Drone } from '../../entities/drone.js';
import { Bridge } from '../../platform/bridge.js';

export function updateDrones(game, q) {
  // === DRONE UPDATES ===
  game.drones.forEach(d => d.update(game.enemies, game.corpses));
  game.drones = game.drones.filter(d=>d.alive);

  // (Auto-burrow removed — player controls drone investment via breed menu)

  // Breeding burst
  for(const c of game.corpses) {
    if(c.breeding&&c.breedTimer>240&&c.alive) {
      const spawned=Math.max(0,Math.min(c.dronesInside,C.DRONE_CAP-game.drones.length));
      for(let i=0;i<spawned;i++){
        const nd=new Drone(q,c.casteOut);nd.x=c.x+8+(Math.random()-0.5)*12;nd.y=c.y+8+(Math.random()-0.5)*8;
        game.drones.push(nd);
      }
      if(game.stats)game.stats.bred+=spawned;
      game.particles.emit(c.x+8,c.y+8,15,C.COLORS.honey,{speed:4,up:3,life:25,sz:2});
      game.particles.emit(c.x+8,c.y+8,8,C.COLORS.queenLight,{speed:2,up:1,life:15,sz:1});
      Bridge.vibrate(20); Sfx.play('hatch'); c.alive=false;
      // Surplus past the cap empowers the living swarm instead of vanishing
      const overflow=c.dronesInside-spawned;
      if(overflow>0){
        const buffed=game.applyOverflowBuff(c.casteOut||'worker',overflow);
        if(buffed>0) game.showPopup('SWARM FULL ('+C.DRONE_CAP+') — '+buffed+' SURPLUS EMPOWERED THE HIVE (x'+C.OVERFLOW_BUFF+')');
        else game.showPopup('SWARM FULL ('+C.DRONE_CAP+') — SURPLUS LOST, DRONES ALREADY MAXED');
      }
      if(game.drones.length>=C.DRONE_CAP) game._capReached();
    }
  }
}
