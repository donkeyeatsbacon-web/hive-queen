import { C } from '../config.js';

// ======================== CANVAS ========================
export const canvas = document.getElementById('game');
export const ctx = canvas.getContext('2d');
export const mmCanvas = document.getElementById('minimap');
export const mmCtx = mmCanvas.getContext('2d');

export function resizeCanvas() {
  const maxH = window.innerHeight - (('ontouchstart' in window) ? 140 : 20);
  const s = Math.min(window.innerWidth / C.VIEW_W, maxH / C.VIEW_H);
  // 2x internal resolution: sprites stay pixel-crisp (plain rects scale
  // cleanly) but text rasterizes at double detail — far more readable
  canvas.width = C.VIEW_W*2; canvas.height = C.VIEW_H*2;
  canvas.style.width = Math.floor(C.VIEW_W * s) + 'px';
  canvas.style.height = Math.floor(C.VIEW_H * s) + 'px';
  ctx.imageSmoothingEnabled = false;
}
resizeCanvas(); window.addEventListener('resize', resizeCanvas);
