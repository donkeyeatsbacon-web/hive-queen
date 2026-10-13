import { Sfx } from '../audio/sfx.js';
import { Bestiary } from '../meta/bestiary.js';
import { Bridge } from '../platform/bridge.js';
import { DroneStats } from '../swarm/droneStats.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== BEE-EATER BIRD ========================
// A predator from above in open-air rooms. A growing shadow telegraphs
// the dive; it snatches orbiting drones — or hurts a lone queen.
export const Bird = {
  ROOMS: ['3,0','0,-1','1,-1','4,0'],  // Hive Entrance, Sky Tunnel, Royal Gardens, Outer Tunnel
  state:'idle', timer:600, x:0, y:0,
  reset() { this.state='idle'; this.timer=480+((Math.random()*480)|0) },
  update() {
    // The bee-eaters only move in once the Hornet Queen has fallen —
    // a late-game threat for the open-air rooms, not an early hazard
    if(!Game.bossDefeated){ if(this.state!=='idle')this.reset(); return }
    if(this.ROOMS.indexOf(Game.world.curKey)<0){ if(this.state!=='idle')this.reset(); return }
    const q=Game.queen;
    if(this.state==='idle'){
      if(--this.timer<=0){
        this.state='telegraph'; this.timer=90;
        this.x=q.x+7+q.vx*30; this.y=q.y+7+q.vy*30;
        Sfx.play('birdCry');
        if(!Bestiary.seen.bird)Game.startIntro(this.x-8,this.y-8,16,16,'bird');
      }
    } else if(this.state==='telegraph'){
      this.timer--;
      // Shadow tracks the queen for the first half, then locks — dodge window
      if(this.timer>45){ this.x+=(q.x+7-this.x)*0.08; this.y+=(q.y+7-this.y)*0.08 }
      if(this.timer<=0){ this.state='dive'; this.timer=18; Sfx.play('bossCharge') }
    } else if(this.state==='dive'){
      this.timer--;
      if(this.timer===9){
        // Impact — snatch up to 2 orbiting drones under the shadow
        let snatched=0;
        for(let i=Game.drones.length-1;i>=0&&snatched<2;i--){
          const d=Game.drones[i];
          if(d.alive&&d.state==='orbit'&&Math.hypot(d.x-this.x,d.y-this.y)<26){
            Game.particles.emit(d.x,d.y,8,'#8899aa',{speed:3,up:2,life:20,sz:2});
            Game.drones.splice(i,1); snatched++;
          }
        }
        if(snatched>0){
          Game.showPopup('A BEE-EATER SNATCHED '+snatched+(snatched>1?' DRONES!':' DRONE!'));
          Game.addFloat(this.x,this.y-6,'-'+snatched,'#8af');
          Sfx.play('hurt'); Game.screenShake=Math.max(Game.screenShake,4); Bridge.vibrate(40);
        } else if(q.invincible<=0&&Math.hypot(q.x+7-this.x,q.y+7-this.y)<22){
          const dmg=Math.max(1,Math.round(1/DroneStats.queenDef));
          if(Game.damageQueen(dmg,'bird',false)){
            q.vx=(Math.random()-0.5)*6;q.vy=(Math.random()-0.5)*6;
          }
        }
      }
      if(this.timer<=0)this.reset();
    }
  },
  drawShadow(c) {
    if(this.state!=='telegraph'&&this.state!=='dive')return;
    const t=this.state==='dive'?1:(90-this.timer)/90;
    const rad=4+t*14;
    const alpha=this.state==='dive'?0.55:Math.sin(Game.gameFrame*0.3)*0.1+0.25+t*0.25;
    c.save();c.globalAlpha=alpha;c.fillStyle='#000';
    c.beginPath();c.ellipse(this.x,this.y+2,rad,rad*0.55,0,0,Math.PI*2);c.fill();
    c.restore();
  },
  drawBird(c) {
    if(this.state!=='dive')return;
    const t=(18-this.timer)/18;
    const bx=this.x+(t-0.5)*180;
    const by=this.y-Math.abs(t-0.5)*2*150-6;
    const flap=Math.sin(Game.gameFrame*0.9)*4;
    c.save();c.translate(bx,by);
    // Swooping silhouette
    c.fillStyle='#221a10';
    c.beginPath();c.moveTo(-10,0);c.lineTo(6,-3);c.lineTo(11,0);c.lineTo(6,3);c.closePath();c.fill();
    c.fillStyle='#33261a';
    c.beginPath();c.moveTo(-2,0);c.lineTo(-9,-9+flap);c.lineTo(3,-2);c.closePath();c.fill();
    c.beginPath();c.moveTo(-2,0);c.lineTo(-9,9-flap);c.lineTo(3,2);c.closePath();c.fill();
    c.restore();
  }
};
