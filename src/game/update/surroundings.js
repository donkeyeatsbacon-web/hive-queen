import { C } from '../../config.js';
import { Input } from '../../core/input.js';
import { Phys } from '../../core/physics.js';
import { Bird } from '../../entities/bird.js';
import { Tutorial } from '../../story/tutorial.js';
import { DroneStats } from '../../swarm/droneStats.js';

export function updateSurroundings(game, q, nearCorpse) {
  // Resources are gathered by FORAGER drones (and the HARVEST stance) — the
  // Queen herself can't collect. Nudge the player if they try.
  const qtx=((q.x+q.w/2)/C.TILE)|0, qty=((q.y+q.h/2)/C.TILE)|0;
  const qTile=Phys.getTile(qtx,qty);
  if(Input.attack() && !nearCorpse && (qTile===4||qTile===9)) {
    game.showPopup('FORAGERS GATHER THIS — NOT THE QUEEN');
  }

  // Hazards
  if(Phys.checkHazards(q)&&q.invincible<=0) {
    const hzDmg=Math.max(1,Math.round(1/DroneStats.queenDef));
    if(game.damageQueen(hzDmg,'hazard',false)){
      q.vx=(Math.random()-0.5)*4;q.vy=(Math.random()-0.5)*4;
      game.screenShake=10;
    }
  }

  // Room transitions
  game.world.checkTransitions(q);

  // Bee-eater bird (open-air rooms)
  Bird.update();

  // First-run tutorial
  Tutorial.update();
}
