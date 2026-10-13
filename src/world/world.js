import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Bird } from '../entities/bird.js';
import { Boss } from '../entities/boss.js';
import { Enemy } from '../entities/enemy.js';
import { Robber } from '../entities/robber.js';
import { ZombieFly } from '../entities/zombieFly.js';
import { Difficulty } from '../meta/difficulty.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== WORLD ========================
export const World = {
  rooms: {}, curKey: '0,0',
  transitioning: false, transAlpha: 0, transTarget: null,

  loadRoom(key) {
    const r = this.rooms[key]; if(!r) return;
    this.curKey = key;
    const mkEnemy = e => {
      const en = e.type==='robber' ? new Robber({...e}) : e.type==='zombiefly' ? new ZombieFly({...e}) : new Enemy({...e});
      // Elite roll: double stats, glowing, richer corpse (chance set by difficulty)
      if(Math.random()<Difficulty.get().eliteChance){
        en.elite=true;en.hp*=2;en.maxHp=en.hp;en.damage*=2;en.xpValue*=2;
      }
      return en;
    };
    // The fallen stay fallen: skip roster entries already killed this run
    const gone=(Game.cleared&&Game.cleared[key])||[];
    Game.enemies = r.enemies ? r.enemies.map((e,i) => {
      if(e.boss) return Game.bossDefeated ? null : new Boss({...e});
      if(gone.indexOf(i)>=0) return null;
      const en=mkEnemy(e);
      en.roomKey=key; en.defIdx=i;
      return en;
    }).filter(Boolean) : [];
    // Empress: extra invaders cloned from the room's own roster
    const extra = Difficulty.get().extraEnemies;
    if(extra>0 && r.enemies){
      const pool = r.enemies.filter(e=>!e.boss);
      for(let i=0;i<extra && pool.length;i++){
        const src = pool[(Math.random()*pool.length)|0];
        Game.enemies.push(mkEnemy({...src, x:src.x+(Math.random()-0.5)*60, y:src.y+(Math.random()-0.5)*40}));
      }
    }
    Game.projectiles = []; Game.corpses = []; Game.pickups = [];
    Game.queen.visited.add(key);
    if(Game.enemies.some(e=>e.isBoss)){Game.showPopup('THE HORNET QUEEN STIRS...');Sfx.play('bossRoar')}
    Bird.reset();
    document.getElementById('roomDisplay').textContent = r.name.toUpperCase();
    // Reset drone positions
    // Squads left behind rejoin the queen when she changes chambers
    const rejoined=Game.drones.filter(d=>d.alive&&d.committed).length;
    Game.drones.forEach(d => { d.x=Game.queen.x+7; d.y=Game.queen.y+7; d.attackTarget=null; d.burrowTarget=null; d.forageTarget=null; d.station=null; d.committed=false; d.state='orbit' });
    if(Game.swarm)Game.swarm.attached=true;  // rally and squads do not cross rooms
    if(rejoined>0)Game.showPopup('SQUADS REJOIN THE SWARM — '+rejoined+' RETURN');
    // (Waves removed — rooms use static enemy placement)
  },

  checkTransitions(p) {
    if(this.transitioning) return;
    const room = this.rooms[this.curKey];
    if(!room||!room.transitions) return;
    // Check if queen is on a hex portal tile (10)
    const ptx=((p.x+p.w/2)/C.TILE)|0, pty=((p.y+p.h/2)/C.TILE)|0;
    if(ptx>=0&&ptx<(room.rw||C.ROOM_W)&&pty>=0&&pty<(room.rh||C.ROOM_H)&&room.tiles[pty][ptx]===10) {
      for(const tr of room.transitions) {
        if(tr.portalX===ptx&&tr.portalY===pty) {
          this.transitioning=true; this.transTarget=tr; this.transAlpha=0; Sfx.play('portal'); return;
        }
      }
    }
  },

  updateTransition() {
    if(!this.transitioning) {
      if(this.transAlpha>0){this.transAlpha-=0.06;if(this.transAlpha<0)this.transAlpha=0}
      return false;
    }
    this.transAlpha+=0.08;
    if(this.transAlpha>=1) {
      Game.queen.x=this.transTarget.spawnX;
      Game.queen.y=this.transTarget.spawnY;
      this.loadRoom(this.transTarget.target);
      this.transAlpha=1; this.transitioning=false;
    }
    return true;
  }
};
