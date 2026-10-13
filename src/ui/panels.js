import { Sfx } from '../audio/sfx.js';
import { Boss } from '../entities/boss.js';
import { Robber } from '../entities/robber.js';
import { Zombie, ZombieFly } from '../entities/zombieFly.js';
import { Game } from '../game/game.js';
import { Bestiary } from '../meta/bestiary.js';
import { Spr } from '../render/sprites.js';
import { openEsc, setEscOpen } from './escMenu.js';

// --- Bestiary panel (from pause) ---
export let bestOpen=false;
export function bestThumb(type,seen){
  const cv=document.createElement('canvas');cv.width=44;cv.height=44;
  const c2=cv.getContext('2d');c2.imageSmoothingEnabled=false;
  c2.save();
  try{
    if(type==='hornetQueen'){c2.scale(1.35,1.35);const b=new Boss({x:0,y:0,type:'hornetQueen',patrolL:0,patrolR:0});b.frame=10;b.draw(c2)}
    else if(type==='bird'){
      c2.scale(2.2,2.2);c2.translate(10,10);
      c2.fillStyle='#443626';
      c2.beginPath();c2.moveTo(-8,0);c2.lineTo(5,-2.5);c2.lineTo(9,0);c2.lineTo(5,2.5);c2.closePath();c2.fill();
      c2.fillStyle='#5a4a34';
      c2.beginPath();c2.moveTo(-2,0);c2.lineTo(-7,-7);c2.lineTo(2,-1.5);c2.closePath();c2.fill();
      c2.beginPath();c2.moveTo(-2,0);c2.lineTo(-7,7);c2.lineTo(2,1.5);c2.closePath();c2.fill();
    }
    else if(type==='robber'){c2.scale(2.2,2.2);const r=new Robber({x:2,y:2,patrolL:0,patrolR:0});r.frame=10;r.draw(c2)}
    else if(type==='zombiefly'){c2.scale(2.2,2.2);const z=new ZombieFly({x:2,y:2,patrolL:0,patrolR:0});z.frame=10;z.draw(c2)}
    else if(type==='zombie'){c2.scale(2.2,2.2);const z=new Zombie({x:2,y:2});z.frame=10;z.draw(c2)}
    else {c2.scale(2.2,2.2);Spr.enemy(c2,2,2,type,10,1,1)}
  }catch(e){}
  c2.restore();
  if(!seen){c2.globalCompositeOperation='source-in';c2.fillStyle='#2b2320';c2.fillRect(0,0,44,44)}
  return cv;
}
export function renderBest(){
  const list=document.getElementById('bestList');
  list.innerHTML='';
  let found=0;
  Bestiary.ORDER.forEach(t=>{
    const seen=!!Bestiary.seen[t];
    if(seen)found++;
    const row=document.createElement('div');
    row.className='best-row'+(seen?'':' unknown');
    row.appendChild(bestThumb(t,seen));
    const txt=document.createElement('div');
    const info=Bestiary.INFO[t];
    txt.innerHTML='<div class="best-name">'+(seen?info.name:'?????')+'</div>'+
                  '<div class="best-desc">'+(seen?info.desc:'This threat has not yet shown itself.')+'</div>';
    row.appendChild(txt);
    list.appendChild(row);
  });
  document.getElementById('bestCount').textContent='THREATS CATALOGUED: '+found+' / '+Bestiary.ORDER.length;
}
export function openBest(){
  bestOpen=true;
  setEscOpen(false);document.getElementById('escMenu').classList.remove('visible');
  renderBest();
  document.getElementById('bestiary').classList.add('visible');
  Sfx.play('menuOpen');
}
export function closeBest(){
  bestOpen=false;
  document.getElementById('bestiary').classList.remove('visible');
  openEsc();
}
window.addEventListener('keydown',e=>{
  if(!bestOpen)return;
  if(e.code==='Escape'||e.code==='Space'||e.code==='Enter'){e.preventDefault();e.stopImmediatePropagation();closeBest()}
},true);

// --- How to Play panel (from the pause menu or the title screen) ---
export let howtoOpen=false, howtoFrom='title';
export function openHowto(from){
  howtoOpen=true; howtoFrom=from||'title';
  if(from==='esc'){ setEscOpen(false); document.getElementById('escMenu').classList.remove('visible'); }
  document.getElementById('howto').classList.add('visible');
  Sfx.play('menuOpen');
}
export function closeHowto(){
  howtoOpen=false;
  document.getElementById('howto').classList.remove('visible');
  if(howtoFrom==='esc') openEsc(); else Sfx.play('menuClose');
}
window.addEventListener('keydown',e=>{
  if(!howtoOpen)return;
  if(e.code==='Escape'||e.code==='Space'||e.code==='Enter'){e.preventDefault();e.stopImmediatePropagation();closeHowto()}
},true);
document.getElementById('howto').addEventListener('click',closeHowto);
{ const hb=document.getElementById('howtoBtn'); if(hb) hb.onclick=e=>{e.stopPropagation();openHowto('title')}; }

// --- Stat screen (from the pause menu) ---
export let statsOpen=false;
export function openStats(){
  statsOpen=true; setEscOpen(false); document.getElementById('escMenu').classList.remove('visible');
  document.getElementById('statsBody').innerHTML=Game._statsHTML();
  document.getElementById('stats').classList.add('visible'); Sfx.play('menuOpen');
}
export function closeStats(){
  statsOpen=false; document.getElementById('stats').classList.remove('visible'); openEsc();
}
window.addEventListener('keydown',e=>{
  if(!statsOpen)return;
  if(e.code==='Escape'||e.code==='Space'||e.code==='Enter'){e.preventDefault();e.stopImmediatePropagation();closeStats()}
},true);
document.getElementById('stats').addEventListener('click',closeStats);
