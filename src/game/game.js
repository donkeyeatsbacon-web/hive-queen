import { Music } from '../audio/music.js';
import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Input } from '../core/input.js';
import { Particles } from '../core/particles.js';
import { Corpse } from '../entities/corpse.js';
import { Drone } from '../entities/drone.js';
import { Pickup } from '../entities/pickup.js';
import { Bestiary } from '../meta/bestiary.js';
import { Difficulty } from '../meta/difficulty.js';
import { Lineage } from '../meta/lineage.js';
import { Bridge } from '../platform/bridge.js';
import { Cinematic } from '../story/cinematic.js';
import { Tutorial } from '../story/tutorial.js';
import { BreedMenu } from '../swarm/breedMenu.js';
import { ConsumeMenu } from '../swarm/consumeMenu.js';
import { DroneStats } from '../swarm/droneStats.js';
import { STANCES } from '../swarm/stances.js';
import { openGo } from '../ui/gameOver.js';
import { openVic } from '../ui/victory.js';
import { buildRooms } from '../world/buildRooms.js';
import { World } from '../world/world.js';
import { drawGame, drawMinimap } from './draw.js';
import { updateActions } from './update/actions.js';
import { updateCamera } from './update/camera.js';
import { updateDrones } from './update/drones.js';
import { updateEnemyInteractions } from './update/enemyInteractions.js';
import { findNearCorpse } from './update/nearCorpse.js';
import { updateQueenMovement } from './update/queen.js';
import { updateStinger } from './update/stinger.js';
import { updateSurroundings } from './update/surroundings.js';
import { updateSwarmCommand } from './update/swarmCommand.js';
import { updateUpkeep } from './update/upkeep.js';

// ======================== MAIN GAME ========================
export const Game = {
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

    // Each phase runs in this order every tick; see game/update/.
    updateCamera(this, q);
    updateQueenMovement(this, q);
    updateSwarmCommand(this, q);
    const nearCorpse = findNearCorpse(this, q);
    updateSurroundings(this, q, nearCorpse);
    updateStinger(this, q, nearCorpse);
    updateDrones(this, q);
    updateEnemyInteractions(this, q);
    updateActions(this, q, nearCorpse);
    updateUpkeep(this, q);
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

  draw() { drawGame(this) },

  _drawMinimap() { drawMinimap(this) }
};
