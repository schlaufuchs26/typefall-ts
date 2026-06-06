import { WORDS } from "./words";

// ─── Types ───────────────────────────────────────────────────────────────────

interface FallingWord {
  id: number;
  text: string;
  x: number;
  y: number;
  speed: number;
  el: HTMLDivElement;
  alive: boolean;
  difficultyTier: "normal" | "fast" | "danger";
}

interface Particle {
  el: HTMLDivElement;
  timer: ReturnType<typeof setTimeout>;
}

// ─── State ───────────────────────────────────────────────────────────────────

const state = {
  score: 0,
  lives: 3,
  level: 1,
  combo: 0,
  maxCombo: 0,
  wordsTyped: 0,
  wordsMissed: 0,
  running: false,
  gameOver: false,
  paused: false,
  nextWordId: 0,
  words: [] as FallingWord[],
  particles: [] as Particle[],
  spawnInterval: 2000,
  baseSpeed: 0.3,
  speedMultiplier: 1,
  difficultyTimer: 0,
  // Current word being typed — used to show which word is being targeted
  currentTyped: "",
};

// ─── DOM Refs ────────────────────────────────────────────────────────────────

const $ = (id: string) => document.getElementById(id)!;
const fallZone = $("fall-zone") as HTMLDivElement;
const wordInput = $("word-input") as HTMLInputElement;
const scoreEl = $("score") as HTMLSpanElement;
const levelEl = $("level") as HTMLSpanElement;
const livesEl = $("lives") as HTMLSpanElement;
const comboDisplay = $("combo-display") as HTMLDivElement;
const startOverlay = $("start-overlay") as HTMLDivElement;
const gameOverOverlay = $("gameover-overlay") as HTMLDivElement;
const finalScoreEl = $("final-score") as HTMLSpanElement;
const finalWordsEl = $("final-words") as HTMLSpanElement;
const finalComboEl = $("final-combo") as HTMLSpanElement;
const pauseOverlay = $("pause-overlay") as HTMLDivElement;
const btnStart = $("btn-start") as HTMLButtonElement;
const btnRestart = $("btn-restart") as HTMLButtonElement;
const btnResume = $("btn-resume") as HTMLButtonElement;
const hintText = $("hint-text") as HTMLDivElement;

// ─── Word Pool ───────────────────────────────────────────────────────────────

let wordPool: string[] = [];

function resetWordPool() {
  wordPool = [...WORDS];
}

function getRandomWord(): string {
  if (wordPool.length === 0) resetWordPool();
  const idx = Math.floor(Math.random() * wordPool.length);
  const word = wordPool[idx];
  wordPool.splice(idx, 1);
  return word;
}

// ─── Word Management ─────────────────────────────────────────────────────────

function getWordColor(speed: number): "normal" | "fast" | "danger" {
  if (speed > 1.5) return "danger";
  if (speed > 0.9) return "fast";
  return "normal";
}

function spawnWord() {
  if (!state.running || state.gameOver || state.paused) return;

  const text = getRandomWord();
  const fallZoneRect = fallZone.getBoundingClientRect();
  const maxX = Math.max(100, fallZoneRect.width - 120);

  const speed =
    state.baseSpeed * state.speedMultiplier + Math.random() * 0.3;

  const x = Math.random() * maxX;
  const y = -40 - Math.random() * 60;

  const el = document.createElement("div");
  el.className = "falling-word normal";
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;

  const tier = getWordColor(speed);
  el.classList.add(tier);
  fallZone.appendChild(el);

  // Ensure the word has been laid out before measuring
  requestAnimationFrame(() => {
    const w = el.offsetWidth || text.length * 12;
    const maxRx = Math.max(0, fallZoneRect.width - w - 10);
    if (x > maxRx) {
      el.style.left = `${maxRx}px`;
    }
  });

  const word: FallingWord = {
    id: state.nextWordId++,
    text,
    x,
    y,
    speed,
    el,
    alive: true,
    difficultyTier: tier,
  };

  state.words.push(word);
}

function removeWord(word: FallingWord) {
  if (!word.alive) return;
  word.alive = false;
  if (word.el.parentNode) word.el.parentNode.removeChild(word.el);
  state.words = state.words.filter((w) => w !== word);
}

