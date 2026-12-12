"use strict";
const DATA = window.MAGNITUDLE_DATA;
const app = document.getElementById("app");
const homeBtn = document.getElementById("homeBtn");
const REF_COLOR = "#24439b";
const PLAYER_COLOR = "#cc272e";
const GHOST_COLOR = "#93a7bd";
const GROUND = 430;
const REF_X = 30;
const TARGET_X = 285;

// --- Keyboard control registry (one active screen handler at a time) ---
let keyHandler = null;
document.addEventListener("keydown", (e) => {
  if (paused) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); resumeGame(); }
    return;
  }
  const tag = e.target?.tagName;
  if ((e.key.startsWith("Arrow") || e.key === " ") && tag !== "TEXTAREA" && tag !== "SELECT") {
    if (activePlay || keyHandler) e.preventDefault();
  }
  keyHandler?.(e);
});

// --- CrazyGames SDK v3 (docs.crazygames.com/sdk/game) ---
// Guarded: every call is optional and wrapped, because on any site other
// than crazygames.com and localhost the SDK is disabled and its calls
// throw. The game plays exactly the same without it. The portal QA tool
// on crazygames.com/preview is where these signals are verified.
// gameplayStart fires when play starts or resumes, gameplayStop on every
// break (menu, run end). Per the docs, do NOT signal on focus loss.
let cgLoadingReported = false;
function cgGame() {
  try {
    const sdk = window.CrazyGames && window.CrazyGames.SDK;
    return sdk && sdk.game ? sdk.game : null;
  } catch (_) { return null; }
}
function cgInit() {
  try {
    const sdk = window.CrazyGames && window.CrazyGames.SDK;
    if (!sdk || typeof sdk.init !== "function") return;
    const p = sdk.init();
    if (p && typeof p.then === "function") p.catch(() => {});
  } catch (_) {}
}
function cgLoadingStart() {
  try {
    const g = cgGame();
    if (!g) return;
    if (typeof g.loadingStart === "function") g.loadingStart();
    else if (typeof g.sdkGameLoadingStart === "function") g.sdkGameLoadingStart();
  } catch (_) {}
}
function cgLoadingStop() {
  try {
    const g = cgGame();
    if (!g) return;
    if (typeof g.loadingStop === "function") g.loadingStop();
    else if (typeof g.sdkGameLoadingStop === "function") g.sdkGameLoadingStop();
  } catch (_) {}
}
function cgGameplayStart() { try { cgGame()?.gameplayStart?.(); } catch (_) {} }
function cgGameplayStop() { try { cgGame()?.gameplayStop?.(); } catch (_) {} }
cgInit();
cgLoadingStart();

// No ads in this build (CrazyGames Basic Launch). Mode completion goes
// straight to the results screen. The call sites stay so a future
// CrazyGames ad break can hook in here without touching game flow.
function requestModeCompleteAd() {}

