import { Sfx } from '../audio/sfx.js';
import { refreshContinueBtn, startGame } from './title.js';

// ======================== GAME OVER ========================
export let goOpen=false, goIdx=0;
export const GO_ITEMS=[
  {label:'RETRY',fn(){closeGo();startGame(null)}},
  {label:'RETURN TO TITLE',fn(){closeGo();document.getElementById('hud').style.display='none';document.getElementById('waveBar').style.display='none';document.getElementById('minimap').style.display='none';document.getElementById('titleScreen').style.display='flex';refreshContinueBtn()}}
];
export function openGo(){goOpen=true;goIdx=0;renderGo();document.getElementById('gameOver').classList.add('visible')}
export function closeGo(){goOpen=false;document.getElementById('gameOver').classList.remove('visible')}
export function renderGo(){
  const c=document.getElementById('goItems');
  let h='';GO_ITEMS.forEach((it,i)=>{h+=`<div class="menu-item${i===goIdx?' sel':''}" id="go${i}">${it.label}</div>`});
  c.innerHTML=h;
  GO_ITEMS.forEach((it,i)=>{document.getElementById('go'+i).onclick=()=>{goIdx=i;it.fn()}});
}
export function hlGo(){GO_ITEMS.forEach((_,i)=>{const el=document.getElementById('go'+i);if(el)el.className='menu-item'+(i===goIdx?' sel':'')})}
window.addEventListener('keydown',e=>{
  if(!goOpen)return;
  e.preventDefault();e.stopPropagation();
  if(e.code==='ArrowUp'||e.code==='KeyW'){goIdx=(goIdx-1+GO_ITEMS.length)%GO_ITEMS.length;hlGo();Sfx.play('menuMove')}
  if(e.code==='ArrowDown'||e.code==='KeyS'){goIdx=(goIdx+1)%GO_ITEMS.length;hlGo();Sfx.play('menuMove')}
  if(e.code==='Space'||e.code==='Enter'||e.code==='KeyX'){Sfx.play('menuSel');GO_ITEMS[goIdx].fn()}
},true);
