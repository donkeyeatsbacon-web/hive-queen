import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Phys } from '../core/physics.js';
import { Enemy } from './enemy.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== BOSS: THE HORNET QUEEN ========================
export class Boss extends Enemy {
  constructor(d) {
    super({...d, type:'hornetQueen'});
    this.w=32;this.h=32;
    this.hp=60;this.maxHp=60;
    this.damage=2;this.speed=0.7;this.flying=true;
    this.xpValue=150;this.loot=[];this.targetRes=false;this.aggro=true;
    this.isBoss=true;
    this.state='chase';   // chase → telegraph → charge → chase
    this.stateTimer=0;this.chargeVX=0;this.chargeVY=0;
    this.summonTimer=240;this.chargeTimer=300;
  }
  phase() { const f=this.hp/this.maxHp; return f>0.6?1:f>0.3?2:3 }
  update() {
    if(!this.alive)return;
    this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    const ph=this.phase();
    const q=Game.queen;
    const bx=this.x+16,by=this.y+16;
    const dx=q.x+7-bx,dy=q.y+7-by,dist=Math.hypot(dx,dy)||1;
    if(this.state==='chase'){
      this.damage=2;
      const spd=this.speed*(ph===3?1.6:ph===2?1.2:1);
      this.x+=(dx/dist)*spd;
      this.y+=(dy/dist)*spd+Math.sin(this.frame*0.05)*0.4;
      this.chargeTimer--;this.summonTimer--;
      if(this.chargeTimer<=0){
        this.state='telegraph';this.stateTimer=ph===3?28:45;
        Sfx.play('bossRoar');
      } else if(this.summonTimer<=0) this._summon(ph);
    } else if(this.state==='telegraph'){
      this.stateTimer--;
      this.x+=(Math.random()-0.5)*1.6;  // quivering wind-up
      if(this.stateTimer<=0){
        this.state='charge';this.stateTimer=22;
        const v=ph===3?5.2:4.2;
        this.chargeVX=(dx/dist)*v;this.chargeVY=(dy/dist)*v;
        Sfx.play('bossCharge');
      }
    } else {  // charge
      this.damage=3;this.stateTimer--;
      this.x+=this.chargeVX;this.y+=this.chargeVY;
      Game.particles.emit(bx,by,2,'#f80',{speed:1,life:10,sz:2});
      if(this.stateTimer<=0){this.state='chase';this.chargeTimer=ph===3?150:280}
    }
    // Wall collision — push out, and a wall ends a charge
    const etx1=((this.x+4)/C.TILE)|0,etx2=((this.x+this.w-4)/C.TILE)|0;
    const ety1=((this.y+4)/C.TILE)|0,ety2=((this.y+this.h-4)/C.TILE)|0;
    for(let ty=ety1;ty<=ety2;ty++)for(let tx=etx1;tx<=etx2;tx++){
      if(Phys.solid(tx,ty)){
        const cx=tx*C.TILE+8,cy=ty*C.TILE+8,ex=this.x+16,ey=this.y+16;
        if(Math.abs(ex-cx)>Math.abs(ey-cy))this.x+=(ex<cx?-1:1)*2;
        else this.y+=(ey<cy?-1:1)*2;
        if(this.state==='charge'){this.state='chase';this.chargeTimer=this.phase()===3?150:280;Game.screenShake=6;Sfx.play('hitEnemy')}
      }
    }
  }
  _summon(ph) {
    this.summonTimer=ph>=2?260:320;
    const alive=Game.enemies.filter(e=>e.alive&&e.summoned).length;
    const n=Math.min(ph===2?3:2, 5-alive);
    for(let i=0;i<n;i++){
      const a=new Enemy({type:'wasp',
        x:this.x+16+(Math.random()-0.5)*48, y:this.y+16+(Math.random()-0.5)*48,
        patrolL:this.x-100, patrolR:this.x+100});
      a.summoned=true;a.aggro=true;
      Game.enemies.push(a);
      Game.particles.emit(a.x+8,a.y+8,10,'#ffcc00',{speed:3,life:18,sz:2});
    }
    if(n>0){Sfx.play('hatch');Game.showPopup('THE HORNET QUEEN CALLS HER BROOD!')}
  }
  hit(d) {
    if(!this.alive||this.invincible>0)return false;
    this.hp-=d;this.hitTimer=12;this.invincible=6;  // brief i-frames so swarms don't melt her
    if(this.hp<=0)this.alive=false;
    return true;
  }
  getBounds() { return {x:this.x+4,y:this.y+6,w:24,h:22} }
  draw(c) {
    if(!this.alive)return;
    if(this.hitTimer>0&&this.hitTimer%4<2)return;
    const ph=this.phase();
    c.save();c.translate(this.x|0,this.y|0);
    // Enrage aura
    if(ph===3){
      const pulse=Math.sin(this.frame*0.2)*0.15+0.25;
      c.globalAlpha=pulse;c.fillStyle='#f22';
      c.beginPath();c.arc(16,16,20,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
    }
    // Wings (flap)
    const wf=Math.sin(this.frame*0.8)*3;
    c.globalAlpha=0.5;c.fillStyle='#ccddee';
    c.fillRect(1,6+wf,10,5);c.fillRect(21,6-wf,10,5);
    c.globalAlpha=1;
    // Abdomen — orange/black banding
    c.fillStyle='#2a1a08';c.fillRect(8,14,16,16);
    c.fillStyle=ph===3?'#ff5522':'#ee8811';
    c.fillRect(8,16,16,3);c.fillRect(8,22,16,3);c.fillRect(8,27,16,2);
    // Stinger
    c.fillStyle='#111';c.fillRect(14,30,4,2);
    // Thorax + head
    c.fillStyle='#3a2410';c.fillRect(10,8,12,8);
    c.fillStyle='#4a2c10';c.fillRect(11,2,10,8);
    // Eyes
    c.fillStyle=this.state==='telegraph'?'#ff2200':'#ffaa00';
    c.fillRect(12,4,3,3);c.fillRect(17,4,3,3);
    // Mandibles
    c.fillStyle='#221100';c.fillRect(10,7,3,2);c.fillRect(19,7,3,2);
    // Crown
    c.fillStyle='#ffcc22';
    c.fillRect(12,0,2,2);c.fillRect(15,0,2,3);c.fillRect(18,0,2,2);
    c.restore();
  }
}