const MODES = {
  regular: { title: "Size It Up", sub: "Match real-world scale.", pill: "7 rounds", kind: "size", bank: "regular" },
  popCulture: { title: "Pop Culture", sub: "Match fictional scale.", pill: "7 rounds", kind: "size", bank: "popCulture" },
  geography: { title: "Geography", sub: "Match geographic scale.", pill: "7 rounds", kind: "size", bank: "geography" },
  weekly: { title: "The Weekly 1K", sub: "Ten mixed rounds. Chase 1,000.", pill: "10 rounds", kind: "weekly" },
  weigh: { title: "Weigh It Up", sub: "Balance real-world weight.", pill: "3 rounds", kind: "weigh", bank: "weigh" },
  daily: { title: "Daily Question", sub: "One question. One guess.", pill: "1 question", kind: "daily", bank: "questions" },
  survival: { title: "Survival Mode", sub: "Estimate fast. Stay alive.", pill: "15 sec", kind: "survival", bank: "questions" },
  endless: { title: "Endless Streak", sub: "Keep going. Three lives.", pill: "Endless", kind: "endless" },
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function obj(index) {
  const o = DATA.objects[index];
  return {
    name: o[0], sub: o[1], realM: o[2], nW: o[3], nH: o[4],
    horiz: !!o[5], pathData: DATA.paths[o[6]], pathOffX: o[7], pathOffY: o[8], fact: o[9],
  };
}
function displayName(o) {
  const name = o.name || "";
  const sub = (o.sub || "").trim();
  if (!sub) return name;
  const bare = sub.replace(/^\(|\)$/g, "");
  if (bare === name || name.includes(bare)) return name;
  return sub.startsWith("(") ? `${name} ${sub}` : `${name} (${sub})`;
}
function trimNum(x) {
  if (x >= 100) return Math.round(x).toLocaleString("en-US");
  if (x >= 10) return (Math.round(x * 10) / 10).toLocaleString("en-US");
  return (Math.round(x * 100) / 100).toLocaleString("en-US");
}
function formatSize(m) {
  if (!Number.isFinite(m)) return "—";
  if (m >= 10000) return `${trimNum(m / 1000)} km`;
  if (m >= 1) return `${trimNum(m)} m`;
  if (m >= 0.01) return `${trimNum(m * 100)} cm`;
  return `${trimNum(m * 1000)} mm`;
}
function formatMass(kg) {
  if (!Number.isFinite(kg)) return "—";
  if (kg >= 1000) return `${trimNum(kg / 1000)} t`;
  if (kg >= 1) return `${trimNum(kg)} kg`;
  if (kg >= 0.001) return `${trimNum(kg * 1000)} g`;
  return `${trimNum(kg * 1e6)} mg`;
}
function formatNumber(n) {
  return Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "—";
}
function humanNumber(n) {
  if (!Number.isFinite(n)) return "—";
  const scales = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
  for (const [v, word] of scales) {
    if (Math.abs(n) >= v) {
      const x = n / v;
      return `${x >= 100 ? Math.round(x) : Math.round(x * 10) / 10} ${word}`;
    }
  }
  return formatNumber(n);
}
function fmtCount(n) {
  if (!Number.isFinite(n)) return "—";
  if (n >= 1e7) return n.toExponential(2);
  if (Number.isInteger(n)) return n.toLocaleString("en-US");
  return (Math.round(n * 100) / 100).toLocaleString("en-US");
}

const ANCHORS = {
  size: [[1,100],[1.06,100],[1.12,90],[1.2,80],[1.35,65],[1.5,53],[2,33],[3,14],[5,0]],
  daily: [[1,100],[1.05,100],[1.1,98],[1.25,94],[1.5,88],[2,80],[3,70],[5,58],[10,42],[25,26],[100,5],[250,0]],
  weigh: [[1,100],[1.1,100],[1.25,97],[1.5,92],[2,85],[3,76],[5,65],[10,50],[20,35],[50,15],[100,0]],
};
function scoreByFactor(guess, actual, anchors) {
  const factor = (!Number.isFinite(guess) || !Number.isFinite(actual) || guess <= 0 || actual <= 0)
    ? Infinity : Math.max(guess, actual) / Math.min(guess, actual);
  if (!Number.isFinite(factor) || factor >= anchors[anchors.length - 1][0]) return 0;
  if (factor <= anchors[1][0]) return 100;
  for (let i = 2; i < anchors.length; i++) {
    if (factor <= anchors[i][0]) {
      const [pf, ps] = anchors[i - 1];
      const [cf, cs] = anchors[i];
      const f = (Math.log(factor) - Math.log(pf)) / (Math.log(cf) - Math.log(pf));
      return Math.max(0, Math.min(99, Math.round(ps + (cs - ps) * f)));
    }
  }
  return 0;
}
function scoreLabel(score) {
  if (score >= 95) return "Unbelievable!";
  if (score >= 80) return "Incredible!";
  if (score >= 60) return "Great estimate!";
  if (score >= 40) return "Decent guess!";
  if (score >= 20) return "In the ballpark";
  return "Way off!";
}
function ordersOff(guess, answer) {
  if (guess <= 0 || answer <= 0) return Infinity;
  return Math.abs(Math.log10(guess) - Math.log10(answer));
}

// Draw without repeats across runs until a bank is exhausted.
const playedStore = (() => {
  let played = {};
  try { played = JSON.parse(localStorage.getItem("size-it-up-played-v1") || "{}"); } catch (_) { played = {}; }
  return {
    draw(bankName, count) {
      const bank = DATA.banks[bankName];
      let seen = new Set(played[bankName] || []);
      let available = bank.map((_, i) => i).filter((i) => !seen.has(i));
      if (available.length < count) {
        seen = new Set();
        available = bank.map((_, i) => i);
      }
      const picked = shuffle(available).slice(0, count);
      picked.forEach((i) => seen.add(i));
      played[bankName] = [...seen];
      try { localStorage.setItem("size-it-up-played-v1", JSON.stringify(played)); } catch (_) {}
      return picked;
    },
  };
})();

// Best score per mode, saved on the device.
const bestStore = (() => {
  let best = {};
  try { best = JSON.parse(localStorage.getItem("size-it-up-best-v1") || "{}"); } catch (_) { best = {}; }
  return {
    get(key) {
      const v = best[key];
      return Number.isFinite(v) ? v : null;
    },
    record(key, score) {
      const prev = Number.isFinite(best[key]) ? best[key] : null;
      const isNew = prev === null ? score > 0 : score > prev;
      if (prev === null || score > prev) {
        best[key] = score;
        try { localStorage.setItem("size-it-up-best-v1", JSON.stringify(best)); } catch (_) {}
      }
      return { best: best[key], isNew };
    },
  };
})();
const MODE_MAX = { regular: 700, popCulture: 700, geography: 700, weigh: 300, daily: 100, weekly: 1000 };
function bestText(key, value) {
  if (value === null || value === undefined) return null;
  if (key === "survival") return `${value} question${value === 1 ? "" : "s"}`;
  if (key === "endless") return `${value} streak`;
  return MODE_MAX[key] ? `${value} / ${MODE_MAX[key]}` : `${value}`;
}
function homeBestLine(key) {
  const text = bestText(key, bestStore.get(key));
  return text ? `<span class="best-line">Best: ${text}</span>` : "";
}
function endBestLine(key, recorded) {
  return `<p class="best-line end">Best: ${bestText(key, recorded.best)}${recorded.isNew ? ` <span class="new-best">New best!</span>` : ""}</p>`;
}

function silhouetteSvg(o, color, className = "") {
  const offX = o.pathOffX || 0;
  const offY = o.pathOffY || 0;
  return `<svg class="${className}" viewBox="${offX} ${offY} ${o.nW} ${o.nH}" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="${o.pathData}" fill="${color}"></path></svg>`;
}
function shapeGroup(o, x, scale, color, opacity = 1, id = "") {
  const offX = o.pathOffX || 0;
  const offY = o.pathOffY || 0;
  return `<g ${id ? `id="${id}"` : ""} transform="translate(${x} ${GROUND}) scale(${scale}) translate(${-offX} ${-(offY + o.nH)})" opacity="${opacity}"><path d="${o.pathData}" fill="${color}"></path></g>`;
}
let activePlay = false;
let paused = false;
let cancelActiveDrag = null;
function setScreen(html, showHome = true) {
  stopSurvivalTimer();
  cancelActiveDrag = null;
  keyHandler = null;
  app.innerHTML = html;
  homeBtn.hidden = !showHome;
  window.scrollTo({ top: 0, behavior: "auto" });
}
function modeHead(mode, instruction) {
  return `<div class="mode-head"><h1>${esc(mode.title)}</h1><p>${esc(instruction)}</p></div>`;
}
function roundLine(current, totalRounds, score) {
  if (run && run.key === "endless") {
    const hearts = "♥".repeat(run.lives) + "♡".repeat(Math.max(0, 3 - run.lives));
    return `<p class="round-line">Streak <b>${run.streak}</b><span style="margin:0 12px"></span><span class="life">${hearts}</span><span style="margin:0 12px"></span>Score <b>${score}</b></p>`;
  }
  return `<p class="round-line">Round <b>${Math.min(current, totalRounds)}</b> / ${totalRounds}<span style="margin:0 12px"></span>Score <b>${score}</b></p>`;
}

function showHome() {
  activePlay = false;
  cgGameplayStop();
  if (!cgLoadingReported) { cgLoadingReported = true; cgLoadingStop(); }
  const sample = (bank, i) => DATA.banks[bank][i % DATA.banks[bank].length];
  const bigCard = (key, i) => {
    const mode = MODES[key];
    const round = sample(mode.bank, i);
    const ref = obj(round[1]);
    const target = obj(round[0]);
    return `<button class="mode-card" type="button" data-mode="${key}">
      <span class="pill">${mode.pill}</span>
      <span class="card-art"><span class="sil">${silhouetteSvg(ref, "currentColor")}</span><span class="arrow">→</span><span class="sil red">${silhouetteSvg(target, "currentColor")}</span></span>
      <h2>${mode.title}</h2><p>${mode.sub}</p>${homeBestLine(key)}
      <span class="card-foot"><span></span><span class="play-pill">Play →</span></span>
    </button>`;
  };
  const icons = {
    weekly: `<span class="small-art">1000</span>`,
    weigh: `<span class="small-art"><svg viewBox="0 0 48 48"><path d="M24 7v30M10 13h28M10 13l-6 12h12zM38 13l-6 12h12zM16 41h16"/></svg></span>`,
    daily: `<span class="small-art"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17"/><path d="M19 18a5 5 0 1 1 7 4c-1.4.8-2 1.6-2 4M24 34h.1"/></svg></span>`,
    survival: `<span class="small-art"><svg viewBox="0 0 48 48"><path d="M24 40S7 29 7 17a9 9 0 0 1 17-4 9 9 0 0 1 17 4c0 12-17 23-17 23z"/></svg></span>`,
    endless: `<span class="small-art">∞</span>`,
  };
  const smallCard = (key) => {
    const mode = MODES[key];
    return `<button class="mode-card small" type="button" data-mode="${key}">
      <span class="pill">${mode.pill}</span>${icons[key]}
      <h2>${mode.title}</h2><p>${mode.sub}</p>${homeBestLine(key)}
      <span class="card-foot"><span></span><span class="round-arrow">→</span></span>
    </button>`;
  };
  setScreen(`
    <section class="hero">
      <h1>Size It Up</h1>
      <p>Free estimation games about the size of things. Resize silhouettes, balance impossible weights, and guess numbers too large to picture.</p>
    </section>
    <p class="eyebrow">Size It Up</p>
    <div class="big-grid">${bigCard("regular", 4)}${bigCard("popCulture", 9)}${bigCard("geography", 2)}</div>
    <p class="eyebrow muted">More ways to play</p>
    <div class="small-grid">${smallCard("weekly")}${smallCard("weigh")}${smallCard("daily")}${smallCard("survival")}${smallCard("endless")}</div>
  `, false);
  app.querySelectorAll("[data-mode]").forEach((el) => {
    el.addEventListener("click", () => startMode(el.dataset.mode));
  });
}

let run = null;
function startMode(key) {
  if (key === "survival") return showSurvivalStart();
  const mode = MODES[key];
  if (mode.kind === "endless") {
    run = { key, mode, queue: [], index: 0, results: [], lives: 3, streak: 0, bestStreak: 0 };
    cgGameplayStart();
    drawEndlessNext();
    return;
  }
  let queue = [];
  if (mode.kind === "size") {
    queue = playedStore.draw(mode.bank, 7).map((i) => ({ type: "size", bank: mode.bank, index: i }));
  } else if (mode.kind === "weigh") {
    queue = playedStore.draw("weigh", 3).map((i) => ({ type: "weigh", index: i }));
  } else if (mode.kind === "daily") {
    queue = playedStore.draw("questions", 1).map((i) => ({ type: "question", index: i }));
  } else if (mode.kind === "weekly") {
    const sizeItems = [
      ...playedStore.draw("regular", 2).map((i) => ({ type: "size", bank: "regular", index: i })),
      ...playedStore.draw("popCulture", 2).map((i) => ({ type: "size", bank: "popCulture", index: i })),
      ...playedStore.draw("geography", 2).map((i) => ({ type: "size", bank: "geography", index: i })),
    ];
    queue = shuffle([
      ...sizeItems,
      ...playedStore.draw("weigh", 2).map((i) => ({ type: "weigh", index: i })),
      ...playedStore.draw("questions", 2).map((i) => ({ type: "question", index: i })),
    ]);
  }
  run = { key, mode, queue, index: 0, results: [] };
  cgGameplayStart();
  renderCurrent();
}
// --- Endless Streak: rounds keep coming until 3 lives are gone.
// Score 50+ keeps the streak alive, below 50 costs a life. This is the
// long-session mode: a normal 7-round run ends in 1-3 minutes, a streak
// run keeps players in for 10+ minutes.
function drawEndlessItem() {
  const roll = Math.random();
  if (roll < 0.55) {
    const banks = ["regular", "popCulture", "geography"];
    const bank = banks[Math.floor(Math.random() * banks.length)];
    return { type: "size", bank, index: playedStore.draw(bank, 1)[0] };
  }
  if (roll < 0.75) return { type: "weigh", index: playedStore.draw("weigh", 1)[0] };
  return { type: "question", index: playedStore.draw("questions", 1)[0] };
}
function drawEndlessNext() {
  run.queue.push(drawEndlessItem());
  renderCurrent();
}
function finishEndlessRound(result) {
  run.results.push(result);
  if (result.score >= 50) {
    run.streak += 1;
    run.bestStreak = Math.max(run.bestStreak, run.streak);
  } else {
    run.lives -= 1;
    run.streak = 0;
  }
  if (run.lives <= 0) return showEndlessEnd();
  run.index += 1;
  drawEndlessNext();
}
function showEndlessEnd() {
  activePlay = false;
  cgGameplayStop();
  const total = runScore();
  const rounds = run.results.length;
  const recorded = bestStore.record("endless", run.bestStreak);
  const rows = run.results.map((r, i) => `
    <div class="round-row"><span>Round ${i + 1}</span><span class="bar"><i style="width:${r.score}%"></i></span><em>${esc(r.label)} · ${esc(r.detail || "")}</em><b>${r.score}</b></div>`).join("");
  setScreen(`
    ${modeHead(run.mode, "Out of lives — run over.")}
    <div class="shell"><div class="card end-card">
      <h2>Your streak run</h2>
      <div class="round-rows">${rows}</div>
      <div class="final">
        <div class="total">${total}</div>
        <div class="outof">${rounds} rounds · Best streak ${run.bestStreak}</div>
        ${endBestLine("endless", recorded)}
        <div class="score-bar"><i style="width:${Math.min(100, run.bestStreak / 20 * 100)}%"></i></div>
        <p>Score 50 or more to keep your streak alive. Three misses and the run ends.</p>
        <button class="action" id="playAgain" type="button">Play again</button>
      </div>
      ${moreGames(run.key)}
      ${visitBlock()}
    </div></div>
  `);
  wireEndButtons(run.key);
  requestModeCompleteAd();
}
function runScore() {
  return run.results.reduce((sum, r) => sum + r.score, 0);
}
function finishRound(result) {
  if (run.key === "endless") return finishEndlessRound(result);
  run.results.push(result);
  run.index += 1;
  if (run.index >= run.queue.length) showEndScreen();
  else renderCurrent();
}
function renderCurrent() {
  activePlay = true;
  const item = run.queue[run.index];
  if (item.type === "size") renderSizeRound(item);
  else if (item.type === "weigh") renderWeighRound(item);
  else renderQuestionRound(item);
}
function instructionFor(item) {
  if (item.type === "size") return "Drag the red silhouette up or down to resize it to its real-world scale. Use + / − or the arrow keys to fine-tune, Enter to lock in.";
  if (item.type === "weigh") return "Balance the reference using the right number of matching objects.";
  return run.key === "daily" ? "Estimate one huge number. The closer your order of magnitude, the higher your score." : "Estimate the number as closely as you can.";
}

// Press-and-hold repeating step button (also keyboard-click friendly).
function wireStepButton(btn, step) {
  if (!btn) return;
  let delay = null;
  let repeat = null;
  const stop = () => { clearTimeout(delay); clearInterval(repeat); delay = repeat = null; };
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    step();
    delay = setTimeout(() => { repeat = setInterval(step, 70); }, 380);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, stop));
  btn.addEventListener("click", (e) => { if (e.detail === 0) step(); });
}