function updateWords(dt: number) {
  const fallHeight = fallZone.offsetHeight;

  for (const word of state.words) {
    if (!word.alive) continue;
    word.y += word.speed * dt * 60;
    word.el.style.top = `${word.y}px`;

    if (word.y > fallHeight - 20) {
      // Word reached the ground
      removeWord(word);
      state.combo = 0;
      state.wordsMissed++;
      state.lives--;
      updateUI();

      if (state.lives <= 0) {
        endGame();
        return;
      }
    }
  }
}

// ─── Input Handling ──────────────────────────────────────────────────────────

function clearHighlight() {
  state.words.forEach((w) => w.el.classList.remove("highlighted"));
}

function highlightMatching(typed: string) {
  clearHighlight();
  if (typed.length === 0) return;

  for (const word of state.words) {
    if (!word.alive) continue;
    if (word.text.startsWith(typed)) {
      word.el.classList.add("highlighted");
      return; // only highlight the first match
    }
  }
}

function handleInput(e: Event) {
  if (!state.running || state.gameOver) return;

  const input = wordInput.value.toLowerCase().trim();
  state.currentTyped = input;

  if (input.length === 0) {
    clearHighlight();
    hintText.textContent = "Type the falling words to destroy them!";
    return;
  }

  // Highlight matching word
  highlightMatching(input);

  // Check for full match
  const matchIdx = state.words.findIndex(
    (w) => w.alive && w.text === input
  );

  if (matchIdx !== -1) {
    const word = state.words[matchIdx];
    word.el.classList.remove("highlighted");
    word.el.classList.add("typed-correct");
    setTimeout(() => removeWord(word), 300);

    // Score
    const points = Math.max(1, Math.floor(word.text.length * 10));
    const comboBonus = Math.min(state.combo, 50);
    const totalPoints = points + comboBonus;
    state.score += totalPoints;
    state.combo++;
    state.wordsTyped++;

    if (state.combo > state.maxCombo) {
      state.maxCombo = state.combo;
    }

    // Show combo
    if (state.combo >= 3) {
      showCombo(state.combo);
    }

    // Particles
    spawnParticles(word.x, word.y, word.text.length);

    wordInput.value = "";
    state.currentTyped = "";
    clearHighlight();
    updateUI();
  }
}

// ─── Combo Display ───────────────────────────────────────────────────────────

function showCombo(combo: number) {
  comboDisplay.textContent = `🔥 ${combo}x`;
  comboDisplay.className = "show";
  setTimeout(() => {
    comboDisplay.className = "";
  }, 700);
}

// ─── Particles ───────────────────────────────────────────────────────────────

function spawnParticles(x: number, y: number, count: number) {
  const colors = ["#ffd700", "#ff6b6b", "#48dbfb", "#ff9ff3", "#54a0ff"];
  for (let i = 0; i < Math.min(count * 2, 20); i++) {
    const el = document.createElement("div");
    el.className = "particle";
    const size = 4 + Math.random() * 8;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.left = `${x + Math.random() * 60 - 30}px`;
    el.style.top = `${y + Math.random() * 20}px`;
    el.style.background =
      colors[Math.floor(Math.random() * colors.length)];
    el.style.boxShadow = `0 0 6px ${el.style.background}`;
    fallZone.appendChild(el);

    const timer = setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 800);
    state.particles.push({ el, timer });
  }
}

// ─── Difficulty Scaling ──────────────────────────────────────────────────────

function updateDifficulty(dt: number) {
  state.difficultyTimer += dt;
  if (state.difficultyTimer < 10) return; // every 10 seconds
  state.difficultyTimer = 0;

  state.level++;

  // Speed up words
  state.speedMultiplier = Math.min(3, 1 + (state.level - 1) * 0.15);

  // Spawn words faster
  state.spawnInterval = Math.max(600, 2000 - (state.level - 1) * 100);

  // Update spawn timer
  if (spawnTimer) {
    clearInterval(spawnTimer);
    spawnTimer = setInterval(spawnWord, state.spawnInterval);
  }

  updateUI();
}

// ─── UI Update ───────────────────────────────────────────────────────────────

function updateUI() {
  scoreEl.textContent = state.score.toString();
  levelEl.textContent = `Lv.${state.level}`;
  livesEl.textContent = "❤️".repeat(Math.max(0, state.lives));
}

// ─── Game Loop ───────────────────────────────────────────────────────────────

