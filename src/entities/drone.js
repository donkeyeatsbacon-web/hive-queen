import { C } from '../config.js';
import { Cinematic } from '../story/cinematic.js';
import { DroneStats } from '../swarm/droneStats.js';
import { STANCES } from '../swarm/stances.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== ENTITIES ========================

export class Drone {
  constructor(owner, caste) {
    this.owner = owner; this.x = owner.x+7; this.y = owner.y+7;
    this.caste = caste || 'worker';
    const CS = Drone.CASTES[this.caste] || Drone.CASTES.worker;
    this.alive = true; this.hp = Math.max(1, Math.round(DroneStats.droneHp)) + CS.hpBonus;
    this.angle = Math.random()*Math.PI*2;
    this.dist = (10+Math.random()*18) * CS.orbitMul;
    this.speed = 0.025+Math.random()*0.02;
    this.frame = Math.random()*60|0;
    this.attackTarget = null; this.burrowTarget = null; this.forageTarget = null;
    this.forageCd = 0; this.station = null;
    this.committed = false; this.commitX = 0; this.commitY = 0;
    this.buffMul = 1;  // temporary overflow-buff multiplier; dies with the drone, never persisted
    this.state = 'orbit';
  }
  update(enemies, corpses) {
    if (!this.alive) return; this.frame++;
    const CS = Drone.CASTES[this.caste] || Drone.CASTES.worker;
    // Centre of this drone's world: its commit anchor, rally station, or the queen
    const cx = this.committed ? this.commitX : this.station ? this.station.x : this.owner.x+7;
    const cy = this.committed ? this.commitY : this.station ? this.station.y : this.owner.y+7;
    if (this.state==='burrow' && this.burrowTarget) {
      const dx=this.burrowTarget.x+8-this.x, dy=this.burrowTarget.y+8-this.y;
      const d=Math.hypot(dx,dy);
      if (d>3) { const sm=DroneStats.droneSpd; this.x+=dx/d*3*sm; this.y+=dy/d*3*sm }
      else {
        this.burrowTarget.breeding=true; this.burrowTarget.dronesInside++;
        this.alive=false;
        Game.particles.emit(this.burrowTarget.x+8,this.burrowTarget.y+8,4,C.COLORS.honey,{speed:1,life:12,sz:1});
      }
      return;
    }
    if (this.state==='attack') {
      if (!this.attackTarget||!this.attackTarget.alive) { this.attackTarget=null; this.state='orbit' }
      else {
        const dx=this.attackTarget.x+8-this.x, dy=this.attackTarget.y+8-this.y;
        const d=Math.hypot(dx,dy);
        const rush=CS.rush||1;  // soldiers charge in ahead of the workers
        if (d>3) { const sm=DroneStats.droneSpd; this.x+=dx/d*2.5*sm*rush; this.y+=dy/d*2.5*sm*rush }
      }
      return;
    }
    const stance = STANCES[Game.stance] || STANCES.defend;
    // Foragers gather always; in HARVEST stance the rest of the swarm pitches in
    // (nurses never; committed non-foragers hunt instead of gathering)
    const gatherer = this.caste==='forager' || (!this.committed && stance.gather && this.caste!=='nurse');
    if (gatherer) {
      if (this.forageCd>0) this.forageCd--;
      if (this.state==='forage' && this.forageTarget) {
        const t=this.forageTarget;
        const room=Game.world.rooms[Game.world.curKey];
        if (!room || room.tiles[t.ty][t.tx]!==t.tile) { this.forageTarget=null; this.state='orbit' }
        else {
          const px=t.tx*C.TILE+8, py=t.ty*C.TILE+8;
          const dx=px-this.x, dy=py-this.y, d=Math.hypot(dx,dy);
          if (d>3) { const sm=DroneStats.droneSpd; this.x+=dx/d*2*sm; this.y+=dy/d*2*sm }
          else {
            room.tiles[t.ty][t.tx]=0;
            if (t.tile===4) { Game.honey=Math.min(Game.honey+8,Game.maxHoney); if(Game.stats)Game.stats.honey+=8; Game.addFloat(px,py-4,'+8','#fc4'); Game._playOnce('hive_queen_honey_seen',(gc,gt)=>Cinematic.drawHoneyCard(gc,gt)) }
            else { Game.royalJelly+=2; if(Game.stats)Game.stats.jelly+=2; Game.addFloat(px,py-4,'+2','#b6f'); Game._playOnce('hive_queen_jelly_seen',(gc,gt)=>Cinematic.drawJellyCard(gc,gt)) }
            Game.particles.emit(px,py,8,t.tile===4?'#ffcc44':'#bb66ff',{speed:2,up:1,life:15,sz:2});
            this.forageTarget=null; this.state='orbit';
            this.forageCd = this.caste==='forager' ? 180 : 320;  // true foragers are quickest
          }
          return;
        }
      }
      if (this.state==='orbit' && this.forageCd<=0 && this.frame%30===0) {
        // Scan for a resource tile near the queen
        const room=Game.world.rooms[Game.world.curKey];
        if (room) {
          // Foragers have sharper eyes for resources than makeshift gatherers;
          // committed foragers roam from wherever they are and see furthest
          const qtx=((this.committed?this.x:cx)/C.TILE)|0, qty=((this.committed?this.y:cy)/C.TILE)|0;
          const R=this.committed?16:(this.caste==='forager'?13:8);
          const rW=room.rw||C.ROOM_W, rH=room.rh||C.ROOM_H;
          let best=null,bd=1e9;
          for(let ty=Math.max(0,qty-R);ty<=Math.min(rH-1,qty+R);ty++)
            for(let tx=Math.max(0,qtx-R);tx<=Math.min(rW-1,qtx+R);tx++){
              const t=room.tiles[ty][tx];
              if(t===4||t===9){const dd=Math.hypot(tx-qtx,ty-qty);if(dd<bd){bd=dd;best={tx,ty,tile:t}}}
            }
          if (best) { this.forageTarget=best; this.state='forage'; return }
        }
      }
    }
    // Look for nearby enemies (fighting castes only; stance scales the leash;
    // committed squads hunt the whole room)
    if (CS.fights && !this.attackTarget) {
      const CMD=this.committed?1e9:CS.range*stance.rangeMul, CMDsq=CMD*CMD;
      let bestSq=Infinity;
      enemies.forEach(e => { if (!e.alive) return;
        const ax=e.x+8-cx, ay=e.y+8-cy, dqSq=ax*ax+ay*ay;  // squared distances — no sqrt in the hot loop
        if (dqSq<CMDsq) { const bx=e.x-this.x, by=e.y-this.y, ddSq=bx*bx+by*by; if(ddSq<bestSq){bestSq=ddSq;this.attackTarget=e} }
      });
      if (this.attackTarget) { this.state='attack'; return }
    }
    // Orbit the station (or the queen)
    this.angle+=this.speed;
    const od=this.dist*stance.orbitMul;
    const tx=cx+Math.cos(this.angle)*od;
    const ty=cy+Math.sin(this.angle)*od;
    this.x+=(tx-this.x)*0.1; this.y+=(ty-this.y)*0.1;
  }
  takeDamage(dmg) {
    const reduced = Math.max(1, Math.round(dmg / (DroneStats.droneDef * (this.buffMul||1))));
    this.hp -= reduced;
    if (this.hp <= 0) { this.alive = false; return true; }
    return false;
  }
  getBounds() { return {x:this.x-2,y:this.y-2,w:4,h:4} }
}
// Caste table: fights = enters attack state; range = engage distance from queen
Drone.CASTES = {
  worker:  {col:'#00ccff', hpBonus:0, atkMul:1, orbitMul:1,   fights:true,  range:65},
  soldier: {col:'#ff4433', hpBonus:1, atkMul:2, orbitMul:1,   fights:true,  range:115, rush:1.35},
  nurse:   {col:'#44ff88', hpBonus:0, atkMul:0, orbitMul:0.7, fights:false, range:0},
  forager: {col:'#ffcc44', hpBonus:0, atkMul:0, orbitMul:1,   fights:false, range:0},
  guard:   {col:'#5588ff', hpBonus:1, atkMul:1, orbitMul:1.8, fights:true,  range:95}
};
