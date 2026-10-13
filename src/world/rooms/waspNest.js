import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 5,0 — Wasp Nest (60x42) — a heavily defended boss-style chamber
export const key = '5,0';
export function build() {
  const rEw=60,rEh=42;
  return {
    name: 'Wasp Nest', rw:rEw, rh:rEh,
    tiles: shapeRoom(rEw,rEh,(x,y)=>{
      const cx=rEw/2,cy=rEh/2;
      return Math.pow((x-cx)/(rEw*0.48),2)+Math.pow((y-cy)/(rEh*0.47),2)<1;
    },(x,y) => {
      // Wasp paper-comb formations
      if(y>=8&&y<=11&&x>=14&&x<=18) return 4;
      if(y>=8&&y<=11&&x>=42&&x<=46) return 4;
      if(y>=20&&y<=24&&x>=26&&x<=34) return 4;
      if(y>=32&&y<=35&&x>=14&&x<=18) return 4;
      if(y>=32&&y<=35&&x>=42&&x<=46) return 4;
      // Dangerous jelly stash
      if(y===6&&(x===20||x===30||x===40)) return 9;
      if(y===28&&(x===10||x===50)) return 9;
      if(y===38&&(x===26||x===34)) return 9;
      // Big central pillars
      if((x===22||x===38)&&(y===16||y===17||y===26||y===27)) return 7;
      // Honey drips
      if(y===39&&x>=28&&x<=32) return 3;
      // Portal — west only
      if(x===3&&y===21) return 10;     // → 4,0
      return 0;
    }),
    enemies: [
      // THE HORNET QUEEN — the hive's nemesis
      {boss:true,type:'hornetQueen',x:448,y:304,patrolL:0,patrolR:0},
      {type:'hornet',x:300,y:160,patrolL:120,patrolR:780},
      {type:'hornet',x:700,y:280,patrolL:380,patrolR:880},
      {type:'wasp',x:200,y:120,patrolL:80,patrolR:560},
      {type:'wasp',x:780,y:160,patrolL:540,patrolR:920},
      {type:'wasp',x:560,y:380,patrolL:340,patrolR:840},
      {type:'mite',x:200,y:540,patrolL:80,patrolR:480},
      {type:'beetle',x:460,y:580,patrolL:240,patrolR:680}
    ],
    transitions: [
      {portalX:3,portalY:21,target:'5,-1',spawnX:46*C.TILE,spawnY:6*C.TILE}
    ]
  };
}
