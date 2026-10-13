import { C } from '../../config.js';
import { shapeRoom } from '../roomHelpers.js';

// ROOM 0,-1 — Sky Tunnel (30x44) — vertical chimney rising above the hive
export const key = '0,-1';
export function build() {
  const rBw=30,rBh=44;
  return {
    name: 'Sky Tunnel', rw:rBw, rh:rBh,
    tiles: shapeRoom(rBw,rBh,(x,y)=>{
      const cx=rBw/2,cy=rBh/2;
      // Slimmer oval — narrow vertical tube
      return Math.pow((x-cx)/(rBw*0.40),2)+Math.pow((y-cy)/(rBh*0.48),2)<1;
    },(x,y) => {
      // Narrow ledges along the climb
      if(y===8&&x>=10&&x<=12) return 4;
      if(y===8&&x>=18&&x<=20) return 4;
      if(y===16&&x>=8&&x<=10) return 4;
      if(y===16&&x>=20&&x<=22) return 4;
      if(y===24&&x>=12&&x<=14) return 4;
      if(y===24&&x>=18&&x<=20) return 4;
      if(y===32&&x>=10&&x<=12) return 4;
      if(y===32&&x>=18&&x<=20) return 4;
      // Jelly drops on ledges
      if(y===7&&(x===11||x===19)) return 9;
      if(y===15&&(x===9||x===21)) return 9;
      if(y===23&&(x===13||x===19)) return 9;
      if(y===31&&(x===11||x===19)) return 9;
      // Pillars
      if((x===14||x===16)&&(y===12||y===20||y===28)) return 7;
      // Portal — south (down to 0,0)
      if(x===15&&y===40) return 10;    // → 0,0
      return 0;
    }),
    enemies: [
      {type:'wasp',x:160,y:130,patrolL:80,patrolR:320},
      {type:'wasp',x:300,y:280,patrolL:120,patrolR:380},
      {type:'moth',x:240,y:100,patrolL:60,patrolR:380},
      {type:'moth',x:200,y:480,patrolL:80,patrolR:380},
      {type:'wasp',x:240,y:380,patrolL:60,patrolR:400}
    ],
    transitions: [
      {portalX:15,portalY:40,target:'0,0',spawnX:25*C.TILE,spawnY:5*C.TILE}
    ]
  };
}
