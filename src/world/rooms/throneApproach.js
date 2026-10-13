import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 5,-1 — Throne Approach (52x13) — the gauntlet before the Hornet Queen
export const key = '5,-1';
export function build() {
  const rMw=52,rMh=13;
  return {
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
}
