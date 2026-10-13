import { C } from '../config.js';
import { ROOMS } from './rooms/index.js';
import { World } from './world.js';

// ======================== ROOM DEFINITIONS ========================
// Each room is defined in its own file under rooms/. Called on boot and on
// every new run, so rooms (and their enemies) always start fresh.
export function buildRooms() {
  for (const room of ROOMS) World.rooms[room.key] = room.build();

  // ==== LINEAR HIVE ====
  // The hive is a single path: every room has one entrance and one exit
  // (the first room only an exit, the Wasp Nest only an entrance).
  // All hand-authored portals are stripped and doorways re-placed.
  // Proof-of-concept: a 12-room path (was 18). Keeps the early debut ramp
  // through Hive Entrance (moth->wasp->robber->beetle->zombiefly->mite->hornet),
  // then the Throne Approach gauntlet into the Wasp Nest boss.
  const CHAIN=['0,0','0,-1','-1,0','1,-1','1,0','2,0','2,-1','2,1','1,1','3,0','5,-1','5,0'];
  const findFloor=(room,fromWest)=>{
    const W=room.rw,H=room.rh,cy=(H/2)|0;
    const step=fromWest?1:-1;
    for(let x=fromWest?2:W-3;fromWest?x<W-2:x>1;x+=step){
      for(const dy of [0,-1,1,-2,2,-3,3,-4,4]){
        const y=cy+dy;
        if(y<1||y>=H-1)continue;
        if(room.tiles[y]&&room.tiles[y][x]===0&&room.tiles[y][x+step]===0)return{x,y};
      }
    }
    return {x:(W/2)|0,y:cy};
  };
  for(const k of CHAIN){
    const rm=World.rooms[k];
    for(let y=0;y<rm.rh;y++)for(let x=0;x<rm.rw;x++)if(rm.tiles[y][x]===10)rm.tiles[y][x]=0;
    rm.transitions=[];
  }
  for(let i=0;i<CHAIN.length-1;i++){
    const A=World.rooms[CHAIN[i]], B=World.rooms[CHAIN[i+1]];
    const ex=findFloor(A,false), en=findFloor(B,true);
    A.tiles[ex.y][ex.x]=10;
    B.tiles[en.y][en.x]=10;
    A.transitions.push({portalX:ex.x,portalY:ex.y,target:CHAIN[i+1],spawnX:(en.x+1)*C.TILE,spawnY:en.y*C.TILE});
    B.transitions.push({portalX:en.x,portalY:en.y,target:CHAIN[i],spawnX:(ex.x-1)*C.TILE,spawnY:ex.y*C.TILE});
  }
  // Drop rooms not on the active chain so nothing off-path lingers (minimap,
  // reachability assert, saves). Re-expanding is just a matter of the CHAIN.
  Object.keys(World.rooms).forEach(k=>{ if(!CHAIN.includes(k)) delete World.rooms[k]; });
}
