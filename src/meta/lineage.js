import { Difficulty } from './difficulty.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== ROYAL LINEAGE (meta-progression) ========================
// Persistent across runs — its own storage key, untouched by Bridge.clear().
export const Lineage = {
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
