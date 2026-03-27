/**
 * stockfish.js — Native Stockfish engine wrapper for Node.js
 *
 * Spawns the Stockfish binary as a child process and communicates
 * via UCI (Universal Chess Interface) over stdin/stdout pipes.
 *
 * This runs entirely on the Oracle server — no browser, no WASM,
 * no third-party API. Full strength, full NNUE, full control.
 *
 * ELO targets:
 *   beginner:     UCI_Elo 600,  Skill 1,  movetime 200ms  → ~600  ELO
 *   intermediate: UCI_Elo 1500, Skill 10, movetime 1000ms → ~1500 ELO
 *   expert:       No limit,     Skill 20, movetime 3000ms → ~2800 ELO
 */

const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

// ── Locate the Stockfish binary ───────────────────────────────────────────────
// We look in the server directory first, then PATH.
// After downloading, place the binary at: server/stockfish
const LOCAL_BINARY = path.join(__dirname, "stockfish-bin");
const BINARY = fs.existsSync(LOCAL_BINARY) ? LOCAL_BINARY : "stockfish";

// ── Difficulty presets ────────────────────────────────────────────────────────
const PRESETS = {
  beginner: {
    limitStrength: true,
    elo: 1000,
    skillLevel: 5,
    movetime: 2000, // 2 seconds — fast, shallow search
  },
  intermediate: {
    limitStrength: true,
    elo: 1500,
    skillLevel: 10,
    movetime: 3000, // 3 seconds — moderate strength
  },
  expert: {
    limitStrength: false, // NO ELO CAP — full strength
    elo: 3000, // ignored when limitStrength=false
    skillLevel: 20,
    movetime: 6000, // 6 seconds → depth 22-25 on Oracle ARM CPU
  },
};

/**
 * Ask Stockfish for the best move for a given FEN position.
 *
 * @param {string} fen         - Board position in FEN notation
 * @param {string} difficulty  - 'beginner' | 'intermediate' | 'expert'
 * @returns {Promise<string>}  - UCI move string e.g. "e2e4" or "e7e8q"
 */
function getBestMove(fen, difficulty) {
  const preset = PRESETS[difficulty] || PRESETS.intermediate;

  return new Promise((resolve, reject) => {
    // Spawn a fresh Stockfish process for each move request.
    // This is the safest approach — no shared state between games.
    let sf;
    try {
      sf = spawn(BINARY, [], { stdio: ["pipe", "pipe", "pipe"] });
    } catch (err) {
      return reject(new Error("Failed to spawn Stockfish: " + err.message));
    }

    let resolved = false;
    let output = "";

    // Collect stdout line by line
    sf.stdout.on("data", (chunk) => {
      output += chunk.toString();
      const lines = output.split("\n");
      // Keep the last incomplete line in the buffer
      output = lines.pop();

      for (const line of lines) {
        const trimmed = line.trim();

        // "bestmove e2e4 ponder e7e5"  ← this is what we want
        if (trimmed.startsWith("bestmove")) {
          const parts = trimmed.split(" ");
          const move = parts[1];
          if (!resolved && move && move !== "(none)") {
            resolved = true;
            sf.kill(); // clean up the process
            resolve(move);
          }
        }
      }
    });

    sf.stderr.on("data", (chunk) => {
      // Stockfish occasionally writes debug info to stderr — ignore it
    });

    sf.on("error", (err) => {
      if (!resolved) {
        resolved = true;
        reject(new Error("Stockfish process error: " + err.message));
      }
    });

    sf.on("close", () => {
      if (!resolved) {
        resolved = true;
        reject(new Error("Stockfish process closed without bestmove"));
      }
    });

    // Safety timeout — if Stockfish doesn't respond in movetime + 10s, give up
    const safetyMs = preset.movetime + 10000;
    setTimeout(() => {
      if (!resolved) {
        resolved = true;
        sf.kill();
        reject(new Error("Stockfish timeout after " + safetyMs + "ms"));
      }
    }, safetyMs);

    // ── Send UCI commands ───────────────────────────────────────────────────
    // Each command is sent to Stockfish's stdin, one per line.
    const cmds = [
      "uci", // start UCI mode
      "setoption name Hash value 32", // 32MB hash table
      "setoption name Threads value 1", // 1 thread (free VM)

      // Strength settings
      "setoption name UCI_LimitStrength value " +
        (preset.limitStrength ? "true" : "false"),
      "setoption name UCI_Elo value " + preset.elo,
      "setoption name Skill Level value " + preset.skillLevel,

      "ucinewgame", // clear hash between games
      "isready", // wait until engine ready
      "position fen " + fen, // set the board position
      "go movetime " + preset.movetime, // think for movetime ms
    ];

    // Write all commands to stdin
    sf.stdin.write(cmds.join("\n") + "\n");
  });
}

/**
 * Convert a UCI move string to board coordinates.
 *
 * UCI format: "e2e4"  → from file e rank 2, to file e rank 4
 *             "e7e8q" → same with promotion to queen
 *
 * Our board: board[row][col]
 *   row 0 = rank 8 (black's back rank, top of board)
 *   row 7 = rank 1 (white's back rank, bottom of board)
 *   col 0 = file a (left)
 *   col 7 = file h (right)
 */
function uciToCoords(uci) {
  const fromCol = uci.charCodeAt(0) - 97; // 'a'=0 .. 'h'=7
  const fromRow = 8 - parseInt(uci[1]); // '8'→0, '1'→7
  const toCol = uci.charCodeAt(2) - 97;
  const toRow = 8 - parseInt(uci[3]);
  const promotion = uci[4] ? uci[4].toUpperCase() : null;
  return { from: [fromRow, fromCol], to: [toRow, toCol], promotion };
}

module.exports = { getBestMove, uciToCoords };
