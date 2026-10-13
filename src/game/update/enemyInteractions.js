import { Sfx } from '../../audio/sfx.js';
import { C } from '../../config.js';
import { Phys } from '../../core/physics.js';
import { Drone } from '../../entities/drone.js';
import { Bridge } from '../../platform/bridge.js';
import { DroneStats } from '../../swarm/droneStats.js';

export function updateEnemyInteractions(game, q) {
  // === ENEMY INTERACTIONS ===
  const qb = q.getBounds();   // queen bounds are invariant across this loop — compute once
  game.enemies.forEach(e => {
    e.update(); if(!e.alive) return;
    const eb = e.getBounds(); // hoist: reused by every drone + the stinger/contact checks below

    // Drone contact → drone dies + stings
    game.drones.forEach(d => {
      if(!d.alive||d.state!=='attack') return;
      if(Phys.overlap(d.getBounds(),eb)) {
        const casteMul = (Drone.CASTES[d.caste]||{atkMul:1}).atkMul || 1;
        const droneDmg = Math.max(1, Math.round(DroneStats.droneAtk * casteMul * (d.buffMul||1)));
        d.takeDamage(1);
        if(e.hit(droneDmg)){
          e.aggro=true;
          game.particles.emit(d.x,d.y,5,'#0cf',{speed:3,life:12,sz:2});
          Bridge.vibrate(10);Sfx.play('droneHit');
          game.addFloat(e.x+8,e.y,droneDmg,'#fd4');
          if(!e.alive) game._killEnemy(e);
        }
      }
    });

    // Stinger melee (boosted in desperate mode)
    if(q.attacking&&q.attackTimer>6) {
      const atkBounds = q.desperate ? {x:q.facing>0?q.x+q.w-2:q.x-20,y:q.y-2,w:22,h:18} : q.getAttackBounds();
      if(Phys.overlap(atkBounds,eb)) {
        const stingerDmg = q.desperate ? Math.max(4, Math.round(4*DroneStats.queenAtk)) : Math.max(2, Math.round(2*DroneStats.queenAtk));
        if(e.hit(stingerDmg)){
          game.screenShake = q.desperate ? 6 : 4;
          Bridge.vibrate(q.desperate ? 40 : 25);Sfx.play('hitEnemy');
          game.addFloat(e.x+8,e.y-2,stingerDmg,q.desperate?'#f66':'#0ef');
          const col = q.desperate ? '#f44' : '#0ef';
          game.particles.emit(e.x+8,e.y+8, q.desperate?12:8, col,{speed:3,life:15,sz:2});
          if(q.desperate) game.particles.emit(e.x+8,e.y+8,6,'#fa0',{speed:2,up:1,life:10,sz:1});
          if(!e.alive)game._killEnemy(e);
        }
      }
    }

    // Contact damage
    if(q.invincible<=0&&Phys.overlap(qb,eb)) {
      const qDmg=Math.max(1,Math.round(e.damage/DroneStats.queenDef));
      if(game.damageQueen(qDmg,e.type,e.elite)){
        q.vx=(q.x<e.x)?-C.KNOCKBACK:C.KNOCKBACK;
        q.vy=(q.y<e.y)?-C.KNOCKBACK:C.KNOCKBACK;
      }
    }
  });

  // Update entities
  game.corpses.forEach(c=>c.update());game.corpses=game.corpses.filter(c=>c.alive);
  game.pickups.forEach(p=>p.update());game.pickups=game.pickups.filter(p=>p.alive);
}