function renderSizeRound(item) {
  const round = DATA.banks[item.bank][item.index];
  const target = obj(round[0]);
  const ref = obj(round[1]);
  const axisPx = (o, s) => (o.horiz ? o.nW : o.nH) * s;
  const fitScale = (o) => Math.min(132 / o.nH, 200 / o.nW);
  const ppm = axisPx(ref, fitScale(ref)) / ref.realM;
  const correctScale = (ppm * target.realM) / (target.horiz ? target.nW : target.nH);
  const initialScale = axisPx(ref, fitScale(ref)) / (target.horiz ? target.nW : target.nH);
  let scale = initialScale;
  let targetX = TARGET_X;
  let targetY = 0;
  let zoom = 1;
  let phase = "play";
  let fitBoth = false;
  let view = null;
  let raf = null;
  let nextReady = true;
  let result = null;
  const axisWord = target.horiz ? "length" : "height";
  const refAxisWord = ref.horiz ? "Length" : "Height";
  const maxScale = Math.max(initialScale, correctScale) * 10;
  function adjustScale(factor) {
    if (phase !== "play") return;
    scale = Math.max(.0005, Math.min(maxScale, scale * factor));
    draw();
  }

  setScreen(`
    ${modeHead(run.mode, instructionFor(item))}
    <div class="shell">
      ${roundLine(run.index + 1, run.queue.length, runScore())}
      <div class="board" id="sizeBoard" tabindex="0" role="application" aria-label="Size It Up board — drag the red silhouette up or down to resize it">
        <svg id="sizeSvg" viewBox="0 0 840 510" aria-hidden="true"></svg>
        <div id="sizeOverlay"></div>
      </div>
      <div class="below">
        <div class="names">
          <p>Reference: <b style="color:${REF_COLOR}">${esc(displayName(ref))}</b> <span class="muted">(${refAxisWord} to scale)</span></p>
          <p><b style="color:${PLAYER_COLOR}">${esc(displayName(target))}</b> <span class="muted">(Adjust the ${axisWord})</span></p>
          <p class="fact" id="sizeFact" hidden></p>
        </div>
        <div id="sizeAction"></div>
      </div>
    </div>
  `);

  const svg = document.getElementById("sizeSvg");
  const board = document.getElementById("sizeBoard");
  const overlay = document.getElementById("sizeOverlay");
  const action = document.getElementById("sizeAction");

  function metrics() {
    const refW = ref.nW * fitScale(ref);
    const refH = ref.nH * fitScale(ref);
    const tgtW = target.nW * scale;
    const tgtH = target.nH * scale;
    const ghostW = target.nW * correctScale;
    const ghostH = target.nH * correctScale;
    const sceneW = Math.max(REF_X + refW, targetX + tgtW) + 20;
    const sceneH = Math.max(refH, tgtH) + 60;
    const fit = Math.min(1, 820 / sceneW, 470 / sceneH);
    const vs = fit * zoom;
    const playView = { s: vs, tx: (840 - sceneW * vs) / 2, ty: 500 - (GROUND + 40) * vs };
    const answerS = Math.max(0.08, Math.min(5, 250 / ghostH, 340 / ghostW));
    const answerView = { s: answerS, tx: 420 - (targetX + ghostW / 2) * answerS, ty: 448 - GROUND * answerS };
    const bothMaxX = Math.max(REF_X + refW, targetX + Math.max(tgtW, ghostW)) + 10;
    const bothTopH = Math.max(refH, tgtH, ghostH);
    const bothS = Math.min(1, 820 / (bothMaxX - (REF_X - 10)), 440 / (bothTopH + 60));
    const bothView = { s: bothS, tx: 420 - ((REF_X - 10 + bothMaxX) / 2) * bothS, ty: 470 - GROUND * bothS };
    return { refW, refH, tgtW, tgtH, ghostW, ghostH, playView, answerView, bothView, bothS, answerS };
  }
  function draw() {
    const m = metrics();
    const active = phase === "play" ? m.playView : (view || m.answerView);
    svg.innerHTML = `
      <g transform="translate(${active.tx} ${active.ty}) scale(${active.s})">
        <rect x="-2000" y="${GROUND}" width="5000" height="${510 - GROUND}" fill="rgba(120,78,53,.07)"></rect>
        <line x1="-2000" y1="${GROUND}" x2="3000" y2="${GROUND}" stroke="${PLAYER_COLOR}" stroke-width="2" opacity=".55"></line>
        <line x1="${REF_X + m.refW + 10}" y1="${GROUND - m.refH}" x2="${REF_X + m.refW + 10}" y2="${GROUND}" stroke="#8b817a" stroke-width="1.5" stroke-dasharray="3 5"></line>
        ${shapeGroup(ref, REF_X, fitScale(ref), REF_COLOR)}
        <g transform="translate(0 ${targetY})">${shapeGroup(target, targetX, scale, PLAYER_COLOR)}</g>
        ${phase === "reveal" ? shapeGroup(target, targetX, correctScale, GHOST_COLOR, .62) : ""}
        ${phase === "play" ? `
          <g transform="translate(${targetX + m.tgtW} ${GROUND + targetY - m.tgtH})" style="cursor:nwse-resize">
            <rect x="-12" y="-12" width="24" height="24" rx="7" fill="#fffaf4" stroke="#d8c3a5" stroke-width="1.5"></rect>
            <path d="M-5.5 1.5 V5.5 H-1.5 M5.5 -1.5 V-5.5 H1.5 M-5.5 5.5 L5.5 -5.5" stroke="#97754d" stroke-width="1.8" fill="none" stroke-linecap="round"></path>
          </g>` : ""}
      </g>`;
    if (phase === "play") {
      overlay.innerHTML = `<div class="zoom-tools">
        <button class="zoom-btn" id="zoomIn" type="button" aria-label="Zoom in">＋</button>
        <button class="zoom-btn" id="zoomOut" type="button" aria-label="Zoom out">−</button>
      </div>`;
      document.getElementById("zoomIn").onclick = () => { zoom = Math.min(2.5, zoom * 1.25); draw(); };
      document.getElementById("zoomOut").onclick = () => { zoom = Math.max(.5, zoom / 1.25); draw(); };
      action.innerHTML = `<div class="size-controls">
        <button class="step-btn" id="sizeMinus" type="button" aria-label="Make smaller">−</button>
        <button class="step-btn" id="sizePlus" type="button" aria-label="Make bigger">+</button>
        <button class="action" id="lockBtn" type="button">Lock In</button>
      </div>`;
      document.getElementById("lockBtn").onclick = lockIn;
      wireStepButton(document.getElementById("sizeMinus"), () => adjustScale(1 / 1.03));
      wireStepButton(document.getElementById("sizePlus"), () => adjustScale(1.03));
    } else if (result) {
      overlay.innerHTML = `
        ${m.bothS < m.answerS * .985 ? `<button class="fit-btn" id="fitBtn" type="button">${fitBoth ? "True size" : "Fit both"}</button>` : ""}
        <div class="reveal-score">
          <div><span class="num" id="countScore">0</span><span class="of"> / 100</span></div>
          <p>Your Answer: <b>${formatSize(result.guess)}</b></p>
          <p>Actual: <b>${formatSize(target.realM)}</b> (${axisWord})</p>
          <p>Off by ${result.offBy}%</p>
        </div>`;
      countUp(document.getElementById("countScore"), result.score, 650);
      const fitBtn = document.getElementById("fitBtn");
      if (fitBtn) fitBtn.onclick = () => {
        fitBoth = !fitBoth;
        animateView(fitBoth ? metrics().bothView : metrics().answerView);
      };
      action.innerHTML = `<button class="action" id="nextBtn" type="button" ${nextReady ? "" : "disabled"}>${run.index + 1 >= run.queue.length ? "See Final Score 🏆" : "Next Round →"}</button>`;
      document.getElementById("nextBtn").onclick = () => finishRound(result);
      if (target.fact) {
        const fact = document.getElementById("sizeFact");
        fact.hidden = false;
        fact.textContent = target.fact;
      }
    }
  }
  function animateView(targetView) {
    cancelAnimationFrame(raf);
    const start = view || metrics().answerView;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 550);
      const e = 1 - Math.pow(1 - k, 3);
      view = {
        s: start.s + (targetView.s - start.s) * e,
        tx: start.tx + (targetView.tx - start.tx) * e,
        ty: start.ty + (targetView.ty - start.ty) * e,
      };
      draw();
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function toScene(e) {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const v = phase === "play" ? metrics().playView : (view || metrics().answerView);
    return { x: (p.x - v.tx) / v.s, y: (p.y - v.ty) / v.s };
  }
  let drag = null;
  cancelActiveDrag = () => { drag = null; };
  svg.addEventListener("pointerdown", (e) => {
    if (phase !== "play") return;
    board.focus({ preventScroll: true });
    const p = toScene(e);
    const m = metrics();
    const pointers = { ...(drag?.pointers || {}), [e.pointerId]: p };
    if (Object.keys(pointers).length === 2) {
      const [a, b] = Object.values(pointers);
      drag = {
        pointers, mode: "pinch",
        startScale: scale,
        startPairDist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      };
    } else {
      // Drag anywhere on the target silhouette (expanded hit box) resizes
      // it by vertical movement: drag up = bigger, drag down = smaller.
      const pad = 36 / Math.max(metrics().playView.s, .2);
      const onTarget =
        p.x >= targetX - pad && p.x <= targetX + m.tgtW + pad &&
        p.y >= GROUND + targetY - m.tgtH - pad && p.y <= GROUND + targetY + pad;
      if (!onTarget) return;
      drag = {
        pointers, mode: "resize",
        startScale: scale, startY: p.y, startPairDist: null,
      };
    }
    svg.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  svg.addEventListener("pointermove", (e) => {
    if (!drag || phase !== "play") return;
    const p = toScene(e);
    drag.pointers[e.pointerId] = p;
    const pts = Object.values(drag.pointers);
    if (pts.length === 2 && drag.startPairDist) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      scale = Math.max(.0005, Math.min(maxScale, drag.startScale * (dist / drag.startPairDist)));
    } else if (pts.length === 1 && drag.mode === "resize") {
      scale = Math.max(.0005, Math.min(maxScale, drag.startScale * Math.exp((drag.startY - p.y) / 170)));
    }
    draw();
    e.preventDefault();
  });
  const endPointer = (e) => {
    if (drag) delete drag.pointers[e.pointerId];
    if (drag && Object.keys(drag.pointers).length === 0) drag = null;
  };
  svg.addEventListener("pointerup", endPointer);
  svg.addEventListener("pointercancel", endPointer);
  keyHandler = (e) => {
    const step = e.shiftKey ? 1.15 : 1.04;
    if (phase === "play") {
      if (e.key === "ArrowRight" || e.key === "ArrowUp") { adjustScale(step); e.preventDefault(); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { adjustScale(1 / step); e.preventDefault(); }
      else if (e.key === "Enter" && e.target?.id !== "sizePlus" && e.target?.id !== "sizeMinus"
               && e.target?.id !== "zoomIn" && e.target?.id !== "zoomOut") { lockIn(); e.preventDefault(); }
    } else if (phase === "reveal" && e.key === "Enter" && nextReady) {
      finishRound(result);
      e.preventDefault();
    }
  };
  function lockIn() {
    const guess = axisPx(target, scale) / ppm;
    const score = scoreByFactor(guess, target.realM, ANCHORS.size);
    const offBy = Math.round(Math.abs(axisPx(target, scale) - target.realM * ppm) / (target.realM * ppm) * 100);
    result = { score, guess, offBy, label: displayName(target), detail: `${formatSize(guess)} vs ${formatSize(target.realM)}` };
    targetY = 0;
    phase = "reveal";
    nextReady = false;
    const from = metrics().playView;
    view = from;
    draw();
    animateView(metrics().answerView);
    setTimeout(() => { nextReady = true; draw(); }, 900);
  }
  draw();
  board.focus({ preventScroll: true });
}

function countUp(el, target, duration = 650) {
  if (!el) return;
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / duration);
    el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3)));
    if (k < 1 && document.body.contains(el)) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function panShape(o, cx, baseY, color) {
  const s = Math.min(118 / o.nH, 176 / o.nW);
  return `<g transform="translate(${cx} ${baseY}) scale(${s}) translate(${-(o.pathOffX || 0) - o.nW / 2} ${-((o.pathOffY || 0) + o.nH)})"><path d="${o.pathData}" fill="${color}"></path></g>`;
}
function renderWeighRound(item) {
  const round = DATA.banks.weigh[item.index];
  const target = obj(round[0]);
  const ref = obj(round[1]);
  const refQty = round[2] || 1;
  const sol = { correct: round[3], refMass: round[4], targetMass: round[5], tolerance: round[6] ?? 10, fact: round[7] };
  let phase = "play";
  let result = null;
  let nextReady = true;
  const PIVOT = { x: 420, y: 132 };

  setScreen(`
    ${modeHead(run.mode, instructionFor(item))}
    <div class="shell">
      ${roundLine(run.index + 1, run.queue.length, runScore())}
      <p style="text-align:center;color:var(--muted);font-size:13px;margin:-4px 0 12px">${run.results.length} rounds locked.</p>
      <div class="board weigh-board" style="touch-action:auto">
        <svg viewBox="0 0 840 470" aria-hidden="true">
          <rect x="0" y="420" width="840" height="50" fill="rgba(120,78,53,.07)"></rect>
          <line x1="0" y1="420" x2="840" y2="420" stroke="${PLAYER_COLOR}" stroke-width="2" opacity=".55"></line>
          <path d="M${PIVOT.x - 10} 420 L${PIVOT.x - 4} ${PIVOT.y + 8} L${PIVOT.x + 4} ${PIVOT.y + 8} L${PIVOT.x + 10} 420 Z" fill="#8a6d4f"></path>
          <rect x="${PIVOT.x - 70}" y="412" width="140" height="9" rx="4" fill="#8a6d4f"></rect>
          <g id="beam" style="transform:rotate(-5deg);transform-origin:${PIVOT.x}px ${PIVOT.y}px;transition:transform .9s cubic-bezier(.22,1,.36,1)">
            <rect x="150" y="${PIVOT.y - 6}" width="540" height="12" rx="6" fill="#6d5138"></rect>
            <line x1="185" y1="${PIVOT.y}" x2="185" y2="196" stroke="#6d5138" stroke-width="3"></line>
            <line x1="185" y1="196" x2="105" y2="214" stroke="#6d5138" stroke-width="3"></line>
            <line x1="185" y1="196" x2="265" y2="214" stroke="#6d5138" stroke-width="3"></line>
            <path d="M100 214 Q185 236 270 214 L262 226 Q185 246 108 226 Z" fill="#97754d"></path>
            ${panShape(ref, 185, 212, REF_COLOR)}
            <text x="282" y="196" font-family="monospace" font-weight="800" font-size="21" fill="${REF_COLOR}">× ${fmtCount(refQty)}</text>
            <line x1="655" y1="${PIVOT.y}" x2="655" y2="196" stroke="#6d5138" stroke-width="3"></line>
            <line x1="655" y1="196" x2="575" y2="214" stroke="#6d5138" stroke-width="3"></line>
            <line x1="655" y1="196" x2="735" y2="214" stroke="#6d5138" stroke-width="3"></line>
            <path d="M570 214 Q655 236 740 214 L732 226 Q655 246 578 226 Z" fill="#97754d"></path>
            ${panShape(target, 655, 212, PLAYER_COLOR)}
            <g id="weighCounts"></g>
          </g>
          <circle cx="${PIVOT.x}" cy="${PIVOT.y}" r="13" fill="#54382a" stroke="#fdfaf4" stroke-width="3"></circle>
        </svg>
        <div id="weighOverlay"></div>
      </div>
      <div class="below">
        <div class="names">
          <p>Reference: <b style="color:${REF_COLOR}">${fmtCount(refQty)}× ${esc(displayName(ref))}</b> <span class="muted">(Weight to scale)</span></p>
          <p><b style="color:${PLAYER_COLOR}">${esc(displayName(target))}</b> <span class="muted">(Adjust the quantity)</span></p>
          <p class="fact" id="weighFact" hidden></p>
        </div>
        <div id="weighAction"></div>
      </div>
    </div>
  `);
  const overlay = document.getElementById("weighOverlay");
  const action = document.getElementById("weighAction");
  function drawPlay() {
    overlay.innerHTML = `<label class="weigh-input"><span>×</span><input id="weighInput" type="number" min="0" inputmode="numeric" placeholder="0" aria-label="Number of ${esc(target.name)}s"></label>`;
    action.innerHTML = `<div class="size-controls">
        <button class="step-btn" id="weighMinus" type="button" aria-label="Fewer">−</button>
        <button class="step-btn" id="weighPlus" type="button" aria-label="More">+</button>
        <button class="action" id="weighLock" type="button" disabled>Lock In</button>
      </div>`;
    const input = document.getElementById("weighInput");
    const lockBtn = document.getElementById("weighLock");
    const syncLock = () => { lockBtn.disabled = !(Math.floor(Number(input.value) || 0) > 0); };
    const stepCount = (dir) => {
      if (phase !== "play") return;
      const cur = Math.floor(Number(input.value) || 0);
      const delta = Math.max(1, Math.round(cur * .1)) * dir;
      input.value = Math.max(1, cur + delta);
      syncLock();
    };
    input.addEventListener("input", syncLock);
    wireStepButton(document.getElementById("weighMinus"), () => stepCount(-1));
    wireStepButton(document.getElementById("weighPlus"), () => stepCount(1));
    keyHandler = (e) => {
      if (phase === "play") {
        if (e.key === "ArrowUp" || e.key === "ArrowRight") { stepCount(1); e.preventDefault(); }
        else if (e.key === "ArrowDown" || e.key === "ArrowLeft") { stepCount(-1); e.preventDefault(); }
        else if (e.key === "Enter" && e.target?.id !== "weighPlus" && e.target?.id !== "weighMinus") { lock(); e.preventDefault(); }
      } else if (phase === "reveal" && e.key === "Enter" && nextReady) {
        finishRound(result);
        e.preventDefault();
      }
    };
    lockBtn.onclick = lock;
    setTimeout(() => input.focus({ preventScroll: true }), 50);
  }
  function lock() {
    const input = document.getElementById("weighInput");
    const guess = Math.max(0, Math.floor(Number(input?.value) || 0));
    if (!(guess > 0) || phase !== "play") return;
    const score = scoreByFactor(guess, sol.correct, ANCHORS.weigh);
    const offBy = Math.round(Math.abs(guess - sol.correct) / sol.correct * 1000) / 10;
    result = { score, guess, offBy, label: displayName(target), detail: `× ${fmtCount(guess)} vs × ${fmtCount(Math.round(sol.correct))}` };
    phase = "weighing";
    overlay.innerHTML = `<p class="weigh-count">× <span id="dispCount">0</span></p>`;
    action.innerHTML = `<button class="action" type="button" disabled>Weighing…</button>`;
    const ratio = guess / sol.correct;
    const tilt = Math.max(-11, Math.min(11, Math.log2(Math.max(.01, ratio)) * 4));
    document.getElementById("beam").style.transform = `rotate(${tilt}deg)`;
    const disp = document.getElementById("dispCount");
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 1050);
      disp.textContent = fmtCount(Math.round(guess * (1 - Math.pow(1 - k, 2))));
      if (k < 1) requestAnimationFrame(step);
      else reveal();
    };
    requestAnimationFrame(step);
  }
  function reveal() {
    phase = "reveal";
    nextReady = false;
    const verdict = result.offBy <= sol.tolerance
      ? "Balanced — excellent estimate!"
      : result.guess < sol.correct ? "Too light — the reference side wins." : "Too heavy — your side wins.";
    document.getElementById("weighCounts").innerHTML = `
      <text x="655" y="268" text-anchor="middle" font-family="monospace" font-weight="700" font-size="19" fill="#8b817a">× ${fmtCount(Math.round(sol.correct))}</text>
      <text x="655" y="294" text-anchor="middle" font-family="monospace" font-weight="800" font-size="19" fill="${PLAYER_COLOR}">× ${fmtCount(result.guess)}</text>`;
    overlay.innerHTML = `
      <div class="weigh-reveal">
        <div><span class="num" id="weighScore">0</span><span style="font-weight:900;color:#7a4a3a"> / 100</span></div>
        <p>Actual: <b>× ${fmtCount(Math.round(sol.correct))}</b></p>
        <p>Off by: <b>${result.offBy}%</b></p>
        <p><b>${verdict}</b></p>
      </div>
      <p class="weigh-equation">${refQty} × ${formatMass(sol.refMass)} ÷ ${formatMass(sol.targetMass)} ≈ ${fmtCount(Math.round(sol.correct))} ${esc(target.name.toLowerCase())}s balance ${refQty} × ${esc(ref.name)}</p>`;
    countUp(document.getElementById("weighScore"), result.score, 650);
    if (sol.fact) {
      const fact = document.getElementById("weighFact");
      fact.hidden = false;
      fact.textContent = sol.fact;
    }
    const drawAction = () => {
      action.innerHTML = `<button class="action" id="weighNext" type="button" ${nextReady ? "" : "disabled"}>${run.index + 1 >= run.queue.length ? "See Final Score" : "Next Round →"}</button>`;
      document.getElementById("weighNext").onclick = () => finishRound(result);
    };
    drawAction();
    setTimeout(() => { nextReady = true; drawAction(); }, 900);
  }
  drawPlay();
}

