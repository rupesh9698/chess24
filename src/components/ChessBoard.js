import React, { useState, useEffect, useCallback } from 'react';

const PIECE_UNICODE = {
  K: { red: '♔', blue: '♔', yellow: '♔', green: '♔' },
  Q: { red: '♕', blue: '♕', yellow: '♕', green: '♕' },
  R: { red: '♖', blue: '♖', yellow: '♖', green: '♖' },
  B: { red: '♗', blue: '♗', yellow: '♗', green: '♗' },
  N: { red: '♘', blue: '♘', yellow: '♘', green: '♘' },
  P: { red: '♙', blue: '♙', yellow: '♙', green: '♙' },
};

const COLOR_HEX = { red: '#c84040', blue: '#3a78c8', yellow: '#c8a020', green: '#3a9850' };

const DEAD_ZONES = new Set();
for (let r = 0; r < 3; r++)
  for (let c = 0; c < 3; c++) DEAD_ZONES.add(`${r},${c}`);
for (let r = 0; r < 3; r++)
  for (let c = 11; c < 14; c++) DEAD_ZONES.add(`${r},${c}`);
for (let r = 11; r < 14; r++)
  for (let c = 0; c < 3; c++) DEAD_ZONES.add(`${r},${c}`);
for (let r = 11; r < 14; r++)
  for (let c = 11; c < 14; c++) DEAD_ZONES.add(`${r},${c}`);

export default function ChessBoard({ board, socket, roomCode, myColor, isSpectator, currentTurn, eliminated }) {
  const [selected, setSelected] = useState(null);
  const [validMoves, setValidMoves] = useState([]);
  const [lastMove, setLastMove] = useState(null);

  const canPlay = !isSpectator && myColor === currentTurn;

  const handleSquareClick = useCallback((r, c) => {
    if (!canPlay) return;
    const piece = board[r][c];
    const isDead = DEAD_ZONES.has(`${r},${c}`);
    if (isDead) return;

    if (selected) {
      const [sr, sc] = selected;
      const isValidTarget = validMoves.some(([mr, mc]) => mr === r && mc === c);

      if (isValidTarget) {
        socket.emit('move_piece', { code: roomCode, from: [sr, sc], to: [r, c] });
        setLastMove({ from: [sr, sc], to: [r, c] });
        setSelected(null);
        setValidMoves([]);
      } else if (piece && piece.color === myColor) {
        setSelected([r, c]);
        socket.emit('get_valid_moves', { code: roomCode, row: r, col: c });
      } else {
        setSelected(null);
        setValidMoves([]);
      }
    } else {
      if (piece && piece.color === myColor) {
        setSelected([r, c]);
        socket.emit('get_valid_moves', { code: roomCode, row: r, col: c });
      }
    }
  }, [canPlay, selected, validMoves, board, myColor, roomCode, socket]);

  useEffect(() => {
    if (!socket) return;
    const handler = ({ moves }) => setValidMoves(moves);
    socket.on('valid_moves', handler);
    return () => socket.off('valid_moves', handler);
  }, [socket]);

  // Clear selection when turn changes
  useEffect(() => {
    setSelected(null);
    setValidMoves([]);
  }, [currentTurn]);

  const CELL = 38; // px per cell
  const BOARD = CELL * 14;

  return (
    <div style={{ position: 'relative', userSelect: 'none' }}>
      {/* Column labels */}
      <div style={{ display: 'flex', marginLeft: CELL * 3, marginBottom: 2 }}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} style={{ width: CELL, textAlign: 'center', fontSize: '0.65rem', color: 'var(--text3)', fontFamily: 'var(--font-mono)' }}>
            {String.fromCharCode(65 + i)}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex' }}>
        {/* Row labels */}
        <div style={{ display: 'flex', flexDirection: 'column', marginRight: 2 }}>
          {Array.from({ length: 14 }, (_, i) => (
            <div key={i} style={{ height: CELL, display: 'flex', alignItems: 'center', fontSize: '0.65rem', color: 'var(--text3)', fontFamily: 'var(--font-mono)', paddingRight: 4, minWidth: 16 }}>
              {14 - i}
            </div>
          ))}
        </div>

        {/* Board */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(14, ${CELL}px)`,
          gridTemplateRows: `repeat(14, ${CELL}px)`,
          border: '2px solid var(--border2)',
          borderRadius: 4,
          overflow: 'hidden',
          boxShadow: '0 8px 48px #000a',
        }}>
          {Array.from({ length: 14 }, (_, r) =>
            Array.from({ length: 14 }, (_, c) => {
              const isDead = DEAD_ZONES.has(`${r},${c}`);
              const piece = board?.[r]?.[c];
              const isSelected = selected && selected[0] === r && selected[1] === c;
              const isValidMove = validMoves.some(([mr, mc]) => mr === r && mc === c);
              const isLastFrom = lastMove?.from[0] === r && lastMove?.from[1] === c;
              const isLastTo = lastMove?.to[0] === r && lastMove?.to[1] === c;
              const isLight = (r + c) % 2 === 0;
              const isEliminated = piece && eliminated.includes(piece.color);

              let bg = isDead ? 'var(--dead-sq)' : isLight ? 'var(--light-sq)' : 'var(--dark-sq)';
              if (!isDead) {
                if (isSelected) bg = '#d4a830';
                else if (isLastFrom || isLastTo) bg = isLight ? '#ccc070' : '#999040';
              }

              return (
                <div
                  key={`${r},${c}`}
                  onClick={() => handleSquareClick(r, c)}
                  style={{
                    width: CELL, height: CELL,
                    background: bg,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    position: 'relative',
                    cursor: isDead ? 'default' : canPlay ? 'pointer' : 'default',
                    transition: 'background 0.15s',
                  }}
                >
                  {/* Valid move indicator */}
                  {isValidMove && !piece && (
                    <div style={{
                      width: 12, height: 12, borderRadius: '50%',
                      background: 'rgba(0,0,0,0.25)',
                    }} />
                  )}
                  {isValidMove && piece && (
                    <div style={{
                      position: 'absolute', inset: 0,
                      border: '3px solid rgba(0,0,0,0.3)',
                      borderRadius: 2,
                      pointerEvents: 'none',
                    }} />
                  )}

                  {/* Piece */}
                  {piece && !isDead && (
                    <div style={{
                      fontSize: CELL * 0.62,
                      lineHeight: 1,
                      color: COLOR_HEX[piece.color],
                      textShadow: `0 0 2px rgba(0,0,0,0.8), 0 1px 3px rgba(0,0,0,0.6)`,
                      opacity: isEliminated ? 0.3 : 1,
                      filter: isEliminated ? 'grayscale(1)' : 'none',
                      transition: 'opacity 0.4s',
                    }}>
                      {PIECE_UNICODE[piece.type]?.[piece.color] || '?'}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
