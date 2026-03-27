const VAL={P:100,N:320,B:330,R:500,Q:900,K:20000};
const PST={P:[[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],[5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],[5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]],N:[[-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,5,5,0,-20,-40],[-30,5,10,15,15,10,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,15,20,20,15,5,-30],[-30,0,10,15,15,10,0,-30],[-40,-20,0,0,0,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]],B:[[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,10,10,5,0,-10],[-10,5,5,10,10,5,5,-10],[-10,0,10,10,10,10,0,-10],[-10,10,10,10,10,10,10,-10],[-10,5,0,0,0,0,5,-10],[-20,-10,-10,-10,-10,-10,-10,-20]],R:[[0,0,0,5,5,0,0,0],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[5,10,10,10,10,10,10,5],[0,0,0,0,0,0,0,0]],Q:[[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,5,5,5,0,-5],[0,0,5,5,5,5,0,-5],[-10,5,5,5,5,5,0,-10],[-10,0,5,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]],K:[[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-10,-20,-20,-20,-20,-20,-20,-10],[20,20,0,0,0,0,20,20],[20,30,10,0,0,10,30,20]]};
const DEAD=new Set();for(let r=0;r<3;r++)for(let c=0;c<3;c++)DEAD.add(`${r},${c}`);for(let r=0;r<3;r++)for(let c=11;c<14;c++)DEAD.add(`${r},${c}`);for(let r=11;r<14;r++)for(let c=0;c<3;c++)DEAD.add(`${r},${c}`);for(let r=11;r<14;r++)for(let c=11;c<14;c++)DEAD.add(`${r},${c}`);
const inB14=(r,c)=>r>=0&&r<14&&c>=0&&c<14&&!DEAD.has(`${r},${c}`);
const inB8=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
const copyB=(b)=>b.map(row=>row.map(c=>c?{...c}:null));
function getPD(color){if(color==='white'||color==='red')return[-1,0];if(color==='black'||color==='blue')return[1,0];if(color==='yellow')return[0,-1];return[0,1];}
function isPS(color,r,c){return(color==='white'&&r===6)||(color==='black'&&r===1)||(color==='red'&&r===12)||(color==='blue'&&r===1)||(color==='yellow'&&c===12)||(color==='green'&&c===1);}
function rawMoves(board,r,c,elim,sz){
  const pc=board[r]?.[c];if(!pc)return[];
  const{type,color}=pc;const inB=sz===8?inB8:inB14;const moves=[];
  const friendly=(tr,tc)=>board[tr]?.[tc]?.color===color;
  const enemy=(tr,tc)=>board[tr]?.[tc]&&board[tr][tc].color!==color&&!elim.includes(board[tr][tc].color);
  const slide=(dr,dc)=>{let nr=r+dr,nc=c+dc;while(inB(nr,nc)){if(board[nr]?.[nc]){if(enemy(nr,nc))moves.push([nr,nc]);break;}moves.push([nr,nc]);nr+=dr;nc+=dc;}};
  const jump=(dr,dc)=>{const nr=r+dr,nc=c+dc;if(inB(nr,nc)&&!friendly(nr,nc))moves.push([nr,nc]);};
  if(type==='P'){const[dr,dc]=getPD(color);const nr=r+dr,nc=c+dc;if(inB(nr,nc)&&!board[nr]?.[nc]){moves.push([nr,nc]);if(isPS(color,r,c)){const nr2=r+2*dr,nc2=c+2*dc;if(inB(nr2,nc2)&&!board[nr2]?.[nc2])moves.push([nr2,nc2]);}}const caps=(color==='white'||color==='black'||color==='red'||color==='blue')?[[dr,1],[dr,-1]]:[[1,dc],[-1,dc]];for(const[cr,cc]of caps){const tr=r+cr,tc=c+cc;if(inB(tr,tc)&&enemy(tr,tc))moves.push([tr,tc]);}}
  else if(type==='R'){slide(1,0);slide(-1,0);slide(0,1);slide(0,-1);}
  else if(type==='B'){slide(1,1);slide(1,-1);slide(-1,1);slide(-1,-1);}
  else if(type==='Q'){slide(1,0);slide(-1,0);slide(0,1);slide(0,-1);slide(1,1);slide(1,-1);slide(-1,1);slide(-1,-1);}
  else if(type==='K'){for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)jump(dr,dc);}
  else if(type==='N'){for(const[dr,dc]of[[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]])jump(dr,dc);}
  return moves;
}
function isInCheck(board,color,elim,sz){let kr=-1,kc=-1;for(let r=0;r<sz;r++)for(let c=0;c<sz;c++)if(board[r]?.[c]?.type==='K'&&board[r][c].color===color){kr=r;kc=c;}if(kr===-1)return false;for(let r=0;r<sz;r++)for(let c=0;c<sz;c++){const p=board[r]?.[c];if(!p||p.color===color||elim.includes(p.color))continue;if(rawMoves(board,r,c,elim,sz).some(([mr,mc])=>mr===kr&&mc===kc))return true;}return false;}
function legalMoves(board,r,c,elim,sz){const pc=board[r]?.[c];if(!pc)return[];return rawMoves(board,r,c,elim,sz).filter(([tr,tc])=>{const b2=copyB(board);b2[tr][tc]=b2[r][c];b2[r][c]=null;return !isInCheck(b2,pc.color,elim,sz);});}
function promo(board,tr,tc,color){const pc=board[tr]?.[tc];if(!pc||pc.type!=='P')return;if((color==='white'&&tr===0)||(color==='black'&&tr===7)||(color==='red'&&tr===0)||(color==='blue'&&tr===13)||(color==='yellow'&&tc===0)||(color==='green'&&tc===13))pc.type='Q';}
function getMoves(board,color,elim,sz){const moves=[];for(let r=0;r<sz;r++)for(let c=0;c<sz;c++){if(board[r]?.[c]?.color!==color)continue;for(const[tr,tc]of legalMoves(board,r,c,elim,sz)){const v=board[tr]?.[tc];const score=v?VAL[v.type]*10-(VAL[board[r][c].type]||0):0;moves.push({fr:r,fc:c,tr,tc,score});}}moves.sort((a,b)=>b.score-a.score);return moves;}
function evalBoard(board,aiColor,diff,elim,sz){let score=0;for(let r=0;r<sz;r++)for(let c=0;c<sz;c++){const pc=board[r]?.[c];if(!pc||elim.includes(pc.color))continue;const isAI=pc.color===aiColor;const sign=isAI?1:-1;score+=sign*(VAL[pc.type]||0);if(diff!=='beginner'&&sz===8&&PST[pc.type]){const tr=pc.color==='white'?r:7-r;score+=sign*(PST[pc.type][tr]?.[c]||0);}}return score;}

