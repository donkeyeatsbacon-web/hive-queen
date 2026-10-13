// TODO(module split): import from its own module once extracted
import { refreshDiffUI } from '../main.js';

// ======================== DIFFICULTY ========================
export const Difficulty = {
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
    refreshDiffUI();
  },
  load() { try { const m = localStorage.getItem('hive_queen_difficulty'); if (m && this.DEFS[m]) this.mode = m } catch(e) {} }
};
Difficulty.load();
