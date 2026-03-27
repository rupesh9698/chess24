# ♟ Four-Player Chess

A real-time chess game. Play from different devices on the same network.

---

## What you need first

Install **Node.js** if you haven't already:
→ https://nodejs.org (download the "LTS" version)

---

## Setup (one-time, ~3 minutes)

Open a terminal and run these commands:

### 1. Install server dependencies

```
cd quadchess/server
npm install
```

### 2. Install client dependencies

```
cd ../client
npm install
```

_(This takes 1–2 minutes — React is downloading)_

---

## Running the game

You need **two terminal windows open at the same time**.

### Terminal 1 — Start the server

```
cd quadchess/server
npm start
```

You should see: `🟢 Server running on http://localhost:3001`

### Terminal 2 — Start the website

```
cd quadchess/client
npm start
```

The browser will open automatically at http://localhost:3000

---

## Playing with friends on the same network

1. Find your computer's local IP address:
   - **Mac/Linux**: run `ifconfig | grep "inet "` in terminal
   - **Windows**: run `ipconfig` and look for "IPv4 Address"
   - It looks like `192.168.x.x`

2. In `client/src/App.js`, change line 4:

   ```js
   const SOCKET_URL = "http://localhost:3001";
   ```

   to:

   ```js
   const SOCKET_URL = "http://192.168.x.x:3001"; // your IP
   ```

3. Friends open `http://192.168.x.x:3000` in their browser

4. One person creates a room → shares the 6-character code → others join

---

## How to play

- **Red** starts from the south (bottom)
- **Blue** starts from the north (top)
- **Yellow** starts from the east (right)
- **Green** starts from the west (left)

Turn order: Red → Blue → Yellow → Green → repeat

You have **90 seconds** per move. Running out = your turn is skipped.

A player is **eliminated** when their King is captured. Last player standing wins!

---

## Project structure

```
quadchess/
  server/
    index.js        ← Game server (Node.js + Socket.io)
    package.json
  client/
    src/
      App.js              ← Main app + socket connection
      components/
        LandingPage.js    ← Home screen (name + create/join)
        LobbyPage.js      ← Waiting room
        GamePage.js       ← Main game layout
        ChessBoard.js     ← The 14×14 board
        Chat.js           ← In-game chat
    public/
      index.html
    package.json
```
