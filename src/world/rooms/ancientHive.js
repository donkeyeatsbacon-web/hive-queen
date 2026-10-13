import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM -1,0 — Ancient Hive (44x30) — west of Queen's Chamber, crumbling old chambers
export const key = '-1,0';
export function build() {
  const rAw=44,rAh=30;
  return {
    name: 'Ancient Hive', rw:rAw, rh:rAh,
    tiles: shapeRoom(rAw,rAh,(x,y)=>{
      const cx=rAw/2,cy=rAh/2;
      return Math.pow((x-cx)/(rAw*0.46),2)+Math.pow((y-cy)/(rAh*0.46),2)<1;
    },(x,y) => {
      // Crumbled comb piles
      if(y>=8&&y<=10&&x>=8&&x<=11) return 4;
      if(y>=12&&y<=14&&x>=18&&x<=21) return 4;
      if(y>=18&&y<=21&&x>=10&&x<=13) return 4;
      if(y>=20&&y<=22&&x>=28&&x<=32) return 4;
      // Old jelly remnants
      if(y===6&&(x===14||x===28)) return 9;
      if(y===16&&(x===8||x===34)) return 9;
      if(y===24&&x===20) return 9;
      // Cracked pillars
      if(x===15&&(y===15||y===16)) return 7;
      if(x===28&&(y===10||y===11)) return 7;
      if(y===26&&(x===14||x===28)) return 3;
      // Portals — east, south
      if(x===40&&y===15) return 10;    // → 0,0
      if(x===22&&y===27) return 10;    // → -1,1 (Abandoned Comb)
      return 0;
    }),
    enemies: [
      {type:'beetle',x:200,y:160,patrolL:80,patrolR:380},
      {type:'beetle',x:480,y:340,patrolL:300,patrolR:640},
      {type:'moth',x:300,y:80,patrolL:120,patrolR:560},
      {type:'moth',x:480,y:120,patrolL:280,patrolR:640}
    ],
    transitions: [
      {portalX:40,portalY:15,target:'0,0',spawnX:5*C.TILE,spawnY:16*C.TILE},
      {portalX:22,portalY:27,target:'-1,1',spawnX:17*C.TILE,spawnY:4*C.TILE}
    ]
  };
}
