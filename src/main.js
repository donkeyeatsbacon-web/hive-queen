// ================================================================
//  HIVE QUEEN ENGINE v2.0 — Top-Down Hive Defense
//  Focused on the Queen character and her drone mechanics
//  Designed for Android Studio WebView import
// ================================================================

import { Music } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
import { C } from './config.js';
import { Input } from './core/input.js';
import { Particles } from './core/particles.js';
import { Phys } from './core/physics.js';
import { Bird } from './entities/bird.js';
import { Boss } from './entities/boss.js';
import { Corpse } from './entities/corpse.js';
import { Drone } from './entities/drone.js';
import { Pickup } from './entities/pickup.js';
import { Robber } from './entities/robber.js';
import { Zombie, ZombieFly } from './entities/zombieFly.js';
import { Bestiary } from './meta/bestiary.js';
import { Difficulty } from './meta/difficulty.js';
import { Lineage } from './meta/lineage.js';
import { Bridge } from './platform/bridge.js';
import { ctx, mmCtx } from './platform/canvas.js';
import { Spr } from './render/sprites.js';
import { Cinematic } from './story/cinematic.js';
import { Tutorial } from './story/tutorial.js';
import { BreedMenu } from './swarm/breedMenu.js';
import { ConsumeMenu } from './swarm/consumeMenu.js';
import { DroneStats } from './swarm/droneStats.js';
import { STANCES } from './swarm/stances.js';
import { buildRooms } from './world/buildRooms.js';
import { Waves } from './world/waves.js';
import { World } from './world/world.js';

