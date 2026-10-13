import { Music } from '../audio/music.js';
import { Sfx } from '../audio/sfx.js';
import { Game } from '../game/game.js';
import { refreshContinueBtn } from './title.js';

// ======================== VICTORY ========================
export let vicOpen=false, vicIdx=0;
export const VIC_ITEMS=[
  {label:'KEEP PLAYING',fn(){closeVic();Game.running=true;Music.start()}},
  {label:'RETURN TO TITLE',fn(){closeVic();document.getElementById('hud').style.display='none';document.getElementById('waveBar').style.display='none';document.getElementById('minimap').style.display='none';document.getElementById('titleScreen').style.display='flex';refreshContinueBtn()}}
];
export function openVic(){vicOpen=true;vicIdx=0;renderVic();document.getElementById('victory').classList.add('visible')}
export function closeVic(){vicOpen=false;document.getElementById('victory').classList.remove('visible')}
export function renderVic(){
  const c=document.getElementById('vicItems');
  let h='';VIC_ITEMS.forEach((it,i)=>{h+=`<div class="menu-item${i===vicIdx?' sel':''}" id="vic${i}">${it.label}</div>`});
  c.innerHTML=h;
  VIC_ITEMS.forEach((it,i)=>{document.getElementById('vic'+i).onclick=()=>{vicIdx=i;it.fn()}});
}
export function hlVic(){VIC_ITEMS.forEach((_,i)=>{const el=document.getElementById('vic'+i);if(el)el.className='menu-item'+(i===vicIdx?' sel':'')})}
window.addEventListener('keydown',e=>{
  if(!vicOpen)return;
  e.preventDefault();e.stopPropagation();
  if(e.code==='ArrowUp'||e.code==='KeyW'){vicIdx=(vicIdx-1+VIC_ITEMS.length)%VIC_ITEMS.length;hlVic();Sfx.play('menuMove')}
  if(e.code==='ArrowDown'||e.code==='KeyS'){vicIdx=(vicIdx+1)%VIC_ITEMS.length;hlVic();Sfx.play('menuMove')}
  if(e.code==='Space'||e.code==='Enter'||e.code==='KeyX'){Sfx.play('menuSel');VIC_ITEMS[vicIdx].fn()}
},true);
