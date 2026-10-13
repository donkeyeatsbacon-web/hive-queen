import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 1,-1 — Royal Gardens (50x34) — pollen-rich flowering chamber
export const key = '1,-1';
export function build() {
  const rCw=50,rCh=34;
  return {
    name: 'Royal Gardens', rw:rCw, rh:rCh,
    tiles: shapeRoom(rCw,rCh,(x,y)=>{
      const cx=rCw/2,cy=rCh/2;
      return Math.pow((x-cx)/(rCw*0.47),2)+Math.pow((y-cy)/(rCh*0.46),2)<1;
    },(x,y) => {
      // Lots of jelly — this is a treasure room
      if(y===8&&(x===10||x===20||x===30||x===40)) return 9;
      if(y===14&&(x===14||x===24||x===34)) return 9;
      if(y===20&&(x===10||x===20||x===30||x===40)) return 9;
      if(y===26&&(x===14||x===24||x===34)) return 9;
      // Flower-comb beds
      if(y>=10&&y<=12&&x>=14&&x<=18) return 4;
      if(y>=10&&y<=12&&x>=32&&x<=36) return 4;
      if(y>=22&&y<=24&&x>=18&&x<=22) return 4;
      if(y>=22&&y<=24&&x>=28&&x<=32) return 4;
      // Decorative pillars
      if((x===24||x===26)&&(y===6||y===28)) return 7;
      // Honey drips
      if(y===30&&(x===20||x===30)) return 6;
      // Portal — south (back to 1,0)
      if(x===25&&y===30) return 10;    // → 1,0
      return 0;
    }),
    enemies: [
      // Lots of enemies because of the loot
      {type:'wasp',x:200,y:120,patrolL:80,patrolR:540},
      {type:'wasp',x:560,y:200,patrolL:340,patrolR:700},
      {type:'wasp',x:380,y:160,patrolL:160,patrolR:660},
      {type:'beetle',x:140,y:380,patrolL:80,patrolR:380},
      {type:'beetle',x:600,y:380,patrolL:400,patrolR:720},
      {type:'moth',x:300,y:80,patrolL:120,patrolR:600}
    ],
    transitions: [
      {portalX:25,portalY:30,target:'1,0',spawnX:28*C.TILE,spawnY:25*C.TILE}
    ]
  };
}
