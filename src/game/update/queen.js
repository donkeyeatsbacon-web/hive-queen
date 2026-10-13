import { C } from '../../config.js';
import { Input } from '../../core/input.js';
import { Phys } from '../../core/physics.js';

export function updateQueenMovement(game, q) {
  // === QUEEN MOVEMENT (top-down 8-dir) ===
  let mx=0, my=0;
  if(Input.left()){mx=-1;q.facing=-1}
  if(Input.right()){mx=1;q.facing=1}
  if(Input.up()) my=-1;
  if(Input.down()) my=1;
  // Normalize diagonal
  if(mx&&my){mx*=0.707;my*=0.707}
  q.vx+=mx*0.8; q.vy+=my*0.8;
  q.vx*=C.FRICTION; q.vy*=C.FRICTION;
  if(Math.abs(q.vx)>C.MOVE_SPEED)q.vx=Math.sign(q.vx)*C.MOVE_SPEED;
  if(Math.abs(q.vy)>C.MOVE_SPEED)q.vy=Math.sign(q.vy)*C.MOVE_SPEED;
  if(Math.abs(q.vx)<0.1)q.vx=0;
  if(Math.abs(q.vy)<0.1)q.vy=0;

  // Flood water drags the queen down to half speed
  const wtx=((q.x+q.w/2)/C.TILE)|0, wty=((q.y+q.h/2)/C.TILE)|0;
  if(Phys.getTile(wtx,wty)===11){
    q.vx*=0.55;q.vy*=0.55;
    if(game.gameFrame%18===0&&(q.vx||q.vy))
      game.particles.emit(q.x+7,q.y+q.h-2,2,'#66aadd',{speed:0.7,up:0.4,life:14,sz:1});
  }

  Phys.moveX(q); Phys.moveY(q);
}
