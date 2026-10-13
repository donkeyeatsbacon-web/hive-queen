import { C } from '../config.js';
// TODO(module split): import from its own module once extracted
import { Drone } from '../main.js';

// ======================== SPRITE DRAWING ========================
export const Spr = {
  // Honeycomb helper
  _hex(c, cx, cy, r) {
    c.beginPath();
    for(let i=0;i<6;i++){const a=Math.PI/3*i-Math.PI/6;c.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r)}
    c.closePath();
  },
  // Room palettes
  _pal(k) {
    const P={
      '0,0':{wall:'#4a3a18',wH:'#5a4820',wL:'#2e2210',comb:'#6a5220',cH:'#8a6a2a',bg1:'#1a1408',bg2:'#1e1808',acc:'#ffcc44',honey:'rgba(255,200,60,0.12)'},
      '1,0':{wall:'#3a3018',wH:'#4a3e20',wL:'#28200e',comb:'#5a4a22',cH:'#7a6228',bg1:'#161008',bg2:'#1a1408',acc:'#ddaa33',honey:'rgba(220,180,50,0.08)'},
      '2,0':{wall:'#2e2818',wH:'#3a3420',wL:'#1e1a0c',comb:'#4a4020',cH:'#5a5028',bg1:'#100c04',bg2:'#140e06',acc:'#aa8822',honey:'rgba(180,140,40,0.06)'},
      '3,0':{wall:'#3a2e20',wH:'#4a3a28',wL:'#2a2010',comb:'#5a4428',cH:'#7a5a30',bg1:'#181008',bg2:'#1c140a',acc:'#cc9944',honey:'rgba(200,160,80,0.10)'},
      '0,1':{wall:'#382a14',wH:'#483818',wL:'#241c0a',comb:'#584418',cH:'#785a20',bg1:'#120c04',bg2:'#160e06',acc:'#eebb44',honey:'rgba(240,180,40,0.10)'},
      // — NEW ROOMS —
      '-1,0':{wall:'#3a2818',wH:'#4a3620',wL:'#241608',comb:'#5a3e1a',cH:'#7a5424',bg1:'#100804',bg2:'#140a06',acc:'#bb8833',honey:'rgba(200,150,40,0.08)'}, // Ancient Hive — dark amber
      '0,-1':{wall:'#2c3a2a',wH:'#3a4a36',wL:'#181c16',comb:'#3e5a3a',cH:'#5a7a52',bg1:'#0a1008',bg2:'#0e140a',acc:'#88cc66',honey:'rgba(120,200,80,0.08)'}, // Sky Tunnel — mossy green
      '1,-1':{wall:'#4a3820',wH:'#5e4628',wL:'#2c2010',comb:'#7a5a30',cH:'#a07840',bg1:'#1c1408',bg2:'#22180a',acc:'#ffdd66',honey:'rgba(255,220,80,0.14)'}, // Royal Gardens — bright golden
      '4,0':{wall:'#3a2820',wH:'#4a3628',wL:'#221610',comb:'#5a3e2a',cH:'#7a5638',bg1:'#140a06',bg2:'#180e08',acc:'#cc7744',honey:'rgba(220,140,80,0.08)'}, // Outer Tunnel — rust
      '5,0':{wall:'#1e1818',wH:'#2c2424',wL:'#0e0a0a',comb:'#3a2c2c',cH:'#5a3838',bg1:'#0a0606',bg2:'#0e0808',acc:'#cc4444',honey:'rgba(220,80,80,0.10)'}, // Wasp Nest — blood red
      '1,1':{wall:'#3a3422',wH:'#4a4430',wL:'#22200e',comb:'#5a5028',cH:'#7a6e34',bg1:'#181408',bg2:'#1c180a',acc:'#eecc44',honey:'rgba(240,200,60,0.16)'}, // Pollen Vaults — pollen yellow
      '2,1':{wall:'#28201c',wH:'#36302a',wL:'#181210',comb:'#3a2e26',cH:'#5a4636',bg1:'#0c0806',bg2:'#100a08',acc:'#aa6644',honey:'rgba(180,100,60,0.06)'}, // Larva Pits — pink-grub
      '3,1':{wall:'#2a3038',wH:'#384048',wL:'#161a20',comb:'#3a4658',cH:'#586a80',bg1:'#08100c',bg2:'#0c1410',acc:'#66aacc',honey:'rgba(100,180,220,0.10)'}, // Crystal Combs — icy blue
      '4,1':{wall:'#2a2018',wH:'#382c20',wL:'#16100c',comb:'#42301c',cH:'#5e442a',bg1:'#0a0604',bg2:'#0e0806',acc:'#886633',honey:'rgba(140,100,50,0.06)'}, // Forgotten Brood — sepia
      '0,2':{wall:'#1c1820',wH:'#28242e',wL:'#0e0c14',comb:'#2a2438',cH:'#42385a',bg1:'#06040c',bg2:'#0a0810',acc:'#9966dd',honey:'rgba(160,100,220,0.10)'}, // Underdeep — violet
      '-1,1':{wall:'#241e16',wH:'#302820',wL:'#120e0a',comb:'#322a1c',cH:'#4a3e2a',bg1:'#080604',bg2:'#0a0806',acc:'#776644',honey:'rgba(140,120,70,0.05)'}, // Abandoned Comb — faded umber
      '2,-1':{wall:'#1e2c34',wH:'#2a3a44',wL:'#101a20',comb:'#2a3e4e',cH:'#3e5a70',bg1:'#060c10',bg2:'#081014',acc:'#55aacc',honey:'rgba(80,170,220,0.10)'}, // Flooded Cell — drowned teal
      '5,-1':{wall:'#2e1a14',wH:'#3e2820',wL:'#180c08',comb:'#4a2a1e',cH:'#6a4030',bg1:'#0e0604',bg2:'#120806',acc:'#ee6633',honey:'rgba(240,120,60,0.10)'}  // Throne Approach — ember
    };
    return P[k]||P['0,0'];
  },
  // Themed background. The gradient + honeycomb grid are static per room, so
  // they're baked once to an offscreen 2x canvas and blitted each frame
  // (was ~300 hex path+stroke ops per frame). Only the pollen stays dynamic.
  _bgCache: {},
  drawBg(c, roomKey, frame, cx, cy) {
    const p=this._pal(roomKey);
    let cache=this._bgCache[roomKey];
    if(!cache){
      cache=document.createElement('canvas'); cache.width=C.VIEW_W*2; cache.height=C.VIEW_H*2;
      const bc=cache.getContext('2d'); bc.setTransform(2,0,0,2,0,0);
      const bg=bc.createLinearGradient(0,0,0,C.VIEW_H);
      bg.addColorStop(0,p.bg1);bg.addColorStop(1,p.bg2);
      bc.fillStyle=bg;bc.fillRect(0,0,C.VIEW_W,C.VIEW_H);
      const hR=12,hW=hR*1.732,hH=hR*2;
      for(let row=-1;row<C.VIEW_H/(hH*0.75)+1;row++)for(let col=-1;col<C.VIEW_W/hW+1;col++){
        const ox=row%2===0?0:hW/2, hx=col*hW+ox, hy=row*hH*0.75, sd=(col*7+row*13)%17;
        this._hex(bc,hx,hy,hR-1);
        if(sd<3){bc.fillStyle=p.honey;bc.fill()}
        bc.strokeStyle='rgba(80,60,20,0.06)'; bc.lineWidth=0.5; bc.stroke();  // baked mid-shimmer
      }
      this._bgCache[roomKey]=cache;
    }
    // Anchor to the camera so the backdrop fills the whole viewport as the
    // queen scrolls (drawBg runs inside translate(-camX,-camY), so drawing at
    // world (camX,camY) lands at screen origin). cx,cy = camera world pos.
    cx=cx||0; cy=cy||0;
    c.drawImage(cache,cx,cy,C.VIEW_W,C.VIEW_H);
    // Floating pollen (cheap, stays dynamic)
    c.save();
    for(let i=0;i<10;i++){
      const dx=(Math.sin(frame*0.006+i*2.3)*0.5+0.5)*C.VIEW_W;
      const dy=(Math.cos(frame*0.004+i*1.9)*0.5+0.5)*C.VIEW_H;
      c.globalAlpha=Math.sin(frame*0.012+i)*0.15+0.1;
      c.fillStyle=p.acc;c.fillRect(cx+dx,cy+dy,1,1);
      if(i<4)c.fillRect(cx+dx+1,cy+dy,1,1);
    }
    c.globalAlpha=1;c.restore();
  },
  tile(c, x, y, t, roomKey, frame) {
    const tx=x*C.TILE,ty=y*C.TILE;
    const p=this._pal(roomKey||'0,0');
    const sd=(x*7+y*13+x*y)%23;
    switch(t) {
      case 1: { // Hive wall — honeycomb textured
        c.fillStyle=p.wall;c.fillRect(tx,ty,C.TILE,C.TILE);
        this._hex(c,tx+8,ty+8,7);c.fillStyle=p.comb;c.fill();
        this._hex(c,tx+8,ty+8,7);c.strokeStyle=p.wL;c.lineWidth=1;c.stroke();
        this._hex(c,tx+8,ty+8,4);c.fillStyle=p.cH;c.globalAlpha=0.3;c.fill();c.globalAlpha=1;
        c.fillStyle=p.wL;c.fillRect(tx,ty,C.TILE,2);
        c.fillStyle=p.wH;c.globalAlpha=0.3;c.fillRect(tx,ty+14,C.TILE,2);c.globalAlpha=1;
        if(sd<4){c.fillStyle='rgba(255,200,60,0.18)';c.fillRect(tx+5+sd,ty+5,3,6)}
        if(sd>18){c.fillStyle='rgba(60,30,0,0.3)';c.fillRect(tx+3+sd%5,ty+2+sd%4,2,2)}
        break;
      }
      case 2: { // Wax platform
        c.fillStyle='#9a8050';c.fillRect(tx,ty,C.TILE,6);
        c.fillStyle='#b09060';c.fillRect(tx,ty,C.TILE,2);
        c.fillStyle='#8a7040';c.fillRect(tx,ty+4,C.TILE,2);
        c.fillStyle='#c0a068';c.globalAlpha=0.4;
        c.fillRect(tx+2,ty+1,2,1);c.fillRect(tx+7,ty+1,3,1);c.fillRect(tx+13,ty+1,2,1);
        c.globalAlpha=1;
        if(sd%3===0){c.fillStyle='rgba(200,170,80,0.35)';c.fillRect(tx+4+sd%8,ty+6,2,3+sd%3)}
        break;
      }
      case 3: { // Spike hazard — propolis thorns
        c.fillStyle='#5a2a18';
        for(let i=0;i<4;i++){const sx=tx+i*4;c.beginPath();c.moveTo(sx,ty+C.TILE);c.lineTo(sx+2,ty+5);c.lineTo(sx+4,ty+C.TILE);c.fill()}
        c.fillStyle='rgba(200,80,40,0.4)';for(let i=0;i<4;i++)c.fillRect(tx+i*4+1,ty+5,2,2);
        c.fillStyle='#3a1a0a';c.fillRect(tx,ty+13,C.TILE,3);
        break;
      }
      case 4: { // Honey cell — healing
        const glow=Math.sin(Date.now()/400)*0.25+0.75;
        this._hex(c,tx+8,ty+8,7);c.fillStyle=`rgba(255,200,60,${glow*0.7})`;c.fill();
        c.strokeStyle=`rgba(255,220,100,${glow*0.5})`;c.lineWidth=1;c.stroke();
        this._hex(c,tx+8,ty+8,4);c.fillStyle=`rgba(255,240,140,${glow*0.5})`;c.fill();
        c.fillStyle=`rgba(255,255,200,${Math.sin(Date.now()/200+x)*0.3})`;c.fillRect(tx+6,ty+4,2,2);
        const by=ty+3+Math.sin(Date.now()/600+x*2)*2;
        c.fillStyle=`rgba(255,240,180,${glow*0.4})`;c.beginPath();c.arc(tx+8,by,1.5,0,Math.PI*2);c.fill();
        // colorblind cue: crisp hexagonal (angular) outline — distinct silhouette from the round jelly droplet
        this._hex(c,tx+8,ty+8,5.5);c.strokeStyle=`rgba(255,235,150,${0.55+glow*0.35})`;c.lineWidth=1.5;c.stroke();
        break;
      }
      case 5: break;
      case 6: { // Hive debris
        c.fillStyle='#2a1e0a';c.fillRect(tx+1,ty+11,14,5);
        c.fillStyle='#3a2e14';c.fillRect(tx+3,ty+10,4,2);c.fillRect(tx+10,ty+10,3,2);
        c.fillStyle='#4a3a1a';c.fillRect(tx+2+sd%4,ty+9,2,2);
        c.fillStyle='rgba(200,160,60,0.15)';c.fillRect(tx+5,ty+12,3,2);
        break;
      }
      case 7: { // Reinforced wall — propolis hardened
        c.fillStyle='#4a3a1a';c.fillRect(tx,ty,C.TILE,C.TILE);
        this._hex(c,tx+8,ty+8,7);c.fillStyle='#5a4a28';c.fill();
        c.strokeStyle='#6a5a30';c.lineWidth=1.5;c.stroke();
        this._hex(c,tx+8,ty+8,4);c.strokeStyle='#7a6a38';c.lineWidth=1;c.stroke();
        c.fillStyle='rgba(120,90,30,0.4)';c.fillRect(tx+3,ty+3,2,2);c.fillRect(tx+11,ty+11,2,2);
        break;
      }
      case 8: { // Hive entrance
        c.fillStyle='#4a3a18';c.fillRect(tx+2,ty,12,C.TILE);
        c.fillStyle='#5a4a28';c.fillRect(tx+3,ty+1,10,C.TILE-2);
        c.fillStyle='#aa8830';c.fillRect(tx+7,ty+5,2,6);
        c.fillStyle='#ccaa40';c.fillRect(tx+7,ty+4,2,2);
        const dg=Math.sin(Date.now()/300)*0.15+0.2;
        c.fillStyle=`rgba(220,170,0,${dg})`;c.fillRect(tx+1,ty,14,C.TILE);
        break;
      }
      case 11: { // Flood water — slows the queen
        const wv=Math.sin(Date.now()/500+x*1.3+y*0.7)*0.1;
        c.fillStyle='rgba(30,70,110,0.75)';c.fillRect(tx,ty,C.TILE,C.TILE);
        c.fillStyle=`rgba(70,140,200,${0.25+wv})`;c.fillRect(tx,ty+2+Math.sin(Date.now()/400+x*2)*1.5,C.TILE,2);
        c.fillStyle=`rgba(120,190,240,${0.15+wv})`;c.fillRect(tx+3+((x*7+y*13)%6),ty+9+Math.sin(Date.now()/350+y)*1.5,5,1);
        break;
      }
      case 9: { // Royal jelly — a ROUND cell + droplet (colorblind-distinct from honeycomb's hexagon)
        const rg=Math.sin(Date.now()/200)*0.3+0.7;
        c.beginPath();c.arc(tx+8,ty+8,7,0,Math.PI*2);c.fillStyle=`rgba(180,120,255,${rg*0.5})`;c.fill();
        c.strokeStyle=`rgba(205,155,255,${0.45+rg*0.3})`;c.lineWidth=1.3;c.stroke();
        // bright inner droplet (round body + teardrop point)
        c.fillStyle=`rgba(238,214,255,${0.6+rg*0.35})`;
        c.beginPath();c.arc(tx+8,ty+9,3,0,Math.PI*2);c.fill();
        c.beginPath();c.moveTo(tx+8,ty+3.5);c.lineTo(tx+5.6,ty+8);c.lineTo(tx+10.4,ty+8);c.closePath();c.fill();
        c.fillStyle=`rgba(255,255,255,${0.4+Math.sin(Date.now()/150+x*3)*0.25})`;c.fillRect(tx+7,ty+6,1,1);
        break;
      }
      case 10: { // Hex portal
        const hp=Math.sin(Date.now()/300)*0.2+0.6;
        c.fillStyle=`rgba(10,8,4,${hp})`;
        this._hex(c,tx+8,ty+8,7);c.fill();
        c.strokeStyle=`rgba(180,140,40,${hp*0.6})`;c.lineWidth=1.5;c.stroke();
        // Inner glow
        c.fillStyle=`rgba(100,80,30,${Math.sin(Date.now()/150)*0.15+0.2})`;
        c.beginPath();c.arc(tx+8,ty+8,3,0,Math.PI*2);c.fill();
        // Pulsing ring
        c.strokeStyle=`rgba(220,170,40,${Math.sin(Date.now()/200)*0.2+0.15})`;
        c.lineWidth=0.5;c.beginPath();c.arc(tx+8,ty+8,5,0,Math.PI*2);c.stroke();
        break;
      }
      case 11: { // Pollen deposit
        c.fillStyle='rgba(220,180,40,0.2)';
        c.beginPath();c.moveTo(tx,ty+C.TILE);c.lineTo(tx+4,ty+8);c.lineTo(tx+12,ty+8);c.lineTo(tx+C.TILE,ty+C.TILE);c.fill();
        c.fillStyle='rgba(240,200,60,0.3)';c.fillRect(tx+5,ty+10,6,4);
        c.fillStyle=`rgba(255,240,100,${Math.sin(Date.now()/300+sd)*0.25+0.15})`;c.fillRect(tx+7,ty+9,2,1);
        break;
      }
      case 12: { // Propolis patch
        c.fillStyle='rgba(50,30,10,0.6)';c.fillRect(tx+2,ty+2,12,12);
        c.fillStyle='rgba(80,50,15,0.4)';c.fillRect(tx+4,ty+4,8,8);
        c.fillStyle='rgba(100,70,20,0.25)';c.fillRect(tx+6,ty+6,4,4);
        break;
      }
      case 13: { // Egg cell
        const pulse=Math.sin(Date.now()/350+sd)*0.2+0.8;
        this._hex(c,tx+8,ty+8,6);c.fillStyle=`rgba(240,220,180,${pulse*0.35})`;c.fill();
        c.strokeStyle=`rgba(200,180,120,${pulse*0.25})`;c.lineWidth=0.8;c.stroke();
        c.fillStyle=`rgba(255,240,200,${pulse*0.4})`;c.beginPath();c.ellipse(tx+8,ty+9,2,3,0,0,Math.PI*2);c.fill();
        break;
      }
    }
  },

  queen(c, p, f) {
    c.save(); c.translate(p.x|0, p.y|0);
    if (p.facing < 0) { c.scale(-1,1); c.translate(-14,0) }
    const t = f;
    const pulse = Math.sin(t*0.08)*0.3+0.7;
    // Top-down body oval
    c.fillStyle='#8a7020';
    c.beginPath();c.ellipse(7,7,5,6,0,0,Math.PI*2);c.fill();
    // Armor plates
    c.fillStyle='#556';c.fillRect(3,4,8,2);c.fillRect(3,9,8,2);
    c.fillStyle=C.COLORS.queen;c.fillRect(4,6,6,3);
    // Circuit glow
    c.fillStyle=`rgba(0,200,255,${pulse*0.35})`;c.fillRect(5,5,1,1);c.fillRect(8,5,1,1);c.fillRect(6,10,2,1);
    // Stripes
    c.fillStyle='#334';c.fillRect(3,6,1,1);c.fillRect(10,6,1,1);
    // Head
    c.fillStyle='#667';c.fillRect(4,0,6,4);
    c.fillStyle='#778';c.fillRect(5,1,4,2);
    // Visor
    const ep=Math.sin(t*0.12)*0.3+0.7;
    c.fillStyle=`rgba(0,220,255,${ep})`;c.fillRect(6,1,4,2);
    c.fillStyle='#0ff';c.fillRect(6+((t>>3)%3),1,1,1);
    // Crown
    c.fillStyle='#889';c.fillRect(4,-1,6,1);
    c.fillStyle=`rgba(255,200,0,${pulse})`;c.fillRect(5,-2,1,1);c.fillRect(7,-2,1,1);c.fillRect(9,-2,1,1);
    // Wings (top-down spread)
    const wo=Math.sin(t*0.5)*1;
    c.fillStyle=`rgba(100,200,255,${0.2+pulse*0.1})`;
    c.beginPath();c.ellipse(-1+wo,5,4,3,0.3,0,Math.PI*2);c.fill();
    c.beginPath();c.ellipse(15-wo,5,4,3,-0.3,0,Math.PI*2);c.fill();
    c.fillStyle='#667';c.fillRect(0,4+wo,1,3);c.fillRect(13,4-wo,1,3);
    // Stinger
    if (p.attacking) {
      if(p.desperate){
        c.fillStyle='#633';c.fillRect(4,12,6,3);
        c.fillStyle=`rgba(255,60,60,${0.7+pulse*0.3})`;c.fillRect(5,14,4,5);
        c.fillStyle='#f44';c.fillRect(5,19,4,1);
      } else {
        c.fillStyle='#556';c.fillRect(5,12,4,3);
        c.fillStyle=`rgba(0,200,255,${0.7+pulse*0.3})`;c.fillRect(6,14,2,4);
        c.fillStyle='#0ef';c.fillRect(6,17,2,1);
      }
    } else {
      c.fillStyle='#556';c.fillRect(6,12,2,2);
      c.fillStyle=`rgba(0,180,220,${pulse*0.4})`;c.fillRect(6,13,2,1);
    }
    c.restore();
  },

  enemy(c, x, y, type, frame, hp, maxHp) {
    c.save(); c.translate(x|0, y|0);
    if (type === 'wasp') {
      const wo = Math.sin(frame*0.5)*2;
      c.fillStyle='rgba(200,180,40,0.3)';c.fillRect(0,2+wo,5,4);c.fillRect(11,2+wo,5,4);
      c.fillStyle='#ddcc00';c.fillRect(4,4,8,7);c.fillStyle='#111';c.fillRect(4,6,8,1);c.fillRect(4,8,8,1);
      c.fillStyle='#ddcc00';c.fillRect(5,1,6,4);c.fillStyle='#111';c.fillRect(6,2,2,2);c.fillRect(8,2,2,2);
      c.fillStyle='#fff';c.fillRect(6,2,1,1);c.fillRect(8,2,1,1);
      c.fillStyle='#aa8800';c.fillRect(6,11,2,3);
    } else if (type === 'beetle') {
      const sq = Math.sin(frame/10)*0.5;
      c.fillStyle='#2a2a30';c.fillRect(3,5,10,9);
      c.fillStyle='#1a1a22';c.fillRect(4,6,8,7);
      c.fillStyle='rgba(100,100,140,0.3)';c.fillRect(5,6,3,2);
      c.fillStyle='#2a2a30';c.fillRect(5,3,6,4);
      c.fillStyle='#444';c.fillRect(6,4,2,1);c.fillRect(8,4,2,1);
      c.fillStyle='#333';c.fillRect(2,8,2,1);c.fillRect(12,8,2,1);c.fillRect(1,10,2,1);c.fillRect(13,10,2,1);
    } else if (type === 'moth') {
      const wo = Math.sin(frame*0.3)*3;
      c.fillStyle='rgba(180,170,150,0.4)';c.fillRect(-1,2+wo,7,6);c.fillRect(10,2+wo,7,6);
      c.fillStyle='rgba(160,150,130,0.25)';c.fillRect(0,3+wo,5,4);c.fillRect(11,3+wo,5,4);
      c.fillStyle='#b0a890';c.fillRect(5,4,6,6);
      c.fillStyle='#c0b8a0';c.fillRect(6,2,4,4);
      c.fillStyle='#332211';c.fillRect(7,3,1,1);c.fillRect(9,3,1,1);
      c.fillStyle='#998877';c.fillRect(6,0,1,3);c.fillRect(9,0,1,3);
      c.fillStyle='rgba(180,170,150,0.2)';c.fillRect(6,10,4,2);
    } else if (type === 'hornet') {
      const wo = Math.sin(frame*0.4)*2;
      c.fillStyle='rgba(220,140,40,0.3)';c.fillRect(-1,1+wo,6,5);c.fillRect(11,1+wo,6,5);
      c.fillStyle='#dd8800';c.fillRect(3,3,10,9);
      c.fillStyle='#111';c.fillRect(3,5,10,1);c.fillRect(3,7,10,1);c.fillRect(3,9,10,1);
      c.fillStyle='#dd8800';c.fillRect(4,0,8,5);
      c.fillStyle='#111';c.fillRect(5,1,3,2);c.fillRect(9,1,3,2);
      c.fillStyle='#ff4400';c.fillRect(6,1,1,1);c.fillRect(10,1,1,1);
      c.fillStyle='#993300';c.fillRect(6,12,4,3);c.fillRect(7,14,2,2);
    } else if (type === 'mite') {
      c.fillStyle='#8b3a2a';c.fillRect(2,5,12,9);
      c.fillStyle='#6b2a1a';c.fillRect(3,6,10,7);
      c.fillStyle='#9b4a3a';c.fillRect(4,4,8,3);
      c.fillStyle='#5b1a0a';c.fillRect(5,8,2,2);c.fillRect(9,8,2,2);
      c.fillStyle='#222';c.fillRect(5,5,2,1);c.fillRect(9,5,2,1);
      c.fillStyle='#6b2a1a';
      const lp=Math.sin(frame*0.1);
      c.fillRect(1,8+lp,2,1);c.fillRect(13,8-lp,2,1);
      c.fillRect(0,10-lp,2,1);c.fillRect(14,10+lp,2,1);
      c.fillRect(1,12+lp,2,1);c.fillRect(13,12-lp,2,1);
    }
    // Health bar
    if (hp < maxHp) {
      c.fillStyle='rgba(0,0,0,0.5)';c.fillRect(-1,-3,18,3);
      const pct = Math.max(0, hp/maxHp);
      c.fillStyle = pct > 0.5 ? '#4a4' : pct > 0.25 ? '#aa4' : '#a44';
      c.fillRect(-1,-3,18*pct,3);
    }
    c.restore();
  },

  drone(c, d) {
    if (!d.alive) return;
    const wo = Math.sin(d.frame*0.6);
    const pulse = Math.sin(d.frame*0.1)*0.3+0.7;
    // Mechanical wings — small angular with energy glow
    const CS = Drone.CASTES[d.caste]||{col:'#00ccff'};
    const wingA = d.state==='attack' ? `rgba(255,100,50,${0.35+pulse*0.15})` :
                  d.state==='burrow' ? `rgba(100,255,100,${0.35+pulse*0.15})` :
                  `rgba(80,180,255,${0.25+pulse*0.1})`;
    c.fillStyle=wingA;
    c.fillRect(d.x-3, d.y+wo-1, 3, 2); c.fillRect(d.x+4, d.y+wo-1, 3, 2);
    // Wing struts
    c.fillStyle='#556'; c.fillRect(d.x-1, d.y+wo, 1, 1); c.fillRect(d.x+4, d.y+wo, 1, 1);
    // Metal body
    c.fillStyle='#667'; c.fillRect(d.x, d.y, 4, 3);
    // Armor plate stripe — caste colour when idle
    c.fillStyle = d.state==='attack' ? '#aa6600' : d.state==='burrow' ? '#66aa00' : (d.caste&&d.caste!=='worker'?CS.col:'#8a7020');
    c.fillRect(d.x, d.y+1, 4, 1);
    // LED indicator — caste colour
    c.fillStyle = d.state==='attack' ? `rgba(255,80,30,${pulse})` :
                  d.state==='burrow' ? `rgba(80,255,50,${pulse})` : CS.col;
    c.globalAlpha = d.state==='attack'||d.state==='burrow' ? 1 : pulse;
    c.fillRect(d.x+1, d.y, 2, 1);
    c.globalAlpha = 1;
    // Tiny thruster glow
    c.fillStyle=`rgba(0,150,255,${0.15+Math.sin(d.frame*0.3)*0.1})`;
    c.fillRect(d.x+1, d.y+3, 2, 1);
    // Overflow-buffed drones wear a pulsing gold aura — brighter the more they've absorbed
    if((d.buffMul||1)>1){
      const lv=Math.min(3,Math.round(Math.log2(d.buffMul)));  // 1 (x2) .. 3 (x8)
      c.strokeStyle=`rgba(255,205,50,${0.2+lv*0.18+pulse*0.15})`; c.lineWidth=0.5;
      c.strokeRect(d.x-1.5, d.y-1.5, 7, 6);
      c.fillStyle=`rgba(255,228,120,${0.25+pulse*0.2})`;
      c.fillRect(d.x-1,d.y-1,1,1); c.fillRect(d.x+4,d.y-1,1,1);
      c.fillRect(d.x-1,d.y+3,1,1); c.fillRect(d.x+4,d.y+3,1,1);
    }
    // Committed squads fly a little gold pennant
    if(d.committed){c.fillStyle='#ffaa00';c.fillRect(d.x+1,d.y-3,2,2)}
  }
};