// ======================== MAIN GAME ========================
const Game = {
  queen: {
    x: 10*C.TILE, y: 16*C.TILE, w: 14, h: 14,
    vx: 0, vy: 0, facing: 1, grounded: false,
    hp: 5, maxHp: 5, invincible: 0,
    attacking: false, attackTimer: 0, attackCooldown: 0, desperate: false,
    frame: 0, visited: new Set(['0,0']),
    getBounds() { return {x:this.x+1,y:this.y,w:this.w-2,h:this.h} },
    getAttackBounds() {
      return {x:this.facing>0?this.x+this.w:this.x-14,y:this.y+1,w:14,h:12};
    }
  },
  world: World,
  particles: new Particles(),
  drones: [],
  enemies: [], projectiles: [], corpses: [], pickups: [],
  honey: 50, maxHoney: 100, royalJelly: 0,
  level: 1, xp: 0, xpNext: 25,
  screenShake: 0, gameFrame: 0, paused: false,
  camX: 0, camY: 0,
  running: false,
  popupText: '', popupTimer: 0,

  init() {
    buildRooms();
    // Starting brood: mostly workers, plus a taste of every specialist caste
    const mix=[['worker',16],['soldier',2],['nurse',2],['forager',2],['guard',2]];
    mix.forEach(([ck,n])=>{for(let i=0;i<n;i++)this.drones.push(new Drone(this.queen,ck))});
    this.world.loadRoom('0,0');
    document.getElementById('hud').style.display='flex';
    document.getElementById('waveBar').style.display='block';
    document.getElementById('minimap').style.display='block';
    if('ontouchstart' in window) document.getElementById('touchControls').style.display='block';
    this.running = true;
  },

  showPopup(txt) { this.popupText=txt; this.popupTimer=90 },

  addXP(amount) {
    this.xp+=amount;
    while(this.xp>=this.xpNext) {
      this.xp-=this.xpNext;this.level++;
      this.xpNext=Math.floor(25*Math.pow(1.35,this.level-1));
      this.queen.maxHp++;this.queen.hp=Math.min(this.queen.hp+1,this.queen.maxHp);
      this.maxHoney+=15;
      this.showPopup('LEVEL '+this.level+'!');
      this.particles.emit(this.queen.x+7,this.queen.y+7,20,'#ffee44',{speed:4,up:3,life:30,sz:2});
      this.screenShake=5; Bridge.vibrate(40);
    }
  },

  update() {
    if(this.paused||!this.running) return;
    // First-encounter cinematic: the world holds its breath
    if(this.intro){
      const it=this.intro; it.t++;
      const ease=Math.min(1,it.t/30);
      this.introZoom=1+ease*1.2;
      const ex=it.x+it.w/2, ey=it.y+it.h/2;
      const tx=ex-C.VIEW_W/(2*this.introZoom), ty=ey-C.VIEW_H/(2*this.introZoom);
      this.camX=it.camX0+(tx-it.camX0)*ease;
      this.camY=it.camY0+(ty-it.camY0)*ease;
      const done=(it.t>45&&(Input.pressed('Space')||Input.pressed('KeyX')||Input.pressed('Enter')||Input.pressed('KeyE')))||it.t>420;
      if(done){this.intro=null;this.introZoom=1}
      Input.flush();
      return;
    }
    // A cinematic (caste showcase, drone-cap explainer) freezes the hive until dismissed
    if(Cinematic.active){
      Cinematic.update();
      Input.flush();
      if(this.popupTimer>0)this.popupTimer--;
      return;
    }
    if(this.hitStop>0){this.hitStop--;return}  // brief freeze on big hits
    this.gameFrame++;
    if(this.stats)this.stats.frames++;
    const q = this.queen;

    // Floating combat text
    if(this.floats){
      this.floats.forEach(f=>{f.y+=f.vy;f.vy*=0.92;f.life--});
      this.floats=this.floats.filter(f=>f.life>0);
    }

    // Breed menu intercepts input
    if(BreedMenu.active) {
      BreedMenu.handleInput();
      Input.flush();
      // Still update particles and animations
      this.particles.update();
      this.corpses.forEach(c=>c.update());
      if(this.popupTimer>0)this.popupTimer--;
      return;
    }

    // Consume (caste-picker) menu intercepts input the same way
    if(ConsumeMenu.active) {
      ConsumeMenu.handleInput();
      Input.flush();
      this.particles.update();
      if(this.popupTimer>0)this.popupTimer--;
      return;
    }

    // Transition?
    if(this.world.updateTransition()) return;

    // === CAMERA: center on queen ===
    const room = this.world.rooms[this.world.curKey];
    const roomPxW = (room?room.rw||C.ROOM_W:C.ROOM_W)*C.TILE;
    const roomPxH = (room?room.rh||C.ROOM_H:C.ROOM_H)*C.TILE;
    this.camX = Math.max(0, Math.min(q.x+q.w/2-C.VIEW_W/2, roomPxW-C.VIEW_W));
    this.camY = Math.max(0, Math.min(q.y+q.h/2-C.VIEW_H/2, roomPxH-C.VIEW_H));

    // === QUEEN MOVEMENT (top-down 8-dir) ===
    let mx=0, my=0;
    if(Input.left()){mx=-1;q.facing=-1}
    if(Input.right()){mx=1;q.facing=1}
    if(Input.up()) my=-1;
    if(Input.down()) my=1;
    // Normalize diagonal
    if(mx&&my){mx*=0.707;my*=0.707}
    q.vx+=mx*0.8; q.vy+=my*0.8;
    q.vx*=C.FRICTION; q.vy*=C.FRICTION;
    if(Math.abs(q.vx)>C.MOVE_SPEED)q.vx=Math.sign(q.vx)*C.MOVE_SPEED;
    if(Math.abs(q.vy)>C.MOVE_SPEED)q.vy=Math.sign(q.vy)*C.MOVE_SPEED;
    if(Math.abs(q.vx)<0.1)q.vx=0;
    if(Math.abs(q.vy)<0.1)q.vy=0;

    // Flood water drags the queen down to half speed
    const wtx=((q.x+q.w/2)/C.TILE)|0, wty=((q.y+q.h/2)/C.TILE)|0;
    if(Phys.getTile(wtx,wty)===11){
      q.vx*=0.55;q.vy*=0.55;
      if(this.gameFrame%18===0&&(q.vx||q.vy))
        this.particles.emit(q.x+7,q.y+q.h-2,2,'#66aadd',{speed:0.7,up:0.4,life:14,sz:1});
    }

    Phys.moveX(q); Phys.moveY(q);

    // === SWARM COMMAND ===
    // 6-0 select a caste (press again to deselect); 1-5 then take a fraction
    // of the current scope — so 6 then 2 commands half the soldiers.
    const CASTE_KEYS={Digit6:'soldier',Digit7:'forager',Digit8:'guard',Digit9:'nurse',Digit0:'worker'};
    const CASTE_PLURAL={soldier:'SOLDIERS',nurse:'NURSES',forager:'FORAGERS',guard:'GUARDS',worker:'WORKERS'};
    for(let n=1;n<=5;n++){
      if(Input.pressed('Digit'+n)){
        this.swarmSel.div=n;
        const scope=this.swarmSel.caste?'THE '+CASTE_PLURAL[this.swarmSel.caste]:'THE SWARM';
        this.showPopup('SWARM COMMAND: '+(n===1?'ALL OF '+scope:'1/'+n+' OF '+scope));
        Sfx.play('menuMove');
        break;
      }
    }
    for(const code in CASTE_KEYS){
      if(Input.pressed(code)){
        const cs=CASTE_KEYS[code];
        if(this.swarmSel.caste===cs){
          this.swarmSel={caste:null,div:1};
          this.showPopup('SWARM COMMAND: THE WHOLE SWARM');
        } else {
          this.swarmSel={caste:cs,div:1};
          const nAlive=this.drones.filter(d=>d.alive&&!d.committed&&d.caste===cs).length;
          this.showPopup('SWARM COMMAND: ALL '+CASTE_PLURAL[cs]+(nAlive?' ('+nAlive+')':' — NONE ALIVE'));
        }
        Sfx.play('menuMove');
        break;
      }
    }
    // + commits the rallied group: they act on their own until recalled
    if(Input.pressed('Equal')||Input.pressed('NumpadAdd')){
      if(!this.swarm.attached){
        let n=0;
        this.drones.forEach(d=>{
          if(d.alive&&d.station){d.committed=true;d.commitX=this.swarm.x;d.commitY=this.swarm.y;d.station=null;n++}
        });
        if(n>0){
          this.swarm.attached=true;
          this.showPopup('SQUAD COMMITTED — '+n+' ACT ON THEIR OWN');
          this.particles.emit(this.swarm.x,this.swarm.y,12,'#ffaa00',{speed:2,up:1,life:18,sz:2});
          Sfx.play('breed');Bridge.vibrate(20);
        }
      } else this.showPopup('RALLY A GROUP FIRST (ARROWS), THEN +');
    }
    // − recalls every committed squad
    if(Input.pressed('Minus')||Input.pressed('NumpadSubtract')){
      let n=0;
      this.drones.forEach(d=>{if(d.alive&&d.committed){d.committed=false;n++}});
      if(n>0){this.showPopup('ALL SQUADS RECALLED — '+n+' RETURN');Sfx.play('menuSel')}
    }
    let swx=0,swy=0;
    if(Input.swarmLeft())swx=-1;
    if(Input.swarmRight())swx=1;
    if(Input.swarmUp())swy=-1;
    if(Input.swarmDown())swy=1;
    if(swx||swy){
      if(this.swarm.attached){this.swarm.attached=false;this.swarm.x=q.x+7;this.swarm.y=q.y+7;Sfx.play('menuSel')}
      if(swx&&swy){swx*=0.707;swy*=0.707}
      this.swarm.x+=swx*2.4;this.swarm.y+=swy*2.4;
      const swRoom=this.world.rooms[this.world.curKey];
      const swW=(swRoom?swRoom.rw||C.ROOM_W:C.ROOM_W)*C.TILE, swH=(swRoom?swRoom.rh||C.ROOM_H:C.ROOM_H)*C.TILE;
      this.swarm.x=Math.max(8,Math.min(swW-8,this.swarm.x));
      this.swarm.y=Math.max(8,Math.min(swH-8,this.swarm.y));
    } else if(!this.swarm.attached&&Math.hypot(this.swarm.x-(q.x+7),this.swarm.y-(q.y+7))<20){
      this.swarm.attached=true;
      this.showPopup('THE SWARM RETURNS');
      Sfx.play('menuSel');
    }
    // Who answers the rally: the selected scope (caste and/or fraction).
    // Committed drones are out of the pool — they have their own orders.
    const aliveD=this.drones.filter(d=>d.alive&&!d.committed);
    if(this.swarm.attached){
      aliveD.forEach(d=>{d.station=null});
    } else {
      const pool=this.swarmSel.caste?aliveD.filter(d=>d.caste===this.swarmSel.caste):aliveD;
      const K=Math.ceil(pool.length/this.swarmSel.div);
      const chosen=new Set(pool.slice(0,K));
      aliveD.forEach(d=>{d.station=chosen.has(d)?this.swarm:null});
    }

    // A nearby usable corpse claims the Space press (inject beats sting/harvest)
    let nearCorpse=null;
    if(!BreedMenu.active){
      for(const co of this.corpses){
        if(!co.alive||!co.interactable||co.draining||co.breeding)continue;
        if(Math.hypot((q.x+7)-(co.x+8),(q.y+7)-(co.y+8))<30){nearCorpse=co;break}
      }
    }

    // Resources are gathered by FORAGER drones (and the HARVEST stance) — the
    // Queen herself can't collect. Nudge the player if they try.
    const qtx=((q.x+q.w/2)/C.TILE)|0, qty=((q.y+q.h/2)/C.TILE)|0;
    const qTile=Phys.getTile(qtx,qty);
    if(Input.attack() && !nearCorpse && (qTile===4||qTile===9)) {
      this.showPopup('FORAGERS GATHER THIS — NOT THE QUEEN');
    }

    // Hazards
    if(Phys.checkHazards(q)&&q.invincible<=0) {
      const hzDmg=Math.max(1,Math.round(1/DroneStats.queenDef));
      if(this.damageQueen(hzDmg,'hazard',false)){
        q.vx=(Math.random()-0.5)*4;q.vy=(Math.random()-0.5)*4;
        this.screenShake=10;
      }
    }

    // Room transitions
    this.world.checkTransitions(q);

    // Bee-eater bird (open-air rooms)
    Bird.update();

    // First-run tutorial
    Tutorial.update();

    // === STINGER ATTACK ===
    const aliveDrones = this.drones.filter(d=>d.alive).length;
    const aliveCorpses = this.corpses.filter(c=>c.alive&&!c.breeding).length;
    q.desperate = aliveDrones === 0 && aliveCorpses === 0;
    if(q.attackCooldown>0)q.attackCooldown--;
    if(Input.attack()&&!nearCorpse&&q.attackCooldown<=0) {
      q.attacking=true;
      if(q.desperate) {
        q.attackTimer=18;q.attackCooldown=14;
        const fx=q.facing>0?q.x+q.w+4:q.x-6;
        this.particles.emit(fx,q.y+8,8,'#f44',{speed:3,up:0.5,life:12,sz:2});
        this.particles.emit(fx,q.y+10,4,'#fa0',{speed:2,life:8,sz:1});
        Bridge.vibrate(20);Sfx.play('stingBig');
      } else {
        q.attackTimer=12;q.attackCooldown=22;
        this.particles.emit(q.facing>0?q.x+q.w+2:q.x-4,q.y+10,4,'#0cf',{speed:2,life:8,sz:1});
        Bridge.vibrate(10);Sfx.play('sting');
      }
    }
    if(q.attackTimer>0)q.attackTimer--;else q.attacking=false;

    // === DRONE UPDATES ===
    this.drones.forEach(d => d.update(this.enemies, this.corpses));
    this.drones = this.drones.filter(d=>d.alive);

    // (Auto-burrow removed — player controls drone investment via breed menu)

    // Breeding burst
    for(const c of this.corpses) {
      if(c.breeding&&c.breedTimer>240&&c.alive) {
        const spawned=Math.max(0,Math.min(c.dronesInside,C.DRONE_CAP-this.drones.length));
        for(let i=0;i<spawned;i++){
          const nd=new Drone(q,c.casteOut);nd.x=c.x+8+(Math.random()-0.5)*12;nd.y=c.y+8+(Math.random()-0.5)*8;
          this.drones.push(nd);
        }
        if(this.stats)this.stats.bred+=spawned;
        this.particles.emit(c.x+8,c.y+8,15,C.COLORS.honey,{speed:4,up:3,life:25,sz:2});
        this.particles.emit(c.x+8,c.y+8,8,C.COLORS.queenLight,{speed:2,up:1,life:15,sz:1});
        Bridge.vibrate(20); Sfx.play('hatch'); c.alive=false;
        // Surplus past the cap empowers the living swarm instead of vanishing
        const overflow=c.dronesInside-spawned;
        if(overflow>0){
          const buffed=this.applyOverflowBuff(c.casteOut||'worker',overflow);
          if(buffed>0) this.showPopup('SWARM FULL ('+C.DRONE_CAP+') — '+buffed+' SURPLUS EMPOWERED THE HIVE (x'+C.OVERFLOW_BUFF+')');
          else this.showPopup('SWARM FULL ('+C.DRONE_CAP+') — SURPLUS LOST, DRONES ALREADY MAXED');
        }
        if(this.drones.length>=C.DRONE_CAP) this._capReached();
      }
    }

    // === ENEMY INTERACTIONS ===
    const qb = q.getBounds();   // queen bounds are invariant across this loop — compute once
    this.enemies.forEach(e => {
      e.update(); if(!e.alive) return;
      const eb = e.getBounds(); // hoist: reused by every drone + the stinger/contact checks below

      // Drone contact → drone dies + stings
      this.drones.forEach(d => {
        if(!d.alive||d.state!=='attack') return;
        if(Phys.overlap(d.getBounds(),eb)) {
          const casteMul = (Drone.CASTES[d.caste]||{atkMul:1}).atkMul || 1;
          const droneDmg = Math.max(1, Math.round(DroneStats.droneAtk * casteMul * (d.buffMul||1)));
          d.takeDamage(1);
          if(e.hit(droneDmg)){
            e.aggro=true;
            this.particles.emit(d.x,d.y,5,'#0cf',{speed:3,life:12,sz:2});
            Bridge.vibrate(10);Sfx.play('droneHit');
            this.addFloat(e.x+8,e.y,droneDmg,'#fd4');
            if(!e.alive) this._killEnemy(e);
          }
        }
      });

      // Stinger melee (boosted in desperate mode)
      if(q.attacking&&q.attackTimer>6) {
        const atkBounds = q.desperate ? {x:q.facing>0?q.x+q.w-2:q.x-20,y:q.y-2,w:22,h:18} : q.getAttackBounds();
        if(Phys.overlap(atkBounds,eb)) {
          const stingerDmg = q.desperate ? Math.max(4, Math.round(4*DroneStats.queenAtk)) : Math.max(2, Math.round(2*DroneStats.queenAtk));
          if(e.hit(stingerDmg)){
            this.screenShake = q.desperate ? 6 : 4;
            Bridge.vibrate(q.desperate ? 40 : 25);Sfx.play('hitEnemy');
            this.addFloat(e.x+8,e.y-2,stingerDmg,q.desperate?'#f66':'#0ef');
            const col = q.desperate ? '#f44' : '#0ef';
            this.particles.emit(e.x+8,e.y+8, q.desperate?12:8, col,{speed:3,life:15,sz:2});
            if(q.desperate) this.particles.emit(e.x+8,e.y+8,6,'#fa0',{speed:2,up:1,life:10,sz:1});
            if(!e.alive)this._killEnemy(e);
          }
        }
      }

      // Contact damage
      if(q.invincible<=0&&Phys.overlap(qb,eb)) {
        const qDmg=Math.max(1,Math.round(e.damage/DroneStats.queenDef));
        if(this.damageQueen(qDmg,e.type,e.elite)){
          q.vx=(q.x<e.x)?-C.KNOCKBACK:C.KNOCKBACK;
          q.vy=(q.y<e.y)?-C.KNOCKBACK:C.KNOCKBACK;
        }
      }
    });

    // Update entities
    this.corpses.forEach(c=>c.update());this.corpses=this.corpses.filter(c=>c.alive);
    this.pickups.forEach(p=>p.update());this.pickups=this.pickups.filter(p=>p.alive);

    // Corpse seeding (Space on a corpse — opens breed menu)
    // Only WORKERS can be spent — specialists are a permanent investment
    if(!BreedMenu.active && nearCorpse && Input.attack()) {
      const workerCount = this.drones.filter(d=>d.alive&&d.state==='orbit'&&d.caste==='worker').length;
      if(workerCount > 0) {
        BreedMenu.open(nearCorpse, workerCount, false);
        Bridge.vibrate(10);
      } else if(q.hp > 1) {
        if(this.drones.some(d=>d.alive))this.showPopup('SPECIALISTS CANNOT BE SPENT — EMERGENCY INJECT');
        BreedMenu.open(nearCorpse, q.hp - 1, true);
        Bridge.vibrate(15);
      } else {
        this.showPopup('NO WORKERS TO SPEND');
      }
    }

    // Consume drone (X/Z) — pick which caste to spend. Soldiers refuse.
    if(Input.consume()&&this.drones.length>0&&!BreedMenu.active&&!ConsumeMenu.active) {
      const EAT=['worker','nurse','forager','guard'];
      const avail=EAT.filter(ck=>this.drones.some(d=>d.alive&&d.state==='orbit'&&d.caste===ck));
      if(!avail.length){
        if(this.drones.some(d=>d.alive&&d.state==='orbit'))this.showPopup('SOLDIERS REFUSE TO BE EATEN');
      } else if(avail.length===1){
        this.consumeDrone(avail[0]);           // only one option — skip the menu
      } else {
        ConsumeMenu.open(avail);               // let the player choose the caste
      }
    }

    // Auto-heal at 30+ drones (never revives a queen already at 0 this frame)
    const alive=this.drones.filter(d=>d.alive).length;
    if(alive>=30&&this.gameFrame%120===0&&q.hp>0&&q.hp<q.maxHp) {
      q.hp++;this.particles.emit(q.x+7,q.y+7,3,'#0cf',{speed:1,up:2,life:10,sz:1});
    }

    // Nurses tend the queen — more nurses, faster healing
    const nurses=this.drones.filter(d=>d.alive&&d.caste==='nurse').length;
    if(nurses>0&&q.hp>0&&q.hp<q.maxHp&&this.gameFrame%Math.max(180,720-nurses*60)===0){
      q.hp++;
      this.addFloat(q.x+7,q.y-4,'+1','#4f8');
      this.particles.emit(q.x+7,q.y+7,5,'#44ff88',{speed:1.5,up:1.5,life:14,sz:1});
    }

    // Royal jelly → drone regeneration (V key, one drone per drop)
    if(Input.regenDrone()&&!BreedMenu.active&&this.royalJelly>0&&this.drones.length<C.DRONE_CAP) {
      this.royalJelly--;
      const nd=new Drone(q);
      // Spawn near the queen with a small offset so it appears as a fresh hatch
      nd.x=q.x+7+(Math.random()-0.5)*8; nd.y=q.y+7+(Math.random()-0.5)*8;
      this.drones.push(nd);
      this.particles.emit(q.x+7,q.y+7,12,'#bb66ff',{speed:3,up:2,life:22,sz:2});
      this.particles.emit(nd.x,nd.y,6,'#eebb33',{speed:2,up:1,life:18,sz:2});
      this.showPopup('+1 DRONE  '+(this.royalJelly>0?'\ud83d\udc8e'+this.royalJelly+' LEFT':'(NO JELLY LEFT)'));
      Bridge.vibrate(12);Sfx.play('hatch');
      if(this.stats)this.stats.bred++;
    } else if(Input.regenDrone()&&!BreedMenu.active&&this.royalJelly>0&&this.drones.length>=C.DRONE_CAP) {
      // At the cap the jelly still isn't wasted — it doubles a living worker
      const buffed=this.applyOverflowBuff('worker',1);
      if(buffed>0){
        this.royalJelly--;
        this.showPopup('SWARM FULL ('+C.DRONE_CAP+') — DRONE EMPOWERED (x'+C.OVERFLOW_BUFF+')');
        Bridge.vibrate(12);Sfx.play('hatch');
      } else {
        this.showPopup('SWARM FULL — EVERY DRONE ALREADY MAXED');
      }
      this._capReached();
    } else if(Input.regenDrone()&&!BreedMenu.active&&this.royalJelly<=0) {
      this.showPopup('NO ROYAL JELLY');
    }

    // Pheromone stance (Tab): DEFEND → HUNT → HARVEST
    if(Input.pressed('Tab')&&!BreedMenu.active){
      const order=['defend','hunt','harvest'];
      this.stance=order[(order.indexOf(this.stance)+1)%3];
      const st=STANCES[this.stance];
      this.showPopup('PHEROMONE: '+st.label+' — '+st.desc);
      this.particles.emit(q.x+7,q.y+7,10,'#ffaa00',{speed:2,up:1,life:15,sz:1});
      Sfx.play('menuSel');Bridge.vibrate(15);
    }

    // Jelly Shell (C): 3 royal jelly buys a shell that absorbs the next 2 hits
    if(Input.pressed('KeyC')&&!BreedMenu.active) {
      if(q.shield>0) this.showPopup('SHELL ALREADY ACTIVE ('+q.shield+' HITS)');
      else if(this.royalJelly>=3){
        this.royalJelly-=3;q.shield=2;
        this.particles.emit(q.x+7,q.y+7,16,'#bb66ff',{speed:3,up:1,life:22,sz:2});
        this.particles.emit(q.x+7,q.y+7,8,'#ddaaff',{speed:2,up:2,life:16,sz:1});
        this.showPopup('JELLY SHELL — ABSORBS 2 HITS  (-3 💎)');
        Sfx.play('shield');Bridge.vibrate(20);
      }
      else this.showPopup('NEED 3 ROYAL JELLY FOR SHELL');
    }

    // Cap drones
    while(this.drones.length>C.DRONE_CAP) {
      const idx=this.drones.findIndex(d=>d.alive&&d.state==='orbit');
      if(idx>=0){this.drones[idx].alive=false;this.drones.splice(idx,1)}else break;
    }

    // (Wave system removed — static enemies per room)

    // Invincibility
    if(q.invincible>0)q.invincible--;

    // Animation
    q.frame++;

    // Particles
    if(this.gameFrame%6===0)this.particles.emit(q.x+5+Math.random()*4,q.y+q.h,1,'#0af',{speed:0.5,up:-0.5,life:8,sz:1});
    this.particles.update();

    // HUD
    this._updateHUD();

    // Death — the run ends (Worker difficulty: the colony endures)
    if(q.hp<=0) {
      this.particles.emit(q.x+7,q.y+7,30,'#ff4444',{speed:5,life:40,sz:3});
      Bridge.vibrate(200);Sfx.play('death');
      if(Difficulty.get().respawn){
        this.honey=Math.floor(this.honey/2);
        for(let i=0;i<5&&this.drones.length>0;i++)this.drones.pop();
        q.hp=q.maxHp;q.vx=0;q.vy=0;q.invincible=90;q.shield=0;q.attacking=false;
        this.corpses=[];this.pickups=[];
        q.x=10*C.TILE;q.y=16*C.TILE;
        this.world.loadRoom('0,0');this.screenShake=15;
        this.showPopup('THE COLONY ENDURES — DRONES AND HONEY LOST');
        this._saveGame();
        return;
      }
      this._gameOver();
      return;
    }

    // Music: start once audio unlocks, ramp tension with threat level
    if(this.gameFrame%30===0) {
      if(!Music.playing) Music.start();
      const en=this.enemies.filter(e=>e.alive);
      const ag=en.filter(e=>e.aggro).length;
      Music.setIntensity(en.length*0.06 + ag*0.2 + (q.hp<=2?0.35:0) + (en.some(e=>e.isBoss)?0.6:0));
    }

    // New threat on screen? Zoom in and introduce it. (Skipped if the player
    // turned cutaways off by skipping a cinematic.)
    // Wait for the room fade-in to finish (transAlpha back to 0) — else the intro
    // freezes updateTransition mid-fade and the whole zoom renders dark.
    if(this.gameFrame%10===0&&!this.world.transitioning&&this.world.transAlpha<=0&&!Bestiary.introsOff){
      for(const e of this.enemies){
        if(!e.alive)continue;
        const t=e.isBoss?'hornetQueen':e.type;
        if(Bestiary.seen[t]||!Bestiary.INFO[t])continue;
        if(e.x+e.w>this.camX&&e.x<this.camX+C.VIEW_W&&e.y+e.h>this.camY&&e.y<this.camY+C.VIEW_H){
          this.startIntro(e.x,e.y,e.w,e.h,t);
          break;
        }
      }
    }

    // Autosave every ~5 seconds
    if(this.gameFrame%300===0) this._saveGame();

    if(this.screenShake>0)this.screenShake--;
    if(this.popupTimer>0)this.popupTimer--;
    Input.flush();
  },

  _saveGame() {
    const q=this.queen, ds=DroneStats;
    Bridge.save({v:1,
      hp:q.hp, maxHp:q.maxHp, x:q.x, y:q.y, shield:q.shield||0,
      honey:this.honey, maxHoney:this.maxHoney, royalJelly:this.royalJelly,
      level:this.level, xp:this.xp, xpNext:this.xpNext,
      drones:(()=>{const t={};this.drones.filter(d=>d.alive).forEach(d=>{t[d.caste||'worker']=(t[d.caste||'worker']||0)+1});return t})(),
      room:this.world.curKey, visited:[...(q.visited||['0,0'])],
      run:this.stats, bossDefeated:!!this.bossDefeated, diff:Difficulty.mode, stance:this.stance, swarmSel:this.swarmSel||{caste:null,div:1}, cleared:this.cleared||{},
      stats:{droneHp:ds.droneHp,droneAtk:ds.droneAtk,droneDef:ds.droneDef,droneSpd:ds.droneSpd,queenAtk:ds.queenAtk,queenDef:ds.queenDef,count:ds.count}
    });
  },

  addFloat(x,y,txt,col) {
    (this.floats||(this.floats=[])).push({x,y,txt:String(txt),col,life:38,vy:-0.7});
  },

  // Play a one-time explainer cinematic keyed on a localStorage flag. Honours the
  // cutaways-off setting; retries later if a cinematic is already on screen.
  _playOnce(flagKey, renderFn) {
    let seen=false; try{ seen=!!localStorage.getItem(flagKey) }catch(e){}
    if(seen) return false;
    if(Bestiary.introsOff){ try{ localStorage.setItem(flagKey,'1') }catch(e){}; return false; }
    if(Cinematic.active) return false;   // busy — leave the flag unset and retry next time
    try{ localStorage.setItem(flagKey,'1') }catch(e){}
    Cinematic.play([{dur:Cinematic.DUR, render:renderFn}]);
    return true;
  },
  _capReached() { this._playOnce('hive_queen_cap_seen', (c,t)=>Cinematic.drawCapCard(c,t)); },

  // Eat one orbit drone of the given caste: heal 1 HP, or +1 max HP at full.
  consumeDrone(caste) {
    const q=this.queen;
    const idx=this.drones.findIndex(d=>d.alive&&d.state==='orbit'&&d.caste===caste&&caste!=='soldier');
    if(idx<0) return false;
    const d=this.drones[idx];
    this.particles.emit(d.x,d.y,4,'#0af',{speed:2,up:1,life:12,sz:2});
    this.particles.emit(q.x+7,q.y+7,6,'#0cf',{speed:1,up:2,life:15,sz:2});
    d.alive=false; this.drones.splice(idx,1);
    if(q.hp<q.maxHp){ q.hp++; this.particles.emit(q.x+7,q.y+7,4,'#0f8',{speed:2,up:2,life:15,sz:2}); this.addFloat(q.x+7,q.y-4,'+1','#4f8'); }
    else { q.maxHp++; q.hp++; this.particles.emit(q.x+7,q.y+7,8,'#0ff',{speed:3,up:3,life:20,sz:2}); this.addFloat(q.x+7,q.y-4,'+1 MAX','#0ff'); }
    Bridge.vibrate(15); Sfx.play('consume');
    Tutorial.consumed=true;
    this._playOnce('hive_queen_consume_seen', (c,t)=>Cinematic.drawConsumeCard(c,t));
    return true;
  },

  // Drones bred past the cap can't hatch, so their vigour pours into the living
  // swarm instead: each surplus drone doubles a living drone of the same caste
  // (least-buffed first, up to OVERFLOW_BUFF_MAX). Temporary — the buff lives on
  // the drone object, is never saved, and dies when that drone dies.
  applyOverflowBuff(caste, n) {
    if(n<=0) return 0;
    const eligible = d => d.alive && (d.buffMul||1) < C.OVERFLOW_BUFF_MAX;
    let pool = this.drones.filter(d => eligible(d) && d.caste===caste);
    if(!pool.length) pool = this.drones.filter(eligible);  // fall back to any living drone
    if(!pool.length) return 0;
    let applied=0;
    for(let i=0;i<n;i++){
      pool.sort((a,b)=>(a.buffMul||1)-(b.buffMul||1));
      const d=pool[0];
      d.buffMul=(d.buffMul||1)*C.OVERFLOW_BUFF;
      d.hp=Math.max(1,Math.round(d.hp*C.OVERFLOW_BUFF));
      this.particles.emit(d.x,d.y,6,'#ffdd44',{speed:2,up:1,life:16,sz:2});
      applied++;
      if((d.buffMul||1)>=C.OVERFLOW_BUFF_MAX){ pool.shift(); if(!pool.length) break }
    }
    return applied;
  },

  // All queen damage funnels through here so the Jelly Shell covers every source.
  // Returns true if damage landed, false if blocked (shield or i-frames).
  damageQueen(dmg, source, elite) {
    const q=this.queen;
    if(q.invincible>0) return false;
    if(q.shield>0){
      q.shield--;q.invincible=30;
      this.particles.emit(q.x+7,q.y+7,12,'#bb66ff',{speed:3,life:18,sz:2});
      this.showPopup(q.shield>0?'JELLY SHELL HOLDS ('+q.shield+' LEFT)':'JELLY SHELL SHATTERED!');
      Sfx.play('shieldPop');Bridge.vibrate(30);
      return false;
    }
    q.hp-=dmg;q.invincible=C.INVINCIBLE_TIME;
    this.lastHit=source;this.lastHitElite=!!elite;
    this.hitStop=3;this.addFloat(q.x+7,q.y-4,'-'+dmg,'#f44');
    this.screenShake=8;Bridge.vibrate(80);Sfx.play('hurt');
    this.particles.emit(q.x+7,q.y+7,8,'#ff4444',{speed:3,life:15,sz:2});
    return true;
  },

  _recapHTML() {
    const s=this.stats||{kills:0,bred:0,honey:0,jelly:0,frames:0};
    const mins=(s.frames/3600)|0, secs=((s.frames/60)|0)%60;
    return 'INVADERS SLAIN &mdash; '+s.kills+'<br>'+
      'DRONES BRED &mdash; '+s.bred+'<br>'+
      'HONEY GATHERED &mdash; '+s.honey+'<br>'+
      'ROYAL JELLY GATHERED &mdash; '+s.jelly+'<br>'+
      'ROOMS EXPLORED &mdash; '+(this.queen.visited?this.queen.visited.size:1)+'<br>'+
      'LEVEL REACHED &mdash; '+this.level+'<br>'+
      'TIME SURVIVED &mdash; '+mins+':'+String(secs).padStart(2,'0');
  },

  // Live stat screen (roadmap 4.3) — current multipliers, swarm, stores, run totals
  _statsHTML() {
    const ds=DroneStats, pct=v=>Math.round(v*100)+'%';
    const row=(a,b)=>'<div class="ht-row"><span>'+a+'</span><span class="k">'+b+'</span></div>';
    const alive=this.drones.filter(d=>d.alive);
    const by={worker:0,soldier:0,nurse:0,forager:0,guard:0};
    alive.forEach(d=>{ if(by[d.caste]!==undefined) by[d.caste]++; });
    const s=this.stats||{kills:0,bred:0,honey:0,jelly:0,frames:0};
    const mins=(s.frames/3600)|0, secs=((s.frames/60)|0)%60;
    return '<div class="ht-section">STAT MULTIPLIERS</div><div class="ht-grid">'+
      row('Drone HP',pct(ds.droneHp))+row('Queen ATK',pct(ds.queenAtk))+
      row('Drone ATK',pct(ds.droneAtk))+row('Queen DEF',pct(ds.queenDef))+
      row('Drone DEF',pct(ds.droneDef))+row('Yield',pct(ds.count))+
      row('Drone SPD',pct(ds.droneSpd))+row('Level',this.level)+
      '</div><div class="ht-section">SWARM &amp; STORES</div><div class="ht-grid">'+
      row('Drones',alive.length+' / '+C.DRONE_CAP)+row('Honey',this.honey|0)+
      row('Workers',by.worker)+row('Royal jelly',this.royalJelly)+
      row('Soldiers',by.soldier)+row('Nurses',by.nurse)+
      row('Foragers',by.forager)+row('Guards',by.guard)+
      '</div><div class="ht-section">THIS RUN</div><div class="ht-grid">'+
      row('Invaders slain',s.kills)+row('Drones bred',s.bred)+
      row('Honey gathered',s.honey)+row('Jelly gathered',s.jelly)+
      row('Rooms explored',this.queen.visited?this.queen.visited.size:1)+
      row('Time survived',mins+':'+String(secs).padStart(2,'0'))+
      '</div>';
  },

  _gameOver() {
    this.running=false;
    Music.stop();
    Bridge.clear();  // a fallen colony cannot be continued
    const names={hornet:'A GIANT HORNET',wasp:'A YELLOW JACKET WASP',mite:'A VARROA MITE',moth:'A WAX MOTH',beetle:'A SMALL HIVE BEETLE',ant:'A RAIDER ANT',robber:'A ROBBER BEE',hornetQueen:'THE HORNET QUEEN',bird:'A BEE-EATER BIRD',zombiefly:'A ZOMBIE FLY',zombie:'A ZOMBIFIED DRONE',hazard:'THE HIVE ITSELF'};
    const room=this.world.rooms[this.world.curKey];
    let killer=names[this.lastHit]||'AN UNKNOWN THREAT';
    if(this.lastHitElite)killer='AN ELITE '+killer.replace(/^(A|AN|THE) /,'');
    document.getElementById('deathCause').textContent='SLAIN BY '+killer+' IN '+(room&&room.name?room.name.toUpperCase():'THE HIVE');
    const lp=Lineage.runPoints(false);
    Lineage.award(lp);
    document.getElementById('goStats').innerHTML=this._recapHTML()+
      '<br><span style="color:#cc66ff">✦ ROYAL LINEAGE +'+lp+' ('+Lineage.data.points+' total)</span>';
    openGo();
  },

  _victory() {
    this.running=false;
    Music.stop();
    this.bossDefeated=true;
    this._saveGame();  // victory is worth keeping
    Sfx.play('fanfare');
    const lp=Lineage.runPoints(true);
    Lineage.award(lp);
    document.getElementById('vicStats').innerHTML=this._recapHTML()+
      '<br><span style="color:#cc66ff">✦ ROYAL LINEAGE +'+lp+' ('+Lineage.data.points+' total)</span>';
    openVic();
  },

  startIntro(x,y,w,h,type) {
    Bestiary.mark(type);
    this.intro={x,y,w:w||16,h:h||16,type,t:0,camX0:this.camX,camY0:this.camY};
    Sfx.play('discover');
    Bridge.vibrate(30);
  },

  // Record a roster enemy as permanently gone from its room (this run)
  markEnemyGone(e) {
    if(e.roomKey==null||e.defIdx==null)return;
    this.cleared=this.cleared||{};
    const list=this.cleared[e.roomKey]=this.cleared[e.roomKey]||[];
    if(list.indexOf(e.defIdx)<0)list.push(e.defIdx);
  },

  _killEnemy(e) {
    Sfx.play('enemyDie');
    this.markEnemyGone(e);
    if(this.stats)this.stats.kills++;
    this.hitStop=Math.max(this.hitStop||0,2);
    this.screenShake=Math.max(this.screenShake,3);
    if(e.isBoss){
      // Guaranteed royal spoils, a big corpse, and the crown
      this.corpses.push(new Corpse(e.x+8,e.y+8,e.type,true));
      ['royal_jelly','royal_jelly','royal_jelly','honey','honey','heart'].forEach((item,i)=>{
        this.pickups.push(new Pickup(e.x+4+(i%3)*10,e.y+8+((i/3)|0)*10,item));
      });
      this.particles.emit(e.x+16,e.y+16,40,'#ffcc22',{speed:5,up:2,life:40,sz:3});
      this.addXP(e.xpValue);
      this.hitStop=8;this.screenShake=12;
      this._victory();
      return;
    }
    if(!e.noCorpse)this.corpses.push(new Corpse(e.x,e.y,e.type,e.elite));
    this.particles.emit(e.x+8,e.y+8,15,C.COLORS.honey,{speed:4,life:25,sz:2,up:2});
    // A robber killed mid-heist drops the stolen honey — guaranteed
    if(e.carrying){
      this.pickups.push(new Pickup(e.x+2,e.y,'honey'));
      this.pickups.push(new Pickup(e.x+10,e.y+4,'honey'));
      this.showPopup('HONEY RECOVERED!');
    }
    // Loot
    const loot = e.loot||['honey'];
    loot.forEach((item,i) => {
      if(Math.random()<0.6) this.pickups.push(new Pickup(e.x+4+i*6,e.y,item));
    });
    if(Math.random()<0.1)this.pickups.push(new Pickup(e.x+8,e.y,'heart'));
    // Rare genetic material — elites are far more likely to carry it
    if(Math.random()<(e.elite?0.25:0.05))this.pickups.push(new Pickup(e.x+8,e.y+2,'genetic'));
    // XP
    this.addXP(e.xpValue);

  },

  _updateHUD() {
    const q=this.queen;
    // cache DOM refs + last-written strings; only touch the DOM when they change
    const H=this._hud||(this._hud={
      health:document.getElementById('healthDisplay'),
      wave:document.getElementById('waveBar'),
      popup:document.getElementById('lootPopup'),
      lastHealth:'', lastWave:'', lastPopup:''
    });
    // single pass over drones for the counts the HUD needs
    let aliveDrones=0, committed=0;
    for(const d of this.drones){ if(d.alive){ aliveDrones++; if(d.committed) committed++; } }

    let hearts='';
    for(let i=0;i<q.maxHp;i++)hearts+=i<q.hp?'♥':'♡';
    hearts+=`  Lv${this.level}  🐝${aliveDrones}`;
    hearts+=`  🍯${this.honey|0}`;
    if(this.royalJelly>0)hearts+=`  💎${this.royalJelly}`;
    if(hearts!==H.lastHealth){ H.health.textContent=hearts; H.lastHealth=hearts; }

    const ds=DroneStats;
    const statText='D:'+Math.round(ds.droneAtk*100)+'/'+Math.round(ds.droneDef*100)+'% Q:'+Math.round(ds.queenAtk*100)+'/'+Math.round(ds.queenDef*100)+'% ✦'+Math.round(ds.count*100)+'%';
    let aliveEn=0; for(const e of Game.enemies) if(e.alive) aliveEn++;
    const waveText=aliveEn>0?aliveEn+' INVADERS REMAIN':'ROOM CLEAR';
    let selBit='';
    if(this.swarmSel){
      if(this.swarmSel.caste)selBit+=' · '+({soldier:'SOLDIERS',nurse:'NURSES',forager:'FORAGERS',guard:'GUARDS',worker:'WORKERS'})[this.swarmSel.caste];
      if(this.swarmSel.div>1)selBit+=(this.swarmSel.caste?' ':' · ')+'1/'+this.swarmSel.div;
    }
    const stLabel=(STANCES[this.stance]||STANCES.defend).label+selBit+(this.swarm&&!this.swarm.attached?' · RALLY':'')+(committed?' · ⚑'+committed:'');
    const waveStr='['+stLabel+']  DRONES: '+statText+'  '+waveText;
    if(H.wave.style.display!=='block')H.wave.style.display='block';
    if(waveStr!==H.lastWave){ H.wave.textContent=waveStr; H.lastWave=waveStr; }

    // Popup
    if(this.popupTimer>0){
      if(H.popup.style.display!=='block')H.popup.style.display='block';
      if(this.popupText!==H.lastPopup){ H.popup.textContent=this.popupText; H.lastPopup=this.popupText; }
      H.popup.style.opacity=this.popupTimer>15?'1':(this.popupTimer/15);
    } else if(H.popup.style.display!=='none') H.popup.style.display='none';
  },

  draw() {
    const c=ctx;
    const q=this.queen;
    c.setTransform(2,0,0,2,0,0);  // all drawing stays in 352x240 logical units
    c.fillStyle=C.COLORS.bg;c.fillRect(0,0,C.VIEW_W,C.VIEW_H);
    c.save();
    if(this.screenShake>0)c.translate((Math.random()-0.5)*this.screenShake,(Math.random()-0.5)*this.screenShake);

    // Camera transform (introZoom > 1 during first-encounter cinematics)
    c.save();
    if(this.introZoom&&this.introZoom!==1)c.scale(this.introZoom,this.introZoom);
    c.translate(-this.camX, -this.camY);

    // Themed honeycomb background
    Spr.drawBg(c, this.world.curKey, this.gameFrame, this.camX, this.camY);

    // Tiles (only visible ones)
    const room=this.world.rooms[this.world.curKey];
    const rk=this.world.curKey;
    const rW=room?room.rw||C.ROOM_W:C.ROOM_W, rH=room?room.rh||C.ROOM_H:C.ROOM_H;
    const tx0=Math.max(0,(this.camX/C.TILE)|0), tx1=Math.min(rW-1,((this.camX+C.VIEW_W)/C.TILE)|0);
    const ty0=Math.max(0,(this.camY/C.TILE)|0), ty1=Math.min(rH-1,((this.camY+C.VIEW_H)/C.TILE)|0);
    if(room)for(let y=ty0;y<=ty1;y++)for(let x=tx0;x<=tx1;x++)if(room.tiles[y][x]!==0)Spr.tile(c,x,y,room.tiles[y][x],rk,this.gameFrame);

    // Bird shadow under everything
    Bird.drawShadow(c);

    // Corpses, pickups
    this.corpses.forEach(co=>co.draw(c));
    // Show interact prompt near corpses
    if(!BreedMenu.active) {
      this.corpses.forEach(co => {
        if(!co.alive||!co.interactable||co.draining||co.breeding) return;
        const cdist = Math.hypot((q.x+7)-(co.x+8),(q.y+7)-(co.y+8));
        if(cdist < 30) {
          const bp=Math.sin(this.gameFrame*0.1)*0.3+0.7;
          c.globalAlpha=bp*0.8;
          c.fillStyle='#ddaa00';c.font='bold 7px monospace';c.textAlign='center';
          c.fillText('[SPACE]',co.x+8,co.y-2);
          c.globalAlpha=1;c.textAlign='left';
        }
      });
    }
    this.pickups.forEach(pk=>pk.draw(c));

    // Enemies
    this.enemies.forEach(e=>e.draw(c));

    // Drones
    this.drones.forEach(d=>Spr.drone(c,d));

    // Queen
    if(q.invincible<=0||q.invincible%4<2) Spr.queen(c,q,this.gameFrame);
    // Jelly Shell bubble
    if(q.shield>0){
      const sp=Math.sin(this.gameFrame*0.15)*0.08+0.28;
      c.save();c.globalAlpha=sp;
      c.strokeStyle='#cc88ff';c.lineWidth=1.5;
      c.beginPath();c.arc(q.x+7,q.y+8,13+Math.sin(this.gameFrame*0.1),0,Math.PI*2);c.stroke();
      c.globalAlpha=sp*0.5;c.fillStyle='#bb66ff';
      c.beginPath();c.arc(q.x+7,q.y+8,13,0,Math.PI*2);c.fill();
      c.restore();
    }
    // Desperate mode aura
    if(q.desperate) {
      const dp=Math.sin(this.gameFrame*0.12)*0.15+0.2;
      c.globalAlpha=dp;c.fillStyle='#f44';
      c.beginPath();c.arc(q.x+7,q.y+7,12,0,Math.PI*2);c.fill();c.globalAlpha=1;
    }

    // Attack flash (red+bigger when desperate)
    if(q.attacking&&q.attackTimer>6){
      if(q.desperate) {
        const atk={x:q.facing>0?q.x+q.w-2:q.x-20,y:q.y-2,w:22,h:18};
        c.globalAlpha=0.4;c.fillStyle='#f44';
        c.beginPath();c.arc(atk.x+atk.w/2,atk.y+atk.h/2,10,0,Math.PI*2);c.fill();
        c.globalAlpha=0.2;c.fillStyle='#fa0';
        c.beginPath();c.arc(atk.x+atk.w/2,atk.y+atk.h/2,13,0,Math.PI*2);c.fill();
        c.globalAlpha=1;
      } else {
        const atk=q.getAttackBounds();
        c.globalAlpha=0.35;c.fillStyle='#0cf';
        c.beginPath();c.arc(atk.x+atk.w/2,atk.y+atk.h/2,7,0,Math.PI*2);c.fill();
        c.globalAlpha=0.15;c.fillStyle='#0ff';
        c.beginPath();c.arc(atk.x+atk.w/2,atk.y+atk.h/2,9,0,Math.PI*2);c.fill();
        c.globalAlpha=1;
      }
    }

    // Swarm rally marker
    if(this.swarm&&!this.swarm.attached){
      const sp=Math.sin(this.gameFrame*0.12)*0.25+0.55;
      c.save();c.globalAlpha=sp;
      c.strokeStyle='#ffaa00';c.lineWidth=1;
      c.beginPath();c.arc(this.swarm.x,this.swarm.y,10+Math.sin(this.gameFrame*0.08)*2,0,Math.PI*2);c.stroke();
      c.fillStyle='#ffcc44';
      c.fillRect(this.swarm.x-1.5,this.swarm.y-5,3,10);
      c.fillRect(this.swarm.x-5,this.swarm.y-1.5,10,3);
      c.restore();
    }

    Bird.drawBird(c);
    this.particles.draw(c);

    // Floating combat text (world space)
    if(this.floats&&this.floats.length){
      c.font='bold 7px monospace';c.textAlign='center';
      this.floats.forEach(f=>{
        c.globalAlpha=f.life<12?f.life/12:1;
        c.fillStyle='#000';c.fillText(f.txt,(f.x|0)+1,(f.y|0)+1);
        c.fillStyle=f.col;c.fillText(f.txt,f.x|0,f.y|0);
      });
      c.globalAlpha=1;
    }

    c.restore(); // end camera transform

    // Darkness (Abandoned Comb) — visibility shrinks to a halo around the queen
    if(room&&room.dark){
      const dqx=q.x+7-this.camX, dqy=q.y+8-this.camY;
      const dg=c.createRadialGradient(dqx,dqy,28,dqx,dqy,95);
      dg.addColorStop(0,'rgba(0,0,0,0)');
      dg.addColorStop(0.6,'rgba(0,0,0,0.55)');
      dg.addColorStop(1,'rgba(0,0,0,0.93)');
      c.fillStyle=dg;c.fillRect(0,0,C.VIEW_W,C.VIEW_H);
    }

    // Vignette
    const vig=c.createRadialGradient(C.VIEW_W/2,C.VIEW_H/2,C.VIEW_W*0.35,C.VIEW_W/2,C.VIEW_H/2,C.VIEW_W*0.7);
    vig.addColorStop(0,'rgba(0,0,0,0)');vig.addColorStop(1,'rgba(0,0,0,0.5)');
    c.fillStyle=vig;c.fillRect(0,0,C.VIEW_W,C.VIEW_H);

    // Boss HP bar (screen space)
    const boss=this.enemies.find(e=>e.alive&&e.isBoss);
    if(boss){
      const bw=180,bx=(C.VIEW_W-bw)/2,by=8;
      c.fillStyle='rgba(0,0,0,0.65)';c.fillRect(bx-3,by-3,bw+6,12);
      c.fillStyle='#441111';c.fillRect(bx,by,bw,6);
      c.fillStyle=boss.phase()===3?'#ff3322':'#ee8811';
      c.fillRect(bx,by,Math.max(0,bw*boss.hp/boss.maxHp),6);
      c.strokeStyle='#886622';c.lineWidth=1;c.strokeRect(bx-0.5,by-0.5,bw+1,7);
      c.font='bold 7px monospace';c.textAlign='center';
      c.fillStyle=boss.phase()===3?'#ff6655':'#ffcc88';
      c.fillText(boss.phase()===3?'HORNET QUEEN — ENRAGED':'HORNET QUEEN',C.VIEW_W/2,by+16);
    }

    // Tutorial banner
    Tutorial.draw(c);

    // First-encounter panel
    if(this.intro){
      const info=Bestiary.INFO[this.intro.type];
      const a=Math.min(1,this.intro.t/20);
      c.save();c.globalAlpha=a;
      const pw=280, ph=64, px=(C.VIEW_W-pw)/2, py=C.VIEW_H-ph-14;
      c.fillStyle='rgba(8,5,2,0.92)';c.fillRect(px,py,pw,ph);
      c.strokeStyle='#aa3322';c.lineWidth=1;c.strokeRect(px,py,pw,ph);
      c.strokeStyle='rgba(255,80,50,0.25)';c.strokeRect(px+2,py+2,pw-4,ph-4);
      c.textAlign='center';
      c.font='bold 10px monospace';
      c.fillStyle='#ff6644';
      c.fillText('⚠ NEW THREAT: '+info.name,C.VIEW_W/2,py+14);
      // word-wrap the threat text
      c.font='7px monospace';c.fillStyle='#ccaa77';
      const words=info.desc.split(' ');let line='',ly=py+27;
      for(const w of words){
        const test=line?line+' '+w:w;
        if(test.length>44){c.fillText(line,C.VIEW_W/2,ly);ly+=9;line=w}
        else line=test;
      }
      if(line)c.fillText(line,C.VIEW_W/2,ly);
      if(this.intro.t>45){
        const pu=Math.sin(this.intro.t*0.1)*0.3+0.6;
        c.fillStyle='rgba(221,170,0,'+pu+')';c.font='7px monospace';
        c.fillText('SPACE — CONTINUE',C.VIEW_W/2,py+ph-7);
      }
      c.restore();
    }
    c.restore();

    // Breed menu overlay
    BreedMenu.draw(c, this.gameFrame);
    ConsumeMenu.draw(c);

    // Transition fade (never dim an active first-encounter zoom)
    if(this.world.transAlpha>0&&!this.intro){c.fillStyle=`rgba(0,0,0,${this.world.transAlpha})`;c.fillRect(0,0,C.VIEW_W,C.VIEW_H)}

    // XP bar
    const xpW=80,xpH=3,xpX=10,xpY=20;
    c.fillStyle='rgba(0,0,0,0.5)';c.fillRect(xpX,xpY,xpW,xpH);
    c.fillStyle=C.COLORS.queen;c.fillRect(xpX,xpY,xpW*(this.xpNext>0?this.xp/this.xpNext:0),xpH);

    // Minimap
    this._drawMinimap();

    // Cinematic cards — drawn last so they sit above the HUD
    if(Cinematic.active) Cinematic.draw(c);
  },

  _drawMinimap() {
    const mc=mmCtx;
    mc.fillStyle='rgba(15,12,4,0.85)';mc.fillRect(0,0,100,80);
    mc.strokeStyle='#2a2010';mc.strokeRect(0,0,100,80);
    // Compute bounds across all rooms (handles negative coords + wider layout)
    const roomList=Object.keys(this.world.rooms);
    let minX=0,minY=0,maxX=0,maxY=0;
    roomList.forEach(k=>{const [rx,ry]=k.split(',').map(Number);
      if(rx<minX)minX=rx;if(ry<minY)minY=ry;if(rx>maxX)maxX=rx;if(ry>maxY)maxY=ry});
    const cols=maxX-minX+1, rows=maxY-minY+1;
    // Fit cells: dynamic size with 1px gap, leave 4px margins on each side
    const availW=92, availH=72;
    const rs=Math.max(6, Math.min(18, Math.floor(Math.min(availW/cols, availH/rows))-1));
    const gap=1;
    const totalW=cols*(rs+gap)-gap, totalH=rows*(rs+gap)-gap;
    const offX=Math.floor((100-totalW)/2), offY=Math.floor((80-totalH)/2);
    // Throttled scan of the current room's resource tiles (avoid a full-room
    // scan every frame — resources change slowly)
    if(this._miniResKey!==this.world.curKey || this.gameFrame%20===0){
      const cr=this.world.rooms[this.world.curKey], res=[];
      if(cr){ const rW=cr.rw||C.ROOM_W, rH=cr.rh||C.ROOM_H;
        for(let ty=0;ty<rH;ty++)for(let tx=0;tx<rW;tx++){ const t=cr.tiles[ty][tx]; if(t===4||t===9) res.push([tx,ty,t]); } }
      this._miniRes=res; this._miniResKey=this.world.curKey;
    }
    roomList.forEach(k=>{
      const [rx,ry]=k.split(',').map(Number);
      const mx=offX+(rx-minX)*(rs+gap), my=offY+(ry-minY)*(rs+gap);
      if(this.queen.visited.has(k)){
        const cur=k===this.world.curKey;
        mc.fillStyle=cur?'#4a3a18':'#1a1408';
        mc.fillRect(mx,my,rs,rs);
        mc.strokeStyle=cur?'#8a6a28':'#2a2010';
        mc.strokeRect(mx,my,rs,rs);
        if(cur){
          const cr=this.world.rooms[k];
          const rpw=(cr.rw||C.ROOM_W)*C.TILE, rph=(cr.rh||C.ROOM_H)*C.TILE;
          const px=v=>mx+Math.min(rs-1,Math.max(0,Math.floor(v/rpw*rs)));
          const py=v=>my+Math.min(rs-1,Math.max(0,Math.floor(v/rph*rs)));
          // resource blips (amber honeycomb, violet royal jelly)
          for(const r of (this._miniRes||[])){ mc.fillStyle=r[2]===4?'#e0a020':'#a050d0'; mc.fillRect(px(r[0]*C.TILE),py(r[1]*C.TILE),1,1); }
          // enemy blips
          mc.fillStyle='#e83c28';
          for(const e of this.enemies){ if(e.alive) mc.fillRect(px(e.x),py(e.y),1,1); }
          // queen on top
          mc.fillStyle=C.COLORS.queen;
          mc.fillRect(mx+(this.queen.x/rpw)*rs-1,my+(this.queen.y/rph)*rs-1,3,3);
        }
      } else {  // unexplored — faint outline so the map shape still reads
        mc.fillStyle='#0d0a04';mc.fillRect(mx,my,rs,rs);
        mc.strokeStyle='#1c1408';mc.strokeRect(mx,my,rs,rs);
      }
    });
  }
};

