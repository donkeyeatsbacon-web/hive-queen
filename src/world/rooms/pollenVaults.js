import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 1,1 — Pollen Vaults (48x32) — storage of pollen wealth
export const key = '1,1';
export function build() {
  const rFw=48,rFh=32;
  return {
    name: 'Pollen Vaults', rw:rFw, rh:rFh,
    tiles: shapeRoom(rFw,rFh,(x,y)=>{
      const cx=rFw/2,cy=rFh/2;
      return Math.pow((x-cx)/(rFw*0.47),2)+Math.pow((y-cy)/(rFh*0.46),2)<1;
    },(x,y) => {
      // Vault-stacked combs
      if(y>=8&&y<=10&&x>=8&&x<=12) return 4;
      if(y>=8&&y<=10&&x>=18&&x<=22) return 4;
      if(y>=8&&y<=10&&x>=28&&x<=32) return 4;
      if(y>=8&&y<=10&&x>=38&&x<=42) return 4;
      if(y>=18&&y<=20&&x>=12&&x<=16) return 4;
      if(y>=18&&y<=20&&x>=24&&x<=28) return 4;
      if(y>=18&&y<=20&&x>=34&&x<=38) return 4;
      // Honey drops
      if(y===14&&(x===10||x===20||x===30||x===40)) return 9;
      if(y===24&&(x===14||x===26||x===36)) return 9;
      // Pillars
      if((x===14||x===24||x===34)&&(y===14||y===15)) return 7;
      // Honey drips
      if(y===26&&(x===10||x===38)) return 6;
      // Portal — north
      if(x===24&&y===3) return 10;     // → 1,0
      return 0;
    }),
    enemies: [
      {type:'wasp',x:200,y:140,patrolL:80,patrolR:540},
      {type:'beetle',x:380,y:380,patrolL:200,patrolR:600},
      {type:'wasp',x:120,y:340,patrolL:80,patrolR:340},
      {type:'beetle',x:540,y:340,patrolL:380,patrolR:680},
      {type:'moth',x:300,y:160,patrolL:120,patrolR:560},
      {type:'beetle',x:480,y:200,patrolL:280,patrolR:620},
      {type:'robber',x:620,y:120,patrolL:400,patrolR:700}
    ],
    transitions: [
      {portalX:24,portalY:3,target:'1,0',spawnX:28*C.TILE,spawnY:25*C.TILE}
    ]
  };
}
