import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 0,0 — Queen's Chamber (50x32, was 30x20 → 2.67x area)
export const key = '0,0';
export function build() {
  const r0w=50,r0h=32;
  return {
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
}
