// PATIO EN GUERRA — juego completo para navegador (Canvas 2D + Web Audio).

import { computeLayout, bakeBackdrop, drawPatioAmbient, TAU, clamp, lerp, rr } from './patio.js';
import { ROACH_TYPES, drawRoach, drawRoachSplat, OUT } from './roach.js';
import { GameAudio } from './audio.js';

const GOAL = 24;
const START_TIME = 75;
const MAX_BREACH = 5;
const COMBO_WINDOW = 2.6;
const STOMP_CD = 0.34;
const STOMP_DURATION = 0.28;
const STOMP_IMPACT = 0.1;
const DASH_TIME = 0.2;
const DASH_CD = 2.2;
const DASH_SPEED = 780;
const MOVE_SPEED = 300;
const BEST_KEY = 'patio-en-guerra-best';

const $ = (id) => document.getElementById(id);
const app = $('app');
const canvas = $('game');
const ctx = canvas.getContext('2d');
const menu = $('menu');
const hud = $('hud');
const controls = $('controls');
const howModal = $('howModal');
const pauseModal = $('pauseModal');
const resultModal = $('resultModal');
const toastEl = $('toast');
const joystick = $('joystick');
const stickEl = $('stick');
const btnStomp = $('btnStomp');
const btnDash = $('btnDash');
const goalCard = document.querySelector('.hud-goal');
const goalFill = $('goalFill');
const squashCountEl = $('squashCount');
const scoreEl = $('score');
const timerEl = $('timer');
const timerPill = $('timerPill');
const comboBadge = $('comboBadge');
const comboNum = $('comboNum');
const comboFill = $('comboFill');
const doorPipsEl = $('doorPips');
const bestMenuEl = $('bestMenu');

const audio = new GameAudio();
const airaImg = new Image();
airaImg.src = 'assets/aira.png';

const touchQuery = window.matchMedia('(hover: none), (pointer: coarse)');
let W = 0, H = 0, DPR = 1, L = null, backdrop = null;
let state = 'menu';
let ambientT = 0, gameTime = 0, remaining = START_TIME;
let player = null;
let roaches = [], splats = [], particles = [], floaters = [], rings = [];
let squashed = 0, score = 0, breaches = 0, combo = 0, maxCombo = 0, comboTimer = 0, stomps = 0, hitsTotal = 0;
let spawnTimer = 0, spawnQueue = [], spawned = 0, goldenSpawned = 0, lastSource = '';
let doorFlash = 0, shake = 0, idCounter = 0;
let lastTs = 0, lastTickSecond = -1;
let best = loadBest();
let toastTimer = null, lastPipsBreaches = 0, comboPopTimer = 0, resultTimeout = null;

const keys = new Set();
const input = { stompHeld: false, stompPointer: false };
const joy = { active: false, id: null, x: 0, y: 0, cx: 0, cy: 0, max: 40 };

function loadBest() {
  try { return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0); } catch { return 0; }
}
function saveBest(v) {
  try { localStorage.setItem(BEST_KEY, String(v)); } catch { /* almacenamiento no disponible */ }
}
function formatNum(n) {
  try { return Math.round(n).toLocaleString('es-ES'); } catch { return String(Math.round(n)); }
}
function isTouchLike() {
  return touchQuery.matches || window.innerWidth <= 760;
}

// ============ REDIMENSIONADO ============
function resize() {
  const oldL = L;
  W = Math.max(320, window.innerWidth);
  H = Math.max(280, window.innerHeight);
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  const newL = computeLayout(W, H, isTouchLike());
  if (oldL && player) {
    const ox = oldL.bounds.x, oy = oldL.bounds.y, ow = oldL.bounds.w, oh = oldL.bounds.h;
    const remap = (obj) => {
      const nx = clamp((obj.x - ox) / ow, 0, 1);
      const ny = clamp((obj.y - oy) / oh, 0, 1);
      obj.x = newL.bounds.x + nx * newL.bounds.w;
      obj.y = newL.bounds.y + ny * newL.bounds.h;
    };
    remap(player);
    for (const r of roaches) remap(r);
    for (const s of splats) remap(s);
  }
  L = newL;
  backdrop = bakeBackdrop(W, H, L, DPR);
  if (player) {
    clampPlayerToArena();
    player.x = clamp(player.x, L.bounds.x + 16 * L.u, L.bounds.right - 16 * L.u);
    player.y = clamp(player.y, L.bounds.y + 4 * L.u, L.bounds.bottom - 12 * L.u);
  }
}
function clampPlayerToArena() {
  if (!player || !L) return;
  const u = L.u, b = L.bounds;
  player.x = clamp(player.x, b.x + 16 * u, b.right - 16 * u);
  player.y = clamp(player.y, b.y + 4 * u, b.bottom - 12 * u);
  for (const s of L.solids) {
    const dx = player.x - s.x, dy = player.y - s.y;
    const min = s.r + 12 * u;
    const d = Math.hypot(dx, dy);
    if (d < min && d > 0.001) {
      player.x = s.x + (dx / d) * min;
      player.y = s.y + (dy / d) * min;
    }
  }
  player.x = clamp(player.x, b.x + 16 * u, b.right - 16 * u);
  player.y = clamp(player.y, b.y + 4 * u, b.bottom - 12 * u);
}

