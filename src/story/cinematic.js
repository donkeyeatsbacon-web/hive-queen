import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Input } from '../core/input.js';
import { Drone } from '../entities/drone.js';
import { Bestiary } from '../meta/bestiary.js';
import { Spr } from '../render/sprites.js';
import { BreedMenu } from '../swarm/breedMenu.js';
import { Tutorial } from './tutorial.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== CINEMATIC CARDS ========================
// A reusable frozen card sequence (the caste showcase, the drone-cap
// explainer, ...). While active the hive is paused. Page with Space; HOLD X
// to skip the whole thing — which permanently turns OFF tutorials AND
// new-enemy cutaways.
export const Cinematic = {
  active:false, cards:[], idx:0, t:0, skipHold:0, onDone:null,
  DUR:1080, SKIP:54,   // ~18s per card auto-advance; ~0.9s hold to skip
  _mm(show){ const mm=document.getElementById('minimap'); if(mm)mm.style.display=show?'':'none'; },
  play(cards, onDone){
    if(!cards||!cards.length){ if(onDone)onDone(false); return; }
    this.active=true; this.cards=cards; this.idx=0; this.t=0; this.skipHold=0; this.onDone=onDone||null;
    this._mm(false);
  },
  _finish(skipped){
    this.active=false; this.cards=[]; this._mm(true);
    const cb=this.onDone; this.onDone=null;
    if(cb) cb(!!skipped);
  },
  _next(){ this.idx++; this.t=0; Sfx.play('menuSel'); if(this.idx>=this.cards.length) this._finish(false); },
  _skip(){
    // Opt out entirely: kill tutorials AND new-enemy cutaways for good
    try{
      localStorage.setItem('hive_queen_tutorial_done','1');
      localStorage.setItem('hive_queen_intros_off','1');
      localStorage.setItem('hive_queen_cap_seen','1');
    }catch(e){}
    Bestiary.introsOff=true;
    Tutorial.active=false;
    Game.showPopup('TUTORIALS & CUTAWAYS OFF');
    this._finish(true);
  },
  update(){
    if(!this.active) return;
    this.t++;
    if(Input.held('KeyX')){ if(++this.skipHold>=this.SKIP){ this._skip(); return } }
    else this.skipHold=0;
    const dur=(this.cards[this.idx]||{}).dur||this.DUR;
    if(this.t>18&&(Input.pressed('Space')||Input.pressed('KeyZ')||Input.pressed('Enter')||Input.pressed('KeyE'))) this._next();
    else if(this.t>dur) this._next();
  },
  draw(c){
    if(!this.active) return;
    const card=this.cards[this.idx]; if(!card) return;
    if(card.render) card.render(c, this.t);
    this._chrome(c);
  },
  _chrome(c){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const pulse=Math.sin(this.t*0.12)*0.3+0.7;
    c.save(); c.textAlign='center';
    if(this.t>18){
      c.fillStyle='rgba(221,170,0,'+pulse.toFixed(2)+')'; c.font='bold 7px monospace';
      c.fillText(this.idx>=this.cards.length-1?'SPACE — CONTINUE':'SPACE — NEXT', cx, H-16);
    }
    // hold-X-to-skip meter, top of screen
    const frac=Math.min(1,this.skipHold/this.SKIP);
    c.fillStyle=frac>0?'#ff6644':'#6a4a28'; c.font='6px monospace';
    c.fillText(frac>0?'SKIPPING…':'HOLD X TO SKIP ALL', cx, 9);
    if(frac>0){ c.fillStyle='rgba(60,20,10,0.9)'; c.fillRect(cx-30,12,60,3); c.fillStyle='#ff5533'; c.fillRect(cx-30,12,60*frac,3); }
    if(this.cards.length>1){
      const dw=this.cards.length*6-3;
      for(let i=0;i<this.cards.length;i++){
        c.fillStyle=i<this.idx?'#8a6a28':i===this.idx?'rgba(221,170,0,'+pulse.toFixed(2)+')':'#3a3018';
        c.fillRect(cx-dw/2+i*6,H-8,3,3);
      }
    }
    c.restore();
  },
  // ---- Card renderers ----
  drawCasteCard(c, card, t){
    const col=(Drone.CASTES[card.caste]||{}).col||'#ddaa00';
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16);
    c.save();
    c.fillStyle='rgba(6,4,2,0.94)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#886622';
    c.fillText('MEET YOUR SWARM', cx, 22);
    c.globalAlpha=0.16*ease; c.fillStyle=col; c.beginPath(); c.arc(cx,74,36,0,Math.PI*2); c.fill();
    c.globalAlpha=0.45*ease; c.strokeStyle=col; c.lineWidth=1; c.beginPath(); c.arc(cx,74,32,0,Math.PI*2); c.stroke();
    c.globalAlpha=1;
    Tutorial._spr(c, card.caste, cx, 74, 9*(0.5+0.5*ease), t);
    c.fillStyle=col; c.font='bold 12px monospace'; c.fillText(card.name, cx, 118);
    c.fillStyle='#aa8855'; c.font='7px monospace'; c.fillText(card.role, cx, 130);
    c.fillStyle='#ccb488'; c.font='7px monospace';
    let ly=148; for(const ln of card.lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  // Opening lore card: who the Queen is and why she breeds from corpses
  drawIntroCard(c, t){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16);
    c.save();
    c.fillStyle='rgba(6,4,2,0.94)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#886622';
    c.fillText('THE HIVE QUEEN', cx, 22);
    // cybernetic gold halo + zoomed queen sprite
    c.globalAlpha=0.16*ease; c.fillStyle='#ddaa00'; c.beginPath(); c.arc(cx,72,36,0,Math.PI*2); c.fill();
    c.globalAlpha=0.45*ease; c.strokeStyle='#ffcc44'; c.lineWidth=1; c.beginPath(); c.arc(cx,72,32,0,Math.PI*2); c.stroke();
    c.globalAlpha=1;
    c.save(); c.imageSmoothingEnabled=false;
    const sc=6*(0.5+0.5*ease);
    c.translate(cx,72); c.scale(sc,sc); c.translate(-7,-7);
    Spr.queen(c, {x:0,y:0,facing:1}, t);
    c.restore();
    c.fillStyle='#ddaa00'; c.font='bold 12px monospace'; c.fillText('A CYBERNETIC BROOD-MOTHER', cx, 118);
    c.fillStyle='#ccb488'; c.font='7px monospace';
    const lines=[
      'You are a machine, not a mother —',
      'you cannot breed on your own.',
      'To grow the hive you SEED the CORPSES',
      'of slain insects, hatching new drones',
      'from the fallen. Death feeds the swarm.'
    ];
    let ly=134; for(const ln of lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  drawCapCard(c, t){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16);
    const pulse=Math.sin(t*0.18)*0.35+0.6;
    c.save();
    c.fillStyle='rgba(8,3,2,0.95)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#aa5533';
    c.fillText('THE SWARM IS FULL', cx, 22);
    // red pulsing cap ring behind a worker drone
    c.globalAlpha=(0.2+pulse*0.25)*ease; c.fillStyle='#ff3322'; c.beginPath(); c.arc(cx,74,36,0,Math.PI*2); c.fill();
    c.globalAlpha=(0.5+pulse*0.3)*ease; c.strokeStyle='#ff4433'; c.lineWidth=1.5; c.beginPath(); c.arc(cx,74,32,0,Math.PI*2); c.stroke();
    c.globalAlpha=1;
    Tutorial._spr(c, 'worker', cx, 74, 9*(0.5+0.5*ease), t);
    c.fillStyle='rgba(255,70,50,'+(0.6+pulse*0.4).toFixed(2)+')'; c.font='bold 12px monospace';
    c.fillText(C.DRONE_CAP+' / '+C.DRONE_CAP+'   MAX', cx, 118);
    c.fillStyle='#cc9977'; c.font='7px monospace';
    const lines=[
      'Your hive is capped at '+C.DRONE_CAP+' drones.',
      'No NEW drones hatch beyond this.',
      'But surplus you breed is not wasted —',
      'each one DOUBLES a living drone of that',
      'caste. Temporary: it dies with the drone.'
    ];
    let ly=134; for(const ln of lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  // Shared resource-showcase card: a big pulsing honeycomb/jelly hex + blurb
  _resourceCard(c, t, opts){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16), br=1+0.05*Math.sin(t*0.09);
    c.save();
    c.fillStyle='rgba(6,4,2,0.94)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#886622';
    c.fillText('KNOW YOUR RESOURCES', cx, 22);
    c.save(); c.translate(cx,74); c.scale(br,br);
    Spr._hex(c,0,0,26*ease); c.fillStyle=opts.fill; c.fill();
    Spr._hex(c,0,0,26*ease); c.strokeStyle=opts.dark; c.lineWidth=2; c.stroke();
    Spr._hex(c,0,0,14*ease); c.strokeStyle=opts.light; c.lineWidth=1; c.stroke();
    c.restore();
    c.fillStyle=opts.light; c.font='bold 12px monospace'; c.fillText(opts.name, cx, 118);
    c.fillStyle='#aa8855'; c.font='7px monospace'; c.fillText(opts.role, cx, 130);
    c.fillStyle='#ccb488'; c.font='7px monospace';
    let ly=148; for(const ln of opts.lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  drawHoneyCard(c, t){
    this._resourceCard(c, t, {name:'HONEYCOMB', role:'the hive’s food store', fill:'#e0a020', dark:'#8a5810', light:'#ffcc44', lines:[
      'Harvesting honey also HEALS you 1 HP.',
      'It feeds and grows your colony.',
      'Enemies will RAID your comb —',
      'guard your stores or lose them.']});
  },
  drawJellyCard(c, t){
    this._resourceCard(c, t, {name:'ROYAL JELLY', role:'precious hive currency', fill:'#9a4ecc', dark:'#5a2a80', light:'#cc88ff', lines:[
      'Press V — spend 1 to breed a drone.',
      'Press C — spend 3 for a JELLY SHELL',
      'that blocks the next 2 hits.',
      'Rare: harvest and spend it wisely.']});
  },
  drawConsumeCard(c, t){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/16);
    c.save();
    c.fillStyle='rgba(6,4,2,0.94)'; c.fillRect(0,0,W,H);
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#448899';
    c.fillText('CONSUME A DRONE', cx, 22);
    // drone  →  a heart that pops in
    Tutorial._spr(c, 'worker', cx-36, 74, 8*(0.5+0.5*ease), t);
    c.fillStyle='#66aacc'; c.font='bold 14px monospace'; c.fillText('→', cx, 79);
    const he=Math.max(0, Math.min(1,(t-24)/16));
    if(he>0){
      const s=12*he, hx=cx+34, hy=74;
      c.fillStyle='#ff4455';
      c.beginPath();
      c.moveTo(hx, hy+s*0.9);
      c.bezierCurveTo(hx-s, hy-s*0.4, hx-s*0.5, hy-s, hx, hy-s*0.3);
      c.bezierCurveTo(hx+s*0.5, hy-s, hx+s, hy-s*0.4, hx, hy+s*0.9);
      c.fill();
      if(he>0.6){ c.fillStyle='#44ff88'; c.font='bold 8px monospace'; c.fillText('+1 HP', hx, hy+22); }
    }
    c.fillStyle='#88bbcc'; c.font='bold 12px monospace'; c.fillText('EAT TO HEAL', cx, 118);
    c.fillStyle='#ccb488'; c.font='7px monospace';
    const lines=[
      'Press X to eat a drone: heal 1 HP.',
      'At full health, gain +1 MAX HP instead.',
      'You choose which caste to spend —',
      'but SOLDIERS refuse to be eaten.'
    ];
    let ly=134; for(const ln of lines){ c.fillText(ln, cx, ly); ly+=11; }
    c.restore();
  },
  // One card per breed-menu option: zoom in on its glyph and explain it + cost
  BREED_EFFECT: ['Breed brand-new drones.','+1% drone health.','+1% drone damage.','+1% drone armour.','+1% drone speed.','+1% your sting damage.','+1% your armour.','+1% breeding output.'],
  playBreedGuide(){
    const cards=BreedMenu.labels.map((lb,i)=>({dur:this.DUR, render:(c,t)=>this.drawBreedZoom(c,t,i)}));
    this.play(cards);
  },
  // Zoom the camera into one breed-menu option box at a time (over the real,
  // dimmed menu) with its effect and cost. The game/menu is frozen meanwhile.
  drawBreedZoom(c, t, i){
    const W=C.VIEW_W, H=C.VIEW_H, cx=W/2;
    const ease=Math.min(1,t/14);
    const col=BreedMenu.colors[i], icon=BreedMenu.icons[i], name=BreedMenu.labels[i];
    c.save();
    c.fillStyle='rgba(6,4,2,0.88)'; c.fillRect(0,0,W,H);   // dim the real menu behind
    c.textAlign='center'; c.font='7px monospace'; c.fillStyle='#886622';
    c.fillText('THE BREED MENU — WHAT EACH OPTION DOES', cx, 18);
    // the option's box, zoomed in (grows from small toward full size)
    const bw=232*(0.35+0.65*ease), bh=40*(0.35+0.65*ease), bx=cx-bw/2, by=64;
    c.fillStyle='rgba(0,180,255,0.08)'; c.fillRect(bx,by,bw,bh);
    c.strokeStyle=col; c.lineWidth=2; c.strokeRect(bx,by,bw,bh);
    if(ease>0.45){
      c.textAlign='left';
      c.fillStyle=col; c.font='bold 22px monospace'; c.fillText(icon, bx+16, by+bh/2+8);
      c.font='bold 13px monospace'; c.fillText(name, bx+48, by+bh/2+5);
      c.textAlign='center';
    }
    c.fillStyle='#ddc699'; c.font='8px monospace'; c.fillText(this.BREED_EFFECT[i], cx, by+bh+22);
    c.fillStyle='#e6b84a'; c.font='7px monospace';
    c.fillText(i===0?'Costs the WORKERS you invest to hatch them.':'Costs WORKERS now — most return after hatching.', cx, by+bh+38);
    c.restore();
  }
};