let lastTime = 0;
let spawnTimer: ReturnType<typeof setInterval> | null = null;
let animFrameId: number | null = null;

function gameLoop(time: number) {
  if (!state.running) return;

  const dt = Math.min((time - lastTime) / 1000, 0.05); // cap dt
  lastTime = time;

  updateWords(dt);
  updateDifficulty(dt);

  animFrameId = requestAnimationFrame(gameLoop);
}

// ─── Game Control ────────────────────────────────────────────────────────────

function startGame() {
  // Reset state
  state.score = 0;
  state.lives = 3;
  state.level = 1;
  state.combo = 0;
  state.maxCombo = 0;
  state.wordsTyped = 0;
  state.wordsMissed = 0;
  state.nextWordId = 0;
  state.running = true;
  state.gameOver = false;
  state.paused = false;
  state.spawnInterval = 2000;
  state.baseSpeed = 0.3;
  state.speedMultiplier = 1;
  state.difficultyTimer = 0;
  state.currentTyped = "";

  resetWordPool();

  // Clear any existing words
  state.words.forEach((w) => {
    if (w.el.parentNode) w.el.parentNode.removeChild(w.el);
  });
  state.words = [];

  // Clear particles
  state.particles.forEach((p) => clearTimeout(p.timer));
  state.particles = [];

  // Clear any leftover DOM elements
  fallZone.querySelectorAll(".falling-word, .particle").forEach((el) =>
    el.remove()
  );

  // Hide overlays
  startOverlay.classList.add("hidden");
  gameOverOverlay.classList.add("hidden");
  pauseOverlay.classList.add("hidden");

  // Focus input
  wordInput.value = "";
  wordInput.focus();

  updateUI();

  // Start spawn timer
  if (spawnTimer) clearInterval(spawnTimer);
  spawnTimer = setInterval(spawnWord, state.spawnInterval);

  // Spawn first batch
  for (let i = 0; i < 5; i++) {
    setTimeout(() => spawnWord(), i * 400);
  }

  // Start game loop
  lastTime = performance.now();
  if (animFrameId) cancelAnimationFrame(animFrameId);
  animFrameId = requestAnimationFrame(gameLoop);
}

function endGame() {
  state.running = false;
  state.gameOver = true;

  if (spawnTimer) {
    clearInterval(spawnTimer);
    spawnTimer = null;
  }
  if (animFrameId) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }

  finalScoreEl.textContent = state.score.toString();
  finalWordsEl.textContent = `${state.wordsTyped} typed, ${state.wordsMissed} missed`;
  finalComboEl.textContent = `${state.maxCombo}x`;
  gameOverOverlay.classList.remove("hidden");
}

function pauseGame() {
  if (!state.running || state.gameOver) return;
  state.paused = true;
  pauseOverlay.classList.remove("hidden");
  if (spawnTimer) {
    clearInterval(spawnTimer);
    spawnTimer = null;
  }
}

function resumeGame() {
  if (!state.paused) return;
  state.paused = false;
  pauseOverlay.classList.add("hidden");
  spawnTimer = setInterval(spawnWord, state.spawnInterval);
  lastTime = performance.now();
  animFrameId = requestAnimationFrame(gameLoop);
  wordInput.focus();
}

// ─── Event Listeners ─────────────────────────────────────────────────────────

wordInput.addEventListener("input", handleInput);

wordInput.addEventListener("keydown", (e: KeyboardEvent) => {
  if (e.key === "Escape") {
    wordInput.value = "";
    state.currentTyped = "";
    clearHighlight();
    hintText.textContent = "Type the falling words to destroy them!";
  }
});

document.addEventListener("keydown", (e: KeyboardEvent) => {
  if (e.key === "p" || e.key === "P") {
    if (state.paused) {
      resumeGame();
    } else {
      pauseGame();
    }
  }
  if (e.key === "Enter" && state.gameOver) {
    startGame();
  }
});

btnStart.addEventListener("click", startGame);
btnRestart.addEventListener("click", startGame);
btnResume.addEventListener("click", resumeGame);

// Allow clicking anywhere in play area to focus input
fallZone.addEventListener("click", () => wordInput.focus());

// ─── Init ────────────────────────────────────────────────────────────────────

// Show start screen
updateUI();
wordInput.disabled = false;

console.log("🐦 TypeFall loaded! Type falling words to destroy them.");