function questionFrom(index) {
  const q = DATA.banks.questions[index];
  return { question: q[0], answer: q[1], unit: q[2], methodology: q[3], funFact: q[4], scoringVersion: q[5] };
}
function estimateControls(idPrefix, unit, multLabels) {
  return `
    <div class="estimate-preview" id="${idPrefix}Preview" hidden><span>Your estimate</span><b></b></div>
    <div class="input-wrap">
      <input class="estimate-input" id="${idPrefix}Input" type="text" inputmode="numeric" placeholder="Your estimate..." aria-label="Your estimate" autocomplete="off">
      <span class="unit-chip">${esc(unit)}</span>
    </div>
    <div class="mults">${multLabels.map(([label, f]) => `<button type="button" data-mult="${f}" disabled>${label}</button>`).join("")}</div>`;
}
function wireEstimate(idPrefix, unit, onSubmit) {
  const input = document.getElementById(`${idPrefix}Input`);
  const preview = document.getElementById(`${idPrefix}Preview`);
  const mults = [...document.querySelectorAll(`#${idPrefix}Box .mults button, .mults button`)];
  const guess = () => Math.max(0, Math.floor(parseFloat(String(input.value).replace(/[^0-9.]/g, "")) || 0));
  function refresh() {
    const g = guess();
    preview.hidden = !(g > 0);
    if (g > 0) preview.querySelector("b").innerHTML = `${humanNumber(g)} <small class="muted">${esc(unit)}</small>`;
    mults.forEach((b) => { b.disabled = !(g > 0); });
    return g;
  }
  input.addEventListener("input", () => {
    input.value = input.value.replace(/[^0-9]/g, "");
    if (input.value) input.value = formatNumber(parseInt(input.value, 10) || 0);
    refresh();
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && guess() > 0) onSubmit(guess()); });
  mults.forEach((b) => b.addEventListener("click", () => {
    const g = guess();
    if (g > 0) {
      input.value = formatNumber(Math.floor(g * Number(b.dataset.mult)));
      refresh();
      input.focus();
    }
  }));
  setTimeout(() => input.focus({ preventScroll: true }), 50);
  return { guess, input };
}

