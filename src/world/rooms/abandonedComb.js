import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM -1,1 — Abandoned Comb (34x26) — lightless, crumbling, treasure in the dark
export const key = '-1,1';
export function build() {
  const rKw=34,rKh=26;
  return {
    name: 'Abandoned Comb', rw:rKw, rh:rKh, dark:true,
    tiles: shapeRoom(rKw,rKh,(x,y)=>{
      const cx=rKw/2,cy=rKh/2;
      return Math.pow((x-cx)/(rKw*0.46),2)+Math.pow((y-cy)/(rKh*0.46),2)<1+Math.sin(x*0.8)*0.05;
    },(x,y) => {
      // Portal — north (back up to Ancient Hive)
      if(x===17&&y===2) return 10;     // → -1,0
      // Forgotten comb caches — worth finding in the dark
      if(y>=8&&y<=9&&x>=6&&x<=8) return 4;
      if(y>=17&&y<=19&&x>=24&&x<=26) return 4;
      if(y>=20&&y<=21&&x>=10&&x<=12) return 4;
      // Old royal cells
      if(y===12&&(x===27||x===7)) return 9;
      if(y===22&&x===18) return 9;
      // Collapsed debris everywhere
      if((x*7+y*11)%37<3) return 6;
      // Broken pillars
      if(x===13&&(y===7||y===8)) return 7;
      if(x===22&&(y===13||y===14)) return 7;
      // Propolis thorns near the south wall
      if(y===23&&(x===14||x===22)) return 3;
      return 0;
    }),
    enemies: [
      {type:'moth',x:200,y:160,patrolL:100,patrolR:400},
      {type:'moth',x:380,y:280,patrolL:200,patrolR:480},
      {type:'beetle',x:160,y:300,patrolL:80,patrolR:320},
      {type:'beetle',x:400,y:180,patrolL:260,patrolR:500},
      {type:'zombiefly',x:280,y:240,patrolL:120,patrolR:440}
    ],
    transitions: [
      {portalX:17,portalY:2,target:'-1,0',spawnX:22*C.TILE,spawnY:25*C.TILE}
    ]
  };
}
