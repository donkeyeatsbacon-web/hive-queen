import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Input } from '../core/input.js';
import { Drone } from '../entities/drone.js';
import { Tutorial } from '../story/tutorial.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== CONSUME MENU ========================
// Popped when the queen eats a drone: pick which available caste to spend.
// Soldiers are never listed (they refuse to be eaten).
export const ConsumeMenu = {
  active:false, castes:[], idx:0,
  open(castes){ this.active=true; this.castes=castes.slice(); this.idx=0; Sfx.play('menuOpen'); },
  close(){ this.active=false; },
  handleInput(){
    if(!this.active) return;
    if(Input.pressed('ArrowUp')||Input.pressed('KeyW')){ this.idx=(this.idx-1+this.castes.length)%this.castes.length; Sfx.play('menuMove'); }
    else if(Input.pressed('ArrowDown')||Input.pressed('KeyS')){ this.idx=(this.idx+1)%this.castes.length; Sfx.play('menuMove'); }
    else if(Input.pressed('Escape')){ this.close(); Sfx.play('menuMove'); }
    else if(Input.pressed('KeyX')||Input.pressed('KeyZ')||Input.pressed('Space')||Input.pressed('Enter')){
      const ck=this.castes[this.idx]; this.close(); Game.consumeDrone(ck);
    }
  },
  draw(c){
    if(!this.active) return;
    const W=C.VIEW_W, H=C.VIEW_H, rows=this.castes.length;
    c.fillStyle='rgba(5,4,2,0.72)'; c.fillRect(0,0,W,H);
    const pw=156, ph=42+rows*22, px=(W-pw)/2, py=(H-ph)/2-6;
    c.fillStyle='rgba(30,24,10,0.96)'; c.fillRect(px,py,pw,ph);
    c.strokeStyle='#886622'; c.lineWidth=1; c.strokeRect(px,py,pw,ph);
    c.textAlign='center'; c.fillStyle='#0cf'; c.font='bold 8px monospace';
    c.fillText('EAT A DRONE', W/2, py+14);
    c.fillStyle='#886644'; c.font='6px monospace'; c.fillText('choose a caste to consume', W/2, py+23);
    for(let i=0;i<rows;i++){
      const ck=this.castes[i], col=(Drone.CASTES[ck]||{}).col||'#0cf', sel=i===this.idx;
      const sy=py+36+i*22;
      if(sel){ c.fillStyle='rgba(0,180,255,0.1)'; c.fillRect(px+8,sy-8,pw-16,20); c.strokeStyle=col; c.lineWidth=0.5; c.strokeRect(px+8,sy-8,pw-16,20); }
      Tutorial._spr(c, ck, px+22, sy+2, 3, Game.gameFrame);
      const n=Game.drones.filter(d=>d.alive&&d.state==='orbit'&&d.caste===ck).length;
      c.textAlign='left'; c.fillStyle=sel?col:'#887755'; c.font=sel?'bold 8px monospace':'7px monospace';
      c.fillText(ck.toUpperCase()+'   x'+n, px+38, sy+4);
      c.textAlign='center';
    }
    c.fillStyle='#556'; c.font='6px monospace';
    c.fillText('↑↓ SELECT   X EAT   ESC CANCEL', W/2, py+ph-6);
  }
};