// Two-sided quiescence: alternates maximizer/minimizer
function quiesce(board,alpha,beta,isMax,aiColor,opColor,elim,sz,diff,qdepth){
  const standPat=evalBoard(board,aiColor,diff,elim,sz);
  if(qdepth<=0)return standPat;
  if(isMax){
    if(standPat>=beta)return beta;
    if(standPat>alpha)alpha=standPat;
    for(const{fr,fc,tr,tc}of getMoves(board,aiColor,elim,sz).filter(m=>board[m.tr]?.[m.tc])){
      const b2=copyB(board);b2[tr][tc]=b2[fr][fc];b2[fr][fc]=null;promo(b2,tr,tc,aiColor);
      const val=quiesce(b2,alpha,beta,false,aiColor,opColor,elim,sz,diff,qdepth-1);
      if(val>=beta)return beta;if(val>alpha)alpha=val;
    }
    return alpha;
  }else{
    if(standPat<=alpha)return alpha;
    if(standPat<beta)beta=standPat;
    for(const{fr,fc,tr,tc}of getMoves(board,opColor,elim,sz).filter(m=>board[m.tr]?.[m.tc])){
      const b2=copyB(board);b2[tr][tc]=b2[fr][fc];b2[fr][fc]=null;promo(b2,tr,tc,opColor);
      const val=quiesce(b2,alpha,beta,true,aiColor,opColor,elim,sz,diff,qdepth-1);
      if(val<=alpha)return alpha;if(val<beta)beta=val;
    }
    return beta;
  }
}