// ======================== ESC MENU ========================
let escOpen=false, escIdx=0;
const ESC_ITEMS=[
  {label:'RESUME',fn(){closeEsc()}},
  {label:'RESTART ROOM',fn(){closeEsc();const q=Game.queen;q.hp=q.maxHp;q.vx=0;q.vy=0;q.attacking=false;Game.world.loadRoom(Game.world.curKey)}},
  {label:'BESTIARY',fn(){openBest()}},
  {label:'HOW TO PLAY',fn(){openHowto('esc')}},
  {label:'STATS',fn(){openStats()}},
  {label(){return 'SOUND: '+(Sfx.muted?'OFF':'ON')},fn(){Sfx.setMuted(!Sfx.muted);renderEsc();if(!Sfx.muted)Sfx.play('menuSel')}},
  {label:'RETURN TO TITLE',fn(){closeEsc();Game._saveGame();Game.running=false;Music.stop();document.getElementById('hud').style.display='none';document.getElementById('waveBar').style.display='none';document.getElementById('minimap').style.display='none';document.getElementById('titleScreen').style.display='flex';refreshContinueBtn()}}
];
// --- Bestiary panel (from pause) ---
let bestOpen=false;
function bestThumb(type,seen){
  const cv=document.createElement('canvas');cv.width=44;cv.height=44;
  const c2=cv.getContext('2d');c2.imageSmoothingEnabled=false;
  c2.save();
  try{
    if(type==='hornetQueen'){c2.scale(1.35,1.35);const b=new Boss({x:0,y:0,type:'hornetQueen',patrolL:0,patrolR:0});b.frame=10;b.draw(c2)}
    else if(type==='bird'){
      c2.scale(2.2,2.2);c2.translate(10,10);
      c2.fillStyle='#443626';
      c2.beginPath();c2.moveTo(-8,0);c2.lineTo(5,-2.5);c2.lineTo(9,0);c2.lineTo(5,2.5);c2.closePath();c2.fill();
      c2.fillStyle='#5a4a34';
      c2.beginPath();c2.moveTo(-2,0);c2.lineTo(-7,-7);c2.lineTo(2,-1.5);c2.closePath();c2.fill();
      c2.beginPath();c2.moveTo(-2,0);c2.lineTo(-7,7);c2.lineTo(2,1.5);c2.closePath();c2.fill();
    }
    else if(type==='robber'){c2.scale(2.2,2.2);const r=new Robber({x:2,y:2,patrolL:0,patrolR:0});r.frame=10;r.draw(c2)}
    else if(type==='zombiefly'){c2.scale(2.2,2.2);const z=new ZombieFly({x:2,y:2,patrolL:0,patrolR:0});z.frame=10;z.draw(c2)}
    else if(type==='zombie'){c2.scale(2.2,2.2);const z=new Zombie({x:2,y:2});z.frame=10;z.draw(c2)}
    else {c2.scale(2.2,2.2);Spr.enemy(c2,2,2,type,10,1,1)}
  }catch(e){}
  c2.restore();
  if(!seen){c2.globalCompositeOperation='source-in';c2.fillStyle='#2b2320';c2.fillRect(0,0,44,44)}
  return cv;
}
function renderBest(){
  const list=document.getElementById('bestList');
  list.innerHTML='';
  let found=0;
  Bestiary.ORDER.forEach(t=>{
    const seen=!!Bestiary.seen[t];
    if(seen)found++;
    const row=document.createElement('div');
    row.className='best-row'+(seen?'':' unknown');
    row.appendChild(bestThumb(t,seen));
    const txt=document.createElement('div');
    const info=Bestiary.INFO[t];
    txt.innerHTML='<div class="best-name">'+(seen?info.name:'?????')+'</div>'+
                  '<div class="best-desc">'+(seen?info.desc:'This threat has not yet shown itself.')+'</div>';
    row.appendChild(txt);
    list.appendChild(row);
  });
  document.getElementById('bestCount').textContent='THREATS CATALOGUED: '+found+' / '+Bestiary.ORDER.length;
}
function openBest(){
  bestOpen=true;
  escOpen=false;document.getElementById('escMenu').classList.remove('visible');
  renderBest();
  document.getElementById('bestiary').classList.add('visible');
  Sfx.play('menuOpen');
}
function closeBest(){
  bestOpen=false;
  document.getElementById('bestiary').classList.remove('visible');
  openEsc();
}
window.addEventListener('keydown',e=>{
  if(!bestOpen)return;
  if(e.code==='Escape'||e.code==='Space'||e.code==='Enter'){e.preventDefault();e.stopImmediatePropagation();closeBest()}
},true);

