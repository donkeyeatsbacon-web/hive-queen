import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 0,1 — Deep Comb (52x40, was 32x24 → 2.71x area)
export const key = '0,1';
export function build() {
  const rdw=52,rdh=40;
  return {
    name: 'Deep Comb', rw:rdw, rh:rdh,
    tiles: shapeRoom(rdw,rdh,(x,y)=>{
      const cx=rdw/2,cy=rdh/2;
      const wobble=Math.sin(y*0.4)*3;
      return Math.pow((x-cx+wobble)/(rdw*0.46),2)+Math.pow((y-cy)/(rdh*0.47),2)<1;
    },(x,y) => {
      // Stacked comb shelves
      if(y>=8&&y<=10&&x>=12&&x<=18) return 4;
      if(y>=8&&y<=10&&x>=32&&x<=38) return 4;
      if(y>=18&&y<=21&&x>=22&&x<=28) return 4;
      if(y>=26&&y<=29&&x>=10&&x<=15) return 4;
      if(y>=26&&y<=29&&x>=36&&x<=41) return 4;
      // Royal jelly pockets
      if(y===14&&(x===14||x===36)) return 9;
      if(y===24&&(x===10||x===42)) return 9;
      if(y===32&&(x===20||x===32)) return 9;
      if(y===6&&x===26) return 9;
      // Pillars
      if((x===20||x===32)&&(y===15||y===16)) return 7;
      if((x===14||x===38)&&(y===22||y===23)) return 7;
      // Drips
      if(y===34&&x>=22&&x<=28) return 3;
      // Portals — north, south
      if(x===26&&y===3) return 10;     // → 0,0
      if(x===26&&y===37) return 10;    // → 0,2
      return 0;
    }),
    enemies: [
      {type:'mite',x:200,y:260,patrolL:80,patrolR:520},
      {type:'mite',x:600,y:260,patrolL:420,patrolR:780},
      {type:'beetle',x:380,y:480,patrolL:200,patrolR:640},
      {type:'wasp',x:280,y:100,patrolL:100,patrolR:720},
      {type:'moth',x:640,y:140,patrolL:360,patrolR:780},
      {type:'hornet',x:480,y:200,patrolL:200,patrolR:740},
      {type:'wasp',x:160,y:380,patrolL:60,patrolR:440},
      {type:'robber',x:700,y:420,patrolL:440,patrolR:760}
    ],
    transitions: [
      {portalX:26,portalY:3,target:'0,0',spawnX:25*C.TILE,spawnY:27*C.TILE},
      {portalX:26,portalY:37,target:'0,2',spawnX:28*C.TILE,spawnY:5*C.TILE}
    ]
  };
}
