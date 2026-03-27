const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const cors    = require('cors');
const { computeAIMove } = require('./aiEngine');
const { getBestMove, uciToCoords } = require('./stockfish');

const app = express();
app.use(cors());
app.use(express.json());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin:'*', methods:['GET','POST'] } });

const rooms = {};
const tournaments = {};

// ── Dead zones ─────────────────────────────────────────────────────────────────
const DEAD = new Set();
for (let r=0;r<3;r++) for (let c=0;c<3;c++)   DEAD.add(`${r},${c}`);
for (let r=0;r<3;r++) for (let c=11;c<14;c++) DEAD.add(`${r},${c}`);
for (let r=11;r<14;r++) for (let c=0;c<3;c++) DEAD.add(`${r},${c}`);
for (let r=11;r<14;r++) for (let c=11;c<14;c++) DEAD.add(`${r},${c}`);
const inB14=(r,c)=>r>=0&&r<14&&c>=0&&c<14&&!DEAD.has(`${r},${c}`);
const inB8 =(r,c)=>r>=0&&r<8 &&c>=0&&c<8;
const mk   =(type,color)=>({type,color,moved:false});

// ── Board builders ─────────────────────────────────────────────────────────────
function create8x8(){
  const b=Array(8).fill(null).map(()=>Array(8).fill(null));
  const back=['R','N','B','Q','K','B','N','R'];
  for(let c=0;c<8;c++){b[7][c]=mk(back[c],'white');b[6][c]=mk('P','white');b[0][c]=mk(back[c],'black');b[1][c]=mk('P','black');}
  return b;
}
function create14x14(colors){
  const b=Array(14).fill(null).map(()=>Array(14).fill(null));
  const back=['R','N','B','Q','K','B','N','R'];
  if(colors.includes('red'))    for(let c=0;c<8;c++){b[13][c+3]=mk(back[c],'red');   b[12][c+3]=mk('P','red');}
  if(colors.includes('blue'))   for(let c=0;c<8;c++){b[0][c+3] =mk(back[c],'blue');  b[1][c+3] =mk('P','blue');}
  if(colors.includes('yellow')) for(let r=0;r<8;r++){b[r+3][13]=mk(back[r],'yellow');b[r+3][12]=mk('P','yellow');}
  if(colors.includes('green'))  for(let r=0;r<8;r++){b[r+3][0] =mk(back[r],'green'); b[r+3][1] =mk('P','green');}
  return b;
}

// ── Move validation ────────────────────────────────────────────────────────────
function getPawnDir(color){
  if(color==='white'||color==='red')  return [-1,0];
  if(color==='black'||color==='blue') return [1,0];
  if(color==='yellow') return [0,-1];
  return [0,1];
}
function isPawnStart(color,r,c){
  return (color==='white'&&r===6)||(color==='black'&&r===1)||
         (color==='red'&&r===12)||(color==='blue'&&r===1)||
         (color==='yellow'&&c===12)||(color==='green'&&c===1);
}
function rawMoves(board,r,c,elim,sz){
  const pc=board[r]?.[c]; if(!pc) return [];
  const{type,color}=pc; const moves=[];
  const inB=sz===8?inB8:inB14;
  const friendly=(tr,tc)=>board[tr]?.[tc]?.color===color;
  const enemy=(tr,tc)=>board[tr]?.[tc]&&board[tr][tc].color!==color&&!elim.includes(board[tr][tc].color);
  const slide=(dr,dc)=>{let nr=r+dr,nc=c+dc;while(inB(nr,nc)){if(board[nr]?.[nc]){if(enemy(nr,nc))moves.push([nr,nc]);break;}moves.push([nr,nc]);nr+=dr;nc+=dc;}};
  const jump=(dr,dc)=>{const nr=r+dr,nc=c+dc;if(inB(nr,nc)&&!friendly(nr,nc))moves.push([nr,nc]);};
  if(type==='P'){
    const[dr,dc]=getPawnDir(color);const nr=r+dr,nc=c+dc;
    if(inB(nr,nc)&&!board[nr]?.[nc]){moves.push([nr,nc]);if(isPawnStart(color,r,c)){const nr2=r+2*dr,nc2=c+2*dc;if(inB(nr2,nc2)&&!board[nr2]?.[nc2])moves.push([nr2,nc2]);}}
    const caps=(color==='white'||color==='black'||color==='red'||color==='blue')?[[dr,1],[dr,-1]]:[[1,dc],[-1,dc]];
    for(const[cr,cc]of caps){const tr=r+cr,tc=c+cc;if(inB(tr,tc)&&enemy(tr,tc))moves.push([tr,tc]);}
  }else if(type==='R'){slide(1,0);slide(-1,0);slide(0,1);slide(0,-1);}
  else if(type==='B'){slide(1,1);slide(1,-1);slide(-1,1);slide(-1,-1);}
  else if(type==='Q'){slide(1,0);slide(-1,0);slide(0,1);slide(0,-1);slide(1,1);slide(1,-1);slide(-1,1);slide(-1,-1);}
  else if(type==='K'){for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)jump(dr,dc);}
  else if(type==='N'){for(const[dr,dc]of[[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]])jump(dr,dc);}
  return moves;
}
function copyBoard(b){return b.map(row=>row.map(c=>c?{...c}:null));}
// ── FEN converter (for Stockfish WASM in 2P mode) ────────────────────────────
function boardToFen(board, currentTurn, moveHistory){
  var fen = '';
  for(var r=0;r<8;r++){
    var empty=0;
    for(var c=0;c<8;c++){
      var pc=board[r]&&board[r][c];
      if(!pc){empty++;continue;}
      if(empty>0){fen+=empty;empty=0;}
      var ch=pc.type;
      fen += pc.color==='white' ? ch : ch.toLowerCase();
    }
    if(empty>0) fen+=empty;
    if(r<7) fen+='/';
  }
  var turn = currentTurn==='white'?'w':'b';
  var castle='';
  var wK=board[7]&&board[7][4]; var bK=board[0]&&board[0][4];
  if(wK&&wK.type==='K'&&wK.color==='white'&&!wK.moved){
    if(board[7]&&board[7][7]&&board[7][7].type==='R'&&!board[7][7].moved) castle+='K';
    if(board[7]&&board[7][0]&&board[7][0].type==='R'&&!board[7][0].moved) castle+='Q';
  }
  if(bK&&bK.type==='K'&&bK.color==='black'&&!bK.moved){
    if(board[0]&&board[0][7]&&board[0][7].type==='R'&&!board[0][7].moved) castle+='k';
    if(board[0]&&board[0][0]&&board[0][0].type==='R'&&!board[0][0].moved) castle+='q';
  }
  if(!castle) castle='-';
  var ep='-';
  var last=moveHistory&&moveHistory[moveHistory.length-1];
  if(last&&last.piece==='P'){
    var fr2=last.from[0],fc2=last.from[1],tr2=last.to[0],tc2=last.to[1];
    if(Math.abs(tr2-fr2)===2){
      var epRow=fr2+(tr2-fr2)/2;
      ep=String.fromCharCode(97+tc2)+(8-epRow);
    }
  }
  var fullMove=Math.floor(((moveHistory&&moveHistory.length)||0)/2)+1;
  return fen+' '+turn+' '+castle+' '+ep+' 0 '+fullMove;
}

