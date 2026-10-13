import { Music } from '../audio/music.js';
import { Sfx } from '../audio/sfx.js';
import { Game } from '../game/game.js';
import { bestOpen, howtoOpen, openBest, openHowto, openStats, statsOpen } from './panels.js';
import { refreshContinueBtn } from './title.js';

// ======================== ESC MENU ========================
export let escOpen=false, escIdx=0;
// Panels opened from the pause menu hide it without unpausing
export function setEscOpen(v){escOpen=v}
export const ESC_ITEMS=[
  {label:'RESUME',fn(){closeEsc()}},
  {label:'RESTART ROOM',fn(){closeEsc();const q=Game.queen;q.hp=q.maxHp;q.vx=0;q.vy=0;q.attacking=false;Game.world.loadRoom(Game.world.curKey)}},
  {label:'BESTIARY',fn(){openBest()}},
  {label:'HOW TO PLAY',fn(){openHowto('esc')}},
  {label:'STATS',fn(){openStats()}},
  {label(){return 'SOUND: '+(Sfx.muted?'OFF':'ON')},fn(){Sfx.setMuted(!Sfx.muted);renderEsc();if(!Sfx.muted)Sfx.play('menuSel')}},
  {label:'RETURN TO TITLE',fn(){closeEsc();Game._saveGame();Game.running=false;Music.stop();document.getElementById('hud').style.display='none';document.getElementById('waveBar').style.display='none';document.getElementById('minimap').style.display='none';document.getElementById('titleScreen').style.display='flex';refreshContinueBtn()}}
];

export function openEsc(){escOpen=true;escIdx=0;Game.paused=true;document.getElementById('escMenu').classList.add('visible');renderEsc();Sfx.play('menuOpen')}
export function closeEsc(){escOpen=false;Game.paused=false;document.getElementById('escMenu').classList.remove('visible');Sfx.play('menuClose')}
export function renderEsc(){
  const c=document.getElementById('menuItems');
  let h='';ESC_ITEMS.forEach((it,i)=>{h+=`<div class="menu-item${i===escIdx?' sel':''}" id="mi${i}">${typeof it.label==='function'?it.label():it.label}</div>`});
  c.innerHTML=h;
  ESC_ITEMS.forEach((it,i)=>{document.getElementById('mi'+i).onclick=()=>{escIdx=i;it.fn()}});
}
export function hlEsc(){ESC_ITEMS.forEach((_,i)=>{const el=document.getElementById('mi'+i);if(el){el.className='menu-item'+(i===escIdx?' sel':'')}})}
window.addEventListener('keydown',e=>{
  if(e.code==='Escape'){e.preventDefault();if(bestOpen||howtoOpen||statsOpen)return;if(!Game.running)return;if(escOpen)closeEsc();else openEsc();return}
  if(escOpen){e.preventDefault();e.stopPropagation();
    if(e.code==='ArrowUp'||e.code==='KeyW'){escIdx=(escIdx-1+ESC_ITEMS.length)%ESC_ITEMS.length;hlEsc();Sfx.play('menuMove')}
    if(e.code==='ArrowDown'||e.code==='KeyS'){escIdx=(escIdx+1)%ESC_ITEMS.length;hlEsc();Sfx.play('menuMove')}
    if(e.code==='Space'||e.code==='Enter'){Sfx.play('menuSel');ESC_ITEMS[escIdx].fn()}}
},true);
export const mb=document.getElementById('btn-menu');
if(mb)mb.addEventListener('touchstart',e=>{e.preventDefault();if(!Game.running)return;if(escOpen)closeEsc();else openEsc()},{passive:false});
