import { C } from '../config.js';
import { Bird } from '../entities/bird.js';
import { Bestiary } from '../meta/bestiary.js';
import { ctx, mmCtx } from '../platform/canvas.js';
import { Spr } from '../render/sprites.js';
import { Cinematic } from '../story/cinematic.js';
import { Tutorial } from '../story/tutorial.js';
import { BreedMenu } from '../swarm/breedMenu.js';
import { ConsumeMenu } from '../swarm/consumeMenu.js';

// Rendering for the Game object: the world, entities, HUD overlays, minimap.
export function drawGame(game) {
  const c=ctx;
  const q=game.queen;
  c.setTransform(2,0,0,2,0,0);  // all drawing stays in 352x240 logical units
  c.fillStyle=C.COLORS.bg;c.fillRect(0,0,C.VIEW_W,C.VIEW_H);
  c.save();
  if(game.screenShake>0)c.translate((Math.random()-0.5)*game.screenShake,(Math.random()-0.5)*game.screenShake);

  // Camera transform (introZoom > 1 during first-encounter cinematics)
  c.save();
  if(game.introZoom&&game.introZoom!==1)c.scale(game.introZoom,game.introZoom);
  c.translate(-game.camX, -game.camY);

  // Themed honeycomb background
  Spr.drawBg(c, game.world.curKey, game.gameFrame, game.camX, game.camY);

  // Tiles (only visible ones)
  const room=game.world.rooms[game.world.curKey];
  const rk=game.world.curKey;
  const rW=room?room.rw||C.ROOM_W:C.ROOM_W, rH=room?room.rh||C.ROOM_H:C.ROOM_H;
  const tx0=Math.max(0,(game.camX/C.TILE)|0), tx1=Math.min(rW-1,((game.camX+C.VIEW_W)/C.TILE)|0);
  const ty0=Math.max(0,(game.camY/C.TILE)|0), ty1=Math.min(rH-1,((game.camY+C.VIEW_H)/C.TILE)|0);
  if(room)for(let y=ty0;y<=ty1;y++)for(let x=tx0;x<=tx1;x++)if(room.tiles[y][x]!==0)Spr.tile(c,x,y,room.tiles[y][x],rk,game.gameFrame);

  // Bird shadow under everything
  Bird.drawShadow(c);

  // Corpses, pickups
  game.corpses.forEach(co=>co.draw(c));
  // Show interact prompt near corpses
  if(!BreedMenu.active) {
    game.corpses.forEach(co => {
      if(!co.alive||!co.interactable||co.draining||co.breeding) return;
      const cdist = Math.hypot((q.x+7)-(co.x+8),(q.y+7)-(co.y+8));
      if(cdist < 30) {
        const bp=Math.sin(game.gameFrame*0.1)*0.3+0.7;
        c.globalAlpha=bp*0.8;
        c.fillStyle='#ddaa00';c.font='bold 7px monospace';c.textAlign='center';
        c.fillText('[SPACE]',co.x+8,co.y-2);
        c.globalAlpha=1;c.textAlign='left';
      }
    });
  }
  game.pickups.forEach(pk=>pk.draw(c));

  // Enemies
  game.enemies.forEach(e=>e.draw(c));

  // Drones
  game.drones.forEach(d=>Spr.drone(c,d));

  // Queen
  if(q.invincible<=0||q.invincible%4<2) Spr.queen(c,q,game.gameFrame);
  // Jelly Shell bubble
  if(q.shield>0){
    const sp=Math.sin(game.gameFrame*0.15)*0.08+0.28;
    c.save();c.globalAlpha=sp;
    c.strokeStyle='#cc88ff';c.lineWidth=1.5;
    c.beginPath();c.arc(q.x+7,q.y+8,13+Math.sin(game.gameFrame*0.1),0,Math.PI*2);c.stroke();
    c.globalAlpha=sp*0.5;c.fillStyle='#bb66ff';
    c.beginPath();c.arc(q.x+7,q.y+8,13,0,Math.PI*2);c.fill();
    c.restore();
  }
  // Desperate mode aura
  if(q.desperate) {
    const dp=Math.sin(game.gameFrame*0.12)*0.15+0.2;
    c.globalAlpha=dp;c.fillStyle='#f44';
    c.beginPath();c.arc(q.x+7,q.y+7,12,0,Math.PI*2);c.fill();c.globalAlpha=1;
  }

  // Attack flash (red+bigger when desperate)
  if(q.attacking&&q.attackTimer>6){
    if(q.desperate) {
      const atk={x:q.facing>0?q.x+q.w-2:q.x-20,y:q.y-2,w:22,h:18};
      c.globalAlpha=0.4;c.fillStyle='#f44';
      c.beginPath();c.arc(atk.x+atk.w/2,atk.y+atk.h/2,10,0,Math.PI*2);c.fill();
      c.globalAlpha=0.2;c.fillStyle='#fa0';
      c.beginPath();c.arc(atk.x+atk.w/2,atk.y+atk.h/2,13,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
    } else {
      const atk=q.getAttackBounds();
      c.globalAlpha=0.35;c.fillStyle='#0cf';
      c.beginPath();c.arc(atk.x+atk.w/2,atk.y+atk.h/2,7,0,Math.PI*2);c.fill();
      c.globalAlpha=0.15;c.fillStyle='#0ff';
      c.beginPath();c.arc(atk.x+atk.w/2,atk.y+atk.h/2,9,0,Math.PI*2);c.fill();
      c.globalAlpha=1;
    }
  }

  // Swarm rally marker
  if(game.swarm&&!game.swarm.attached){
    const sp=Math.sin(game.gameFrame*0.12)*0.25+0.55;
    c.save();c.globalAlpha=sp;
    c.strokeStyle='#ffaa00';c.lineWidth=1;
    c.beginPath();c.arc(game.swarm.x,game.swarm.y,10+Math.sin(game.gameFrame*0.08)*2,0,Math.PI*2);c.stroke();
    c.fillStyle='#ffcc44';
    c.fillRect(game.swarm.x-1.5,game.swarm.y-5,3,10);
    c.fillRect(game.swarm.x-5,game.swarm.y-1.5,10,3);
    c.restore();
  }

  Bird.drawBird(c);
  game.particles.draw(c);

  // Floating combat text (world space)
  if(game.floats&&game.floats.length){
    c.font='bold 7px monospace';c.textAlign='center';
    game.floats.forEach(f=>{
      c.globalAlpha=f.life<12?f.life/12:1;
      c.fillStyle='#000';c.fillText(f.txt,(f.x|0)+1,(f.y|0)+1);
      c.fillStyle=f.col;c.fillText(f.txt,f.x|0,f.y|0);
    });
    c.globalAlpha=1;
  }

  c.restore(); // end camera transform

  // Darkness (Abandoned Comb) — visibility shrinks to a halo around the queen
  if(room&&room.dark){
    const dqx=q.x+7-game.camX, dqy=q.y+8-game.camY;
    const dg=c.createRadialGradient(dqx,dqy,28,dqx,dqy,95);
    dg.addColorStop(0,'rgba(0,0,0,0)');
    dg.addColorStop(0.6,'rgba(0,0,0,0.55)');
    dg.addColorStop(1,'rgba(0,0,0,0.93)');
    c.fillStyle=dg;c.fillRect(0,0,C.VIEW_W,C.VIEW_H);
  }

  // Vignette
  const vig=c.createRadialGradient(C.VIEW_W/2,C.VIEW_H/2,C.VIEW_W*0.35,C.VIEW_W/2,C.VIEW_H/2,C.VIEW_W*0.7);
  vig.addColorStop(0,'rgba(0,0,0,0)');vig.addColorStop(1,'rgba(0,0,0,0.5)');
  c.fillStyle=vig;c.fillRect(0,0,C.VIEW_W,C.VIEW_H);

  // Boss HP bar (screen space)
  const boss=game.enemies.find(e=>e.alive&&e.isBoss);
  if(boss){
    const bw=180,bx=(C.VIEW_W-bw)/2,by=8;
    c.fillStyle='rgba(0,0,0,0.65)';c.fillRect(bx-3,by-3,bw+6,12);
    c.fillStyle='#441111';c.fillRect(bx,by,bw,6);
    c.fillStyle=boss.phase()===3?'#ff3322':'#ee8811';
    c.fillRect(bx,by,Math.max(0,bw*boss.hp/boss.maxHp),6);
    c.strokeStyle='#886622';c.lineWidth=1;c.strokeRect(bx-0.5,by-0.5,bw+1,7);
    c.font='bold 7px monospace';c.textAlign='center';
    c.fillStyle=boss.phase()===3?'#ff6655':'#ffcc88';
    c.fillText(boss.phase()===3?'HORNET QUEEN — ENRAGED':'HORNET QUEEN',C.VIEW_W/2,by+16);
  }

  // Tutorial banner
  Tutorial.draw(c);

  // First-encounter panel
  if(game.intro){
    const info=Bestiary.INFO[game.intro.type];
    const a=Math.min(1,game.intro.t/20);
    c.save();c.globalAlpha=a;
    const pw=280, ph=64, px=(C.VIEW_W-pw)/2, py=C.VIEW_H-ph-14;
    c.fillStyle='rgba(8,5,2,0.92)';c.fillRect(px,py,pw,ph);
    c.strokeStyle='#aa3322';c.lineWidth=1;c.strokeRect(px,py,pw,ph);
    c.strokeStyle='rgba(255,80,50,0.25)';c.strokeRect(px+2,py+2,pw-4,ph-4);
    c.textAlign='center';
    c.font='bold 10px monospace';
    c.fillStyle='#ff6644';
    c.fillText('⚠ NEW THREAT: '+info.name,C.VIEW_W/2,py+14);
    // word-wrap the threat text
    c.font='7px monospace';c.fillStyle='#ccaa77';
    const words=info.desc.split(' ');let line='',ly=py+27;
    for(const w of words){
      const test=line?line+' '+w:w;
      if(test.length>44){c.fillText(line,C.VIEW_W/2,ly);ly+=9;line=w}
      else line=test;
    }
    if(line)c.fillText(line,C.VIEW_W/2,ly);
    if(game.intro.t>45){
      const pu=Math.sin(game.intro.t*0.1)*0.3+0.6;
      c.fillStyle='rgba(221,170,0,'+pu+')';c.font='7px monospace';
      c.fillText('SPACE — CONTINUE',C.VIEW_W/2,py+ph-7);
    }
    c.restore();
  }
  c.restore();

  // Breed menu overlay
  BreedMenu.draw(c, game.gameFrame);
  ConsumeMenu.draw(c);

  // Transition fade (never dim an active first-encounter zoom)
  if(game.world.transAlpha>0&&!game.intro){c.fillStyle=`rgba(0,0,0,${game.world.transAlpha})`;c.fillRect(0,0,C.VIEW_W,C.VIEW_H)}

  // XP bar
  const xpW=80,xpH=3,xpX=10,xpY=20;
  c.fillStyle='rgba(0,0,0,0.5)';c.fillRect(xpX,xpY,xpW,xpH);
  c.fillStyle=C.COLORS.queen;c.fillRect(xpX,xpY,xpW*(game.xpNext>0?game.xp/game.xpNext:0),xpH);

  // Minimap
  game._drawMinimap();

  // Cinematic cards — drawn last so they sit above the HUD
  if(Cinematic.active) Cinematic.draw(c);
}

export function drawMinimap(game) {
  const mc=mmCtx;
  mc.fillStyle='rgba(15,12,4,0.85)';mc.fillRect(0,0,100,80);
  mc.strokeStyle='#2a2010';mc.strokeRect(0,0,100,80);
  // Compute bounds across all rooms (handles negative coords + wider layout)
  const roomList=Object.keys(game.world.rooms);
  let minX=0,minY=0,maxX=0,maxY=0;
  roomList.forEach(k=>{const [rx,ry]=k.split(',').map(Number);
    if(rx<minX)minX=rx;if(ry<minY)minY=ry;if(rx>maxX)maxX=rx;if(ry>maxY)maxY=ry});
  const cols=maxX-minX+1, rows=maxY-minY+1;
  // Fit cells: dynamic size with 1px gap, leave 4px margins on each side
  const availW=92, availH=72;
  const rs=Math.max(6, Math.min(18, Math.floor(Math.min(availW/cols, availH/rows))-1));
  const gap=1;
  const totalW=cols*(rs+gap)-gap, totalH=rows*(rs+gap)-gap;
  const offX=Math.floor((100-totalW)/2), offY=Math.floor((80-totalH)/2);
  // Throttled scan of the current room's resource tiles (avoid a full-room
  // scan every frame — resources change slowly)
  if(game._miniResKey!==game.world.curKey || game.gameFrame%20===0){
    const cr=game.world.rooms[game.world.curKey], res=[];
    if(cr){ const rW=cr.rw||C.ROOM_W, rH=cr.rh||C.ROOM_H;
      for(let ty=0;ty<rH;ty++)for(let tx=0;tx<rW;tx++){ const t=cr.tiles[ty][tx]; if(t===4||t===9) res.push([tx,ty,t]); } }
    game._miniRes=res; game._miniResKey=game.world.curKey;
  }
  roomList.forEach(k=>{
    const [rx,ry]=k.split(',').map(Number);
    const mx=offX+(rx-minX)*(rs+gap), my=offY+(ry-minY)*(rs+gap);
    if(game.queen.visited.has(k)){
      const cur=k===game.world.curKey;
      mc.fillStyle=cur?'#4a3a18':'#1a1408';
      mc.fillRect(mx,my,rs,rs);
      mc.strokeStyle=cur?'#8a6a28':'#2a2010';
      mc.strokeRect(mx,my,rs,rs);
      if(cur){
        const cr=game.world.rooms[k];
        const rpw=(cr.rw||C.ROOM_W)*C.TILE, rph=(cr.rh||C.ROOM_H)*C.TILE;
        const px=v=>mx+Math.min(rs-1,Math.max(0,Math.floor(v/rpw*rs)));
        const py=v=>my+Math.min(rs-1,Math.max(0,Math.floor(v/rph*rs)));
        // resource blips (amber honeycomb, violet royal jelly)
        for(const r of (game._miniRes||[])){ mc.fillStyle=r[2]===4?'#e0a020':'#a050d0'; mc.fillRect(px(r[0]*C.TILE),py(r[1]*C.TILE),1,1); }
        // enemy blips
        mc.fillStyle='#e83c28';
        for(const e of game.enemies){ if(e.alive) mc.fillRect(px(e.x),py(e.y),1,1); }
        // queen on top
        mc.fillStyle=C.COLORS.queen;
        mc.fillRect(mx+(game.queen.x/rpw)*rs-1,my+(game.queen.y/rph)*rs-1,3,3);
      }
    } else {  // unexplored — faint outline so the map shape still reads
      mc.fillStyle='#0d0a04';mc.fillRect(mx,my,rs,rs);
      mc.strokeStyle='#1c1408';mc.strokeRect(mx,my,rs,rs);
    }
  });
}