function isInCheck(board,color,elim,sz){
  let kr=-1,kc=-1;
  for(let r=0;r<sz;r++)for(let c=0;c<sz;c++)if(board[r]?.[c]?.type==='K'&&board[r][c].color===color){kr=r;kc=c;}
  if(kr===-1)return false;
  for(let r=0;r<sz;r++)for(let c=0;c<sz;c++){const p=board[r]?.[c];if(!p||p.color===color||elim.includes(p.color))continue;if(rawMoves(board,r,c,elim,sz).some(([mr,mc])=>mr===kr&&mc===kc))return true;}
  return false;
}
function getValidMoves(board,r,c,elim,sz){
  const pc=board[r]?.[c]; if(!pc) return [];
  const{type,color}=pc;
  const candidates=rawMoves(board,r,c,elim,sz);
  const legal=candidates.filter(([tr,tc])=>{const b2=copyBoard(board);b2[tr][tc]=b2[r][c];b2[r][c]=null;return !isInCheck(b2,color,elim,sz);});
  if(type==='K'&&!pc.moved&&sz===8&&!isInCheck(board,color,elim,sz)){
    const tryCastle=(rookCol,dir)=>{
      const rk=board[r]?.[rookCol];
      if(!rk||rk.type!=='R'||rk.color!==color||rk.moved)return;
      const lo=Math.min(c,rookCol)+1,hi=Math.max(c,rookCol)-1;
      for(let cc=lo;cc<=hi;cc++)if(board[r]?.[cc])return;
      for(let step=1;step<=2;step++){const b2=copyBoard(board);const pc2=c+dir*step;b2[r][pc2]=b2[r][c];b2[r][c]=null;if(isInCheck(b2,color,elim,sz))return;}
      legal.push([r,c+dir*2]);
    };
    tryCastle(7,1);tryCastle(0,-1);
  }
  return legal;
}
function hasAnyLegalMove(board,color,elim,sz){
  for(let r=0;r<sz;r++)for(let c=0;c<sz;c++)if(board[r]?.[c]?.color===color&&getValidMoves(board,r,c,elim,sz).length>0)return true;
  return false;
}

// ── Room helpers ───────────────────────────────────────────────────────────────
const MODE_PLAYERS = {'2p':2,'4p':4};
const MODE_COLORS  = {'2p':['white','black'],'4p':['red','blue','yellow','green']};
const MODE_NAMES   = {'2p':'Classic Chess','4p':'Four Kingdoms'};
const IDLE_WARN_SEC  = 60;  // show warning countdown after 60s idle
const IDLE_RESIGN_SEC= 120; // auto-resign after another 60s (total 2 min)

function genCode(){let c;do{c=Math.random().toString(36).substring(2,8).toUpperCase();}while(rooms[c]);return c;}

function roomState(room){
  return{
    code:room.code,mode:room.mode,modeName:MODE_NAMES[room.mode]||'Chess',
    baseTime:room.baseTime,playerTimers:room.playerTimers,
    players:room.players,spectators:room.spectators,
    board:room.board,started:room.started,eliminated:room.eliminated,
    currentTurn:room.currentTurn,chat:room.chat,
    moveHistory:room.moveHistory,winner:room.winner,
    playerCount:room.playerCount,boardSize:room.boardSize,hostId:room.hostId,
    aiDifficulty:room.aiDifficulty,
    has2PAI:!!room.has2PAI,
    idleWarning:room.idleWarning||null,
    tournamentCode:room.tournamentCode||null,
    isTournamentRoom:!!room.isTournamentRoom,
  };
}

// ── FIX 1: Timestamp-based timer ────────────────────────────────────────────────
// Instead of a 1-second interval that might clear before ticking,
// we record when the turn started and calculate actual elapsed time.
// One interval always runs, deducting real elapsed seconds from current player.
function startTurnTimer(room){
  clearInterval(room.timerInterval);
  clearTimeout(room.idleTimeout);
  room.turnStartMs = Date.now();    // when this turn started
  room.lastTickMs  = Date.now();    // last time we deducted a second
  room.idleWarning = null;
  room.idleSec     = 0;             // seconds since last move

  room.timerInterval = setInterval(()=>{
    if(!room.started||room.winner) return;
    const now = Date.now();
    const elapsed = Math.floor((now - room.lastTickMs) / 1000);
    if(elapsed < 1) return;
    room.lastTickMs += elapsed * 1000;

    const cur = room.currentTurn;
    if(!cur) return;

    // ── Deduct game clock (if this is a timed game) ──────────────────────────
    // Skip human-timer logic for AI turns — scheduleAIMove handles AI timing
    const isCurAI = room.players.find(p=>p.color===cur)?.isAI;
    // Skip clock in 2P vs AI games — both human and AI play without time pressure
    if(!isCurAI && room.baseTime > 0 && !room.has2PAI){
      room.playerTimers[cur] = Math.max(0, (room.playerTimers[cur]||0) - elapsed);
      io.to(room.code).emit('timer_tick',{playerTimers:room.playerTimers,currentTurn:cur});
      if(room.playerTimers[cur]<=0){
        clearInterval(room.timerInterval);
        clearTimeout(room.idleTimeout);
        const name=room.players.find(p=>p.color===cur)?.name;
        room.eliminated.push(cur);
        clearEliminatedPieces(room,cur);
        io.to(room.code).emit('player_eliminated',{color:cur,name,reason:'timeout'});
        io.to(room.code).emit('time_up',{color:cur,name});
        io.to(room.code).emit('sound',{sound:'king_die'});
        const alive=room.turnOrder.filter(c=>!room.eliminated.includes(c));
        if(alive.length===1){
          room.winner=alive[0];
          io.to(room.code).emit('game_over',{winner:alive[0],name:room.players.find(p=>p.color===alive[0])?.name});
          io.to(room.code).emit('game_update',roomState(room));
          notifyTournamentIfNeeded(room);
        } else { advanceTurn(room); }
        return;
      }
    }

    // ── Idle timer (skipped in 2P-vs-AI games — human takes as long as they want)
    const curPlayer = room.players.find(p=>p.color===cur);
    if(curPlayer&&!curPlayer.isAI&&!room.has2PAI){
      room.idleSec = (room.idleSec||0) + elapsed;
      if(room.idleSec >= IDLE_WARN_SEC && room.idleSec < IDLE_RESIGN_SEC){
        // Send warning countdown
        const secondsLeft = IDLE_RESIGN_SEC - room.idleSec;
        room.idleWarning = { color:cur, secondsLeft };
        io.to(room.code).emit('idle_warning',{ color:cur, secondsLeft });
        io.to(room.code).emit('game_update',roomState(room));
      } else if(room.idleSec >= IDLE_RESIGN_SEC){
        // Auto-resign for idle
        clearInterval(room.timerInterval);
        clearTimeout(room.idleTimeout);
        const name=curPlayer.name;
        room.eliminated.push(cur);
        clearEliminatedPieces(room,cur);
        room.idleWarning=null;
        io.to(room.code).emit('player_eliminated',{color:cur,name,reason:'idle'});
        io.to(room.code).emit('idle_resign',{color:cur,name});
        io.to(room.code).emit('sound',{sound:'king_die'});
        const alive=room.turnOrder.filter(c=>!room.eliminated.includes(c));
        if(alive.length===1){
          room.winner=alive[0];
          io.to(room.code).emit('game_over',{winner:alive[0],name:room.players.find(p=>p.color===alive[0])?.name});
          io.to(room.code).emit('game_update',roomState(room));
          notifyTournamentIfNeeded(room);
        } else { advanceTurn(room); }
        return;
      }
    }
  }, 500); // check every 500ms for accuracy
}

