import { C } from '../../config.js';

export function updateCamera(game, q) {
  // === CAMERA: center on queen ===
  const room = game.world.rooms[game.world.curKey];
  const roomPxW = (room?room.rw||C.ROOM_W:C.ROOM_W)*C.TILE;
  const roomPxH = (room?room.rh||C.ROOM_H:C.ROOM_H)*C.TILE;
  game.camX = Math.max(0, Math.min(q.x+q.w/2-C.VIEW_W/2, roomPxW-C.VIEW_W));
  game.camY = Math.max(0, Math.min(q.y+q.h/2-C.VIEW_H/2, roomPxH-C.VIEW_H));
}
