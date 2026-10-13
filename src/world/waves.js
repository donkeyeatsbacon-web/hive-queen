import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Enemy } from '../entities/enemy.js';
import { Bridge } from '../platform/bridge.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== WAVE SYSTEM ========================
export const Waves = {
  current: 0, timer: 0, spawnTimer: 0, active: false,
  enemiesLeft: 0, totalEnemies: 0, betweenWaves: true, betweenTimer: 300,
  defs: [
    {enemies:[{type:'wasp',count:3}], spawnRate:90},
    {enemies:[{type:'wasp',count:4},{type:'mite',count:2}], spawnRate:75},
    {enemies:[{type:'wasp',count:3},{type:'beetle',count:2}], spawnRate:70},
    {enemies:[{type:'moth',count:5},{type:'wasp',count:3}], spawnRate:60},
    {enemies:[{type:'mite',count:4},{type:'beetle',count:3},{type:'wasp',count:3}], spawnRate:50},
    {enemies:[{type:'wasp',count:6},{type:'moth',count:4},{type:'beetle',count:2}], spawnRate:45},
    {enemies:[{type:'mite',count:5},{type:'beetle',count:4},{type:'wasp',count:4},{type:'moth',count:3}], spawnRate:40},
  ],
  _queue: [],
  startWave() {
    if(this.current >= this.defs.length) {
      // Endless scaling after defined waves
      const scale = 1 + (this.current - this.defs.length) * 0.3;
      const types = ['wasp','beetle','moth','ant'];
      this._queue = [];
      for(let i=0;i<6+this.current;i++) this._queue.push(types[Math.random()*4|0]);
      this.spawnTimer = 0; this.active = true; this.betweenWaves = false;
      this.totalEnemies = this._queue.length; this.enemiesLeft = this.totalEnemies;
      return;
    }
    const w = this.defs[this.current];
    this._queue = [];
    w.enemies.forEach(e => { for(let i=0;i<e.count;i++) this._queue.push(e.type) });
    // Shuffle
    for(let i=this._queue.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[this._queue[i],this._queue[j]]=[this._queue[j],this._queue[i]]}
    this.spawnTimer = 0; this.active = true; this.betweenWaves = false;
    this.totalEnemies = this._queue.length; this.enemiesLeft = this.totalEnemies;
  },
  update() {
    if(this.betweenWaves) {
      this.betweenTimer--;
      if(this.betweenTimer<=0) { this.startWave(); }
      return;
    }
    if(!this.active) return;
    this.timer++;
    const rate = this.current < this.defs.length ? this.defs[this.current].spawnRate : Math.max(30, 60-this.current*2);
    if(this._queue.length>0 && this.timer-this.spawnTimer >= rate) {
      this.spawnTimer = this.timer;
      const type = this._queue.shift();
      this._spawnEnemy(type);
    }
    // Check wave complete
    const aliveEnemies = Game.enemies.filter(e=>e.alive).length;
    if(this._queue.length===0 && aliveEnemies===0) {
      this.active = false;
      this.current++;
      this.betweenWaves = true;
      this.betweenTimer = 360;
      Game.showPopup('WAVE '+this.current+' COMPLETE!');
      Sfx.play('fanfare');
      Game.particles.emit(Game.queen.x+7,Game.queen.y+7,20,C.COLORS.queenLight,{speed:4,up:3,life:30,sz:2});
      Bridge.vibrate(50);
      // Bonus
      Game.honey = Math.min(Game.honey+20, Game.maxHoney);
    }
  },
  _spawnEnemy(type) {
    const room = Game.world.rooms[Game.world.curKey];
    if(!room) return;
    // Find spawn point at room edges
    const side = Math.random()>0.5?'left':'right';
    const sx = side==='left'?C.TILE*2:C.VIEW_W-C.TILE*3;
    const sy = C.TILE*(3+Math.random()*8|0);
    const pL = Math.max(C.TILE*2, sx-C.TILE*6);
    const pR = Math.min(C.VIEW_W-C.TILE*3, sx+C.TILE*6);
    Game.enemies.push(new Enemy({type, x:sx, y:sy, patrolL:pL, patrolR:pR, dir:side==='left'?1:-1}));
    Game.particles.emit(sx+8,sy+8,8,'#ff4444',{speed:3,life:15,sz:2});
  }
};
