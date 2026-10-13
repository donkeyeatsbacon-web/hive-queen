import { Sfx } from '../../audio/sfx.js';
import { Input } from '../../core/input.js';
import { Bridge } from '../../platform/bridge.js';

export function updateStinger(game, q, nearCorpse) {
  // === STINGER ATTACK ===
  const aliveDrones = game.drones.filter(d=>d.alive).length;
  const aliveCorpses = game.corpses.filter(c=>c.alive&&!c.breeding).length;
  q.desperate = aliveDrones === 0 && aliveCorpses === 0;
  if(q.attackCooldown>0)q.attackCooldown--;
  if(Input.attack()&&!nearCorpse&&q.attackCooldown<=0) {
    q.attacking=true;
    if(q.desperate) {
      q.attackTimer=18;q.attackCooldown=14;
      const fx=q.facing>0?q.x+q.w+4:q.x-6;
      game.particles.emit(fx,q.y+8,8,'#f44',{speed:3,up:0.5,life:12,sz:2});
      game.particles.emit(fx,q.y+10,4,'#fa0',{speed:2,life:8,sz:1});
      Bridge.vibrate(20);Sfx.play('stingBig');
    } else {
      q.attackTimer=12;q.attackCooldown=22;
      game.particles.emit(q.facing>0?q.x+q.w+2:q.x-4,q.y+10,4,'#0cf',{speed:2,life:8,sz:1});
      Bridge.vibrate(10);Sfx.play('sting');
    }
  }
  if(q.attackTimer>0)q.attackTimer--;else q.attacking=false;
}
