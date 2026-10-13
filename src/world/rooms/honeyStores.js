import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 1,0 — Honey Stores (56x30, was 35x18 → 2.67x area)
export const key = '1,0';
export function build() {
  const r1w=56,r1h=30;
  return {
    name: 'Honey Stores', rw:r1w, rh:r1h,
    tiles: shapeRoom(r1w,r1h,(x,y)=>{
      const cx=r1w/2,cy=r1h/2;
      return Math.pow((x-cx)/(r1w*0.47),2)+Math.pow((y-cy)/(r1h*0.46),2)<1;
    },(x,y) => {
      // Honey storage clusters
      if(y>=6&&y<=9&&x>=8&&x<=12) return 4;
      if(y>=6&&y<=9&&x>=42&&x<=46) return 4;
      if(y>=16&&y<=20&&x>=24&&x<=30) return 4;
      if(y>=18&&y<=21&&x>=12&&x<=15) return 4;
      if(y>=18&&y<=21&&x>=40&&x<=43) return 4;
      // Royal jelly drops
      if(y===12&&(x===14||x===28||x===42)) return 9;
      if(y===5&&(x===22||x===34)) return 9;
      if(y===23&&(x===8||x===47)) return 9;
      // Honey support pillars
      if((x===19||x===36)&&(y>=10&&y<=14)) return 7;
      // Honey drips along the bottom
      if(y===24&&(x===16||x===28||x===40)) return 6;
      if(y===25&&x>=22&&x<=24) return 3;
      if(y===25&&x>=32&&x<=34) return 3;
      // Portals — west, east, north, south
      if(x===3&&y===15) return 10;     // → 0,0
      if(x===52&&y===15) return 10;    // → 2,0
      if(x===28&&y===3) return 10;     // → 1,-1
      if(x===28&&y===26) return 10;    // → 1,1
      return 0;
    }),
    enemies: [
      {type:'wasp',x:280,y:100,patrolL:160,patrolR:560},
      {type:'wasp',x:600,y:160,patrolL:400,patrolR:780},
      {type:'moth',x:400,y:80,patrolL:200,patrolR:600},
      {type:'moth',x:240,y:360,patrolL:120,patrolR:480},
      {type:'wasp',x:600,y:380,patrolL:440,patrolR:780},
      {type:'robber',x:760,y:80,patrolL:560,patrolR:840},
      {type:'robber',x:120,y:400,patrolL:80,patrolR:360}
    ],
    transitions: [
      {portalX:3,portalY:15,target:'0,0',spawnX:45*C.TILE,spawnY:16*C.TILE},
      {portalX:52,portalY:15,target:'2,0',spawnX:5*C.TILE,spawnY:20*C.TILE},
      {portalX:28,portalY:3,target:'1,-1',spawnX:25*C.TILE,spawnY:28*C.TILE},
      {portalX:28,portalY:26,target:'1,1',spawnX:23*C.TILE,spawnY:3*C.TILE}
    ]
  };
}
