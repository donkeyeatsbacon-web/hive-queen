'use strict';
// ================================================================
//  HIVE QUEEN ENGINE v2.0 — Top-Down Hive Defense
//  Focused on the Queen character and her drone mechanics
//  Designed for Android Studio WebView import
// ================================================================

// ======================== CONSTANTS ========================
const C = {
  TILE: 16, ROOM_W: 22, ROOM_H: 15,
  get VIEW_W() { return this.ROOM_W * this.TILE },
  get VIEW_H() { return this.ROOM_H * this.TILE },
  MOVE_SPEED: 2.2, FRICTION: 0.82,
  INVINCIBLE_TIME: 50, KNOCKBACK: 3.5,
  DRONE_CAP: 100,
  OVERFLOW_BUFF: 2,      // each drone bred past the cap doubles a living drone of its caste
  OVERFLOW_BUFF_MAX: 8,  // a single drone can absorb at most this many-fold (3 doublings)
  COLORS: {
    queen: '#ddaa00', queenLight: '#ffee44', queenDark: '#aa7700',
    hive: '#8a6a20', hiveDark: '#5a4010', hiveLight: '#c09a30',
    honey: '#ffcc44', honeyDark: '#cc9922',
    invader: '#cc3333', invaderDark: '#882222',
    drone: '#eebb33', droneDark: '#aa8822',
    wax: '#d4b870', waxDark: '#a08840',
    bg: '#1a1408', bgLight: '#2a200e'
  }
};

// ======================== CANVAS ========================
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const mmCanvas = document.getElementById('minimap');
const mmCtx = mmCanvas.getContext('2d');

function resizeCanvas() {
  const maxH = window.innerHeight - (('ontouchstart' in window) ? 140 : 20);
  const s = Math.min(window.innerWidth / C.VIEW_W, maxH / C.VIEW_H);
  // 2x internal resolution: sprites stay pixel-crisp (plain rects scale
  // cleanly) but text rasterizes at double detail — far more readable
  canvas.width = C.VIEW_W*2; canvas.height = C.VIEW_H*2;
  canvas.style.width = Math.floor(C.VIEW_W * s) + 'px';
  canvas.style.height = Math.floor(C.VIEW_H * s) + 'px';
  ctx.imageSmoothingEnabled = false;
}
resizeCanvas(); window.addEventListener('resize', resizeCanvas);

// ======================== NATIVE BRIDGE ========================
const Bridge = {
  vibrate(ms) { try { if (window.AndroidBridge) window.AndroidBridge.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms) } catch(e) {} },
  save(d) { try { if (window.AndroidBridge) window.AndroidBridge.saveGame(JSON.stringify(d)); else localStorage.setItem('hive_queen_save', JSON.stringify(d)) } catch(e) {} },
  load() { try { if (window.AndroidBridge) { const d = window.AndroidBridge.loadGame(); return d ? JSON.parse(d) : null } return JSON.parse(localStorage.getItem('hive_queen_save')) } catch(e) { return null } },
  clear() { try { if (window.AndroidBridge) window.AndroidBridge.saveGame(''); localStorage.removeItem('hive_queen_save') } catch(e) {} }
};

// ======================== SOUND (procedural, Web Audio) ========================
const Sfx = {
  ctx: null, master: null, muted: false, _last: {},
  init() {
    try { this.muted = localStorage.getItem('hive_queen_muted') === '1' } catch(e) {}
    const unlock = () => {
      if (!this.ctx) {
        try {
          this.ctx = new (window.AudioContext || window.webkitAudioContext)();
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.5;
          this.master.connect(this.ctx.destination);
        } catch(e) {}
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    };
    ['keydown','touchstart','mousedown'].forEach(ev => window.addEventListener(ev, unlock));
  },
  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('hive_queen_muted', m ? '1' : '0') } catch(e) {}
    if (typeof Music !== 'undefined') Music.setMuted(m);
  },
  // Single oscillator tone with pitch sweep + exponential fade
  _tone(type, f0, f1, dur, vol, delay) {
    const t = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  // Band-passed noise burst (impacts, whooshes)
  _hiss(dur, vol, freq, delay) {
    const t = this.ctx.currentTime + (delay || 0);
    const n = (this.ctx.sampleRate * dur) | 0;
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + dur);
  },
  play(name) {
    if (!this.ctx || this.muted) return;
    const now = performance.now();
    if (this._last[name] && now - this._last[name] < 40) return; // anti-stack throttle
    this._last[name] = now;
    const s = this.sounds[name];
    if (s) { try { s.call(this) } catch(e) {} }
  },
  sounds: {
    sting()      { this._tone('square', 900, 300, 0.07, 0.12) },
    stingBig()   { this._tone('sawtooth', 500, 80, 0.12, 0.18); this._hiss(0.08, 0.12, 900) },
    hitEnemy()   { this._tone('triangle', 250, 60, 0.08, 0.22); this._hiss(0.05, 0.15, 1800) },
    droneHit()   { this._tone('square', 1400, 900, 0.03, 0.05) },
    enemyDie()   { this._tone('sawtooth', 400, 50, 0.22, 0.18); this._hiss(0.15, 0.14, 700, 0.02) },
    hurt()       { this._tone('square', 160, 40, 0.2, 0.25); this._hiss(0.12, 0.18, 400) },
    harvest()    { this._tone('sine', 520, 520, 0.07, 0.14); this._tone('sine', 780, 780, 0.09, 0.14, 0.07) },
    jelly()      { this._tone('sine', 800, 800, 0.06, 0.11); this._tone('sine', 1200, 1200, 0.06, 0.11, 0.06); this._tone('sine', 1600, 1600, 0.08, 0.11, 0.12) },
    pickup()     { this._tone('square', 660, 990, 0.07, 0.1) },
    hatch()      { this._tone('sine', 300, 900, 0.14, 0.13); this._tone('sine', 400, 1100, 0.14, 0.1, 0.07) },
    breed()      { this._tone('triangle', 200, 500, 0.2, 0.16); this._hiss(0.1, 0.06, 500, 0.05) },
    consume()    { this._tone('sine', 500, 150, 0.16, 0.14) },
    portal()     { this._tone('sine', 200, 800, 0.35, 0.12); this._hiss(0.35, 0.1, 600) },
    menuMove()   { this._tone('square', 700, 700, 0.025, 0.04) },
    menuSel()    { this._tone('square', 880, 1100, 0.06, 0.07) },
    menuOpen()   { this._tone('sine', 400, 700, 0.09, 0.09) },
    menuClose()  { this._tone('sine', 700, 400, 0.09, 0.09) },
    death()      { this._tone('sawtooth', 300, 40, 0.7, 0.22); this._hiss(0.4, 0.15, 300, 0.05) },
    bossRoar()   { this._tone('sawtooth', 90, 35, 0.5, 0.25); this._tone('square', 60, 30, 0.5, 0.15, 0.05); this._hiss(0.4, 0.12, 200, 0.1) },
    bossCharge() { this._tone('sawtooth', 200, 700, 0.15, 0.18); this._hiss(0.2, 0.15, 1200) },
    birdCry()    { this._tone('sawtooth', 1800, 500, 0.35, 0.12); this._tone('square', 1300, 400, 0.3, 0.07, 0.05) },
    reanimate()  { this._tone('sawtooth', 130, 55, 0.45, 0.2); this._tone('square', 90, 45, 0.4, 0.1, 0.08); this._hiss(0.3, 0.08, 350, 0.1) },
    shield()     { this._tone('sine', 600, 1200, 0.12, 0.14); this._tone('sine', 900, 1500, 0.1, 0.09, 0.06); this._hiss(0.08, 0.05, 2500) },
    discover()   { this._tone('square', 220, 110, 0.3, 0.16); this._tone('sine', 880, 660, 0.25, 0.1, 0.08); this._hiss(0.15, 0.06, 500, 0.05) },
    shieldPop()  { this._tone('sine', 1200, 500, 0.15, 0.15); this._hiss(0.1, 0.1, 1600) },
    fanfare()    { const n = [523, 659, 784, 1047]; n.forEach((f, i) => this._tone('triangle', f, f, 0.12, 0.13, i * 0.09)) }
  }
};
Sfx.init();

// ======================== MUSIC (ambient hive hum) ========================
const Music = {
  playing: false, intensity: 0, _nodes: null, _tension: null,
  start() {
    if (this.playing || !Sfx.ctx) return;
    const ctx = Sfx.ctx;
    const out = ctx.createGain(); out.gain.value = Sfx.muted ? 0 : 1; out.connect(Sfx.master);
    // Base hum: two detuned saws through a lowpass — the colony at rest
    const humGain = ctx.createGain(); humGain.gain.value = 0.045;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.5;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 55.6;
    o1.connect(lp); o2.connect(lp); lp.connect(humGain); humGain.connect(out);
    // Slow breathing LFO on the hum
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.015;
    lfo.connect(lfoG); lfoG.connect(humGain.gain);
    // Wing-buzz noise layer
    const n = (ctx.sampleRate * 2) | 0, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 220; bp.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0.012;
    noise.connect(bp); bp.connect(ng); ng.connect(out);
    // Tension layer: minor-third dyad with tremolo, silent until intensity rises
    const tGain = ctx.createGain(); tGain.gain.value = 0;
    const tlp = ctx.createBiquadFilter(); tlp.type = 'lowpass'; tlp.frequency.value = 900;
    const t1 = ctx.createOscillator(); t1.type = 'sawtooth'; t1.frequency.value = 110;
    const t2 = ctx.createOscillator(); t2.type = 'sawtooth'; t2.frequency.value = 130.8;
    t1.connect(tlp); t2.connect(tlp); tlp.connect(tGain); tGain.connect(out);
    const trem = ctx.createOscillator(); trem.frequency.value = 5.5;
    const tremG = ctx.createGain(); tremG.gain.value = 0.012;
    trem.connect(tremG); tremG.connect(tGain.gain);
    const sources = [o1, o2, lfo, noise, t1, t2, trem];
    sources.forEach(s => s.start());
    this._nodes = { out, sources }; this._tension = tGain;
    this.playing = true;
    this.setIntensity(this.intensity);
  },
  stop() {
    if (!this.playing) return;
    try { this._nodes.sources.forEach(s => s.stop()) } catch(e) {}
    try { this._nodes.out.disconnect() } catch(e) {}
    this.playing = false; this._nodes = null; this._tension = null;
  },
  setIntensity(v) {
    this.intensity = Math.max(0, Math.min(1, v));
    if (this._tension && Sfx.ctx) this._tension.gain.linearRampToValueAtTime(this.intensity * 0.05, Sfx.ctx.currentTime + 0.5);
  },
  setMuted(m) {
    if (this._nodes && Sfx.ctx) this._nodes.out.gain.linearRampToValueAtTime(m ? 0 : 1, Sfx.ctx.currentTime + 0.1);
  }
};