function advanceTurn(room){
  const active=room.turnOrder.filter(c=>!room.eliminated.includes(c));
  if(!active.length)return;
  room.currentTurn=active[(active.indexOf(room.currentTurn)+1)%active.length];
  const next=room.currentTurn;
  const inChk=isInCheck(room.board,next,room.eliminated,room.boardSize);
  const canMv=hasAnyLegalMove(room.board,next,room.eliminated,room.boardSize);
  if(!canMv){
    if(inChk){
      room.eliminated.push(next);
      clearEliminatedPieces(room,next);
      const name=room.players.find(p=>p.color===next)?.name;
      io.to(room.code).emit('player_eliminated',{color:next,name,reason:'checkmate'});
      io.to(room.code).emit('checkmate',{color:next,name});
      io.to(room.code).emit('sound',{sound:'king_die'});
      const alive=room.turnOrder.filter(c=>!room.eliminated.includes(c));
      if(alive.length===1){
        room.winner=alive[0]; clearInterval(room.timerInterval);
        io.to(room.code).emit('game_over',{winner:alive[0],name:room.players.find(p=>p.color===alive[0])?.name});
        io.to(room.code).emit('game_update',roomState(room));
        notifyTournamentIfNeeded(room);
        return;
      }
      room.currentTurn=alive[(alive.indexOf(next)+1)%alive.length]||alive[0];
    }else{
      if(active.length===2){
        room.winner='draw'; clearInterval(room.timerInterval);
        io.to(room.code).emit('game_draw',{message:'Stalemate — no legal moves'});
        io.to(room.code).emit('game_update',roomState(room));
        return;
      }
      room.eliminated.push(next);
      clearEliminatedPieces(room,next);
      io.to(room.code).emit('player_eliminated',{color:next,name:room.players.find(p=>p.color===next)?.name,reason:'stalemate'});
    }
  }
  if(inChk&&canMv){
    io.to(room.code).emit('check',{color:next,name:room.players.find(p=>p.color===next)?.name});
    io.to(room.code).emit('sound',{sound:'check'});
  }
  io.to(room.code).emit('game_update',roomState(room));
  startTurnTimer(room);
  scheduleAIMove(room);
}

// ── AI move scheduler ──────────────────────────────────────────────────────────
// ── Native Stockfish integration ──────────────────────────────────────────────
// Spawns Stockfish binary as a child process on the Oracle server.
// Full strength, full NNUE network, no API limits, no browser WASM.
// Falls back to minimax if Stockfish binary is missing or errors.
async function callStockfish(room, color, fen, difficulty){
  try {
    const uci = await getBestMove(fen, difficulty);
    // Verify game is still valid after async think time
    if(!room.started || room.winner || room.currentTurn !== color || !room.stockfishPending) return;
    room.stockfishPending = null;
    const { from, to, promotion } = uciToCoords(uci);
    applyAIMove(room, color, from, to, promotion);
  } catch(err) {
    console.warn('[stockfish] Error, falling back to minimax:', err.message);
    if(!room.started || room.winner || room.currentTurn !== color) return;
    room.stockfishPending = null;
    const currentPlayer = room.players.find(p => p.color === color);
    const move = computeAIMove(room.board, color, currentPlayer?.difficulty || 'intermediate', room.eliminated, room.boardSize, room.turnOrder);
    if(!move){ advanceTurn(room); return; }
    applyAIMove(room, color, move.from, move.to, null);
  }
}

// ── Shared move application (used by chess-api, stockfish_move, and fallback) ──
function applyAIMove(room, color, from, to, promotion){
  const [fr, fc] = from;
  const [tr, tc] = to;
  const currentPlayer = room.players.find(p => p.color === color);
  if(!currentPlayer) return;
  const piece    = room.board[fr] && room.board[fr][fc]; if(!piece) return;
  if(piece.color !== color) return;
  const captured = room.board[tr] && room.board[tr][tc];
  let castled = null;
  if(piece.type === 'K' && Math.abs(tc - fc) === 2 && fr === tr && room.boardSize === 8){
    const dir = tc > fc ? 1 : -1;
    const rookFromCol = dir > 0 ? 7 : 0;
    const rookToCol   = dir > 0 ? tc - 1 : tc + 1;
    const rk = room.board[fr] && room.board[fr][rookFromCol];
    if(rk && rk.type === 'R' && rk.color === piece.color){
      room.board[tr][rookToCol] = rk; room.board[fr][rookFromCol] = null; rk.moved = true;
    }
    castled = dir > 0 ? 'K' : 'Q';
  }
  room.board[tr][tc] = piece; room.board[fr][fc] = null; piece.moved = true;
  // Pawn promotion
  if(piece.type === 'P'){
    if((piece.color==='white'&&tr===0)||(piece.color==='black'&&tr===7)||
       (piece.color==='red'&&tr===0)||(piece.color==='blue'&&tr===13)||
       (piece.color==='yellow'&&tc===0)||(piece.color==='green'&&tc===13))
      piece.type = promotion || 'Q';
  }
  if(captured){
    if(captured.type === 'K') io.to(room.code).emit('sound', {sound:'king_die'});
    else if(captured.type !== 'P') io.to(room.code).emit('sound', {sound:'piece_die'});
  }
  room.moveHistory.push({
    player: currentPlayer.name, color, piece: piece.type,
    from: [fr, fc], to: [tr, tc],
    captured: captured ? captured.type : null,
    castled, isAI: true,
  });
  checkElimination(room);
  io.to(room.code).emit('ai_done', {color});
  if(!room.winner) advanceTurn(room);
  else io.to(room.code).emit('game_update', roomState(room));
}