// ============ INTERFAZ ============
function buildPips() {
  doorPipsEl.innerHTML = '';
  for (let i = 0; i < MAX_BREACH; i++) {
    const pip = document.createElement('span');
    pip.className = 'pip';
    pip.innerHTML = '<svg><use href="#i-house"/></svg>';
    doorPipsEl.appendChild(pip);
  }
}
function updatePips(animate = false) {
  const pips = doorPipsEl.children;
  for (let i = 0; i < pips.length; i++) {
    const lost = i < breaches;
    if (animate && lost && i >= lastPipsBreaches) {
      pips[i].classList.remove('is-breaking');
      void pips[i].offsetWidth;
      pips[i].classList.add('is-breaking');
    } else if (!lost) {
      pips[i].classList.remove('is-breaking');
    }
    pips[i].classList.toggle('is-lost', lost);
  }
  lastPipsBreaches = breaches;
}
function updateHUD(animate = false) {
  squashCountEl.textContent = String(squashed);
  goalFill.style.transform = `scaleX(${clamp(squashed / GOAL, 0, 1)})`;
  scoreEl.textContent = formatNum(score);
  if (animate) {
    goalCard.classList.remove('is-bump');
    void goalCard.offsetWidth;
    goalCard.classList.add('is-bump');
  }
}
function updateTimerHUD() {
  const secs = Math.max(0, Math.ceil(remaining));
  if (timerEl.textContent !== String(secs)) timerEl.textContent = String(secs);
  const urgent = secs <= 10;
  timerPill.classList.toggle('is-urgent', urgent && state === 'playing');
  if (state === 'playing' && secs <= 5 && secs > 0 && secs !== lastTickSecond) {
    lastTickSecond = secs;
    audio.tick();
  }
}
function updateComboHUD(dt = 0) {
  const show = combo >= 2 && comboTimer > 0 && state === 'playing';
  comboBadge.classList.toggle('is-show', show);
  if (!show) return;
  comboNum.textContent = `x${combo}`;
  comboBadge.classList.toggle('is-hot', combo >= 4);
  comboFill.style.transform = `scaleX(${clamp(comboTimer / COMBO_WINDOW, 0, 1)})`;
}
function popCombo() {
  comboBadge.classList.remove('is-pop');
  comboBadge.style.transform = '';
  void comboBadge.offsetWidth;
}
function refreshCooldownUI() {
  if (!player) return;
  const stompCool = player.stompCooldown > 0.005 && state === 'playing';
  btnStomp.classList.toggle('is-cooling', stompCool);
  if (stompCool) btnStomp.style.setProperty('--cd', clamp(player.stompCooldown / STOMP_CD, 0, 1).toFixed(3));
  const dashCool = player.dashCooldown > 0.005 && state === 'playing';
  btnDash.classList.toggle('is-cooling', dashCool);
  if (dashCool) btnDash.style.setProperty('--cd', clamp(player.dashCooldown / DASH_CD, 0, 1).toFixed(3));
}
function showToast(text, kind = '', ms = 2400) {
  clearTimeout(toastTimer);
  toastEl.textContent = text;
  toastEl.className = 'toast is-show' + (kind ? ` is-${kind}` : '');
  toastTimer = setTimeout(() => { toastEl.className = 'toast' + (kind ? ` is-${kind}` : ''); }, ms);
}
function hideToast() {
  clearTimeout(toastTimer);
  toastEl.className = 'toast';
}
function applyScreen() {
  const inPlay = state === 'playing' || state === 'paused' || state === 'over';
  menu.classList.toggle('hidden', inPlay);
  hud.classList.toggle('hidden', !inPlay);
  controls.classList.toggle('hidden', state !== 'playing');
  pauseModal.classList.toggle('hidden', state !== 'paused');
  if (state !== 'over') resultModal.classList.add('hidden');
  app.dataset.state = state;
}
function syncSoundUI() {
  document.querySelectorAll('.js-sound').forEach((btn) => {
    btn.classList.toggle('is-muted', audio.muted);
    btn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    btn.setAttribute('aria-label', audio.muted ? 'Activar sonido' : 'Silenciar sonido');
  });
  const label = $('btnSoundPause').querySelector('span');
  if (label) label.textContent = audio.muted ? 'Sonido desactivado' : 'Sonido activado';
}
function toggleSound() {
  audio.unlock();
  audio.setMuted(!audio.muted);
  syncSoundUI();
  if (!audio.muted) audio.click();
}
function showHow(show) {
  howModal.classList.toggle('hidden', !show);
  if (show) { audio.unlock(); audio.click(); $('btnHowClose').focus({ preventScroll: true }); }
  else { $('btnHow2').focus({ preventScroll: true }); }
}
function showResult(result) {
  const won = result.outcome === 'won';
  const card = resultModal.querySelector('.result-card');
  card.classList.toggle('is-lose', !won);
  $('resultKicker').textContent = won ? 'MISIÓN CUMPLIDA' : 'MISIÓN FALLIDA';
  $('resultTitle').textContent = won ? '¡Patio a salvo!' : result.reason === 'door' ? '¡Invadieron la casa!' : '¡Se acabó el tiempo!';
  if (won) {
    $('resultSub').textContent = result.stars === 3
      ? '¡Defensa de diez! Aira no dejó ni una y la casa ni se enteró.'
      : result.stars === 2
        ? 'Gran trabajo: cayeron todas y la puerta aguantó. ¡Casi perfecto!'
        : '¡Lo lograste! Aira salvó el patio, aunque por los pelos.';
  } else if (result.reason === 'door') {
    $('resultSub').textContent = `Las cucarachas cruzaron la puerta (${result.squashed} de ${GOAL} aplastadas). ¡Aira pide la revancha!`;
  } else {
    $('resultSub').textContent = `El reloj dijo basta con ${result.squashed} de ${GOAL} cucarachas. ¡La próxima sale!`;
  }
  const starsEl = $('resultStars');
  starsEl.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-star');
    svg.appendChild(use);
    if (i < result.stars) {
      svg.classList.add('is-on');
      svg.style.animationDelay = `${0.12 + i * 0.14}s`;
    }
    starsEl.appendChild(svg);
  }
  starsEl.setAttribute('aria-label', `${result.stars} de 3 estrellas`);
  $('resultRank').textContent = result.rank;
  $('statScore').textContent = formatNum(result.score);
  $('statSquashed').textContent = String(result.squashed);
  $('statCombo').textContent = `x${result.maxCombo}`;
  if (won) {
    $('statTimeLabel').textContent = 'TIEMPO RESTANTE';
    $('statTime').textContent = `${Math.ceil(result.remaining)} s`;
  } else {
    $('statTimeLabel').textContent = 'PUERTA';
    $('statTime').textContent = `${MAX_BREACH - result.breaches}/${MAX_BREACH}`;
  }
  $('statBest').innerHTML = result.newRecord
    ? '<span class="new-record">¡Nuevo récord personal!</span>'
    : `Mejor puntuación: ${formatNum(result.best)} pts`;
  $('btnAgain').innerHTML = `<svg><use href="#i-retry"/></svg><span>${won ? 'Jugar otra vez' : 'Reintentar'}</span>`;
  resultModal.classList.remove('hidden');
  setTimeout(() => { try { $('btnAgain').focus({ preventScroll: true }); } catch { /* nada */ } }, 50);
}

function applyStateUI() {
  applyScreen();
  if (state === 'playing') document.body.classList.add('in-game');
  else document.body.classList.remove('in-game');
}

function goMenu() {
  clearTimeout(resultTimeout);
  state = 'menu';
  hideToast();
  howModal.classList.add('hidden');
  pauseModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  resetWorld();
  applyStateUI();
  audio.stopMusic();
  bestMenuEl.textContent = formatNum(best);
  menu.scrollTop = 0;
}
function startGame() {
  clearTimeout(resultTimeout);
  audio.unlock();
  audio.click();
  hideToast();
  howModal.classList.add('hidden');
  pauseModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  state = 'playing';
  resetWorld();
  applyStateUI();
  updateHUD();
  updatePips(false);
  updateTimerHUD();
  updateComboHUD();
  refreshCooldownUI();
  audio.startMusic();
  showToast('¡Aplasta 24 cucarachas y protege la puerta!', '', 3200);
  try { document.activeElement?.blur(); } catch { /* nada */ }
}
function togglePause() {
  if (state === 'playing') {
    state = 'paused';
    input.stompHeld = false;
    input.stompPointer = false;
    resetJoystick();
    audio.stopMusic();
    audio.click();
    applyStateUI();
    timerPill.classList.remove('is-urgent');
  } else if (state === 'paused') {
    state = 'playing';
    audio.unlock();
    audio.click();
    applyStateUI();
    audio.startMusic();
    lastTs = performance.now();
    showToast('¡Sigue la defensa!', '', 1200);
  }
}

