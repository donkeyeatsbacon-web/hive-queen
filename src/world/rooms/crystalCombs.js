import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 3,1 — Crystal Combs (50x36) — an ice-blue crystalline chamber
export const key = '3,1';
export function build() {
  const rHw=50,rHh=36;
  return {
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
}