// --- How to Play panel (from the pause menu or the title screen) ---
let howtoOpen=false, howtoFrom='title';
function openHowto(from){
  howtoOpen=true; howtoFrom=from||'title';
  if(from==='esc'){ escOpen=false; document.getElementById('escMenu').classList.remove('visible'); }
  document.getElementById('howto').classList.add('visible');
  Sfx.play('menuOpen');
}
function closeHowto(){
  howtoOpen=false;
  document.getElementById('howto').classList.remove('visible');
  if(howtoFrom==='esc') openEsc(); else Sfx.play('menuClose');
}
window.addEventListener('keydown',e=>{
  if(!howtoOpen)return;
  if(e.code==='Escape'||e.code==='Space'||e.code==='Enter'){e.preventDefault();e.stopImmediatePropagation();closeHowto()}
},true);
document.getElementById('howto').addEventListener('click',closeHowto);
{ const hb=document.getElementById('howtoBtn'); if(hb) hb.onclick=e=>{e.stopPropagation();openHowto('title')}; }

// --- Stat screen (from the pause menu) ---
let statsOpen=false;
function openStats(){
  statsOpen=true; escOpen=false; document.getElementById('escMenu').classList.remove('visible');
  document.getElementById('statsBody').innerHTML=Game._statsHTML();
  document.getElementById('stats').classList.add('visible'); Sfx.play('menuOpen');
}
function closeStats(){
  statsOpen=false; document.getElementById('stats').classList.remove('visible'); openEsc();
}
window.addEventListener('keydown',e=>{
  if(!statsOpen)return;
  if(e.code==='Escape'||e.code==='Space'||e.code==='Enter'){e.preventDefault();e.stopImmediatePropagation();closeStats()}
},true);
document.getElementById('stats').addEventListener('click',closeStats);

