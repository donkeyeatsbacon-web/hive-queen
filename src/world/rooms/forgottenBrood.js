import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 4,1 — Forgotten Brood (44x40) — abandoned brood, eerie quiet
export const key = '4,1';
export function build() {
  const rIw=44,rIh=40;
  return {
    name: 'Forgotten Brood', rw:rIw, rh:rIh,
    tiles: shapeRoom(rIw,rIh,(x,y)=>{
      const cx=rIw/2,cy=rIh/2;
      return Math.pow((x-cx)/(rIw*0.46),2)+Math.pow((y-cy)/(rIh*0.47),2)<1;
    },(x,y) => {
      // Empty old brood combs
      if(y>=10&&y<=12&&x>=8&&x<=12) return 4;
      if(y>=10&&y<=12&&x>=30&&x<=34) return 4;
      if(y>=20&&y<=22&&x>=14&&x<=18) return 4;
      if(y>=20&&y<=22&&x>=24&&x<=28) return 4;
      if(y>=30&&y<=32&&x>=10&&x<=14) return 4;
      if(y>=30&&y<=32&&x>=28&&x<=32) return 4;
      // Hatched jelly residue
      if(y===8&&(x===20||x===24)) return 9;
      if(y===16&&(x===12||x===32)) return 9;
      if(y===26&&(x===8||x===34)) return 9;
      if(y===34&&(x===20||x===24)) return 9;
      // Fallen pillars
      if((x===15||x===27)&&(y===14||y===15)) return 7;
      if((x===20||x===22)&&(y===26||y===27)) return 7;
      // Honey drips
      if(y===36&&(x===14||x===28)) return 3;
      // Portals — north, west
      if(x===22&&y===3) return 10;     // → 4,0
      if(x===3&&y===20) return 10;     // → 3,1
      return 0;
    }),
    enemies: [
      {type:'mite',x:160,y:380,patrolL:80,patrolR:340},
      {type:'mite',x:540,y:380,patrolL:380,patrolR:680},
      {type:'beetle',x:300,y:480,patrolL:160,patrolR:520},
      {type:'wasp',x:240,y:120,patrolL:80,patrolR:540},
      {type:'hornet',x:380,y:240,patrolL:200,patrolR:600},
      {type:'moth',x:160,y:200,patrolL:80,patrolR:480},
      {type:'beetle',x:540,y:140,patrolL:340,patrolR:680},
      {type:'zombiefly',x:440,y:400,patrolL:240,patrolR:640}
    ],
    transitions: [
      {portalX:22,portalY:3,target:'4,0',spawnX:19*C.TILE,spawnY:22*C.TILE},
      {portalX:3,portalY:20,target:'3,1',spawnX:45*C.TILE,spawnY:18*C.TILE}
    ]
  };
}
