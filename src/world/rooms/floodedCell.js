import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 2,-1 — Flooded Cell (36x24) — a drowned chamber; the water slows you, not them
export const key = '2,-1';
export function build() {
  const rLw=36,rLh=24;
  return {
    name: 'Flooded Cell', rw:rLw, rh:rLh,
    tiles: shapeRoom(rLw,rLh,(x,y)=>{
      const cx=rLw/2,cy=rLh/2;
      return Math.pow((x-cx)/(rLw*0.47),2)+Math.pow((y-cy)/(rLh*0.46),2)<1;
    },(x,y) => {
      // Portal — south (back down to Brood Chamber)
      if(x===18&&y===21) return 10;    // → 2,0
      // Dry-island rewards inside the pool
      if((x===13&&y===10)||(x===24&&y===13)) return 9;
      // The flood — a broad central pool
      if(Math.pow((x-18)/(rLw*0.30),2)+Math.pow((y-11)/(rLh*0.28),2)<1) return 11;
      // Honeycomb on the dry banks
      if(y>=4&&y<=5&&x>=10&&x<=13) return 4;
      if(y>=4&&y<=5&&x>=23&&x<=26) return 4;
      if(y>=18&&y<=19&&x>=8&&x<=10) return 4;
      if(y>=18&&y<=19&&x>=26&&x<=28) return 4;
      // Jelly on the far banks
      if(y===8&&(x===5||x===31)) return 9;
      if(y===16&&(x===4||x===32)) return 9;
      return 0;
    }),
    enemies: [
      {type:'wasp',x:280,y:100,patrolL:120,patrolR:460},
      {type:'wasp',x:380,y:300,patrolL:200,patrolR:520},
      {type:'mite',x:140,y:280,patrolL:60,patrolR:280},
      {type:'mite',x:460,y:120,patrolL:320,patrolR:540},
      {type:'moth',x:300,y:200,patrolL:140,patrolR:460}
    ],
    transitions: [
      {portalX:18,portalY:21,target:'2,0',spawnX:23*C.TILE,spawnY:5*C.TILE}
    ]
  };
}