function openEsc(){escOpen=true;escIdx=0;Game.paused=true;document.getElementById('escMenu').classList.add('visible');renderEsc();Sfx.play('menuOpen')}
function closeEsc(){escOpen=false;Game.paused=false;document.getElementById('escMenu').classList.remove('visible');Sfx.play('menuClose')}
function renderEsc(){
  const c=document.getElementById('menuItems');
  let h='';ESC_ITEMS.forEach((it,i)=>{h+=`<div class="menu-item${i===escIdx?' sel':''}" id="mi${i}">${typeof it.label==='function'?it.label():it.label}</div>`});
  c.innerHTML=h;
  ESC_ITEMS.forEach((it,i)=>{document.getElementById('mi'+i).onclick=()=>{escIdx=i;it.fn()}});
}
function hlEsc(){ESC_ITEMS.forEach((_,i)=>{const el=document.getElementById('mi'+i);if(el){el.className='menu-item'+(i===escIdx?' sel':'')}})}
window.addEventListener('keydown',e=>{
  if(e.code==='Escape'){e.preventDefault();if(bestOpen||howtoOpen||statsOpen)return;if(!Game.running)return;if(escOpen)closeEsc();else openEsc();return}
  if(escOpen){e.preventDefault();e.stopPropagation();
    if(e.code==='ArrowUp'||e.code==='KeyW'){escIdx=(escIdx-1+ESC_ITEMS.length)%ESC_ITEMS.length;hlEsc();Sfx.play('menuMove')}
    if(e.code==='ArrowDown'||e.code==='KeyS'){escIdx=(escIdx+1)%ESC_ITEMS.length;hlEsc();Sfx.play('menuMove')}
    if(e.code==='Space'||e.code==='Enter'){Sfx.play('menuSel');ESC_ITEMS[escIdx].fn()}}
},true);
const mb=document.getElementById('btn-menu');
if(mb)mb.addEventListener('touchstart',e=>{e.preventDefault();if(!Game.running)return;if(escOpen)closeEsc();else openEsc()},{passive:false});

