import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 2,1 — Larva Pits (36x46) — a deep vertical pit
export const key = '2,1';
export function build() {
  const rGw=36,rGh=46;
  return {
    name: 'Larva Pits', rw:rGw, rh:rGh,
    tiles: shapeRoom(rGw,rGh,(x,y)=>{
      const cx=rGw/2,cy=rGh/2;
      return Math.pow((x-cx)/(rGw*0.42),2)+Math.pow((y-cy)/(rGh*0.48),2)<1;
    },(x,y) => {
      // Pit ledges going down
      if(y===10&&x>=10&&x<=14) return 4;
      if(y===10&&x>=22&&x<=26) return 4;
      if(y===20&&x>=12&&x<=16) return 4;
      if(y===20&&x>=20&&x<=24) return 4;
      if(y===30&&x>=8&&x<=12) return 4;
      if(y===30&&x>=24&&x<=28) return 4;
      if(y===38&&x>=14&&x<=22) return 4;
      // Royal jelly nests at the bottom
      if(y===40&&(x===10||x===26)) return 9;
      if(y===14&&(x===12||x===24)) return 9;
      if(y===24&&(x===14||x===22)) return 9;
      if(y===34&&(x===10||x===26)) return 9;
      // Pillars
      if((x===15||x===21)&&(y===24||y===34)) return 7;
      // Honey drips
      if(y===42&&x>=14&&x<=22) return 3;
      // Portal — north
      if(x===18&&y===3) return 10;     // → 2,0
      return 0;
    }),
    enemies: [
      {type:'mite',x:140,y:200,patrolL:80,patrolR:280},
      {type:'mite',x:380,y:380,patrolL:240,patrolR:480},
      {type:'beetle',x:240,y:580,patrolL:120,patrolR:380},
      {type:'wasp',x:280,y:120,patrolL:80,patrolR:440},
      {type:'hornet',x:240,y:340,patrolL:80,patrolR:440},
      {type:'mite',x:200,y:680,patrolL:120,patrolR:380},
      {type:'zombiefly',x:320,y:500,patrolL:120,patrolR:440},
      {type:'zombiefly',x:160,y:160,patrolL:80,patrolR:400}
    ],
    transitions: [
      {portalX:18,portalY:3,target:'2,0',spawnX:23*C.TILE,spawnY:36*C.TILE}
    ]
  };
}
