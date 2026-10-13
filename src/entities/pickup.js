import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Phys } from '../core/physics.js';
import { Bridge } from '../platform/bridge.js';
import { DroneStats } from '../swarm/droneStats.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

export class Pickup {
  constructor(x,y,item) {
    this.x=x;this.y=y;this.item=item;this.alive=true;this.life=500;
    this.vy=-2;this.settled=false;this.bob=0;
  }
  update() {
    if(!this.alive)return;
    if(!this.settled){this.vy*=0.9;this.y+=this.vy;this.settled=Math.abs(this.vy)<0.1}
    this.bob++;this.life--;
    if(this.life<=0)this.alive=false;
    if(Phys.overlap(this.getBounds(),Game.queen.getBounds()))this.collect();
  }
  collect() {
    if(!this.alive)return; this.alive=false;
    let msg='+ '+this.item.replace('_',' ').toUpperCase();
    if(this.item==='honey'){Game.honey=Math.min(Game.honey+10,Game.maxHoney);if(Game.stats)Game.stats.honey+=10}
    else if(this.item==='royal_jelly'){Game.royalJelly++;if(Game.stats)Game.stats.jelly++}
    else if(this.item==='heart'){Game.queen.hp=Math.min(Game.queen.hp+1,Game.queen.maxHp);Game.addFloat(Game.queen.x+7,Game.queen.y-4,'+1','#4f8')}
    else if(this.item==='genetic'){
      const opts=[['droneHp','DRONE HP'],['droneAtk','DRONE ATK'],['droneDef','DRONE DEF'],['droneSpd','DRONE SPD'],['queenAtk','QUEEN ATK'],['queenDef','QUEEN DEF'],['count','YIELD']];
      const p=opts[(Math.random()*opts.length)|0];
      DroneStats[p[0]]+=0.01;
      msg='GENETIC MATERIAL! '+p[1]+' +1%';
      Game.addFloat(this.x+4,this.y-6,'+1% '+p[1],'#4fe');
    }
    Game.showPopup(msg);
    Game.particles.emit(this.x+4,this.y+4,6,C.COLORS.honey,{speed:2,life:15,sz:2});
    Bridge.vibrate(10);Sfx.play('pickup');
  }
  draw(c) {
    if(!this.alive)return;
    const b=Math.sin(this.bob*0.08)*2;
    const a=this.life<60?this.life/60:1;c.globalAlpha=a;
    c.fillStyle=this.item==='royal_jelly'?'#bb66ff':this.item==='heart'?'#ff4444':this.item==='genetic'?'#44ffcc':C.COLORS.honey;
    c.fillRect(this.x,this.y+b-1,8,8);
    c.fillStyle='#fff';c.fillRect(this.x+2,this.y+b+1,4,4);
    c.globalAlpha=1;
  }
  getBounds() { return {x:this.x-2,y:this.y-2,w:12,h:12} }
}
