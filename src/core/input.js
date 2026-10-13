// TODO(module split): import from its own module once extracted
import { BreedMenu, Cinematic } from '../main.js';

// ======================== INPUT ========================
export const Input = {
  keys: {}, jp: {}, jr: {},
  init() {
    window.addEventListener('keydown', e => {
      if (!this.keys[e.code]) this.jp[e.code] = true;
      this.keys[e.code] = true;
      if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Escape','KeyE','KeyV','Tab'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; this.jr[e.code] = true });
    window.nativeKeyDown = c => { if (!this.keys[c]) this.jp[c] = true; this.keys[c] = true };
    window.nativeKeyUp = c => { this.keys[c] = false; this.jr[c] = true };
    this._touch();
  },
  _touch() {
    const bind = (id, kc) => {
      const b = document.getElementById(id); if (!b) return;
      const on = e => { e.preventDefault(); b.classList.add('active'); if (!this.keys[kc]) this.jp[kc] = true; this.keys[kc] = true };
      const off = e => { e.preventDefault(); b.classList.remove('active'); this.keys[kc] = false };
      b.addEventListener('touchstart', on, {passive:false});
      b.addEventListener('touchend', off, {passive:false});
      b.addEventListener('touchcancel', off, {passive:false});
    };
    bind('btn-left','KeyA'); bind('btn-right','KeyD');
    bind('btn-jump','Space'); bind('btn-attack','KeyX');
    if ('ontouchstart' in window) document.getElementById('touchControls').style.display = 'block';
  },
  held(c) { return !!this.keys[c] },
  pressed(c) { return !!this.jp[c] },
  // Queen moves on WASD; the swarm is steered with the arrow keys
  left()  { return this.held('KeyA') },
  right() { return this.held('KeyD') },
  up()    { return this.held('KeyW') },
  down()  { return this.held('KeyS') },
  swarmLeft()  { return this.held('ArrowLeft') },
  swarmRight() { return this.held('ArrowRight') },
  swarmUp()    { return this.held('ArrowUp') },
  swarmDown()  { return this.held('ArrowDown') },
  jump()  { return this.pressed('ArrowUp') || this.pressed('KeyW') },
  // Space stings AND injects (corpse proximity decides); X/Z consumes a drone
  attack(){ return this.pressed('Space')   || this.pressed('KeyE') },
  consume(){ return this.pressed('KeyX')   || this.pressed('KeyZ') },
  regenDrone(){ return this.pressed('KeyV') },
  flush() { this.jp = {}; this.jr = {} }
};
Input.init();
// Direct keydown listener for breed menu (bypasses Input system).
// Suppressed while a cinematic is playing so its Space presses page the
// cinematic instead of secretly driving the menu behind it.
window.addEventListener('keydown', e => {
  if (BreedMenu.active &&
      !Cinematic.active) {
    e.preventDefault();
    e.stopImmediatePropagation();
    BreedMenu._onKey(e.code);
  }
}, true); // capture phase — fires before everything else