// ============ REINICIO DE PARTIDA ============
function resetWorld() {
  roaches = []; splats = []; particles = []; floaters = []; rings = []; spawnQueue = [];
  squashed = 0; score = 0; breaches = 0; combo = 0; maxCombo = 0; comboTimer = 0; stomps = 0; hitsTotal = 0;
  spawned = 0; goldenSpawned = 0; lastSource = '';
  remaining = START_TIME; gameTime = 0; spawnTimer = 0.75; doorFlash = 0; shake = 0;
  lastPipsBreaches = 0; lastTickSecond = -1; comboPopTimer = 0;
  keys.clear();
  input.stompHeld = false;
  input.stompPointer = false;
  resetJoystick();
  comboBadge.classList.remove('is-show', 'is-hot');
  timerPill.classList.remove('is-urgent');
  btnStomp.classList.remove('is-cooling', 'is-pressed');
  btnDash.classList.remove('is-cooling', 'is-pressed');
  if (L) {
    player = {
      x: L.bounds.x + L.bounds.w / 2,
      y: L.bounds.y + L.bounds.h * 0.72,
      vx: 0, vy: 0, facing: { x: 0, y: -1 }, flipDir: 1, flipCur: 1,
      walkPhase: 0, moveAmount: 0,
      stompT: 0, stompResolved: true, stompX: 0, stompY: 0, stompCooldown: 0,
      dashT: 0, dashCooldown: 0, dashDir: { x: 0, y: -1 }, dashDust: 0,
    };
    clampPlayerToArena();
  } else {
    player = null;
  }
}

// ============ ENTRADA DE MOVIMIENTO ============
function readMoveDir() {
  let x = 0, y = 0;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
  x += joy.x; y += joy.y;
  const len = Math.hypot(x, y);
  if (len < 0.14) return { dx: 0, dy: 0, mag: 0 };
  return { dx: x / len, dy: y / len, mag: Math.min(1, len) };
}
function angleDiff(target, from) {
  let d = target - from;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

// ============ EFECTOS ============
function addParticle(p) {
  if (particles.length > 380) particles.shift();
  particles.push({ kind: 'blob', shape: 'circle', gravity: 420, drag: 1.1, rot: 0, vr: 0, age: 0, ...p, maxLife: p.life });
}
function addDust(x, y, count, power = 1) {
  const u = L.u;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, sp = (35 + Math.random() * 95) * u * power;
    addParticle({
      shape: 'circle', x: x + (Math.random() - 0.5) * 14 * u, y: y + (Math.random() - 0.5) * 8 * u,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.55 - 20 * u, gravity: -10 * u, drag: 2.4,
      life: 0.3 + Math.random() * 0.3, size: (3 + Math.random() * 4.5) * u,
      color: i % 3 === 0 ? '#fff3da' : i % 3 === 1 ? '#f0d8b4' : '#e4c498', alpha: 0.7,
    });
  }
}
function addRing(o) {
  if (rings.length > 24) rings.shift();
  rings.push({ age: 0, life: 0.32, startR: 8, endR: 60, color: '#fff2d0', width: 4, flat: 0.72, ...o });
}
function addFloater(x, y, text, color = '#fff5da', life = 0.8, size = 24, outline = OUT) {
  if (floaters.length > 36) floaters.shift();
  floaters.push({ x, y, text, color, life, maxLife: life, size, outline, age: 0 });
}
const HIT_WORDS = ['¡PLAF!', '¡ZAS!', '¡PUM!', '¡CHAF!', '¡PLIS!', '¡PISOTÓN!'];
function spawnKillBurst(r) {
  const u = L.u, cfg = ROACH_TYPES[r.type];
  const colors = ['#6d8f38', '#9cae4d', '#4c752e', '#d4b14a', cfg.color, cfg.light];
  const n = r.type === 'gigante' ? 16 : r.type === 'dorada' ? 14 : 10;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = (55 + Math.random() * 180) * u;
    addParticle({
      shape: 'blob', x: r.x + (Math.random() - 0.5) * r.len * 0.5, y: r.y + (Math.random() - 0.5) * r.len * 0.3,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.72 - 55 * u, gravity: 430 * u, drag: 1.3,
      life: 0.42 + Math.random() * 0.36, size: (2.2 + Math.random() * 4.2) * u,
      color: colors[i % colors.length], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12,
    });
  }
  if (r.type === 'dorada') {
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * TAU, sp = (65 + Math.random() * 150) * u;
      addParticle({
        shape: 'star', x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70 * u,
        gravity: 230 * u, drag: 1.1, life: 0.65 + Math.random() * 0.4, size: (4 + Math.random() * 4.5) * u,
        color: i % 2 ? '#fff3a8' : '#ffc83d', rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9, alpha: 1,
      });
    }
  }
}
function addSpark(x, y, n = 5) {
  const u = L.u;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = (40 + Math.random() * 100) * u;
    addParticle({
      shape: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30 * u, gravity: 200 * u, drag: 1.6,
      life: 0.35 + Math.random() * 0.25, size: (3 + Math.random() * 3) * u, color: '#ffe58a', rot: Math.random() * TAU, vr: 8,
    });
  }
}
function celebrate() {
  const u = L.u;
  const colors = ['#ffc83d', '#ef4b32', '#19a98f', '#36bde6', '#fff3da', '#ff7ab0'];
  for (let i = 0; i < 85; i++) {
    addParticle({
      shape: 'confetti', x: L.bounds.x + L.bounds.w * (0.12 + Math.random() * 0.76), y: L.bounds.y + L.bounds.h * (0.05 + Math.random() * 0.3),
      vx: (Math.random() - 0.5) * 250 * u, vy: (Math.random() - 0.8) * 240 * u, gravity: 480 * u, drag: 0.6,
      life: 1.6 + Math.random() * 1.5, size: (5 + Math.random() * 6) * u, color: colors[i % colors.length],
      rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 16, w: 0.5 + Math.random() * 0.7, alpha: 1,
    });
  }
}
function updateEffects(dt) {
  for (const p of particles) {
    p.age += dt;
    p.vy += p.gravity * dt;
    const d = Math.max(0, 1 - p.drag * dt);
    p.vx *= d; p.vy *= d;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }
  particles = particles.filter((p) => p.age < p.life);
  for (const f of floaters) { f.age += dt; f.y -= 34 * L.u * dt; }
  floaters = floaters.filter((f) => f.age < f.life);
  for (const r of rings) r.age += dt;
  rings = rings.filter((r) => r.age < r.life);
  for (const s of splats) s.age += dt;
  splats = splats.filter((s) => s.age < s.life);
  if (doorFlash > 0) doorFlash = Math.max(0, doorFlash - dt * 1.5);
  if (shake > 0.05) shake *= Math.exp(-dt * 9); else shake = 0;
}