// ======================== GAME OVER ========================
let goOpen=false, goIdx=0;
const GO_ITEMS=[
  {label:'RETRY',fn(){closeGo();startGame(null)}},
  {label:'RETURN TO TITLE',fn(){closeGo();document.getElementById('hud').style.display='none';document.getElementById('waveBar').style.display='none';document.getElementById('minimap').style.display='none';document.getElementById('titleScreen').style.display='flex';refreshContinueBtn()}}
];
function openGo(){goOpen=true;goIdx=0;renderGo();document.getElementById('gameOver').classList.add('visible')}
function closeGo(){goOpen=false;document.getElementById('gameOver').classList.remove('visible')}
function renderGo(){
  const c=document.getElementById('goItems');
  let h='';GO_ITEMS.forEach((it,i)=>{h+=`<div class="menu-item${i===goIdx?' sel':''}" id="go${i}">${it.label}</div>`});
  c.innerHTML=h;
  GO_ITEMS.forEach((it,i)=>{document.getElementById('go'+i).onclick=()=>{goIdx=i;it.fn()}});
}
function hlGo(){GO_ITEMS.forEach((_,i)=>{const el=document.getElementById('go'+i);if(el)el.className='menu-item'+(i===goIdx?' sel':'')})}
window.addEventListener('keydown',e=>{
  if(!goOpen)return;
  e.preventDefault();e.stopPropagation();
  if(e.code==='ArrowUp'||e.code==='KeyW'){goIdx=(goIdx-1+GO_ITEMS.length)%GO_ITEMS.length;hlGo();Sfx.play('menuMove')}
  if(e.code==='ArrowDown'||e.code==='KeyS'){goIdx=(goIdx+1)%GO_ITEMS.length;hlGo();Sfx.play('menuMove')}
  if(e.code==='Space'||e.code==='Enter'||e.code==='KeyX'){Sfx.play('menuSel');GO_ITEMS[goIdx].fn()}
},true);

