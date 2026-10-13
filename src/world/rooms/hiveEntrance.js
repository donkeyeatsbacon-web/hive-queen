import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 3,0 — Hive Entrance (64x36, was 40x22 → 2.62x area)
export const key = '3,0';
export function build() {
  const r3w=64,r3h=36;
  return {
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
}
