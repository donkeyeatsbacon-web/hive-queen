import { Sfx } from '../../audio/sfx.js';
import { C } from '../../config.js';
import { Input } from '../../core/input.js';
import { Drone } from '../../entities/drone.js';
import { Bridge } from '../../platform/bridge.js';
import { BreedMenu } from '../../swarm/breedMenu.js';
import { ConsumeMenu } from '../../swarm/consumeMenu.js';
import { STANCES } from '../../swarm/stances.js';

export function updateActions(game, q, nearCorpse) {
  // Corpse seeding (Space on a corpse — opens breed menu)
  // Only WORKERS can be spent — specialists are a permanent investment
  if(!BreedMenu.active && nearCorpse && Input.attack()) {
    const workerCount = game.drones.filter(d=>d.alive&&d.state==='orbit'&&d.caste==='worker').length;
    if(workerCount > 0) {
      BreedMenu.open(nearCorpse, workerCount, false);
      Bridge.vibrate(10);
    } else if(q.hp > 1) {
      if(game.drones.some(d=>d.alive))game.showPopup('SPECIALISTS CANNOT BE SPENT — EMERGENCY INJECT');
      BreedMenu.open(nearCorpse, q.hp - 1, true);
      Bridge.vibrate(15);
    } else {
      game.showPopup('NO WORKERS TO SPEND');
    }
  }

  // Consume drone (X/Z) — pick which caste to spend. Soldiers refuse.
  if(Input.consume()&&game.drones.length>0&&!BreedMenu.active&&!ConsumeMenu.active) {
    const EAT=['worker','nurse','forager','guard'];
    const avail=EAT.filter(ck=>game.drones.some(d=>d.alive&&d.state==='orbit'&&d.caste===ck));
    if(!avail.length){
      if(game.drones.some(d=>d.alive&&d.state==='orbit'))game.showPopup('SOLDIERS REFUSE TO BE EATEN');
    } else if(avail.length===1){
      game.consumeDrone(avail[0]);           // only one option — skip the menu
    } else {
      ConsumeMenu.open(avail);               // let the player choose the caste
    }
  }

  // Auto-heal at 30+ drones (never revives a queen already at 0 this frame)
  const alive=game.drones.filter(d=>d.alive).length;
  if(alive>=30&&game.gameFrame%120===0&&q.hp>0&&q.hp<q.maxHp) {
    q.hp++;game.particles.emit(q.x+7,q.y+7,3,'#0cf',{speed:1,up:2,life:10,sz:1});
  }

  // Nurses tend the queen — more nurses, faster healing
  const nurses=game.drones.filter(d=>d.alive&&d.caste==='nurse').length;
  if(nurses>0&&q.hp>0&&q.hp<q.maxHp&&game.gameFrame%Math.max(180,720-nurses*60)===0){
    q.hp++;
    game.addFloat(q.x+7,q.y-4,'+1','#4f8');
    game.particles.emit(q.x+7,q.y+7,5,'#44ff88',{speed:1.5,up:1.5,life:14,sz:1});
  }

  // Royal jelly → drone regeneration (V key, one drone per drop)
  if(Input.regenDrone()&&!BreedMenu.active&&game.royalJelly>0&&game.drones.length<C.DRONE_CAP) {
    game.royalJelly--;
    const nd=new Drone(q);
    // Spawn near the queen with a small offset so it appears as a fresh hatch
    nd.x=q.x+7+(Math.random()-0.5)*8; nd.y=q.y+7+(Math.random()-0.5)*8;
    game.drones.push(nd);
    game.particles.emit(q.x+7,q.y+7,12,'#bb66ff',{speed:3,up:2,life:22,sz:2});
    game.particles.emit(nd.x,nd.y,6,'#eebb33',{speed:2,up:1,life:18,sz:2});
    game.showPopup('+1 DRONE  '+(game.royalJelly>0?'\ud83d\udc8e'+game.royalJelly+' LEFT':'(NO JELLY LEFT)'));
    Bridge.vibrate(12);Sfx.play('hatch');
    if(game.stats)game.stats.bred++;
  } else if(Input.regenDrone()&&!BreedMenu.active&&game.royalJelly>0&&game.drones.length>=C.DRONE_CAP) {
    // At the cap the jelly still isn't wasted — it doubles a living worker
    const buffed=game.applyOverflowBuff('worker',1);
    if(buffed>0){
      game.royalJelly--;
      game.showPopup('SWARM FULL ('+C.DRONE_CAP+') — DRONE EMPOWERED (x'+C.OVERFLOW_BUFF+')');
      Bridge.vibrate(12);Sfx.play('hatch');
    } else {
      game.showPopup('SWARM FULL — EVERY DRONE ALREADY MAXED');
    }
    game._capReached();
  } else if(Input.regenDrone()&&!BreedMenu.active&&game.royalJelly<=0) {
    game.showPopup('NO ROYAL JELLY');
  }

  // Pheromone stance (Tab): DEFEND → HUNT → HARVEST
  if(Input.pressed('Tab')&&!BreedMenu.active){
    const order=['defend','hunt','harvest'];
    game.stance=order[(order.indexOf(game.stance)+1)%3];
    const st=STANCES[game.stance];
    game.showPopup('PHEROMONE: '+st.label+' — '+st.desc);
    game.particles.emit(q.x+7,q.y+7,10,'#ffaa00',{speed:2,up:1,life:15,sz:1});
    Sfx.play('menuSel');Bridge.vibrate(15);
  }

  // Jelly Shell (C): 3 royal jelly buys a shell that absorbs the next 2 hits
  if(Input.pressed('KeyC')&&!BreedMenu.active) {
    if(q.shield>0) game.showPopup('SHELL ALREADY ACTIVE ('+q.shield+' HITS)');
    else if(game.royalJelly>=3){
      game.royalJelly-=3;q.shield=2;
      game.particles.emit(q.x+7,q.y+7,16,'#bb66ff',{speed:3,up:1,life:22,sz:2});
      game.particles.emit(q.x+7,q.y+7,8,'#ddaaff',{speed:2,up:2,life:16,sz:1});
      game.showPopup('JELLY SHELL — ABSORBS 2 HITS  (-3 💎)');
      Sfx.play('shield');Bridge.vibrate(20);
    }
    else game.showPopup('NEED 3 ROYAL JELLY FOR SHELL');
  }
}