function scheduleAIMove(room){
  if(!room.started||room.winner)return;
  const currentPlayer=room.players.find(p=>p.color===room.currentTurn);
  if(!currentPlayer?.isAI)return;
  io.to(room.code).emit('ai_thinking',{color:room.currentTurn});

  // 2P Classic Chess: use native Stockfish on Oracle server
  if(room.mode==='2p'){
    const fen=boardToFen(room.board,room.currentTurn,room.moveHistory);
    room._sfStartMs=Date.now();
    room.stockfishPending={color:room.currentTurn};
    callStockfish(room, currentPlayer.color, fen, currentPlayer.difficulty||'intermediate');
    return;
  }

  // 3P / 4P: use custom minimax (Stockfish only supports standard 8x8 chess)
  const delay=currentPlayer.difficulty==='beginner'?350:currentPlayer.difficulty==='expert'?700:550;
  const aiTurnStart=Date.now();
  setTimeout(()=>{
    if(!room.started||room.winner||room.currentTurn!==currentPlayer.color)return;
    const move=computeAIMove(room.board,currentPlayer.color,currentPlayer.difficulty||'intermediate',room.eliminated,room.boardSize,room.turnOrder);
    if(!move){advanceTurn(room);return;}
    const{from:[fr,fc],to:[tr,tc]}=move;
    const piece=room.board[fr]?.[fc]; if(!piece)return;
    const captured=room.board[tr]?.[tc];
    let castled=null;
    if(piece.type==='K'&&Math.abs(tc-fc)===2&&fr===tr&&room.boardSize===8){
      const dir=tc>fc?1:-1;
      const rookFromCol=dir>0?7:0,rookToCol=dir>0?tc-1:tc+1;
      const rk=room.board[fr]?.[rookFromCol];
      if(rk&&rk.type==='R'&&rk.color===piece.color){room.board[tr][rookToCol]=rk;room.board[fr][rookFromCol]=null;rk.moved=true;}
      castled=dir>0?'K':'Q';
    }
    room.board[tr][tc]=piece;room.board[fr][fc]=null;piece.moved=true;
    if(piece.type==='P'){
      if((piece.color==='white'&&tr===0)||(piece.color==='black'&&tr===7)||
         (piece.color==='red'&&tr===0)||(piece.color==='blue'&&tr===13)||
         (piece.color==='yellow'&&tc===0)||(piece.color==='green'&&tc===13))piece.type='Q';
    }
    if(captured){
      if(captured.type==='K')io.to(room.code).emit('sound',{sound:'king_die'});
      else if(captured.type!=='P')io.to(room.code).emit('sound',{sound:'piece_die'});
    }
    room.moveHistory.push({player:currentPlayer.name,color:currentPlayer.color,piece:piece.type,from:[fr,fc],to:[tr,tc],captured:captured?.type||null,castled,isAI:true});
    // Deduct actual wall-clock time from AI's timer (3P/4P only)
    if(room.mode!=='2p' && room.baseTime>0 && room.playerTimers[currentPlayer.color]!==null){
      const aiElapsed=Math.max(1,Math.round((Date.now()-aiTurnStart)/1000));
      room.playerTimers[currentPlayer.color]=Math.max(0,(room.playerTimers[currentPlayer.color]||0)-aiElapsed);
      io.to(room.code).emit('timer_tick',{playerTimers:room.playerTimers,currentTurn:currentPlayer.color});
      if(room.playerTimers[currentPlayer.color]<=0){
        room.eliminated.push(currentPlayer.color);
        io.to(room.code).emit('player_eliminated',{color:currentPlayer.color,name:currentPlayer.name,reason:'timeout'});
        io.to(room.code).emit('time_up',{color:currentPlayer.color,name:currentPlayer.name});
        io.to(room.code).emit('sound',{sound:'king_die'});
        const alive=room.turnOrder.filter(c=>!room.eliminated.includes(c));
        if(alive.length===1){room.winner=alive[0];clearInterval(room.timerInterval);io.to(room.code).emit('game_over',{winner:alive[0],name:room.players.find(p=>p.color===alive[0])?.name});io.to(room.code).emit('game_update',roomState(room));}
        else advanceTurn(room);
        return;
      }
    }
    checkElimination(room);
    io.to(room.code).emit('ai_done',{color:currentPlayer.color});
    if(!room.winner)advanceTurn(room);
    else io.to(room.code).emit('game_update',roomState(room));
  },delay);
}

// Remove all pieces of an eliminated color from the board.
// Per chess.com 4P rules: when a player is eliminated their pieces are cleared —
// no shadows remain, and those squares become fully playable for remaining players.
function clearEliminatedPieces(room, color){
  for(let r=0;r<room.boardSize;r++){
    for(let c=0;c<room.boardSize;c++){
      if(room.board[r]?.[c]?.color===color) room.board[r][c]=null;
    }
  }
}

function checkElimination(room){
  const kings=new Set();
  for(let r=0;r<room.boardSize;r++)for(let c=0;c<room.boardSize;c++)if(room.board[r]?.[c]?.type==='K')kings.add(room.board[r][c].color);
  for(const color of room.turnOrder){
    if(!room.eliminated.includes(color)&&!kings.has(color)){
      room.eliminated.push(color);
      clearEliminatedPieces(room,color);
      io.to(room.code).emit('player_eliminated',{color,name:room.players.find(p=>p.color===color)?.name,reason:'king captured'});
    }
  }
  const alive=room.turnOrder.filter(c=>!room.eliminated.includes(c));
  if(alive.length===1){room.winner=alive[0];clearInterval(room.timerInterval);io.to(room.code).emit('game_over',{winner:alive[0],name:room.players.find(p=>p.color===alive[0])?.name});notifyTournamentIfNeeded(room);}
}

