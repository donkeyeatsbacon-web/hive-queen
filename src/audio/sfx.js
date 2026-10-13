import { Music } from './music.js';

// ======================== SOUND (procedural, Web Audio) ========================
export const Sfx = {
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
    Music.setMuted(m);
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
