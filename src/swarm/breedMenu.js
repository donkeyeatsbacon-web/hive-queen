import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Input } from '../core/input.js';
import { Drone } from '../entities/drone.js';
import { Bestiary } from '../meta/bestiary.js';
import { Bridge } from '../platform/bridge.js';
import { Spr } from '../render/sprites.js';
import { Cinematic } from '../story/cinematic.js';
import { Tutorial } from '../story/tutorial.js';
import { DroneStats } from './droneStats.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== BREED MENU ========================
export const BreedMenu = {
  active: false,
  phase: 'stat',    // 'stat' first, then 'count'
  corpse: null,
  emergency: false,
  count: 1,
  maxCount: 0,
  statIdx: 0,
  stats: ['regen','droneHp','droneAtk','droneDef','droneSpd','queenAtk','queenDef','count'],
  labels: ['REGENERATE','DRONE HP','DRONE ATK','DRONE DEF','DRONE SPD','QUEEN ATK','QUEEN DEF','YIELD'],
  icons: ['\u2742','\u2665','\u2694','\u26e8','\u26a1','\u2655','\u2656','\u2726'],
  colors: ['#4f4','#0f8','#f80','#08f','#ff0','#f84','#48f','#f0f'],
  casteIdx: 0,
  casteKeys: ['worker','soldier','nurse','forager','guard'],
  casteLabels: ['WORKER','SOLDIER','NURSE','FORAGER','GUARD'],
  casteDescs: ['balanced fighter','2x attack, +1 hp, won\'t be eaten','no attack \u2014 slowly heals the queen','no attack \u2014 gathers nearby resources','wide orbit shield, +1 hp'],
  // First-time guided-menu blurbs, parallel to labels[]
  guideDescs: ['breed brand-new drones','+1% drone health','+1% drone damage','+1% drone armour','+1% drone speed','+1% your sting damage','+1% your armour','+1% breeding output'],
  inputCooldown: 0,

  // Regenerate output: logarithmic bonus — sacrificing your first few drones
  // pays ~3x each, tailing toward ~1x for big batches. Yield & elite multiply.
  regenOut(n) {
    const eliteMul = (this.corpse&&this.corpse.elite) ? 1.5 : 1;
    return Math.max(1, Math.round((n + 4*Math.log(1 + n/2)) * DroneStats.count * eliteMul));
  },

  open(corpse, maxDrones, isEmergency) {
    this.active = true;
    this.phase = 'stat';
    this.corpse = corpse;
    this.emergency = !!isEmergency;
    this.count = Math.max(1, Math.ceil(maxDrones / 2));
    this.maxCount = maxDrones;
    this.statIdx = 0;
    Sfx.play('menuOpen');
    // First time the breed menu opens in the tutorial, zoom through each option
    if (!isEmergency && Tutorial.active && !Tutorial.breedGuideShown && !Bestiary.introsOff) {
      Tutorial.breedGuideShown = true;
      Cinematic.playBreedGuide();
    }
  },

  close() { this.active = false; this.corpse = null; this.emergency = false; },

  _pendingKey: null,

  _onKey(code) {
    if (!this.active) return;
    if (this.phase === 'stat') {
      if (code==='ArrowUp'||code==='KeyW') { this.statIdx = (this.statIdx - 1 + 8) % 8; Sfx.play('menuMove') }
      else if (code==='ArrowDown'||code==='KeyS') { this.statIdx = (this.statIdx + 1) % 8; Sfx.play('menuMove') }
      else if (code==='KeyX'||code==='KeyZ'||code==='Space'||code==='Enter') { this.phase = 'count'; Sfx.play('menuSel') }
      else if (code==='Escape') { this.close(); Sfx.play('menuClose') }
    } else if (this.phase === 'count') {
      if (code==='ArrowLeft'||code==='KeyA') { this.count = Math.max(1, this.count - 1); Sfx.play('menuMove') }
      else if (code==='ArrowRight'||code==='KeyD') { this.count = Math.min(this.maxCount, this.count + 1); Sfx.play('menuMove') }
      else if (code==='KeyX'||code==='KeyZ'||code==='Space'||code==='Enter') {
        if (this.stats[this.statIdx]==='regen') { this.phase='caste'; this.casteIdx=0; Sfx.play('menuSel') }
        else this.confirm();
      }
      else if (code==='Escape') { this.phase = 'stat'; Sfx.play('menuMove') }
    } else if (this.phase === 'caste') {
      if (code==='ArrowUp'||code==='KeyW') { this.casteIdx=(this.casteIdx-1+5)%5; Sfx.play('menuMove') }
      else if (code==='ArrowDown'||code==='KeyS') { this.casteIdx=(this.casteIdx+1)%5; Sfx.play('menuMove') }
      else if (code==='KeyX'||code==='KeyZ'||code==='Space'||code==='Enter') this.confirm();
      else if (code==='Escape') { this.phase='count'; Sfx.play('menuMove') }
    }
  },

  handleInput() {
    // Fallback for touch controls (touch buttons don't fire real keydown events)
    if ('ontouchstart' in window) {
      if (Input.pressed('ArrowUp')||Input.pressed('KeyW')) this._onKey('ArrowUp');
      if (Input.pressed('ArrowDown')||Input.pressed('KeyS')) this._onKey('ArrowDown');
      if (Input.pressed('ArrowLeft')||Input.pressed('KeyA')) this._onKey('ArrowLeft');
      if (Input.pressed('ArrowRight')||Input.pressed('KeyD')) this._onKey('ArrowRight');
      if (Input.pressed('KeyX')||Input.pressed('KeyZ')) this._onKey('KeyX');
      if (Input.pressed('Space')) this._onKey('Space');
      if (Input.pressed('Escape')) this._onKey('Escape');
    }
  },

  confirm() {
    const stat = this.stats[this.statIdx];
    const isRegen = stat === 'regen';
    const col = this.emergency ? '#f44' : this.colors[this.statIdx];
    const eliteMul = (this.corpse&&this.corpse.elite) ? 1.5 : 1;  // elite corpses breed richer
    // Stat-upgrade returns scale with Yield: half the yield multiplier (base 120% -> 60% return)
    const yieldFrac = Math.min(0.9, DroneStats.count / 2);
    const returnCount = isRegen ? this.regenOut(this.count) : Math.floor(this.count * yieldFrac * eliteMul);
    // Increase stat (skip for regen)
    if (!isRegen) DroneStats[stat] += 0.01 * this.count;
    // Pay the cost: ALL drones consumed
    if (this.emergency) {
      const q = Game.queen;
      q.hp -= this.count;
      q.invincible = Math.max(q.invincible, 30);
      Game.screenShake = 6;
      Bridge.vibrate(60);
      Game.particles.emit(q.x+7, q.y+7, 8, '#f44', {speed:3,up:1,life:18,sz:2});
      Game.particles.emit(q.x+7, q.y+7, 5, '#0cf', {speed:2,up:2,life:12,sz:1});
      if (isRegen) Game.showPopup('EMERGENCY REGEN!  (-' + this.count + ' HP)');
      else Game.showPopup(this.labels[this.statIdx] + ' +' + this.count + '%  (-' + this.count + ' HP, ' + returnCount + ' return)');
    } else {
      let removed = 0;
      for (let i = Game.drones.length - 1; i >= 0 && removed < this.count; i--) {
        if (Game.drones[i].alive && Game.drones[i].state === 'orbit' && Game.drones[i].caste === 'worker') {
          Game.particles.emit(Game.drones[i].x, Game.drones[i].y, 4, col, {speed:2,up:1,life:12,sz:2});
          Game.drones[i].alive = false;
          Game.drones.splice(i, 1);
          removed++;
        }
      }
      if (isRegen) Game.showPopup('REGENERATING ' + returnCount + ' DRONES');
      else Game.showPopup(this.labels[this.statIdx] + ' +' + this.count + '% (lose ' + (this.count - returnCount) + ', ' + returnCount + ' return)');
    }
    // Breed returning drones from corpse after incubation
    this.corpse.breeding = true;
    this.corpse.infected = false;  // breeding purges the parasite
    this.corpse.dronesInside = returnCount;
    this.corpse.casteOut = isRegen ? this.casteKeys[this.casteIdx] : 'worker';
    if (isRegen) {
      Game.particles.emit(this.corpse.x+8, this.corpse.y+10, 12, '#4f4', {speed:3,up:2,life:18,sz:2});
    } else {
      Game.particles.emit(this.corpse.x+8, this.corpse.y+10, 10, col, {speed:2,up:1,life:15,sz:2});
    }
    Bridge.vibrate(20);
    Sfx.play('breed');
    if (this.emergency) Sfx.play('hurt');
    Tutorial.breedConfirmed=true;
    this.close();
  },

  draw(c, frame) {
    if (!this.active) return;
    const W = C.VIEW_W, H = C.VIEW_H;
    // Dark overlay
    c.fillStyle = 'rgba(5,4,2,0.8)';
    c.fillRect(0, 0, W, H);

    // Panel
    const pw = 220, ph = 180, px = (W-pw)/2, py = (H-ph)/2 - 10;
    // Panel bg
    c.fillStyle = 'rgba(30,24,10,0.95)';
    c.fillRect(px, py, pw, ph);
    c.strokeStyle = this.emergency ? '#882222' : '#886622';
    c.lineWidth = 1;
    c.strokeRect(px, py, pw, ph);
    // Inner border glow
    c.strokeStyle = this.emergency ? 'rgba(255,60,60,0.2)' : 'rgba(0,180,255,0.15)';
    c.strokeRect(px+2, py+2, pw-4, ph-4);

    c.font = 'bold 9px monospace';
    c.textAlign = 'center';

    if (this.phase === 'stat') {
      // Title
      if (this.emergency) {
        const wp = Math.sin(frame * 0.1) * 0.3 + 0.7;
        c.fillStyle = 'rgba(255,60,60,' + wp + ')';
        c.fillText('EMERGENCY — CHOOSE UPGRADE', W/2, py+14);
      } else {
        c.fillStyle = '#ddaa00';
        c.fillText('CHOOSE UPGRADE', W/2, py+14);
      }
      if (this.corpse.elite) {
        const gl = Math.sin(frame*0.12)*0.3+0.7;
        c.fillStyle = 'rgba(204,102,255,'+gl+')';
        c.font = '7px monospace';
        c.fillText('✦ ELITE ' + this.corpse.type.toUpperCase() + ' CORPSE — +50% YIELD ✦', W/2, py+24);
      } else {
        c.fillStyle = '#556';
        c.font = '7px monospace';
        c.fillText(this.corpse.type.toUpperCase() + ' CORPSE', W/2, py+24);
      }

      // Stat options (8 items)
      for (let i = 0; i < 8; i++) {
        const sy = py + 32 + i * 15;
        const sel = i === this.statIdx;
        if (sel) {
          c.fillStyle = 'rgba(0,180,255,0.1)';
          c.fillRect(px + 8, sy - 6, pw - 16, 15);
          c.strokeStyle = this.colors[i];
          c.lineWidth = 0.5;
          c.strokeRect(px + 8, sy - 6, pw - 16, 15);
        }
        c.font = sel ? 'bold 8px monospace' : '7px monospace';
        c.fillStyle = sel ? this.colors[i] : '#665533';
        c.textAlign = 'left';
        c.fillText(this.icons[i] + ' ' + this.labels[i], px + 14, sy + 2);
        c.textAlign = 'right';
        c.fillStyle = sel ? '#ccc' : '#554';
        c.font = '6px monospace';
        if (this.stats[i] === 'regen') {
          c.fillText(sel ? 'breed new drones' : '', px + pw - 14, sy + 2);
        } else {
          const cur = DroneStats[this.stats[i]];
          const retPct = Math.round(Math.min(0.9, DroneStats.count/2) * ((this.corpse&&this.corpse.elite)?1.5:1) * 100);
          c.fillText(Math.round(cur*100) + '%' + (sel && this.stats[i]!=='count' ? '  ('+retPct+'% return)' : ''), px + pw - 14, sy + 2);
        }
      }
      c.textAlign = 'center';
      c.fillStyle = '#556';
      c.font = '7px monospace';
      c.fillText('\u2191\u2193 SELECT    X/SPACE NEXT    ESC CANCEL', W/2, py + ph - 8);

    } else if (this.phase === 'count') {
      // Title
      const isRegen = this.stats[this.statIdx] === 'regen';
      const statLabel = this.labels[this.statIdx];
      c.fillStyle = this.colors[this.statIdx];
      c.fillText(this.icons[this.statIdx] + ' ' + statLabel, W/2, py+16);
      c.fillStyle = '#887744';
      c.font = '7px monospace';
      if (isRegen) c.fillText('invest drones to breed', W/2, py+27);
      else {
        const retPct2 = Math.round(Math.min(0.9, DroneStats.count/2) * ((this.corpse&&this.corpse.elite)?1.5:1) * 100);
        c.fillText('all spent, '+retPct2+'% return after incubation', W/2, py+27);
      }

      // Count display
      c.font = 'bold 14px monospace';
      c.fillStyle = this.emergency ? '#f44' : '#0cf';
      c.fillText(this.count, W/2, py+55);
      c.font = '8px monospace';
      c.fillStyle = this.emergency ? '#aa4444' : '#776633';
      c.fillText(this.emergency ? 'of ' + this.maxCount + ' HP' : 'of ' + this.maxCount + ' workers', W/2, py+67);

      // Arrows
      c.font = 'bold 12px monospace';
      const ac = this.emergency ? '#ff6644' : '#ddaa00';
      c.fillStyle = this.count > 1 ? ac : '#443322';
      c.fillText('\u25C0', W/2 - 40, py+55);
      c.fillStyle = this.count < this.maxCount ? ac : '#443322';
      c.fillText('\u25B6', W/2 + 40, py+55);

      // Preview
      c.font = '7px monospace';
      if (isRegen) {
        const out = this.regenOut(this.count);
        const capRoom = Math.max(0, C.DRONE_CAP - Game.drones.length);
        if (out > capRoom) {
          // Swarm is full: the surplus can't hatch \u2014 glow red and pulse to warn
          const rp = Math.sin(frame*0.18)*0.4+0.6;
          c.fillStyle = 'rgba(255,60,40,'+rp.toFixed(2)+')';
          c.fillText('SPEND: ' + this.count + (this.emergency?' HP':' workers') + '  \u2192  +' + capRoom + ' new  (' + (out-capRoom) + ' \u2192 x' + C.OVERFLOW_BUFF + ' BUFF)', W/2, py+82);
          c.font = '6px monospace';
          c.fillText('\u26a0 SWARM FULL \u2014 NO NEW DRONES BEYOND ' + C.DRONE_CAP, W/2, py+92);
          c.font = '7px monospace';
        } else {
          c.fillStyle = '#4f4';
          c.fillText('SPEND: ' + this.count + (this.emergency?' HP':' workers') + '  \u2192  +' + out + ' new drones', W/2, py+82);
        }
      } else {
        const pvMul = (this.corpse&&this.corpse.elite)?1.5:1;
        const returnHalf = Math.floor(this.count * Math.min(0.9, DroneStats.count/2) * pvMul);
        const netLoss = this.count - returnHalf;
        c.fillStyle = '#889';
        c.fillText('SPEND: ' + this.count + '  |  ' + returnHalf + ' return  |  NET COST: ' + netLoss, W/2, py+82);
        const cur = DroneStats[this.stats[this.statIdx]];
        const preview = cur + 0.01 * this.count;
        c.fillStyle = this.colors[this.statIdx];
        c.fillText(Math.round(cur*100) + '% \u2192 ' + Math.round(preview*100) + '%  (+' + this.count + '%)', W/2, py+95);
      }

      if (this.emergency) {
        c.fillStyle = '#f66';
        c.fillText('\u2665 ' + Game.queen.hp + ' \u2192 ' + (Game.queen.hp - this.count), W/2, py+108);
      }

      c.fillStyle = '#556';
      c.fillText('\u2190\u2192 ADJUST    X/SPACE ' + (this.stats[this.statIdx]==='regen'?'NEXT':'CONFIRM') + '    ESC BACK', W/2, py + ph - 8);
    } else if (this.phase === 'caste') {
      c.fillStyle = '#4f4';
      c.fillText('CHOOSE CASTE', W/2, py+14);
      c.font = '7px monospace';
      const cOut = this.regenOut(this.count);
      const cRoom = Math.max(0, C.DRONE_CAP - Game.drones.length);
      if (cOut > cRoom) {
        const rp = Math.sin(frame*0.18)*0.4+0.6;
        c.fillStyle = 'rgba(255,60,40,'+rp.toFixed(2)+')';
        c.fillText('SWARM FULL — ' + cRoom + ' new, ' + (cOut-cRoom) + ' → x' + C.OVERFLOW_BUFF + ' buff as...', W/2, py+24);
      } else {
        c.fillStyle = '#887744';
        c.fillText('breeding ' + cOut + ' drones as...', W/2, py+24);
      }
      for (let i = 0; i < 5; i++) {
        const sy = py + 38 + i * 22;
        const sel = i === this.casteIdx;
        const col = Drone.CASTES[this.casteKeys[i]].col;
        if (sel) {
          c.fillStyle = 'rgba(0,180,255,0.1)';
          c.fillRect(px + 8, sy - 7, pw - 16, 21);
          c.strokeStyle = col; c.lineWidth = 0.5;
          c.strokeRect(px + 8, sy - 7, pw - 16, 21);
        }
        c.textAlign = 'left';
        c.font = sel ? 'bold 8px monospace' : '7px monospace';
        c.fillStyle = sel ? col : '#665533';
        c.fillText(this.casteLabels[i], px + 16, sy);
        c.font = '6px monospace';
        c.fillStyle = sel ? '#998866' : '#554433';
        c.fillText(this.casteDescs[i], px + 16, sy + 9);
        c.textAlign = 'center';
      }
      c.fillStyle = '#556';
      c.font = '7px monospace';
      c.fillText('\u2191\u2193 SELECT    X/SPACE BREED    ESC BACK', W/2, py + ph - 8);
    }

    // Pulsing hex decorations
    const pulse = Math.sin(frame * 0.05) * 0.3 + 0.7;
    c.strokeStyle = this.emergency ? `rgba(255,60,60,${pulse*0.25})` : `rgba(0,180,255,${pulse * 0.2})`;
    c.lineWidth = 0.5;
    Spr._hex(c, px + 10, py + 10, 5); c.stroke();
    Spr._hex(c, px + pw - 10, py + 10, 5); c.stroke();
    Spr._hex(c, px + 10, py + ph - 10, 5); c.stroke();
    Spr._hex(c, px + pw - 10, py + ph - 10, 5); c.stroke();

    // First-time guided overlay (only until the player's first breed)
    if (Tutorial.active && !Tutorial.breedConfirmed && !this.emergency) {
      this._drawGuide(c, px, py, pw, ph, frame);
    }
  },

  // Guided-menu overlay: a red don't-run-out-of-workers warning. The per-option
  // explanations now play as a zoom-in cinematic when the menu first opens
  // (Cinematic.playBreedGuide), so no bottom box here.
  _drawGuide(c, px, py, pw, ph, frame) {
    const W = C.VIEW_W;
    const wp = Math.sin(frame*0.16)*0.4+0.6;
    c.textAlign = 'center';
    c.fillStyle = 'rgba(38,4,2,0.92)'; c.fillRect(W/2-152,1,304,15);
    c.strokeStyle = 'rgba(255,50,40,'+(0.45+wp*0.5).toFixed(2)+')'; c.lineWidth = 1; c.strokeRect(W/2-152,1,304,15);
    c.fillStyle = 'rgba(255,90,70,'+(0.6+wp*0.4).toFixed(2)+')'; c.font = 'bold 6px monospace';
    c.fillText("⚠ DON'T RUN LOW ON WORKERS — YOU'LL SPEND HP TO REBUILD ⚠", W/2, 11);
  }
};