// ======================== INPUT ========================
const Input = {
  keys: {}, jp: {}, jr: {},
  init() {
    window.addEventListener('keydown', e => {
      if (!this.keys[e.code]) this.jp[e.code] = true;
      this.keys[e.code] = true;
      if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Escape','KeyE','KeyV','Tab'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; this.jr[e.code] = true });
    window.nativeKeyDown = c => { if (!this.keys[c]) this.jp[c] = true; this.keys[c] = true };
    window.nativeKeyUp = c => { this.keys[c] = false; this.jr[c] = true };
    this._touch();
  },
  _touch() {
    const bind = (id, kc) => {
      const b = document.getElementById(id); if (!b) return;
      const on = e => { e.preventDefault(); b.classList.add('active'); if (!this.keys[kc]) this.jp[kc] = true; this.keys[kc] = true };
      const off = e => { e.preventDefault(); b.classList.remove('active'); this.keys[kc] = false };
      b.addEventListener('touchstart', on, {passive:false});
      b.addEventListener('touchend', off, {passive:false});
      b.addEventListener('touchcancel', off, {passive:false});
    };
    bind('btn-left','KeyA'); bind('btn-right','KeyD');
    bind('btn-jump','Space'); bind('btn-attack','KeyX');
    if ('ontouchstart' in window) document.getElementById('touchControls').style.display = 'block';
  },
  held(c) { return !!this.keys[c] },
  pressed(c) { return !!this.jp[c] },
  // Queen moves on WASD; the swarm is steered with the arrow keys
  left()  { return this.held('KeyA') },
  right() { return this.held('KeyD') },
  up()    { return this.held('KeyW') },
  down()  { return this.held('KeyS') },
  swarmLeft()  { return this.held('ArrowLeft') },
  swarmRight() { return this.held('ArrowRight') },
  swarmUp()    { return this.held('ArrowUp') },
  swarmDown()  { return this.held('ArrowDown') },
  jump()  { return this.pressed('ArrowUp') || this.pressed('KeyW') },
  // Space stings AND injects (corpse proximity decides); X/Z consumes a drone
  attack(){ return this.pressed('Space')   || this.pressed('KeyE') },
  consume(){ return this.pressed('KeyX')   || this.pressed('KeyZ') },
  regenDrone(){ return this.pressed('KeyV') },
  flush() { this.jp = {}; this.jr = {} }
};
Input.init();
// Direct keydown listener for breed menu (bypasses Input system).
// Suppressed while a cinematic is playing so its Space presses page the
// cinematic instead of secretly driving the menu behind it.
window.addEventListener('keydown', e => {
  if (typeof BreedMenu !== 'undefined' && BreedMenu.active &&
      !(typeof Cinematic !== 'undefined' && Cinematic.active)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    BreedMenu._onKey(e.code);
  }
}, true); // capture phase — fires before everything else

// ======================== PARTICLE SYSTEM ========================
class Particles {
  constructor() { this.p = [] }
  emit(x, y, n, col, opts = {}) {
    for (let i = 0; i < n; i++) this.p.push({
      x, y, vx: (Math.random()-0.5) * (opts.speed||3),
      vy: (Math.random()-0.5) * (opts.speed||3) - (opts.up||0),
      life: opts.life||30, max: opts.life||30,
      sz: opts.size||2, col, grav: opts.grav ?? 0.04
    });
  }
  update() { this.p = this.p.filter(p => { p.x += p.vx; p.y += p.vy; p.vy += p.grav; return --p.life > 0 }) }
  draw(c) { this.p.forEach(p => { c.globalAlpha = p.life/p.max; c.fillStyle = p.col; c.fillRect(p.x|0, p.y|0, p.sz, p.sz) }); c.globalAlpha = 1 }
}

// ======================== PHYSICS ========================
const Phys = {
  getTile(tx, ty) {
    const r = Game.world.rooms[Game.world.curKey];
    if (!r || ty < 0 || ty >= (r.rh||C.ROOM_H) || tx < 0 || tx >= (r.rw||C.ROOM_W)) return 1;
    return r.tiles[ty][tx];
  },
  solid(tx, ty)   { const t = this.getTile(tx, ty); return t === 1 || t === 7 },
  plat(tx, ty)    { return false },
  hazard(tx, ty)  { return this.getTile(tx, ty) === 3 },
  overlap(a, b)   { return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y },
  moveX(e) {
    e.x += e.vx;
    const b = e.getBounds();
    for (let ty = (b.y/C.TILE)|0; ty <= ((b.y+b.h-1)/C.TILE)|0; ty++) {
      if (e.vx < 0) { const tx = (b.x/C.TILE)|0; if (this.solid(tx,ty)) { e.x = (tx+1)*C.TILE-1; e.vx = 0 } }
      if (e.vx > 0) { const tx = ((b.x+b.w)/C.TILE)|0; if (this.solid(tx,ty)) { e.x = tx*C.TILE-e.w; e.vx = 0 } }
    }
  },
  moveY(e) {
    e.y += e.vy;
    const b = e.getBounds();
    for (let tx = (b.x/C.TILE)|0; tx <= ((b.x+b.w-1)/C.TILE)|0; tx++) {
      if (e.vy > 0) { const ty = ((b.y+b.h)/C.TILE)|0; if (this.solid(tx,ty)) { e.y = ty*C.TILE-e.h; e.vy = 0 } }
      if (e.vy < 0) { const ty = (b.y/C.TILE)|0; if (this.solid(tx,ty)) { e.y = (ty+1)*C.TILE; e.vy = 0 } }
    }
  },
  checkHazards(e) {
    const b = e.getBounds();
    for (let tx = (b.x/C.TILE)|0; tx <= ((b.x+b.w-1)/C.TILE)|0; tx++)
      for (let ty = (b.y/C.TILE)|0; ty <= ((b.y+b.h-1)/C.TILE)|0; ty++)
        if (this.hazard(tx,ty)) return true;
    return false;
  }
};

// ======================== SPRITE DRAWING ========================
const Spr = {
  // Honeycomb helper
  _hex(c, cx, cy, r) {
    c.beginPath();
    for(let i=0;i<6;i++){const a=Math.PI/3*i-Math.PI/6;c.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r)}
    c.closePath();
  },
  // Room palettes
  _pal(k) {
    const P={
      '0,0':{wall:'#4a3a18',wH:'#5a4820',wL:'#2e2210',comb:'#6a5220',cH:'#8a6a2a',bg1:'#1a1408',bg2:'#1e1808',acc:'#ffcc44',honey:'rgba(255,200,60,0.12)'},
      '1,0':{wall:'#3a3018',wH:'#4a3e20',wL:'#28200e',comb:'#5a4a22',cH:'#7a6228',bg1:'#161008',bg2:'#1a1408',acc:'#ddaa33',honey:'rgba(220,180,50,0.08)'},
      '2,0':{wall:'#2e2818',wH:'#3a3420',wL:'#1e1a0c',comb:'#4a4020',cH:'#5a5028',bg1:'#100c04',bg2:'#140e06',acc:'#aa8822',honey:'rgba(180,140,40,0.06)'},
      '3,0':{wall:'#3a2e20',wH:'#4a3a28',wL:'#2a2010',comb:'#5a4428',cH:'#7a5a30',bg1:'#181008',bg2:'#1c140a',acc:'#cc9944',honey:'rgba(200,160,80,0.10)'},
      '0,1':{wall:'#382a14',wH:'#483818',wL:'#241c0a',comb:'#584418',cH:'#785a20',bg1:'#120c04',bg2:'#160e06',acc:'#eebb44',honey:'rgba(240,180,40,0.10)'},
      // — NEW ROOMS —
      '-1,0':{wall:'#3a2818',wH:'#4a3620',wL:'#241608',comb:'#5a3e1a',cH:'#7a5424',bg1:'#100804',bg2:'#140a06',acc:'#bb8833',honey:'rgba(200,150,40,0.08)'}, // Ancient Hive — dark amber
      '0,-1':{wall:'#2c3a2a',wH:'#3a4a36',wL:'#181c16',comb:'#3e5a3a',cH:'#5a7a52',bg1:'#0a1008',bg2:'#0e140a',acc:'#88cc66',honey:'rgba(120,200,80,0.08)'}, // Sky Tunnel — mossy green
      '1,-1':{wall:'#4a3820',wH:'#5e4628',wL:'#2c2010',comb:'#7a5a30',cH:'#a07840',bg1:'#1c1408',bg2:'#22180a',acc:'#ffdd66',honey:'rgba(255,220,80,0.14)'}, // Royal Gardens — bright golden
      '4,0':{wall:'#3a2820',wH:'#4a3628',wL:'#221610',comb:'#5a3e2a',cH:'#7a5638',bg1:'#140a06',bg2:'#180e08',acc:'#cc7744',honey:'rgba(220,140,80,0.08)'}, // Outer Tunnel — rust
      '5,0':{wall:'#1e1818',wH:'#2c2424',wL:'#0e0a0a',comb:'#3a2c2c',cH:'#5a3838',bg1:'#0a0606',bg2:'#0e0808',acc:'#cc4444',honey:'rgba(220,80,80,0.10)'}, // Wasp Nest — blood red
      '1,1':{wall:'#3a3422',wH:'#4a4430',wL:'#22200e',comb:'#5a5028',cH:'#7a6e34',bg1:'#181408',bg2:'#1c180a',acc:'#eecc44',honey:'rgba(240,200,60,0.16)'}, // Pollen Vaults — pollen yellow
      '2,1':{wall:'#28201c',wH:'#36302a',wL:'#181210',comb:'#3a2e26',cH:'#5a4636',bg1:'#0c0806',bg2:'#100a08',acc:'#aa6644',honey:'rgba(180,100,60,0.06)'}, // Larva Pits — pink-grub
      '3,1':{wall:'#2a3038',wH:'#384048',wL:'#161a20',comb:'#3a4658',cH:'#586a80',bg1:'#08100c',bg2:'#0c1410',acc:'#66aacc',honey:'rgba(100,180,220,0.10)'}, // Crystal Combs — icy blue
      '4,1':{wall:'#2a2018',wH:'#382c20',wL:'#16100c',comb:'#42301c',cH:'#5e442a',bg1:'#0a0604',bg2:'#0e0806',acc:'#886633',honey:'rgba(140,100,50,0.06)'}, // Forgotten Brood — sepia
      '0,2':{wall:'#1c1820',wH:'#28242e',wL:'#0e0c14',comb:'#2a2438',cH:'#42385a',bg1:'#06040c',bg2:'#0a0810',acc:'#9966dd',honey:'rgba(160,100,220,0.10)'}, // Underdeep — violet
      '-1,1':{wall:'#241e16',wH:'#302820',wL:'#120e0a',comb:'#322a1c',cH:'#4a3e2a',bg1:'#080604',bg2:'#0a0806',acc:'#776644',honey:'rgba(140,120,70,0.05)'}, // Abandoned Comb — faded umber
      '2,-1':{wall:'#1e2c34',wH:'#2a3a44',wL:'#101a20',comb:'#2a3e4e',cH:'#3e5a70',bg1:'#060c10',bg2:'#081014',acc:'#55aacc',honey:'rgba(80,170,220,0.10)'}, // Flooded Cell — drowned teal
      '5,-1':{wall:'#2e1a14',wH:'#3e2820',wL:'#180c08',comb:'#4a2a1e',cH:'#6a4030',bg1:'#0e0604',bg2:'#120806',acc:'#ee6633',honey:'rgba(240,120,60,0.10)'}  // Throne Approach — ember
    };
    return P[k]||P['0,0'];
  },
  // Themed background. The gradient + honeycomb grid are static per room, so
  // they're baked once to an offscreen 2x canvas and blitted each frame
  // (was ~300 hex path+stroke ops per frame). Only the pollen stays dynamic.
  _bgCache: {},
  drawBg(c, roomKey, frame, cx, cy) {
    const p=this._pal(roomKey);
    let cache=this._bgCache[roomKey];
    if(!cache){
      cache=document.createElement('canvas'); cache.width=C.VIEW_W*2; cache.height=C.VIEW_H*2;
      const bc=cache.getContext('2d'); bc.setTransform(2,0,0,2,0,0);
      const bg=bc.createLinearGradient(0,0,0,C.VIEW_H);
      bg.addColorStop(0,p.bg1);bg.addColorStop(1,p.bg2);
      bc.fillStyle=bg;bc.fillRect(0,0,C.VIEW_W,C.VIEW_H);
      const hR=12,hW=hR*1.732,hH=hR*2;
      for(let row=-1;row<C.VIEW_H/(hH*0.75)+1;row++)for(let col=-1;col<C.VIEW_W/hW+1;col++){
        const ox=row%2===0?0:hW/2, hx=col*hW+ox, hy=row*hH*0.75, sd=(col*7+row*13)%17;
        this._hex(bc,hx,hy,hR-1);
        if(sd<3){bc.fillStyle=p.honey;bc.fill()}
        bc.strokeStyle='rgba(80,60,20,0.06)'; bc.lineWidth=0.5; bc.stroke();  // baked mid-shimmer
      }
      this._bgCache[roomKey]=cache;
    }
    // Anchor to the camera so the backdrop fills the whole viewport as the
    // queen scrolls (drawBg runs inside translate(-camX,-camY), so drawing at
    // world (camX,camY) lands at screen origin). cx,cy = camera world pos.
    cx=cx||0; cy=cy||0;
    c.drawImage(cache,cx,cy,C.VIEW_W,C.VIEW_H);
    // Floating pollen (cheap, stays dynamic)
    c.save();
    for(let i=0;i<10;i++){
      const dx=(Math.sin(frame*0.006+i*2.3)*0.5+0.5)*C.VIEW_W;
      const dy=(Math.cos(frame*0.004+i*1.9)*0.5+0.5)*C.VIEW_H;
      c.globalAlpha=Math.sin(frame*0.012+i)*0.15+0.1;
      c.fillStyle=p.acc;c.fillRect(cx+dx,cy+dy,1,1);
      if(i<4)c.fillRect(cx+dx+1,cy+dy,1,1);
    }
    c.globalAlpha=1;c.restore();
  },
  tile(c, x, y, t, roomKey, frame) {
    const tx=x*C.TILE,ty=y*C.TILE;
    const p=this._pal(roomKey||'0,0');
    const sd=(x*7+y*13+x*y)%23;
    switch(t) {
      case 1: { // Hive wall — honeycomb textured
        c.fillStyle=p.wall;c.fillRect(tx,ty,C.TILE,C.TILE);
        this._hex(c,tx+8,ty+8,7);c.fillStyle=p.comb;c.fill();
        this._hex(c,tx+8,ty+8,7);c.strokeStyle=p.wL;c.lineWidth=1;c.stroke();
        this._hex(c,tx+8,ty+8,4);c.fillStyle=p.cH;c.globalAlpha=0.3;c.fill();c.globalAlpha=1;
        c.fillStyle=p.wL;c.fillRect(tx,ty,C.TILE,2);
        c.fillStyle=p.wH;c.globalAlpha=0.3;c.fillRect(tx,ty+14,C.TILE,2);c.globalAlpha=1;
        if(sd<4){c.fillStyle='rgba(255,200,60,0.18)';c.fillRect(tx+5+sd,ty+5,3,6)}
        if(sd>18){c.fillStyle='rgba(60,30,0,0.3)';c.fillRect(tx+3+sd%5,ty+2+sd%4,2,2)}
        break;
      }
      case 2: { // Wax platform
        c.fillStyle='#9a8050';c.fillRect(tx,ty,C.TILE,6);
        c.fillStyle='#b09060';c.fillRect(tx,ty,C.TILE,2);
        c.fillStyle='#8a7040';c.fillRect(tx,ty+4,C.TILE,2);
        c.fillStyle='#c0a068';c.globalAlpha=0.4;
        c.fillRect(tx+2,ty+1,2,1);c.fillRect(tx+7,ty+1,3,1);c.fillRect(tx+13,ty+1,2,1);
        c.globalAlpha=1;
        if(sd%3===0){c.fillStyle='rgba(200,170,80,0.35)';c.fillRect(tx+4+sd%8,ty+6,2,3+sd%3)}
        break;
      }
      case 3: { // Spike hazard — propolis thorns
        c.fillStyle='#5a2a18';
        for(let i=0;i<4;i++){const sx=tx+i*4;c.beginPath();c.moveTo(sx,ty+C.TILE);c.lineTo(sx+2,ty+5);c.lineTo(sx+4,ty+C.TILE);c.fill()}
        c.fillStyle='rgba(200,80,40,0.4)';for(let i=0;i<4;i++)c.fillRect(tx+i*4+1,ty+5,2,2);
        c.fillStyle='#3a1a0a';c.fillRect(tx,ty+13,C.TILE,3);
        break;
      }
      case 4: { // Honey cell — healing
        const glow=Math.sin(Date.now()/400)*0.25+0.75;
        this._hex(c,tx+8,ty+8,7);c.fillStyle=`rgba(255,200,60,${glow*0.7})`;c.fill();
        c.strokeStyle=`rgba(255,220,100,${glow*0.5})`;c.lineWidth=1;c.stroke();
        this._hex(c,tx+8,ty+8,4);c.fillStyle=`rgba(255,240,140,${glow*0.5})`;c.fill();
        c.fillStyle=`rgba(255,255,200,${Math.sin(Date.now()/200+x)*0.3})`;c.fillRect(tx+6,ty+4,2,2);
        const by=ty+3+Math.sin(Date.now()/600+x*2)*2;
        c.fillStyle=`rgba(255,240,180,${glow*0.4})`;c.beginPath();c.arc(tx+8,by,1.5,0,Math.PI*2);c.fill();
        // colorblind cue: crisp hexagonal (angular) outline — distinct silhouette from the round jelly droplet
        this._hex(c,tx+8,ty+8,5.5);c.strokeStyle=`rgba(255,235,150,${0.55+glow*0.35})`;c.lineWidth=1.5;c.stroke();
        break;
      }
      case 5: break;
      case 6: { // Hive debris
        c.fillStyle='#2a1e0a';c.fillRect(tx+1,ty+11,14,5);
        c.fillStyle='#3a2e14';c.fillRect(tx+3,ty+10,4,2);c.fillRect(tx+10,ty+10,3,2);
        c.fillStyle='#4a3a1a';c.fillRect(tx+2+sd%4,ty+9,2,2);
        c.fillStyle='rgba(200,160,60,0.15)';c.fillRect(tx+5,ty+12,3,2);
        break;
      }
      case 7: { // Reinforced wall — propolis hardened
        c.fillStyle='#4a3a1a';c.fillRect(tx,ty,C.TILE,C.TILE);
        this._hex(c,tx+8,ty+8,7);c.fillStyle='#5a4a28';c.fill();
        c.strokeStyle='#6a5a30';c.lineWidth=1.5;c.stroke();
        this._hex(c,tx+8,ty+8,4);c.strokeStyle='#7a6a38';c.lineWidth=1;c.stroke();
        c.fillStyle='rgba(120,90,30,0.4)';c.fillRect(tx+3,ty+3,2,2);c.fillRect(tx+11,ty+11,2,2);
        break;
      }
      case 8: { // Hive entrance
        c.fillStyle='#4a3a18';c.fillRect(tx+2,ty,12,C.TILE);
        c.fillStyle='#5a4a28';c.fillRect(tx+3,ty+1,10,C.TILE-2);
        c.fillStyle='#aa8830';c.fillRect(tx+7,ty+5,2,6);
        c.fillStyle='#ccaa40';c.fillRect(tx+7,ty+4,2,2);
        const dg=Math.sin(Date.now()/300)*0.15+0.2;
        c.fillStyle=`rgba(220,170,0,${dg})`;c.fillRect(tx+1,ty,14,C.TILE);
        break;
      }
      case 11: { // Flood water — slows the queen
        const wv=Math.sin(Date.now()/500+x*1.3+y*0.7)*0.1;
        c.fillStyle='rgba(30,70,110,0.75)';c.fillRect(tx,ty,C.TILE,C.TILE);
        c.fillStyle=`rgba(70,140,200,${0.25+wv})`;c.fillRect(tx,ty+2+Math.sin(Date.now()/400+x*2)*1.5,C.TILE,2);
        c.fillStyle=`rgba(120,190,240,${0.15+wv})`;c.fillRect(tx+3+((x*7+y*13)%6),ty+9+Math.sin(Date.now()/350+y)*1.5,5,1);
        break;
      }
      case 9: { // Royal jelly — a ROUND cell + droplet (colorblind-distinct from honeycomb's hexagon)
        const rg=Math.sin(Date.now()/200)*0.3+0.7;
        c.beginPath();c.arc(tx+8,ty+8,7,0,Math.PI*2);c.fillStyle=`rgba(180,120,255,${rg*0.5})`;c.fill();
        c.strokeStyle=`rgba(205,155,255,${0.45+rg*0.3})`;c.lineWidth=1.3;c.stroke();
        // bright inner droplet (round body + teardrop point)
        c.fillStyle=`rgba(238,214,255,${0.6+rg*0.35})`;
        c.beginPath();c.arc(tx+8,ty+9,3,0,Math.PI*2);c.fill();
        c.beginPath();c.moveTo(tx+8,ty+3.5);c.lineTo(tx+5.6,ty+8);c.lineTo(tx+10.4,ty+8);c.closePath();c.fill();
        c.fillStyle=`rgba(255,255,255,${0.4+Math.sin(Date.now()/150+x*3)*0.25})`;c.fillRect(tx+7,ty+6,1,1);
        break;
      }
      case 10: { // Hex portal
        const hp=Math.sin(Date.now()/300)*0.2+0.6;
        c.fillStyle=`rgba(10,8,4,${hp})`;
        this._hex(c,tx+8,ty+8,7);c.fill();
        c.strokeStyle=`rgba(180,140,40,${hp*0.6})`;c.lineWidth=1.5;c.stroke();
        // Inner glow
        c.fillStyle=`rgba(100,80,30,${Math.sin(Date.now()/150)*0.15+0.2})`;
        c.beginPath();c.arc(tx+8,ty+8,3,0,Math.PI*2);c.fill();
        // Pulsing ring
        c.strokeStyle=`rgba(220,170,40,${Math.sin(Date.now()/200)*0.2+0.15})`;
        c.lineWidth=0.5;c.beginPath();c.arc(tx+8,ty+8,5,0,Math.PI*2);c.stroke();
        break;
      }
      case 11: { // Pollen deposit
        c.fillStyle='rgba(220,180,40,0.2)';
        c.beginPath();c.moveTo(tx,ty+C.TILE);c.lineTo(tx+4,ty+8);c.lineTo(tx+12,ty+8);c.lineTo(tx+C.TILE,ty+C.TILE);c.fill();
        c.fillStyle='rgba(240,200,60,0.3)';c.fillRect(tx+5,ty+10,6,4);
        c.fillStyle=`rgba(255,240,100,${Math.sin(Date.now()/300+sd)*0.25+0.15})`;c.fillRect(tx+7,ty+9,2,1);
        break;
      }
      case 12: { // Propolis patch
        c.fillStyle='rgba(50,30,10,0.6)';c.fillRect(tx+2,ty+2,12,12);
        c.fillStyle='rgba(80,50,15,0.4)';c.fillRect(tx+4,ty+4,8,8);
        c.fillStyle='rgba(100,70,20,0.25)';c.fillRect(tx+6,ty+6,4,4);
        break;
      }
      case 13: { // Egg cell
        const pulse=Math.sin(Date.now()/350+sd)*0.2+0.8;
        this._hex(c,tx+8,ty+8,6);c.fillStyle=`rgba(240,220,180,${pulse*0.35})`;c.fill();
        c.strokeStyle=`rgba(200,180,120,${pulse*0.25})`;c.lineWidth=0.8;c.stroke();
        c.fillStyle=`rgba(255,240,200,${pulse*0.4})`;c.beginPath();c.ellipse(tx+8,ty+9,2,3,0,0,Math.PI*2);c.fill();
        break;
      }
    }
  },

  queen(c, p, f) {
    c.save(); c.translate(p.x|0, p.y|0);
    if (p.facing < 0) { c.scale(-1,1); c.translate(-14,0) }
    const t = f;
    const pulse = Math.sin(t*0.08)*0.3+0.7;
    // Top-down body oval
    c.fillStyle='#8a7020';
    c.beginPath();c.ellipse(7,7,5,6,0,0,Math.PI*2);c.fill();
    // Armor plates
    c.fillStyle='#556';c.fillRect(3,4,8,2);c.fillRect(3,9,8,2);
    c.fillStyle=C.COLORS.queen;c.fillRect(4,6,6,3);
    // Circuit glow
    c.fillStyle=`rgba(0,200,255,${pulse*0.35})`;c.fillRect(5,5,1,1);c.fillRect(8,5,1,1);c.fillRect(6,10,2,1);
    // Stripes
    c.fillStyle='#334';c.fillRect(3,6,1,1);c.fillRect(10,6,1,1);
    // Head
    c.fillStyle='#667';c.fillRect(4,0,6,4);
    c.fillStyle='#778';c.fillRect(5,1,4,2);
    // Visor
    const ep=Math.sin(t*0.12)*0.3+0.7;
    c.fillStyle=`rgba(0,220,255,${ep})`;c.fillRect(6,1,4,2);
    c.fillStyle='#0ff';c.fillRect(6+((t>>3)%3),1,1,1);
    // Crown
    c.fillStyle='#889';c.fillRect(4,-1,6,1);
    c.fillStyle=`rgba(255,200,0,${pulse})`;c.fillRect(5,-2,1,1);c.fillRect(7,-2,1,1);c.fillRect(9,-2,1,1);
    // Wings (top-down spread)
    const wo=Math.sin(t*0.5)*1;
    c.fillStyle=`rgba(100,200,255,${0.2+pulse*0.1})`;
    c.beginPath();c.ellipse(-1+wo,5,4,3,0.3,0,Math.PI*2);c.fill();
    c.beginPath();c.ellipse(15-wo,5,4,3,-0.3,0,Math.PI*2);c.fill();
    c.fillStyle='#667';c.fillRect(0,4+wo,1,3);c.fillRect(13,4-wo,1,3);
    // Stinger
    if (p.attacking) {
      if(p.desperate){
        c.fillStyle='#633';c.fillRect(4,12,6,3);
        c.fillStyle=`rgba(255,60,60,${0.7+pulse*0.3})`;c.fillRect(5,14,4,5);
        c.fillStyle='#f44';c.fillRect(5,19,4,1);
      } else {
        c.fillStyle='#556';c.fillRect(5,12,4,3);
        c.fillStyle=`rgba(0,200,255,${0.7+pulse*0.3})`;c.fillRect(6,14,2,4);
        c.fillStyle='#0ef';c.fillRect(6,17,2,1);
      }
    } else {
      c.fillStyle='#556';c.fillRect(6,12,2,2);
      c.fillStyle=`rgba(0,180,220,${pulse*0.4})`;c.fillRect(6,13,2,1);
    }
    c.restore();
  },

  enemy(c, x, y, type, frame, hp, maxHp) {
    c.save(); c.translate(x|0, y|0);
    if (type === 'wasp') {
      const wo = Math.sin(frame*0.5)*2;
      c.fillStyle='rgba(200,180,40,0.3)';c.fillRect(0,2+wo,5,4);c.fillRect(11,2+wo,5,4);
      c.fillStyle='#ddcc00';c.fillRect(4,4,8,7);c.fillStyle='#111';c.fillRect(4,6,8,1);c.fillRect(4,8,8,1);
      c.fillStyle='#ddcc00';c.fillRect(5,1,6,4);c.fillStyle='#111';c.fillRect(6,2,2,2);c.fillRect(8,2,2,2);
      c.fillStyle='#fff';c.fillRect(6,2,1,1);c.fillRect(8,2,1,1);
      c.fillStyle='#aa8800';c.fillRect(6,11,2,3);
    } else if (type === 'beetle') {
      const sq = Math.sin(frame/10)*0.5;
      c.fillStyle='#2a2a30';c.fillRect(3,5,10,9);
      c.fillStyle='#1a1a22';c.fillRect(4,6,8,7);
      c.fillStyle='rgba(100,100,140,0.3)';c.fillRect(5,6,3,2);
      c.fillStyle='#2a2a30';c.fillRect(5,3,6,4);
      c.fillStyle='#444';c.fillRect(6,4,2,1);c.fillRect(8,4,2,1);
      c.fillStyle='#333';c.fillRect(2,8,2,1);c.fillRect(12,8,2,1);c.fillRect(1,10,2,1);c.fillRect(13,10,2,1);
    } else if (type === 'moth') {
      const wo = Math.sin(frame*0.3)*3;
      c.fillStyle='rgba(180,170,150,0.4)';c.fillRect(-1,2+wo,7,6);c.fillRect(10,2+wo,7,6);
      c.fillStyle='rgba(160,150,130,0.25)';c.fillRect(0,3+wo,5,4);c.fillRect(11,3+wo,5,4);
      c.fillStyle='#b0a890';c.fillRect(5,4,6,6);
      c.fillStyle='#c0b8a0';c.fillRect(6,2,4,4);
      c.fillStyle='#332211';c.fillRect(7,3,1,1);c.fillRect(9,3,1,1);
      c.fillStyle='#998877';c.fillRect(6,0,1,3);c.fillRect(9,0,1,3);
      c.fillStyle='rgba(180,170,150,0.2)';c.fillRect(6,10,4,2);
    } else if (type === 'hornet') {
      const wo = Math.sin(frame*0.4)*2;
      c.fillStyle='rgba(220,140,40,0.3)';c.fillRect(-1,1+wo,6,5);c.fillRect(11,1+wo,6,5);
      c.fillStyle='#dd8800';c.fillRect(3,3,10,9);
      c.fillStyle='#111';c.fillRect(3,5,10,1);c.fillRect(3,7,10,1);c.fillRect(3,9,10,1);
      c.fillStyle='#dd8800';c.fillRect(4,0,8,5);
      c.fillStyle='#111';c.fillRect(5,1,3,2);c.fillRect(9,1,3,2);
      c.fillStyle='#ff4400';c.fillRect(6,1,1,1);c.fillRect(10,1,1,1);
      c.fillStyle='#993300';c.fillRect(6,12,4,3);c.fillRect(7,14,2,2);
    } else if (type === 'mite') {
      c.fillStyle='#8b3a2a';c.fillRect(2,5,12,9);
      c.fillStyle='#6b2a1a';c.fillRect(3,6,10,7);
      c.fillStyle='#9b4a3a';c.fillRect(4,4,8,3);
      c.fillStyle='#5b1a0a';c.fillRect(5,8,2,2);c.fillRect(9,8,2,2);
      c.fillStyle='#222';c.fillRect(5,5,2,1);c.fillRect(9,5,2,1);
      c.fillStyle='#6b2a1a';
      const lp=Math.sin(frame*0.1);
      c.fillRect(1,8+lp,2,1);c.fillRect(13,8-lp,2,1);
      c.fillRect(0,10-lp,2,1);c.fillRect(14,10+lp,2,1);
      c.fillRect(1,12+lp,2,1);c.fillRect(13,12-lp,2,1);
    }
    // Health bar
    if (hp < maxHp) {
      c.fillStyle='rgba(0,0,0,0.5)';c.fillRect(-1,-3,18,3);
      const pct = Math.max(0, hp/maxHp);
      c.fillStyle = pct > 0.5 ? '#4a4' : pct > 0.25 ? '#aa4' : '#a44';
      c.fillRect(-1,-3,18*pct,3);
    }
    c.restore();
  },

  drone(c, d) {
    if (!d.alive) return;
    const wo = Math.sin(d.frame*0.6);
    const pulse = Math.sin(d.frame*0.1)*0.3+0.7;
    // Mechanical wings — small angular with energy glow
    const CS = (typeof Drone!=='undefined'&&Drone.CASTES[d.caste])||{col:'#00ccff'};
    const wingA = d.state==='attack' ? `rgba(255,100,50,${0.35+pulse*0.15})` :
                  d.state==='burrow' ? `rgba(100,255,100,${0.35+pulse*0.15})` :
                  `rgba(80,180,255,${0.25+pulse*0.1})`;
    c.fillStyle=wingA;
    c.fillRect(d.x-3, d.y+wo-1, 3, 2); c.fillRect(d.x+4, d.y+wo-1, 3, 2);
    // Wing struts
    c.fillStyle='#556'; c.fillRect(d.x-1, d.y+wo, 1, 1); c.fillRect(d.x+4, d.y+wo, 1, 1);
    // Metal body
    c.fillStyle='#667'; c.fillRect(d.x, d.y, 4, 3);
    // Armor plate stripe — caste colour when idle
    c.fillStyle = d.state==='attack' ? '#aa6600' : d.state==='burrow' ? '#66aa00' : (d.caste&&d.caste!=='worker'?CS.col:'#8a7020');
    c.fillRect(d.x, d.y+1, 4, 1);
    // LED indicator — caste colour
    c.fillStyle = d.state==='attack' ? `rgba(255,80,30,${pulse})` :
                  d.state==='burrow' ? `rgba(80,255,50,${pulse})` : CS.col;
    c.globalAlpha = d.state==='attack'||d.state==='burrow' ? 1 : pulse;
    c.fillRect(d.x+1, d.y, 2, 1);
    c.globalAlpha = 1;
    // Tiny thruster glow
    c.fillStyle=`rgba(0,150,255,${0.15+Math.sin(d.frame*0.3)*0.1})`;
    c.fillRect(d.x+1, d.y+3, 2, 1);
    // Overflow-buffed drones wear a pulsing gold aura — brighter the more they've absorbed
    if((d.buffMul||1)>1){
      const lv=Math.min(3,Math.round(Math.log2(d.buffMul)));  // 1 (x2) .. 3 (x8)
      c.strokeStyle=`rgba(255,205,50,${0.2+lv*0.18+pulse*0.15})`; c.lineWidth=0.5;
      c.strokeRect(d.x-1.5, d.y-1.5, 7, 6);
      c.fillStyle=`rgba(255,228,120,${0.25+pulse*0.2})`;
      c.fillRect(d.x-1,d.y-1,1,1); c.fillRect(d.x+4,d.y-1,1,1);
      c.fillRect(d.x-1,d.y+3,1,1); c.fillRect(d.x+4,d.y+3,1,1);
    }
    // Committed squads fly a little gold pennant
    if(d.committed){c.fillStyle='#ffaa00';c.fillRect(d.x+1,d.y-3,2,2)}
  }
};

// ======================== ROYAL LINEAGE (meta-progression) ========================
// Persistent across runs — its own storage key, untouched by Bridge.clear().
const Lineage = {
  data: {points:0, up:{}},
  DEFS: [
    {key:'brood', label:'ROYAL BROOD',   desc:'+2 starting drones',        max:5, costs:[5,8,12,17,23]},
    {key:'yield', label:'FERTILE LINE',  desc:'+5% starting yield',        max:4, costs:[6,10,15,21]},
    {key:'hp',    label:'THICK CARAPACE',desc:'+1 starting max HP',        max:3, costs:[8,14,22]},
    {key:'venom', label:'POTENT VENOM',  desc:'+10% starting queen ATK',   max:3, costs:[6,11,18]},
    {key:'jelly', label:'JELLY AFFINITY',desc:'+2 starting royal jelly',   max:3, costs:[4,7,11]}
  ],
  load() { try { const d=JSON.parse(localStorage.getItem('hive_queen_lineage')); if(d&&typeof d.points==='number')this.data=d } catch(e) {} },
  save() { try { localStorage.setItem('hive_queen_lineage', JSON.stringify(this.data)) } catch(e) {} },
  lvl(k) { return this.data.up[k]||0 },
  award(n) { this.data.points+=n; this.save() },
  // Points for a finished run: kills, levels, exploration, and a big victory bonus
  runPoints(victory) {
    const s=Game.stats||{kills:0};
    const rooms=Game.queen.visited?Game.queen.visited.size:1;
    const base=Math.floor(s.kills/5) + (Game.level-1)*2 + (rooms-1) + (victory?15:0);
    return Math.max(1, Math.round(base*Difficulty.get().lpMul));
  },
  buy(i) {
    const d=this.DEFS[i], l=this.lvl(d.key);
    if(l>=d.max) return false;
    const c=d.costs[l];
    if(this.data.points<c) return false;
    this.data.points-=c; this.data.up[d.key]=l+1; this.save();
    return true;
  }
};
Lineage.load();

// ======================== DIFFICULTY ========================
const Difficulty = {
  mode: 'queen',
  DEFS: {
    worker:  {label:'WORKER',  desc:'gentle — death respawns the colony, corpses linger', corpseMul:1.5, extraEnemies:0, eliteChance:0.08, lpMul:1,   respawn:true},
    queen:   {label:'QUEEN',   desc:'the true hive experience',                            corpseMul:1,   extraEnemies:0, eliteChance:0.10, lpMul:1,   respawn:false},
    empress: {label:'EMPRESS', desc:'brutal — more invaders and elites, fleeting corpses. +50% lineage', corpseMul:0.5, extraEnemies:2, eliteChance:0.18, lpMul:1.5, respawn:false}
  },
  get() { return this.DEFS[this.mode] || this.DEFS.queen },
  set(m) {
    if(!this.DEFS[m]) return;
    this.mode = m;
    try { localStorage.setItem('hive_queen_difficulty', m) } catch(e) {}
    if (typeof refreshDiffUI === 'function') refreshDiffUI();
  },
  load() { try { const m = localStorage.getItem('hive_queen_difficulty'); if (m && this.DEFS[m]) this.mode = m } catch(e) {} }
};
Difficulty.load();

// ======================== CINEMATIC CARDS ========================
// A reusable frozen card sequence (the caste showcase, the drone-cap
// explainer, ...). While active the hive is paused. Page with Space; HOLD X
// to skip the whole thing — which permanently turns OFF tutorials AND
// new-enemy cutaways.
const Cinematic = {
  active:false, cards:[], idx:0, t:0, skipHold:0, onDone:null,
  DUR:1080, SKIP:54,   // ~18s per card auto-advance; ~0.9s hold to skip
  _mm(show){ const mm=document.getElementById('minimap'); if(mm)mm.style.display=show?'':'none'; },
  play(cards, onDone){
    if(!cards||!cards.length){ if(onDone)onDone(false); return; }
    this.active=true; this.cards=cards; this.idx=0; this.t=0; this.skipHold=0; this.onDone=onDone||null;
    this._mm(false);
  },
  _finish(skipped){
    this.active=false; this.cards=[]; this._mm(true);
    const cb=this.onDone; this.onDone=null;
    if(cb) cb(!!skipped);
  },
  _next(){ this.idx++; this.t=0; Sfx.play('menuSel'); if(this.idx>=this.cards.length) this._finish(false); },
  _skip(){
    // Opt out entirely: kill tutorials AND new-enemy cutaways for good
    try{
      localStorage.setItem('hive_queen_tutorial_done','1');
      localStorage.setItem('hive_queen_intros_off','1');
      localStorage.setItem('hive_queen_cap_seen','1');
    }catch(e){}
    Bestiary.introsOff=true;
    Tutorial.active=false;
    Game.showPopup('TUTORIALS & CUTAWAYS OFF');
    this._finish(true);
  },
  update(){
    if(!this.active) return;
    this.t++;
    if(Input.held('KeyX')){ if(++this.skipHold>=this.SKIP){ this._skip(); return } }
    else this.skipHold=0;
    const dur=(this.cards[this.idx]||{}).dur||this.DUR;
    if(this.t>18&&(Input.pressed('Space')||Input.pressed('KeyZ')||Input.pressed('Enter')||Input.pressed('KeyE'))) this._next();
    else if(this.t>dur) this._next();
  },
  draw(c){
    if(!this.active) return;
    const card=this.cards[this.idx]; if(!card) return;
    if(card.render) card.render(c, this.t);
    this._chrome(c);
  },
  _chrome(c){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const pulse=Math.sin(this.t*0.12)*0.3+0.7;
    c.save(); c.textAlign='center';
    if(this.t>18){
      c.fillStyle='rgba(221,170,0,'+pulse.toFixed(2)+')'; c.font='bold 7px monospace';
      c.fillText(this.idx>=this.cards.length-1?'SPACE — CONTINUE':'SPACE — NEXT', cx, H-16);
    }
    // hold-X-to-skip meter, top of screen
    const frac=Math.min(1,this.skipHold/this.SKIP);
    c.fillStyle=frac>0?'#ff6644':'#6a4a28'; c.font='6px monospace';
    c.fillText(frac>0?'SKIPPING…':'HOLD X TO SKIP ALL', cx, 9);
    if(frac>0){ c.fillStyle='rgba(60,20,10,0.9)'; c.fillRect(cx-30,12,60,3); c.fillStyle='#ff5533'; c.fillRect(cx-30,12,60*frac,3); }
    if(this.cards.length>1){
      const dw=this.cards.length*6-3;
      for(let i=0;i<this.cards.length;i++){
        c.fillStyle=i<this.idx?'#8a6a28':i===this.idx?'rgba(221,170,0,'+pulse.toFixed(2)+')':'#3a3018';
        c.fillRect(cx-dw/2+i*6,H-8,3,3);
      }
    }
    c.restore();
  },
  // ---- Card renderers ----
  drawCasteCard(c, card, t){
    const col=(Drone.CASTES[card.caste]||{}).col||'#ddaa00';
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16);
    c.save();
    c.fillStyle='rgba(6,4,2,0.94)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#886622';
    c.fillText('MEET YOUR SWARM', cx, 22);
    c.globalAlpha=0.16*ease; c.fillStyle=col; c.beginPath(); c.arc(cx,74,36,0,Math.PI*2); c.fill();
    c.globalAlpha=0.45*ease; c.strokeStyle=col; c.lineWidth=1; c.beginPath(); c.arc(cx,74,32,0,Math.PI*2); c.stroke();
    c.globalAlpha=1;
    Tutorial._spr(c, card.caste, cx, 74, 9*(0.5+0.5*ease), t);
    c.fillStyle=col; c.font='bold 12px monospace'; c.fillText(card.name, cx, 118);
    c.fillStyle='#aa8855'; c.font='7px monospace'; c.fillText(card.role, cx, 130);
    c.fillStyle='#ccb488'; c.font='7px monospace';
    let ly=148; for(const ln of card.lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  // Opening lore card: who the Queen is and why she breeds from corpses
  drawIntroCard(c, t){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16);
    c.save();
    c.fillStyle='rgba(6,4,2,0.94)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#886622';
    c.fillText('THE HIVE QUEEN', cx, 22);
    // cybernetic gold halo + zoomed queen sprite
    c.globalAlpha=0.16*ease; c.fillStyle='#ddaa00'; c.beginPath(); c.arc(cx,72,36,0,Math.PI*2); c.fill();
    c.globalAlpha=0.45*ease; c.strokeStyle='#ffcc44'; c.lineWidth=1; c.beginPath(); c.arc(cx,72,32,0,Math.PI*2); c.stroke();
    c.globalAlpha=1;
    c.save(); c.imageSmoothingEnabled=false;
    const sc=6*(0.5+0.5*ease);
    c.translate(cx,72); c.scale(sc,sc); c.translate(-7,-7);
    Spr.queen(c, {x:0,y:0,facing:1}, t);
    c.restore();
    c.fillStyle='#ddaa00'; c.font='bold 12px monospace'; c.fillText('A CYBERNETIC BROOD-MOTHER', cx, 118);
    c.fillStyle='#ccb488'; c.font='7px monospace';
    const lines=[
      'You are a machine, not a mother —',
      'you cannot breed on your own.',
      'To grow the hive you SEED the CORPSES',
      'of slain insects, hatching new drones',
      'from the fallen. Death feeds the swarm.'
    ];
    let ly=134; for(const ln of lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  drawCapCard(c, t){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16);
    const pulse=Math.sin(t*0.18)*0.35+0.6;
    c.save();
    c.fillStyle='rgba(8,3,2,0.95)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#aa5533';
    c.fillText('THE SWARM IS FULL', cx, 22);
    // red pulsing cap ring behind a worker drone
    c.globalAlpha=(0.2+pulse*0.25)*ease; c.fillStyle='#ff3322'; c.beginPath(); c.arc(cx,74,36,0,Math.PI*2); c.fill();
    c.globalAlpha=(0.5+pulse*0.3)*ease; c.strokeStyle='#ff4433'; c.lineWidth=1.5; c.beginPath(); c.arc(cx,74,32,0,Math.PI*2); c.stroke();
    c.globalAlpha=1;
    Tutorial._spr(c, 'worker', cx, 74, 9*(0.5+0.5*ease), t);
    c.fillStyle='rgba(255,70,50,'+(0.6+pulse*0.4).toFixed(2)+')'; c.font='bold 12px monospace';
    c.fillText(C.DRONE_CAP+' / '+C.DRONE_CAP+'   MAX', cx, 118);
    c.fillStyle='#cc9977'; c.font='7px monospace';
    const lines=[
      'Your hive is capped at '+C.DRONE_CAP+' drones.',
      'No NEW drones hatch beyond this.',
      'But surplus you breed is not wasted —',
      'each one DOUBLES a living drone of that',
      'caste. Temporary: it dies with the drone.'
    ];
    let ly=134; for(const ln of lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  // Shared resource-showcase card: a big pulsing honeycomb/jelly hex + blurb
  _resourceCard(c, t, opts){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16), br=1+0.05*Math.sin(t*0.09);
    c.save();
    c.fillStyle='rgba(6,4,2,0.94)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#886622';
    c.fillText('KNOW YOUR RESOURCES', cx, 22);
    c.save(); c.translate(cx,74); c.scale(br,br);
    Spr._hex(c,0,0,26*ease); c.fillStyle=opts.fill; c.fill();
    Spr._hex(c,0,0,26*ease); c.strokeStyle=opts.dark; c.lineWidth=2; c.stroke();
    Spr._hex(c,0,0,14*ease); c.strokeStyle=opts.light; c.lineWidth=1; c.stroke();
    c.restore();
    c.fillStyle=opts.light; c.font='bold 12px monospace'; c.fillText(opts.name, cx, 118);
    c.fillStyle='#aa8855'; c.font='7px monospace'; c.fillText(opts.role, cx, 130);
    c.fillStyle='#ccb488'; c.font='7px monospace';
    let ly=148; for(const ln of opts.lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  drawHoneyCard(c, t){
    this._resourceCard(c, t, {name:'HONEYCOMB', role:'the hive’s food store', fill:'#e0a020', dark:'#8a5810', light:'#ffcc44', lines:[
      'Harvesting honey also HEALS you 1 HP.',
      'It feeds and grows your colony.',
      'Enemies will RAID your comb —',
      'guard your stores or lose them.']});
  },
  drawJellyCard(c, t){
    this._resourceCard(c, t, {name:'ROYAL JELLY', role:'precious hive currency', fill:'#9a4ecc', dark:'#5a2a80', light:'#cc88ff', lines:[
      'Press V — spend 1 to breed a drone.',
      'Press C — spend 3 for a JELLY SHELL',
      'that blocks the next 2 hits.',
      'Rare: harvest and spend it wisely.']});
  },
  drawConsumeCard(c, t){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16);
    c.save();
    c.fillStyle='rgba(6,4,2,0.94)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#448899';
    c.fillText('CONSUME A DRONE', cx, 22);
    // drone  →  a heart that pops in
    Tutorial._spr(c, 'worker', cx-36, 74, 8*(0.5+0.5*ease), t);
    c.fillStyle='#66aacc'; c.font='bold 14px monospace'; c.fillText('→', cx, 79);
    const he=Math.max(0, Math.min(1,(t-24)/16));
    if(he>0){
      const s=12*he, hx=cx+34, hy=74;
      c.fillStyle='#ff4455';
      c.beginPath();
      c.moveTo(hx, hy+s*0.9);
      c.bezierCurveTo(hx-s, hy-s*0.4, hx-s*0.5, hy-s, hx, hy-s*0.3);
      c.bezierCurveTo(hx+s*0.5, hy-s, hx+s, hy-s*0.4, hx, hy+s*0.9);
      c.fill();
      if(he>0.6){ c.fillStyle='#44ff88'; c.font='bold 8px monospace'; c.fillText('+1 HP', hx, hy+22); }
    }
    c.fillStyle='#88bbcc'; c.font='bold 12px monospace'; c.fillText('EAT TO HEAL', cx, 118);
    c.fillStyle='#ccb488'; c.font='7px monospace';
    const lines=[
      'Press X to eat a drone: heal 1 HP.',
      'At full health, gain +1 MAX HP instead.',
      'You choose which caste to spend —',
      'but SOLDIERS refuse to be eaten.'
    ];
    let ly=134; for(const ln of lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  // One card per breed-menu option: zoom in on its glyph and explain it + cost
  BREED_EFFECT: ['Breed brand-new drones.','+1% drone health.','+1% drone damage.','+1% drone armour.','+1% drone speed.','+1% your sting damage.','+1% your armour.','+1% breeding output.'],
  playBreedGuide(){
    const cards=BreedMenu.labels.map((lb,i)=>({dur:this.DUR, render:(c,t)=>this.drawBreedZoom(c,t,i)}));
    this.play(cards);
  },
  // Zoom the camera into one breed-menu option box at a time (over the real,
  // dimmed menu) with its effect and cost. The game/menu is frozen meanwhile.
  drawBreedZoom(c, t, i){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/14);
    const col=BreedMenu.colors[i], icon=BreedMenu.icons[i], name=BreedMenu.labels[i];
    c.save();
    c.fillStyle='rgba(6,4,2,0.88)'; c.fillRect(0,0,W,H);   // dim the real menu behind
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#886622';
    c.fillText('THE BREED MENU — WHAT EACH OPTION DOES', cx, 18);
    // the option's box, zoomed in (grows from small toward full size)
    const bw=232*(0.35+0.65*ease), bh=40*(0.35+0.65*ease), bx=cx-bw/2, by=64;
    c.fillStyle='rgba(0,180,255,0.08)'; c.fillRect(bx,by,bw,bh);
    c.strokeStyle=col; c.lineWidth=2; c.strokeRect(bx,by,bw,bh);
    if(ease>0.45){
      c.textAlign='left';
      c.fillStyle=col; c.font='bold 22px monospace'; c.fillText(icon, bx+16, by+bh/2+8);
      c.font='bold 13px monospace'; c.fillText(name, bx+48, by+bh/2+5);
      c.textAlign='center';
    }
    c.fillStyle='#ddc699'; c.font='8px monospace'; c.fillText(this.BREED_EFFECT[i], cx, by+bh+22);
    c.fillStyle='#e6b84a'; c.font='7px monospace';
    c.fillText(i===0?'Costs the WORKERS you invest to hatch them.':'Costs WORKERS now — most return after hatching.', cx, by+bh+38);
    c.restore();
  }
};

// ======================== TUTORIAL (first run only) ========================
// Opens with a frozen caste showcase (via Cinematic), then hands off to the
// hands-on 'steps' that advance on the player's real actions.
const Tutorial = {
  active:false, phase:'intro',
  step:0, timer:0, moved:0, _lx:0, _ly:0, breedConfirmed:false, consumed:false, breedGuideShown:false, _stance0:null,
  CASTE_CARDS:[
    {caste:'worker',  name:'WORKER',  role:'the backbone of the hive', lines:[
      'Fights alongside the swarm.',
      'The ONLY caste you can SPEND on upgrades.',
      'Breed them in bulk — cheap and plentiful.',
      '(Any caste but soldiers can be eaten to heal.)']},
    {caste:'soldier', name:'SOLDIER', role:'shock trooper', lines:[
      '2x attack damage, +1 HP.',
      'Charges in ahead of the swarm.',
      "Refuses to be eaten.",
      'Permanent — cannot be spent.']},
    {caste:'nurse',   name:'NURSE',   role:'field medic', lines:[
      'Does not fight.',
      'Slowly heals the queen —',
      'more nurses heal faster.',
      'Permanent — cannot be spent.']},
    {caste:'forager', name:'FORAGER', role:'gatherer', lines:[
      'Does not fight.',
      'Auto-harvests nearby honey',
      'and royal jelly for you.',
      'Permanent — cannot be spent.']},
    {caste:'guard',   name:'GUARD',   role:'bodyguard', lines:[
      'Wide orbit shield, +1 HP.',
      'Intercepts threats first,',
      'guarding the queen.',
      'Permanent — cannot be spent.']}
  ],
  STEPS:[
    'MOVE YOUR QUEEN WITH W A S D',
    'PRESS SPACE TO STING',
    'FLY TO A GLOWING COMB — YOUR FORAGERS GATHER IT',
    'YOUR DRONES FIGHT FOR YOU — SLAY THE INTRUDER',
    'PRESS SPACE ON A CORPSE — SPEND WORKERS TO UPGRADE',
    'ONLY WORKERS CAN BE SPENT — GUARD YOUR SPECIALISTS',
    'PRESS X TO EAT A DRONE — PICK A CASTE, GAIN A HEART',
    'HOLD THE ARROW KEYS — SEND THE SWARM OUT',
    'PRESS 2 — COMMAND HALF THE SWARM (1-5 SPLITS)',
    'PRESS 6 — SELECT YOUR SOLDIERS (7-0: OTHER CASTES)',
    'RALLY THEM OUT (ARROWS) · PRESS + TO COMMIT THE SQUAD',
    'THE SQUAD ACTS ON ITS OWN — PRESS − TO RECALL IT',
    'PRESS TAB — SWARM STANCE: DEFEND / HUNT / HARVEST',
    'STEER THE SWARM ONTO THE QUEEN TO REJOIN · V · C'
  ],
  start() {
    try { if(localStorage.getItem('hive_queen_tutorial_done')) return } catch(e) {}
    this.active=true; this.phase='intro';
    this.step=0; this.timer=0; this.moved=0; this.breedConfirmed=false; this.consumed=false; this.breedGuideShown=false; this._stance0=null;
    const cards=[{dur:Cinematic.DUR, render:(c,t)=>Cinematic.drawIntroCard(c,t)}]
      .concat(this.CASTE_CARDS.map(cd=>({dur:Cinematic.DUR, render:(c,t)=>Cinematic.drawCasteCard(c,cd,t)})));
    Cinematic.play(cards, skipped=>{ if(!skipped) this._beginSteps(); });
  },
  _beginSteps() {
    this.phase='steps'; this.step=0; this.timer=0; this.moved=0;
    this._lx=Game.queen.x; this._ly=Game.queen.y;
  },
  complete() {
    this.active=false;
    try { localStorage.setItem('hive_queen_tutorial_done','1') } catch(e) {}
    Game.showPopup('THE HIVE IS YOURS, MY QUEEN');
    Sfx.play('fanfare');
  },
  _advance() { this.step++; this.timer=0; Sfx.play('menuSel'); if(this.step>=this.STEPS.length) this.complete() },
  // Fake drone used to render a caste sprite large on the showcase cards
  _spr(c, caste, cx, cy, sc, frame) {
    c.save(); c.imageSmoothingEnabled=false;
    c.translate(cx,cy); c.scale(sc,sc);
    Spr.drone(c,{alive:true,x:-2,y:-1.5,frame:frame||0,state:'orbit',caste:caste,committed:false,buffMul:1});
    c.restore();
  },
  update() {
    if(!this.active||this.phase!=='steps') return;
    const q=Game.queen, s=Game.stats||{};
    switch(this.step) {
      case 0:
        this.moved+=Math.abs(q.x-this._lx)+Math.abs(q.y-this._ly);
        this._lx=q.x; this._ly=q.y;
        if(this.moved>=90) this._advance();
        break;
      case 1: if(q.attackTimer>0) this._advance(); break;
      case 2: if((s.honey||0)>0||(s.jelly||0)>0) this._advance(); break;
      case 3: if((s.kills||0)>0) this._advance(); break;
      case 4: if(this.breedConfirmed) this._advance(); break;
      case 5: if(++this.timer>300) this._advance(); break;   // hold on the worker lesson (~5s)
      case 6: {  // eat a drone — advance when done, or skip if nothing edible is around
        const canEat=Game.drones.some(d=>d.alive&&d.state==='orbit'&&d.caste!=='soldier');
        if(this.consumed || (!canEat && ++this.timer>120)) this._advance();
        break;
      }
      case 7: if(Game.swarm&&!Game.swarm.attached&&++this.timer>40) this._advance(); break;
      case 8: if(Game.swarmSel&&Game.swarmSel.div===2) this._advance(); break;
      case 9: if(Game.swarmSel&&Game.swarmSel.caste) this._advance(); break;   // any caste counts — no softlock if soldiers died
      case 10: if(Game.drones.some(d=>d.alive&&d.committed)) this._advance(); break;
      case 11: if(!Game.drones.some(d=>d.alive&&d.committed)) this._advance(); break;  // − or room change
      case 12:  // pheromone stance — advance once the player cycles it (long fallback so it can't softlock)
        if(this._stance0==null) this._stance0=Game.stance;
        if(Game.stance!==this._stance0 || ++this.timer>1200) this._advance();
        break;
      case 13: if(++this.timer>420) this._advance(); break;
    }
  },
  draw(c) {
    if(!this.active||this.phase!=='steps') return;
    const txt=this.STEPS[this.step];
    const pulse=Math.sin(Game.gameFrame*0.08)*0.25+0.75;
    c.save();
    c.fillStyle='rgba(5,4,2,0.75)';
    c.fillRect(C.VIEW_W/2-120,24,240,22);
    c.strokeStyle='rgba(180,140,20,0.4)';c.lineWidth=1;
    c.strokeRect(C.VIEW_W/2-120,24,240,22);
    c.font='bold 7px monospace';c.textAlign='center';
    c.fillStyle=`rgba(221,170,0,${pulse})`;
    c.fillText(txt,C.VIEW_W/2,34);
    // progress dots (centred for any step count)
    const dotsW=this.STEPS.length*6-3;
    for(let i=0;i<this.STEPS.length;i++){
      c.fillStyle=i<this.step?'#8a6a28':i===this.step?`rgba(221,170,0,${pulse})`:'#3a3018';
      c.fillRect(C.VIEW_W/2-dotsW/2+i*6,40,3,3);
    }
    c.restore();
  }
};

// ======================== BESTIARY ========================
// Discovery record persists across runs (its own storage key).
const Bestiary = {
  seen: {},
  introsOff: false,   // set when the player holds X to skip a cinematic
  ORDER: ['moth','wasp','robber','beetle','zombiefly','zombie','mite','hornet','bird','hornetQueen'],
  INFO: {
    moth:       {name:'WAX MOTH',          desc:'Fragile, but hungry for wax. It will eat your honeycomb if you let it flutter free.'},
    wasp:       {name:'YELLOW JACKET WASP',desc:'It has no interest in your honey. It hunts the queen — you. Never let it get close.'},
    robber:     {name:'ROBBER BEE',        desc:'A thief from a rival hive. It grabs comb and runs for the portals — cut it down before it escapes.'},
    beetle:     {name:'SMALL HIVE BEETLE', desc:'Armoured scavenger. Slow, stubborn, and it will strip your stores tile by tile.'},
    zombiefly:  {name:'ZOMBIE FLY',        desc:'It ignores the living and seeds the dead. Breed from an infected corpse before the timer runs out — or meet what rises.'},
    zombie:     {name:'ZOMBIFIED DRONE',   desc:'A stolen child of the hive. It knows only one path: toward its queen. End its misery.'},
    mite:       {name:'VARROA MITE',       desc:'A bloated parasite that hunts your soft drones — it devours foragers and nurses. Tough as old wax; shield your support castes and kill it fast.'},
    hornet:     {name:'GIANT HORNET',      desc:'The raider that empties hives. Hits twice as hard as anything you have met. Respect it.'},
    bird:       {name:'BEE-EATER',         desc:'Death from above. Watch the shadow: it tracks, then locks. Move the moment it locks.'},
    hornetQueen:{name:'THE HORNET QUEEN',  desc:'The rival monarch. Her brood answers her call and her charge shatters wax. Slay her, and the hive is safe.'}
  },
  load() {
    try { const d=JSON.parse(localStorage.getItem('hive_queen_bestiary')); if(d&&typeof d==='object')this.seen=d } catch(e) {}
    try { this.introsOff = !!localStorage.getItem('hive_queen_intros_off') } catch(e) {}
  },
  save() { try { localStorage.setItem('hive_queen_bestiary', JSON.stringify(this.seen)) } catch(e) {} },
  mark(t) { if(!this.seen[t]){ this.seen[t]=true; this.save() } }
};
Bestiary.load();

// ======================== PHEROMONE STANCES ========================
// Tab cycles the swarm's posture. Nurses ignore stances entirely.
const STANCES = {
  defend:  {label:'DEFEND',  desc:'the swarm shields the queen',            orbitMul:0.8,  rangeMul:1},
  hunt:    {label:'HUNT',    desc:'the swarm ranges far and strikes first', orbitMul:1.15, rangeMul:2.5},
  harvest: {label:'HARVEST', desc:'the swarm gathers what it can',          orbitMul:1,    rangeMul:0.5, gather:true}
};

// ======================== DRONE STATS ========================
const DroneStats = {
  droneHp: 1,      // drone hit points multiplier
  droneAtk: 1,     // drone damage multiplier
  droneDef: 1,     // drone damage reduction
  droneSpd: 1,     // drone movement speed
  queenAtk: 1,     // queen stinger damage multiplier
  queenDef: 1,     // queen damage reduction
  count: 1.2,      // breeding yield multiplier
  reset() { this.droneHp=1;this.droneAtk=1;this.droneDef=1;this.droneSpd=1;this.queenAtk=1;this.queenDef=1;this.count=1.2; }
};

// ======================== BREED MENU ========================
const BreedMenu = {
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
    if (!isEmergency && typeof Tutorial!=='undefined' && Tutorial.active && !Tutorial.breedGuideShown && !Bestiary.introsOff) {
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
    if (typeof Tutorial!=='undefined' && Tutorial.active && !Tutorial.breedConfirmed && !this.emergency) {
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

// ======================== CONSUME MENU ========================
// Popped when the queen eats a drone: pick which available caste to spend.
// Soldiers are never listed (they refuse to be eaten).
const ConsumeMenu = {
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

// ======================== ENTITIES ========================

class Drone {
  constructor(owner, caste) {
    this.owner = owner; this.x = owner.x+7; this.y = owner.y+7;
    this.caste = caste || 'worker';
    const CS = Drone.CASTES[this.caste] || Drone.CASTES.worker;
    this.alive = true; this.hp = Math.max(1, Math.round(DroneStats.droneHp)) + CS.hpBonus;
    this.angle = Math.random()*Math.PI*2;
    this.dist = (10+Math.random()*18) * CS.orbitMul;
    this.speed = 0.025+Math.random()*0.02;
    this.frame = Math.random()*60|0;
    this.attackTarget = null; this.burrowTarget = null; this.forageTarget = null;
    this.forageCd = 0; this.station = null;
    this.committed = false; this.commitX = 0; this.commitY = 0;
    this.buffMul = 1;  // temporary overflow-buff multiplier; dies with the drone, never persisted
    this.state = 'orbit';
  }
  update(enemies, corpses) {
    if (!this.alive) return; this.frame++;
    const CS = Drone.CASTES[this.caste] || Drone.CASTES.worker;
    // Centre of this drone's world: its commit anchor, rally station, or the queen
    const cx = this.committed ? this.commitX : this.station ? this.station.x : this.owner.x+7;
    const cy = this.committed ? this.commitY : this.station ? this.station.y : this.owner.y+7;
    if (this.state==='burrow' && this.burrowTarget) {
      const dx=this.burrowTarget.x+8-this.x, dy=this.burrowTarget.y+8-this.y;
      const d=Math.hypot(dx,dy);
      if (d>3) { const sm=DroneStats.droneSpd; this.x+=dx/d*3*sm; this.y+=dy/d*3*sm }
      else {
        this.burrowTarget.breeding=true; this.burrowTarget.dronesInside++;
        this.alive=false;
        Game.particles.emit(this.burrowTarget.x+8,this.burrowTarget.y+8,4,C.COLORS.honey,{speed:1,life:12,sz:1});
      }
      return;
    }
    if (this.state==='attack') {
      if (!this.attackTarget||!this.attackTarget.alive) { this.attackTarget=null; this.state='orbit' }
      else {
        const dx=this.attackTarget.x+8-this.x, dy=this.attackTarget.y+8-this.y;
        const d=Math.hypot(dx,dy);
        const rush=CS.rush||1;  // soldiers charge in ahead of the workers
        if (d>3) { const sm=DroneStats.droneSpd; this.x+=dx/d*2.5*sm*rush; this.y+=dy/d*2.5*sm*rush }
      }
      return;
    }
    const stance = STANCES[Game.stance] || STANCES.defend;
    // Foragers gather always; in HARVEST stance the rest of the swarm pitches in
    // (nurses never; committed non-foragers hunt instead of gathering)
    const gatherer = this.caste==='forager' || (!this.committed && stance.gather && this.caste!=='nurse');
    if (gatherer) {
      if (this.forageCd>0) this.forageCd--;
      if (this.state==='forage' && this.forageTarget) {
        const t=this.forageTarget;
        const room=Game.world.rooms[Game.world.curKey];
        if (!room || room.tiles[t.ty][t.tx]!==t.tile) { this.forageTarget=null; this.state='orbit' }
        else {
          const px=t.tx*C.TILE+8, py=t.ty*C.TILE+8;
          const dx=px-this.x, dy=py-this.y, d=Math.hypot(dx,dy);
          if (d>3) { const sm=DroneStats.droneSpd; this.x+=dx/d*2*sm; this.y+=dy/d*2*sm }
          else {
            room.tiles[t.ty][t.tx]=0;
            if (t.tile===4) { Game.honey=Math.min(Game.honey+8,Game.maxHoney); if(Game.stats)Game.stats.honey+=8; Game.addFloat(px,py-4,'+8','#fc4'); Game._playOnce('hive_queen_honey_seen',(gc,gt)=>Cinematic.drawHoneyCard(gc,gt)) }
            else { Game.royalJelly+=2; if(Game.stats)Game.stats.jelly+=2; Game.addFloat(px,py-4,'+2','#b6f'); Game._playOnce('hive_queen_jelly_seen',(gc,gt)=>Cinematic.drawJellyCard(gc,gt)) }
            Game.particles.emit(px,py,8,t.tile===4?'#ffcc44':'#bb66ff',{speed:2,up:1,life:15,sz:2});
            this.forageTarget=null; this.state='orbit';
            this.forageCd = this.caste==='forager' ? 180 : 320;  // true foragers are quickest
          }
          return;
        }
      }
      if (this.state==='orbit' && this.forageCd<=0 && this.frame%30===0) {
        // Scan for a resource tile near the queen
        const room=Game.world.rooms[Game.world.curKey];
        if (room) {
          // Foragers have sharper eyes for resources than makeshift gatherers;
          // committed foragers roam from wherever they are and see furthest
          const qtx=((this.committed?this.x:cx)/C.TILE)|0, qty=((this.committed?this.y:cy)/C.TILE)|0;
          const R=this.committed?16:(this.caste==='forager'?13:8);
          const rW=room.rw||C.ROOM_W, rH=room.rh||C.ROOM_H;
          let best=null,bd=1e9;
          for(let ty=Math.max(0,qty-R);ty<=Math.min(rH-1,qty+R);ty++)
            for(let tx=Math.max(0,qtx-R);tx<=Math.min(rW-1,qtx+R);tx++){
              const t=room.tiles[ty][tx];
              if(t===4||t===9){const dd=Math.hypot(tx-qtx,ty-qty);if(dd<bd){bd=dd;best={tx,ty,tile:t}}}
            }
          if (best) { this.forageTarget=best; this.state='forage'; return }
        }
      }
    }
    // Look for nearby enemies (fighting castes only; stance scales the leash;
    // committed squads hunt the whole room)
    if (CS.fights && !this.attackTarget) {
      const CMD=this.committed?1e9:CS.range*stance.rangeMul, CMDsq=CMD*CMD;
      let bestSq=Infinity;
      enemies.forEach(e => { if (!e.alive) return;
        const ax=e.x+8-cx, ay=e.y+8-cy, dqSq=ax*ax+ay*ay;  // squared distances — no sqrt in the hot loop
        if (dqSq<CMDsq) { const bx=e.x-this.x, by=e.y-this.y, ddSq=bx*bx+by*by; if(ddSq<bestSq){bestSq=ddSq;this.attackTarget=e} }
      });
      if (this.attackTarget) { this.state='attack'; return }
    }
    // Orbit the station (or the queen)
    this.angle+=this.speed;
    const od=this.dist*stance.orbitMul;
    const tx=cx+Math.cos(this.angle)*od;
    const ty=cy+Math.sin(this.angle)*od;
    this.x+=(tx-this.x)*0.1; this.y+=(ty-this.y)*0.1;
  }
  takeDamage(dmg) {
    const reduced = Math.max(1, Math.round(dmg / (DroneStats.droneDef * (this.buffMul||1))));
    this.hp -= reduced;
    if (this.hp <= 0) { this.alive = false; return true; }
    return false;
  }
  getBounds() { return {x:this.x-2,y:this.y-2,w:4,h:4} }
}
// Caste table: fights = enters attack state; range = engage distance from queen
Drone.CASTES = {
  worker:  {col:'#00ccff', hpBonus:0, atkMul:1, orbitMul:1,   fights:true,  range:65},
  soldier: {col:'#ff4433', hpBonus:1, atkMul:2, orbitMul:1,   fights:true,  range:115, rush:1.35},
  nurse:   {col:'#44ff88', hpBonus:0, atkMul:0, orbitMul:0.7, fights:false, range:0},
  forager: {col:'#ffcc44', hpBonus:0, atkMul:0, orbitMul:1,   fights:false, range:0},
  guard:   {col:'#5588ff', hpBonus:1, atkMul:1, orbitMul:1.8, fights:true,  range:95}
};

class Corpse {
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

class Pickup {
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

class Enemy {
  constructor(d) {
    this.type=d.type;this.x=d.x;this.y=d.y;this.w=16;this.h=16;
    this.patrolL=d.patrolL;this.patrolR=d.patrolR;
    this.dir=d.dir||1;this.alive=true;this.frame=Math.random()*60|0;
    this.vx=0;this.vy=0;this.invincible=0;
    this.hitTimer=0;
    const stats = Enemy.TYPES[d.type] || {};
    this.hp=d.hp||stats.hp||2;this.maxHp=this.hp;
    this.speed=d.speed||stats.speed||0.6;
    this.damage=d.damage||stats.damage||1;
    this.flying=stats.flying||false;
    this.xpValue=stats.xp||10;
    this.loot=stats.loot||['honey'];
    this.targetRes=stats.targetRes||false;
    this.huntsSupport=stats.huntsSupport||false;   // mite: hunts forager/nurse drones
    this.aggro=false;
  }
  update() {
    if(!this.alive)return;this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    let spd=this.speed;
    // Aggression scales with fewer drones — 0 drones = max aggro
    const orbitDrones = Game.drones.filter(d=>d.alive&&d.state==='orbit').length;
    const aggroChance = orbitDrones === 0 ? 1.0 : Math.max(0.1, 1.0 - orbitDrones / 30);
    const qx = Game.queen.x + 7, qy = Game.queen.y + 7;
    const dx = qx - (this.x + 8), dy = qy - (this.y + 8);
    const dist = Math.hypot(dx, dy);
    const detectRange = orbitDrones === 0 ? 200 : Math.max(60, 150 - orbitDrones * 3);
    // Find nearest resource to raid
    let resTx=-1,resTy=-1,resDist=999;
    if(this.targetRes){
      const room=Game.world.rooms[Game.world.curKey];
      if(room){const rH=room.rh||C.ROOM_H,rW=room.rw||C.ROOM_W;for(let ry=0;ry<rH;ry++)for(let rx=0;rx<rW;rx++){
        const t=room.tiles[ry][rx];
        if(t===4||t===9){const rd=Math.hypot(rx*C.TILE+8-this.x-8,ry*C.TILE+8-this.y-8);if(rd<resDist){resDist=rd;resTx=rx;resTy=ry}}
      }}
    }
    // Support-eater (mite): lock onto the nearest forager/nurse drone
    let preyDrone=null;
    if(this.huntsSupport){
      let best=1e9;
      for(const d of Game.drones){
        if(!d.alive||(d.caste!=='forager'&&d.caste!=='nurse'))continue;
        const pd=Math.hypot(d.x-(this.x+8),d.y-(this.y+8));
        if(pd<best){best=pd;preyDrone=d}
      }
    }
    // Targeting: wasps always target queen; others target resources first, queen if aggro'd
    const isWasp = this.type === 'wasp';
    const wantsQueen = isWasp || this.aggro;
    const chasingQueen = wantsQueen && dist < detectRange;
    const chasingRes = !chasingQueen && resTx >= 0 && resDist < 250;
    let tx=0,ty=0,chasing=false;
    if(this.huntsSupport&&preyDrone){tx=preyDrone.x-(this.x+8);ty=preyDrone.y-(this.y+8);chasing=true;spd*=2.2}
    else if(chasingQueen){tx=dx;ty=dy;chasing=true;spd*=(1+aggroChance*0.7)}
    else if(chasingRes){tx=resTx*C.TILE+8-this.x-8;ty=resTy*C.TILE+8-this.y-8;chasing=true;spd*=1.1}
    else if(this.huntsSupport&&dist<detectRange*1.6){tx=dx;ty=dy;chasing=true;spd*=1.2}  // no soft prey — creep at the queen
    // 2D top-down movement
    if(chasing){
      const cd=Math.hypot(tx,ty);
      if(cd>5){this.x+=(tx/cd)*spd;this.y+=(ty/cd)*spd}
    }else{
      this.x+=this.dir*spd;
      this.y+=Math.sin(this.frame*0.03)*0.3;
    }
    // Wall collision
    const etx1=((this.x+2)/C.TILE)|0,etx2=((this.x+this.w-2)/C.TILE)|0;
    const ety1=((this.y+2)/C.TILE)|0,ety2=((this.y+this.h-2)/C.TILE)|0;
    for(let ty=ety1;ty<=ety2;ty++)for(let tx=etx1;tx<=etx2;tx++){
      if(Phys.solid(tx,ty)){
        const cx=tx*C.TILE+8,cy=ty*C.TILE+8,ex=this.x+8,ey=this.y+8;
        if(Math.abs(ex-cx)>Math.abs(ey-cy)){this.x+=(ex<cx?-1:1)*2;this.dir*=-1}
        else this.y+=(ey<cy?-1:1)*2;
      }
    }
    if(!chasing){if(this.x<=this.patrolL)this.dir=1;if(this.x>=this.patrolR)this.dir=-1}
    // Destroy resource tiles on contact
    if(this.targetRes){
      const etx=((this.x+8)/C.TILE)|0,ety=((this.y+8)/C.TILE)|0;
      const room=Game.world.rooms[Game.world.curKey];
      if(room&&etx>=0&&etx<(room.rw||C.ROOM_W)&&ety>=0&&ety<(room.rh||C.ROOM_H)){
        const t=room.tiles[ety][etx];
        if(t===4||t===9){
          room.tiles[ety][etx]=0;
          const px=etx*C.TILE+8,py=ety*C.TILE+8;
          if(t===4){Game.particles.emit(px,py,10,'#ffcc44',{speed:3,up:1,life:20,sz:2});Game.pickups.push(new Pickup(px-4,py-4,'honey'));Game.showPopup('HONEYCOMB RAIDED!')}
          else{Game.particles.emit(px,py,12,'#bb66ff',{speed:3,up:2,life:25,sz:2});Game.pickups.push(new Pickup(px-4,py-4,'royal_jelly'));Game.showPopup('ROYAL JELLY STOLEN!')}
          Bridge.vibrate(30);Game.screenShake=4;
        }
      }
    }
    // Support-eater devours a forager/nurse on contact
    if(this.huntsSupport){
      const i=Game.drones.findIndex(d=>d.alive&&(d.caste==='forager'||d.caste==='nurse')&&Math.hypot(d.x-(this.x+8),d.y-(this.y+8))<10);
      if(i>=0){
        const d=Game.drones[i]; d.alive=false; Game.drones.splice(i,1);
        Game.particles.emit(d.x,d.y,8,'#aa3344',{speed:2,up:1,life:16,sz:2});
        Game.particles.emit(this.x+8,this.y+8,5,'#663344',{speed:1.5,up:1,life:12,sz:2});
        Game.showPopup('A MITE DEVOURED YOUR '+d.caste.toUpperCase()+'!');
        Sfx.play('consume');Game.screenShake=3;Bridge.vibrate(20);
      }
    }
  }
  draw(c) {
    if(!this.alive)return;
    if(this.hitTimer>0&&this.hitTimer%4<2)return;
    if(this.elite){
      const pulse=Math.sin(this.frame*0.15)*0.12+0.28;
      c.save();
      c.globalAlpha=pulse;c.fillStyle='#cc66ff';
      c.beginPath();c.arc(this.x+8,this.y+8,12,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
      c.translate(this.x+8,this.y+9);c.scale(1.3,1.3);c.translate(-this.x-8,-this.y-9);
      Spr.enemy(c,this.x,this.y,this.type,this.frame,this.hp,this.maxHp);
      c.restore();
      return;
    }
    Spr.enemy(c,this.x,this.y,this.type,this.frame,this.hp,this.maxHp);
  }
  getBounds() { return {x:this.x+2,y:this.y+3,w:this.w-4,h:this.h-3} }
  hit(d) {
    if(!this.alive||this.invincible>0)return false;  // dead enemies absorb no hits (prevents double-kill credit)
    this.hp-=d;this.hitTimer=20;if(this.hp<=0)this.alive=false;return true;
  }
}
Enemy.TYPES = {
  hornet: {hp:5, speed:0.9, damage:2, flying:true,  xp:20, loot:['honey','royal_jelly'], targetRes:true},
  wasp:   {hp:2, speed:1.4, damage:1, flying:true,  xp:10, loot:['honey'], targetRes:true},
  mite:   {hp:6, speed:0.5, damage:1, flying:false, xp:18, loot:['royal_jelly'], targetRes:false, huntsSupport:true},
  moth:   {hp:1, speed:0.9, damage:1, flying:true,  xp:8,  loot:['honey'], targetRes:true},
  beetle: {hp:3, speed:0.5, damage:1, flying:false, xp:12, loot:['honey','honey'], targetRes:true},
  robber: {hp:2, speed:1.5, damage:1, flying:true,  xp:15, loot:[], targetRes:false},
  zombiefly: {hp:1, speed:1.1, damage:1, flying:true, xp:8,  loot:[], targetRes:false},
  zombie:    {hp:3, speed:0.85, damage:1, flying:true, xp:15, loot:[], targetRes:false}
};

// ======================== ROBBER BEE ========================
// Beelines for honeycomb, steals it, and flees to a portal with the loot.
// Kill it before it escapes to get the honey back.
class Robber extends Enemy {
  constructor(d) {
    super({...d, type:'robber'});
    this.carrying=false;
  }
  _nearestTile(room, wanted) {
    const rW=room.rw||C.ROOM_W, rH=room.rh||C.ROOM_H;
    let best=null, bd=1e9;
    for(let ty=0;ty<rH;ty++)for(let tx=0;tx<rW;tx++){
      if(room.tiles[ty][tx]===wanted){
        const dd=Math.hypot(tx*C.TILE+8-this.x-8, ty*C.TILE+8-this.y-8);
        if(dd<bd){bd=dd;best={tx,ty,dist:dd}}
      }
    }
    return best;
  }
  update() {
    if(!this.alive)return;
    this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    const room=Game.world.rooms[Game.world.curKey];
    if(!room)return;
    const q=Game.queen;
    let tx=0,ty=0,moving=false;
    if(this.carrying){
      // Flee to the nearest portal with the loot
      const portal=this._nearestTile(room,10);
      if(portal){
        tx=portal.tx*C.TILE+8-this.x-8;ty=portal.ty*C.TILE+8-this.y-8;moving=true;
        if(portal.dist<10){
          // Escaped with the honey
          this.alive=false;
          Game.particles.emit(this.x+8,this.y+8,10,'#ffcc44',{speed:2,life:15,sz:2});
          Game.showPopup('THE THIEF ESCAPED WITH YOUR HONEY!');
          return;
        }
      }
    } else if(this.aggro && Math.hypot(q.x+7-this.x-8,q.y+7-this.y-8)<200){
      // Stung — fights back like anything else
      tx=q.x+7-this.x-8;ty=q.y+7-this.y-8;moving=true;
    } else {
      // Hunt the nearest honeycomb
      const comb=this._nearestTile(room,4);
      if(comb){
        tx=comb.tx*C.TILE+8-this.x-8;ty=comb.ty*C.TILE+8-this.y-8;moving=true;
        if(comb.dist<8){
          room.tiles[comb.ty][comb.tx]=0;
          this.carrying=true;
          Game.particles.emit(comb.tx*C.TILE+8,comb.ty*C.TILE+8,10,'#ffcc44',{speed:3,up:1,life:18,sz:2});
          Game.showPopup('A ROBBER BEE STOLE HONEY!');
          Sfx.play('pickup');
        }
      }
    }
    if(moving){
      const d=Math.hypot(tx,ty)||1;
      const spd=this.speed*(this.carrying?1.25:1);
      this.x+=(tx/d)*spd;
      this.y+=(ty/d)*spd+Math.sin(this.frame*0.15)*0.3;
    } else {
      // Nothing to steal — mill around
      this.x+=this.dir*this.speed*0.5;
      this.y+=Math.sin(this.frame*0.05)*0.4;
      if(this.x<=this.patrolL)this.dir=1;
      if(this.x>=this.patrolR)this.dir=-1;
    }
    // Wall collision
    const etx1=((this.x+2)/C.TILE)|0,etx2=((this.x+this.w-2)/C.TILE)|0;
    const ety1=((this.y+2)/C.TILE)|0,ety2=((this.y+this.h-2)/C.TILE)|0;
    for(let wy=ety1;wy<=ety2;wy++)for(let wx=etx1;wx<=etx2;wx++){
      if(Phys.solid(wx,wy)){
        const cx=wx*C.TILE+8,cy=wy*C.TILE+8,ex=this.x+8,ey=this.y+8;
        if(Math.abs(ex-cx)>Math.abs(ey-cy)){this.x+=(ex<cx?-1:1)*2;this.dir*=-1}
        else this.y+=(ey<cy?-1:1)*2;
      }
    }
  }
  draw(c) {
    if(!this.alive)return;
    if(this.hitTimer>0&&this.hitTimer%4<2)return;
    c.save();
    if(this.elite){
      const pulse=Math.sin(this.frame*0.15)*0.12+0.28;
      c.globalAlpha=pulse;c.fillStyle='#cc66ff';
      c.beginPath();c.arc(this.x+8,this.y+8,12,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
    }
    c.translate(this.x|0,this.y|0);
    if(this.elite){c.translate(8,9);c.scale(1.3,1.3);c.translate(-8,-9)}
    // Wings
    const wf=Math.sin(this.frame*0.9)*2;
    c.globalAlpha=0.5;c.fillStyle='#ccddee';
    c.fillRect(1,3+wf,5,3);c.fillRect(10,3-wf,5,3);
    c.globalAlpha=1;
    // Dark raider body with a single dirty-gold band
    c.fillStyle='#1a1208';c.fillRect(3,5,10,8);
    c.fillStyle='#8a6a1a';c.fillRect(3,8,10,2);
    // Head + red eyes
    c.fillStyle='#241a08';c.fillRect(5,2,6,4);
    c.fillStyle='#dd3322';c.fillRect(5,3,2,2);c.fillRect(9,3,2,2);
    // Carried honey blob
    if(this.carrying){
      const bob=Math.sin(this.frame*0.2);
      c.fillStyle='#ffcc44';c.fillRect(4,13+bob,8,5);
      c.fillStyle='#ffee88';c.fillRect(6,14+bob,4,3);
    }
    c.restore();
  }
}

// ======================== ZOMBIE FLY ========================
// Apocephalus: ignores the living, seeks corpses. An infected corpse
// reanimates as a hostile zombie drone unless bred from in time.
class ZombieFly extends Enemy {
  constructor(d) { super({...d, type:'zombiefly'}) }
  update() {
    if(!this.alive)return;
    this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    // Nearest host corpse
    let best=null,bd=1e9;
    for(const co of Game.corpses){
      if(!co.alive||co.breeding||co.draining||co.infected)continue;
      const dd=Math.hypot(co.x+8-this.x-8,co.y+8-this.y-8);
      if(dd<bd){bd=dd;best=co}
    }
    if(best){
      const tx=best.x+8-this.x-8,ty=best.y+8-this.y-8,d=Math.hypot(tx,ty)||1;
      this.x+=(tx/d)*this.speed;
      this.y+=(ty/d)*this.speed+Math.sin(this.frame*0.2)*0.4;
      if(bd<8){
        best.infected=true;best.infectTimer=480;
        this.alive=false;  // burrows into the host — spent, never respawns
        Game.markEnemyGone(this);
        Game.particles.emit(best.x+8,best.y+8,12,'#66ff44',{speed:2,up:1,life:20,sz:2});
        Game.showPopup('A CORPSE HAS BEEN INFECTED!');
        Sfx.play('reanimate');
        return;
      }
    } else {
      this.x+=this.dir*this.speed*0.6;
      this.y+=Math.sin(this.frame*0.07)*0.5;
      if(this.x<=this.patrolL)this.dir=1;
      if(this.x>=this.patrolR)this.dir=-1;
    }
    // Wall collision
    const etx1=((this.x+2)/C.TILE)|0,etx2=((this.x+this.w-2)/C.TILE)|0;
    const ety1=((this.y+2)/C.TILE)|0,ety2=((this.y+this.h-2)/C.TILE)|0;
    for(let wy=ety1;wy<=ety2;wy++)for(let wx=etx1;wx<=etx2;wx++){
      if(Phys.solid(wx,wy)){
        const cx=wx*C.TILE+8,cy=wy*C.TILE+8,ex=this.x+8,ey=this.y+8;
        if(Math.abs(ex-cx)>Math.abs(ey-cy)){this.x+=(ex<cx?-1:1)*2;this.dir*=-1}
        else this.y+=(ey<cy?-1:1)*2;
      }
    }
  }
  draw(c) {
    if(!this.alive)return;
    if(this.hitTimer>0&&this.hitTimer%4<2)return;
    c.save();
    if(this.elite){
      const pulse=Math.sin(this.frame*0.15)*0.12+0.28;
      c.globalAlpha=pulse;c.fillStyle='#cc66ff';
      c.beginPath();c.arc(this.x+8,this.y+8,12,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
    }
    c.translate(this.x|0,this.y|0);
    if(this.elite){c.translate(8,9);c.scale(1.3,1.3);c.translate(-8,-9)}
    const wf=Math.sin(this.frame*1.1)*2;
    c.globalAlpha=0.45;c.fillStyle='#aaccbb';
    c.fillRect(2,4+wf,5,3);c.fillRect(9,4-wf,5,3);
    c.globalAlpha=1;
    // Humpbacked little fly with a sick green sheen
    c.fillStyle='#2a2a22';c.fillRect(4,7,8,6);
    c.fillStyle='#55cc44';c.fillRect(6,8,3,1);
    c.fillStyle='#1a1a14';c.fillRect(5,5,5,3);
    c.fillStyle='#cc3322';c.fillRect(5,5,2,2);c.fillRect(8,5,2,2);
    c.restore();
  }
}

// A drone corrupted by the fly — single-minded, hunts the queen.
class Zombie extends Enemy {
  constructor(d) {
    super({...d, type:'zombie'});
    this.aggro=true;this.noCorpse=true;
    this.patrolL=this.x-40;this.patrolR=this.x+40;
  }
  update() {
    if(!this.alive)return;
    this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    const q=Game.queen;
    const dx=q.x+7-this.x-8,dy=q.y+7-this.y-8,d=Math.hypot(dx,dy)||1;
    // Lurching pursuit — surges and pauses
    const lurch=Math.max(0,Math.sin(this.frame*0.06))*1.4+0.3;
    this.x+=(dx/d)*this.speed*lurch;
    this.y+=(dy/d)*this.speed*lurch+Math.sin(this.frame*0.11)*0.4;
    const etx1=((this.x+2)/C.TILE)|0,etx2=((this.x+this.w-2)/C.TILE)|0;
    const ety1=((this.y+2)/C.TILE)|0,ety2=((this.y+this.h-2)/C.TILE)|0;
    for(let wy=ety1;wy<=ety2;wy++)for(let wx=etx1;wx<=etx2;wx++){
      if(Phys.solid(wx,wy)){
        const cx=wx*C.TILE+8,cy=wy*C.TILE+8,ex=this.x+8,ey=this.y+8;
        if(Math.abs(ex-cx)>Math.abs(ey-cy))this.x+=(ex<cx?-1:1)*2;
        else this.y+=(ey<cy?-1:1)*2;
      }
    }
  }
  draw(c) {
    if(!this.alive)return;
    if(this.hitTimer>0&&this.hitTimer%4<2)return;
    c.save();
    if(this.elite){
      const pulse=Math.sin(this.frame*0.15)*0.12+0.28;
      c.globalAlpha=pulse;c.fillStyle='#cc66ff';
      c.beginPath();c.arc(this.x+8,this.y+8,12,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
    }
    c.translate(this.x|0,this.y|0);
    if(this.elite){c.translate(8,9);c.scale(1.3,1.3);c.translate(-8,-9)}
    // Tattered drooping wings
    const wf=Math.sin(this.frame*0.4)*1.5;
    c.globalAlpha=0.35;c.fillStyle='#99aa88';
    c.fillRect(1,8+wf,5,4);c.fillRect(10,8-wf,5,4);
    c.globalAlpha=1;
    // Sickly olive drone body
    c.fillStyle='#6a6a2a';c.fillRect(4,6,8,8);
    c.fillStyle='#3a3a18';c.fillRect(4,8,8,2);c.fillRect(4,11,8,2);
    c.fillStyle='#55552a';c.fillRect(5,3,6,4);
    // Glowing green eyes
    const gl=Math.sin(this.frame*0.2)*0.3+0.7;
    c.globalAlpha=gl;c.fillStyle='#44ff44';
    c.fillRect(5,4,2,2);c.fillRect(9,4,2,2);
    c.globalAlpha=1;
    c.restore();
  }
}

// ======================== BEE-EATER BIRD ========================
// A predator from above in open-air rooms. A growing shadow telegraphs
// the dive; it snatches orbiting drones — or hurts a lone queen.
const Bird = {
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

// ======================== BOSS: THE HORNET QUEEN ========================
class Boss extends Enemy {
  constructor(d) {
    super({...d, type:'hornetQueen'});
    this.w=32;this.h=32;
    this.hp=60;this.maxHp=60;
    this.damage=2;this.speed=0.7;this.flying=true;
    this.xpValue=150;this.loot=[];this.targetRes=false;this.aggro=true;
    this.isBoss=true;
    this.state='chase';   // chase → telegraph → charge → chase
    this.stateTimer=0;this.chargeVX=0;this.chargeVY=0;
    this.summonTimer=240;this.chargeTimer=300;
  }
  phase() { const f=this.hp/this.maxHp; return f>0.6?1:f>0.3?2:3 }
  update() {
    if(!this.alive)return;
    this.frame++;
    if(this.hitTimer>0)this.hitTimer--;
    if(this.invincible>0)this.invincible--;
    const ph=this.phase();
    const q=Game.queen;
    const bx=this.x+16,by=this.y+16;
    const dx=q.x+7-bx,dy=q.y+7-by,dist=Math.hypot(dx,dy)||1;
    if(this.state==='chase'){
      this.damage=2;
      const spd=this.speed*(ph===3?1.6:ph===2?1.2:1);
      this.x+=(dx/dist)*spd;
      this.y+=(dy/dist)*spd+Math.sin(this.frame*0.05)*0.4;
      this.chargeTimer--;this.summonTimer--;
      if(this.chargeTimer<=0){
        this.state='telegraph';this.stateTimer=ph===3?28:45;
        Sfx.play('bossRoar');
      } else if(this.summonTimer<=0) this._summon(ph);
    } else if(this.state==='telegraph'){
      this.stateTimer--;
      this.x+=(Math.random()-0.5)*1.6;  // quivering wind-up
      if(this.stateTimer<=0){
        this.state='charge';this.stateTimer=22;
        const v=ph===3?5.2:4.2;
        this.chargeVX=(dx/dist)*v;this.chargeVY=(dy/dist)*v;
        Sfx.play('bossCharge');
      }
    } else {  // charge
      this.damage=3;this.stateTimer--;
      this.x+=this.chargeVX;this.y+=this.chargeVY;
      Game.particles.emit(bx,by,2,'#f80',{speed:1,life:10,sz:2});
      if(this.stateTimer<=0){this.state='chase';this.chargeTimer=ph===3?150:280}
    }
    // Wall collision — push out, and a wall ends a charge
    const etx1=((this.x+4)/C.TILE)|0,etx2=((this.x+this.w-4)/C.TILE)|0;
    const ety1=((this.y+4)/C.TILE)|0,ety2=((this.y+this.h-4)/C.TILE)|0;
    for(let ty=ety1;ty<=ety2;ty++)for(let tx=etx1;tx<=etx2;tx++){
      if(Phys.solid(tx,ty)){
        const cx=tx*C.TILE+8,cy=ty*C.TILE+8,ex=this.x+16,ey=this.y+16;
        if(Math.abs(ex-cx)>Math.abs(ey-cy))this.x+=(ex<cx?-1:1)*2;
        else this.y+=(ey<cy?-1:1)*2;
        if(this.state==='charge'){this.state='chase';this.chargeTimer=this.phase()===3?150:280;Game.screenShake=6;Sfx.play('hitEnemy')}
      }
    }
  }
  _summon(ph) {
    this.summonTimer=ph>=2?260:320;
    const alive=Game.enemies.filter(e=>e.alive&&e.summoned).length;
    const n=Math.min(ph===2?3:2, 5-alive);
    for(let i=0;i<n;i++){
      const a=new Enemy({type:'wasp',
        x:this.x+16+(Math.random()-0.5)*48, y:this.y+16+(Math.random()-0.5)*48,
        patrolL:this.x-100, patrolR:this.x+100});
      a.summoned=true;a.aggro=true;
      Game.enemies.push(a);
      Game.particles.emit(a.x+8,a.y+8,10,'#ffcc00',{speed:3,life:18,sz:2});
    }
    if(n>0){Sfx.play('hatch');Game.showPopup('THE HORNET QUEEN CALLS HER BROOD!')}
  }
  hit(d) {
    if(!this.alive||this.invincible>0)return false;
    this.hp-=d;this.hitTimer=12;this.invincible=6;  // brief i-frames so swarms don't melt her
    if(this.hp<=0)this.alive=false;
    return true;
  }
  getBounds() { return {x:this.x+4,y:this.y+6,w:24,h:22} }
  draw(c) {
    if(!this.alive)return;
    if(this.hitTimer>0&&this.hitTimer%4<2)return;
    const ph=this.phase();
    c.save();c.translate(this.x|0,this.y|0);
    // Enrage aura
    if(ph===3){
      const pulse=Math.sin(this.frame*0.2)*0.15+0.25;
      c.globalAlpha=pulse;c.fillStyle='#f22';
      c.beginPath();c.arc(16,16,20,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
    }
    // Wings (flap)
    const wf=Math.sin(this.frame*0.8)*3;
    c.globalAlpha=0.5;c.fillStyle='#ccddee';
    c.fillRect(1,6+wf,10,5);c.fillRect(21,6-wf,10,5);
    c.globalAlpha=1;
    // Abdomen — orange/black banding
    c.fillStyle='#2a1a08';c.fillRect(8,14,16,16);
    c.fillStyle=ph===3?'#ff5522':'#ee8811';
    c.fillRect(8,16,16,3);c.fillRect(8,22,16,3);c.fillRect(8,27,16,2);
    // Stinger
    c.fillStyle='#111';c.fillRect(14,30,4,2);
    // Thorax + head
    c.fillStyle='#3a2410';c.fillRect(10,8,12,8);
    c.fillStyle='#4a2c10';c.fillRect(11,2,10,8);
    // Eyes
    c.fillStyle=this.state==='telegraph'?'#ff2200':'#ffaa00';
    c.fillRect(12,4,3,3);c.fillRect(17,4,3,3);
    // Mandibles
    c.fillStyle='#221100';c.fillRect(10,7,3,2);c.fillRect(19,7,3,2);
    // Crown
    c.fillStyle='#ffcc22';
    c.fillRect(12,0,2,2);c.fillRect(15,0,2,3);c.fillRect(18,0,2,2);
    c.restore();
  }
}

// ======================== WAVE SYSTEM ========================
const Waves = {
  current: 0, timer: 0, spawnTimer: 0, active: false,
  enemiesLeft: 0, totalEnemies: 0, betweenWaves: true, betweenTimer: 300,
  defs: [
    {enemies:[{type:'wasp',count:3}], spawnRate:90},
    {enemies:[{type:'wasp',count:4},{type:'mite',count:2}], spawnRate:75},
    {enemies:[{type:'wasp',count:3},{type:'beetle',count:2}], spawnRate:70},
    {enemies:[{type:'moth',count:5},{type:'wasp',count:3}], spawnRate:60},
    {enemies:[{type:'mite',count:4},{type:'beetle',count:3},{type:'wasp',count:3}], spawnRate:50},
    {enemies:[{type:'wasp',count:6},{type:'moth',count:4},{type:'beetle',count:2}], spawnRate:45},
    {enemies:[{type:'mite',count:5},{type:'beetle',count:4},{type:'wasp',count:4},{type:'moth',count:3}], spawnRate:40},
  ],
  _queue: [],
  startWave() {
    if(this.current >= this.defs.length) {
      // Endless scaling after defined waves
      const scale = 1 + (this.current - this.defs.length) * 0.3;
      const types = ['wasp','beetle','moth','ant'];
      this._queue = [];
      for(let i=0;i<6+this.current;i++) this._queue.push(types[Math.random()*4|0]);
      this.spawnTimer = 0; this.active = true; this.betweenWaves = false;
      this.totalEnemies = this._queue.length; this.enemiesLeft = this.totalEnemies;
      return;
    }
    const w = this.defs[this.current];
    this._queue = [];
    w.enemies.forEach(e => { for(let i=0;i<e.count;i++) this._queue.push(e.type) });
    // Shuffle
    for(let i=this._queue.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[this._queue[i],this._queue[j]]=[this._queue[j],this._queue[i]]}
    this.spawnTimer = 0; this.active = true; this.betweenWaves = false;
    this.totalEnemies = this._queue.length; this.enemiesLeft = this.totalEnemies;
  },
  update() {
    if(this.betweenWaves) {
      this.betweenTimer--;
      if(this.betweenTimer<=0) { this.startWave(); }
      return;
    }
    if(!this.active) return;
    this.timer++;
    const rate = this.current < this.defs.length ? this.defs[this.current].spawnRate : Math.max(30, 60-this.current*2);
    if(this._queue.length>0 && this.timer-this.spawnTimer >= rate) {
      this.spawnTimer = this.timer;
      const type = this._queue.shift();
      this._spawnEnemy(type);
    }
    // Check wave complete
    const aliveEnemies = Game.enemies.filter(e=>e.alive).length;
    if(this._queue.length===0 && aliveEnemies===0) {
      this.active = false;
      this.current++;
      this.betweenWaves = true;
      this.betweenTimer = 360;
      Game.showPopup('WAVE '+this.current+' COMPLETE!');
      Sfx.play('fanfare');
      Game.particles.emit(Game.queen.x+7,Game.queen.y+7,20,C.COLORS.queenLight,{speed:4,up:3,life:30,sz:2});
      Bridge.vibrate(50);
      // Bonus
      Game.honey = Math.min(Game.honey+20, Game.maxHoney);
    }
  },
  _spawnEnemy(type) {
    const room = Game.world.rooms[Game.world.curKey];
    if(!room) return;
    // Find spawn point at room edges
    const side = Math.random()>0.5?'left':'right';
    const sx = side==='left'?C.TILE*2:C.VIEW_W-C.TILE*3;
    const sy = C.TILE*(3+Math.random()*8|0);
    const pL = Math.max(C.TILE*2, sx-C.TILE*6);
    const pR = Math.min(C.VIEW_W-C.TILE*3, sx+C.TILE*6);
    Game.enemies.push(new Enemy({type, x:sx, y:sy, patrolL:pL, patrolR:pR, dir:side==='left'?1:-1}));
    Game.particles.emit(sx+8,sy+8,8,'#ff4444',{speed:3,life:15,sz:2});
  }
};

// ======================== WORLD ========================
const World = {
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

// ======================== ROOM DEFINITIONS ========================
function buildRooms() {
  function makeGrid(w,h,fn) {
    const g=[];for(let y=0;y<h;y++){const row=[];for(let x=0;x<w;x++)row.push(fn(x,y));g.push(row)}return g;
  }
  // Irregular room: walls at borders + custom shape mask.
  // Portals (tile=10) are PRESERVED even outside the shape, and a corridor of
  // open tiles is carved within 2 tiles of any portal so the queen can reach it.
  function shapeRoom(w,h,shape,inner) {
    return makeGrid(w,h,(x,y) => {
      if(x===0||x===w-1||y===0||y===h-1) return 1;
      const v = inner(x,y);
      if(v===10) return 10;
      if(shape&&!shape(x,y)) {
        // Carve open tiles near portals so the queen can actually walk to them
        for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++) {
          if(Math.abs(dx)+Math.abs(dy)>2) continue;
          const nx=x+dx, ny=y+dy;
          if(nx>0&&nx<w-1&&ny>0&&ny<h-1 && inner(nx,ny)===10) return 0;
        }
        return 1; // outside shape = wall
      }
      return v;
    });
  }

  // ============================================================
  // EXISTING ROOMS — each at least 2x larger than before
  // ============================================================

  // ROOM 0,0 — Queen's Chamber (50x32, was 30x20 → 2.67x area)
  const r0w=50,r0h=32;
  World.rooms['0,0'] = {
    name: "Queen's Chamber", rw:r0w, rh:r0h,
    tiles: shapeRoom(r0w,r0h,(x,y)=>{
      const cx=r0w/2,cy=r0h/2;
      return Math.pow((x-cx)/(r0w*0.47),2)+Math.pow((y-cy)/(r0h*0.47),2)<1;
    },(x,y) => {
      // The Queen begins on open floor (tile 10,16) — no blocks underfoot.
      // Stores sit in the bottom-RIGHT, beyond the foragers' start-of-run reach
      // (~13 tiles), so the swarm doesn't immediately bolt off to gather — the
      // player gets a breather first. Kept clear of the moth in the top-right.
      if(y>=24&&y<=26&&x>=25&&x<=31) return 4;   // honeycomb block
      if(y===22&&(x===27||x===29)) return 9;      // royal jelly just above the honey
      // Decorative comb pillars (note: tile 7 is SOLID — navigate around them,
      // and never box in an enemy with them)
      if((x===5||x===45)&&y>=14&&y<=18) return 7;
      if(y===8&&(x===20||x===30)) return 7;
      // Honey drips (decorative, non-solid)
      if(y===28&&x===14) return 6;
      if(y===4&&x===25) return 6;
      // Portals — west, east, north, south
      if(x===3&&y===16) return 10;     // → -1,0
      if(x===46&&y===16) return 10;    // → 1,0
      if(x===25&&y===3) return 10;     // → 0,-1
      if(x===25&&y===28) return 10;    // → 0,1
      return 0;
    }),
    // Moth patrols the upper-right OPEN area (tile ~40,7) — clear of walls so the
    // queen can fly up and reach it, and far from the bottom-right stores.
    enemies: [{type:'moth',x:640,y:112,patrolL:560,patrolR:688}],
    transitions: [
      {portalX:3,portalY:16,target:'-1,0',spawnX:38*C.TILE,spawnY:15*C.TILE},
      {portalX:46,portalY:16,target:'1,0',spawnX:5*C.TILE,spawnY:15*C.TILE},
      {portalX:25,portalY:3,target:'0,-1',spawnX:15*C.TILE,spawnY:38*C.TILE},
      {portalX:25,portalY:28,target:'0,1',spawnX:26*C.TILE,spawnY:5*C.TILE}
    ]
  };

  // ROOM 1,0 — Honey Stores (56x30, was 35x18 → 2.67x area)
  const r1w=56,r1h=30;
  World.rooms['1,0'] = {
    name: 'Honey Stores', rw:r1w, rh:r1h,
    tiles: shapeRoom(r1w,r1h,(x,y)=>{
      const cx=r1w/2,cy=r1h/2;
      return Math.pow((x-cx)/(r1w*0.47),2)+Math.pow((y-cy)/(r1h*0.46),2)<1;
    },(x,y) => {
      // Honey storage clusters
      if(y>=6&&y<=9&&x>=8&&x<=12) return 4;
      if(y>=6&&y<=9&&x>=42&&x<=46) return 4;
      if(y>=16&&y<=20&&x>=24&&x<=30) return 4;
      if(y>=18&&y<=21&&x>=12&&x<=15) return 4;
      if(y>=18&&y<=21&&x>=40&&x<=43) return 4;
      // Royal jelly drops
      if(y===12&&(x===14||x===28||x===42)) return 9;
      if(y===5&&(x===22||x===34)) return 9;
      if(y===23&&(x===8||x===47)) return 9;
      // Honey support pillars
      if((x===19||x===36)&&(y>=10&&y<=14)) return 7;
      // Honey drips along the bottom
      if(y===24&&(x===16||x===28||x===40)) return 6;
      if(y===25&&x>=22&&x<=24) return 3;
      if(y===25&&x>=32&&x<=34) return 3;
      // Portals — west, east, north, south
      if(x===3&&y===15) return 10;     // → 0,0
      if(x===52&&y===15) return 10;    // → 2,0
      if(x===28&&y===3) return 10;     // → 1,-1
      if(x===28&&y===26) return 10;    // → 1,1
      return 0;
    }),
    enemies: [
      {type:'wasp',x:280,y:100,patrolL:160,patrolR:560},
      {type:'wasp',x:600,y:160,patrolL:400,patrolR:780},
      {type:'moth',x:400,y:80,patrolL:200,patrolR:600},
      {type:'moth',x:240,y:360,patrolL:120,patrolR:480},
      {type:'wasp',x:600,y:380,patrolL:440,patrolR:780},
      {type:'robber',x:760,y:80,patrolL:560,patrolR:840},
      {type:'robber',x:120,y:400,patrolL:80,patrolR:360}
    ],
    transitions: [
      {portalX:3,portalY:15,target:'0,0',spawnX:45*C.TILE,spawnY:16*C.TILE},
      {portalX:52,portalY:15,target:'2,0',spawnX:5*C.TILE,spawnY:20*C.TILE},
      {portalX:28,portalY:3,target:'1,-1',spawnX:25*C.TILE,spawnY:28*C.TILE},
      {portalX:28,portalY:26,target:'1,1',spawnX:23*C.TILE,spawnY:3*C.TILE}
    ]
  };

  // ROOM 2,0 — Brood Chamber (46x40, was 28x25 → 2.63x area)
  const r2w=46,r2h=40;
  World.rooms['2,0'] = {
    name: 'Brood Chamber', rw:r2w, rh:r2h,
    tiles: shapeRoom(r2w,r2h,(x,y)=>{
      const cx=r2w/2,cy=r2h/2;
      return Math.pow((x-cx)/(r2w*0.46),2)+Math.pow((y-cy)/(r2h*0.47),2)<1;
    },(x,y) => {
      // Royal jelly drops scattered through the brood
      if(y===6&&(x===12||x===22||x===32)) return 9;
      if(y===14&&(x===8||x===36)) return 9;
      if(y===22&&(x===14||x===30)) return 9;
      if(y===30&&(x===10||x===22||x===34)) return 9;
      if(y===34&&(x===14||x===30)) return 9;
      // Brood comb chambers
      if(y>=10&&y<=12&&x>=14&&x<=19) return 4;
      if(y>=18&&y<=21&&x>=26&&x<=31) return 4;
      if(y>=24&&y<=27&&x>=8&&x<=12) return 4;
      if(y>=27&&y<=30&&x>=33&&x<=37) return 4;
      // Support pillars
      if(x===14&&(y===17||y===18)) return 7;
      if(x===30&&(y===12||y===13)) return 7;
      if(x===22&&(y===26||y===27)) return 7;
      if(x===22&&(y===14||y===15)) return 7;
      // Honey drips
      if(y===36&&(x===8||x===10||x===36||x===38)) return 3;
      // Portals — west, east, south, north
      if(x===3&&y===20) return 10;     // → 1,0
      if(x===42&&y===18) return 10;    // → 3,0
      if(x===23&&y===37) return 10;    // → 2,1
      if(x===23&&y===3) return 10;     // → 2,-1 (Flooded Cell)
      return 0;
    }),
    enemies: [
      {type:'beetle',x:300,y:140,patrolL:100,patrolR:600},
      {type:'beetle',x:160,y:480,patrolL:80,patrolR:380},
      {type:'moth',x:540,y:480,patrolL:380,patrolR:680},
      {type:'wasp',x:560,y:120,patrolL:380,patrolR:700},
      {type:'moth',x:120,y:100,patrolL:60,patrolR:480},
      {type:'beetle',x:380,y:400,patrolL:200,patrolR:600},
      {type:'beetle',x:160,y:300,patrolL:80,patrolR:340},
      {type:'zombiefly',x:340,y:240,patrolL:120,patrolR:560}
    ],
    transitions: [
      {portalX:3,portalY:20,target:'1,0',spawnX:51*C.TILE,spawnY:15*C.TILE},
      {portalX:42,portalY:18,target:'3,0',spawnX:5*C.TILE,spawnY:18*C.TILE},
      {portalX:23,portalY:37,target:'2,1',spawnX:18*C.TILE,spawnY:5*C.TILE},
      {portalX:23,portalY:3,target:'2,-1',spawnX:18*C.TILE,spawnY:19*C.TILE}
    ]
  };

  // ROOM 3,0 — Hive Entrance (64x36, was 40x22 → 2.62x area)
  const r3w=64,r3h=36;
  World.rooms['3,0'] = {
    name: 'Hive Entrance', rw:r3w, rh:r3h,
    tiles: shapeRoom(r3w,r3h,(x,y)=>{
      const cx=r3w/2,cy=r3h/2;
      return Math.pow((x-cx)/(r3w*0.48),2)+Math.pow((y-cy)/(r3h*0.46),2)<1;
    },(x,y) => {
      // Massive honeycomb formations
      if(y===10&&(x===14||x===28||x===42||x===54)) return 4;
      if(y===18&&(x===10||x===24||x===38||x===52)) return 4;
      if(y===26&&(x===18||x===32||x===46)) return 4;
      // Royal jelly
      if(y===8&&(x===32||x===20)) return 9;
      if(y===24&&(x===14||x===54)) return 9;
      if(y===14&&x===46) return 9;
      if(y===28&&x===28) return 9;
      // Pillars
      if(x===22&&(y===12||y===13)) return 7;
      if(x===44&&(y===22||y===23)) return 7;
      if(x===34&&(y===6||y===7)) return 7;
      // Honey drips at the entrance
      if(y===32&&x>=28&&x<=34) return 3;
      if(y===32&&x>=46&&x<=48) return 3;
      // Portals — west, east, south
      if(x===3&&y===18) return 10;     // → 2,0
      if(x===60&&y===18) return 10;    // → 4,0
      if(x===32&&y===33) return 10;    // → 3,1
      return 0;
    }),
    enemies: [
      {type:'hornet',x:240,y:120,patrolL:80,patrolR:840},
      {type:'hornet',x:760,y:240,patrolL:480,patrolR:920},
      {type:'wasp',x:160,y:200,patrolL:80,patrolR:540},
      {type:'wasp',x:700,y:90,patrolL:440,patrolR:920},
      {type:'mite',x:480,y:480,patrolL:160,patrolR:820},
      {type:'beetle',x:860,y:480,patrolL:640,patrolR:960},
      {type:'moth',x:380,y:80,patrolL:120,patrolR:820},
      {type:'beetle',x:200,y:480,patrolL:180,patrolR:420},
      {type:'mite',x:600,y:380,patrolL:380,patrolR:840}
    ],
    transitions: [
      {portalX:3,portalY:18,target:'2,0',spawnX:41*C.TILE,spawnY:18*C.TILE},
      {portalX:60,portalY:18,target:'4,0',spawnX:5*C.TILE,spawnY:14*C.TILE},
      {portalX:32,portalY:33,target:'3,1',spawnX:25*C.TILE,spawnY:5*C.TILE}
    ]
  };

  // ROOM 0,1 — Deep Comb (52x40, was 32x24 → 2.71x area)
  const rdw=52,rdh=40;
  World.rooms['0,1'] = {
    name: 'Deep Comb', rw:rdw, rh:rdh,
    tiles: shapeRoom(rdw,rdh,(x,y)=>{
      const cx=rdw/2,cy=rdh/2;
      const wobble=Math.sin(y*0.4)*3;
      return Math.pow((x-cx+wobble)/(rdw*0.46),2)+Math.pow((y-cy)/(rdh*0.47),2)<1;
    },(x,y) => {
      // Stacked comb shelves
      if(y>=8&&y<=10&&x>=12&&x<=18) return 4;
      if(y>=8&&y<=10&&x>=32&&x<=38) return 4;
      if(y>=18&&y<=21&&x>=22&&x<=28) return 4;
      if(y>=26&&y<=29&&x>=10&&x<=15) return 4;
      if(y>=26&&y<=29&&x>=36&&x<=41) return 4;
      // Royal jelly pockets
      if(y===14&&(x===14||x===36)) return 9;
      if(y===24&&(x===10||x===42)) return 9;
      if(y===32&&(x===20||x===32)) return 9;
      if(y===6&&x===26) return 9;
      // Pillars
      if((x===20||x===32)&&(y===15||y===16)) return 7;
      if((x===14||x===38)&&(y===22||y===23)) return 7;
      // Drips
      if(y===34&&x>=22&&x<=28) return 3;
      // Portals — north, south
      if(x===26&&y===3) return 10;     // → 0,0
      if(x===26&&y===37) return 10;    // → 0,2
      return 0;
    }),
    enemies: [
      {type:'mite',x:200,y:260,patrolL:80,patrolR:520},
      {type:'mite',x:600,y:260,patrolL:420,patrolR:780},
      {type:'beetle',x:380,y:480,patrolL:200,patrolR:640},
      {type:'wasp',x:280,y:100,patrolL:100,patrolR:720},
      {type:'moth',x:640,y:140,patrolL:360,patrolR:780},
      {type:'hornet',x:480,y:200,patrolL:200,patrolR:740},
      {type:'wasp',x:160,y:380,patrolL:60,patrolR:440},
      {type:'robber',x:700,y:420,patrolL:440,patrolR:760}
    ],
    transitions: [
      {portalX:26,portalY:3,target:'0,0',spawnX:25*C.TILE,spawnY:27*C.TILE},
      {portalX:26,portalY:37,target:'0,2',spawnX:28*C.TILE,spawnY:5*C.TILE}
    ]
  };

  // ============================================================
  // 10 NEW ROOMS — extending the hive in all directions
  // ============================================================

  // ROOM -1,0 — Ancient Hive (44x30) — west of Queen's Chamber, crumbling old chambers
  const rAw=44,rAh=30;
  World.rooms['-1,0'] = {
    name: 'Ancient Hive', rw:rAw, rh:rAh,
    tiles: shapeRoom(rAw,rAh,(x,y)=>{
      const cx=rAw/2,cy=rAh/2;
      return Math.pow((x-cx)/(rAw*0.46),2)+Math.pow((y-cy)/(rAh*0.46),2)<1;
    },(x,y) => {
      // Crumbled comb piles
      if(y>=8&&y<=10&&x>=8&&x<=11) return 4;
      if(y>=12&&y<=14&&x>=18&&x<=21) return 4;
      if(y>=18&&y<=21&&x>=10&&x<=13) return 4;
      if(y>=20&&y<=22&&x>=28&&x<=32) return 4;
      // Old jelly remnants
      if(y===6&&(x===14||x===28)) return 9;
      if(y===16&&(x===8||x===34)) return 9;
      if(y===24&&x===20) return 9;
      // Cracked pillars
      if(x===15&&(y===15||y===16)) return 7;
      if(x===28&&(y===10||y===11)) return 7;
      if(y===26&&(x===14||x===28)) return 3;
      // Portals — east, south
      if(x===40&&y===15) return 10;    // → 0,0
      if(x===22&&y===27) return 10;    // → -1,1 (Abandoned Comb)
      return 0;
    }),
    enemies: [
      {type:'beetle',x:200,y:160,patrolL:80,patrolR:380},
      {type:'beetle',x:480,y:340,patrolL:300,patrolR:640},
      {type:'moth',x:300,y:80,patrolL:120,patrolR:560},
      {type:'moth',x:480,y:120,patrolL:280,patrolR:640}
    ],
    transitions: [
      {portalX:40,portalY:15,target:'0,0',spawnX:5*C.TILE,spawnY:16*C.TILE},
      {portalX:22,portalY:27,target:'-1,1',spawnX:17*C.TILE,spawnY:4*C.TILE}
    ]
  };

  // ROOM 0,-1 — Sky Tunnel (30x44) — vertical chimney rising above the hive
  const rBw=30,rBh=44;
  World.rooms['0,-1'] = {
    name: 'Sky Tunnel', rw:rBw, rh:rBh,
    tiles: shapeRoom(rBw,rBh,(x,y)=>{
      const cx=rBw/2,cy=rBh/2;
      // Slimmer oval — narrow vertical tube
      return Math.pow((x-cx)/(rBw*0.40),2)+Math.pow((y-cy)/(rBh*0.48),2)<1;
    },(x,y) => {
      // Narrow ledges along the climb
      if(y===8&&x>=10&&x<=12) return 4;
      if(y===8&&x>=18&&x<=20) return 4;
      if(y===16&&x>=8&&x<=10) return 4;
      if(y===16&&x>=20&&x<=22) return 4;
      if(y===24&&x>=12&&x<=14) return 4;
      if(y===24&&x>=18&&x<=20) return 4;
      if(y===32&&x>=10&&x<=12) return 4;
      if(y===32&&x>=18&&x<=20) return 4;
      // Jelly drops on ledges
      if(y===7&&(x===11||x===19)) return 9;
      if(y===15&&(x===9||x===21)) return 9;
      if(y===23&&(x===13||x===19)) return 9;
      if(y===31&&(x===11||x===19)) return 9;
      // Pillars
      if((x===14||x===16)&&(y===12||y===20||y===28)) return 7;
      // Portal — south (down to 0,0)
      if(x===15&&y===40) return 10;    // → 0,0
      return 0;
    }),
    enemies: [
      {type:'wasp',x:160,y:130,patrolL:80,patrolR:320},
      {type:'wasp',x:300,y:280,patrolL:120,patrolR:380},
      {type:'moth',x:240,y:100,patrolL:60,patrolR:380},
      {type:'moth',x:200,y:480,patrolL:80,patrolR:380},
      {type:'wasp',x:240,y:380,patrolL:60,patrolR:400}
    ],
    transitions: [
      {portalX:15,portalY:40,target:'0,0',spawnX:25*C.TILE,spawnY:5*C.TILE}
    ]
  };

  // ROOM 1,-1 — Royal Gardens (50x34) — pollen-rich flowering chamber
  const rCw=50,rCh=34;
  World.rooms['1,-1'] = {
    name: 'Royal Gardens', rw:rCw, rh:rCh,
    tiles: shapeRoom(rCw,rCh,(x,y)=>{
      const cx=rCw/2,cy=rCh/2;
      return Math.pow((x-cx)/(rCw*0.47),2)+Math.pow((y-cy)/(rCh*0.46),2)<1;
    },(x,y) => {
      // Lots of jelly — this is a treasure room
      if(y===8&&(x===10||x===20||x===30||x===40)) return 9;
      if(y===14&&(x===14||x===24||x===34)) return 9;
      if(y===20&&(x===10||x===20||x===30||x===40)) return 9;
      if(y===26&&(x===14||x===24||x===34)) return 9;
      // Flower-comb beds
      if(y>=10&&y<=12&&x>=14&&x<=18) return 4;
      if(y>=10&&y<=12&&x>=32&&x<=36) return 4;
      if(y>=22&&y<=24&&x>=18&&x<=22) return 4;
      if(y>=22&&y<=24&&x>=28&&x<=32) return 4;
      // Decorative pillars
      if((x===24||x===26)&&(y===6||y===28)) return 7;
      // Honey drips
      if(y===30&&(x===20||x===30)) return 6;
      // Portal — south (back to 1,0)
      if(x===25&&y===30) return 10;    // → 1,0
      return 0;
    }),
    enemies: [
      // Lots of enemies because of the loot
      {type:'wasp',x:200,y:120,patrolL:80,patrolR:540},
      {type:'wasp',x:560,y:200,patrolL:340,patrolR:700},
      {type:'wasp',x:380,y:160,patrolL:160,patrolR:660},
      {type:'beetle',x:140,y:380,patrolL:80,patrolR:380},
      {type:'beetle',x:600,y:380,patrolL:400,patrolR:720},
      {type:'moth',x:300,y:80,patrolL:120,patrolR:600}
    ],
    transitions: [
      {portalX:25,portalY:30,target:'1,0',spawnX:28*C.TILE,spawnY:25*C.TILE}
    ]
  };

  // ROOM 4,0 — Outer Tunnel (38x28) — corridor leading deeper out
  const rDw=38,rDh=28;
  World.rooms['4,0'] = {
    name: 'Outer Tunnel', rw:rDw, rh:rDh,
    tiles: shapeRoom(rDw,rDh,(x,y)=>{
      const cx=rDw/2,cy=rDh/2;
      return Math.pow((x-cx)/(rDw*0.48),2)+Math.pow((y-cy)/(rDh*0.46),2)<1;
    },(x,y) => {
      // Sparse comb along the tunnel
      if(y>=10&&y<=12&&x>=10&&x<=13) return 4;
      if(y>=14&&y<=16&&x>=24&&x<=27) return 4;
      // Some jelly
      if(y===8&&(x===18||x===28)) return 9;
      if(y===20&&(x===12||x===22)) return 9;
      // Pillars
      if((x===17||x===20)&&(y===12||y===13)) return 7;
      // Honey drips
      if(y===24&&(x===16||x===22)) return 3;
      // Portals — west, east, south
      if(x===3&&y===14) return 10;     // → 3,0
      if(x===34&&y===14) return 10;    // → 5,0
      if(x===19&&y===24) return 10;    // → 4,1
      return 0;
    }),
    enemies: [
      {type:'beetle',x:200,y:160,patrolL:80,patrolR:380},
      {type:'wasp',x:380,y:120,patrolL:200,patrolR:560},
      {type:'mite',x:300,y:340,patrolL:120,patrolR:480},
      {type:'hornet',x:240,y:160,patrolL:80,patrolR:540}
    ],
    transitions: [
      {portalX:3,portalY:14,target:'3,0',spawnX:59*C.TILE,spawnY:18*C.TILE},
      {portalX:34,portalY:14,target:'5,-1',spawnX:5*C.TILE,spawnY:6*C.TILE},
      {portalX:19,portalY:24,target:'4,1',spawnX:22*C.TILE,spawnY:5*C.TILE}
    ]
  };

  // ROOM 5,0 — Wasp Nest (60x42) — a heavily defended boss-style chamber
  const rEw=60,rEh=42;
  World.rooms['5,0'] = {
    name: 'Wasp Nest', rw:rEw, rh:rEh,
    tiles: shapeRoom(rEw,rEh,(x,y)=>{
      const cx=rEw/2,cy=rEh/2;
      return Math.pow((x-cx)/(rEw*0.48),2)+Math.pow((y-cy)/(rEh*0.47),2)<1;
    },(x,y) => {
      // Wasp paper-comb formations
      if(y>=8&&y<=11&&x>=14&&x<=18) return 4;
      if(y>=8&&y<=11&&x>=42&&x<=46) return 4;
      if(y>=20&&y<=24&&x>=26&&x<=34) return 4;
      if(y>=32&&y<=35&&x>=14&&x<=18) return 4;
      if(y>=32&&y<=35&&x>=42&&x<=46) return 4;
      // Dangerous jelly stash
      if(y===6&&(x===20||x===30||x===40)) return 9;
      if(y===28&&(x===10||x===50)) return 9;
      if(y===38&&(x===26||x===34)) return 9;
      // Big central pillars
      if((x===22||x===38)&&(y===16||y===17||y===26||y===27)) return 7;
      // Honey drips
      if(y===39&&x>=28&&x<=32) return 3;
      // Portal — west only
      if(x===3&&y===21) return 10;     // → 4,0
      return 0;
    }),
    enemies: [
      // THE HORNET QUEEN — the hive's nemesis
      {boss:true,type:'hornetQueen',x:448,y:304,patrolL:0,patrolR:0},
      {type:'hornet',x:300,y:160,patrolL:120,patrolR:780},
      {type:'hornet',x:700,y:280,patrolL:380,patrolR:880},
      {type:'wasp',x:200,y:120,patrolL:80,patrolR:560},
      {type:'wasp',x:780,y:160,patrolL:540,patrolR:920},
      {type:'wasp',x:560,y:380,patrolL:340,patrolR:840},
      {type:'mite',x:200,y:540,patrolL:80,patrolR:480},
      {type:'beetle',x:460,y:580,patrolL:240,patrolR:680}
    ],
    transitions: [
      {portalX:3,portalY:21,target:'5,-1',spawnX:46*C.TILE,spawnY:6*C.TILE}
    ]
  };

  // ROOM 1,1 — Pollen Vaults (48x32) — storage of pollen wealth
  const rFw=48,rFh=32;
  World.rooms['1,1'] = {
    name: 'Pollen Vaults', rw:rFw, rh:rFh,
    tiles: shapeRoom(rFw,rFh,(x,y)=>{
      const cx=rFw/2,cy=rFh/2;
      return Math.pow((x-cx)/(rFw*0.47),2)+Math.pow((y-cy)/(rFh*0.46),2)<1;
    },(x,y) => {
      // Vault-stacked combs
      if(y>=8&&y<=10&&x>=8&&x<=12) return 4;
      if(y>=8&&y<=10&&x>=18&&x<=22) return 4;
      if(y>=8&&y<=10&&x>=28&&x<=32) return 4;
      if(y>=8&&y<=10&&x>=38&&x<=42) return 4;
      if(y>=18&&y<=20&&x>=12&&x<=16) return 4;
      if(y>=18&&y<=20&&x>=24&&x<=28) return 4;
      if(y>=18&&y<=20&&x>=34&&x<=38) return 4;
      // Honey drops
      if(y===14&&(x===10||x===20||x===30||x===40)) return 9;
      if(y===24&&(x===14||x===26||x===36)) return 9;
      // Pillars
      if((x===14||x===24||x===34)&&(y===14||y===15)) return 7;
      // Honey drips
      if(y===26&&(x===10||x===38)) return 6;
      // Portal — north
      if(x===24&&y===3) return 10;     // → 1,0
      return 0;
    }),
    enemies: [
      {type:'wasp',x:200,y:140,patrolL:80,patrolR:540},
      {type:'beetle',x:380,y:380,patrolL:200,patrolR:600},
      {type:'wasp',x:120,y:340,patrolL:80,patrolR:340},
      {type:'beetle',x:540,y:340,patrolL:380,patrolR:680},
      {type:'moth',x:300,y:160,patrolL:120,patrolR:560},
      {type:'beetle',x:480,y:200,patrolL:280,patrolR:620},
      {type:'robber',x:620,y:120,patrolL:400,patrolR:700}
    ],
    transitions: [
      {portalX:24,portalY:3,target:'1,0',spawnX:28*C.TILE,spawnY:25*C.TILE}
    ]
  };

  // ROOM 2,1 — Larva Pits (36x46) — a deep vertical pit
  const rGw=36,rGh=46;
  World.rooms['2,1'] = {
    name: 'Larva Pits', rw:rGw, rh:rGh,
    tiles: shapeRoom(rGw,rGh,(x,y)=>{
      const cx=rGw/2,cy=rGh/2;
      return Math.pow((x-cx)/(rGw*0.42),2)+Math.pow((y-cy)/(rGh*0.48),2)<1;
    },(x,y) => {
      // Pit ledges going down
      if(y===10&&x>=10&&x<=14) return 4;
      if(y===10&&x>=22&&x<=26) return 4;
      if(y===20&&x>=12&&x<=16) return 4;
      if(y===20&&x>=20&&x<=24) return 4;
      if(y===30&&x>=8&&x<=12) return 4;
      if(y===30&&x>=24&&x<=28) return 4;
      if(y===38&&x>=14&&x<=22) return 4;
      // Royal jelly nests at the bottom
      if(y===40&&(x===10||x===26)) return 9;
      if(y===14&&(x===12||x===24)) return 9;
      if(y===24&&(x===14||x===22)) return 9;
      if(y===34&&(x===10||x===26)) return 9;
      // Pillars
      if((x===15||x===21)&&(y===24||y===34)) return 7;
      // Honey drips
      if(y===42&&x>=14&&x<=22) return 3;
      // Portal — north
      if(x===18&&y===3) return 10;     // → 2,0
      return 0;
    }),
    enemies: [
      {type:'mite',x:140,y:200,patrolL:80,patrolR:280},
      {type:'mite',x:380,y:380,patrolL:240,patrolR:480},
      {type:'beetle',x:240,y:580,patrolL:120,patrolR:380},
      {type:'wasp',x:280,y:120,patrolL:80,patrolR:440},
      {type:'hornet',x:240,y:340,patrolL:80,patrolR:440},
      {type:'mite',x:200,y:680,patrolL:120,patrolR:380},
      {type:'zombiefly',x:320,y:500,patrolL:120,patrolR:440},
      {type:'zombiefly',x:160,y:160,patrolL:80,patrolR:400}
    ],
    transitions: [
      {portalX:18,portalY:3,target:'2,0',spawnX:23*C.TILE,spawnY:36*C.TILE}
    ]
  };

  // ROOM 3,1 — Crystal Combs (50x36) — an ice-blue crystalline chamber
  const rHw=50,rHh=36;
  World.rooms['3,1'] = {
    name: 'Crystal Combs', rw:rHw, rh:rHh,
    tiles: shapeRoom(rHw,rHh,(x,y)=>{
      const cx=rHw/2,cy=rHh/2;
      return Math.pow((x-cx)/(rHw*0.47),2)+Math.pow((y-cy)/(rHh*0.46),2)<1;
    },(x,y) => {
      // Crystal-comb formations (geometric)
      if(y===8&&(x===14||x===24||x===34)) return 4;
      if(y===10&&(x===13||x===15||x===23||x===25||x===33||x===35)) return 4;
      if(y===18&&(x===10||x===20||x===30||x===40)) return 4;
      if(y===26&&(x===14||x===24||x===34)) return 4;
      if(y===28&&(x===13||x===15||x===23||x===25||x===33||x===35)) return 4;
      // Frozen jelly
      if(y===14&&(x===12||x===38)) return 9;
      if(y===22&&(x===15||x===35)) return 9;
      if(y===6&&x===24) return 9;
      if(y===30&&x===24) return 9;
      // Crystal pillars
      if((x===20||x===30)&&(y===14||y===15||y===22||y===23)) return 7;
      // Drips
      if(y===32&&(x===14||x===36)) return 3;
      // Portals — north, east
      if(x===25&&y===3) return 10;     // → 3,0
      if(x===46&&y===18) return 10;    // → 4,1
      return 0;
    }),
    enemies: [
      {type:'hornet',x:240,y:160,patrolL:80,patrolR:580},
      {type:'mite',x:160,y:380,patrolL:80,patrolR:380},
      {type:'mite',x:560,y:380,patrolL:380,patrolR:720},
      {type:'wasp',x:380,y:120,patrolL:200,patrolR:680},
      {type:'beetle',x:300,y:480,patrolL:160,patrolR:580},
      {type:'moth',x:480,y:140,patrolL:200,patrolR:700}
    ],
    transitions: [
      {portalX:25,portalY:3,target:'3,0',spawnX:32*C.TILE,spawnY:32*C.TILE},
      {portalX:46,portalY:18,target:'4,1',spawnX:5*C.TILE,spawnY:20*C.TILE}
    ]
  };

  // ROOM 4,1 — Forgotten Brood (44x40) — abandoned brood, eerie quiet
  const rIw=44,rIh=40;
  World.rooms['4,1'] = {
    name: 'Forgotten Brood', rw:rIw, rh:rIh,
    tiles: shapeRoom(rIw,rIh,(x,y)=>{
      const cx=rIw/2,cy=rIh/2;
      return Math.pow((x-cx)/(rIw*0.46),2)+Math.pow((y-cy)/(rIh*0.47),2)<1;
    },(x,y) => {
      // Empty old brood combs
      if(y>=10&&y<=12&&x>=8&&x<=12) return 4;
      if(y>=10&&y<=12&&x>=30&&x<=34) return 4;
      if(y>=20&&y<=22&&x>=14&&x<=18) return 4;
      if(y>=20&&y<=22&&x>=24&&x<=28) return 4;
      if(y>=30&&y<=32&&x>=10&&x<=14) return 4;
      if(y>=30&&y<=32&&x>=28&&x<=32) return 4;
      // Hatched jelly residue
      if(y===8&&(x===20||x===24)) return 9;
      if(y===16&&(x===12||x===32)) return 9;
      if(y===26&&(x===8||x===34)) return 9;
      if(y===34&&(x===20||x===24)) return 9;
      // Fallen pillars
      if((x===15||x===27)&&(y===14||y===15)) return 7;
      if((x===20||x===22)&&(y===26||y===27)) return 7;
      // Honey drips
      if(y===36&&(x===14||x===28)) return 3;
      // Portals — north, west
      if(x===22&&y===3) return 10;     // → 4,0
      if(x===3&&y===20) return 10;     // → 3,1
      return 0;
    }),
    enemies: [
      {type:'mite',x:160,y:380,patrolL:80,patrolR:340},
      {type:'mite',x:540,y:380,patrolL:380,patrolR:680},
      {type:'beetle',x:300,y:480,patrolL:160,patrolR:520},
      {type:'wasp',x:240,y:120,patrolL:80,patrolR:540},
      {type:'hornet',x:380,y:240,patrolL:200,patrolR:600},
      {type:'moth',x:160,y:200,patrolL:80,patrolR:480},
      {type:'beetle',x:540,y:140,patrolL:340,patrolR:680},
      {type:'zombiefly',x:440,y:400,patrolL:240,patrolR:640}
    ],
    transitions: [
      {portalX:22,portalY:3,target:'4,0',spawnX:19*C.TILE,spawnY:22*C.TILE},
      {portalX:3,portalY:20,target:'3,1',spawnX:45*C.TILE,spawnY:18*C.TILE}
    ]
  };

  // ROOM 0,2 — Underdeep (56x44) — deepest chamber, violet glow
  const rJw=56,rJh=44;
  World.rooms['0,2'] = {
    name: 'Underdeep', rw:rJw, rh:rJh,
    tiles: shapeRoom(rJw,rJh,(x,y)=>{
      const cx=rJw/2,cy=rJh/2;
      const wobble=Math.cos(y*0.35)*3;
      return Math.pow((x-cx+wobble)/(rJw*0.46),2)+Math.pow((y-cy)/(rJh*0.47),2)<1;
    },(x,y) => {
      // Strange deep formations
      if(y>=10&&y<=12&&x>=12&&x<=16) return 4;
      if(y>=10&&y<=12&&x>=40&&x<=44) return 4;
      if(y>=20&&y<=22&&x>=8&&x<=12) return 4;
      if(y>=20&&y<=22&&x>=24&&x<=30) return 4;
      if(y>=20&&y<=22&&x>=44&&x<=48) return 4;
      if(y>=30&&y<=33&&x>=18&&x<=22) return 4;
      if(y>=30&&y<=33&&x>=34&&x<=38) return 4;
      // Rare jelly — the deepest secrets
      if(y===8&&(x===20||x===36)) return 9;
      if(y===16&&(x===12||x===28||x===44)) return 9;
      if(y===28&&(x===10||x===46)) return 9;
      if(y===36&&(x===20||x===28||x===36)) return 9;
      if(y===6&&x===28) return 9;
      // Ancient pillars
      if((x===18||x===38)&&(y===16||y===17||y===26||y===27)) return 7;
      // Drips
      if(y===38&&(x===14||x===42)) return 3;
      // Portal — north only (descent point of no return)
      if(x===28&&y===3) return 10;     // → 0,1
      return 0;
    }),
    enemies: [
      {type:'hornet',x:240,y:200,patrolL:80,patrolR:680},
      {type:'hornet',x:680,y:380,patrolL:480,patrolR:840},
      {type:'mite',x:160,y:580,patrolL:80,patrolR:440},
      {type:'mite',x:740,y:580,patrolL:480,patrolR:840},
      {type:'wasp',x:380,y:120,patrolL:120,patrolR:780},
      {type:'wasp',x:560,y:240,patrolL:340,patrolR:780},
      {type:'beetle',x:300,y:580,patrolL:160,patrolR:560},
      {type:'beetle',x:600,y:580,patrolL:380,patrolR:760},
      {type:'moth',x:240,y:380,patrolL:120,patrolR:680},
      {type:'mite',x:440,y:480,patrolL:240,patrolR:680}
    ],
    transitions: [
      {portalX:28,portalY:3,target:'0,1',spawnX:26*C.TILE,spawnY:35*C.TILE}
    ]
  };

  // ROOM -1,1 — Abandoned Comb (34x26) — lightless, crumbling, treasure in the dark
  const rKw=34,rKh=26;
  World.rooms['-1,1'] = {
    name: 'Abandoned Comb', rw:rKw, rh:rKh, dark:true,
    tiles: shapeRoom(rKw,rKh,(x,y)=>{
      const cx=rKw/2,cy=rKh/2;
      return Math.pow((x-cx)/(rKw*0.46),2)+Math.pow((y-cy)/(rKh*0.46),2)<1+Math.sin(x*0.8)*0.05;
    },(x,y) => {
      // Portal — north (back up to Ancient Hive)
      if(x===17&&y===2) return 10;     // → -1,0
      // Forgotten comb caches — worth finding in the dark
      if(y>=8&&y<=9&&x>=6&&x<=8) return 4;
      if(y>=17&&y<=19&&x>=24&&x<=26) return 4;
      if(y>=20&&y<=21&&x>=10&&x<=12) return 4;
      // Old royal cells
      if(y===12&&(x===27||x===7)) return 9;
      if(y===22&&x===18) return 9;
      // Collapsed debris everywhere
      if((x*7+y*11)%37<3) return 6;
      // Broken pillars
      if(x===13&&(y===7||y===8)) return 7;
      if(x===22&&(y===13||y===14)) return 7;
      // Propolis thorns near the south wall
      if(y===23&&(x===14||x===22)) return 3;
      return 0;
    }),
    enemies: [
      {type:'moth',x:200,y:160,patrolL:100,patrolR:400},
      {type:'moth',x:380,y:280,patrolL:200,patrolR:480},
      {type:'beetle',x:160,y:300,patrolL:80,patrolR:320},
      {type:'beetle',x:400,y:180,patrolL:260,patrolR:500},
      {type:'zombiefly',x:280,y:240,patrolL:120,patrolR:440}
    ],
    transitions: [
      {portalX:17,portalY:2,target:'-1,0',spawnX:22*C.TILE,spawnY:25*C.TILE}
    ]
  };

  // ROOM 2,-1 — Flooded Cell (36x24) — a drowned chamber; the water slows you, not them
  const rLw=36,rLh=24;
  World.rooms['2,-1'] = {
    name: 'Flooded Cell', rw:rLw, rh:rLh,
    tiles: shapeRoom(rLw,rLh,(x,y)=>{
      const cx=rLw/2,cy=rLh/2;
      return Math.pow((x-cx)/(rLw*0.47),2)+Math.pow((y-cy)/(rLh*0.46),2)<1;
    },(x,y) => {
      // Portal — south (back down to Brood Chamber)
      if(x===18&&y===21) return 10;    // → 2,0
      // Dry-island rewards inside the pool
      if((x===13&&y===10)||(x===24&&y===13)) return 9;
      // The flood — a broad central pool
      if(Math.pow((x-18)/(rLw*0.30),2)+Math.pow((y-11)/(rLh*0.28),2)<1) return 11;
      // Honeycomb on the dry banks
      if(y>=4&&y<=5&&x>=10&&x<=13) return 4;
      if(y>=4&&y<=5&&x>=23&&x<=26) return 4;
      if(y>=18&&y<=19&&x>=8&&x<=10) return 4;
      if(y>=18&&y<=19&&x>=26&&x<=28) return 4;
      // Jelly on the far banks
      if(y===8&&(x===5||x===31)) return 9;
      if(y===16&&(x===4||x===32)) return 9;
      return 0;
    }),
    enemies: [
      {type:'wasp',x:280,y:100,patrolL:120,patrolR:460},
      {type:'wasp',x:380,y:300,patrolL:200,patrolR:520},
      {type:'mite',x:140,y:280,patrolL:60,patrolR:280},
      {type:'mite',x:460,y:120,patrolL:320,patrolR:540},
      {type:'moth',x:300,y:200,patrolL:140,patrolR:460}
    ],
    transitions: [
      {portalX:18,portalY:21,target:'2,0',spawnX:23*C.TILE,spawnY:5*C.TILE}
    ]
  };

  // ROOM 5,-1 — Throne Approach (52x13) — the gauntlet before the Hornet Queen
  const rMw=52,rMh=13;
  World.rooms['5,-1'] = {
    name: 'Throne Approach', rw:rMw, rh:rMh,
    tiles: shapeRoom(rMw,rMh,(x,y)=>{
      const cx=rMw/2,cy=rMh/2;
      return Math.pow((x-cx)/(rMw*0.49),2)+Math.pow((y-cy)/(rMh*0.44),2)<1;
    },(x,y) => {
      // Portals — west (Outer Tunnel), east (Wasp Nest)
      if(x===3&&y===6) return 10;      // → 4,0
      if(x===48&&y===6) return 10;     // → 5,0
      // Staggered pillars force a weave
      if(x===12&&(y===4||y===5)) return 7;
      if(x===19&&(y===7||y===8)) return 7;
      if(x===26&&(y===4||y===5)) return 7;
      if(x===33&&(y===7||y===8)) return 7;
      if(x===40&&(y===4||y===5)) return 7;
      // Propolis thorns lining the lanes
      if(y===3&&(x===16||x===30||x===44)) return 3;
      if(y===9&&(x===9||x===23||x===37)) return 3;
      // A last meal before the throne
      if(y===6&&(x===25||x===27)) return 9;
      if(y===5&&(x===45||x===46)) return 4;
      return 0;
    }),
    enemies: [
      {type:'hornet',x:240,y:90,patrolL:100,patrolR:420},
      {type:'hornet',x:540,y:110,patrolL:380,patrolR:700},
      {type:'wasp',x:160,y:80,patrolL:80,patrolR:360},
      {type:'wasp',x:420,y:120,patrolL:260,patrolR:600},
      {type:'wasp',x:660,y:90,patrolL:480,patrolR:740},
      {type:'beetle',x:340,y:130,patrolL:180,patrolR:520}
    ],
    transitions: [
      {portalX:3,portalY:6,target:'4,0',spawnX:33*C.TILE,spawnY:14*C.TILE},
      {portalX:48,portalY:6,target:'5,0',spawnX:5*C.TILE,spawnY:21*C.TILE}
    ]
  };

  // ==== LINEAR HIVE ====
  // The hive is a single path: every room has one entrance and one exit
  // (the first room only an exit, the Wasp Nest only an entrance).
  // All hand-authored portals are stripped and doorways re-placed.
  // Proof-of-concept: a 12-room path (was 18). Keeps the early debut ramp
  // through Hive Entrance (moth->wasp->robber->beetle->zombiefly->mite->hornet),
  // then the Throne Approach gauntlet into the Wasp Nest boss.
  const CHAIN=['0,0','0,-1','-1,0','1,-1','1,0','2,0','2,-1','2,1','1,1','3,0','5,-1','5,0'];
  const findFloor=(room,fromWest)=>{
    const W=room.rw,H=room.rh,cy=(H/2)|0;
    const step=fromWest?1:-1;
    for(let x=fromWest?2:W-3;fromWest?x<W-2:x>1;x+=step){
      for(const dy of [0,-1,1,-2,2,-3,3,-4,4]){
        const y=cy+dy;
        if(y<1||y>=H-1)continue;
        if(room.tiles[y]&&room.tiles[y][x]===0&&room.tiles[y][x+step]===0)return{x,y};
      }
    }
    return {x:(W/2)|0,y:cy};
  };
  for(const k of CHAIN){
    const rm=World.rooms[k];
    for(let y=0;y<rm.rh;y++)for(let x=0;x<rm.rw;x++)if(rm.tiles[y][x]===10)rm.tiles[y][x]=0;
    rm.transitions=[];
  }
  for(let i=0;i<CHAIN.length-1;i++){
    const A=World.rooms[CHAIN[i]], B=World.rooms[CHAIN[i+1]];
    const ex=findFloor(A,false), en=findFloor(B,true);
    A.tiles[ex.y][ex.x]=10;
    B.tiles[en.y][en.x]=10;
    A.transitions.push({portalX:ex.x,portalY:ex.y,target:CHAIN[i+1],spawnX:(en.x+1)*C.TILE,spawnY:en.y*C.TILE});
    B.transitions.push({portalX:en.x,portalY:en.y,target:CHAIN[i],spawnX:(ex.x-1)*C.TILE,spawnY:ex.y*C.TILE});
  }
  // Drop rooms not on the active chain so nothing off-path lingers (minimap,
  // reachability assert, saves). Re-expanding is just a matter of the CHAIN.
  Object.keys(World.rooms).forEach(k=>{ if(!CHAIN.includes(k)) delete World.rooms[k]; });
}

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

// Dev builds only: expose the core objects on window for console debugging
// (module code is no longer global the way the old inline script was).
if (import.meta.env.DEV) Object.assign(window, { C, Game, World, Waves, Input, Sfx, Music, Bridge, Lineage, Difficulty, BreedMenu, Cinematic });
