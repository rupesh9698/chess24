const DEAD_ZONES_14 = new Set();
for (let r=0;r<3;r++) for (let c=0;c<3;c++)   DEAD_ZONES_14.add(`${r},${c}`);
for (let r=0;r<3;r++) for (let c=11;c<14;c++) DEAD_ZONES_14.add(`${r},${c}`);
for (let r=11;r<14;r++) for (let c=0;c<3;c++) DEAD_ZONES_14.add(`${r},${c}`);
for (let r=11;r<14;r++) for (let c=11;c<14;c++) DEAD_ZONES_14.add(`${r},${c}`);

export const isDead14 = (r,c) => DEAD_ZONES_14.has(`${r},${c}`);
const inB8  = (r,c) => r>=0&&r<8 &&c>=0&&c<8;
const inB14 = (r,c) => r>=0&&r<14&&c>=0&&c<14&&!isDead14(r,c);

function getPawnDir(color) {
  if(color==='white'||color==='red')  return [-1,0];
  if(color==='black'||color==='blue') return [1,0];
  if(color==='yellow') return [0,-1];
  if(color==='green')  return [0,1];
}
function isPawnStart(color,r,c) {
  return (color==='white'&&r===6)||(color==='black'&&r===1)||
         (color==='red'&&r===12)||(color==='blue'&&r===1)||
         (color==='yellow'&&c===12)||(color==='green'&&c===1);
}

function rawMoves(board,r,c,elim,sz) {
  const pc=board[r]?.[c]; if(!pc) return [];
  const {type,color}=pc; const moves=[];
  const inB=sz===8?inB8:inB14;
  const friendly=(tr,tc)=>board[tr]?.[tc]?.color===color;
  const enemy=(tr,tc)=>board[tr]?.[tc]&&board[tr][tc].color!==color&&!elim.includes(board[tr][tc].color);
  const slide=(dr,dc)=>{ let nr=r+dr,nc=c+dc; while(inB(nr,nc)){if(board[nr]?.[nc]){if(enemy(nr,nc))moves.push([nr,nc]);break;}moves.push([nr,nc]);nr+=dr;nc+=dc;} };
  const jump=(dr,dc)=>{ const nr=r+dr,nc=c+dc; if(inB(nr,nc)&&!friendly(nr,nc))moves.push([nr,nc]); };

  if(type==='P'){
    const [dr,dc]=getPawnDir(color); const nr=r+dr,nc=c+dc;
    if(inB(nr,nc)&&!board[nr]?.[nc]){
      moves.push([nr,nc]);
      if(isPawnStart(color,r,c)){const nr2=r+2*dr,nc2=c+2*dc;if(inB(nr2,nc2)&&!board[nr2]?.[nc2])moves.push([nr2,nc2]);}
    }
    const caps=(color==='white'||color==='black'||color==='red'||color==='blue')?[[dr,1],[dr,-1]]:[[1,dc],[-1,dc]];
    for(const[cr,cc]of caps){const tr=r+cr,tc=c+cc;if(inB(tr,tc)&&enemy(tr,tc))moves.push([tr,tc]);}
  } else if(type==='R'){slide(1,0);slide(-1,0);slide(0,1);slide(0,-1);}
  else if(type==='B'){slide(1,1);slide(1,-1);slide(-1,1);slide(-1,-1);}
  else if(type==='Q'){slide(1,0);slide(-1,0);slide(0,1);slide(0,-1);slide(1,1);slide(1,-1);slide(-1,1);slide(-1,-1);}
  else if(type==='K'){for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)jump(dr,dc);}
  else if(type==='N'){for(const[dr,dc]of[[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]])jump(dr,dc);}
  return moves;
}

const copyBoard = b => b.map(row=>row.map(c=>c?{...c}:null));

export function isInCheck(board,color,eliminated,size) {
  const elim=eliminated||[]; const sz=size||board.length;
  let kr=-1,kc=-1;
  for(let r=0;r<sz;r++) for(let c=0;c<sz;c++)
    if(board[r]?.[c]?.type==='K'&&board[r][c].color===color){kr=r;kc=c;}
  if(kr===-1) return false;
  for(let r=0;r<sz;r++) for(let c=0;c<sz;c++){
    const p=board[r]?.[c]; if(!p||p.color===color||elim.includes(p.color)) continue;
    if(rawMoves(board,r,c,elim,sz).some(([mr,mc])=>mr===kr&&mc===kc)) return true;
  }
  return false;
}

export function getValidMoves(board,r,c,eliminated,size) {
  const pc=board[r]?.[c]; if(!pc) return [];
  const elim=eliminated||[]; const sz=size||board.length;
  const {type,color}=pc;
  const candidates=rawMoves(board,r,c,elim,sz);
  const legal=[];
  for(const[tr,tc]of candidates){
    const b2=copyBoard(board); b2[tr][tc]=b2[r][c]; b2[r][c]=null;
    if(!isInCheck(b2,color,elim,sz)) legal.push([tr,tc]);
  }
  // Castling (8x8 only)
  if(type==='K'&&!pc.moved&&sz===8&&!isInCheck(board,color,elim,sz)){
    const tryCastle=(rookCol,dir)=>{
      const rk=board[r]?.[rookCol];
      if(!rk||rk.type!=='R'||rk.color!==color||rk.moved) return;
      const lo=Math.min(c,rookCol)+1, hi=Math.max(c,rookCol)-1;
      for(let cc=lo;cc<=hi;cc++) if(board[r]?.[cc]) return;
      for(let step=1;step<=2;step++){
        const b2=copyBoard(board); const pc2=c+dir*step;
        b2[r][pc2]=b2[r][c]; b2[r][c]=null;
        if(isInCheck(b2,color,elim,sz)) return;
      }
      legal.push([r,c+dir*2]);
    };
    tryCastle(7,1); tryCastle(0,-1);
  }
  return legal;
}

export function getMovablePieces(board,color,eliminated,size) {
  const elim=eliminated||[]; const sz=size||board.length;
  const movable=new Set();
  for(let r=0;r<sz;r++) for(let c=0;c<sz;c++)
    if(board[r]?.[c]?.color===color&&getValidMoves(board,r,c,elim,sz).length>0) movable.add(`${r},${c}`);
  return movable;
}

export function hasAnyLegalMove(board,color,eliminated,size) {
  const elim=eliminated||[]; const sz=size||board.length;
  for(let r=0;r<sz;r++) for(let c=0;c<sz;c++)
    if(board[r]?.[c]?.color===color&&getValidMoves(board,r,c,elim,sz).length>0) return true;
  return false;
}
