import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Phys } from '../core/physics.js';
import { Enemy } from './enemy.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== ROBBER BEE ========================
// Beelines for honeycomb, steals it, and flees to a portal with the loot.
// Kill it before it escapes to get the honey back.
export class Robber extends Enemy {
  constructor(d) {
    super({...d, type:'robber'});
    this.carrying=false;
  }
  _nearestTile(room, wanted) {
    const rW=room.rw||C.ROOM_W, rH=room.rh||C.ROOM_H;
    let best=null, bd=1e9;
    for(let ty=0;ty<rH;ty++)for(let tx=0;tx<rW;tx++){
      if(room.tiles[ty][tx]===wanted){
        const dd=Math.hypot(tx*C.TILE+8-this.x-8, ty*C.TILE+8-this.y-8);
        if(dd<bd){bd=dd;best={tx,ty,dist:dd}}
      }
    }
    return best;
  }
  update() {
    if(!this.alive)return;
    this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    const room=Game.world.rooms[Game.world.curKey];
    if(!room)return;
    const q=Game.queen;
    let tx=0,ty=0,moving=false;
    if(this.carrying){
      // Flee to the nearest portal with the loot
      const portal=this._nearestTile(room,10);
      if(portal){
        tx=portal.tx*C.TILE+8-this.x-8;ty=portal.ty*C.TILE+8-this.y-8;moving=true;
        if(portal.dist<10){
          // Escaped with the honey
          this.alive=false;
          Game.particles.emit(this.x+8,this.y+8,10,'#ffcc44',{speed:2,life:15,sz:2});
          Game.showPopup('THE THIEF ESCAPED WITH YOUR HONEY!');
          return;
        }
      }
    } else if(this.aggro && Math.hypot(q.x+7-this.x-8,q.y+7-this.y-8)<200){
      // Stung — fights back like anything else
      tx=q.x+7-this.x-8;ty=q.y+7-this.y-8;moving=true;
    } else {
      // Hunt the nearest honeycomb
      const comb=this._nearestTile(room,4);
      if(comb){
        tx=comb.tx*C.TILE+8-this.x-8;ty=comb.ty*C.TILE+8-this.y-8;moving=true;
        if(comb.dist<8){
          room.tiles[comb.ty][comb.tx]=0;
          this.carrying=true;
          Game.particles.emit(comb.tx*C.TILE+8,comb.ty*C.TILE+8,10,'#ffcc44',{speed:3,up:1,life:18,sz:2});
          Game.showPopup('A ROBBER BEE STOLE HONEY!');
          Sfx.play('pickup');
        }
      }
    }
    if(moving){
      const d=Math.hypot(tx,ty)||1;
      const spd=this.speed*(this.carrying?1.25:1);
      this.x+=(tx/d)*spd;
      this.y+=(ty/d)*spd+Math.sin(this.frame*0.15)*0.3;
    } else {
      // Nothing to steal — mill around
      this.x+=this.dir*this.speed*0.5;
      this.y+=Math.sin(this.frame*0.05)*0.4;
      if(this.x<=this.patrolL)this.dir=1;
      if(this.x>=this.patrolR)this.dir=-1;
    }
    // Wall collision
    const etx1=((this.x+2)/C.TILE)|0,etx2=((this.x+this.w-2)/C.TILE)|0;
    const ety1=((this.y+2)/C.TILE)|0,ety2=((this.y+this.h-2)/C.TILE)|0;
    for(let wy=ety1;wy<=ety2;wy++)for(let wx=etx1;wx<=etx2;wx++){
      if(Phys.solid(wx,wy)){
        const cx=wx*C.TILE+8,cy=wy*C.TILE+8,ex=this.x+8,ey=this.y+8;
        if(Math.abs(ex-cx)>Math.abs(ey-cy)){this.x+=(ex<cx?-1:1)*2;this.dir*=-1}
        else this.y+=(ey<cy?-1:1)*2;
      }
    }
  }
  draw(c) {
    if(!this.alive)return;
    if(this.hitTimer>0&&this.hitTimer%4<2)return;
    c.save();
    if(this.elite){
      const pulse=Math.sin(this.frame*0.15)*0.12+0.28;
      c.globalAlpha=pulse;c.fillStyle='#cc66ff';
      c.beginPath();c.arc(this.x+8,this.y+8,12,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
    }
    c.translate(this.x|0,this.y|0);
    if(this.elite){c.translate(8,9);c.scale(1.3,1.3);c.translate(-8,-9)}
    // Wings
    const wf=Math.sin(this.frame*0.9)*2;
    c.globalAlpha=0.5;c.fillStyle='#ccddee';
    c.fillRect(1,3+wf,5,3);c.fillRect(10,3-wf,5,3);
    c.globalAlpha=1;
    // Dark raider body with a single dirty-gold band
    c.fillStyle='#1a1208';c.fillRect(3,5,10,8);
    c.fillStyle='#8a6a1a';c.fillRect(3,8,10,2);
    // Head + red eyes
    c.fillStyle='#241a08';c.fillRect(5,2,6,4);
    c.fillStyle='#dd3322';c.fillRect(5,3,2,2);c.fillRect(9,3,2,2);
    // Carried honey blob
    if(this.carrying){
      const bob=Math.sin(this.frame*0.2);
      c.fillStyle='#ffcc44';c.fillRect(4,13+bob,8,5);
      c.fillStyle='#ffee88';c.fillRect(6,14+bob,4,3);
    }
    c.restore();
  }
}