// ======================== VICTORY ========================
let vicOpen=false, vicIdx=0;
const VIC_ITEMS=[
  {label:'KEEP PLAYING',fn(){closeVic();Game.running=true;Music.start()}},
  {label:'RETURN TO TITLE',fn(){closeVic();document.getElementById('hud').style.display='none';document.getElementById('waveBar').style.display='none';document.getElementById('minimap').style.display='none';document.getElementById('titleScreen').style.display='flex';refreshContinueBtn()}}
];
function openVic(){vicOpen=true;vicIdx=0;renderVic();document.getElementById('victory').classList.add('visible')}
function closeVic(){vicOpen=false;document.getElementById('victory').classList.remove('visible')}
function renderVic(){
  const c=document.getElementById('vicItems');
  let h='';VIC_ITEMS.forEach((it,i)=>{h+=`<div class="menu-item${i===vicIdx?' sel':''}" id="vic${i}">${it.label}</div>`});
  c.innerHTML=h;
  VIC_ITEMS.forEach((it,i)=>{document.getElementById('vic'+i).onclick=()=>{vicIdx=i;it.fn()}});
}
function hlVic(){VIC_ITEMS.forEach((_,i)=>{const el=document.getElementById('vic'+i);if(el)el.className='menu-item'+(i===vicIdx?' sel':'')})}
window.addEventListener('keydown',e=>{
  if(!vicOpen)return;
  e.preventDefault();e.stopPropagation();
  if(e.code==='ArrowUp'||e.code==='KeyW'){vicIdx=(vicIdx-1+VIC_ITEMS.length)%VIC_ITEMS.length;hlVic();Sfx.play('menuMove')}
  if(e.code==='ArrowDown'||e.code==='KeyS'){vicIdx=(vicIdx+1)%VIC_ITEMS.length;hlVic();Sfx.play('menuMove')}
  if(e.code==='Space'||e.code==='Enter'||e.code==='KeyX'){Sfx.play('menuSel');VIC_ITEMS[vicIdx].fn()}
},true);