// Classic two-sided minimax with alpha-beta
// isMax=true: AI turn (maximize), false: opponent turn (minimize)
function minimax(board,depth,alpha,beta,isMax,curColor,turnOrder,turnIdx,aiColor,elim,sz,diff,deadline){
  if(deadline&&Date.now()>deadline)return evalBoard(board,aiColor,diff,elim,sz);
  if(depth===0){
    if(diff==='beginner')return evalBoard(board,aiColor,diff,elim,sz);
    const opColor=turnOrder.find(c=>c!==aiColor&&!elim.includes(c))||curColor;
    return quiesce(board,alpha,beta,isMax,aiColor,opColor,elim,sz,diff,4);
  }
  const moves=getMoves(board,curColor,elim,sz);
  const ni=(turnIdx+1)%turnOrder.length;
  const nc=turnOrder[ni];
  if(moves.length===0){if(isInCheck(board,curColor,elim,sz))return isMax?-90000+depth:90000-depth;return 0;}
  if(isMax){
    let best=-Infinity;
    for(const{fr,fc,tr,tc}of moves){
      const b2=copyB(board);b2[tr][tc]=b2[fr][fc];b2[fr][fc]=null;promo(b2,tr,tc,curColor);
      const val=minimax(b2,depth-1,alpha,beta,nc===aiColor,nc,turnOrder,ni,aiColor,elim,sz,diff,deadline);
      best=Math.max(best,val);alpha=Math.max(alpha,best);if(alpha>=beta)break;
    }
    return best;
  }else{
    let best=Infinity;
    for(const{fr,fc,tr,tc}of moves){
      const b2=copyB(board);b2[tr][tc]=b2[fr][fc];b2[fr][fc]=null;promo(b2,tr,tc,curColor);
      const val=minimax(b2,depth-1,alpha,beta,nc===aiColor,nc,turnOrder,ni,aiColor,elim,sz,diff,deadline);
      best=Math.min(best,val);beta=Math.min(beta,best);if(alpha>=beta)break;
    }
    return best;
  }
}

const DEPTHS={beginner:1,intermediate:3,expert:4};
const TIMES={beginner:400,intermediate:1200,expert:2500};

function computeAIMove(board,aiColor,difficulty,eliminated,boardSize,allActiveColors){
  const elim=eliminated||[];const sz=boardSize||8;const diff=difficulty||'intermediate';
  const depth=DEPTHS[diff]||2;const deadline=Date.now()+TIMES[diff];
  const active=(allActiveColors||[aiColor,'black']).filter(c=>!elim.includes(c));
  const aiIdx=active.indexOf(aiColor);if(aiIdx===-1)return null;
  const moves=getMoves(board,aiColor,elim,sz);if(moves.length===0)return null;
  const ni=(aiIdx+1)%active.length;const nc=active[ni];
  let bestScore=-Infinity;let bestMoves=[];
  for(const{fr,fc,tr,tc}of moves){
    if(Date.now()>deadline)break;
    const b2=copyB(board);b2[tr][tc]=b2[fr][fc];b2[fr][fc]=null;promo(b2,tr,tc,aiColor);
    // After AI moves, opponent minimizes
    const score=minimax(b2,depth-1,-Infinity,Infinity,nc===aiColor,nc,active,ni,aiColor,elim,sz,diff,deadline);
    const fs=diff==='beginner'?score+(Math.random()-0.5)*220:score;
    if(fs>bestScore){bestScore=fs;bestMoves=[{from:[fr,fc],to:[tr,tc]}];}
    else if(Math.abs(fs-bestScore)<0.5)bestMoves.push({from:[fr,fc],to:[tr,tc]});
  }
  if(bestMoves.length===0)return{from:[moves[0].fr,moves[0].fc],to:[moves[0].tr,moves[0].tc]};
  return bestMoves[Math.floor(Math.random()*Math.min(bestMoves.length,3))];
}
module.exports={computeAIMove};