// ============ JUGADOR ============
function doStomp(aim = null) {
  if (state !== 'playing' || !player) return false;
  const p = player, u = L.u;
  if (aim) {
    const len = Math.hypot(aim.x, aim.y);
    if (len > 0.001) {
      p.facing.x = aim.x / len; p.facing.y = aim.y / len;
      if (Math.abs(p.facing.x) > 0.2) p.flipDir = Math.sign(p.facing.x);
    }
  }
  if (p.stompCooldown > 0.001 || p.stompT > 0) return false;
  p.stompCooldown = STOMP_CD; p.stompT = 0.001; p.stompResolved = false;
  p.stompX = p.x + p.facing.x * 26 * u;
  p.stompY = p.y + p.facing.y * 26 * u;
  stomps += 1;
  audio.stomp();
  shake = Math.max(shake, 3.2);
  return true;
}
function resolveStomp() {
  if (!player) return;
  const p = player, u = L.u;
  p.stompResolved = true;
  addRing({ x: p.stompX, y: p.stompY, startR: 10 * u, endR: 72 * u, life: 0.34, color: '#fff3cf', width: 5 * u });
  addRing({ x: p.stompX, y: p.stompY, startR: 4 * u, endR: 52 * u, life: 0.26, color: '#ffc83d', width: 3 * u });
  addDust(p.stompX, p.stompY, 6, 1);
  let hits = 0;
  for (const r of roaches) {
    if (r.dead || r.emerge < 0.28) continue;
    const onSweep = Math.hypot(r.x - p.stompX, r.y - p.stompY) <= 62 * u + r.len * 0.25;
    const underFoot = Math.hypot(r.x - p.x, r.y - p.y) <= 32 * u + r.len * 0.15;
    if (onSweep || underFoot) {
      hits += 1;
      hitsTotal += 1;
      damageRoach(r);
      if (state !== 'playing') break;
    }
  }
  if (hits > 0) {
    const word = HIT_WORDS[(stomps + hits) % HIT_WORDS.length];
    addFloater(p.stompX, p.stompY - 20 * u, word, hits >= 3 ? '#ffe066' : '#fff5da', 0.62, (hits >= 3 ? 29 : 24) * u, OUT);
    shake = Math.max(shake, 6 + Math.min(hits, 3));
  }
}
function doDash() {
  if (state !== 'playing' || !player) return false;
  const p = player, u = L.u;
  if (p.dashCooldown > 0.001 || p.dashT > 0.001) return false;
  if (p.stompT > 0 && !p.stompResolved) return false;
  const dir = readMoveDir();
  let dx = p.facing.x, dy = p.facing.y;
  if (dir.mag > 0.16) { dx = dir.dx; dy = dir.dy; }
  const len = Math.hypot(dx, dy) || 1;
  p.dashDir = { x: dx / len, y: dy / len };
  p.dashT = DASH_TIME; p.dashCooldown = DASH_CD; p.dashDust = 0;
  p.facing.x = p.dashDir.x; p.facing.y = p.dashDir.y;
  if (Math.abs(p.dashDir.x) > 0.2) p.flipDir = Math.sign(p.dashDir.x);
  audio.dash();
  addRing({ x: p.x, y: p.y + 4 * u, startR: 8 * u, endR: 42 * u, life: 0.28, color: '#fff3d6', width: 3.5 * u });
  addDust(p.x, p.y + 4 * u, 5, 0.7);
  return true;
}
function updatePlayer(dt) {
  const p = player, u = L.u;
  p.stompCooldown = Math.max(0, p.stompCooldown - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  if (p.stompT > 0) {
    p.stompT += dt;
    if (!p.stompResolved && p.stompT >= STOMP_IMPACT) resolveStomp();
    if (state !== 'playing') return;
    if (p.stompT >= STOMP_DURATION) { p.stompT = 0; p.stompResolved = true; }
  }
  const speedBase = MOVE_SPEED * u;
  if (p.dashT > 0.001) {
    const k = p.dashT / DASH_TIME;
    p.dashT = Math.max(0, p.dashT - dt);
    const sp = DASH_SPEED * u * (0.66 + 0.34 * k);
    p.x += p.dashDir.x * sp * dt;
    p.y += p.dashDir.y * sp * dt;
    p.walkPhase += dt * 24;
    p.moveAmount = 1;
    p.dashDust -= dt;
    if (p.dashDust <= 0) {
      p.dashDust = 0.035;
      addDust(p.x - p.dashDir.x * 12 * u, p.y + 6 * u, 2, 0.55);
    }
    if (p.dashT <= 0.001) {
      p.dashT = 0;
      p.vx = p.dashDir.x * speedBase * 0.75;
      p.vy = p.dashDir.y * speedBase * 0.75;
    }
    clampPlayerToArena();
  } else {
    const dir = readMoveDir();
    const targetVx = dir.dx * speedBase * dir.mag;
    const targetVy = dir.dy * speedBase * dir.mag;
    const accel = 1 - Math.exp(-dt * (dir.mag > 0 ? 15 : 11));
    p.vx += (targetVx - p.vx) * accel;
    p.vy += (targetVy - p.vy) * accel;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    clampPlayerToArena();
    const spd = Math.hypot(p.vx, p.vy);
    p.moveAmount = clamp(spd / speedBase, 0, 1.2);
    p.walkPhase += dt * spd * 0.045;
    if (dir.mag > 0.14) {
      p.facing.x = dir.dx; p.facing.y = dir.dy;
      if (Math.abs(dir.dx) > 0.22) p.flipDir = Math.sign(dir.dx);
    }
  }
  if (input.stompHeld && p.stompCooldown <= 0.001 && p.stompT <= 0) doStomp();
}

// ============ CUCARACHAS ============
function maxActive() {
  if (L.short) return 7;
  return L.mobile ? 7 : 9;
}
function activeRoachCount() {
  let n = 0;
  for (const r of roaches) if (!r.dead) n += 1;
  return n;
}
function nextSpawnDelay() {
  const prog = clamp(squashed / GOAL, 0, 1);
  return lerp(1.02, 0.56, prog) + Math.random() * 0.18 - 0.06;
}
function pickRoachType() {
  if (goldenSpawned < 2) {
    const threshold = goldenSpawned === 0 ? 5 : 14;
    if (squashed >= threshold) { goldenSpawned += 1; return 'dorada'; }
  }
  const r = Math.random(), prog = squashed / GOAL;
  if (squashed < 4) return r < 0.86 ? 'comun' : 'veloz';
  if (prog < 0.55) return r < 0.58 ? 'comun' : r < 0.88 ? 'veloz' : 'gigante';
  return r < 0.45 ? 'comun' : r < 0.78 ? 'veloz' : 'gigante';
}
function pickSource(type) {
  const all = ['crack', 'pot', 'grill', 'drain'];
  let list = all.filter((s) => s !== lastSource);
  if (!list.length) list = all;
  if (type === 'gigante') {
    const big = ['grill', 'pot', 'grill', 'drain'].filter((s) => s !== lastSource);
    if (big.length) list = big;
  } else if (type === 'veloz') {
    const fast = ['drain', 'grill', 'crack', 'pot'].filter((s) => s !== lastSource);
    if (fast.length) list = fast;
  } else if (type === 'dorada') {
    list = ['crack', 'drain', 'grill', 'pot'];
  }
  return list[Math.floor(Math.random() * list.length)];
}
function sourcePoint(source) {
  const s = L.spots, sp = L.u;
  if (source === 'pot') return { x: s.pot.x - 2 * sp, y: s.pot.y + 8 * sp };
  if (source === 'grill') return { x: s.grill.x - 7 * sp, y: s.grill.y + 6 * sp };
  if (source === 'drain') return { x: s.drain.x, y: s.drain.y };
  return { x: s.crack.x, y: s.crack.y + 2 * sp };
}
function spawnRoach(typeMaybe = null, sourceMaybe = null) {
  if (!L || !player) return null;
  const type = typeMaybe || pickRoachType();
  const cfg = ROACH_TYPES[type];
  const source = sourceMaybe || pickSource(type);
  const pos = sourcePoint(source);
  const u = L.u;
  const angToTarget = Math.atan2(L.target.y - pos.y, L.target.x - pos.x);
  const offAngle = (Math.random() - 0.5) * 0.6;
  const offDist = (0.55 + Math.random() * 0.75) * 26 * u;
  const targetOffX = Math.cos(angToTarget + offAngle) * offDist;
  const targetOffY = Math.sin(angToTarget + offAngle) * offDist * 0.4;
  const prog = squashed / GOAL;
  const r = {
    id: ++idCounter, type, source,
    x: pos.x, y: pos.y, angle: angToTarget, desiredAngle: angToTarget,
    len: cfg.len * u * (type === 'gigante' ? 1.04 : 1) * (0.94 + Math.random() * 0.12),
    speed: cfg.speed * u * (1 + 0.16 * prog) * (0.93 + Math.random() * 0.14),
    seed: Math.random() * TAU,
    emerge: 0, hp: cfg.hp, maxHp: cfg.hp, stun: 0,
    panic: 0, panicCd: 0.5 + Math.random() * 0.8, panicAngle: 0,
    wobbleFreq: 3.2 + Math.random() * 2.2, wobblePhase: Math.random() * TAU,
    wobbleAmp: 0.24 + Math.random() * 0.22,
    targetOffX, targetOffY, dead: false, life: 0,
  };
  if (type === 'dorada') {
    r.angle = Math.atan2(pos.y - player.y, pos.x - player.x) + (Math.random() - 0.5) * 1.1;
    r.desiredAngle = r.angle;
  }
  roaches.push(r);
  spawned += 1;
  lastSource = source;
  if (type === 'dorada') {
    addFloater(pos.x, pos.y - 26 * u, '¡DORADA!', '#ffe266', 0.95, 22 * u, OUT);
    showToast('¡Cucaracha dorada! Vale 500 pts y +2 s', 'gold', 2200);
  } else if (type === 'gigante' && Math.random() < 0.5) {
    addFloater(pos.x, pos.y - 24 * u, '¡CUCARACHÓN!', '#ffe0be', 0.85, 18 * u, '#7a2418');
  }
  if (type !== 'dorada' && spawned % 6 === 0 && spawnQueue.length < 2) {
    spawnQueue.push({ delay: 0.24, type: null, source: null });
  }
  return r;
}
function updateSpawning(dt) {
  for (let i = spawnQueue.length - 1; i >= 0; i--) {
    spawnQueue[i].delay -= dt;
    if (spawnQueue[i].delay <= 0) {
      const q = spawnQueue.splice(i, 1)[0];
      if (activeRoachCount() < maxActive() + 2) spawnRoach(q.type, q.source);
    }
  }
  if (activeRoachCount() >= maxActive()) { spawnTimer = Math.max(spawnTimer, 0.14); return; }
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnRoach();
    spawnTimer = nextSpawnDelay();
  }
}
function updateRoach(r, dt) {
  const u = L.u, b = L.bounds;
  r.life += dt;
  if (r.emerge < 1) {
    r.emerge = Math.min(1, r.emerge + dt / 0.42);
    r.angle = r.desiredAngle + Math.sin(r.life * 26 + r.seed) * 0.25;
    return;
  }
  if (r.stun > 0) {
    r.stun -= dt;
    r.angle += Math.sin(r.life * 34 + r.seed) * dt * 6;
    return;
  }
  if (r.panicCd > 0) r.panicCd -= dt;
  const toPX = r.x - player.x, toPY = r.y - player.y;
  const dPlayer = Math.hypot(toPX, toPY) || 1;
  const isGolden = r.type === 'dorada';
  if (isGolden) {
    let dx = toPX / dPlayer, dy = toPY / dPlayer;
    const edge = 52 * u;
    if (r.x < b.x + edge) dx += ((b.x + edge - r.x) / edge) * 1.5;
    if (r.x > b.right - edge) dx -= ((r.x - (b.right - edge)) / edge) * 1.5;
    if (r.y < b.y + edge) dy += ((b.y + edge - r.y) / edge) * 1.5;
    if (r.y > b.bottom - edge) dy -= ((r.y - (b.bottom - edge)) / edge) * 1.5;
    const d = Math.hypot(dx, dy) || 1;
    r.desiredAngle = Math.atan2(dy / d, dx / d) + Math.sin(r.life * 5 + r.seed) * 0.4;
  } else if (r.panic > 0) {
    r.panic -= dt;
    r.desiredAngle = r.panicAngle + Math.sin(r.life * 13 + r.seed) * 0.42;
  } else {
    const tx = L.target.x + r.targetOffX, ty = L.target.y + r.targetOffY;
    const dx = tx - r.x, dy = ty - r.y;
    const dist = Math.hypot(dx, dy) || 1;
    const wob = Math.sin(r.life * r.wobbleFreq + r.wobblePhase) * r.wobbleAmp * clamp(dist / (155 * u), 0, 1);
    r.desiredAngle = Math.atan2(dy, dx) + wob;
    const trigger = (L.mobile || L.short ? 98 : 112) * u + r.len * 0.45;
    if (r.type !== 'gigante' && r.panicCd <= 0 && dPlayer < trigger) {
      r.panic = 0.46 + Math.random() * 0.16;
      r.panicCd = 1.7 + Math.random() * 0.7;
      r.panicAngle = Math.atan2(toPY, toPX) + (Math.random() - 0.5) * 0.95;
      r.desiredAngle = r.panicAngle;
    }
  }
  const sp = r.speed * (r.panic > 0 && !isGolden ? 1.25 : 1) * (isGolden ? 1.04 : 1);
  r.angle += angleDiff(r.desiredAngle, r.angle) * Math.min(1, dt * (isGolden ? 7 : 9.5));
  let nx = r.x + Math.cos(r.angle) * sp * dt;
  let ny = r.y + Math.sin(r.angle) * sp * dt;
  const padX = r.len * 0.2, minY = b.y + 2 * u, maxY = b.bottom - r.len * 0.12;
  if (nx < b.x + padX) { nx = b.x + padX; if (r.panic > 0) r.panic = 0; }
  if (nx > b.right - padX) { nx = b.right - padX; if (r.panic > 0) r.panic = 0; }
  if (ny < minY) { ny = minY; if (r.panic > 0) r.panic = 0; }
  if (ny > maxY) { ny = maxY; if (r.panic > 0) r.panic = 0; }
  r.x = nx; r.y = ny;

  if (isGolden) {
    if (r.life > 9.2) {
      r.dead = true;
      addFloater(r.x, r.y - 22 * u, '¡Se escapó!', '#ffe6a6', 0.9, 18 * u, OUT);
      addSpark(r.x, r.y, 4);
    }
    return;
  }
  const dTarget = Math.hypot(r.x - L.target.x, r.y - L.target.y);
  if (dTarget < L.target.r * 0.74 + r.len * 0.12) breachRoach(r);
}

