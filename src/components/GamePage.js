import React, { useState, useEffect, useRef, memo, useMemo } from "react";
import StandardBoard from "./StandardBoard";
import MultiBoard from "./MultiBoard";
import Chat from "./Chat";

const C = {
  red: "#e84040",
  blue: "#4090e8",
  yellow: "#f0c030",
  green: "#40b840",
  white: "#d8d2c0",
  black: "#706050",
};
const CBG = {
  red: "#2a0808",
  blue: "#081828",
  yellow: "#1e1600",
  green: "#081808",
  white: "#1c1a14",
  black: "#14120e",
};
const TYPE_NAME = {
  K: "king",
  Q: "queen",
  R: "rook",
  B: "bishop",
  N: "knight",
  P: "pawn",
};

function useIsMobile() {
  const [m, setM] = useState(window.innerWidth < 768);
  useEffect(() => {
    const h = () => setM(window.innerWidth < 768);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return m;
}

function fmtTime(s) {
  if (s === undefined || s === null) return "—";
  s = Math.max(0, Math.floor(s));
  const m = Math.floor(s / 60),
    sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function pieceImg(type, color) {
  return `/assets/${TYPE_NAME[type]}_${color}.svg`;
}

// ── Move notation ─────────────────────────────────────────────────────────────
function moveNotation(move, boardSize) {
  if (!move) return "";
  if (move.castled === "K") return "O-O";
  if (move.castled === "Q") return "O-O-O";
  const files = "ABCDEFGHIJKLMN";
  const file = files[move.to[1]] || "?";
  const rank = (boardSize || 8) - move.to[0];
  const piecePrefix = move.piece === "P" ? "" : move.piece;
  const capture = move.captured ? "×" : "";
  return `${piecePrefix}${capture}${file}${rank}`;
}

// ── Visual Move History ───────────────────────────────────────────────────────
const MoveHistory = memo(function MoveHistory({
  moveHistory,
  boardSize,
  is2P,
}) {
  const bottomRef = useRef(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [moveHistory]);

  if (moveHistory.length === 0) {
    return (
      <p
        style={{
          color: "var(--text3)",
          fontSize: "0.78rem",
          fontStyle: "italic",
          padding: "6px 0",
        }}
      >
        No moves yet
      </p>
    );
  }

  if (is2P) {
    // Pair moves: white on left, black on right
    const pairs = [];
    for (let i = 0; i < moveHistory.length; i += 2) {
      pairs.push({
        n: Math.floor(i / 2) + 1,
        w: moveHistory[i],
        b: moveHistory[i + 1],
      });
    }
    return (
      <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>
        {pairs.map(({ n, w, b }) => (
          <div
            key={n}
            style={{ display: "flex", alignItems: "center", marginBottom: 2 }}
          >
            <span
              style={{
                color: "var(--text3)",
                minWidth: 20,
                fontSize: "0.7rem",
              }}
            >
              {n}.
            </span>
            <MoveEntry move={w} color="white" boardSize={boardSize} />
            <div style={{ flex: 1 }} />
            {b && <MoveEntry move={b} color="black" boardSize={boardSize} />}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    );
  }

  // Multi-player: each move on own row
  return (
    <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>
      {moveHistory.map((m, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            marginBottom: 3,
            padding: "2px 0",
            borderBottom: "1px solid var(--bg4)",
          }}
        >
          <span
            style={{ color: "var(--text3)", minWidth: 18, fontSize: "0.7rem" }}
          >
            {i + 1}.
          </span>
          <MoveEntry move={m} color={m.color} boardSize={boardSize} />
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
});

function MoveEntry({ move, color, boardSize }) {
  if (!move) return <div style={{ flex: 1 }} />;
  const notation = moveNotation(move, boardSize);
  const hex = C[color] || "#888";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4, flex: 1 }}>
      <div
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: hex,
          flexShrink: 0,
        }}
      />
      {move.piece && move.piece !== "P" && (
        <img
          src={pieceImg(move.piece, color)}
          alt={move.piece}
          style={{ width: 14, height: 14, flexShrink: 0, opacity: 0.9 }}
        />
      )}
      <span style={{ color: "var(--text)", letterSpacing: "0.04em" }}>
        {notation}
      </span>
      {move.captured && move.captured !== "P" && (
        <img
          src={pieceImg(move.captured, move.capturedColor || "white")}
          alt="captured"
          style={{ width: 10, height: 10, opacity: 0.5, flexShrink: 0 }}
        />
      )}
    </div>
  );
}

// ── Player Card with countdown timer ─────────────────────────────────────────
const PlayerCard = memo(function PlayerCard({
  player,
  currentTurn,
  eliminated,
  isMe,
  isHost,
  playerTimers,
  baseTime,
  has2PAI,
}) {
  const active = currentTurn === player.color;
  const elim = eliminated.includes(player.color);
  const hex = C[player.color] || "#888";
  const bgHex = CBG[player.color] || "var(--bg2)";
  const timeLeft = playerTimers?.[player.color];
  const urgent =
    baseTime > 0 && timeLeft !== undefined && timeLeft <= 30 && !elim;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 0,
        marginBottom: 6,
        borderRadius: 7,
        overflow: "hidden",
        border: `1px solid ${active ? hex + "88" : "var(--border)"}`,
        opacity: elim ? 0.45 : 1,
        transition: "all 0.25s",
        background: active ? bgHex : "var(--bg2)",
      }}
    >
      <div
        style={{
          width: 5,
          alignSelf: "stretch",
          flexShrink: 0,
          background: hex,
          opacity: elim ? 0.4 : 1,
        }}
      />
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 10px",
          minWidth: 0,
        }}
      >
        <div
          style={{
            width: 26,
            height: 26,
            borderRadius: 5,
            flexShrink: 0,
            background: hex + "28",
            border: `1.5px solid ${hex}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "0.85rem",
            color: hex,
          }}
        >
          {elim ? "✕" : active ? "●" : "♟"}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              overflow: "hidden",
            }}
          >
            <span
              style={{
                color: active ? hex : elim ? "var(--text3)" : "var(--text)",
                fontWeight: active ? 600 : 400,
                fontSize: "0.86rem",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {player.name}
            </span>
            {isMe && (
              <span
                style={{
                  color: "var(--text3)",
                  fontSize: "0.66rem",
                  flexShrink: 0,
                }}
              >
                (you)
              </span>
            )}
            {isHost && (
              <span
                style={{
                  color: "var(--yellow)",
                  fontSize: "0.64rem",
                  fontFamily: "var(--font-mono)",
                  flexShrink: 0,
                }}
              >
                HOST
              </span>
            )}
          </div>
          <div
            style={{
              color: hex,
              fontSize: "0.66rem",
              fontFamily: "var(--font-mono)",
              opacity: 0.8,
              textTransform: "capitalize",
            }}
          >
            {player.color}
            {elim ? " · out" : ""}
          </div>
        </div>
        {/* Timer: hidden in 2P-vs-AI games (no time pressure when playing AI) */}
        {!has2PAI && baseTime > 0 && timeLeft !== undefined && !elim && (
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontWeight: 600,
              fontSize: "0.85rem",
              flexShrink: 0,
              color: urgent ? "#e84040" : active ? hex : "var(--text2)",
              animation: urgent && active ? "pulse 1s ease infinite" : "none",
            }}
          >
            {fmtTime(timeLeft)}
          </div>
        )}
        {active && !elim && (
          <div
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: hex,
              flexShrink: 0,
              animation: "pulse 1.5s ease infinite",
              boxShadow: `0 0 6px ${hex}`,
            }}
          />
        )}
      </div>
    </div>
  );
});

// ── Action buttons ────────────────────────────────────────────────────────────
function ActionButtons({
  socket,
  roomCode,
  myColor,
  isSpectator,
  eliminated,
  winner,
  drawOffer,
}) {
  const [confirmResign, setConfirmResign] = useState(false);
  if (isSpectator || !myColor || winner || eliminated.includes(myColor))
    return null;
  const myOfferPending = drawOffer?.offeredBy === myColor;
  const needsMyAccept =
    drawOffer &&
    drawOffer.offeredBy !== myColor &&
    !drawOffer.acceptedBy?.includes(myColor);
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
      {!confirmResign ? (
        <button
          onClick={() => setConfirmResign(true)}
          style={{
            flex: 1,
            padding: "7px 0",
            background: "var(--bg3)",
            border: "1px solid #6a2020",
            borderRadius: 6,
            color: "#e06060",
            fontSize: "0.76rem",
            cursor: "pointer",
            fontFamily: "var(--font-mono)",
          }}
        >
          Resign
        </button>
      ) : (
        <div style={{ flex: 1, display: "flex", gap: 4 }}>
          <button
            onClick={() => {
              socket.emit("resign", { code: roomCode });
              setConfirmResign(false);
            }}
            style={{
              flex: 1,
              padding: "7px 0",
              background: "#2a1010",
              border: "1px solid #e84040",
              borderRadius: 6,
              color: "#e84040",
              fontSize: "0.72rem",
              cursor: "pointer",
              fontFamily: "var(--font-mono)",
            }}
          >
            Confirm
          </button>
          <button
            onClick={() => setConfirmResign(false)}
            style={{
              padding: "7px 10px",
              background: "var(--bg3)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              color: "var(--text3)",
              fontSize: "0.72rem",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>
      )}
      {!drawOffer && !confirmResign && (
        <button
          onClick={() => socket.emit("offer_draw", { code: roomCode })}
          style={{
            flex: 1,
            padding: "7px 0",
            background: "var(--bg3)",
            border: "1px solid var(--border2)",
            borderRadius: 6,
            color: "var(--text2)",
            fontSize: "0.76rem",
            cursor: "pointer",
            fontFamily: "var(--font-mono)",
          }}
        >
          Draw
        </button>
      )}
      {myOfferPending && (
        <div
          style={{
            flex: 1,
            textAlign: "center",
            fontSize: "0.7rem",
            color: "var(--text3)",
            padding: "7px 4px",
            fontFamily: "var(--font-mono)",
          }}
        >
          Waiting…
        </div>
      )}
      {needsMyAccept && (
        <div style={{ flex: 1, display: "flex", gap: 4 }}>
          <button
            onClick={() => socket.emit("accept_draw", { code: roomCode })}
            style={{
              flex: 1,
              padding: "7px 0",
              background: "#0a1e08",
              border: "1px solid #3a9830",
              borderRadius: 6,
              color: "#6abe50",
              fontSize: "0.7rem",
              cursor: "pointer",
              fontFamily: "var(--font-mono)",
            }}
          >
            Accept ½
          </button>
          <button
            onClick={() => socket.emit("decline_draw", { code: roomCode })}
            style={{
              padding: "7px 10px",
              background: "var(--bg3)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              color: "var(--text3)",
              fontSize: "0.7rem",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

// ── Desktop sidebars ──────────────────────────────────────────────────────────
const ORDER = ["red", "blue", "yellow", "green", "white", "black"];

function LeftSidebar({
  gameState,
  socket,
  roomCode,
  myColor,
  isSpectator,
  drawOffer,
}) {
  const {
    players,
    spectators,
    currentTurn,
    eliminated,
    moveHistory,
    winner,
    hostId,
    boardSize,
    playerTimers,
    baseTime,
    playerCount,
    has2PAI,
  } = gameState;
  const ordered = ORDER.filter((col) => players.find((p) => p.color === col));
  const is2P = playerCount === 2;
  return (
    <div
      style={{
        width: 220,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        flexShrink: 0,
        padding: "12px 0 12px 12px",
      }}
    >
      <div
        style={{
          background: "var(--bg2)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: 10,
        }}
      >
        <p
          style={{
            color: "var(--text3)",
            fontSize: "0.66rem",
            fontFamily: "var(--font-mono)",
            letterSpacing: "0.1em",
            marginBottom: 8,
          }}
        >
          PLAYERS
        </p>
        {ordered.map((col) => {
          const pl = players.find((p) => p.color === col);
          if (!pl) return null;
          return (
            <PlayerCard
              key={col}
              player={pl}
              currentTurn={currentTurn}
              eliminated={eliminated}
              isMe={pl.color === myColor}
              isHost={pl.id === hostId}
              playerTimers={playerTimers}
              baseTime={baseTime}
              has2PAI={has2PAI}
            />
          );
        })}
        {spectators?.length > 0 && (
          <div
            style={{
              marginTop: 6,
              paddingTop: 6,
              borderTop: "1px solid var(--border)",
            }}
          >
            {spectators.map((s) => (
              <div
                key={s.id}
                style={{ color: "var(--text3)", fontSize: "0.78rem" }}
              >
                👁 {s.name}
              </div>
            ))}
          </div>
        )}
        <ActionButtons
          socket={socket}
          roomCode={roomCode}
          myColor={myColor}
          isSpectator={isSpectator}
          eliminated={eliminated}
          winner={winner}
          drawOffer={drawOffer}
        />
      </div>
      <div
        style={{
          flex: 1,
          background: "var(--bg2)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <div
          style={{
            padding: "8px 10px",
            borderBottom: "1px solid var(--border)",
            background: "var(--bg3)",
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontSize: "0.66rem",
              color: "var(--text3)",
              fontFamily: "var(--font-mono)",
              letterSpacing: "0.1em",
            }}
          >
            MOVES
          </span>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "8px 10px" }}>
          <MoveHistory
            moveHistory={moveHistory}
            boardSize={boardSize}
            is2P={is2P}
          />
        </div>
      </div>
    </div>
  );
}

function RightSidebar({ gameState, socket, roomCode, myColor }) {
  const myName =
    gameState.players.find((p) => p.color === myColor)?.name || "You";
  return (
    <div
      style={{
        width: 220,
        flexShrink: 0,
        padding: "12px 12px 12px 0",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Chat
        socket={socket}
        roomCode={roomCode}
        messages={gameState.chat || []}
        myName={myName}
      />
    </div>
  );
}

// ── Mobile panel ──────────────────────────────────────────────────────────────
function MobilePanel({
  tab,
  setTab,
  gameState,
  socket,
  roomCode,
  myColor,
  isSpectator,
  drawOffer,
}) {
  const {
    players,
    currentTurn,
    eliminated,
    chat,
    moveHistory,
    winner,
    hostId,
    boardSize,
    playerTimers,
    baseTime,
    playerCount,
    has2PAI,
  } = gameState;
  const myName = players.find((p) => p.color === myColor)?.name || "You";
  const ordered = ORDER.filter((col) => players.find((p) => p.color === col));
  const is2P = playerCount === 2;
  return (
    <div
      style={{
        background: "var(--bg2)",
        borderTop: "1px solid var(--border)",
        flexShrink: 0,
      }}
    >
      <div style={{ display: "flex", borderBottom: "1px solid var(--border)" }}>
        {["Players", "Moves", "Chat"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              flex: 1,
              padding: "9px 0",
              fontSize: "0.72rem",
              color: tab === t ? "var(--text)" : "var(--text3)",
              borderBottom:
                tab === t ? "2px solid var(--yellow)" : "2px solid transparent",
              background: "transparent",
              fontFamily: "var(--font-mono)",
              cursor: "pointer",
            }}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </div>
      <div
        style={{
          height: 220,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {tab === "Players" && (
          <div style={{ padding: "10px", overflowY: "auto", flex: 1 }}>
            {ordered.map((col) => {
              const pl = players.find((p) => p.color === col);
              if (!pl) return null;
              return (
                <PlayerCard
                  key={col}
                  player={pl}
                  currentTurn={currentTurn}
                  eliminated={eliminated}
                  isMe={pl.color === myColor}
                  isHost={pl.id === hostId}
                  playerTimers={playerTimers}
                  baseTime={baseTime}
                  has2PAI={has2PAI}
                />
              );
            })}
            <ActionButtons
              socket={socket}
              roomCode={roomCode}
              myColor={myColor}
              isSpectator={isSpectator}
              eliminated={eliminated}
              winner={winner}
              drawOffer={drawOffer}
            />
          </div>
        )}
        {tab === "Moves" && (
          <div style={{ padding: "10px", overflowY: "auto", flex: 1 }}>
            <MoveHistory
              moveHistory={moveHistory}
              boardSize={boardSize}
              is2P={is2P}
            />
          </div>
        )}
        {tab === "Chat" && (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <Chat
              socket={socket}
              roomCode={roomCode}
              messages={chat || []}
              myName={myName}
              compact
            />
          </div>
        )}
      </div>
    </div>
  );
}

// ── Draw banner ───────────────────────────────────────────────────────────────
function DrawBanner({ drawOffer, socket, roomCode, myColor }) {
  if (!drawOffer) return null;
  const needsMyAccept =
    drawOffer.offeredBy !== myColor && !drawOffer.acceptedBy?.includes(myColor);
  const myOfferPending = drawOffer.offeredBy === myColor;
  return (
    <div
      style={{
        padding: "8px 16px",
        flexShrink: 0,
        background: "#141e08",
        borderBottom: "1px solid #3a5818",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <span style={{ color: "#9abe50", fontSize: "0.83rem" }}>
        {myOfferPending
          ? `Draw offered — waiting for ${(drawOffer.pendingFrom || []).join(", ")}`
          : `${drawOffer.byName} offers a draw`}
      </span>
      {needsMyAccept && (
        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={() => socket.emit("accept_draw", { code: roomCode })}
            style={{
              padding: "5px 16px",
              background: "#1a3008",
              border: "1px solid #5a9828",
              borderRadius: 5,
              color: "#9abe50",
              fontSize: "0.8rem",
              cursor: "pointer",
            }}
          >
            Accept
          </button>
          <button
            onClick={() => socket.emit("decline_draw", { code: roomCode })}
            style={{
              padding: "5px 14px",
              background: "var(--bg3)",
              border: "1px solid var(--border)",
              borderRadius: 5,
              color: "var(--text3)",
              fontSize: "0.8rem",
              cursor: "pointer",
            }}
          >
            Decline
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function GamePage({
  socket,
  gameState,
  roomCode,
  myColor,
  isSpectator,
  drawOffer,
  setDrawOffer,
  inCheck,
  setInCheck,
  soundOn,
  onToggleSound,
  aiThinking,
}) {
  const isMobile = useIsMobile();
  const [mobileTab, setMobileTab] = useState("Players");
  const {
    board,
    players,
    currentTurn,
    eliminated,
    winner,
    boardSize,
    playerCount,
    modeName,
    playerTimers,
    baseTime,
    moveHistory,
    idleWarning,
    has2PAI,
  } = gameState;
  const isMyTurn = !isSpectator && myColor === currentTurn;
  const isDraw = winner === "draw";
  const BoardComp = boardSize === 8 ? StandardBoard : MultiBoard;
  const lastMove = useMemo(
    () =>
      moveHistory && moveHistory.length > 0
        ? moveHistory[moveHistory.length - 1]
        : null,
    [moveHistory],
  );

  // Board snapshot history for review mode
  const [boardSnapshots, setBoardSnapshots] = useState([]);
  const [reviewIdx, setReviewIdx] = useState(null); // null=live
  const prevMoveCount = useRef(0);

  useEffect(() => {
    if (!board) return;
    if (moveHistory.length > prevMoveCount.current) {
      prevMoveCount.current = moveHistory.length;
      const snap = board.map((row) => row.map((c) => (c ? { ...c } : null)));
      setBoardSnapshots((prev) => [...prev, snap]);
      setReviewIdx(null);
    }
  }, [moveHistory, board]);

  const viewBoard =
    reviewIdx !== null && boardSnapshots[reviewIdx]
      ? boardSnapshots[reviewIdx]
      : null;
  const canGoBack =
    boardSnapshots.length >= 2 && (reviewIdx === null ? true : reviewIdx > 0);
  const canGoForward = reviewIdx !== null;
  const movePos = reviewIdx !== null ? reviewIdx + 1 : boardSnapshots.length;

  function goBack() {
    if (reviewIdx === null) {
      if (boardSnapshots.length >= 2) setReviewIdx(boardSnapshots.length - 2);
    } else if (reviewIdx > 0) setReviewIdx((i) => i - 1);
  }
  function goForward() {
    if (reviewIdx === null) return;
    if (reviewIdx >= boardSnapshots.length - 1) setReviewIdx(null);
    else setReviewIdx((i) => i + 1);
  }

  const NavBar = () => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        marginTop: 8,
      }}
    >
      <button
        onClick={goBack}
        disabled={!canGoBack}
        style={{
          padding: "6px 18px",
          background: "var(--bg3)",
          border:
            "1px solid " + (canGoBack ? "var(--border2)" : "var(--border)"),
          borderRadius: 6,
          color: canGoBack ? "var(--text2)" : "var(--text3)",
          cursor: canGoBack ? "pointer" : "default",
          fontSize: "1rem",
          fontFamily: "var(--font-mono)",
        }}
        title="Previous move"
      >
        ‹
      </button>
      <span
        style={{
          color: reviewIdx !== null ? "var(--yellow)" : "var(--text3)",
          fontSize: "0.74rem",
          fontFamily: "var(--font-mono)",
          minWidth: 70,
          textAlign: "center",
        }}
      >
        {reviewIdx !== null
          ? "Move " + movePos + "/" + boardSnapshots.length
          : "● Live"}
      </span>
      <button
        onClick={goForward}
        disabled={!canGoForward}
        style={{
          padding: "6px 18px",
          background: "var(--bg3)",
          border:
            "1px solid " + (canGoForward ? "var(--border2)" : "var(--border)"),
          borderRadius: 6,
          color: canGoForward ? "var(--text2)" : "var(--text3)",
          cursor: canGoForward ? "pointer" : "default",
          fontSize: "1rem",
          fontFamily: "var(--font-mono)",
        }}
        title="Next move"
      >
        ›
      </button>
    </div>
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        height: "100dvh",
        background: "var(--bg)",
        overflow: "hidden",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "7px 14px",
          background: "var(--bg2)",
          borderBottom: "1px solid var(--border)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: "1.1rem" }}>♟</span>
          {!isMobile && (
            <span
              style={{
                fontSize: "0.86rem",
                fontWeight: 600,
                color: "var(--text)",
              }}
            >
              {modeName || `${playerCount}P Chess`}
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              color: "var(--text3)",
              fontSize: "0.72rem",
              fontFamily: "var(--font-mono)",
            }}
          >
            Room
          </span>
          <span
            style={{
              color: "var(--yellow)",
              fontSize: "0.88rem",
              fontFamily: "var(--font-mono)",
              fontWeight: 600,
            }}
          >
            {roomCode}
          </span>
          {isSpectator && (
            <span
              style={{
                background: "var(--bg4)",
                border: "1px solid var(--border)",
                padding: "2px 7px",
                borderRadius: 10,
                fontSize: "0.68rem",
                color: "var(--text3)",
                fontFamily: "var(--font-mono)",
              }}
            >
              SPECTATING
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* Sound toggle */}
          {onToggleSound && (
            <button
              onClick={onToggleSound}
              style={{
                background: soundOn ? "#1a2a08" : "var(--bg3)",
                border: `1px solid ${soundOn ? "#5a8a20" : "var(--border)"}`,
                borderRadius: 6,
                padding: "4px 10px",
                cursor: "pointer",
                fontSize: "0.76rem",
                color: soundOn ? "#8abe38" : "var(--text3)",
                fontFamily: "var(--font-mono)",
              }}
            >
              {soundOn ? "🔊 ON" : "🔇 OFF"}
            </button>
          )}
          {myColor && !isSpectator && (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  background: C[myColor] || "#888",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  color: C[myColor] || "var(--text)",
                  fontSize: "0.78rem",
                  fontFamily: "var(--font-mono)",
                  textTransform: "capitalize",
                }}
              >
                {myColor}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Draw offer banner */}
      {drawOffer && (
        <DrawBanner
          drawOffer={drawOffer}
          socket={socket}
          roomCode={roomCode}
          myColor={myColor}
        />
      )}

      {/* Winner banner */}
      {winner && (
        <div
          style={{
            padding: "10px 16px",
            textAlign: "center",
            flexShrink: 0,
            background: isDraw ? "#141e08" : CBG[winner] || "var(--bg2)",
            borderBottom: `1px solid ${isDraw ? "#3a5818" : C[winner] || "var(--border)"}`,
          }}
        >
          <span
            style={{
              color: isDraw ? "#9abe50" : C[winner] || "var(--text)",
              fontWeight: 600,
              fontSize: "1.05rem",
            }}
          >
            {isDraw
              ? "🤝 Draw by mutual agreement"
              : `🏆 ${players.find((p) => p.color === winner)?.name} wins!`}
          </span>
          {!isSpectator && (
            <button
              onClick={() => socket.emit("rematch", { code: roomCode })}
              style={{
                marginLeft: 16,
                padding: "5px 16px",
                background: "transparent",
                border: `1px solid ${isDraw ? "#3a5818" : C[winner] || "var(--border)"}`,
                borderRadius: 5,
                color: isDraw ? "#9abe50" : C[winner] || "var(--text)",
                fontSize: "0.82rem",
                cursor: "pointer",
              }}
            >
              Rematch
            </button>
          )}
        </div>
      )}

      {/* Fixed-height status bar — never changes layout */}
      {!winner &&
        (() => {
          let bg = "var(--bg3)",
            border = "var(--border)",
            text = "",
            textColor = "var(--text3)",
            anim = undefined,
            italic = true;
          const myIdle = idleWarning && idleWarning.color === myColor;
          if (myIdle) {
            bg = "#2a1e04";
            border = "#c08020";
            text = `💤 Move or be resigned in ${idleWarning.secondsLeft}s!`;
            textColor = "#e0a030";
            italic = false;
            anim = "checkPulse 1s ease infinite";
          } else if (aiThinking) {
            bg = "#1a1030";
            border = "#6040a0";
            text = "🤖 AI is thinking…";
            textColor = "#9060d0";
            italic = false;
          } else if (isMyTurn && inCheck) {
            bg = "#2a0808";
            border = "#e84040";
            text = "⚠ CHECK — move to escape!";
            textColor = "#e84040";
            italic = false;
            anim = "checkPulse 1s ease infinite";
          } else if (isMyTurn) {
            bg = "#14200a";
            border = "#3a5818";
            text = "Your turn — tap or drag a piece";
            textColor = "#9abe50";
            italic = false;
          } else if (!isSpectator) {
            const idleOther = idleWarning && idleWarning.color !== myColor;
            const waitName =
              players.find((p) => p.color === currentTurn)?.name || "…";
            text = idleOther
              ? `💤 ${waitName} must move in ${idleWarning.secondsLeft}s…`
              : `Waiting for ${waitName}…`;
          }
          return (
            <div
              style={{
                height: 28,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: bg,
                borderBottom: "1px solid " + border,
                flexShrink: 0,
                animation: anim,
              }}
            >
              <span
                style={{
                  fontSize: "0.78rem",
                  fontWeight: italic ? 400 : 600,
                  fontStyle: italic ? "italic" : "normal",
                  color: textColor,
                  fontFamily: italic
                    ? "var(--font-display)"
                    : "var(--font-display)",
                }}
              >
                {text}
              </span>
            </div>
          );
        })()}

      {/* Content */}
      <div
        style={{ flex: 1, display: "flex", overflow: "hidden", minHeight: 0 }}
      >
        {!isMobile && (
          <LeftSidebar
            gameState={gameState}
            socket={socket}
            roomCode={roomCode}
            myColor={myColor}
            isSpectator={isSpectator}
            drawOffer={drawOffer}
          />
        )}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            overflow: "auto",
            padding: isMobile ? "6px" : "12px",
          }}
        >
          {board && (
            <BoardComp
              board={board}
              socket={socket}
              roomCode={roomCode}
              myColor={myColor}
              isSpectator={isSpectator}
              currentTurn={currentTurn}
              eliminated={eliminated}
              playerCount={playerCount}
              inCheck={inCheck}
              setInCheck={setInCheck}
              viewBoard={viewBoard}
              lastGameMove={lastMove}
            />
          )}
          {boardSnapshots.length > 0 && <NavBar />}
        </div>
        {!isMobile && (
          <RightSidebar
            gameState={gameState}
            socket={socket}
            roomCode={roomCode}
            myColor={myColor}
          />
        )}
      </div>

      {isMobile && (
        <MobilePanel
          tab={mobileTab}
          setTab={setMobileTab}
          gameState={gameState}
          socket={socket}
          roomCode={roomCode}
          myColor={myColor}
          isSpectator={isSpectator}
          drawOffer={drawOffer}
        />
      )}

      <style>{`
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
        @keyframes checkPulse{0%,100%{background:#2a0808}50%{background:#3a1010}}
      `}</style>
    </div>
  );
}
