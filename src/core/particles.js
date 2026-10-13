// ======================== PARTICLE SYSTEM ========================
export class Particles {
  constructor() { this.p = [] }
  emit(x, y, n, col, opts = {}) {
    for (let i = 0; i < n; i++) this.p.push({
      x, y, vx: (Math.random()-0.5) * (opts.speed||3),
      vy: (Math.random()-0.5) * (opts.speed||3) - (opts.up||0),
      life: opts.life||30, max: opts.life||30,
      sz: opts.size||2, col, grav: opts.grav ?? 0.04
    });
  }
  update() { this.p = this.p.filter(p => { p.x += p.vx; p.y += p.vy; p.vy += p.grav; return --p.life > 0 }) }
  draw(c) { this.p.forEach(p => { c.globalAlpha = p.life/p.max; c.fillStyle = p.col; c.fillRect(p.x|0, p.y|0, p.sz, p.sz) }); c.globalAlpha = 1 }
}