function damageRoach(r) {
  if (r.dead) return;
  if (r.hp > 1) {
    r.hp -= 1;
    r.stun = 0.4;
    r.emerge = 1;
    r.speed *= 1.15;
    r.panic = 0; r.panicCd = 1.2;
    addRing({ x: r.x, y: r.y, startR: r.len * 0.4, endR: r.len * 1.25, life: 0.3, color: '#ffe1a0', width: 3.4 * L.u });
    addFloater(r.x, r.y - r.len * 0.62, '¡CRAC!', '#ffe4aa', 0.62, 19 * L.u, '#712415');
    addSpark(r.x, r.y, 5);
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * TAU, sp = (50 + Math.random() * 100) * L.u;
      addParticle({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30 * L.u, life: 0.35 + Math.random() * 0.25, size: (2 + Math.random() * 2.5) * L.u, color: i % 2 ? '#ffd39a' : '#a9442e', drag: 1.6, gravity: 380 * L.u });
    }
    audio.squish(1);
    shake = Math.max(shake, 4.5);
    return;
  }
  killRoach(r);
}
function killRoach(r) {
  if (r.dead) return;
  r.dead = true; r.hp = 0;
  const cfg = ROACH_TYPES[r.type], u = L.u;
  splats.push({ x: r.x, y: r.y, angle: r.angle + (Math.random() - 0.5) * 0.6, type: r.type, len: r.len, age: 0, life: 7 + Math.random() * 2.5, seed: r.seed });
  if (splats.length > 18) splats.splice(0, splats.length - 18);

  combo = comboTimer > 0 ? combo + 1 : 1;
  comboTimer = COMBO_WINDOW;
  maxCombo = Math.max(maxCombo, combo);
  const mult = Math.min(combo, 5);
  const gained = cfg.points * mult;
  score += gained;
  squashed += 1;

  addFloater(r.x, r.y - r.len * 0.7 - 4 * u, `+${gained}`, r.type === 'dorada' ? '#ffe36b' : combo >= 3 ? '#ffd95a' : '#fff7db', 0.86, (r.type === 'gigante' || r.type === 'dorada' ? 24 : 21) * u, OUT);
  if (combo >= 2) addRing({ x: r.x, y: r.y, startR: r.len * 0.5, endR: r.len * 1.55, life: 0.3, color: '#ffd95a', width: 3 * u });
  spawnKillBurst(r);

  if (r.type === 'dorada') {
    remaining = Math.min(START_TIME, remaining + 2);
    addFloater(r.x, r.y - r.len * 0.7 - 24 * u, '+2 s', '#fff2a8', 1.05, 21 * u, OUT);
    showToast('¡Dorada aplastada! Bonus de tiempo: +2 s', 'gold', 1800);
    audio.golden();
  }
  audio.squish(combo);
  shake = Math.max(shake, r.type === 'gigante' ? 7.5 : combo >= 3 ? 6 : 4.2);

  updateHUD(true);
  updateTimerHUD();
  updatePips(false);
  updateComboHUD();
  if (squashed >= GOAL) endGame(true, 'goal');
}
function breachRoach(r) {
  if (r.dead) return;
  r.dead = true;
  const u = L.u;
  breaches += 1;
  combo = 0; comboTimer = 0;
  doorFlash = 1;
  shake = Math.max(shake, 11);
  audio.breach();
  addRing({ x: r.x, y: r.y, startR: r.len * 0.4, endR: 74 * u, life: 0.42, color: '#ff5b3e', width: 5 * u });
  addFloater(L.target.x, L.target.y + 26 * u, '¡SE COLÓ!', '#fff2da', 1.1, 22 * u, '#9d1f13');
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * TAU, sp = (60 + Math.random() * 150) * u;
    addParticle({ x: L.target.x, y: L.target.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40 * u, gravity: 420 * u, drag: 1.2, life: 0.45 + Math.random() * 0.35, size: (2.5 + Math.random() * 3.5) * u, color: i % 2 ? '#ff6a4a' : '#ffd4a6' });
  }
  updatePips(true);
  updateHUD();
  updateComboHUD();
  updateTimerHUD();
  if (breaches >= MAX_BREACH) {
    endGame(false, 'door');
  } else {
    showToast(`¡Se coló una! Quedan ${MAX_BREACH - breaches} fichas de casa`, 'warn', 2000);
  }
}

