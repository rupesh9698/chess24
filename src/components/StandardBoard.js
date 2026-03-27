import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getValidMoves, getMovablePieces } from '../utils/chessLogic';

const TYPE_NAME={K:'king',Q:'queen',R:'rook',B:'bishop',N:'knight',P:'pawn'};
const FILES=['a','b','c','d','e','f','g','h'];
const LIGHT='#edf0d1',DARK='#779556',LM_LT='#cdd26a',LM_DK='#aaa23a',SEL_LT='#f6f669',SEL_DK='#d4c621';
const CHECK='rgba(220,30,30,0.55)';
function pieceImg(t,c){return `/assets/${TYPE_NAME[t]}_${c}.svg`;}

export default function StandardBoard({board,socket,roomCode,myColor,isSpectator,currentTurn,eliminated,inCheck,setInCheck,viewBoard,lastGameMove,boardRotation}){
  const displayBoard=viewBoard||board;
  const [selected,setSelected]=useState(null);
  const [validMoves,setValidMoves]=useState([]);
  // lastMove: tracks which squares to highlight (from + to)
  const [lastMove,setLastMove]=useState(null);
  const [movable,setMovable]=useState(null);
  const [cellSize,setCellSize]=useState(60);

  // AI piece animation: {fromR,fromC,toR,toC,piece,progress}
  const [aiAnim,setAiAnim]=useState(null);
  const aiAnimRef=useRef(null);

  const dragRef=useRef(null);
  const [dragPos,setDragPos]=useState(null);
  const boardRef=useRef(null);

  const selRef=useRef(selected); const vmRef=useRef(validMoves);
  const boardLive=useRef(board); const colorRef=useRef(myColor);
  const turnRef=useRef(currentTurn); const elimRef=useRef(eliminated);
  const movRef=useRef(movable);

  useEffect(()=>{selRef.current=selected;},[selected]);
  useEffect(()=>{vmRef.current=validMoves;},[validMoves]);
  useEffect(()=>{boardLive.current=board;},[board]);
  useEffect(()=>{colorRef.current=myColor;},[myColor]);
  useEffect(()=>{turnRef.current=currentTurn;},[currentTurn]);
  useEffect(()=>{elimRef.current=eliminated;},[eliminated]);
  useEffect(()=>{movRef.current=movable;},[movable]);

  // Sync lastMove from game history (catches AI moves too)
  useEffect(()=>{
    if(lastGameMove) setLastMove({from:lastGameMove.from,to:lastGameMove.to});
  },[lastGameMove]);

  // AI animation: when lastGameMove is from an AI, animate the piece sliding
  useEffect(()=>{
    if(!lastGameMove?.isAI||!board) return;
    const {from:[fr,fc],to:[tr,tc]} = lastGameMove;
    const piece=board[tr]?.[tc]; // piece is already at destination in board state
    if(!piece) return;
    // Clear any previous
    if(aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current);
    setAiAnim({fromR:fr,fromC:fc,toR:tr,toC:tc,piece,progress:0});
    const start=Date.now();
    const DURATION=400;
    const tick=()=>{
      const p=Math.min(1,(Date.now()-start)/DURATION);
      // ease-out
      const eased=1-(1-p)*(1-p);
      setAiAnim(prev=>prev?{...prev,progress:eased}:null);
      if(p<1) aiAnimRef.current=requestAnimationFrame(tick);
      else setAiAnim(null);
    };
    aiAnimRef.current=requestAnimationFrame(tick);
    return()=>{ if(aiAnimRef.current) cancelAnimationFrame(aiAnimRef.current); };
  },[lastGameMove,board]);

  useEffect(()=>{
    if(inCheck&&myColor===currentTurn&&board) setMovable(getMovablePieces(board,myColor,eliminated,8));
    else setMovable(null);
    setSelected(null); setValidMoves([]);
  },[currentTurn,inCheck,board,myColor,eliminated]);

  useEffect(()=>{if(myColor!==currentTurn&&setInCheck)setInCheck(false);},[currentTurn,myColor,setInCheck]);

  useEffect(()=>{
    const calc=()=>{
      const maxW=window.innerWidth-48,maxH=window.innerHeight-(window.innerWidth<768?270:200);
      setCellSize(Math.max(Math.min(Math.floor(Math.min(maxW,maxH)/8),72),34));
    };
    calc(); window.addEventListener('resize',calc); return()=>window.removeEventListener('resize',calc);
  },[]);

  // Orientation logic — two mutually exclusive methods:
  //
  // boardRotation OFF → Method A: row reversal only, no CSS rotation.
  //   rowFlipped = (myColor === 'black')  → black player sees their pieces at bottom.
  //   boardRotDeg = 0                     → no CSS transform applied.
  //
  // boardRotation ON  → Method B: CSS rotation only, rows stay in natural order.
  //   rowFlipped = false                  → rows always render 0→7 (white perspective).
  //   boardRotDeg = isFlipped ? 180 : 0   → CSS spins the board per turn.
  //   Pieces/labels counter-rotate so they stay readable.
  const effectiveBottom = boardRotation ? currentTurn : myColor;
  const isFlipped   = effectiveBottom === 'black';          // true when black should be at bottom
  const rowFlipped  = boardRotation ? false : isFlipped;    // only flip rows in static mode
  const boardRotDeg = boardRotation ? (isFlipped ? 180 : 0) : 0; // only CSS-rotate in animated mode

  const canPlay=!isSpectator&&!viewBoard&&myColor===currentTurn;
  const visToBoardCoords=useCallback((ri,ci)=>[rowFlipped?(7-ri):ri,rowFlipped?(7-ci):ci],[rowFlipped]);

  const kingSquare=(()=>{
    if(!board||!inCheck) return null;
    for(let r=0;r<8;r++) for(let c=0;c<8;c++)
      if(board[r]?.[c]?.type==='K'&&board[r][c].color===myColor) return `${r},${c}`;
    return null;
  })();

  function emitMove(sel,tr,tc){
    socket.emit('move_piece',{code:roomCode,from:sel,to:[tr,tc]});
    setLastMove({from:sel,to:[tr,tc]});
    setSelected(null); setValidMoves([]);
  }

  function handleClick(ri,ci){
    if(!canPlay) return;
    const[boardRow,boardCol]=visToBoardCoords(ri,ci);
    const b=boardLive.current,sel=selRef.current,vm=vmRef.current,elim=elimRef.current,mov=movRef.current;
    const piece=b[boardRow]?.[boardCol];
    if(sel){
      const isTarget=vm.some(([mr,mc])=>mr===boardRow&&mc===boardCol);
      if(isTarget){emitMove(sel,boardRow,boardCol);}
      else if(piece?.color===colorRef.current){if(mov&&!mov.has(`${boardRow},${boardCol}`))return;setSelected([boardRow,boardCol]);setValidMoves(getValidMoves(b,boardRow,boardCol,elim,8));}
      else{setSelected(null);setValidMoves([]);}
    }else{if(piece?.color===colorRef.current){if(mov&&!mov.has(`${boardRow},${boardCol}`))return;setSelected([boardRow,boardCol]);setValidMoves(getValidMoves(b,boardRow,boardCol,elim,8));}}
  }

  function handleContainerPointerDown(e){
    if(!canPlay) return;
    const rect=boardRef.current?.getBoundingClientRect(); if(!rect) return;
    const C=rect.width/8;
    const ci=Math.floor((e.clientX-rect.left)/C),ri=Math.floor((e.clientY-rect.top)/C);
    if(ci<0||ci>=8||ri<0||ri>=8) return;
    const[boardRow,boardCol]=visToBoardCoords(ri,ci);
    const b=boardLive.current,piece=b[boardRow]?.[boardCol];
    if(!piece||piece.color!==colorRef.current) return;
    const mov=movRef.current; if(mov&&!mov.has(`${boardRow},${boardCol}`)) return;
    boardRef.current.setPointerCapture(e.pointerId); e.preventDefault();
    const moves=getValidMoves(b,boardRow,boardCol,elimRef.current,8);
    dragRef.current={fromR:boardRow,fromC:boardCol,piece};
    setSelected([boardRow,boardCol]); setValidMoves(moves); setDragPos({x:e.clientX,y:e.clientY});
  }
  function handleContainerPointerMove(e){if(!dragRef.current)return;e.preventDefault();setDragPos({x:e.clientX,y:e.clientY});}
  function handleContainerPointerUp(e){
    if(!dragRef.current) return; e.preventDefault();
    const rect=boardRef.current?.getBoundingClientRect();
    if(rect){const C=rect.width/8;const ci=Math.floor((e.clientX-rect.left)/C),ri=Math.floor((e.clientY-rect.top)/C);
      if(ci>=0&&ci<8&&ri>=0&&ri<8){const[tr,tc]=visToBoardCoords(ri,ci);const vm=vmRef.current,sel=selRef.current;if(vm.some(([mr,mc])=>mr===tr&&mc===tc)&&sel)emitMove(sel,tr,tc);}}
    dragRef.current=null; setDragPos(null);
  }

  const CELL=cellSize;

  // Compute AI animated piece screen position
  const getAnimPos=()=>{
    if(!aiAnim||!boardRef.current) return null;
    const rect=boardRef.current.getBoundingClientRect();
    const C=rect.width/8;
    // Convert board coords to visual row/col accounting for perspective
    const fromVisRow=isFlipped?(7-aiAnim.fromR):aiAnim.fromR;
    const fromVisCol=isFlipped?(7-aiAnim.fromC):aiAnim.fromC;
    const toVisRow  =isFlipped?(7-aiAnim.toR)  :aiAnim.toR;
    const toVisCol  =isFlipped?(7-aiAnim.toC)  :aiAnim.toC;
    const fromX=rect.left+fromVisCol*C+C*0.5;
    const fromY=rect.top +fromVisRow*C+C*0.5;
    const toX  =rect.left+toVisCol*C  +C*0.5;
    const toY  =rect.top +toVisRow*C  +C*0.5;
    const x=fromX+(toX-fromX)*aiAnim.progress;
    const y=fromY+(toY-fromY)*aiAnim.progress;
    return{x,y,size:C*0.88};
  };
  const animPos=getAnimPos();

  const rows=[];
  for(let ri=0;ri<8;ri++){
    const boardRow=rowFlipped?(7-ri):ri;
    const cols=[];
    for(let ci=0;ci<8;ci++){
      const boardCol=rowFlipped?(7-ci):ci;
      const piece=displayBoard?.[boardRow]?.[boardCol];
      const isLight=(boardRow+boardCol)%2===0;
      const isSel=!viewBoard&&selected?.[0]===boardRow&&selected?.[1]===boardCol;
      const isTarget=!viewBoard&&validMoves.some(([mr,mc])=>mr===boardRow&&mc===boardCol);
      const isLastF=lastMove?.from[0]===boardRow&&lastMove?.from[1]===boardCol;
      const isLastT=lastMove?.to[0]===boardRow&&lastMove?.to[1]===boardCol;
      const isKingChk=kingSquare===`${boardRow},${boardCol}`;
      const isNonMov=movable&&piece?.color===myColor&&!movable.has(`${boardRow},${boardCol}`);
      // Hide destination piece during AI animation (the flying piece replaces it)
      const isAiAnimDest=aiAnim&&aiAnim.toR===boardRow&&aiAnim.toC===boardCol;
      // Hide source square piece during AI animation too
      const isAiAnimSrc=aiAnim&&aiAnim.fromR===boardRow&&aiAnim.fromC===boardCol;

      let bg;
      if(isSel)bg=isLight?SEL_LT:SEL_DK;
      else if(isLastF||isLastT)bg=isLight?LM_LT:LM_DK;
      else bg=isLight?LIGHT:DARK;

      cols.push(
        <div key={boardCol} onClick={()=>handleClick(ri,ci)} style={{width:CELL,height:CELL,background:bg,display:'flex',alignItems:'center',justifyContent:'center',position:'relative',flexShrink:0,cursor:canPlay?'pointer':'default',WebkitTapHighlightColor:'transparent'}}>
          {isKingChk&&<div style={{position:'absolute',inset:0,background:CHECK,zIndex:1,borderRadius:2,pointerEvents:'none'}}/>}
          {ci===0&&<span style={{position:'absolute',top:2,left:3,fontSize:Math.max(CELL*0.2,10),color:isLight?DARK:LIGHT,fontFamily:'var(--font-mono)',fontWeight:600,lineHeight:1,userSelect:'none',pointerEvents:'none',zIndex:3,transform:`rotate(${-boardRotDeg}deg)`,display:'inline-block'}}>{8-boardRow}</span>}
          {ri===7&&<span style={{position:'absolute',bottom:2,right:3,fontSize:Math.max(CELL*0.2,10),color:isLight?DARK:LIGHT,fontFamily:'var(--font-mono)',fontWeight:600,lineHeight:1,userSelect:'none',pointerEvents:'none',zIndex:3,transform:`rotate(${-boardRotDeg}deg)`,display:'inline-block'}}>{FILES[boardCol]}</span>}
          {isTarget&&!piece&&<div style={{width:CELL*0.3,height:CELL*0.3,borderRadius:'50%',background:'rgba(0,0,0,0.2)',pointerEvents:'none',zIndex:3}}/>}
          {isTarget&&piece&&<div style={{position:'absolute',inset:0,border:`${Math.max(Math.floor(CELL*0.1),3)}px solid rgba(0,0,0,0.22)`,borderRadius:2,pointerEvents:'none',zIndex:3}}/>}
          {piece&&!isAiAnimDest&&!isAiAnimSrc&&(
            <img src={pieceImg(piece.type,piece.color)} alt={`${piece.color} ${piece.type}`} draggable={false}
              style={{width:CELL*0.88,height:CELL*0.88,pointerEvents:'none',position:'relative',zIndex:2,opacity:isNonMov?0.35:1,transform:`rotate(${-boardRotDeg}deg)`,transition:boardRotation?'transform 0.45s cubic-bezier(0.4,0,0.2,1)':'none'}}
            />
          )}
        </div>
      );
    }
    rows.push(<div key={boardRow} style={{display:'flex'}}>{cols}</div>);
  }

  return (
    <div style={{userSelect:'none',touchAction:'none'}}>
      <div style={{textAlign:'center',marginBottom:4,height:16}}>
        <span style={{fontSize:'0.7rem',color:'var(--text3)',fontFamily:'var(--font-mono)'}}>
          {viewBoard?'⏪ reviewing':isFlipped?'▲ white':myColor==='white'?'▲ black':''}
        </span>
      </div>
      <div
        ref={boardRef}
        style={{
          display:'inline-block',
          border:'2px solid #4a3828',
          borderRadius:2,
          overflow:'hidden',
          boxShadow:'0 4px 24px rgba(0,0,0,0.6)',
          touchAction:'none',
          transform: `rotate(${boardRotDeg}deg)`,
          transition: boardRotation ? 'transform 0.45s cubic-bezier(0.4,0,0.2,1)' : 'none',
        }}
        onPointerDown={handleContainerPointerDown} onPointerMove={handleContainerPointerMove}
        onPointerUp={handleContainerPointerUp} onPointerCancel={handleContainerPointerUp}
      >
        {rows}
      </div>
      {/* AI flying piece animation */}
      {aiAnim&&animPos&&(
        <img src={pieceImg(aiAnim.piece.type,aiAnim.piece.color)} alt="ai-move"
          style={{position:'fixed',left:animPos.x-animPos.size/2,top:animPos.y-animPos.size/2,width:animPos.size,height:animPos.size,pointerEvents:'none',zIndex:9998,opacity:0.95,transition:'none'}}
        />
      )}
      {/* Drag ghost */}
      {dragPos&&dragRef.current&&(
        <img src={pieceImg(dragRef.current.piece.type,dragRef.current.piece.color)} alt="drag"
          style={{position:'fixed',left:dragPos.x-CELL*0.44,top:dragPos.y-CELL*0.44,width:CELL*0.88,height:CELL*0.88,pointerEvents:'none',zIndex:9999,opacity:0.9}}
        />
      )}
      <div style={{textAlign:'center',marginTop:4,height:16}}>
        <span style={{fontSize:'0.7rem',color:inCheck?'#e84040':'var(--text2)',fontFamily:'var(--font-mono)',fontWeight:inCheck?600:400}}>
          {viewBoard?'':inCheck?'⚠ CHECK':isFlipped?'▼ black (you)':myColor==='white'?'▼ white (you)':''}
        </span>
      </div>
    </div>
  );
}
