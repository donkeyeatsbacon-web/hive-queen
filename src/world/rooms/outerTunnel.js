import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 4,0 — Outer Tunnel (38x28) — corridor leading deeper out
export const key = '4,0';
export function build() {
  const rDw=38,rDh=28;
  return {
    name: 'Outer Tunnel', rw:rDw, rh:rDh,
    tiles: shapeRoom(rDw,rDh,(x,y)=>{
      const cx=rDw/2,cy=rDh/2;
      return Math.pow((x-cx)/(rDw*0.48),2)+Math.pow((y-cy)/(rDh*0.46),2)<1;
    },(x,y) => {
      // Sparse comb along the tunnel
      if(y>=10&&y<=12&&x>=10&&x<=13) return 4;
      if(y>=14&&y<=16&&x>=24&&x<=27) return 4;
      // Some jelly
      if(y===8&&(x===18||x===28)) return 9;
      if(y===20&&(x===12||x===22)) return 9;
      // Pillars
      if((x===17||x===20)&&(y===12||y===13)) return 7;
      // Honey drips
      if(y===24&&(x===16||x===22)) return 3;
      // Portals — west, east, south
      if(x===3&&y===14) return 10;     // → 3,0
      if(x===34&&y===14) return 10;    // → 5,0
      if(x===19&&y===24) return 10;    // → 4,1
      return 0;
    }),
    enemies: [
      {type:'beetle',x:200,y:160,patrolL:80,patrolR:380},
      {type:'wasp',x:380,y:120,patrolL:200,patrolR:560},
      {type:'mite',x:300,y:340,patrolL:120,patrolR:480},
      {type:'hornet',x:240,y:160,patrolL:80,patrolR:540}
    ],
    transitions: [
      {portalX:3,portalY:14,target:'3,0',spawnX:59*C.TILE,spawnY:18*C.TILE},
      {portalX:34,portalY:14,target:'5,-1',spawnX:5*C.TILE,spawnY:6*C.TILE},
      {portalX:19,portalY:24,target:'4,1',spawnX:22*C.TILE,spawnY:5*C.TILE}
    ]
  };
}
