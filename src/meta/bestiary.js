// ======================== BESTIARY ========================
// Discovery record persists across runs (its own storage key).
export const Bestiary = {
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