// ============ FIN DE PARTIDA ============
function endGame(won, reason) {
  if (state !== 'playing') return;
  state = 'over';
  input.stompHeld = false;
  input.stompPointer = false;
  resetJoystick();
  audio.stopMusic();
  let finalScore = Math.round(score), bonus = 0, stars = 0, rank = 'D';
  if (won) {
    bonus = Math.round(remaining) * 20 + (MAX_BREACH - breaches) * 100 + maxCombo * 25;
    finalScore += bonus;
    score = finalScore;
    stars = 1 + (breaches <= 2 ? 1 : 0) + (finalScore >= 5200 ? 1 : 0);
    rank = finalScore >= 7200 ? 'S' : finalScore >= 5000 ? 'A' : finalScore >= 3200 ? 'B' : 'C';
    celebrate();
  } else {
    stars = squashed >= 18 ? 1 : 0;
    rank = squashed >= 18 ? 'C' : 'D';
  }
  const newRecord = finalScore > best;
  if (newRecord) { best = finalScore; saveBest(best); }
  updateHUD();
  updateTimerHUD();
  updatePips(false);
  updateComboHUD();
  applyStateUI();
  const result = { outcome: won ? 'won' : 'lost', reason, score: finalScore, bonus, squashed, maxCombo, remaining, breaches, stars, rank, newRecord, best };
  window.__patioLastResult = result;
  if (won) audio.win(); else audio.lose();
  clearTimeout(resultTimeout);
  resultTimeout = setTimeout(() => { if (state === 'over') showResult(result); }, won ? 1050 : 900);
}

// ============ BUCLE DE JUEGO ============
function updateGame(dt) {
  remaining -= dt;
  if (remaining <= 0) {
    remaining = 0;
    updateTimerHUD();
    endGame(false, 'time');
    return;
  }
  updateTimerHUD();
  updatePlayer(dt);
  if (state !== 'playing') return;
  updateSpawning(dt);
  if (state !== 'playing') return;
  for (const r of roaches) {
    if (r.dead) continue;
    updateRoach(r, dt);
    if (state !== 'playing') break;
  }
  roaches = roaches.filter((r) => !r.dead);
  updateEffects(dt);
  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) { comboTimer = 0; combo = 0; }
  }
  updateComboHUD();
  refreshCooldownUI();
}

