import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Difficulty } from '../meta/difficulty.js';
import { Zombie } from './zombieFly.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

export class Corpse {
  constructor(x,y,type,elite) {
    this.x=x;this.y=y;this.type=type;this.elite=!!elite;this.alive=true;this.alpha=1;
    this.life=Math.round(3600*Difficulty.get().corpseMul);
    this.interactable=true;this.draining=false;this.breeding=false;
    this.breedTimer=0;this.dronesInside=0;this.settled=false;
  }
  update() {
    if(!this.alive)return;
    if(!this.settled) this.settled=true;
    // Infection countdown — breeding or draining halts it
    if(this.infected&&!this.breeding&&!this.draining){
      this.infectTimer--;
      if(this.infectTimer<=0){
        this.alive=false;
        const z=new Zombie({x:this.x,y:this.y});
        if(this.elite){z.elite=true;z.hp*=2;z.maxHp=z.hp;z.damage*=2;z.xpValue*=2}
        Game.enemies.push(z);
        Game.particles.emit(this.x+8,this.y+8,15,'#66ff44',{speed:3,up:2,life:25,sz:2});
        Game.showPopup('A CORPSE REANIMATES!');
        Sfx.play('reanimate');
        Game.screenShake=Math.max(Game.screenShake,4);
        return;
      }
    }
    if(this.draining){this.alpha-=0.02;if(this.alpha<=0)this.alive=false}
    if(this.breeding){
      this.breedTimer++;
      this.x+=Math.sin(this.breedTimer*0.5)*0.5;
      if(this.breedTimer>180)this.alpha=Math.max(0.15,1-(this.breedTimer-180)/50);
    }
    if(!this.breeding){this.life--;if(this.life<=0){this.alpha-=0.01;if(this.alpha<=0)this.alive=false}}
  }
  draw(c) {
    if(!this.alive)return;
    c.save();c.globalAlpha=this.alpha;c.translate(this.x|0,this.y|0);
    c.fillStyle='#3a2a1a';c.fillRect(0,10,16,6);c.fillStyle='#2a1a0a';c.fillRect(2,12,12,3);
    c.fillStyle='#666';c.fillRect(5,11,1,1);c.fillRect(8,11,1,1);c.fillRect(11,11,1,1);
    if(this.elite){
      const gl=Math.sin(Date.now()/150)*0.25+0.45;
      c.globalAlpha=this.alpha*gl;
      c.fillStyle='#cc66ff';c.fillRect(-1,9,18,1);c.fillRect(-1,16,18,1);
      c.globalAlpha=this.alpha;
    }
    if(this.draining||this.breeding){
      const pulse=Math.sin(Date.now()/80)*0.3+0.7;
      c.globalAlpha=this.alpha*pulse;
      c.fillStyle=this.draining?'#ff8800':C.COLORS.honey;c.fillRect(2,8,12,2);
    }
    if(this.infected&&!this.breeding&&!this.draining){
      const pu=Math.sin(Date.now()/90)*0.3+0.6;
      c.globalAlpha=this.alpha*pu;
      c.fillStyle='#44ff44';c.fillRect(2,8,12,2);
      // Time-left bar: green draining to red as reanimation nears
      const frac=Math.max(0,this.infectTimer/480);
      c.globalAlpha=this.alpha;
      c.fillStyle=frac>0.35?'#44dd33':'#ff4433';
      c.fillRect(2,6,(12*frac)|0,1);
    }
    c.restore();
  }
  getBounds() { return {x:this.x-4,y:this.y-4,w:24,h:24} }
}
