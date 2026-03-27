import React, { useState } from "react";

const MODES = [
  {
    id: "2p",
    name: "Classic Chess",
    sub: "2 players · 8×8 board",
    icon: "♟",
    desc: "Standard chess. One vs one.",
    color: "#d8d0c0",
  },
  {
    id: "4p",
    name: "Four Kingdoms",
    sub: "4 players · 14×14 board · chess.com rules",
    icon: "👑",
    desc: "Four corners, one throne.",
    color: "#c8a020",
  },
];

const TIMERS = [
  { label: "10 min", value: 600 },
  { label: "30 min", value: 1800 },
  { label: "Custom", value: -1 },
];

export default function LandingPage({
  socket,
  error,
  clearError,
  onNameChange,
  onTournament,
}) {
  const [name, setName] = useState("");
  const [view, setView] = useState("home"); // home | create | join
  const [mode, setMode] = useState("2p");
  const [timerBtn, setTimerBtn] = useState(1800); // seconds, -1 = custom
  const [customMin, setCustomMin] = useState(15);
  const [joinCode, setJoinCode] = useState("");

  const baseTime = timerBtn === -1 ? customMin * 60 : timerBtn;

  function changeName(v) {
    setName(v);
    if (onNameChange) onNameChange(v);
  }

  function handleCreate() {
    if (!name.trim()) return;
    // 2P: no timer at creation — will be set in lobby if real player joins
    const bt = mode === "2p" ? 0 : baseTime;
    socket.emit("create_room", { name: name.trim(), mode, baseTime: bt });
  }

  function handleJoin(spectate = false) {
    if (!name.trim() || !joinCode.trim()) return;
    socket.emit("join_room", {
      code: joinCode.trim().toUpperCase(),
      name: name.trim(),
      spectate,
    });
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--bg)",
        backgroundImage:
          "radial-gradient(ellipse at 30% 60%, #1a1208 0%, transparent 55%), radial-gradient(ellipse at 70% 20%, #080e1a 0%, transparent 50%)",
        padding: "24px 16px",
      }}
    >
      <div style={{ width: "100%", maxWidth: 540 }}>
        {/* Header */}
        {view === "home" && (
          <div style={{ textAlign: "center", marginBottom: 36 }}>
            <div style={{ fontSize: 44, marginBottom: 6 }}>♟</div>
            <h1
              style={{
                fontSize: "2.6rem",
                fontWeight: 600,
                color: "var(--text)",
                margin: 0,
                letterSpacing: "-0.5px",
              }}
            >
              Chess24
            </h1>
            <p
              style={{
                color: "var(--text3)",
                marginTop: 8,
                fontStyle: "italic",
                fontSize: "1rem",
              }}
            >
              One board. Multiple kingdoms.
            </p>
          </div>
        )}

        {/* Name input (always) */}
        <div style={{ marginBottom: 20 }}>
          <label
            style={{
              display: "block",
              color: "var(--text2)",
              fontSize: "0.78rem",
              marginBottom: 7,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              fontFamily: "var(--font-mono)",
            }}
          >
            Your name
          </label>
          <input
            value={name}
            onChange={(e) => changeName(e.target.value)}
            placeholder="Enter your name…"
            maxLength={20}
            onKeyDown={(e) =>
              e.key === "Enter" && view === "join" && handleJoin(false)
            }
            style={{
              width: "100%",
              padding: "13px 16px",
              background: "var(--bg3)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--text)",
              fontSize: "1.05rem",
              outline: "none",
            }}
            onFocus={(e) => (e.target.style.borderColor = "var(--border2)")}
            onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
          />
        </div>

        {/* Home: two big buttons */}
        {view === "home" && (
          <>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                onClick={() => setView("create")}
                style={{
                  flex: 1,
                  padding: "16px",
                  background: "var(--bg3)",
                  border: "1px solid var(--border2)",
                  borderRadius: 10,
                  color: "var(--text)",
                  fontSize: "1.05rem",
                  cursor: "pointer",
                  transition: "all 0.18s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "var(--bg4)";
                  e.currentTarget.style.borderColor = "var(--text3)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "var(--bg3)";
                  e.currentTarget.style.borderColor = "var(--border2)";
                }}
              >
                ✦ Create Game
              </button>
              <button
                onClick={() => setView("join")}
                style={{
                  flex: 1,
                  padding: "16px",
                  background: "var(--bg3)",
                  border: "1px solid var(--border2)",
                  borderRadius: 10,
                  color: "var(--text)",
                  fontSize: "1.05rem",
                  cursor: "pointer",
                  transition: "all 0.18s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "var(--bg4)";
                  e.currentTarget.style.borderColor = "var(--text3)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "var(--bg3)";
                  e.currentTarget.style.borderColor = "var(--border2)";
                }}
              >
                → Join Game
              </button>
            </div>
            <button
              onClick={onTournament}
              style={{
                width: "100%",
                marginTop: 10,
                padding: "14px",
                background: "var(--bg3)",
                border: "1px solid #8a6020",
                borderRadius: 10,
                color: "#c8a020",
                fontSize: "1.02rem",
                cursor: "pointer",
                transition: "all 0.18s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--bg4)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "var(--bg3)";
              }}
            >
              🏆 Tournament
            </button>
          </>
        )}

        {/* Create: Mode + Timer */}
        {view === "create" && (
          <div style={{ animation: "slideUp 0.2s ease" }}>
            {/* Mode selection */}
            <p
              style={{
                color: "var(--text2)",
                fontSize: "0.78rem",
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                fontFamily: "var(--font-mono)",
                marginBottom: 10,
              }}
            >
              Select mode
            </p>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginBottom: 22,
              }}
            >
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    padding: "13px 16px",
                    background: mode === m.id ? "var(--bg4)" : "var(--bg2)",
                    border: `1.5px solid ${mode === m.id ? m.color + "88" : "var(--border)"}`,
                    borderRadius: 10,
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "all 0.15s",
                  }}
                >
                  <span
                    style={{ fontSize: "1.5rem", lineHeight: 1, minWidth: 28 }}
                  >
                    {m.icon}
                  </span>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        color: mode === m.id ? m.color : "var(--text)",
                        fontWeight: 600,
                        fontSize: "0.95rem",
                      }}
                    >
                      {m.name}
                    </div>
                    <div
                      style={{
                        color: "var(--text3)",
                        fontSize: "0.78rem",
                        marginTop: 2,
                      }}
                    >
                      {m.sub}
                    </div>
                  </div>
                  {mode === m.id && (
                    <div
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: m.color,
                      }}
                    />
                  )}
                </button>
              ))}
            </div>

            {/* Timer selection — only shown for 4P mode. 2P timer shown in lobby after player count is known */}
            {mode !== "2p" && (
              <>
                <p
                  style={{
                    color: "var(--text2)",
                    fontSize: "0.78rem",
                    letterSpacing: "0.09em",
                    textTransform: "uppercase",
                    fontFamily: "var(--font-mono)",
                    marginBottom: 10,
                  }}
                >
                  Time per player
                </p>
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    marginBottom: timerBtn === -1 ? 12 : 20,
                  }}
                >
                  {TIMERS.map((t) => (
                    <button
                      key={t.label}
                      onClick={() => setTimerBtn(t.value)}
                      style={{
                        flex: 1,
                        padding: "10px 0",
                        background:
                          timerBtn === t.value ? "#1a2e08" : "var(--bg3)",
                        border: `1px solid ${timerBtn === t.value ? "#6a9e28" : "var(--border)"}`,
                        borderRadius: 8,
                        color:
                          timerBtn === t.value ? "#9abe40" : "var(--text2)",
                        fontSize: "0.9rem",
                        cursor: "pointer",
                        transition: "all 0.15s",
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {timerBtn === -1 && (
                  <div style={{ marginBottom: 20 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 6,
                      }}
                    >
                      <span
                        style={{
                          color: "var(--text3)",
                          fontSize: "0.8rem",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        Custom time
                      </span>
                      <span
                        style={{
                          color: "var(--yellow)",
                          fontSize: "0.9rem",
                          fontFamily: "var(--font-mono)",
                          fontWeight: 600,
                        }}
                      >
                        {customMin} min
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={120}
                      value={customMin}
                      onChange={(e) => setCustomMin(Number(e.target.value))}
                      style={{ width: "100%" }}
                    />
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginTop: 3,
                      }}
                    >
                      <span
                        style={{
                          color: "var(--text3)",
                          fontSize: "0.7rem",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        1 min
                      </span>
                      <span
                        style={{
                          color: "var(--text3)",
                          fontSize: "0.7rem",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        120 min
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}

            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={handleCreate}
                disabled={!name.trim()}
                style={{
                  flex: 1,
                  padding: "14px",
                  background: "#1e2e08",
                  border: "1px solid #6a9e28",
                  borderRadius: 9,
                  color: "#9abe40",
                  fontSize: "1rem",
                  fontWeight: 600,
                  cursor: name.trim() ? "pointer" : "not-allowed",
                  opacity: name.trim() ? 1 : 0.5,
                  fontFamily: "var(--font-display)",
                }}
              >
                Create Room
              </button>
              <button
                onClick={() => setView("home")}
                style={{
                  padding: "14px 20px",
                  background: "var(--bg3)",
                  border: "1px solid var(--border)",
                  borderRadius: 9,
                  color: "var(--text3)",
                  cursor: "pointer",
                }}
              >
                ←
              </button>
            </div>
          </div>
        )}

        {/* Join */}
        {view === "join" && (
          <div style={{ animation: "slideUp 0.2s ease" }}>
            <label
              style={{
                display: "block",
                color: "var(--text2)",
                fontSize: "0.78rem",
                marginBottom: 7,
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                fontFamily: "var(--font-mono)",
              }}
            >
              Room code
            </label>
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && handleJoin(false)}
              placeholder="e.g. XK4P9R"
              maxLength={6}
              style={{
                width: "100%",
                padding: "14px 16px",
                marginBottom: 14,
                background: "var(--bg3)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                color: "var(--text)",
                fontSize: "1.4rem",
                letterSpacing: "0.22em",
                textAlign: "center",
                fontFamily: "var(--font-mono)",
                outline: "none",
              }}
              onFocus={(e) => (e.target.style.borderColor = "var(--border2)")}
              onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
            />
            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={() => handleJoin(false)}
                disabled={!name.trim() || joinCode.length < 4}
                style={{
                  flex: 1,
                  padding: "14px",
                  background: "#0e1c28",
                  border: "1px solid var(--blue)",
                  borderRadius: 9,
                  color: "var(--blue)",
                  fontSize: "1rem",
                  fontWeight: 600,
                  cursor:
                    name.trim() && joinCode.length >= 4
                      ? "pointer"
                      : "not-allowed",
                  opacity: name.trim() && joinCode.length >= 4 ? 1 : 0.5,
                }}
              >
                Join as Player
              </button>
              <button
                onClick={() => handleJoin(true)}
                disabled={!name.trim() || joinCode.length < 4}
                style={{
                  padding: "14px 16px",
                  background: "var(--bg3)",
                  border: "1px solid var(--border)",
                  borderRadius: 9,
                  color: "var(--text2)",
                  fontSize: "0.9rem",
                  cursor:
                    name.trim() && joinCode.length >= 4
                      ? "pointer"
                      : "not-allowed",
                  opacity: name.trim() && joinCode.length >= 4 ? 1 : 0.5,
                }}
              >
                Spectate
              </button>
              <button
                onClick={() => setView("home")}
                style={{
                  padding: "14px 18px",
                  background: "var(--bg3)",
                  border: "1px solid var(--border)",
                  borderRadius: 9,
                  color: "var(--text3)",
                  cursor: "pointer",
                }}
              >
                ←
              </button>
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div
            style={{
              marginTop: 18,
              padding: "12px 16px",
              background: "#2a1010",
              border: "1px solid #c84040",
              borderRadius: 8,
              color: "#e88080",
              fontSize: "0.9rem",
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            {error}
            <button
              onClick={clearError}
              style={{ color: "#e88080", fontSize: "1.1rem" }}
            >
              ×
            </button>
          </div>
        )}
      </div>

      <style>{`
        @keyframes slideUp { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
        input::placeholder { color: var(--text3); }
      `}</style>
    </div>
  );
}
