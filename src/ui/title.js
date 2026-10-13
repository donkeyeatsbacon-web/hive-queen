import { Music } from '../audio/music.js';
import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Drone } from '../entities/drone.js';
import { Game } from '../game/game.js';
import { Difficulty } from '../meta/difficulty.js';
import { Lineage } from '../meta/lineage.js';
import { Bridge } from '../platform/bridge.js';
import { Tutorial } from '../story/tutorial.js';
import { DroneStats } from '../swarm/droneStats.js';
import { STANCES } from '../swarm/stances.js';
import { openLg } from './lineagePanel.js';

// ======================== TITLE SCREEN ========================
export function refreshContinueBtn(){
  const s=Bridge.load();
  document.getElementById('continueBtn').style.display=(s&&s.v===1)?'':'none';
  document.getElementById('lpCount').textContent=Lineage.data.points;
}
document.getElementById('lineageBtn').onclick=()=>{if(!Game.running)openLg()};
export function refreshDiffUI(){
  ['worker','queen','empress'].forEach(m=>{
    const el=document.getElementById('diff-'+m);
    if(el)el.className='diff-btn'+(Difficulty.mode===m?' sel':'');
  });
  document.getElementById('diffDesc').textContent=Difficulty.get().desc;
}
['worker','queen','empress'].forEach(m=>{
  document.getElementById('diff-'+m).onclick=()=>{Difficulty.set(m);refreshDiffUI();Sfx.play('menuMove')};
});
refreshDiffUI();
export function startGame(save){
  Sfx.play('fanfare');
  document.getElementById('titleScreen').style.display='none';
  const q=Game.queen;
  q.maxHp=6;q.hp=6;q.shield=0;q.x=10*C.TILE;q.y=16*C.TILE;q.vx=0;q.vy=0;
  Game.drones=[];  // Game.init() seeds the starting 24
  Game.honey=50;Game.royalJelly=0;Game.level=1;Game.xp=0;Game.xpNext=25;
  Game.maxHoney=100;
  DroneStats.reset();
  q.visited=new Set(['0,0']);
  Game.stats={kills:0,bred:0,honey:0,jelly:0,frames:0};
  Game.lastHit=null;
  Game.floats=[];Game.hitStop=0;
  Game.bossDefeated=false;
  Game.stance='defend';
  Game.cleared={};
  Game.swarm={x:0,y:0,attached:true};
  Game.swarmSel={caste:null,div:1};
  // Royal Lineage bonuses apply to fresh runs (continues restore their own state)
  if(!save){
    DroneStats.count += 0.05*Lineage.lvl('yield');
    DroneStats.queenAtk += 0.10*Lineage.lvl('venom');
    q.maxHp += Lineage.lvl('hp'); q.hp=q.maxHp;
    Game.royalJelly += 2*Lineage.lvl('jelly');
  }
  Game.init();
  if(!save)for(let i=0;i<2*Lineage.lvl('brood');i++)Game.drones.push(new Drone(q));
  if(!save)Tutorial.start();else Tutorial.active=false;
  if(save&&save.v===1){
    try{
      q.maxHp=save.maxHp;q.hp=Math.min(save.hp,save.maxHp);q.shield=save.shield||0;
      Game.honey=save.honey;Game.maxHoney=save.maxHoney;Game.royalJelly=save.royalJelly;
      Game.level=save.level;Game.xp=save.xp;Game.xpNext=save.xpNext;
      const st=save.stats||{};
      for(const k in st)if(typeof DroneStats[k]==='number'&&typeof st[k]==='number')DroneStats[k]=st[k];
      Game.drones=[];
      if(typeof save.drones==='number'){  // old save format: plain count of workers
        const n=Math.max(0,Math.min(save.drones|0,C.DRONE_CAP));
        for(let i=0;i<n;i++)Game.drones.push(new Drone(q));
      } else if(save.drones){
        for(const ck in save.drones){
          const cn=Math.max(0,save.drones[ck]|0);
          for(let i=0;i<cn&&Game.drones.length<C.DRONE_CAP;i++)
            Game.drones.push(new Drone(q,Drone.CASTES[ck]?ck:'worker'));
        }
      }
      q.visited=new Set(save.visited&&save.visited.length?save.visited:['0,0']);
      if(save.run)Game.stats={kills:0,bred:0,honey:0,jelly:0,frames:0,...save.run};
      Game.bossDefeated=!!save.bossDefeated;
      if(save.diff&&Difficulty.DEFS[save.diff]){Difficulty.set(save.diff);refreshDiffUI()}
      Game.cleared=(save.cleared&&typeof save.cleared==='object')?save.cleared:{};
      if(save.stance&&STANCES[save.stance])Game.stance=save.stance;
      if(save.swarmSel){
        Game.swarmSel={
          caste:Drone.CASTES[save.swarmSel.caste]?save.swarmSel.caste:null,
          div:Math.min(5,Math.max(1,save.swarmSel.div|0||1))};
      } else if(save.swarmDiv>=1){  // legacy saves
        Game.swarmSel={caste:null,div:Math.min(5,save.swarmDiv|0)};
      }
      if(save.room&&Game.world.rooms[save.room]){
        Game.world.loadRoom(save.room);
        q.x=save.x;q.y=save.y;
      }
      Game.showPopup('COLONY RESTORED');
    }catch(e){}
  }
  Music.start();
}
document.getElementById('startBtn').onclick=()=>startGame(null);
document.getElementById('continueBtn').onclick=()=>startGame(Bridge.load());
refreshContinueBtn();