function doStartGame(room,hostColorChoice){
  const count=room.playerCount;
  const colors=MODE_COLORS[room.mode];
  room.boardSize=count===2?8:14;
  if(count===2){
    let hw=hostColorChoice==='white'?true:hostColorChoice==='black'?false:Math.random()<0.5;
    room.players[0].color=hw?'white':'black';
    room.players[1].color=hw?'black':'white';
  }else{room.players.forEach((pl,i)=>{pl.color=colors[i];});}
  room.turnOrder=colors.slice(0,count);
  room.currentTurn=count===2?'white':colors[0];
  room.board=count===2?create8x8():create14x14(room.turnOrder);
  room.started=true;room.eliminated=[];room.winner=null;room.moveHistory=[];
  // 2P vs AI: disable both players' clocks — human thinks freely, AI uses Stockfish without rush
  room.has2PAI = (room.mode==='2p' && room.players.some(p=>p.isAI));
  room.playerTimers={};
  room.turnOrder.forEach(col=>{ room.playerTimers[col]=room.has2PAI ? 0 : room.baseTime; });
  room.idleSec=0;room.idleWarning=null;
  room.players.forEach(pl=>{if(!pl.isAI)io.to(pl.id).emit('color_assigned',{color:pl.color});});
  io.to(room.code).emit('game_started',roomState(room));
  startTurnTimer(room);
  scheduleAIMove(room);
}


// ── Tournament system ─────────────────────────────────────────────────────────
function genTournamentCode(){let c;do{c='T'+Math.random().toString(36).substring(2,6).toUpperCase();}while(tournaments[c]);return c;}

function tournamentState(t){
  return{code:t.code,hostId:t.hostId,maxPlayers:t.maxPlayers,baseTime:t.baseTime,
    players:t.players,bracket:t.bracket,currentRound:t.currentRound,
    status:t.status,tournamentWinner:t.tournamentWinner};
}

function getTournamentRoundName(t){
  const r=t.currentRound,last=t.bracket.length-1;
  if(r===last)return 'Final';
  if(r===last-1&&t.bracket.length>2)return 'Semifinal';
  return 'Round '+(r+1);
}

function startTournamentRound(t){
  const round=t.bracket[t.currentRound];
  if(t.currentRound>0){
    const prev=t.bracket[t.currentRound-1];
    let wi=0;
    for(const m of round){m.p1=prev[wi*2].winner;m.p2=prev[wi*2+1].winner;wi++;}
  }
  for(const match of round){
    if(!match.p1||!match.p2)continue;
    const code=genCode();
    rooms[code]={code,hostId:match.p1.id,mode:'2p',maxPlayers:2,baseTime:t.baseTime,
      players:[{id:match.p1.id,name:match.p1.name,color:'white',isSpectator:false},
               {id:match.p2.id,name:match.p2.name,color:'black',isSpectator:false}],
      spectators:[],board:null,started:false,eliminated:[],currentTurn:null,
      turnOrder:[],timerInterval:null,playerTimers:{},idleSec:0,idleWarning:null,idleTimeout:null,
      chat:[],moveHistory:[],winner:null,playerCount:2,boardSize:8,aiDifficulty:'intermediate',
      tournamentCode:t.code,isTournamentRoom:true,has2PAI:false};
    match.roomCode=code;
    const s1=io.sockets.sockets.get(match.p1.id);
    const s2=io.sockets.sockets.get(match.p2.id);
    if(s1)s1.join(code);
    if(s2)s2.join(code);
    // Notify players of match before starting (so roomCode is set client-side before game_started)
    if(s1)s1.emit('joined_room',{code,color:'white',isSpectator:false,name:match.p1.name});
    if(s2)s2.emit('joined_room',{code,color:'black',isSpectator:false,name:match.p2.name});
    if(s1)s1.emit('tournament_game_start',{roomCode:code,opponentName:match.p2.name,roundName:getTournamentRoundName(t)});
    if(s2)s2.emit('tournament_game_start',{roomCode:code,opponentName:match.p1.name,roundName:getTournamentRoundName(t)});
    doStartGame(rooms[code],null);
  }
  io.to(t.code).emit('tournament_update',tournamentState(t));
}

function checkTournamentRound(t){
  const round=t.bracket[t.currentRound];
  if(!round.every(m=>m.winner!==null))return;
  if(t.currentRound===t.bracket.length-1){
    t.status='complete';t.tournamentWinner=round[0].winner;
    io.to(t.code).emit('tournament_complete',{winner:t.tournamentWinner});
    io.to(t.code).emit('tournament_update',tournamentState(t));
  }else{
    t.currentRound++;
    io.to(t.code).emit('tournament_update',tournamentState(t));
    io.to(t.code).emit('tournament_round_advance',{roundName:getTournamentRoundName(t)});
    setTimeout(()=>startTournamentRound(t),4000);
  }
}

function notifyTournamentIfNeeded(room){
  if(!room.tournamentCode||!room.winner||room.winner==='draw')return;
  const t=tournaments[room.tournamentCode];if(!t)return;
  const round=t.bracket[t.currentRound];if(!round)return;
  const match=round.find(m=>m.roomCode===room.code);
  if(!match||match.winner)return;
  const wp=room.players.find(p=>p.color===room.winner);if(!wp)return;
  const lp=room.players.find(p=>p.color!==room.winner&&!p.isAI);
  match.winner={id:wp.id,name:wp.name,color:wp.color};

  // Build list of other live matches in this round (for winner to spectate)
  const liveMatches=round
    .filter(m=>m.roomCode&&m.roomCode!==room.code&&!m.winner)
    .map(m=>({roomCode:m.roomCode,p1:m.p1?.name,p2:m.p2?.name}));

  // ── Tell WINNER: go to tournament lobby, here are live matches to watch ────
  const ws=io.sockets.sockets.get(wp.id);
  if(ws){
    ws.emit('tournament_wait_lobby',{
      tournamentCode:t.code,
      liveMatches,
      roundName:getTournamentRoundName(t),
      winnerName:wp.name,
    });
  }

  // ── Tell LOSER: go to tournament lobby as spectator ────────────────────────
  if(lp){
    const ls=io.sockets.sockets.get(lp.id);
    if(ls) ls.emit('tournament_eliminated',{tournamentCode:t.code,winnerName:wp.name});
  }

  io.to(t.code).emit('tournament_update',tournamentState(t));
  checkTournamentRound(t);
}

