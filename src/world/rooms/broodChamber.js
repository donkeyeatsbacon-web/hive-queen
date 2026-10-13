import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 2,0 — Brood Chamber (46x40, was 28x25 → 2.63x area)
export const key = '2,0';
export function build() {
  const r2w=46,r2h=40;
  return {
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
}