function renderQuestionRound(item) {
  const q = questionFrom(item.index);
  setScreen(`
    ${modeHead(run.mode, instructionFor(item))}
    <div class="shell narrow"><div class="card">
      ${run.queue.length > 1 || run.key === "endless" ? roundLine(run.index + 1, run.queue.length, runScore()) : ""}
      <p class="unit-label">${esc(q.unit)}</p>
      <h2 class="question">${esc(q.question)}</h2>
      <div id="qBox">
        ${estimateControls("q", q.unit, [["×1K",1e3],["×1M",1e6],["×1B",1e9],["×1T",1e12],["×1Q",1e15]])}
        <button class="action wide mt" id="qLock" type="button" disabled>Lock In →</button>
      </div>
      <div id="qResult"></div>
    </div></div>
  `);
  const lockBtn = document.getElementById("qLock");
  let submitted = false;
  const controls = wireEstimate("q", q.unit, submit);
  document.getElementById("qInput").addEventListener("input", () => { lockBtn.disabled = !(controls.guess() > 0); });
  lockBtn.onclick = () => submit(controls.guess());
  keyHandler = (e) => {
    if (submitted) {
      if (e.key === "Enter") { document.getElementById("qNext")?.click(); e.preventDefault(); }
      return;
    }
    if (e.key.startsWith("Arrow")) {
      const dir = (e.key === "ArrowUp" || e.key === "ArrowRight") ? 1 : -1;
      const cur = controls.guess();
      const next = cur > 0 ? Math.max(1, Math.round(cur * (dir > 0 ? 1.1 : 1 / 1.1))) : 100;
      const input = document.getElementById("qInput");
      input.value = formatNumber(next);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      e.preventDefault();
    }
  };
  function submit(guess) {
    if (submitted || !(guess > 0)) return;
    submitted = true;
    const score = scoreByFactor(guess, q.answer, ANCHORS.daily);
    const off = ordersOff(guess, q.answer);
    const result = { score, guess, label: "Daily Question", detail: `${humanNumber(guess)} vs ${humanNumber(q.answer)} ${q.unit}` };
    document.getElementById("qBox").hidden = true;
    const color = score >= 60 ? "#1d9e62" : "#b3352b";
    document.getElementById("qResult").innerHTML = `
      <p class="result-label" style="color:${color}">${scoreLabel(score)}</p>
      <p class="big-score"><span id="qScore">0</span><small> / 100</small></p>
      <div class="score-bar"><i style="width:${score}%;background:${score >= 60 ? "#1d9e62" : "#cc272e"}"></i></div>
      <div class="compare">
        <div><span>Your guess</span><b style="color:${color}">${humanNumber(guess)}</b><small>${esc(q.unit)}</small></div>
        <div><span>Actual answer</span><b>${humanNumber(q.answer)}</b><small>${esc(q.unit)}</small></div>
      </div>
      <p style="text-align:center;color:var(--muted)">${Number.isFinite(off) && off > .005 ? `${off.toFixed(2)} orders of magnitude off` : "Right on the money."}</p>
      ${(q.funFact || q.methodology) ? `<div class="behind"><h3>Behind the answer</h3>
        ${q.funFact ? `<p><b style="color:var(--foreground)">Fun fact:</b> ${esc(q.funFact)}</p>` : ""}
        ${q.methodology ? `<p>${esc(q.methodology)}</p>` : ""}
      </div>` : ""}
      <button class="action wide mt" id="qNext" type="button">${run.index + 1 >= run.queue.length ? "See Final Score" : "Next Round →"}</button>`;
    countUp(document.getElementById("qScore"), score, 800);
    document.getElementById("qNext").onclick = () => finishRound(result);
  }
}

