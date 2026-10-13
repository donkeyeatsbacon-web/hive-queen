import { Sfx } from './sfx.js';

// ======================== MUSIC (ambient hive hum) ========================
export const Music = {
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
