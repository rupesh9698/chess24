import React, { useState } from 'react';

const CHX = { red:'#e84040',blue:'#4090e8',yellow:'#f0c030',green:'#40b840',white:'#d8d2c0',black:'#706050' };
const CBG = { red:'#2a0808',blue:'#081828',yellow:'#1e1600',green:'#081808',white:'#1c1a14',black:'#14120e' };
const AI_HEX = '#9060d0';

const SLOTS = [
  {slot:1,label:'Player 1'},{slot:2,label:'Player 2'},
  {slot:3,label:'Player 3'},{slot:4,label:'Player 4'},
];

const DIFFICULTIES = [
  { id:'beginner',     label:'Beginner',     sub:'Depth 1 · blunders'    },
  { id:'intermediate', label:'Intermediate', sub:'Depth 3 · decent'      },
  { id:'expert',       label:'Expert',       sub:'Depth 4 · strong'      },
];

function fmtTime(s) {
  if (!s && s !== 0) return '—';
  const m=Math.floor(s/60), sec=s%60;
  return `${m}:${String(sec).padStart(2,'0')}`;
}

export default function LobbyPage({ socket, gameState, roomCode, myColor, isSpectator }) {
  const [copied,      setCopied]  = useState(false);
  const [colorChoice, setColor]   = useState('random');
  const [aiDiff,      setAiDiff]  = useState('intermediate');

  const { players, spectators, hostId, mode, modeName, baseTime, playerCount } = gameState;
  const mySocketId  = socket?.id;
  const isHost      = players.some(p=>p.id===mySocketId&&p.id===hostId) || hostId===mySocketId;
  const maxP        = playerCount || 4;
  const humanP      = players.filter(p=>!p.isAI);
  const aiP         = players.filter(p=>p.isAI);
  const hasAI       = aiP.length > 0;
  const canStart    = players.length >= 2;
  const allFilled   = players.length >= maxP;
  const is2P        = mode === '2p';

  function copyCode(){ navigator.clipboard.writeText(roomCode).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),2000);}); }
  function startGame(){ socket.emit('start_game',{code:roomCode,colorChoice:is2P?colorChoice:undefined}); }
  function fillAI(){    socket.emit('fill_with_ai',{code:roomCode,difficulty:aiDiff}); }
  function removeAI(){  socket.emit('remove_ai',{code:roomCode}); }

  return (
    <div style={{ minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',background:'var(--bg)',backgroundImage:'radial-gradient(ellipse at 50% 0%, #1a1208 0%, transparent 55%)',padding:'24px 16px' }}>
      <div style={{ width:'100%',maxWidth:520 }}>

        <div style={{ textAlign:'center',marginBottom:22 }}>
          <div style={{ fontSize:32,marginBottom:4 }}>⏳</div>
          <h2 style={{ fontSize:'1.6rem',fontWeight:600,color:'var(--text)',margin:0 }}>Waiting Room</h2>
          <p style={{ color:'var(--text3)',marginTop:5,fontSize:'0.86rem' }}>
            {humanP.length}/{maxP} players{hasAI?` + ${aiP.length} AI`:''}
          </p>
        </div>

        {/* Mode + Timer */}
        <div style={{ display:'flex',gap:8,marginBottom:14 }}>
          <div style={{ flex:1,background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:8,padding:'9px 12px',textAlign:'center' }}>
            <div style={{ color:'var(--text3)',fontSize:'0.68rem',fontFamily:'var(--font-mono)',letterSpacing:'0.1em',marginBottom:2 }}>MODE</div>
            <div style={{ color:'var(--yellow)',fontWeight:600,fontSize:'0.88rem' }}>{modeName||'Chess'}</div>
          </div>
          {/* Hide timer in 2P-vs-AI (no time pressure) */}
          {!(is2P && hasAI && humanP.length <= 1) && (
            <div style={{ flex:1,background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:8,padding:'9px 12px',textAlign:'center' }}>
              <div style={{ color:'var(--text3)',fontSize:'0.68rem',fontFamily:'var(--font-mono)',letterSpacing:'0.1em',marginBottom:2 }}>TIME PER PLAYER</div>
              <div style={{ color:'var(--text)',fontWeight:600,fontSize:'0.88rem',fontFamily:'var(--font-mono)' }}>{baseTime?fmtTime(baseTime):'∞'}</div>
            </div>
          )}
        </div>

        {/* Room code */}
        <div style={{ background:'var(--bg3)',border:'1px solid var(--border2)',borderRadius:12,padding:'15px',marginBottom:14,textAlign:'center' }}>
          <p style={{ color:'var(--text2)',fontSize:'0.7rem',letterSpacing:'0.12em',textTransform:'uppercase',fontFamily:'var(--font-mono)',marginBottom:7 }}>Share this code</p>
          <div style={{ fontSize:'2.3rem',fontFamily:'var(--font-mono)',fontWeight:600,color:'var(--yellow)',letterSpacing:'0.25em',marginBottom:9 }}>{roomCode}</div>
          <button onClick={copyCode} style={{ padding:'6px 20px',background:copied?'#1a280e':'var(--bg4)',border:`1px solid ${copied?'var(--green)':'var(--border2)'}`,borderRadius:7,color:copied?'var(--green)':'var(--text2)',fontSize:'0.8rem',fontFamily:'var(--font-mono)',cursor:'pointer' }}>
            {copied?'✓ Copied!':'Copy Code'}
          </button>
        </div>

        {/* Player slots */}
        <div style={{ display:'flex',flexDirection:'column',gap:7,marginBottom:14 }}>
          {SLOTS.slice(0,maxP).map(({slot,label})=>{
            const pl  = players[slot-1];
            const col = pl?.color;
            const isMe      = pl?.id===mySocketId;
            const isThisHost= pl?.id===hostId;
            const hex = pl?.isAI ? AI_HEX : (CHX[col]||'#888');
            const bg  = pl?.isAI ? '#1a0e28' : (CBG[col]||'var(--bg2)');
            return (
              <div key={slot} style={{ display:'flex',alignItems:'center',gap:12,padding:'10px 13px',background:pl?bg:'var(--bg2)',border:`1px solid ${pl?(hex+'44'):'var(--border)'}`,borderRadius:8,transition:'all 0.3s' }}>
                <div style={{ width:30,height:30,borderRadius:'50%',flexShrink:0,background:pl?(hex+'22'):'var(--bg4)',border:`2px solid ${pl?hex:'var(--border)'}`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.95rem',color:pl?hex:'var(--text3)' }}>
                  {pl?.isAI?'🤖':pl?'♟':'?'}
                </div>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:6 }}>
                    <span style={{ color:pl?hex:'var(--text3)',fontWeight:pl?600:400,fontSize:'0.9rem',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>
                      {pl?pl.name:`Waiting for player ${slot}…`}
                    </span>
                    {isMe&&<span style={{ color:'var(--text3)',fontSize:'0.68rem' }}>(you)</span>}
                    {isThisHost&&!pl?.isAI&&<span style={{ color:'var(--yellow)',fontSize:'0.66rem',fontFamily:'var(--font-mono)' }}>HOST</span>}
                    {pl?.isAI&&<span style={{ color:AI_HEX,fontSize:'0.66rem',fontFamily:'var(--font-mono)',background:'#1a0e28',padding:'1px 6px',borderRadius:4,border:`1px solid ${AI_HEX}44` }}>AI·{pl.difficulty}</span>}
                  </div>
                  <div style={{ color:'var(--text3)',fontSize:'0.7rem',fontFamily:'var(--font-mono)',marginTop:1,textTransform:'capitalize' }}>{label}{col?` · ${col}`:''}</div>
                </div>
                {pl&&!pl.isAI&&<div style={{ width:7,height:7,borderRadius:'50%',background:'#3a9850',flexShrink:0 }}/>}
              </div>
            );
          })}
        </div>

        {/* Spectators */}
        {spectators?.length>0&&(
          <div style={{ padding:'8px 12px',background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:8,marginBottom:12 }}>
            <span style={{ color:'var(--text3)',fontSize:'0.72rem',fontFamily:'var(--font-mono)' }}>SPECTATORS: </span>
            {spectators.map(s=><span key={s.id} style={{ color:'var(--text2)',fontSize:'0.85rem',marginLeft:6 }}>👁 {s.name}</span>)}
          </div>
        )}

        {/* ── AI Controls — host only ──────────────────────────────────────── */}
        {isHost&&!isSpectator&&(
          <div style={{ marginBottom:14,background:'var(--bg2)',border:`1px solid ${AI_HEX}33`,borderRadius:10,padding:'12px' }}>
            <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10 }}>
              <span style={{ color:AI_HEX,fontSize:'0.78rem',fontWeight:600,fontFamily:'var(--font-mono)',letterSpacing:'0.06em' }}>🤖 AI PLAYERS</span>
              {hasAI&&<button onClick={removeAI} style={{ background:'transparent',border:'1px solid #4a2020',borderRadius:5,padding:'3px 10px',cursor:'pointer',fontSize:'0.7rem',color:'#c06060',fontFamily:'var(--font-mono)' }}>Remove AI</button>}
            </div>

            {/* Difficulty selector */}
            <div style={{ display:'flex',gap:7,marginBottom:10 }}>
              {DIFFICULTIES.map(d=>(
                <button key={d.id} onClick={()=>setAiDiff(d.id)} style={{
                  flex:1,padding:'8px 5px',
                  background:aiDiff===d.id?'#1e1030':'var(--bg3)',
                  border:`1px solid ${aiDiff===d.id?AI_HEX:'var(--border)'}`,
                  borderRadius:7,cursor:'pointer',textAlign:'center',transition:'all 0.15s',
                }}>
                  <div style={{ color:aiDiff===d.id?AI_HEX:'var(--text2)',fontSize:'0.78rem',fontWeight:600 }}>{d.label}</div>
                  <div style={{ color:'var(--text3)',fontSize:'0.62rem',fontFamily:'var(--font-mono)',marginTop:2 }}>{d.sub}</div>
                </button>
              ))}
            </div>

            {/* Fill button or status */}
            {!allFilled?(
              <button onClick={fillAI} style={{ width:'100%',padding:'10px',background:'#1e1030',border:`1px solid ${AI_HEX}`,borderRadius:8,color:AI_HEX,fontSize:'0.9rem',fontWeight:600,cursor:'pointer',fontFamily:'var(--font-display)' }}>
                🤖 Fill {maxP-players.length} Empty Slot{maxP-players.length!==1?'s':''} with AI
              </button>
            ):(
              <div style={{ textAlign:'center',color:'var(--text3)',fontSize:'0.78rem',fontFamily:'var(--font-mono)',padding:'6px' }}>
                All {maxP} slots filled {hasAI?`(${aiP.length} AI, ${humanP.length} human)`:'(all human)'}
              </div>
            )}
          </div>
        )}

        {/* Color picker for 2P (hide if AI fills opponent slot) */}
        {!isSpectator&&isHost&&is2P&&canStart&&!hasAI&&(
          <div style={{ marginBottom:14 }}>
            <p style={{ color:'var(--text2)',fontSize:'0.75rem',letterSpacing:'0.09em',textTransform:'uppercase',fontFamily:'var(--font-mono)',marginBottom:8 }}>Your color</p>
            <div style={{ display:'flex',gap:8 }}>
              {[{id:'white',icon:'♔',sub:'First move'},{id:'black',icon:'♚',sub:'Second move'},{id:'random',icon:'⚄',sub:'Random'}].map(opt=>(
                <button key={opt.id} onClick={()=>setColor(opt.id)} style={{ flex:1,padding:'10px 8px',background:colorChoice===opt.id?(opt.id==='white'?'#2a2820':opt.id==='black'?'#1a1612':'#1e1e08'):'var(--bg3)',border:`1px solid ${colorChoice===opt.id?(opt.id==='white'?'#c8c090':opt.id==='black'?'#6a5e50':'var(--yellow)'):'var(--border)'}`,borderRadius:8,cursor:'pointer',display:'flex',flexDirection:'column',alignItems:'center',gap:3 }}>
                  <span style={{ fontSize:'1.2rem' }}>{opt.icon}</span>
                  <span style={{ fontSize:'0.75rem',color:colorChoice===opt.id?'var(--text)':'var(--text2)' }}>{opt.id}</span>
                  <span style={{ fontSize:'0.65rem',color:'var(--text3)',fontFamily:'var(--font-mono)' }}>{opt.sub}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Start / wait */}
        {!isSpectator&&(
          isHost?(
            <button onClick={startGame} disabled={!canStart} style={{ width:'100%',padding:'13px',background:canStart?'#1e2e08':'var(--bg3)',border:`1px solid ${canStart?'#6a9e28':'var(--border)'}`,borderRadius:10,color:canStart?'#9abe40':'var(--text3)',fontSize:'1.02rem',fontWeight:600,fontFamily:'var(--font-display)',cursor:canStart?'pointer':'not-allowed' }}
              onMouseEnter={e=>canStart&&(e.currentTarget.style.background='#263808')}
              onMouseLeave={e=>canStart&&(e.currentTarget.style.background='#1e2e08')}
            >
              {canStart?`Start Game (${humanP.length} human${aiP.length?` + ${aiP.length} AI`:''})`:'Need 2+ players…'}
            </button>
          ):(
            <p style={{ textAlign:'center',color:'var(--text3)',fontSize:'0.88rem',fontStyle:'italic' }}>Waiting for the host to start…</p>
          )
        )}
        {isSpectator&&<p style={{ textAlign:'center',color:'var(--text3)',fontSize:'0.85rem',fontStyle:'italic' }}>You are spectating.</p>}
      </div>
    </div>
  );
}
