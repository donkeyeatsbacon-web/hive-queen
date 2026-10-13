// Grid builders shared by the room definitions in rooms/.
export function makeGrid(w,h,fn) {
  const g=[];for(let y=0;y<h;y++){const row=[];for(let x=0;x<w;x++)row.push(fn(x,y));g.push(row)}return g;
}
// Irregular room: walls at borders + custom shape mask.
// Portals (tile=10) are PRESERVED even outside the shape, and a corridor of
// open tiles is carved within 2 tiles of any portal so the queen can reach it.
export function shapeRoom(w,h,shape,inner) {
  return makeGrid(w,h,(x,y) => {
    if(x===0||x===w-1||y===0||y===h-1) return 1;
    const v = inner(x,y);
    if(v===10) return 10;
    if(shape&&!shape(x,y)) {
      // Carve open tiles near portals so the queen can actually walk to them
      for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++) {
        if(Math.abs(dx)+Math.abs(dy)>2) continue;
        const nx=x+dx, ny=y+dy;
        if(nx>0&&nx<w-1&&ny>0&&ny<h-1 && inner(nx,ny)===10) return 0;
      }
      return 1; // outside shape = wall
    }
    return v;
  });
}