// ── Socket events ──────────────────────────────────────────────────────────────
io.on('connection',socket=>{

  socket.on('create_room',({name,mode,baseTime})=>{
    const m=mode||'2p';
    const bt=typeof baseTime==='number'?baseTime:600;
    const c=genCode();
    rooms[c]={code:c,hostId:socket.id,mode:m,maxPlayers:MODE_PLAYERS[m]||2,baseTime:bt,
      players:[{id:socket.id,name,color:MODE_COLORS[m][0],isSpectator:false}],
      spectators:[],board:null,started:false,eliminated:[],currentTurn:null,
      turnOrder:[],timerInterval:null,playerTimers:{},idleSec:0,idleWarning:null,idleTimeout:null,
      chat:[],moveHistory:[],winner:null,playerCount:MODE_PLAYERS[m]||2,boardSize:m==='2p'?8:14,
      aiDifficulty:'intermediate',
    };
    socket.join(c);
    socket.emit('room_created',{code:c,color:MODE_CODES[m]||MODE_COLORS[m][0]});
    socket.emit('room_update',roomState(rooms[c]));
  });

  socket.on('join_room',({code:c,name,spectate})=>{
    const room=rooms[c?.toUpperCase()];
    if(!room)return socket.emit('error',{message:'Room not found.'});
    if(room.started&&!spectate){
      // FIX 2: Match by name (also match disconnected slots where id===null)
      const existing=room.players.find(p=>p.name===name&&!p.isAI&&p.id!==socket.id);
      if(existing){
        existing.id=socket.id;
        existing.disconnected=false;
        socket.join(room.code);
        socket.emit('joined_room',{code:room.code,color:existing.color,isSpectator:false,name:existing.name});
        socket.emit('color_assigned',{color:existing.color});
        io.to(room.code).emit('room_update',roomState(room));
        socket.emit('game_started',roomState(room));
        return;
      }
      return socket.emit('error',{message:'Game already started. Join as spectator?'});
    }
    if(spectate||room.players.filter(p=>!p.isAI).length>=room.maxPlayers){
      room.spectators.push({id:socket.id,name});
      socket.join(room.code);
      socket.emit('joined_room',{code:room.code,color:null,isSpectator:true,name});
    }else{
      const used=room.players.map(p=>p.color);
      const allColors=MODE_COLORS[room.mode]||['red','blue','yellow','green'];
      const color=allColors.find(col=>!used.includes(col));
      room.players.push({id:socket.id,name,color,isSpectator:false});
      socket.join(room.code);
      socket.emit('joined_room',{code:room.code,color,isSpectator:false,name});
    }
    io.to(room.code).emit('room_update',roomState(room));
  });

  socket.on('start_game',({code:c,colorChoice})=>{
    const room=rooms[c];
    if(!room||room.started)return;
    if(room.hostId!==socket.id)return socket.emit('error',{message:'Only the host can start.'});
    const humanCount=room.players.filter(p=>!p.isAI).length;
    if(humanCount<1)return socket.emit('error',{message:'Need at least 1 human player.'});
    if(room.players.length<2)return socket.emit('error',{message:'Need at least 2 players (use Fill with AI).'});
    room.playerCount=room.players.length;
    doStartGame(room,colorChoice);
  });

  socket.on('fill_with_ai',({code:c,difficulty})=>{
    const room=rooms[c];
    if(!room||room.started)return;
    if(room.hostId!==socket.id)return socket.emit('error',{message:'Only the host can do this.'});
    const allColors=MODE_COLORS[room.mode]||[];
    const diff=difficulty||'intermediate';
    room.aiDifficulty=diff;
    const usedColors=room.players.map(p=>p.color);
    allColors.forEach(color=>{
      if(!usedColors.includes(color))
        room.players.push({id:null,name:`AI (${diff})`,color,isAI:true,difficulty:diff,isSpectator:false});
    });
    io.to(room.code).emit('room_update',roomState(room));
  });

  socket.on('remove_ai',({code:c})=>{
    const room=rooms[c];
    if(!room||room.started)return;
    if(room.hostId!==socket.id)return;
    room.players=room.players.filter(p=>!p.isAI);
    io.to(room.code).emit('room_update',roomState(room));
  });

  socket.on('move_piece',({code:c,from,to})=>{
    const room=rooms[c];
    if(!room||!room.started||room.winner)return;
    const player=room.players.find(p=>p.id===socket.id);
    if(!player||player.color!==room.currentTurn)return;
    const[fr,fc]=from;const[tr,tc]=to;
    const piece=room.board[fr]?.[fc];
    if(!piece||piece.color!==player.color)return;
    if(!getValidMoves(room.board,fr,fc,room.eliminated,room.boardSize).some(([mr,mc])=>mr===tr&&mc===tc))return;
    if(room.drawOffer){room.drawOffer=null;io.to(room.code).emit('draw_cancelled',{reason:'Move made'});}
    // Reset idle counter on move
    room.idleSec=0; room.idleWarning=null;
    const captured=room.board[tr]?.[tc];
    let castled=null;
    if(piece.type==='K'&&Math.abs(tc-fc)===2&&fr===tr&&room.boardSize===8){
      const dir=tc>fc?1:-1;
      const rookFromCol=dir>0?7:0,rookToCol=dir>0?tc-1:tc+1;
      const rk=room.board[fr]?.[rookFromCol];
      if(rk&&rk.type==='R'&&rk.color===piece.color){room.board[tr][rookToCol]=rk;room.board[fr][rookFromCol]=null;rk.moved=true;}
      castled=dir>0?'K':'Q';
    }
    room.board[tr][tc]=piece;room.board[fr][fc]=null;piece.moved=true;
    if(piece.type==='P'){
      if((piece.color==='white'&&tr===0)||(piece.color==='black'&&tr===7)||
         (piece.color==='red'&&tr===0)||(piece.color==='blue'&&tr===13)||
         (piece.color==='yellow'&&tc===0)||(piece.color==='green'&&tc===13))piece.type='Q';
    }
    if(captured){
      if(captured.type==='K')io.to(room.code).emit('sound',{sound:'king_die'});
      else if(captured.type!=='P')io.to(room.code).emit('sound',{sound:'piece_die'});
    }
    room.moveHistory.push({player:player.name,color:player.color,piece:piece.type,from:[fr,fc],to:[tr,tc],captured:captured?.type||null,castled});
    checkElimination(room);
    if(!room.winner)advanceTurn(room);
    else io.to(room.code).emit('game_update',roomState(room));
  });

  socket.on('stockfish_move',({code:c,from,to,promotion})=>{
    const room=rooms[c];
    if(!room||!room.started||room.winner||!room.stockfishPending)return;
    const color=room.stockfishPending.color;
    room.stockfishPending=null;
    if(room.currentTurn!==color)return;
    const currentPlayer=room.players.find(p=>p.color===color);
    if(!currentPlayer||!currentPlayer.isAI)return;
    const[fr,fc]=from,[tr,tc]=to;
    const piece=room.board[fr]&&room.board[fr][fc]; if(!piece)return;
    if(piece.color!==color)return;
    const captured=room.board[tr]&&room.board[tr][tc];
    let castled=null;
    if(piece.type==='K'&&Math.abs(tc-fc)===2&&fr===tr){
      const dir=tc>fc?1:-1;
      const rookFromCol=dir>0?7:0,rookToCol=dir>0?tc-1:tc+1;
      const rk=room.board[fr]&&room.board[fr][rookFromCol];
      if(rk&&rk.type==='R'&&rk.color===piece.color){room.board[tr][rookToCol]=rk;room.board[fr][rookFromCol]=null;rk.moved=true;}
      castled=dir>0?'K':'Q';
    }
    room.board[tr][tc]=piece;room.board[fr][fc]=null;piece.moved=true;
    if(piece.type==='P'){
      if((piece.color==='white'&&tr===0)||(piece.color==='black'&&tr===7))
        piece.type=(promotion||'Q').toUpperCase();
    }
    if(captured){
      if(captured.type==='K')io.to(room.code).emit('sound',{sound:'king_die'});
      else if(captured.type!=='P')io.to(room.code).emit('sound',{sound:'piece_die'});
    }
    room.moveHistory.push({player:currentPlayer.name,color,piece:piece.type,from:[fr,fc],to:[tr,tc],captured:captured&&captured.type||null,castled,isAI:true});
    // Only deduct time in 3P/4P — in 2P, AI (Stockfish) has unlimited time
    if(room.mode!=='2p' && room.baseTime>0 && room.playerTimers[color]!==null){
      const elapsed=Math.max(1,Math.round((Date.now()-(room._sfStartMs||Date.now()))/1000));
      room.playerTimers[color]=Math.max(0,(room.playerTimers[color]||0)-elapsed);
      io.to(room.code).emit('timer_tick',{playerTimers:room.playerTimers,currentTurn:color});
      if(room.playerTimers[color]<=0){
        room.eliminated.push(color);
        io.to(room.code).emit('player_eliminated',{color,name:currentPlayer.name,reason:'timeout'});
        io.to(room.code).emit('time_up',{color,name:currentPlayer.name});
        io.to(room.code).emit('sound',{sound:'king_die'});
        const alive2=room.turnOrder.filter(c2=>!room.eliminated.includes(c2));
        if(alive2.length===1){room.winner=alive2[0];clearInterval(room.timerInterval);io.to(room.code).emit('game_over',{winner:alive2[0],name:room.players.find(p=>p.color===alive2[0])&&room.players.find(p=>p.color===alive2[0]).name});io.to(room.code).emit('game_update',roomState(room));notifyTournamentIfNeeded(room);}
        else advanceTurn(room);
        return;
      }
    }
    checkElimination(room);
    io.to(room.code).emit('ai_done',{color});
    if(!room.winner)advanceTurn(room);
    else io.to(room.code).emit('game_update',roomState(room));
  });

  // Legacy fallback — no longer triggered from client but kept for safety
  socket.on('stockfish_fallback',({code:c})=>{
    const room=rooms[c];
    if(!room||!room.started||room.winner||!room.stockfishPending) return;
    const color=room.stockfishPending.color;
    if(room.currentTurn!==color) return;
    const currentPlayer=room.players.find(p=>p.color===color);
    if(!currentPlayer||!currentPlayer.isAI) return;
    room.stockfishPending=null;
    const move=computeAIMove(room.board,color,currentPlayer.difficulty||'intermediate',room.eliminated,room.boardSize,room.turnOrder);
    if(!move){advanceTurn(room);return;}
    applyAIMove(room, color, move.from, move.to, null);
  });

  socket.on('resign',({code:c})=>{
    const room=rooms[c];
    if(!room||!room.started||room.winner)return;
    const player=room.players.find(p=>p.id===socket.id);
    if(!player||room.eliminated.includes(player.color))return;
    room.eliminated.push(player.color);
    clearEliminatedPieces(room,player.color);
    io.to(room.code).emit('player_eliminated',{color:player.color,name:player.name,reason:'resigned'});
    const alive=room.turnOrder.filter(c=>!room.eliminated.includes(c));
    if(alive.length===1){
      room.winner=alive[0];clearInterval(room.timerInterval);
      io.to(room.code).emit('game_over',{winner:alive[0],name:room.players.find(p=>p.color===alive[0])?.name});
      notifyTournamentIfNeeded(room);
    }else{
      if(room.currentTurn===player.color)advanceTurn(room);
      else io.to(room.code).emit('game_update',roomState(room));
    }
  });

  socket.on('offer_draw',({code:c})=>{
    const room=rooms[c];
    if(!room||!room.started||room.winner||room.drawOffer)return;
    const player=room.players.find(p=>p.id===socket.id);
    if(!player||room.eliminated.includes(player.color))return;
    const active=room.turnOrder.filter(col=>!room.eliminated.includes(col));
    // AI players auto-accept draw immediately
    const aiColors=active.filter(col=>room.players.find(p=>p.color===col&&p.isAI));
    const acceptedBy=[player.color,...aiColors];
    room.drawOffer={offeredBy:player.color,acceptedBy};
    // Check if all active players (including AI auto-accepts) have accepted
    if(acceptedBy.length>=active.length){
      clearInterval(room.timerInterval);room.winner='draw';room.drawOffer=null;
      io.to(room.code).emit('game_draw',{message:'Draw accepted'});
      io.to(room.code).emit('game_update',roomState(room));
      return;
    }
    const pendingFrom=active.filter(col=>!acceptedBy.includes(col));
    io.to(room.code).emit('draw_offered',{by:player.color,byName:player.name,pendingFrom});
  });

  socket.on('accept_draw',({code:c})=>{
    const room=rooms[c];if(!room||!room.drawOffer)return;
    const player=room.players.find(p=>p.id===socket.id);if(!player)return;
    if(!room.drawOffer.acceptedBy.includes(player.color))room.drawOffer.acceptedBy.push(player.color);
    const active=room.turnOrder.filter(col=>!room.eliminated.includes(col));
    // AI players also auto-accept when a human accepts
    active.filter(col=>room.players.find(p=>p.color===col&&p.isAI))
          .forEach(col=>{if(!room.drawOffer.acceptedBy.includes(col))room.drawOffer.acceptedBy.push(col);});
    if(room.drawOffer.acceptedBy.length>=active.length){
      clearInterval(room.timerInterval);room.winner='draw';room.drawOffer=null;
      io.to(room.code).emit('game_draw',{message:'Draw by mutual agreement'});
      io.to(room.code).emit('game_update',roomState(room));
    }else{
      io.to(room.code).emit('draw_offer_update',{acceptedBy:room.drawOffer.acceptedBy,pendingFrom:active.filter(col=>!room.drawOffer.acceptedBy.includes(col))});
    }
  });

  socket.on('decline_draw',({code:c})=>{
    const room=rooms[c];if(!room||!room.drawOffer)return;
    const player=room.players.find(p=>p.id===socket.id);if(!player)return;
    room.drawOffer=null;
    io.to(room.code).emit('draw_cancelled',{reason:`${player.name} declined`});
  });

  socket.on('chat_message',({code:c,message})=>{
    const room=rooms[c];if(!room)return;
    const player=[...room.players,...room.spectators].find(p=>p.id===socket.id);if(!player)return;
    const msg={id:Date.now(),name:player.name,color:player.color||'gray',message:message.slice(0,200),time:new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})};
    room.chat.push(msg);if(room.chat.length>100)room.chat.shift();
    io.to(room.code).emit('chat_update',{messages:room.chat});
  });

  socket.on('rematch',({code:c})=>{
    const room=rooms[c];if(!room)return;
    clearInterval(room.timerInterval);clearTimeout(room.idleTimeout);room.moveHistory=[];
    room.chat.push({id:Date.now(),name:'System',color:'gray',message:'Rematch!',time:''});
    room.playerCount=room.players.length;
    doStartGame(room,'random');
  });


  // ── Tournament socket events ─────────────────────────────────────────────────
  socket.on('create_tournament',({name,maxPlayers,baseTime})=>{
    if(!name)return;
    const mp=[4,8].includes(maxPlayers)?maxPlayers:4;
    const bt=typeof baseTime==='number'?baseTime:600;
    const code=genTournamentCode();
    tournaments[code]={code,hostId:socket.id,maxPlayers:mp,baseTime:bt,
      players:[{id:socket.id,name}],bracket:[],currentRound:0,status:'waiting',tournamentWinner:null};
    socket.join(code);
    socket.emit('tournament_created',{code});
    io.to(code).emit('tournament_update',tournamentState(tournaments[code]));
  });

  socket.on('join_tournament',({code:c,name})=>{
    const t=tournaments[c?.toUpperCase()];
    if(!t)return socket.emit('error',{message:'Tournament not found.'});
    if(t.status!=='waiting')return socket.emit('error',{message:'Tournament already started.'});
    if(t.players.length>=t.maxPlayers)return socket.emit('error',{message:'Tournament is full ('+t.maxPlayers+' players max).'});
    if(t.players.find(p=>p.name===name))return socket.emit('error',{message:'Name already taken in this tournament.'});
    t.players.push({id:socket.id,name});
    socket.join(t.code);
    socket.emit('joined_tournament',{code:t.code});
    io.to(t.code).emit('tournament_update',tournamentState(t));
  });

  socket.on('start_tournament',({code:c})=>{
    const t=tournaments[c];if(!t)return;
    if(t.hostId!==socket.id)return socket.emit('error',{message:'Only host can start.'});
    const n=t.players.length;
    if(n<4)return socket.emit('error',{message:'Need at least 4 players to start.'});
    if(n!==4&&n!==8)return socket.emit('error',{message:'Need exactly 4 or 8 players (currently '+n+').'});
    t.status='playing';
    const sh=[...t.players].sort(()=>Math.random()-0.5);
    if(n===4){
      t.bracket=[
        [{matchId:0,roomCode:null,p1:sh[0],p2:sh[1],winner:null},{matchId:1,roomCode:null,p1:sh[2],p2:sh[3],winner:null}],
        [{matchId:2,roomCode:null,p1:null,p2:null,winner:null}]
      ];
    }else{
      t.bracket=[
        [{matchId:0,roomCode:null,p1:sh[0],p2:sh[1],winner:null},{matchId:1,roomCode:null,p1:sh[2],p2:sh[3],winner:null},
         {matchId:2,roomCode:null,p1:sh[4],p2:sh[5],winner:null},{matchId:3,roomCode:null,p1:sh[6],p2:sh[7],winner:null}],
        [{matchId:4,roomCode:null,p1:null,p2:null,winner:null},{matchId:5,roomCode:null,p1:null,p2:null,winner:null}],
        [{matchId:6,roomCode:null,p1:null,p2:null,winner:null}]
      ];
    }
    startTournamentRound(t);
  });

  socket.on('tournament_eliminate_player',({code:c,playerId})=>{
    const t=tournaments[c];if(!t||t.hostId!==socket.id)return;
    const round=t.bracket[t.currentRound];if(!round)return;
    const match=round.find(m=>m.p1?.id===playerId||m.p2?.id===playerId);
    if(!match||match.winner)return;
    const winner=match.p1?.id===playerId?match.p2:match.p1;if(!winner)return;
    match.winner={id:winner.id,name:winner.name,color:winner.color||'white'};
    if(match.roomCode&&rooms[match.roomCode]){
      const room=rooms[match.roomCode];
      if(!room.winner){
        room.winner=winner.color||'white';clearInterval(room.timerInterval);
        io.to(match.roomCode).emit('game_over',{winner:room.winner,name:winner.name});
        io.to(match.roomCode).emit('game_update',roomState(room));
      }
    }
    io.to(t.code).emit('tournament_update',tournamentState(t));
    checkTournamentRound(t);
  });

  socket.on('disconnect',()=>{
    for(const c in rooms){
      const room=rooms[c];
      const idx=room.players.findIndex(p=>p.id===socket.id);
      if(idx!==-1){
        const pl=room.players[idx];
        if(room.started){
          // FIX 2: Keep slot, mark disconnected — id set to null for rejoin detection
          pl.id=null;pl.disconnected=true;
          room.chat.push({id:Date.now(),name:'System',color:'gray',message:`${pl.name} disconnected — can rejoin.`,time:''});
          io.to(c).emit('room_update',roomState(room));
          io.to(c).emit('chat_update',{messages:room.chat});
        }else{
          room.chat.push({id:Date.now(),name:'System',color:'gray',message:`${pl.name} left.`,time:''});
          room.players.splice(idx,1);
          const anyLeft=room.players.filter(p=>!p.isAI).length>0||room.spectators.length>0;
          if(!anyLeft){clearInterval(room.timerInterval);clearTimeout(room.idleTimeout);delete rooms[c];}
          else{
            if(room.hostId===socket.id&&room.players.length>0)room.hostId=room.players.find(p=>!p.isAI)?.id||room.players[0].id;
            io.to(c).emit('room_update',roomState(room));
            io.to(c).emit('chat_update',{messages:room.chat});
          }
        }
      }
      const si=room.spectators?.findIndex(p=>p.id===socket.id);
      if(si!==-1){room.spectators.splice(si,1);io.to(c).emit('room_update',roomState(room));}
    }
  });
});

// Fix typo in create_room
const MODE_CODES={'2p':'white','4p':'red'};

const PORT=process.env.PORT||3001;
server.listen(PORT,()=>console.log(`Server on http://localhost:${PORT}`));