function endMessage(key, total, max) {
  if (key === "survival") return "Every question sharpened your instincts.";
  const ratio = max ? total / max : 0;
  if (ratio >= .72) return "Superb — your sense of scale is elite.";
  if (ratio >= .54) return "Strong work — a well-trained eye for scale.";
  if (ratio >= .36) return "A mixed set — your eye for scale is warming up.";
  return "A tricky set — every round trains your eye for scale.";
}
function moreGames(currentKey) {
  return `<p class="more-title">Play more games</p><div class="more-grid">
    ${Object.entries(MODES).filter(([key]) => key !== currentKey).map(([key, mode]) =>
      `<button type="button" data-more="${key}">${mode.title}</button>`).join("")}
  </div>`;
}
function visitBlock() {
  // Branding only. CrazyGames bans linking out to a playable web version
  // of the same game, so the end screens carry no link and no site URL.
  return `<div class="visit">
    <img src="logo.png" alt="">
    <h3>Size It Up</h3>
    <p>Free daily estimation games. New puzzles every day.</p>
  </div>`;
}
function wireEndButtons(currentKey) {
  document.getElementById("playAgain")?.addEventListener("click", () => startMode(currentKey));
  keyHandler = (e) => {
    if (e.key === "Enter" && e.target?.tagName !== "BUTTON" && e.target?.tagName !== "A") {
      startMode(currentKey);
      e.preventDefault();
    }
  };
  app.querySelectorAll("[data-more]").forEach((el) => {
    el.addEventListener("click", () => startMode(el.dataset.more));
  });
}
function showEndScreen() {
  activePlay = false;
  cgGameplayStop();
  const total = runScore();
  const max = run.queue.length * 100;
  const recorded = bestStore.record(run.key, total);
  const rows = run.results.map((r, i) => `
    <div class="round-row"><span>Round ${i + 1}</span><span class="bar"><i style="width:${r.score}%"></i></span><em>${esc(r.label)} · ${esc(r.detail || "")}</em><b>${r.score}</b></div>`).join("");
  setScreen(`
    ${modeHead(run.mode, "Run complete.")}
    <div class="shell"><div class="card end-card">
      <h2>Your rounds</h2>
      <div class="round-rows">${rows}</div>
      <div class="final">
        <div class="total">${total}</div>
        <div class="outof">Out of ${max}</div>
        ${endBestLine(run.key, recorded)}
        <div class="score-bar"><i style="width:${max ? total / max * 100 : 0}%"></i></div>
        <p>${endMessage(run.key, total, max)}</p>
        <button class="action" id="playAgain" type="button">${run.key === "daily" ? "Play another question" : "Play again"}</button>
      </div>
      ${moreGames(run.key)}
      ${visitBlock()}
    </div></div>
  `);
  wireEndButtons(run.key);
  requestModeCompleteAd();
}

