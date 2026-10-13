import { Sfx } from '../audio/sfx.js';
import { Lineage } from '../meta/lineage.js';
import { refreshContinueBtn } from './title.js';

// ======================== ROYAL LINEAGE PANEL ========================
export let lgOpen=false, lgIdx=0;
export function openLg(){lgOpen=true;lgIdx=0;renderLg();document.getElementById('lineage').classList.add('visible');Sfx.play('menuOpen')}
export function closeLg(){lgOpen=false;document.getElementById('lineage').classList.remove('visible');refreshContinueBtn();Sfx.play('menuClose')}
export function renderLg(){
  document.getElementById('lgPoints').textContent='POINTS: '+Lineage.data.points+'  —  earned by slaying, exploring, and conquering';
  const el=document.getElementById('lgItems');
  let h='';
  Lineage.DEFS.forEach((d,i)=>{
    const l=Lineage.lvl(d.key), maxed=l>=d.max;
    const cost=maxed?null:d.costs[l];
    const afford=!maxed&&Lineage.data.points>=cost;
    const pips='●'.repeat(l)+'○'.repeat(d.max-l);
    const right=maxed?'MAX':'COST '+cost;
    const col=maxed?'#886644':afford?'#cc88ff':'#554455';
    h+=`<div class="menu-item${i===lgIdx?' sel':''}" id="lg${i}" style="color:${col}">${d.label} &nbsp;${pips}&nbsp; ${right}<span class="lgdesc">${d.desc} per level</span></div>`;
  });
  el.innerHTML=h;
  Lineage.DEFS.forEach((d,i)=>{document.getElementById('lg'+i).onclick=()=>{lgIdx=i;lgBuy()}});
}
export function lgBuy(){
  if(Lineage.buy(lgIdx)){Sfx.play('breed');renderLg()}
  else Sfx.play('menuMove');
}
window.addEventListener('keydown',e=>{
  if(!lgOpen)return;
  e.preventDefault();e.stopPropagation();
  if(e.code==='ArrowUp'||e.code==='KeyW'){lgIdx=(lgIdx-1+Lineage.DEFS.length)%Lineage.DEFS.length;renderLg();Sfx.play('menuMove')}
  if(e.code==='ArrowDown'||e.code==='KeyS'){lgIdx=(lgIdx+1)%Lineage.DEFS.length;renderLg();Sfx.play('menuMove')}
  if(e.code==='Space'||e.code==='Enter'||e.code==='KeyX')lgBuy();
  if(e.code==='Escape')closeLg();
},true);