// ============ RENDER ============
function drawPlayerSprite(x, y, alpha = 1) {
  const p = player;
  if (!airaImg.complete || !airaImg.naturalWidth) return;
  const u = L.u;
  const h = 98 * u;
  const w = h * (airaImg.naturalWidth / airaImg.naturalHeight);
  let hop = 0, squash = 0, tilt = 0, stretch = 1;
  const k = p.stompT > 0 ? clamp(p.stompT / STOMP_DURATION, 0, 1) : 0;
  if (k > 0 && k < 0.55) {
    hop = Math.sin((k / 0.55) * Math.PI) * 13 * u;
    tilt += p.facing.x * 0.05;
  } else if (k >= 0.55) {
    squash = Math.sin(((k - 0.55) / 0.45) * Math.PI) * 0.075;
  }
  const moveAmt = p.moveAmount * (1 - k);
  const bob = Math.abs(Math.sin(p.walkPhase)) * 3.4 * u * moveAmt;
  let lean = Math.sin(p.walkPhase) * 0.022 * moveAmt + p.facing.x * 0.035 * moveAmt;
  if (p.dashT > 0.001) { stretch = 1.09; lean = p.dashDir.x * 0.16; }
  const flip = Math.abs(p.flipCur) < 0.14 ? 0.14 * Math.sign(p.flipCur || 1) : p.flipCur;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y + 13 * u - hop - bob);
  ctx.rotate(tilt + lean);
  ctx.scale(flip * (1 + squash * 0.7), stretch * (1 - squash));
  ctx.drawImage(airaImg, -w / 2, -h, w, h);
  ctx.restore();
}
function drawPlayer(ctx) {
  const p = player, u = L.u;
  if (!p || !airaImg.complete || !airaImg.naturalWidth) return;
  p.flipCur += (p.flipDir - p.flipCur) * 0.3;
  // anillo bajo los pies
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 127, .8)';
  ctx.lineWidth = 2.6 * u;
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 7 * u, 30 * u, 12 * u, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(255, 224, 127, .16)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 7 * u, 30 * u, 12 * u, 0, 0, TAU); ctx.fill();
  // sombra
  ctx.fillStyle = 'rgba(42, 25, 18, .3)';
  ctx.beginPath(); ctx.ellipse(p.x + 2 * u, p.y + 8 * u, 25 * u, 10 * u, 0, 0, TAU); ctx.fill();
  ctx.restore();
  // estela del dash
  if (p.dashT > 0.001) {
    for (let i = 2; i >= 1; i--) {
      const d = i * 20 * u;
      drawPlayerSprite(p.x - p.dashDir.x * d, p.y - p.dashDir.y * d, 0.12 * (3 - i));
    }
  }
  drawPlayerSprite(p.x, p.y, 1);
}