// ======================== ROYAL LINEAGE PANEL ========================
let lgOpen=false, lgIdx=0;
function openLg(){lgOpen=true;lgIdx=0;renderLg();document.getElementById('lineage').classList.add('visible');Sfx.play('menuOpen')}
function closeLg(){lgOpen=false;document.getElementById('lineage').classList.remove('visible');refreshContinueBtn();Sfx.play('menuClose')}
function renderLg(){
  document.getElementById('lgPoints').textContent='POINTS: '+Lineage.data.points+'  —  earned by slaying, exploring, and conquering';
  const el=document.getElementById('lgItems');
  let h='';
  Lineage.DEFS.forEach((d,i)=>{
    const l=Lineage.lvl(d.key), maxed=l>=d.max;
    const cost=maxed?null:d.costs[l];
    const afford=!maxed&&Lineage.data.points>=cost;
    const pips='●'.repeat(l)+'○'.repeat(d.max-l);
    const right=maxed?'MAX':'COST '+cost;
    const col=maxed?'#886644':afford?'#cc88ff':'#554455';
    h+=`<div class="menu-item${i===lgIdx?' sel':''}" id="lg${i}" style="color:${col}">${d.label} &nbsp;${pips}&nbsp; ${right}<span class="lgdesc">${d.desc} per level</span></div>`;
  });
  el.innerHTML=h;
  Lineage.DEFS.forEach((d,i)=>{document.getElementById('lg'+i).onclick=()=>{lgIdx=i;lgBuy()}});
}
function lgBuy(){
  if(Lineage.buy(lgIdx)){Sfx.play('breed');renderLg()}
  else Sfx.play('menuMove');
}
window.addEventListener('keydown',e=>{
  if(!lgOpen)return;
  e.preventDefault();e.stopPropagation();
  if(e.code==='ArrowUp'||e.code==='KeyW'){lgIdx=(lgIdx-1+Lineage.DEFS.length)%Lineage.DEFS.length;renderLg();Sfx.play('menuMove')}
  if(e.code==='ArrowDown'||e.code==='KeyS'){lgIdx=(lgIdx+1)%Lineage.DEFS.length;renderLg();Sfx.play('menuMove')}
  if(e.code==='Space'||e.code==='Enter'||e.code==='KeyX')lgBuy();
  if(e.code==='Escape')closeLg();
},true);

// ======================== TITLE SCREEN ========================
function refreshContinueBtn(){
  const s=Bridge.load();
  document.getElementById('continueBtn').style.display=(s&&s.v===1)?'':'none';
  document.getElementById('lpCount').textContent=Lineage.data.points;
}
document.getElementById('lineageBtn').onclick=()=>{if(!Game.running)openLg()};
function refreshDiffUI(){
  ['worker','queen','empress'].forEach(m=>{
    const el=document.getElementById('diff-'+m);
    if(el)el.className='diff-btn'+(Difficulty.mode===m?' sel':'');
  });
  document.getElementById('diffDesc').textContent=Difficulty.get().desc;
}
['worker','queen','empress'].forEach(m=>{
  document.getElementById('diff-'+m).onclick=()=>{Difficulty.set(m);Sfx.play('menuMove')};
});
refreshDiffUI();
function startGame(save){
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
      if(save.diff&&Difficulty.DEFS[save.diff])Difficulty.set(save.diff);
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

// ======================== GAME LOOP ========================
buildRooms();

// ---- Dev sanity check (console-only; never throws, never affects play) ----
// Catches the "enemy/resource walled in by solid tiles" bug class. Flood-fills
// each room's open tiles from its portals (+ the 0,0 start spawn) and warns if
// any enemy or resource lands ON, or is cut off behind, solid tiles.
// Remember: tile 1 = wall AND tile 7 = comb pillar are BOTH solid.
const DEV_ASSERTS = true;
function assertRoomsReachable() {
  if (!DEV_ASSERTS) return;
  const solid = t => t === 1 || t === 7;
  let warnings = 0;
  for (const key in World.rooms) {
    const room = World.rooms[key];
    const tiles = room.tiles; if (!tiles || !tiles.length) continue;
    const H = tiles.length, W = tiles[0].length;
    // Seeds the queen can reach: every portal tile, plus the start room's spawn
    const seen = Array.from({ length: H }, () => new Array(W).fill(false));
    const stack = [];
    const seed = (x, y) => { if (x>=0&&x<W&&y>=0&&y<H&&!solid(tiles[y][x])&&!seen[y][x]) { seen[y][x] = true; stack.push([x, y]); } };
    if (key === '0,0') seed(10, 16);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tiles[y][x] === 10) seed(x, y);
    while (stack.length) {
      const [x, y] = stack.pop();
      seed(x + 1, y); seed(x - 1, y); seed(x, y + 1); seed(x, y - 1);
    }
    const warn = m => { console.warn(`[dev] room ${key}: ${m}`); warnings++; };
    // An enemy is fine if its tile is reachable-open, OR wall-collision can eject
    // it into a reachable-open neighbour. Only flag the genuinely stuck/walled-off.
    const okTile = (tx, ty) => {
      if (tx < 0 || tx >= W || ty < 0 || ty >= H) return false;
      if (!solid(tiles[ty][tx]) && seen[ty][tx]) return true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = tx + dx, ny = ty + dy;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && seen[ny][nx]) return true;
      }
      return false;
    };
    (room.enemies || []).forEach((e, i) => {
      const tx = Math.floor((e.x + 8) / C.TILE), ty = Math.floor((e.y + 8) / C.TILE);
      if (!okTile(tx, ty)) warn(`enemy #${i} (${e.type}) at (${tx},${ty}) is STUCK/UNREACHABLE — walled off with no reachable open space`);
    });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if ((tiles[y][x] === 4 || tiles[y][x] === 9) && !seen[y][x]) warn(`resource tile (${x},${y}) is UNREACHABLE — walled off`);
  }
  if (warnings === 0) console.log('%c[dev] room sanity check passed — all enemies & resources reachable', 'color:#5a5');
  else console.warn(`[dev] room sanity check: ${warnings} issue(s) above`);
}
assertRoomsReachable();
// Fixed-timestep: game logic always ticks at 60Hz regardless of display
// refresh rate (the whole codebase counts frames — a 120Hz monitor must
// not run the hive at double speed). Rendering happens once per rAF.
const TICK_MS = 1000/60;
let _lastT = 0, _acc = 0;
function advanceTime(t) {
  if(!_lastT) _lastT = t;
  let dt = t - _lastT; _lastT = t;
  if(dt > 250) dt = TICK_MS;   // returning from a hidden tab: don't fast-forward
  _acc += dt;
  let steps = 0;
  while(_acc >= TICK_MS && steps < 4) {   // cap catch-up to avoid a death spiral
    if(Game.running && !escOpen) Game.update();
    _acc -= TICK_MS; steps++;
  }
  if(_acc >= TICK_MS) _acc = TICK_MS;     // drop any backlog beyond the cap
  if(Game.running) Game.draw();
}
function loop(t) {
  // A thrown frame must never kill the rAF chain (= hard freeze); log and carry on
  try { advanceTime(t) } catch(e) { console.error('frame error:', e) }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Pause when the window loses focus mid-run
window.addEventListener('blur', () => {
  if(Game.running && !escOpen && !goOpen && !vicOpen && !BreedMenu.active) openEsc();
});

// Persist the exact spot when the tab is hidden or the browser is closing, so
// reopening resumes right where they left off (autosave otherwise runs ~every 5s).
function saveOnExit(){ try{ if(Game.running) Game._saveGame(); }catch(e){} }
window.addEventListener('beforeunload', saveOnExit);
window.addEventListener('pagehide', saveOnExit);
document.addEventListener('visibilitychange', () => { if(document.hidden) saveOnExit(); });

// Android bridge hooks
window.onGamePause=function(){Game.paused=true};
window.onGameResume=function(){Game.paused=false};


// Still defined here but imported by extracted modules; these go
// away as the remaining sections are extracted.
export { Game, refreshDiffUI };

// Dev builds only: expose the core objects on window for console debugging
// (module code is no longer global the way the old inline script was).
if (import.meta.env.DEV) Object.assign(window, { C, Game, World, Waves, Input, Sfx, Music, Bridge, Lineage, Difficulty, Bestiary, BreedMenu, ConsumeMenu, DroneStats, Cinematic, Tutorial });
