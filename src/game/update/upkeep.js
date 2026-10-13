import { Music } from '../../audio/music.js';
import { Sfx } from '../../audio/sfx.js';
import { C } from '../../config.js';
import { Input } from '../../core/input.js';
import { Bestiary } from '../../meta/bestiary.js';
import { Difficulty } from '../../meta/difficulty.js';
import { Bridge } from '../../platform/bridge.js';

// Runs last in Game.update(): the death branch returns early, skipping the
// rest of the frame exactly as it did when this was inline.
export function updateUpkeep(game, q) {
  // Cap drones
  while(game.drones.length>C.DRONE_CAP) {
    const idx=game.drones.findIndex(d=>d.alive&&d.state==='orbit');
    if(idx>=0){game.drones[idx].alive=false;game.drones.splice(idx,1)}else break;
  }

  // (Wave system removed — static enemies per room)

  // Invincibility
  if(q.invincible>0)q.invincible--;

  // Animation
  q.frame++;

  // Particles
  if(game.gameFrame%6===0)game.particles.emit(q.x+5+Math.random()*4,q.y+q.h,1,'#0af',{speed:0.5,up:-0.5,life:8,sz:1});
  game.particles.update();

  // HUD
  game._updateHUD();

  // Death — the run ends (Worker difficulty: the colony endures)
  if(q.hp<=0) {
    game.particles.emit(q.x+7,q.y+7,30,'#ff4444',{speed:5,life:40,sz:3});
    Bridge.vibrate(200);Sfx.play('death');
    if(Difficulty.get().respawn){
      game.honey=Math.floor(game.honey/2);
      for(let i=0;i<5&&game.drones.length>0;i++)game.drones.pop();
      q.hp=q.maxHp;q.vx=0;q.vy=0;q.invincible=90;q.shield=0;q.attacking=false;
      game.corpses=[];game.pickups=[];
      q.x=10*C.TILE;q.y=16*C.TILE;
      game.world.loadRoom('0,0');game.screenShake=15;
      game.showPopup('THE COLONY ENDURES — DRONES AND HONEY LOST');
      game._saveGame();
      return;
    }
    game._gameOver();
    return;
  }

  // Music: start once audio unlocks, ramp tension with threat level
  if(game.gameFrame%30===0) {
    if(!Music.playing) Music.start();
    const en=game.enemies.filter(e=>e.alive);
    const ag=en.filter(e=>e.aggro).length;
    Music.setIntensity(en.length*0.06 + ag*0.2 + (q.hp<=2?0.35:0) + (en.some(e=>e.isBoss)?0.6:0));
  }

  // New threat on screen? Zoom in and introduce it. (Skipped if the player
  // turned cutaways off by skipping a cinematic.)
  // Wait for the room fade-in to finish (transAlpha back to 0) — else the intro
  // freezes updateTransition mid-fade and the whole zoom renders dark.
  if(game.gameFrame%10===0&&!game.world.transitioning&&game.world.transAlpha<=0&&!Bestiary.introsOff){
    for(const e of game.enemies){
      if(!e.alive)continue;
      const t=e.isBoss?'hornetQueen':e.type;
      if(Bestiary.seen[t]||!Bestiary.INFO[t])continue;
      if(e.x+e.w>game.camX&&e.x<game.camX+C.VIEW_W&&e.y+e.h>game.camY&&e.y<game.camY+C.VIEW_H){
        game.startIntro(e.x,e.y,e.w,e.h,t);
        break;
      }
    }
  }

  // Autosave every ~5 seconds
  if(game.gameFrame%300===0) game._saveGame();

  if(game.screenShake>0)game.screenShake--;
  if(game.popupTimer>0)game.popupTimer--;
  Input.flush();
}
