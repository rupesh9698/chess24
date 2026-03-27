// Pre-create Audio elements at module load — one per sound file
const sounds = {
  piece_die: new Audio('/assets/faa.mp3'),
  check:     new Audio('/assets/llg.mp3'),
  king_die:  new Audio('/assets/mgm.mp3'),
};

Object.values(sounds).forEach(a => { a.preload = 'auto'; });

let enabled = false;
let currentKey = null;

// Called when user clicks the Sound ON button — this IS the user interaction.
// .load() on each element tells the browser the user intends to play audio,
// which unblocks future .play() calls from socket events.
export function enableSounds() {
  enabled = true;
  Object.values(sounds).forEach(a => {
    try { a.load(); } catch (_) {}
  });
}

export function disableSounds() {
  enabled = false;
  if (currentKey && sounds[currentKey]) {
    sounds[currentKey].pause();
    sounds[currentKey].currentTime = 0;
  }
  currentKey = null;
}

// Play a sound, interrupting whatever is currently playing
export function playSound(key) {
  if (!enabled) return;

  // Stop the currently playing sound (even if same key)
  if (currentKey && sounds[currentKey]) {
    sounds[currentKey].pause();
    sounds[currentKey].currentTime = 0;
  }

  const audio = sounds[key];
  if (!audio) { console.warn('[sound] unknown key:', key); return; }

  currentKey = key;
  audio.currentTime = 0;
  audio.play().catch(err => {
    console.warn('[sound] play() blocked for', key, ':', err.message);
    currentKey = null;
  });

  audio.onended = () => {
    if (currentKey === key) currentKey = null;
  };
}
