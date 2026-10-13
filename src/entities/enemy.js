import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Phys } from '../core/physics.js';
import { Bridge } from '../platform/bridge.js';
import { Spr } from '../render/sprites.js';
import { Pickup } from './pickup.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

export class Enemy {
  constructor(d) {
    this.type=d.type;this.x=d.x;this.y=d.y;this.w=16;this.h=16;
    this.patrolL=d.patrolL;this.patrolR=d.patrolR;
    this.dir=d.dir||1;this.alive=true;this.frame=Math.random()*60|0;
    this.vx=0;this.vy=0;this.invincible=0;
    this.hitTimer=0;
    const stats = Enemy.TYPES[d.type] || {};
    this.hp=d.hp||stats.hp||2;this.maxHp=this.hp;
    this.speed=d.speed||stats.speed||0.6;
    this.damage=d.damage||stats.damage||1;
    this.flying=stats.flying||false;
    this.xpValue=stats.xp||10;
    this.loot=stats.loot||['honey'];
    this.targetRes=stats.targetRes||false;
    this.huntsSupport=stats.huntsSupport||false;   // mite: hunts forager/nurse drones
    this.aggro=false;
  }
  update() {
    if(!this.alive)return;this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    let spd=this.speed;
    // Aggression scales with fewer drones — 0 drones = max aggro
    const orbitDrones = Game.drones.filter(d=>d.alive&&d.state==='orbit').length;
    const aggroChance = orbitDrones === 0 ? 1.0 : Math.max(0.1, 1.0 - orbitDrones / 30);
    const qx = Game.queen.x + 7, qy = Game.queen.y + 7;
    const dx = qx - (this.x + 8), dy = qy - (this.y + 8);
    const dist = Math.hypot(dx, dy);
    const detectRange = orbitDrones === 0 ? 200 : Math.max(60, 150 - orbitDrones * 3);
    // Find nearest resource to raid
    let resTx=-1,resTy=-1,resDist=999;
    if(this.targetRes){
      const room=Game.world.rooms[Game.world.curKey];
      if(room){const rH=room.rh||C.ROOM_H,rW=room.rw||C.ROOM_W;for(let ry=0;ry<rH;ry++)for(let rx=0;rx<rW;rx++){
        const t=room.tiles[ry][rx];
        if(t===4||t===9){const rd=Math.hypot(rx*C.TILE+8-this.x-8,ry*C.TILE+8-this.y-8);if(rd<resDist){resDist=rd;resTx=rx;resTy=ry}}
      }}
    }
    // Support-eater (mite): lock onto the nearest forager/nurse drone
    let preyDrone=null;
    if(this.huntsSupport){
      let best=1e9;
      for(const d of Game.drones){
        if(!d.alive||(d.caste!=='forager'&&d.caste!=='nurse'))continue;
        const pd=Math.hypot(d.x-(this.x+8),d.y-(this.y+8));
        if(pd<best){best=pd;preyDrone=d}
      }
    }
    // Targeting: wasps always target queen; others target resources first, queen if aggro'd
    const isWasp = this.type === 'wasp';
    const wantsQueen = isWasp || this.aggro;
    const chasingQueen = wantsQueen && dist < detectRange;
    const chasingRes = !chasingQueen && resTx >= 0 && resDist < 250;
    let tx=0,ty=0,chasing=false;
    if(this.huntsSupport&&preyDrone){tx=preyDrone.x-(this.x+8);ty=preyDrone.y-(this.y+8);chasing=true;spd*=2.2}
    else if(chasingQueen){tx=dx;ty=dy;chasing=true;spd*=(1+aggroChance*0.7)}
    else if(chasingRes){tx=resTx*C.TILE+8-this.x-8;ty=resTy*C.TILE+8-this.y-8;chasing=true;spd*=1.1}
    else if(this.huntsSupport&&dist<detectRange*1.6){tx=dx;ty=dy;chasing=true;spd*=1.2}  // no soft prey — creep at the queen
    // 2D top-down movement
    if(chasing){
      const cd=Math.hypot(tx,ty);
      if(cd>5){this.x+=(tx/cd)*spd;this.y+=(ty/cd)*spd}
    }else{
      this.x+=this.dir*spd;
      this.y+=Math.sin(this.frame*0.03)*0.3;
    }
    // Wall collision
    const etx1=((this.x+2)/C.TILE)|0,etx2=((this.x+this.w-2)/C.TILE)|0;
    const ety1=((this.y+2)/C.TILE)|0,ety2=((this.y+this.h-2)/C.TILE)|0;
    for(let ty=ety1;ty<=ety2;ty++)for(let tx=etx1;tx<=etx2;tx++){
      if(Phys.solid(tx,ty)){
        const cx=tx*C.TILE+8,cy=ty*C.TILE+8,ex=this.x+8,ey=this.y+8;
        if(Math.abs(ex-cx)>Math.abs(ey-cy)){this.x+=(ex<cx?-1:1)*2;this.dir*=-1}
        else this.y+=(ey<cy?-1:1)*2;
      }
    }
    if(!chasing){if(this.x<=this.patrolL)this.dir=1;if(this.x>=this.patrolR)this.dir=-1}
    // Destroy resource tiles on contact
    if(this.targetRes){
      const etx=((this.x+8)/C.TILE)|0,ety=((this.y+8)/C.TILE)|0;
      const room=Game.world.rooms[Game.world.curKey];
      if(room&&etx>=0&&etx<(room.rw||C.ROOM_W)&&ety>=0&&ety<(room.rh||C.ROOM_H)){
        const t=room.tiles[ety][etx];
        if(t===4||t===9){
          room.tiles[ety][etx]=0;
          const px=etx*C.TILE+8,py=ety*C.TILE+8;
          if(t===4){Game.particles.emit(px,py,10,'#ffcc44',{speed:3,up:1,life:20,sz:2});Game.pickups.push(new Pickup(px-4,py-4,'honey'));Game.showPopup('HONEYCOMB RAIDED!')}
          else{Game.particles.emit(px,py,12,'#bb66ff',{speed:3,up:2,life:25,sz:2});Game.pickups.push(new Pickup(px-4,py-4,'royal_jelly'));Game.showPopup('ROYAL JELLY STOLEN!')}
          Bridge.vibrate(30);Game.screenShake=4;
        }
      }
    }
    // Support-eater devours a forager/nurse on contact
    if(this.huntsSupport){
      const i=Game.drones.findIndex(d=>d.alive&&(d.caste==='forager'||d.caste==='nurse')&&Math.hypot(d.x-(this.x+8),d.y-(this.y+8))<10);
      if(i>=0){
        const d=Game.drones[i]; d.alive=false; Game.drones.splice(i,1);
        Game.particles.emit(d.x,d.y,8,'#aa3344',{speed:2,up:1,life:16,sz:2});
        Game.particles.emit(this.x+8,this.y+8,5,'#663344',{speed:1.5,up:1,life:12,sz:2});
        Game.showPopup('A MITE DEVOURED YOUR '+d.caste.toUpperCase()+'!');
        Sfx.play('consume');Game.screenShake=3;Bridge.vibrate(20);
      }
    }
  }
  draw(c) {
    if(!this.alive)return;
    if(this.hitTimer>0&&this.hitTimer%4<2)return;
    if(this.elite){
      const pulse=Math.sin(this.frame*0.15)*0.12+0.28;
      c.save();
      c.globalAlpha=pulse;c.fillStyle='#cc66ff';
      c.beginPath();c.arc(this.x+8,this.y+8,12,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
      c.translate(this.x+8,this.y+9);c.scale(1.3,1.3);c.translate(-this.x-8,-this.y-9);
      Spr.enemy(c,this.x,this.y,this.type,this.frame,this.hp,this.maxHp);
      c.restore();
      return;
    }
    Spr.enemy(c,this.x,this.y,this.type,this.frame,this.hp,this.maxHp);
  }
  getBounds() { return {x:this.x+2,y:this.y+3,w:this.w-4,h:this.h-3} }
  hit(d) {
    if(!this.alive||this.invincible>0)return false;  // dead enemies absorb no hits (prevents double-kill credit)
    this.hp-=d;this.hitTimer=20;if(this.hp<=0)this.alive=false;return true;
  }
}
Enemy.TYPES = {
  hornet: {hp:5, speed:0.9, damage:2, flying:true,  xp:20, loot:['honey','royal_jelly'], targetRes:true},
  wasp:   {hp:2, speed:1.4, damage:1, flying:true,  xp:10, loot:['honey'], targetRes:true},
  mite:   {hp:6, speed:0.5, damage:1, flying:false, xp:18, loot:['royal_jelly'], targetRes:false, huntsSupport:true},
  moth:   {hp:1, speed:0.9, damage:1, flying:true,  xp:8,  loot:['honey'], targetRes:true},
  beetle: {hp:3, speed:0.5, damage:1, flying:false, xp:12, loot:['honey','honey'], targetRes:true},
  robber: {hp:2, speed:1.5, damage:1, flying:true,  xp:15, loot:[], targetRes:false},
  zombiefly: {hp:1, speed:1.1, damage:1, flying:true, xp:8,  loot:[], targetRes:false},
  zombie:    {hp:3, speed:0.85, damage:1, flying:true, xp:15, loot:[], targetRes:false}
};