function drawRings(ctx) {
  for (const r of rings) {
    const k = clamp(r.age / r.life, 0, 1);
    const rad = lerp(r.startR, r.endR, 1 - Math.pow(1 - k, 2.4));
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = Math.max(1, r.width * (1 - k * 0.45));
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, Math.max(0.1, rad), Math.max(0.1, rad * r.flat), 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}
function drawParticles(ctx) {
  for (const p of particles) {
    const k = clamp(p.age / p.life, 0, 1);
    const fade = clamp((p.life - p.age) / Math.min(0.3, p.life * 0.45), 0, 1);
    const alpha = fade * (p.alpha ?? 1);
    if (alpha <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    if (p.shape === 'confetti') {
      ctx.rotate(p.rot + p.age * 4);
      ctx.scale(1, Math.cos(p.age * 13 + p.rot));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * 0.5, -p.size * p.w * 0.5, p.size, p.size * p.w);
    } else if (p.shape === 'star') {
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      starPath(ctx, 0, 0, p.size * (0.7 + 0.5 * Math.sin(k * Math.PI)), 4);
      ctx.fill();
    } else if (p.shape === 'blob') {
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * (0.55 + 0.3 * Math.sin(p.rot * 3)), 0, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (1 - k * 0.35), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
function starPath(ctx, x, y, r, n = 4) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r * 0.4 : r;
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
function drawFloaters(ctx) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const f of floaters) {
    const k = clamp(f.age / f.maxLife, 0, 1);
    const scale = k < 0.16 ? lerp(0.55, 1.14, k / 0.16) : lerp(1.14, 1, clamp((k - 0.16) / 0.2, 0, 1));
    const alpha = k > 0.68 ? clamp((1 - k) / 0.32, 0, 1) : 1;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${f.size}px "Lilita One", "Arial Black", sans-serif`;
    ctx.lineWidth = Math.max(3.5, f.size * 0.19);
    ctx.strokeStyle = f.outline;
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function render() {
  if (!L || !backdrop) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (shake > 0.08) {
    ctx.translate((Math.random() * 2 - 1) * shake, (Math.random() * 2 - 1) * shake);
    ctx.fillStyle = '#d18e60';
    ctx.fillRect(-20, -20, W + 40, H + 40);
  }
  ctx.drawImage(backdrop, 0, 0, W, H);
  drawPatioAmbient(ctx, L, ambientT, {
    showTarget: state === 'playing' || state === 'paused',
    doorFlash,
  });

  if (state !== 'menu') {
    for (const s of splats) drawRoachSplat(ctx, s, L.u, ambientT);
    drawRings(ctx);
    const items = [];
    for (const r of roaches) if (!r.dead) items.push({ y: r.y, r });
    if (player) items.push({ y: player.y, player: true });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      if (it.player) drawPlayer(ctx);
      else drawRoach(ctx, it.r, ambientT, L.u);
    }
    drawParticles(ctx);
    drawFloaters(ctx);
  } else {
    // En el menú, el fondo queda limpio para el retrato de Aira.
    drawParticles(ctx);
  }
  ctx.restore();
}

// ============ JOYSTICK Y CONTROLES ============
function resetJoystick() {
  joy.active = false; joy.id = null; joy.x = 0; joy.y = 0;
  if (stickEl) stickEl.style.transform = 'translate(0px, 0px)';
  if (joystick) joystick.classList.remove('is-active');
}
function updateJoystick(e) {
  const dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
  const len = Math.hypot(dx, dy) || 1;
  const k = Math.min(len, joy.max) / len;
  const nx = dx * k, ny = dy * k;
  stickEl.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`;
  joy.x = nx / joy.max; joy.y = ny / joy.max;
  if (Math.hypot(joy.x, joy.y) < 0.16) { joy.x = 0; joy.y = 0; }
}

function bindControls() {
  // Ratón / táctil sobre el patio: pisotón hacia el punto pulsado
  canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'playing' || !player) return;
    e.preventDefault();
    audio.unlock();
    if (e.button === 2) { doDash(); return; }
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (W / rect.width);
    const py = (e.clientY - rect.top) * (H / rect.height);
    let ax = px - player.x, ay = py - player.y;
    if (Math.hypot(ax, ay) < 6 * L.u) { ax = player.facing.x; ay = player.facing.y; }
    doStomp({ x: ax, y: ay });
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  joystick.addEventListener('pointerdown', (e) => {
    if (state !== 'playing') return;
    e.preventDefault();
    audio.unlock();
    const r = joystick.getBoundingClientRect();
    joy.active = true; joy.id = e.pointerId;
    joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2; joy.max = r.width * 0.31;
    joystick.classList.add('is-active');
    try { joystick.setPointerCapture(e.pointerId); } catch { /* nada */ }
    updateJoystick(e);
  }, { passive: false });
  joystick.addEventListener('pointermove', (e) => {
    if (!joy.active || e.pointerId !== joy.id) return;
    e.preventDefault();
    updateJoystick(e);
  }, { passive: false });
  const endJoy = (e) => { if (joy.active && (e.pointerId === joy.id || e.type === 'lostpointercapture')) resetJoystick(); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => joystick.addEventListener(ev, endJoy));

  btnStomp.addEventListener('pointerdown', (e) => {
    if (state !== 'playing') return;
    e.preventDefault();
    audio.unlock();
    input.stompHeld = true;
    btnStomp.classList.add('is-pressed');
    try { btnStomp.setPointerCapture(e.pointerId); } catch { /* nada */ }
    doStomp();
  }, { passive: false });
  const endStomp = () => { input.stompHeld = false; btnStomp.classList.remove('is-pressed'); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btnStomp.addEventListener(ev, endStomp));
  btnStomp.addEventListener('click', (e) => { if (e.detail === 0 && state === 'playing') doStomp(); });

  btnDash.addEventListener('pointerdown', (e) => {
    if (state !== 'playing') return;
    e.preventDefault();
    audio.unlock();
    btnDash.classList.add('is-pressed');
    doDash();
    setTimeout(() => btnDash.classList.remove('is-pressed'), 110);
  }, { passive: false });
  btnDash.addEventListener('click', (e) => { if (e.detail === 0 && state === 'playing') doDash(); });
}

function bindKeyboard() {
  const moveCodes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  window.addEventListener('keydown', (e) => {
    const c = e.code;
    if (c === 'Escape') {
      if (!howModal.classList.contains('hidden')) { showHow(false); e.preventDefault(); return; }
      if (state === 'playing' || state === 'paused') { togglePause(); e.preventDefault(); return; }
      return;
    }
    if (state === 'paused') {
      if (c === 'KeyP' && !e.repeat) { togglePause(); e.preventDefault(); }
      return;
    }
    if (state !== 'playing') return;
    if (c === 'KeyP') { if (!e.repeat) togglePause(); e.preventDefault(); return; }
    if (c === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      keys.add(c);
      input.stompHeld = true;
      doStomp();
      return;
    }
    if (c === 'ShiftLeft' || c === 'ShiftRight') {
      e.preventDefault();
      if (!e.repeat) doDash();
      return;
    }
    if (moveCodes.has(c)) {
      e.preventDefault();
      keys.add(c);
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') input.stompHeld = false;
  });
  window.addEventListener('blur', () => {
    keys.clear();
    input.stompHeld = false;
    input.stompPointer = false;
    resetJoystick();
    btnStomp.classList.remove('is-pressed');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') togglePause();
  });
}

function bindUI() {
  $('btnPlay').addEventListener('click', startGame);
  $('btnHow').addEventListener('click', () => showHow(true));
  $('btnHow2').addEventListener('click', () => showHow(true));
  $('btnHowClose').addEventListener('click', () => showHow(false));
  $('btnHowOk').addEventListener('click', () => showHow(false));
  howModal.addEventListener('pointerdown', (e) => { if (e.target === howModal) showHow(false); });
  document.querySelectorAll('.js-sound').forEach((btn) => btn.addEventListener('click', toggleSound));
  $('btnPause').addEventListener('click', () => { if (state === 'playing') togglePause(); });
  $('btnResume').addEventListener('click', togglePause);
  $('btnRestartPause').addEventListener('click', startGame);
  $('btnExitPause').addEventListener('click', goMenu);
  $('btnAgain').addEventListener('click', startGame);
  $('btnMenu').addEventListener('click', goMenu);
}

// ============ BUCLE PRINCIPAL ============
function frame(ts) {
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (!Number.isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 0.04);
  if (state === 'playing') {
    ambientT += dt;
    gameTime += dt;
    updateGame(dt);
    if (state === 'over') updateEffects(dt);
  } else if (state === 'over') {
    ambientT += dt;
    updateEffects(dt);
  } else if (state === 'menu') {
    ambientT += dt;
  }
  render();
  requestAnimationFrame(frame);
}

// ============ ARRANQUE ============
buildPips();
bindUI();
bindControls();
bindKeyboard();
syncSoundUI();
bestMenuEl.textContent = formatNum(best);
resize();
goMenu();
requestAnimationFrame(frame);

let resizeRaf = 0;
function scheduleResize() {
  if (resizeRaf) return;
  resizeRaf = requestAnimationFrame(() => {
    resizeRaf = 0;
    resize();
    if (state === 'playing') refreshCooldownUI();
  });
}
window.addEventListener('resize', scheduleResize);
window.addEventListener('orientationchange', () => setTimeout(scheduleResize, 140));
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => { resize(); }).catch(() => {});
}
window.addEventListener('load', scheduleResize);
airaImg.addEventListener('load', () => { /* el siguiente frame ya dibuja el sprite */ });

// API de depuración y pruebas (no se muestra en la interfaz).
window.__patioDebug = {
  getState() {
    return {
      state, squashed, score, breaches, remaining, combo, maxCombo, comboLeft: comboTimer,
      roaches: roaches.filter((r) => !r.dead).map((r) => ({ type: r.type, x: r.x, y: r.y, emerge: r.emerge, hp: r.hp })),
      player: player ? { x: player.x, y: player.y, flip: player.flipDir, dashCooldown: player.dashCooldown, dashT: player.dashT } : null,
      goal: GOAL, bounds: L ? L.bounds : null, target: L ? L.target : null, u: L ? L.u : 1,
      resultOpen: !resultModal.classList.contains('hidden'),
      pauseOpen: !pauseModal.classList.contains('hidden'),
      howOpen: !howModal.classList.contains('hidden'),
      lastResult: window.__patioLastResult || null,
      particles: particles.length,
    };
  },
  start: startGame,
  menu: goMenu,
  pause: togglePause,
  spawnAt(type = 'comun', dx = 0, dy = 0, fromPlayer = true) {
    if (state !== 'playing') return null;
    const r = spawnRoach(type, 'drain');
    if (!r) return null;
    const u = L.u;
    r.x = (fromPlayer ? player.x : L.target.x) + dx * u;
    r.y = (fromPlayer ? player.y : L.target.y) + dy * u;
    r.x = clamp(r.x, L.bounds.x + 10, L.bounds.right - 10);
    r.y = clamp(r.y, L.bounds.y + 2 * u, L.bounds.bottom - 10);
    r.emerge = 1; r.life = 0; r.panicCd = 99; r.panic = 0; r.targetOffX = 0; r.targetOffY = 0;
    if (type !== 'dorada') r.angle = Math.atan2(L.target.y - r.y, L.target.x - r.x);
    return { type: r.type, x: r.x, y: r.y };
  },
  set(values = {}) {
    if (typeof values.squashed === 'number') squashed = Math.max(0, Math.floor(values.squashed));
    if (typeof values.score === 'number') score = values.score;
    if (typeof values.remaining === 'number') remaining = Math.max(0, values.remaining);
    if (typeof values.breaches === 'number') breaches = clamp(Math.floor(values.breaches), 0, MAX_BREACH);
    if (typeof values.comboTimer === 'number') comboTimer = values.comboTimer;
    if (typeof values.remaining === 'number') remaining = Math.max(0, values.remaining);
    updateHUD(); updateTimerHUD(); updatePips(false); updateComboHUD();
  },
  clearRoaches() { roaches = []; spawnQueue = []; spawnTimer = 5; },
  spendAll() { // fuerza el final para probar la pantalla de victoria
    if (state !== 'playing') return;
    squashed = GOAL; score = Math.max(score, 4200); endGame(true, 'goal');
  },
};
window.__patioReady = true;
