import { C } from '../config.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== PHYSICS ========================
export const Phys = {
  getTile(tx, ty) {
    const r = Game.world.rooms[Game.world.curKey];
    if (!r || ty < 0 || ty >= (r.rh||C.ROOM_H) || tx < 0 || tx >= (r.rw||C.ROOM_W)) return 1;
    return r.tiles[ty][tx];
  },
  solid(tx, ty)   { const t = this.getTile(tx, ty); return t === 1 || t === 7 },
  plat(tx, ty)    { return false },
  hazard(tx, ty)  { return this.getTile(tx, ty) === 3 },
  overlap(a, b)   { return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y },
  moveX(e) {
    e.x += e.vx;
    const b = e.getBounds();
    for (let ty = (b.y/C.TILE)|0; ty <= ((b.y+b.h-1)/C.TILE)|0; ty++) {
      if (e.vx < 0) { const tx = (b.x/C.TILE)|0; if (this.solid(tx,ty)) { e.x = (tx+1)*C.TILE-1; e.vx = 0 } }
      if (e.vx > 0) { const tx = ((b.x+b.w)/C.TILE)|0; if (this.solid(tx,ty)) { e.x = tx*C.TILE-e.w; e.vx = 0 } }
    }
  },
  moveY(e) {
    e.y += e.vy;
    const b = e.getBounds();
    for (let tx = (b.x/C.TILE)|0; tx <= ((b.x+b.w-1)/C.TILE)|0; tx++) {
      if (e.vy > 0) { const ty = ((b.y+b.h)/C.TILE)|0; if (this.solid(tx,ty)) { e.y = ty*C.TILE-e.h; e.vy = 0 } }
      if (e.vy < 0) { const ty = (b.y/C.TILE)|0; if (this.solid(tx,ty)) { e.y = (ty+1)*C.TILE; e.vy = 0 } }
    }
  },
  checkHazards(e) {
    const b = e.getBounds();
    for (let tx = (b.x/C.TILE)|0; tx <= ((b.x+b.w-1)/C.TILE)|0; tx++)
      for (let ty = (b.y/C.TILE)|0; ty <= ((b.y+b.h-1)/C.TILE)|0; ty++)
        if (this.hazard(tx,ty)) return true;
    return false;
  }
};