// Survival
let survival = null;
let survivalTimer = null;
function stopSurvivalTimer() {
  if (survivalTimer) clearInterval(survivalTimer);
  survivalTimer = null;
}
function showSurvivalStart() {
  activePlay = false;
  run = null;
  setScreen(`
    ${modeHead(MODES.survival, "Fifteen seconds a question — every order of magnitude you miss costs life.")}
    <div class="shell narrow"><div class="card" style="text-align:center">
      <div class="survival-top"><span class="round-line" style="margin:0">Question 1</span><span class="life">♥ 10.0</span></div>
      <p class="muted" style="line-height:1.65;max-width:460px;margin:8px auto">Press start to begin. You start with 10 life, and your order-of-magnitude error is deducted after every answer. Survive as many questions as you can.</p>
      <button class="action" id="survivalStart" type="button" style="min-width:240px">Let's Go →</button>
      <p class="muted" style="font-size:13px">Question bank: ${DATA.banks.questions.length} questions.</p>
    </div></div>
  `);
  document.getElementById("survivalStart").onclick = startSurvival;
}
function startSurvival() {
  survival = {
    order: shuffle(DATA.banks.questions.map((_, i) => i)),
    idx: 0, life: 10, completed: 0, feedback: null, over: false,
    deadline: Date.now() + 15000, remaining: 15000, paused: false,
  };
  cgGameplayStart();
  renderSurvivalQuestion();
}
function renderSurvivalQuestion() {
  activePlay = true;
  const q = questionFrom(survival.order[survival.idx]);
  survival.deadline = Date.now() + 15000;
  survival.remaining = 15000;
  survival.paused = false;
  survival.feedback = null;
  setScreen(`
    ${modeHead(MODES.survival, "Estimate fast. Stay alive.")}
    <div class="shell narrow"><div class="card">
      <div class="survival-top">
        <span class="round-line" style="margin:0">Question ${survival.idx + 1}</span>
        <span class="life">♥ ${survival.life.toFixed(1)}</span>
      </div>
      <div class="timer-row"><span>Time remaining</span><b id="secsLeft">15s</b></div>
      <div class="timer-bar"><i id="timerFill" style="width:100%"></i></div>
      <h2 class="question" style="font-size:clamp(20px,3.6vw,26px)">${esc(q.question)}</h2>
      <div id="sBox">
        ${estimateControls("s", q.unit, [["×K",1e3],["×M",1e6],["×B",1e9],["×T",1e12],["×Q",1e15]])}
        <button class="action wide mt" id="sLock" type="button" disabled>Lock In</button>
      </div>
      <div id="sResult"></div>
    </div></div>
  `);
  const lockBtn = document.getElementById("sLock");
  const controls = wireEstimate("s", q.unit, (g) => submitSurvival(g, false));
  survival.controls = controls;
  document.getElementById("sInput").addEventListener("input", () => { lockBtn.disabled = !(controls.guess() > 0); });
  lockBtn.onclick = () => submitSurvival(controls.guess(), false);
  keyHandler = (e) => {
    if (survival?.feedback) {
      if (e.key === "Enter") { document.getElementById("sNext")?.click(); e.preventDefault(); }
      return;
    }
    if (e.key.startsWith("Arrow")) {
      const dir = (e.key === "ArrowUp" || e.key === "ArrowRight") ? 1 : -1;
      const cur = controls.guess();
      const next = cur > 0 ? Math.max(1, Math.round(cur * (dir > 0 ? 1.1 : 1 / 1.1))) : 100;
      const input = document.getElementById("sInput");
      if (input) {
        input.value = formatNumber(next);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      e.preventDefault();
    }
  };
  startSurvivalTimer();
}
function startSurvivalTimer() {
  stopSurvivalTimer();
  survivalTimer = setInterval(() => {
    if (!survival || survival.paused || survival.feedback || survival.over) return;
    const left = survival.deadline - Date.now();
    survival.remaining = Math.max(0, left);
    const fill = document.getElementById("timerFill");
    const secs = document.getElementById("secsLeft");
    if (fill) fill.style.width = `${Math.max(0, left / 15000 * 100)}%`;
    if (secs) secs.textContent = `${Math.ceil(Math.max(0, left) / 1000)}s`;
    if (left <= 0) {
      const typed = survival.controls?.guess() || 0;
      submitSurvival(typed > 0 ? typed : 1, true);
    }
  }, 50);
}
// Pause on focus/visibility loss in every mode (pauses whenever the tab loses focus).
// The overlay stays until Resume is tapped — no auto-resume on refocus.
function pauseGame() {
  if (!activePlay || paused) return;
  paused = true;
  if (survival && !survival.over && !survival.feedback && !survival.paused) {
    survival.remaining = Math.max(0, survival.deadline - Date.now());
    survival.paused = true;
    stopSurvivalTimer();
  }
  cancelActiveDrag?.();
  if (!document.getElementById("pauseOverlay")) {
    const overlay = document.createElement("div");
    overlay.className = "pause-overlay";
    overlay.id = "pauseOverlay";
    overlay.innerHTML = `<div class="pause-box"><h2>Paused</h2><p>The game is paused while it is out of focus.</p><button class="action" id="resumeBtn" type="button">Resume</button></div>`;
    document.body.appendChild(overlay);
    document.getElementById("resumeBtn").onclick = resumeGame;
  }
}
function resumeGame() {
  if (!paused) return;
  paused = false;
  document.getElementById("pauseOverlay")?.remove();
  if (survival?.paused) {
    survival.paused = false;
    survival.deadline = Date.now() + survival.remaining;
    startSurvivalTimer();
    document.getElementById("sInput")?.focus({ preventScroll: true });
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseGame();
});
window.addEventListener("blur", pauseGame);

function submitSurvival(guess, timedOut) {
  if (!survival || survival.feedback || survival.over) return;
  stopSurvivalTimer();
  document.getElementById("pauseOverlay")?.remove();
  paused = false;
  survival.paused = false;
  const q = questionFrom(survival.order[survival.idx]);
  const g = timedOut ? (Number.isFinite(guess) && guess > 0 ? guess : 1) : Math.max(1, guess || 1);
  const off = ordersOff(g, q.answer);
  const loss = Number.isFinite(off) ? off : 10;
  const prevLife = survival.life;
  survival.life = Math.max(0, survival.life - loss);
  survival.completed += 1;
  survival.feedback = { guess: g, answer: q.answer, off: loss, timedOut, prevLife, newLife: survival.life };
  const dead = survival.life <= 0 || survival.idx + 1 >= survival.order.length;
  document.getElementById("sBox").hidden = true;
  document.getElementById("sResult").innerHTML = `
    <p class="unit-label" style="color:var(--muted)">Round result</p>
    ${timedOut ? `<p class="muted">Time expired, so an automatic fallback guess was submitted.</p>` : ""}
    <div class="compare">
      <div><span>Your answer</span><b style="color:var(--primary)">${humanNumber(g)}</b><small>${esc(q.unit)}</small></div>
      <div><span>Actual answer</span><b>${humanNumber(q.answer)}</b><small>${esc(q.unit)}</small></div>
    </div>
    <p style="text-align:center;font-family:ui-monospace,Menlo,monospace;font-size:19px;font-weight:950;color:var(--primary)">−${loss.toFixed(1)} Magnitudes</p>
    <p style="text-align:center"><span class="life">♥ ${prevLife.toFixed(1)} → ♥ ${survival.life.toFixed(1)}</span></p>
    ${dead ? `<p class="result-label" style="color:var(--primary)">Survival over</p>` : ""}
    <button class="action wide mt" id="sNext" type="button" disabled>${dead ? "See Final Score" : "Next Question"}</button>`;
  const nextBtn = document.getElementById("sNext");
  setTimeout(() => { nextBtn.disabled = false; }, 700);
  nextBtn.onclick = () => {
    if (dead) showSurvivalEnd();
    else {
      survival.idx += 1;
      renderSurvivalQuestion();
    }
  };
}
function showSurvivalEnd() {
  activePlay = false;
  survival.over = true;
  cgGameplayStop();
  stopSurvivalTimer();
  const completed = survival.completed;
  const recorded = bestStore.record("survival", completed);
  setScreen(`
    ${modeHead(MODES.survival, "Run complete.")}
    <div class="shell narrow"><div class="card end-card">
      <p class="result-label" style="color:var(--primary)">Survival over</p>
      <div class="final" style="margin-top:8px">
        <div class="total" style="color:var(--foreground)">${completed}</div>
        <div class="outof">Questions completed</div>
        ${endBestLine("survival", recorded)}
        <div class="score-bar"><i style="width:${Math.min(100, completed / 20 * 100)}%"></i></div>
        <p>${endMessage("survival", completed, 20)}</p>
        <button class="action" id="playAgain" type="button">Play again</button>
      </div>
      ${moreGames("survival")}
      ${visitBlock()}
    </div></div>
  `);
  wireEndButtons("survival");
  requestModeCompleteAd();
}

homeBtn.addEventListener("click", showHome);
document.getElementById("brandHome").addEventListener("click", showHome);
showHome();
