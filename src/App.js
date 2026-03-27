import React, { useState, useEffect, useRef } from "react";
import { io } from "socket.io-client";
import LandingPage from "./components/LandingPage";
import LobbyPage from "./components/LobbyPage";
import GamePage from "./components/GamePage";
import TournamentPage from "./components/TournamentPage";
import TournamentWaitPage from "./components/TournamentWaitPage";
import { playSound, enableSounds, disableSounds } from "./utils/audioUtils";

const SOCKET_URL = process.env.REACT_APP_SERVER_URL || "http://localhost:3001";
const SESSION_KEY = "chess24_session";

// Use localStorage (survives tab close/reopen unlike sessionStorage)
function saveSession(code, color, name) {
  try {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ code, color, name, ts: Date.now() }),
    );
  } catch (_) {}
}
function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    // Only valid for 24 hours
    if (Date.now() - s.ts > 24 * 60 * 60 * 1000) {
      clearSession();
      return null;
    }
    return s;
  } catch (_) {
    return null;
  }
}
function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch (_) {}
}

export default function App() {
  const [page, setPage] = useState("landing");
  const [socket, setSocket] = useState(null);
  const [gameState, setGameState] = useState(null);
  const [myColor, setMyColor] = useState(null);
  const [isSpectator, setIsSpec] = useState(false);
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [drawOffer, setDrawOffer] = useState(null);
  const [inCheck, setInCheck] = useState(false);
  const [rejoinInfo, setRejoinInfo] = useState(null);
  const [soundOn, setSoundOn] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [liveTimers, setLiveTimers] = useState(null); // { playerTimers, currentTurn } — updated every 500ms separately from gameState
  const [tournamentCode, setTournamentCode] = useState("");
  const [tournamentData, setTournamentData] = useState(null);
  const [boardRotation, setBoardRotation] = useState(false);
  const [tournamentWaiting, setTournamentWaiting] = useState(null); // {tournamentCode, liveMatches, roundName, winnerName}
  // Local AI timer countdown — ticks the displayed AI timer smoothly while waiting
  const [aiTimerDisplay, setAiTimerDisplay] = useState(null); // {color, start, base}

  // Refs for stale-closure prevention inside socket callbacks
  const playerNameRef = useRef("");
  const pageRef = useRef("landing");
  const roomCodeRef = useRef("");
  const socketRef = useRef(null); // socket ref for use inside worker callbacks

  // Keep refs in sync
  useEffect(() => {
    pageRef.current = page;
  }, [page]);
  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);

  function setPlayerName(v) {
    const val = typeof v === "function" ? v(playerNameRef.current) : v;
    playerNameRef.current = val;
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    if (next) enableSounds();
    else disableSounds();
  }

  // ── AI timer local countdown ──────────────────────────────────────────────
  // While AI is thinking, tick the display every second locally.
  // This gives smooth visual feedback without waiting for the server.
  useEffect(() => {
    if (!aiThinking || !aiTimerDisplay) return;
    const interval = setInterval(() => {
      setAiTimerDisplay((prev) => {
        if (!prev) return null;
        const elapsed = Math.floor((Date.now() - prev.start) / 1000);
        return { ...prev, elapsed };
      });
    }, 500);
    return () => clearInterval(interval);
  }, [aiThinking, aiTimerDisplay]);

  useEffect(() => {
    const s = io(SOCKET_URL, { transports: ["websocket", "polling"] });
    setSocket(s);

    socketRef.current = s;
    s.on("connect", () => {
      // Only show rejoin prompt if on landing page — prevents popup during gameplay reconnects
      if (pageRef.current !== "landing") return;
      const saved = loadSession();
      if (saved && saved.code && saved.name) setRejoinInfo(saved);
    });

    s.on("connect_error", () =>
      setError(
        "Cannot connect to server. Make sure it is running on port 3001.",
      ),
    );

    s.on("room_created", ({ code, color }) => {
      setRoomCode(code);
      setMyColor(color);
      setIsSpec(false);
      saveSession(code, color, playerNameRef.current);
    });

    s.on(
      "joined_room",
      ({ code, color, isSpectator: spec, name: serverName }) => {
        setRoomCode(code);
        setMyColor(color);
        setIsSpec(spec);
        setRejoinInfo(null);
        if (!spec) {
          // Server sends back the authoritative name — use it to save session
          const name = serverName || playerNameRef.current;
          if (name) {
            playerNameRef.current = name;
            saveSession(code, color, name);
          }
        }
      },
    );

    s.on("room_update", (state) => {
      setGameState(state);
      setPage(state.started ? "game" : "lobby");
      setRejoinInfo(null);
    });

    s.on("game_started", (state) => {
      setGameState(state);
      setLiveTimers(null);
      setPage("game");
      setInCheck(false);
      setRejoinInfo(null);
      setAiThinking(false);
      setAiTimerDisplay(null);
    });

    s.on("game_update", (state) => setGameState(state));

    s.on("color_assigned", ({ color }) => {
      setMyColor(color);
      // Re-save session with updated color (color assignment happens at game start)
      const code = roomCodeRef.current;
      const name = playerNameRef.current;
      if (code && name) saveSession(code, color, name);
    });

    s.on("chat_update", ({ messages }) =>
      setGameState((prev) => (prev ? { ...prev, chat: messages } : prev)),
    );

    s.on("timer_tick", ({ playerTimers, currentTurn }) => {
      // Update timers in separate lightweight state — avoids re-rendering entire GamePage every 500ms
      setLiveTimers({ playerTimers, currentTurn });
    });

    s.on("time_up", ({ name, color }) =>
      showToast(`⏰ ${name} (${color}) ran out of time!`),
    );

    s.on("idle_warning", ({ color, secondsLeft }) => {
      setGameState((prev) =>
        prev ? { ...prev, idleWarning: { color, secondsLeft } } : prev,
      );
    });

    s.on("idle_resign", ({ name, color }) => {
      showToast(`💤 ${name} (${color}) was auto-resigned for inactivity.`);
      setGameState((prev) => (prev ? { ...prev, idleWarning: null } : prev));
    });

    s.on("check", ({ color, name }) => {
      showToast(`⚠️ ${name} is in check!`);
      s._lastCheckColor = color;
      setInCheck(true);
    });
    s.on("checkmate", ({ color, name }) => {
      showToast(`♟ Checkmate! ${name} is eliminated.`);
      setInCheck(false);
    });
    s.on("player_eliminated", ({ color, name, reason }) => {
      showToast(
        `${name} (${color}) ${
          reason === "resigned"
            ? "resigned"
            : reason === "checkmate"
              ? "checkmated"
              : reason === "timeout"
                ? "ran out of time"
                : reason === "idle"
                  ? "auto-resigned (idle)"
                  : "eliminated"
        }!`,
      );
    });
    s.on("game_over", ({ name }) => {
      showToast(`🏆 ${name} wins!`);
      setDrawOffer(null);
      setInCheck(false);
      setAiThinking(false);
      setAiTimerDisplay(null);
      setLiveTimers(null);
      clearSession();
    });
    s.on("game_draw", ({ message }) => {
      showToast(`🤝 ${message}`);
      setDrawOffer(null);
      setInCheck(false);
      setAiThinking(false);
      setAiTimerDisplay(null);
      clearSession();
    });
    s.on("draw_offered", (offer) => setDrawOffer(offer));
    s.on("draw_offer_update", (upd) =>
      setDrawOffer((prev) => (prev ? { ...prev, ...upd } : prev)),
    );
    s.on("draw_cancelled", ({ reason }) => {
      setDrawOffer(null);
      showToast(`Draw declined — ${reason}`);
    });

    s.on("ai_thinking", ({ color }) => {
      setAiThinking(true);
      // Start local countdown for AI timer display
      setGameState((prev) => {
        if (!prev) return prev;
        setAiTimerDisplay({
          color,
          start: Date.now(),
          base: prev.playerTimers?.[color] ?? 0,
          elapsed: 0,
        });
        return prev;
      });
    });
    s.on("ai_done", () => {
      setAiThinking(false);
      setAiTimerDisplay(null);
    });

    // ── Tournament socket events ────────────────────────────────────────────
    s.on("tournament_created", ({ code }) => {
      setTournamentCode(code);
      setPage("tournament");
    });
    s.on("joined_tournament", ({ code }) => {
      setTournamentCode(code);
      setPage("tournament");
    });
    s.on("tournament_update", (data) => {
      setTournamentData(data);
    });
    s.on("tournament_round_advance", ({ roundName }) => {
      showToast("▶ " + roundName + " starting…");
    });
    s.on("tournament_complete", ({ winner }) => {
      showToast("🏆 " + winner.name + " wins the tournament!");
      setTournamentWaiting(null);
    });

    // Winner finishes their match — send to waiting lobby
    s.on(
      "tournament_wait_lobby",
      ({ tournamentCode: tc, liveMatches, roundName, winnerName }) => {
        showToast("✅ You won! Waiting for other matches to finish…");
        setTournamentWaiting({
          tournamentCode: tc,
          liveMatches,
          roundName,
          winnerName,
        });
        setPage("tournament_wait");
        setGameState(null);
      },
    );

    // Loser finishes their match — send back to tournament lobby as spectator
    s.on("tournament_eliminated", ({ tournamentCode: tc, winnerName }) => {
      showToast("❌ Eliminated. " + winnerName + " advances.");
      setTournamentWaiting(null);
      setPage("tournament");
      setGameState(null);
    });

    // Update live matches available for winner to spectate
    s.on("tournament_round_advance", ({ roundName }) => {
      showToast("▶ " + roundName + " starting…");
      setTournamentWaiting(null);
    });
    s.on(
      "tournament_game_start",
      ({ roomCode: rc, opponentName, roundName }) => {
        showToast("⚔ " + roundName + ": You vs " + opponentName);
        setTournamentWaiting(null);
        setMyColor(null);
        setIsSpec(false);
        setRoomCode(rc);
        setPage("game");
      },
    );

    s.on("sound", ({ sound }) => playSound(sound));
    s.on("error", ({ message }) => setError(message));

    return () => s.disconnect();
  }, []);

  function handleRejoin() {
    if (!rejoinInfo || !socket) return;
    const name = rejoinInfo.name;
    if (!name) {
      setRejoinInfo(null);
      return;
    }
    // Set player name BEFORE emitting so all subsequent session saves use the right name
    playerNameRef.current = name;
    socket.emit("join_room", { code: rejoinInfo.code, name, spectate: false });
    setRejoinInfo(null);
  }

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 4500);
  }

  if (!socket)
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          color: "var(--text2)",
        }}
      >
        Connecting…
      </div>
    );

  // Merge live timer ticks + AI countdown into gameState for display.
  // liveTimers updates every 500ms but only affects timer display — not the full game tree.
  const mergedTimers = liveTimers?.playerTimers ?? gameState?.playerTimers;
  const mergedTurn = liveTimers?.currentTurn ?? gameState?.currentTurn;
  const timerGameState = gameState
    ? {
        ...gameState,
        playerTimers: mergedTimers,
        currentTurn: mergedTurn,
      }
    : gameState;
  const displayGameState =
    timerGameState && aiTimerDisplay
      ? {
          ...timerGameState,
          playerTimers: {
            ...mergedTimers,
            [aiTimerDisplay.color]: Math.max(
              0,
              (aiTimerDisplay.base ?? 0) - (aiTimerDisplay.elapsed ?? 0),
            ),
          },
        }
      : timerGameState;

  return (
    <div style={{ height: "100%" }}>
      {/* Rejoin prompt — only on landing page */}
      {rejoinInfo && page === "landing" && (
        <div
          style={{
            position: "fixed",
            top: "50%",
            left: "50%",
            transform: "translate(-50%,-50%)",
            background: "var(--bg3)",
            border: "1px solid var(--border2)",
            borderRadius: 12,
            padding: "24px 28px",
            zIndex: 9999,
            boxShadow: "0 12px 40px #000d",
            textAlign: "center",
            minWidth: 290,
          }}
        >
          <div style={{ fontSize: "1.5rem", marginBottom: 8 }}>♟</div>
          <div
            style={{
              color: "var(--text)",
              fontWeight: 600,
              marginBottom: 6,
              fontSize: "1rem",
            }}
          >
            Resume your game?
          </div>
          <div
            style={{
              color: "var(--text3)",
              fontSize: "0.82rem",
              marginBottom: 18,
              fontFamily: "var(--font-mono)",
            }}
          >
            Room{" "}
            <span style={{ color: "var(--yellow)", fontWeight: 600 }}>
              {rejoinInfo.code}
            </span>
            {rejoinInfo.color && (
              <>
                {" "}
                ·{" "}
                <span
                  style={{ textTransform: "capitalize", color: "var(--text2)" }}
                >
                  {rejoinInfo.color}
                </span>
              </>
            )}
            {rejoinInfo.name && (
              <>
                {" "}
                ·{" "}
                <span style={{ color: "var(--text2)" }}>{rejoinInfo.name}</span>
              </>
            )}
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button
              onClick={handleRejoin}
              style={{
                padding: "9px 24px",
                background: "#1e2e08",
                border: "1px solid #6a9e28",
                borderRadius: 8,
                color: "#9abe40",
                fontSize: "0.92rem",
                cursor: "pointer",
                fontFamily: "var(--font-display)",
                fontWeight: 600,
              }}
            >
              Rejoin
            </button>
            <button
              onClick={() => {
                setRejoinInfo(null);
                clearSession();
              }}
              style={{
                padding: "9px 18px",
                background: "var(--bg4)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                color: "var(--text3)",
                fontSize: "0.88rem",
                cursor: "pointer",
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          style={{
            position: "fixed",
            top: 16,
            left: "50%",
            transform: "translateX(-50%)",
            background: "var(--bg3)",
            border: "1px solid var(--border2)",
            padding: "11px 22px",
            borderRadius: 8,
            zIndex: 9998,
            fontSize: "0.95rem",
            color: "var(--text)",
            boxShadow: "0 4px 20px #0009",
            animation: "fadeInToast .25s ease",
            whiteSpace: "nowrap",
          }}
        >
          {toast}
        </div>
      )}

      {page === "landing" && (
        <LandingPage
          socket={socket}
          error={error}
          clearError={() => setError("")}
          onNameChange={(name) => {
            playerNameRef.current = name;
          }}
          onTournament={() => setPage("tournament")}
        />
      )}
      {page === "tournament_wait" && tournamentWaiting && (
        <TournamentWaitPage
          socket={socket}
          waiting={tournamentWaiting}
          myName={playerNameRef.current}
          onGoToLobby={() => {
            setPage("tournament");
            setGameState(null);
          }}
          onSpectate={(roomCode) => {
            socket.emit("join_room", {
              code: roomCode,
              name: playerNameRef.current,
              spectate: true,
            });
            setIsSpec(true);
            setMyColor(null);
            setRoomCode(roomCode);
          }}
        />
      )}
      {page === "tournament" && (
        <TournamentPage
          socket={socket}
          tournamentCode={tournamentCode}
          tournamentData={tournamentData}
          myName={playerNameRef.current}
          error={error}
          clearError={() => setError("")}
          onBack={() => {
            setPage("landing");
            setTournamentCode("");
            setTournamentData(null);
          }}
        />
      )}
      {page === "lobby" && displayGameState && (
        <LobbyPage
          socket={socket}
          gameState={displayGameState}
          roomCode={roomCode}
          myColor={myColor}
          isSpectator={isSpectator}
        />
      )}
      {page === "game" && displayGameState && (
        <GamePage
          socket={socket}
          gameState={displayGameState}
          roomCode={roomCode}
          myColor={myColor}
          isSpectator={isSpectator}
          drawOffer={drawOffer}
          setDrawOffer={setDrawOffer}
          inCheck={inCheck && socket?._lastCheckColor === myColor}
          setInCheck={setInCheck}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          aiThinking={aiThinking}
          boardRotation={boardRotation}
          onToggleBoardRotation={() => setBoardRotation((r) => !r)}
        />
      )}

      <style>{`
        @keyframes fadeInToast { from{opacity:0;transform:translateX(-50%) translateY(-8px)} to{opacity:1;transform:translateX(-50%) translateY(0)} }
      `}</style>
    </div>
  );
}
