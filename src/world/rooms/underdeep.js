import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 0,2 — Underdeep (56x44) — deepest chamber, violet glow
export const key = '0,2';
export function build() {
  const rJw=56,rJh=44;
  return {
    name: 'Underdeep', rw:rJw, rh:rJh,
    tiles: shapeRoom(rJw,rJh,(x,y)=>{
      const cx=rJw/2,cy=rJh/2;
      const wobble=Math.cos(y*0.35)*3;
      return Math.pow((x-cx+wobble)/(rJw*0.46),2)+Math.pow((y-cy)/(rJh*0.47),2)<1;
    },(x,y) => {
      // Strange deep formations
      if(y>=10&&y<=12&&x>=12&&x<=16) return 4;
      if(y>=10&&y<=12&&x>=40&&x<=44) return 4;
      if(y>=20&&y<=22&&x>=8&&x<=12) return 4;
      if(y>=20&&y<=22&&x>=24&&x<=30) return 4;
      if(y>=20&&y<=22&&x>=44&&x<=48) return 4;
      if(y>=30&&y<=33&&x>=18&&x<=22) return 4;
      if(y>=30&&y<=33&&x>=34&&x<=38) return 4;
      // Rare jelly — the deepest secrets
      if(y===8&&(x===20||x===36)) return 9;
      if(y===16&&(x===12||x===28||x===44)) return 9;
      if(y===28&&(x===10||x===46)) return 9;
      if(y===36&&(x===20||x===28||x===36)) return 9;
      if(y===6&&x===28) return 9;
      // Ancient pillars
      if((x===18||x===38)&&(y===16||y===17||y===26||y===27)) return 7;
      // Drips
      if(y===38&&(x===14||x===42)) return 3;
      // Portal — north only (descent point of no return)
      if(x===28&&y===3) return 10;     // → 0,1
      return 0;
    }),
    enemies: [
      {type:'hornet',x:240,y:200,patrolL:80,patrolR:680},
      {type:'hornet',x:680,y:380,patrolL:480,patrolR:840},
      {type:'mite',x:160,y:580,patrolL:80,patrolR:440},
      {type:'mite',x:740,y:580,patrolL:480,patrolR:840},
      {type:'wasp',x:380,y:120,patrolL:120,patrolR:780},
      {type:'wasp',x:560,y:240,patrolL:340,patrolR:780},
      {type:'beetle',x:300,y:580,patrolL:160,patrolR:560},
      {type:'beetle',x:600,y:580,patrolL:380,patrolR:760},
      {type:'moth',x:240,y:380,patrolL:120,patrolR:680},
      {type:'mite',x:440,y:480,patrolL:240,patrolR:680}
    ],
    transitions: [
      {portalX:28,portalY:3,target:'0,1',spawnX:26*C.TILE,spawnY:35*C.TILE}
    ]
  };
}
