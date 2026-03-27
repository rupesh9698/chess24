import React,{useState,useEffect,useRef,useCallback}from 'react';
import{getValidMoves,getMovablePieces,isDead14}from '../utils/chessLogic';

const TYPE_NAME={K:'king',Q:'queen',R:'rook',B:'bishop',N:'knight',P:'pawn'};
const LIGHT='#edf0d1',DARK='#779556',LM_LT='#cdd26a',LM_DK='#aaa23a',SEL_LT='#f6f669',SEL_DK='#d4c621';
const CHECK='rgba(220,30,30,0.55)';
function pieceImg(t,c){return `/assets/${TYPE_NAME[t]}_${c}.svg`;}

function toBoardCoords(ri,ci,color){
  switch(color){case 'blue':return[13-ri,13-ci];case 'yellow':return[13-ci,ri];case 'green':return[ci,13-ri];default:return[ri,ci];}
}

export default function MultiBoard({board,socket,roomCode,myColor,isSpectator,currentTurn,eliminated,inCheck,setInCheck,viewBoard,lastGameMove,boardRotation}){
  const displayBoard=viewBoard||board;
  const[selected,setSelected]=useState(null);
  const[validMoves,setValidMoves]=useState([]);
  const[lastMove,setLastMove]=useState(null);
  const[movable,setMovable]=useState(null);
  const[cellSize,setCellSize]=useState(32);
  const[aiAnim,setAiAnim]=useState(null);
  const aiAnimRef=useRef(null);
  const dragRef=useRef(null);
  const[dragPos,setDragPos]=useState(null);
  const boardRef=useRef(null);

  const selRef=useRef(selected);const vmRef=useRef(validMoves);const boardLive=useRef(board);
  const colorRef=useRef(myColor);const turnRef=useRef(currentTurn);const elimRef=useRef(eliminated);const movRef=useRef(movable);

  useEffect(()=>{selRef.current=selected;},[selected]);
  useEffect(()=>{vmRef.current=validMoves;},[validMoves]);
  useEffect(()=>{boardLive.current=board;},[board]);
  useEffect(()=>{colorRef.current=myColor;},[myColor]);
  useEffect(()=>{turnRef.current=currentTurn;},[currentTurn]);
  useEffect(()=>{elimRef.current=eliminated;},[eliminated]);
  useEffect(()=>{movRef.current=movable;},[movable]);

  // Sync lastMove from game history (catches AI moves)
  useEffect(()=>{if(lastGameMove)setLastMove({from:lastGameMove.from,to:lastGameMove.to});},[lastGameMove]);

  // AI animation
  useEffect(()=>{
    if(!lastGameMove?.isAI||!board) return;
    const{from:[fr,fc],to:[tr,tc]}=lastGameMove;
    const piece=board[tr]?.[tc]; if(!piece) return;
    if(aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);
    setAiAnim({fromR:fr,fromC:fc,toR:tr,toC:tc,piece,progress:0});
    const start=Date.now(),DUR=400;
    const tick=()=>{
      const p=Math.min(1,(Date.now()-start)/DUR);
      const eased=1-(1-p)*(1-p);
      setAiAnim(prev=>prev?{...prev,progress:eased}:null);
      if(p<1) aiAnimRef.current=requestAnimationFrame(tick); else setAiAnim(null);
    };
    aiAnimRef.current=requestAnimationFrame(tick);
    return()=>{if(aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);};
  },[lastGameMove,board]);

  useEffect(()=>{
    if(inCheck&&myColor===currentTurn&&board) setMovable(getMovablePieces(board,myColor,eliminated,14));
    else setMovable(null);
    setSelected(null);setValidMoves([]);
  },[currentTurn,inCheck,board,myColor,eliminated]);
  useEffect(()=>{if(myColor!==currentTurn&&setInCheck) setInCheck(false);},[currentTurn,myColor,setInCheck]);
  useEffect(()=>{
    const calc=()=>{const maxW=window.innerWidth-32,maxH=window.innerHeight-(window.innerWidth<768?200:160);setCellSize(Math.max(Math.min(Math.floor(Math.min(maxW,maxH)/14),44),22));};
    calc();window.addEventListener('resize',calc);return()=>window.removeEventListener('resize',calc);
  },[]);

  // boardRotation=true → rotate each turn so current player is at bottom
  const perspective = boardRotation ? (currentTurn || (isSpectator ? 'red' : myColor)) : (isSpectator ? 'red' : myColor);
  const canPlay=!isSpectator&&!viewBoard&&myColor===currentTurn;
  const kingKey=(()=>{if(!board||!inCheck)return null;for(let r=0;r<14;r++)for(let c=0;c<14;c++)if(board[r]?.[c]?.type==='K'&&board[r][c].color===myColor)return `${r},${c}`;return null;})();

  function emitMove(sel,tr,tc){socket.emit('move_piece',{code:roomCode,from:sel,to:[tr,tc]});setLastMove({from:sel,to:[tr,tc]});setSelected(null);setValidMoves([]);}

  function handleClick(ri,ci){
    if(!canPlay) return;
    const[r,c]=toBoardCoords(ri,ci,perspective); if(isDead14(r,c)) return;
    const b=boardLive.current,sel=selRef.current,vm=vmRef.current,elim=elimRef.current,mov=movRef.current;
    const piece=b[r]?.[c];
    if(sel){const isTarget=vm.some(([mr,mc])=>mr===r&&mc===c);if(isTarget){emitMove(sel,r,c);}else if(piece?.color===colorRef.current){if(mov&&!mov.has(`${r},${c}`))return;setSelected([r,c]);setValidMoves(getValidMoves(b,r,c,elim,14));}else{setSelected(null);setValidMoves([]);}}
    else{if(piece?.color===colorRef.current){if(mov&&!mov.has(`${r},${c}`))return;setSelected([r,c]);setValidMoves(getValidMoves(b,r,c,elim,14));}}
  }

  function handleContainerPointerDown(e){
    if(!canPlay) return;
    const rect=boardRef.current?.getBoundingClientRect();if(!rect) return;
    const C=rect.width/14;
    const ci=Math.floor((e.clientX-rect.left)/C),ri=Math.floor((e.clientY-rect.top)/C);
    if(ci<0||ci>=14||ri<0||ri>=14) return;
    const[r,c]=toBoardCoords(ri,ci,perspective);if(isDead14(r,c)) return;
    const b=boardLive.current,piece=b[r]?.[c];
    if(!piece||piece.color!==colorRef.current) return;
    const mov=movRef.current;if(mov&&!mov.has(`${r},${c}`)) return;
    boardRef.current.setPointerCapture(e.pointerId);e.preventDefault();
    const moves=getValidMoves(b,r,c,elimRef.current,14);
    dragRef.current={fromR:r,fromC:c,piece};setSelected([r,c]);setValidMoves(moves);setDragPos({x:e.clientX,y:e.clientY});
  }
  function handleContainerPointerMove(e){if(!dragRef.current)return;e.preventDefault();setDragPos({x:e.clientX,y:e.clientY});}
  function handleContainerPointerUp(e){
    if(!dragRef.current)return;e.preventDefault();
    const rect=boardRef.current?.getBoundingClientRect();
    if(rect){const C=rect.width/14;const ci=Math.floor((e.clientX-rect.left)/C),ri=Math.floor((e.clientY-rect.top)/C);
      if(ci>=0&&ci<14&&ri>=0&&ri<14){const[tr,tc]=toBoardCoords(ri,ci,perspective);if(!isDead14(tr,tc)){const vm=vmRef.current,sel=selRef.current;if(vm.some(([mr,mc])=>mr===tr&&mc===tc)&&sel)emitMove(sel,tr,tc);}}}
    dragRef.current=null;setDragPos(null);
  }

  const CELL=cellSize;
  const getAnimPos=()=>{
    if(!aiAnim||!boardRef.current)return null;
    const rect=boardRef.current.getBoundingClientRect();const C=rect.width/14;
    // Convert board coords → visual row/col for current perspective
    const[fromVisR,fromVisC]=(()=>{
      for(let ri=0;ri<14;ri++)for(let ci=0;ci<14;ci++){const[br,bc]=toBoardCoords(ri,ci,perspective);if(br===aiAnim.fromR&&bc===aiAnim.fromC)return[ri,ci];}return[0,0];
    })();
    const[toVisR,toVisC]=(()=>{
      for(let ri=0;ri<14;ri++)for(let ci=0;ci<14;ci++){const[br,bc]=toBoardCoords(ri,ci,perspective);if(br===aiAnim.toR&&bc===aiAnim.toC)return[ri,ci];}return[0,0];
    })();
    const fx=rect.left+fromVisC*C+C*0.5,fy=rect.top+fromVisR*C+C*0.5;
    const tx=rect.left+toVisC  *C+C*0.5,ty=rect.top+toVisR  *C+C*0.5;
    return{x:fx+(tx-fx)*aiAnim.progress,y:fy+(ty-fy)*aiAnim.progress,size:C*0.86};
  };
  const animPos=getAnimPos();

  return(
    <div style={{userSelect:'none',touchAction:'none',overflowX:'auto',overflowY:'auto'}}>
      <div ref={boardRef} style={{display:'inline-block',border:'2px solid #4a3828',borderRadius:2,overflow:'hidden',boxShadow:'0 4px 24px rgba(0,0,0,0.6)',touchAction:'none'}}
        onPointerDown={handleContainerPointerDown} onPointerMove={handleContainerPointerMove}
        onPointerUp={handleContainerPointerUp} onPointerCancel={handleContainerPointerUp}
      >
        {Array.from({length:14},(_,ri)=>(
          <div key={ri} style={{display:'flex'}}>
            {Array.from({length:14},(_,ci)=>{
              const[boardR,boardC]=toBoardCoords(ri,ci,perspective);
              const dead=isDead14(boardR,boardC);
              const piece=displayBoard?.[boardR]?.[boardC];
              const isLight=(boardR+boardC)%2===0;
              const isSel=!viewBoard&&selected?.[0]===boardR&&selected?.[1]===boardC;
              const isTarget=!viewBoard&&validMoves.some(([mr,mc])=>mr===boardR&&mc===boardC);
              const isLastF=lastMove?.from[0]===boardR&&lastMove?.from[1]===boardC;
              const isLastT=lastMove?.to[0]===boardR&&lastMove?.to[1]===boardC;
              const isKingChk=kingKey===`${boardR},${boardC}`;
              const isNonMov=movable&&piece?.color===myColor&&!movable.has(`${boardR},${boardC}`);
              const isAiDest=aiAnim&&aiAnim.toR===boardR&&aiAnim.toC===boardC;
              const isAiSrc=aiAnim&&aiAnim.fromR===boardR&&aiAnim.fromC===boardC;

              let bg;
              if(dead)bg='#0e0d0b';
              else if(isSel)bg=isLight?SEL_LT:SEL_DK;
              else if(isLastF||isLastT)bg=isLight?LM_LT:LM_DK;
              else bg=isLight?LIGHT:DARK;

              return(
                <div key={ci} onClick={()=>handleClick(ri,ci)} style={{width:CELL,height:CELL,background:bg,display:'flex',alignItems:'center',justifyContent:'center',position:'relative',flexShrink:0,WebkitTapHighlightColor:'transparent'}}>
                  {isKingChk&&<div style={{position:'absolute',inset:0,background:CHECK,zIndex:1,borderRadius:2,pointerEvents:'none'}}/>}
                  {isTarget&&!piece&&<div style={{width:CELL*0.3,height:CELL*0.3,borderRadius:'50%',background:'rgba(0,0,0,0.22)',pointerEvents:'none',zIndex:3}}/>}
                  {isTarget&&piece&&<div style={{position:'absolute',inset:0,border:`${Math.max(Math.floor(CELL*0.1),2)}px solid rgba(0,0,0,0.25)`,borderRadius:2,pointerEvents:'none',zIndex:3}}/>}
                  {piece&&!dead&&!isAiDest&&!isAiSrc&&(
                    <img src={pieceImg(piece.type,piece.color)} alt={`${piece.color} ${piece.type}`} draggable={false}
                      style={{width:CELL*0.86,height:CELL*0.86,pointerEvents:'none',position:'relative',zIndex:2,opacity:isNonMov?0.35:1}}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {aiAnim&&animPos&&(
        <img src={pieceImg(aiAnim.piece.type,aiAnim.piece.color)} alt="ai-move"
          style={{position:'fixed',left:animPos.x-animPos.size/2,top:animPos.y-animPos.size/2,width:animPos.size,height:animPos.size,pointerEvents:'none',zIndex:9998,opacity:0.95,transition:'none'}}
        />
      )}
      {dragPos&&dragRef.current&&(
        <img src={pieceImg(dragRef.current.piece.type,dragRef.current.piece.color)} alt="drag"
          style={{position:'fixed',left:dragPos.x-CELL*0.43,top:dragPos.y-CELL*0.43,width:CELL*0.86,height:CELL*0.86,pointerEvents:'none',zIndex:9999,opacity:0.9}}
        />
      )}
      {inCheck&&myColor===currentTurn&&!viewBoard&&(
        <div style={{textAlign:'center',marginTop:6}}>
          <span style={{color:'#e84040',fontSize:'0.78rem',fontFamily:'var(--font-mono)',fontWeight:600}}>⚠ CHECK — only king-saving moves shown</span>
        </div>
      )}
    </div>
  );
}
