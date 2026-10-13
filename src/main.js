// ================================================================
//  HIVE QUEEN ENGINE v2.0 — Top-Down Hive Defense
//  Focused on the Queen character and her drone mechanics
//  Designed for Android Studio WebView import
// ================================================================

import { Music } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
import { C } from './config.js';
import { Input } from './core/input.js';
import { Game } from './game/game.js';
import { Bestiary } from './meta/bestiary.js';
import { Difficulty } from './meta/difficulty.js';
import { Lineage } from './meta/lineage.js';
import { Bridge } from './platform/bridge.js';
import { Cinematic } from './story/cinematic.js';
import { Tutorial } from './story/tutorial.js';
import { BreedMenu } from './swarm/breedMenu.js';
import { ConsumeMenu } from './swarm/consumeMenu.js';
import { DroneStats } from './swarm/droneStats.js';
import { escOpen, openEsc } from './ui/escMenu.js';
import { goOpen } from './ui/gameOver.js';
import { vicOpen } from './ui/victory.js';
import { buildRooms } from './world/buildRooms.js';
import { Waves } from './world/waves.js';
import { World } from './world/world.js';

// Screens and menus wire up their DOM handlers when loaded; import them
// explicitly so they never depend on being pulled in indirectly.
import './ui/title.js';
import './ui/escMenu.js';
import './ui/panels.js';
import './ui/gameOver.js';
import './ui/victory.js';
import './ui/lineagePanel.js';

// ======================== GAME LOOP ========================
buildRooms();

// ---- Dev sanity check (console-only; never throws, never affects play) ----
// Catches the "enemy/resource walled in by solid tiles" bug class. Flood-fills
// each room's open tiles from its portals (+ the 0,0 start spawn) and warns if
// any enemy or resource lands ON, or is cut off behind, solid tiles.
// Remember: tile 1 = wall AND tile 7 = comb pillar are BOTH solid.
const DEV_ASSERTS = true;
function assertRoomsReachable() {
  if (!DEV_ASSERTS) return;
  const solid = t => t === 1 || t === 7;
  let warnings = 0;
  for (const key in World.rooms) {
    const room = World.rooms[key];
    const tiles = room.tiles; if (!tiles || !tiles.length) continue;
    const H = tiles.length, W = tiles[0].length;
    // Seeds the queen can reach: every portal tile, plus the start room's spawn
    const seen = Array.from({ length: H }, () => new Array(W).fill(false));
    const stack = [];
    const seed = (x, y) => { if (x>=0&&x<W&&y>=0&&y<H&&!solid(tiles[y][x])&&!seen[y][x]) { seen[y][x] = true; stack.push([x, y]); } };
    if (key === '0,0') seed(10, 16);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tiles[y][x] === 10) seed(x, y);
    while (stack.length) {
      const [x, y] = stack.pop();
      seed(x + 1, y); seed(x - 1, y); seed(x, y + 1); seed(x, y - 1);
    }
    const warn = m => { console.warn(`[dev] room ${key}: ${m}`); warnings++; };
    // An enemy is fine if its tile is reachable-open, OR wall-collision can eject
    // it into a reachable-open neighbour. Only flag the genuinely stuck/walled-off.
    const okTile = (tx, ty) => {
      if (tx < 0 || tx >= W || ty < 0 || ty >= H) return false;
      if (!solid(tiles[ty][tx]) && seen[ty][tx]) return true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = tx + dx, ny = ty + dy;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && seen[ny][nx]) return true;
      }
      return false;
    };
    (room.enemies || []).forEach((e, i) => {
      const tx = Math.floor((e.x + 8) / C.TILE), ty = Math.floor((e.y + 8) / C.TILE);
      if (!okTile(tx, ty)) warn(`enemy #${i} (${e.type}) at (${tx},${ty}) is STUCK/UNREACHABLE — walled off with no reachable open space`);
    });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if ((tiles[y][x] === 4 || tiles[y][x] === 9) && !seen[y][x]) warn(`resource tile (${x},${y}) is UNREACHABLE — walled off`);
  }
  if (warnings === 0) console.log('%c[dev] room sanity check passed — all enemies & resources reachable', 'color:#5a5');
  else console.warn(`[dev] room sanity check: ${warnings} issue(s) above`);
}
assertRoomsReachable();
// Fixed-timestep: game logic always ticks at 60Hz regardless of display
// refresh rate (the whole codebase counts frames — a 120Hz monitor must
// not run the hive at double speed). Rendering happens once per rAF.
const TICK_MS = 1000/60;
let _lastT = 0, _acc = 0;
function advanceTime(t) {
  if(!_lastT) _lastT = t;
  let dt = t - _lastT; _lastT = t;
  if(dt > 250) dt = TICK_MS;   // returning from a hidden tab: don't fast-forward
  _acc += dt;
  let steps = 0;
  while(_acc >= TICK_MS && steps < 4) {   // cap catch-up to avoid a death spiral
    if(Game.running && !escOpen) Game.update();
    _acc -= TICK_MS; steps++;
  }
  if(_acc >= TICK_MS) _acc = TICK_MS;     // drop any backlog beyond the cap
  if(Game.running) Game.draw();
}
function loop(t) {
  // A thrown frame must never kill the rAF chain (= hard freeze); log and carry on
  try { advanceTime(t) } catch(e) { console.error('frame error:', e) }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Pause when the window loses focus mid-run
window.addEventListener('blur', () => {
  if(Game.running && !escOpen && !goOpen && !vicOpen && !BreedMenu.active) openEsc();
});

// Persist the exact spot when the tab is hidden or the browser is closing, so
// reopening resumes right where they left off (autosave otherwise runs ~every 5s).
function saveOnExit(){ try{ if(Game.running) Game._saveGame(); }catch(e){} }
window.addEventListener('beforeunload', saveOnExit);
window.addEventListener('pagehide', saveOnExit);
document.addEventListener('visibilitychange', () => { if(document.hidden) saveOnExit(); });

// Android bridge hooks
window.onGamePause=function(){Game.paused=true};
window.onGameResume=function(){Game.paused=false};

// Dev builds only: expose the core objects on window for console debugging
// (module code is no longer global the way the old inline script was).
if (import.meta.env.DEV) Object.assign(window, { C, Game, World, Waves, Input, Sfx, Music, Bridge, Lineage, Difficulty, Bestiary, BreedMenu, ConsumeMenu, DroneStats, Cinematic, Tutorial });
