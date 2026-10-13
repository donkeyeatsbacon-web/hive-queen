import { Sfx } from '../audio/sfx.js';
import { C } from '../config.js';
import { Spr } from '../render/sprites.js';
import { Cinematic } from './cinematic.js';
// TODO(module split): import from its own module once extracted
import { Game } from '../main.js';

// ======================== TUTORIAL (first run only) ========================
// Opens with a frozen caste showcase (via Cinematic), then hands off to the
// hands-on 'steps' that advance on the player's real actions.
export const Tutorial = {
  active:false, phase:'intro',
  step:0, timer:0, moved:0, _lx:0, _ly:0, breedConfirmed:false, consumed:false, breedGuideShown:false, _stance0:null,
  CASTE_CARDS:[
    {caste:'worker',  name:'WORKER',  role:'the backbone of the hive', lines:[
      'Fights alongside the swarm.',
      'The ONLY caste you can SPEND on upgrades.',
      'Breed them in bulk — cheap and plentiful.',
      '(Any caste but soldiers can be eaten to heal.)']},
    {caste:'soldier', name:'SOLDIER', role:'shock trooper', lines:[
      '2x attack damage, +1 HP.',
      'Charges in ahead of the swarm.',
      "Refuses to be eaten.",
      'Permanent — cannot be spent.']},
    {caste:'nurse',   name:'NURSE',   role:'field medic', lines:[
      'Does not fight.',
      'Slowly heals the queen —',
      'more nurses heal faster.',
      'Permanent — cannot be spent.']},
    {caste:'forager', name:'FORAGER', role:'gatherer', lines:[
      'Does not fight.',
      'Auto-harvests nearby honey',
      'and royal jelly for you.',
      'Permanent — cannot be spent.']},
    {caste:'guard',   name:'GUARD',   role:'bodyguard', lines:[
      'Wide orbit shield, +1 HP.',
      'Intercepts threats first,',
      'guarding the queen.',
      'Permanent — cannot be spent.']}
  ],
  STEPS:[
    'MOVE YOUR QUEEN WITH W A S D',
    'PRESS SPACE TO STING',
    'FLY TO A GLOWING COMB — YOUR FORAGERS GATHER IT',
    'YOUR DRONES FIGHT FOR YOU — SLAY THE INTRUDER',
    'PRESS SPACE ON A CORPSE — SPEND WORKERS TO UPGRADE',
    'ONLY WORKERS CAN BE SPENT — GUARD YOUR SPECIALISTS',
    'PRESS X TO EAT A DRONE — PICK A CASTE, GAIN A HEART',
    'HOLD THE ARROW KEYS — SEND THE SWARM OUT',
    'PRESS 2 — COMMAND HALF THE SWARM (1-5 SPLITS)',
    'PRESS 6 — SELECT YOUR SOLDIERS (7-0: OTHER CASTES)',
    'RALLY THEM OUT (ARROWS) · PRESS + TO COMMIT THE SQUAD',
    'THE SQUAD ACTS ON ITS OWN — PRESS − TO RECALL IT',
    'PRESS TAB — SWARM STANCE: DEFEND / HUNT / HARVEST',
    'STEER THE SWARM ONTO THE QUEEN TO REJOIN · V · C'
  ],
  start() {
    try { if(localStorage.getItem('hive_queen_tutorial_done')) return } catch(e) {}
    this.active=true; this.phase='intro';
    this.step=0; this.timer=0; this.moved=0; this.breedConfirmed=false; this.consumed=false; this.breedGuideShown=false; this._stance0=null;
    const cards=[{dur:Cinematic.DUR, render:(c,t)=>Cinematic.drawIntroCard(c,t)}]
      .concat(this.CASTE_CARDS.map(cd=>({dur:Cinematic.DUR, render:(c,t)=>Cinematic.drawCasteCard(c,cd,t)})));
    Cinematic.play(cards, skipped=>{ if(!skipped) this._beginSteps(); });
  },
  _beginSteps() {
    this.phase='steps'; this.step=0; this.timer=0; this.moved=0;
    this._lx=Game.queen.x; this._ly=Game.queen.y;
  },
  complete() {
    this.active=false;
    try { localStorage.setItem('hive_queen_tutorial_done','1') } catch(e) {}
    Game.showPopup('THE HIVE IS YOURS, MY QUEEN');
    Sfx.play('fanfare');
  },
  _advance() { this.step++; this.timer=0; Sfx.play('menuSel'); if(this.step>=this.STEPS.length) this.complete() },
  // Fake drone used to render a caste sprite large on the showcase cards
  _spr(c, caste, cx, cy, sc, frame) {
    c.save(); c.imageSmoothingEnabled=false;
    c.translate(cx,cy); c.scale(sc,sc);
    Spr.drone(c,{alive:true,x:-2,y:-1.5,frame:frame||0,state:'orbit',caste:caste,committed:false,buffMul:1});
    c.restore();
  },
  update() {
    if(!this.active||this.phase!=='steps') return;
    const q=Game.queen, s=Game.stats||{};
    switch(this.step) {
      case 0:
        this.moved+=Math.abs(q.x-this._lx)+Math.abs(q.y-this._ly);
        this._lx=q.x; this._ly=q.y;
        if(this.moved>=90) this._advance();
        break;
      case 1: if(q.attackTimer>0) this._advance(); break;
      case 2: if((s.honey||0)>0||(s.jelly||0)>0) this._advance(); break;
      case 3: if((s.kills||0)>0) this._advance(); break;
      case 4: if(this.breedConfirmed) this._advance(); break;
      case 5: if(++this.timer>300) this._advance(); break;   // hold on the worker lesson (~5s)
      case 6: {  // eat a drone — advance when done, or skip if nothing edible is around
        const canEat=Game.drones.some(d=>d.alive&&d.state==='orbit'&&d.caste!=='soldier');
        if(this.consumed || (!canEat && ++this.timer>120)) this._advance();
        break;
      }
      case 7: if(Game.swarm&&!Game.swarm.attached&&++this.timer>40) this._advance(); break;
      case 8: if(Game.swarmSel&&Game.swarmSel.div===2) this._advance(); break;
      case 9: if(Game.swarmSel&&Game.swarmSel.caste) this._advance(); break;   // any caste counts — no softlock if soldiers died
      case 10: if(Game.drones.some(d=>d.alive&&d.committed)) this._advance(); break;
      case 11: if(!Game.drones.some(d=>d.alive&&d.committed)) this._advance(); break;  // − or room change
      case 12:  // pheromone stance — advance once the player cycles it (long fallback so it can't softlock)
        if(this._stance0==null) this._stance0=Game.stance;
        if(Game.stance!==this._stance0 || ++this.timer>1200) this._advance();
        break;
      case 13: if(++this.timer>420) this._advance(); break;
    }
  },
  draw(c) {
    if(!this.active||this.phase!=='steps') return;
    const txt=this.STEPS[this.step];
    const pulse=Math.sin(Game.gameFrame*0.08)*0.25+0.75;
    c.save();
    c.fillStyle='rgba(5,4,2,0.75)';
    c.fillRect(C.VIEW_W/2-120,24,240,22);
    c.strokeStyle='rgba(180,140,20,0.4)';c.lineWidth=1;
    c.strokeRect(C.VIEW_W/2-120,24,240,22);
    c.font='bold 7px monospace';c.textAlign='center';
    c.fillStyle=`rgba(221,170,0,${pulse})`;
    c.fillText(txt,C.VIEW_W/2,34);
    // progress dots (centred for any step count)
    const dotsW=this.STEPS.length*6-3;
    for(let i=0;i<this.STEPS.length;i++){
      c.fillStyle=i<this.step?'#8a6a28':i===this.step?`rgba(221,170,0,${pulse})`:'#3a3018';
      c.fillRect(C.VIEW_W/2-dotsW/2+i*6,40,3,3);
    }
    c.restore();
  }
};
