import React from 'react';

/**
 * TournamentWaitPage
 * Shown to a player who has won their match and is waiting
 * for other matches in the same round to finish.
 *
 * Features:
 * - Shows their win status and round name
 * - Lists all currently live matches with "Spectate" buttons
 * - "Go to lobby" button to return to tournament bracket view
 * - When next round starts, App.js navigates them away automatically
 */
export default function TournamentWaitPage({ socket, waiting, myName, onGoToLobby, onSpectate }) {
  const { tournamentCode, liveMatches, roundName, winnerName } = waiting;

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg)',
      padding: '24px 16px',
    }}>
      <div style={{ width: '100%', maxWidth: 440 }}>

        {/* Winner badge */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: '3rem', marginBottom: 8 }}>🏆</div>
          <h2 style={{
            fontSize: '1.4rem', fontWeight: 600,
            color: '#9abe40', margin: 0,
          }}>
            You won!
          </h2>
          <p style={{
            color: 'var(--text3)', marginTop: 8,
            fontSize: '0.9rem', fontStyle: 'italic',
          }}>
            Waiting for other {roundName} matches to finish…
          </p>
        </div>

        {/* Live matches to spectate */}
        {liveMatches && liveMatches.length > 0 && (
          <div style={{
            background: 'var(--bg2)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '14px',
            marginBottom: 16,
          }}>
            <p style={{
              color: 'var(--text3)', fontSize: '0.7rem',
              fontFamily: 'var(--font-mono)', letterSpacing: '0.1em',
              marginBottom: 12,
            }}>
              LIVE MATCHES — watch while you wait
            </p>

            {liveMatches.map((m, i) => (
              <div key={i} style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                background: 'var(--bg3)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                marginBottom: 8,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{
                    width: 8, height: 8, borderRadius: '50%',
                    background: '#c84040',
                    animation: 'pulseDot 1.2s ease infinite',
                  }} />
                  <span style={{
                    color: 'var(--text)',
                    fontSize: '0.9rem',
                  }}>
                    {m.p1} <span style={{ color: 'var(--text3)' }}>vs</span> {m.p2}
                  </span>
                </div>
                <button
                  onClick={() => onSpectate(m.roomCode)}
                  style={{
                    padding: '5px 14px',
                    background: '#0e1c28',
                    border: '1px solid var(--blue)',
                    borderRadius: 6,
                    color: 'var(--blue)',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  Watch
                </button>
              </div>
            ))}
          </div>
        )}

        {/* No live matches */}
        {(!liveMatches || liveMatches.length === 0) && (
          <div style={{
            background: 'var(--bg2)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '20px',
            marginBottom: 16,
            textAlign: 'center',
          }}>
            <div style={{
              color: 'var(--text3)',
              fontSize: '0.88rem',
              fontStyle: 'italic',
            }}>
              No other matches currently live.
              <br />Your next match will start soon…
            </div>
          </div>
        )}

        {/* Tournament code reminder */}
        <div style={{
          background: 'var(--bg3)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '10px 14px',
          marginBottom: 16,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <span style={{ color: 'var(--text3)', fontSize: '0.76rem', fontFamily: 'var(--font-mono)' }}>
            Tournament
          </span>
          <span style={{ color: 'var(--yellow)', fontSize: '0.9rem', fontFamily: 'var(--font-mono)', fontWeight: 600, letterSpacing: '0.1em' }}>
            {tournamentCode}
          </span>
        </div>

        {/* Go to lobby */}
        <button
          onClick={onGoToLobby}
          style={{
            width: '100%',
            padding: '13px',
            background: 'var(--bg3)',
            border: '1px solid var(--border2)',
            borderRadius: 9,
            color: 'var(--text2)',
            fontSize: '0.95rem',
            cursor: 'pointer',
          }}
        >
          ← View bracket
        </button>

        <style>{`
          @keyframes pulseDot {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.3; }
          }
        `}</style>
      </div>
    </div>
  );
}
