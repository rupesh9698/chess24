import React, { useState } from 'react';

const C = { red:'#c84040', blue:'#3a78c8', yellow:'#c8a020', green:'#3a9850', white:'#d8d0c0', black:'#888' };

// ── Match card ────────────────────────────────────────────────────────────────
function MatchCard({ match, myName, isHost, tournamentCode, socket, roundDone }) {
  const p1 = match.p1?.name || 'TBD';
  const p2 = match.p2?.name || 'TBD';
  const winner = match.winner?.name;
  const isMyMatch = match.p1?.name === myName || match.p2?.name === myName;
  const ongoing = match.roomCode && !winner;

  return (
    <div style={{
      background: isMyMatch ? '#1a2010' : 'var(--bg3)',
      border: `1px solid ${isMyMatch ? '#4a7820' : winner ? '#3a5818' : 'var(--border)'}`,
      borderRadius: 8, padding: '10px 14px', minWidth: 180,
    }}>
      <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
        {[match.p1, match.p2].map((p, i) => (
          <div key={i} style={{
            display:'flex', alignItems:'center', gap:6,
            opacity: p ? 1 : 0.4,
            fontWeight: winner && p?.name === winner ? 600 : 400,
            color: winner && p?.name === winner ? '#9abe40' : p?.name === myName ? '#c8e080' : 'var(--text)',
            fontSize: '0.88rem',
          }}>
            {winner && p?.name === winner && <span style={{fontSize:'0.7rem'}}>🏆</span>}
            <span>{p?.name || 'TBD'}</span>
          </div>
        ))}
      </div>

      {winner && (
        <div style={{ marginTop:6, fontSize:'0.7rem', color:'#9abe40', fontFamily:'var(--font-mono)' }}>
          {winner} wins
        </div>
      )}
      {ongoing && (
        <div style={{ marginTop:6, display:'flex', gap:6, alignItems:'center' }}>
          <span style={{ fontSize:'0.7rem', color:'#c8a020', fontFamily:'var(--font-mono)' }}>● live</span>
          {!isMyMatch && (
            <button onClick={() => {
              socket.emit('join_room', { code: match.roomCode, name: myName, spectate: true });
            }} style={{
              fontSize:'0.68rem', padding:'2px 8px',
              background:'transparent', border:'1px solid var(--border2)',
              borderRadius:4, color:'var(--text3)', cursor:'pointer',
            }}>Watch</button>
          )}
        </div>
      )}
      {!ongoing && !winner && match.p1 && match.p2 && (
        <div style={{ marginTop:6, fontSize:'0.7rem', color:'var(--text3)', fontFamily:'var(--font-mono)' }}>upcoming</div>
      )}
      {isHost && match.roomCode && !winner && (
        <div style={{ marginTop:6 }}>
          {[match.p1, match.p2].filter(Boolean).map(p => (
            <button key={p.id} onClick={() => {
              if(window.confirm(`Eliminate ${p.name} and give win to opponent?`)) {
                socket.emit('tournament_eliminate_player', { code: tournamentCode, playerId: p.id });
              }
            }} style={{
              fontSize:'0.65rem', padding:'1px 6px', marginRight:4,
              background:'#2a1010', border:'1px solid #c84040',
              borderRadius:4, color:'#e88080', cursor:'pointer', display:'block', marginBottom:2,
            }}>✗ {p.name}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Bracket view ──────────────────────────────────────────────────────────────
function BracketView({ tournamentData, myName, isHost, socket }) {
  const { bracket, currentRound, status, tournamentWinner, code } = tournamentData;
  const roundNames = bracket.map((_, i) => {
    const last = bracket.length - 1;
    if (i === last) return 'Final';
    if (i === last - 1 && bracket.length > 2) return 'Semifinal';
    return 'Round ' + (i + 1);
  });

  return (
    <div style={{ overflowX:'auto', paddingBottom:8 }}>
      {status === 'complete' && tournamentWinner && (
        <div style={{
          textAlign:'center', padding:'16px', marginBottom:20,
          background:'#1a2800', border:'1px solid #6a9e28', borderRadius:10,
        }}>
          <div style={{ fontSize:'1.8rem', marginBottom:4 }}>🏆</div>
          <div style={{ color:'#9abe40', fontSize:'1.1rem', fontWeight:600 }}>
            {tournamentWinner.name} wins the tournament!
          </div>
        </div>
      )}
      <div style={{ display:'flex', gap:24, alignItems:'flex-start' }}>
        {bracket.map((round, rIdx) => (
          <div key={rIdx} style={{ display:'flex', flexDirection:'column', gap:12 }}>
            <div style={{
              color: rIdx === currentRound && status === 'playing' ? '#c8a020' : 'var(--text3)',
              fontSize:'0.7rem', fontFamily:'var(--font-mono)', letterSpacing:'0.1em',
              fontWeight: rIdx === currentRound ? 600 : 400, marginBottom:4,
            }}>
              {roundNames[rIdx].toUpperCase()}
              {rIdx === currentRound && status === 'playing' && ' ●'}
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
              {round.map((match, mIdx) => (
                <MatchCard
                  key={mIdx} match={match} myName={myName}
                  isHost={isHost} tournamentCode={code} socket={socket}
                  roundDone={rIdx < currentRound}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Waiting room ──────────────────────────────────────────────────────────────
function WaitingRoom({ tournamentData, myName, socket, onBack }) {
  const { code, players, maxPlayers, hostId, baseTime } = tournamentData;
  const isHost = players[0]?.id === hostId || players.find(p => p.name === myName)?.id === hostId;
  const canStart = players.length === 4 || players.length === 8;
  const minutes = Math.round(baseTime / 60);

  return (
    <div>
      {/* Tournament code */}
      <div style={{
        background:'var(--bg3)', border:'1px solid var(--border2)',
        borderRadius:8, padding:'12px 16px', marginBottom:16, textAlign:'center',
      }}>
        <div style={{ color:'var(--text3)', fontSize:'0.72rem', fontFamily:'var(--font-mono)', marginBottom:4 }}>
          TOURNAMENT CODE — share with other players
        </div>
        <div style={{ color:'var(--yellow)', fontSize:'1.8rem', fontFamily:'var(--font-mono)', fontWeight:600, letterSpacing:'0.12em' }}>
          {code}
        </div>
        <div style={{ color:'var(--text3)', fontSize:'0.72rem', marginTop:4 }}>
          {players.length}/{maxPlayers} players · {minutes} min per player
        </div>
      </div>

      {/* Player list */}
      <div style={{ marginBottom:16 }}>
        <div style={{ color:'var(--text3)', fontSize:'0.7rem', fontFamily:'var(--font-mono)', marginBottom:8, letterSpacing:'0.1em' }}>
          PLAYERS ({players.length}/{maxPlayers})
        </div>
        {players.map((p, i) => (
          <div key={i} style={{
            display:'flex', alignItems:'center', gap:8, padding:'8px 10px',
            background: p.name === myName ? '#1a2010' : 'var(--bg3)',
            border:'1px solid var(--border)', borderRadius:6, marginBottom:6,
          }}>
            <div style={{ width:24, height:24, borderRadius:'50%', background:'var(--bg4)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'0.75rem', color:'var(--text3)', fontFamily:'var(--font-mono)' }}>
              {i + 1}
            </div>
            <span style={{ color: p.name === myName ? '#9abe40' : 'var(--text)', fontSize:'0.9rem', flex:1 }}>
              {p.name}
            </span>
            {i === 0 && <span style={{ fontSize:'0.65rem', color:'var(--yellow)', fontFamily:'var(--font-mono)' }}>HOST</span>}
            {p.name === myName && <span style={{ fontSize:'0.65rem', color:'var(--text3)', fontFamily:'var(--font-mono)' }}>(you)</span>}
          </div>
        ))}
        {/* Empty slots */}
        {Array.from({ length: maxPlayers - players.length }).map((_, i) => (
          <div key={`empty-${i}`} style={{
            padding:'8px 10px', background:'var(--bg2)',
            border:'1px dashed var(--border)', borderRadius:6, marginBottom:6,
            color:'var(--text3)', fontSize:'0.82rem', fontStyle:'italic',
          }}>
            Waiting for player…
          </div>
        ))}
      </div>

      {/* Info */}
      {!canStart && (
        <div style={{ color:'var(--text3)', fontSize:'0.8rem', textAlign:'center', marginBottom:12, fontStyle:'italic' }}>
          Need {players.length < 4 ? 4 : 8} players to start.
          {players.length >= 4 && players.length < 8 && ` (${players.length} ready — can start with 4 or wait for 8)`}
        </div>
      )}

      {/* Host controls */}
      {isHost && (
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          {players.length >= 4 && (
            <button
              onClick={() => socket.emit('start_tournament', { code })}
              style={{
                padding:'13px', background:'#1e2e08', border:'1px solid #6a9e28',
                borderRadius:9, color:'#9abe40', fontSize:'1rem', fontWeight:600,
                cursor:'pointer', fontFamily:'var(--font-display)',
              }}
            >
              ▶ Start Tournament ({players.length} players)
            </button>
          )}
          <button onClick={onBack} style={{
            padding:'10px', background:'var(--bg3)', border:'1px solid var(--border)',
            borderRadius:8, color:'var(--text3)', cursor:'pointer', fontSize:'0.88rem',
          }}>
            ← Leave Tournament
          </button>
        </div>
      )}
      {!isHost && (
        <button onClick={onBack} style={{
          width:'100%', padding:'10px', background:'var(--bg3)',
          border:'1px solid var(--border)', borderRadius:8,
          color:'var(--text3)', cursor:'pointer', fontSize:'0.88rem',
        }}>
          ← Leave Tournament
        </button>
      )}
    </div>
  );
}

// ── Main TournamentPage ───────────────────────────────────────────────────────
export default function TournamentPage({ socket, tournamentCode, tournamentData, myName, error, clearError, onBack }) {
  const [view, setView] = useState('home'); // home | create | join
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [joinCode, setJoinCode] = useState('');
  const [timerBtn, setTimerBtn] = useState(600);
  const [customMin, setCustomMin] = useState(10);
  const baseTime = timerBtn === -1 ? customMin * 60 : timerBtn;

  // If we're in a tournament already
  if (tournamentData) {
    const isHost = tournamentData.players[0]?.name === myName;
    return (
      <div style={{
        minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center',
        background:'var(--bg)', padding:'24px 16px',
      }}>
        <div style={{ width:'100%', maxWidth: tournamentData.status === 'waiting' ? 480 : 800 }}>
          {/* Header */}
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:20 }}>
            <span style={{ fontSize:'1.4rem' }}>🏆</span>
            <div>
              <h2 style={{ color:'var(--text)', margin:0, fontSize:'1.2rem', fontWeight:600 }}>Tournament</h2>
              <div style={{ color:'var(--text3)', fontSize:'0.75rem', fontFamily:'var(--font-mono)' }}>
                {tournamentData.maxPlayers} players · {Math.round(tournamentData.baseTime/60)} min
              </div>
            </div>
          </div>

          {tournamentData.status === 'waiting' && (
            <WaitingRoom
              tournamentData={tournamentData} myName={myName}
              socket={socket} onBack={onBack}
            />
          )}

          {(tournamentData.status === 'playing' || tournamentData.status === 'complete') && (
            <>
              <BracketView
                tournamentData={tournamentData} myName={myName}
                isHost={isHost} socket={socket}
              />
              {tournamentData.status === 'complete' && (
                <button onClick={onBack} style={{
                  marginTop:16, width:'100%', padding:'12px',
                  background:'var(--bg3)', border:'1px solid var(--border)',
                  borderRadius:8, color:'var(--text3)', cursor:'pointer',
                }}>← Back to Home</button>
              )}
            </>
          )}

          {error && (
            <div style={{ marginTop:14, padding:'10px 14px', background:'#2a1010', border:'1px solid #c84040', borderRadius:8, color:'#e88080', fontSize:'0.88rem', display:'flex', justifyContent:'space-between' }}>
              {error}<button onClick={clearError} style={{ color:'#e88080' }}>×</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Not yet in a tournament — show create / join UI ───────────────────────
  return (
    <div style={{
      minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center',
      background:'var(--bg)', padding:'24px 16px',
    }}>
      <div style={{ width:'100%', maxWidth:480 }}>

        {/* Header */}
        <div style={{ textAlign:'center', marginBottom:28 }}>
          <div style={{ fontSize:'2.5rem', marginBottom:6 }}>🏆</div>
          <h1 style={{ fontSize:'2rem', fontWeight:600, color:'var(--text)', margin:0 }}>Tournament</h1>
          <p style={{ color:'var(--text3)', marginTop:6, fontSize:'0.9rem' }}>
            4 or 8 players, single elimination
          </p>
        </div>

        {view === 'home' && (
          <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
            <button onClick={() => setView('create')} style={{
              padding:'16px', background:'var(--bg3)', border:'1px solid var(--border2)',
              borderRadius:10, color:'var(--text)', fontSize:'1.05rem', cursor:'pointer',
            }}>
              ✦ Create Tournament
            </button>
            <button onClick={() => setView('join')} style={{
              padding:'16px', background:'var(--bg3)', border:'1px solid var(--border2)',
              borderRadius:10, color:'var(--text)', fontSize:'1.05rem', cursor:'pointer',
            }}>
              → Join Tournament
            </button>
            <button onClick={onBack} style={{
              padding:'12px', background:'transparent', border:'1px solid var(--border)',
              borderRadius:9, color:'var(--text3)', cursor:'pointer', fontSize:'0.9rem',
            }}>
              ← Back
            </button>
          </div>
        )}

        {view === 'create' && (
          <div>
            {/* Player count */}
            <p style={{ color:'var(--text2)', fontSize:'0.78rem', letterSpacing:'0.08em', textTransform:'uppercase', fontFamily:'var(--font-mono)', marginBottom:8 }}>
              Players
            </p>
            <div style={{ display:'flex', gap:8, marginBottom:18 }}>
              {[4, 8].map(n => (
                <button key={n} onClick={() => setMaxPlayers(n)} style={{
                  flex:1, padding:'11px',
                  background: maxPlayers === n ? '#1a2e08' : 'var(--bg3)',
                  border: `1px solid ${maxPlayers === n ? '#6a9e28' : 'var(--border)'}`,
                  borderRadius:8, color: maxPlayers === n ? '#9abe40' : 'var(--text2)',
                  fontSize:'0.95rem', cursor:'pointer',
                }}>
                  {n} Players
                </button>
              ))}
            </div>

            {/* Timer */}
            <p style={{ color:'var(--text2)', fontSize:'0.78rem', letterSpacing:'0.08em', textTransform:'uppercase', fontFamily:'var(--font-mono)', marginBottom:8 }}>
              Time per player
            </p>
            <div style={{ display:'flex', gap:8, marginBottom: timerBtn === -1 ? 12 : 18 }}>
              {[{l:'10 min',v:600},{l:'30 min',v:1800},{l:'Custom',v:-1}].map(t => (
                <button key={t.v} onClick={() => setTimerBtn(t.v)} style={{
                  flex:1, padding:'10px 0',
                  background: timerBtn === t.v ? '#1a2e08' : 'var(--bg3)',
                  border: `1px solid ${timerBtn === t.v ? '#6a9e28' : 'var(--border)'}`,
                  borderRadius:8, color: timerBtn === t.v ? '#9abe40' : 'var(--text2)',
                  fontSize:'0.9rem', cursor:'pointer',
                }}>{t.l}</button>
              ))}
            </div>
            {timerBtn === -1 && (
              <div style={{ marginBottom:18 }}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:5 }}>
                  <span style={{ color:'var(--text3)', fontSize:'0.8rem', fontFamily:'var(--font-mono)' }}>Custom</span>
                  <span style={{ color:'var(--yellow)', fontFamily:'var(--font-mono)', fontWeight:600 }}>{customMin} min</span>
                </div>
                <input type="range" min={1} max={60} value={customMin}
                  onChange={e => setCustomMin(Number(e.target.value))} style={{ width:'100%' }} />
              </div>
            )}

            <div style={{ display:'flex', gap:8 }}>
              <button
                onClick={() => socket.emit('create_tournament', { name: myName, maxPlayers, baseTime })}
                disabled={!myName}
                style={{
                  flex:1, padding:'13px', background:'#1e2e08', border:'1px solid #6a9e28',
                  borderRadius:9, color:'#9abe40', fontSize:'1rem', fontWeight:600,
                  cursor: myName ? 'pointer' : 'not-allowed', opacity: myName ? 1 : 0.5,
                  fontFamily:'var(--font-display)',
                }}
              >
                Create Tournament
              </button>
              <button onClick={() => setView('home')} style={{
                padding:'13px 18px', background:'var(--bg3)', border:'1px solid var(--border)',
                borderRadius:9, color:'var(--text3)', cursor:'pointer',
              }}>←</button>
            </div>
          </div>
        )}

        {view === 'join' && (
          <div>
            <label style={{ display:'block', color:'var(--text2)', fontSize:'0.78rem', marginBottom:7, letterSpacing:'0.08em', textTransform:'uppercase', fontFamily:'var(--font-mono)' }}>
              Tournament code
            </label>
            <input
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={e => e.key === 'Enter' && joinCode.length >= 4 && socket.emit('join_tournament', { code: joinCode, name: myName })}
              placeholder="e.g. TABC1"
              maxLength={6}
              style={{
                width:'100%', padding:'14px 16px', marginBottom:14,
                background:'var(--bg3)', border:'1px solid var(--border)',
                borderRadius:8, color:'var(--text)', fontSize:'1.4rem',
                letterSpacing:'0.22em', textAlign:'center', fontFamily:'var(--font-mono)', outline:'none',
              }}
            />
            <div style={{ display:'flex', gap:8 }}>
              <button
                onClick={() => socket.emit('join_tournament', { code: joinCode, name: myName })}
                disabled={!myName || joinCode.length < 4}
                style={{
                  flex:1, padding:'13px', background:'#0e1c28', border:'1px solid var(--blue)',
                  borderRadius:9, color:'var(--blue)', fontSize:'1rem', fontWeight:600,
                  cursor: (myName && joinCode.length >= 4) ? 'pointer' : 'not-allowed',
                  opacity: (myName && joinCode.length >= 4) ? 1 : 0.5,
                }}
              >
                Join Tournament
              </button>
              <button onClick={() => setView('home')} style={{
                padding:'13px 18px', background:'var(--bg3)', border:'1px solid var(--border)',
                borderRadius:9, color:'var(--text3)', cursor:'pointer',
              }}>←</button>
            </div>
          </div>
        )}

        {error && (
          <div style={{ marginTop:16, padding:'10px 14px', background:'#2a1010', border:'1px solid #c84040', borderRadius:8, color:'#e88080', fontSize:'0.88rem', display:'flex', justifyContent:'space-between' }}>
            {error}<button onClick={clearError} style={{ color:'#e88080' }}>×</button>
          </div>
        )}
      </div>
    </div>
  );
}
