import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Phys } from '../core/physics.js';
import { Enemy } from './enemy.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== ZOMBIE FLY ========================
// Apocephalus: ignores the living, seeks corpses. An infected corpse
// reanimates as a hostile zombie drone unless bred from in time.
export class ZombieFly extends Enemy {
  constructor(d) { super({...d, type:'zombiefly'}) }
  update() {
    if(!this.alive)return;
    this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    // Nearest host corpse
    let best=null,bd=1e9;
    for(const co of Game.corpses){
      if(!co.alive||co.breeding||co.draining||co.infected)continue;
      const dd=Math.hypot(co.x+8-this.x-8,co.y+8-this.y-8);
      if(dd<bd){bd=dd;best=co}
    }
    if(best){
      const tx=best.x+8-this.x-8,ty=best.y+8-this.y-8,d=Math.hypot(tx,ty)||1;
      this.x+=(tx/d)*this.speed;
      this.y+=(ty/d)*this.speed+Math.sin(this.frame*0.2)*0.4;
      if(bd<8){
        best.infected=true;best.infectTimer=480;
        this.alive=false;  // burrows into the host — spent, never respawns
        Game.markEnemyGone(this);
        Game.particles.emit(best.x+8,best.y+8,12,'#66ff44',{speed:2,up:1,life:20,sz:2});
        Game.showPopup('A CORPSE HAS BEEN INFECTED!');
        Sfx.play('reanimate');
        return;
      }
    } else {
      this.x+=this.dir*this.speed*0.6;
      this.y+=Math.sin(this.frame*0.07)*0.5;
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
    const wf=Math.sin(this.frame*1.1)*2;
    c.globalAlpha=0.45;c.fillStyle='#aaccbb';
    c.fillRect(2,4+wf,5,3);c.fillRect(9,4-wf,5,3);
    c.globalAlpha=1;
    // Humpbacked little fly with a sick green sheen
    c.fillStyle='#2a2a22';c.fillRect(4,7,8,6);
    c.fillStyle='#55cc44';c.fillRect(6,8,3,1);
    c.fillStyle='#1a1a14';c.fillRect(5,5,5,3);
    c.fillStyle='#cc3322';c.fillRect(5,5,2,2);c.fillRect(8,5,2,2);
    c.restore();
  }
}

// A drone corrupted by the fly — single-minded, hunts the queen.
export class Zombie extends Enemy {
  constructor(d) {
    super({...d, type:'zombie'});
    this.aggro=true;this.noCorpse=true;
    this.patrolL=this.x-40;this.patrolR=this.x+40;
  }
  update() {
    if(!this.alive)return;
    this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    const q=Game.queen;
    const dx=q.x+7-this.x-8,dy=q.y+7-this.y-8,d=Math.hypot(dx,dy)||1;
    // Lurching pursuit — surges and pauses
    const lurch=Math.max(0,Math.sin(this.frame*0.06))*1.4+0.3;
    this.x+=(dx/d)*this.speed*lurch;
    this.y+=(dy/d)*this.speed*lurch+Math.sin(this.frame*0.11)*0.4;
    const etx1=((this.x+2)/C.TILE)|0,etx2=((this.x+this.w-2)/C.TILE)|0;
    const ety1=((this.y+2)/C.TILE)|0,ety2=((this.y+this.h-2)/C.TILE)|0;
    for(let wy=ety1;wy<=ety2;wy++)for(let wx=etx1;wx<=etx2;wx++){
      if(Phys.solid(wx,wy)){
        const cx=wx*C.TILE+8,cy=wy*C.TILE+8,ex=this.x+8,ey=this.y+8;
        if(Math.abs(ex-cx)>Math.abs(ey-cy))this.x+=(ex<cx?-1:1)*2;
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
    // Tattered drooping wings
    const wf=Math.sin(this.frame*0.4)*1.5;
    c.globalAlpha=0.35;c.fillStyle='#99aa88';
    c.fillRect(1,8+wf,5,4);c.fillRect(10,8-wf,5,4);
    c.globalAlpha=1;
    // Sickly olive drone body
    c.fillStyle='#6a6a2a';c.fillRect(4,6,8,8);
    c.fillStyle='#3a3a18';c.fillRect(4,8,8,2);c.fillRect(4,11,8,2);
    c.fillStyle='#55552a';c.fillRect(5,3,6,4);
    // Glowing green eyes
    const gl=Math.sin(this.frame*0.2)*0.3+0.7;
    c.globalAlpha=gl;c.fillStyle='#44ff44';
    c.fillRect(5,4,2,2);c.fillRect(9,4,2,2);
    c.globalAlpha=1;
    c.restore();
  }
}
