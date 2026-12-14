// Browser controller for Patience of Stars: tap/drag/keyboard, FLIP card motion,
// bouncing-card win cascade, daily UTC seed, streaks & stats, and agent state readout.

import {
  RANK_LABEL,
  SUITS,
  SUIT_GLYPH,
  applyMove,
  canAutoFinish,
  canPlaceOnFoundation,
  canPlaceOnTableau,
  cardLabel,
  createGame,
  findHints,
  getAgentState,
  getDailySeed,
  getUtcDateString,
  isRed,
  isWon,
  nextAutoFinishMove,
  undoMove,
} from './rules.js';
import { solveDeal } from './solver.js';
import { SEEDS } from './seeds.js';

const STATS_KEY = 'a2m.patience-of-stars.stats.v1';
const SAVE_KEY = 'a2m.patience-of-stars.state.v1';
const SEEN_KEY = 'a2m.patience-of-stars.seen.v1';
const PREF_KEY = 'a2m.patience-of-stars.prefs.v1';

const $ = (id) => document.getElementById(id);

const boardEl = $('board');
const msgEl = $('msg');
const scoreEl = $('score');
const movesEl = $('moves');
const timeEl = $('time');
const dealBadgeEl = $('deal-badge');
const autoFinishBtn = $('auto-finish');
const undoBtn = $('undo');
const hintBtn = $('hint');
const draw1Btn = $('mode-draw1');
const draw3Btn = $('mode-draw3');
const dailyBtn = $('daily-btn');
const newDealBtn = $('new-deal');
const statsBtn = $('stats-btn');
const leftHandBtn = $('left-hand');
const soundBtn = $('sound');
const overlayEl = $('overlay');
const statsOverlayEl = $('stats-overlay');
const statsBodyEl = $('stats-body');
const agentJsonEl = $('agent-json');
const dragLayerEl = $('drag-layer');
const cascadeCanvas = $('cascade');

let audioCtx = null;
let soundOn = false;
let leftHand = false;
let state = null;
let selection = null; // { source: 'waste' | 'tableau' | 'foundation', from?: number, cardIndex?: number, cards: [...] }
let hintQueue = [];
let hintPos = 0;
let activeHint = null;
let elapsedSec = 0;
let timerHandle = null;
let autoFinishHandle = null;
let cascadeRaf = null;
let recordedCurrentRound = false;
let prefs = loadPrefs();
let stats = loadStats();

function defaultModeStats() {
  return {
    played: 0,
    wins: 0,
    streak: 0,
    bestStreak: 0,
    bestScore: 0,
    fewestMoves: null,
    fastestSec: null,
  };
}

function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY) || 'null');
    if (raw && raw.draw1 && raw.draw3) {
      return {
        draw1: { ...defaultModeStats(), ...raw.draw1 },
        draw3: { ...defaultModeStats(), ...raw.draw3 },
        daily: { completedDates: [], streak: 0, bestStreak: 0, ...(raw.daily || {}) },
      };
    }
  } catch (_) {}
  return {
    draw1: defaultModeStats(),
    draw3: defaultModeStats(),
    daily: { completedDates: [], streak: 0, bestStreak: 0 },
  };
}

function saveStats() {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch (_) {}
}

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
    if (p) return { soundOn: !!p.soundOn, leftHand: !!p.leftHand };
  } catch (_) {}
  return { soundOn: false, leftHand: false };
}

function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ soundOn, leftHand }));
  } catch (_) {}
}

function beep(freq, dur = 0.07, gain = 0.035) {
  if (!soundOn) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.frequency.value = freq;
    g.gain.value = gain;
    osc.connect(g).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch (_) {}
}

function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function pickNextSeed(mode) {
  const bank = SEEDS[mode] || SEEDS.draw1;
  let seen = {};
  try {
    seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {};
  } catch (_) {}
  const used = new Set(Array.isArray(seen[mode]) ? seen[mode] : []);
  let fresh = bank.filter((s) => !used.has(s));
  if (fresh.length === 0) {
    used.clear();
    fresh = bank;
  }
  const seed = fresh[Math.floor(Math.random() * fresh.length)];
  used.add(seed);
  seen[mode] = Array.from(used).slice(-bank.length);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch (_) {}
  return seed;
}

function saveSession() {
  if (!state) return;
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        state: {
          mode: state.mode,
          seed: state.seed,
          verified: state.verified,
          isDaily: state.isDaily,
          dailyDate: state.dailyDate,
          stock: state.stock,
          waste: state.waste,
          foundations: state.foundations,
          tableau: state.tableau,
          score: state.score,
          moves: state.moves,
          undoCount: state.undoCount,
          recycles: state.recycles,
          undoStack: state.undoStack.slice(-120),
        },
        elapsedSec,
        recordedCurrentRound,
      }),
    );
  } catch (_) {}
}

function loadSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && raw.state && Array.isArray(raw.state.tableau) && raw.state.tableau.length === 7) {
      return raw;
    }
  } catch (_) {}
  return null;
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function ensureTimer() {
  if (timerHandle || !state || isWon(state)) return;
  timerHandle = setInterval(() => {
    if (!state || isWon(state)) return;
    elapsedSec += 1;
    timeEl.textContent = formatTime(elapsedSec);
    if (elapsedSec % 5 === 0) {
      saveSession();
      syncAgentReadout();
    }
  }, 1000);
}

function stopTimer() {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
}

function stopAutoFinish() {
  if (autoFinishHandle) {
    clearInterval(autoFinishHandle);
    autoFinishHandle = null;
  }
}

function stopCascade() {
  if (cascadeRaf) {
    cancelAnimationFrame(cascadeRaf);
    cascadeRaf = null;
  }
  const ctx = cascadeCanvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, cascadeCanvas.width, cascadeCanvas.height);
  cascadeCanvas.hidden = true;
}

function startCascade() {
  stopCascade();
  if (prefersReducedMotion()) return;
  cascadeCanvas.hidden = false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  cascadeCanvas.width = Math.floor(w * dpr);
  cascadeCanvas.height = Math.floor(h * dpr);
  const ctx = cascadeCanvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const cw = Math.min(72, Math.max(46, Math.floor(w / 9)));
  const ch = Math.round(cw * 1.4);
  const queue = [];
  for (let rank = 13; rank >= 1; rank--) {
    for (let s = 0; s < 4; s++) {
      queue.push({ suit: SUITS[s], rank, slot: s });
    }
  }

  const slotEls = Array.from(boardEl.querySelectorAll('.foundation-slot'));
  const particles = [];
  const trails = [];
  let active = null;
  let frame = 0;

  function spawnCard() {
    const next = queue.shift();
    if (!next) return null;
    const rect = slotEls[next.slot]?.getBoundingClientRect();
    const x = rect ? rect.left : w * (0.4 + next.slot * 0.14);
    const y = rect ? rect.top : 90;
    const vx = (Math.random() < 0.5 ? -1 : 1) * (2.6 + Math.random() * 3.4);
    const vy = -2 - Math.random() * 4;
    return { ...next, x, y, vx, vy };
  }

  function drawCardFace(c) {
    ctx.save();
    ctx.fillStyle = '#f4f1ea';
    ctx.strokeStyle = '#7aa7ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(c.x, c.y, cw, ch, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isRed(c.suit) ? '#c8234a' : '#141028';
    ctx.font = `700 ${Math.max(11, Math.round(cw * 0.24))}px system-ui, sans-serif`;
    ctx.fillText(`${RANK_LABEL[c.rank]}${SUIT_GLYPH[c.suit]}`, c.x + 6, c.y + Math.max(15, Math.round(cw * 0.3)));
    ctx.font = `${Math.round(cw * 0.44)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(SUIT_GLYPH[c.suit], c.x + cw / 2, c.y + ch * 0.64);
    ctx.restore();
  }

  active = spawnCard();

  const tick = () => {
    frame += 1;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    if (!active && queue.length > 0) active = spawnCard();
    if (active) {
      active.x += active.vx;
      active.y += active.vy;
      active.vy += 0.46;
      if (active.y + ch >= h) {
        active.y = h - ch;
        active.vy = -Math.abs(active.vy) * 0.82;
        if (Math.abs(active.vy) < 2) active.vy = -5.5;
        for (let k = 0; k < 5; k++) {
          particles.push({
            x: active.x + cw / 2,
            y: h - 6,
            vx: (Math.random() - 0.5) * 5,
            vy: -2 - Math.random() * 4,
            life: 28,
            color: k % 2 ? '#4fe3e3' : '#a58bff',
          });
        }
      }
      trails.push({ ...active });
      if (trails.length > 90) trails.shift();
      if (active.x < -cw - 10 || active.x > w + 10) {
        active = spawnCard();
      }
    }

    for (const t of trails) drawCardFace(t);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.18;
      p.life -= 1;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / 28);
      ctx.fillText('✦', p.x, p.y);
      ctx.globalAlpha = 1;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (active || particles.length > 0 || (frame < 360 && queue.length > 0)) {
      cascadeRaf = requestAnimationFrame(tick);
    }
  };
  cascadeRaf = requestAnimationFrame(tick);
}

function ensureStartedRoundRecorded() {
  if (recordedCurrentRound || !state) return;
  recordedCurrentRound = true;
  stats[state.mode].played += 1;
  saveStats();
}

function recordWin() {
  stopTimer();
  stopAutoFinish();
  const ms = stats[state.mode];
  if (!recordedCurrentRound) {
    recordedCurrentRound = true;
    ms.played += 1;
  }
  ms.wins += 1;
  ms.streak += 1;
  if (ms.streak > ms.bestStreak) ms.bestStreak = ms.streak;
  if (state.score > ms.bestScore) ms.bestScore = state.score;
  if (ms.fewestMoves === null || state.moves < ms.fewestMoves) ms.fewestMoves = state.moves;
  if (ms.fastestSec === null || elapsedSec < ms.fastestSec) ms.fastestSec = elapsedSec;

  if (state.isDaily && state.dailyDate) {
    const dates = new Set(stats.daily.completedDates || []);
    if (!dates.has(state.dailyDate)) {
      dates.add(state.dailyDate);
      stats.daily.completedDates = Array.from(dates).sort().slice(-365);
      stats.daily.streak = (stats.daily.streak || 0) + 1;
      if (stats.daily.streak > (stats.daily.bestStreak || 0)) {
        stats.daily.bestStreak = stats.daily.streak;
      }
    }
  }
  saveStats();
  saveSession();
}

function recordAbandonedStreakIfNeeded() {
  if (state && recordedCurrentRound && !isWon(state)) {
    stats[state.mode].streak = 0;
    saveStats();
  }
}

function setMsg(text) {
  msgEl.textContent = text;
}

function clearSelection() {
  selection = null;
}

function clearHint() {
  activeHint = null;
  hintQueue = [];
  hintPos = 0;
}

function startNewDeal({ mode = state?.mode || 'draw1', seed = null, isDaily = false, confirmReset = false } = {}) {
  if (confirmReset && state && state.moves > 0 && !isWon(state)) {
    recordAbandonedStreakIfNeeded();
  }
  stopAutoFinish();
  stopTimer();
  stopCascade();
  clearSelection();
  clearHint();
  const cleanMode = mode === 'draw3' ? 'draw3' : 'draw1';
  const utcDate = getUtcDateString();
  const chosenSeed = isDaily
    ? getDailySeed(utcDate, cleanMode, SEEDS)
    : seed !== null
      ? Number(seed) >>> 0
      : pickNextSeed(cleanMode);
  const verified = (SEEDS[cleanMode] || []).includes(chosenSeed);
  state = createGame({
    seed: chosenSeed,
    mode: cleanMode,
    verified,
    isDaily,
    dailyDate: isDaily ? utcDate : null,
  });
  elapsedSec = 0;
  recordedCurrentRound = false;
  overlayEl.hidden = true;
  statsOverlayEl.hidden = true;
  setMsg(
    isDaily
      ? `Daily ${utcDate} (${cleanMode === 'draw3' ? 'Draw 3' : 'Draw 1'}) — Deal #${chosenSeed}.`
      : `New ${cleanMode === 'draw3' ? 'Draw 3' : 'Draw 1'} deal #${chosenSeed}.`,
  );
  render({ animateFlip: false });
  saveSession();
}

function captureCardRects() {
  const map = new Map();
  for (const el of boardEl.querySelectorAll('[data-card-id]')) {
    map.set(el.dataset.cardId, el.getBoundingClientRect());
  }
  return map;
}

function playFlip(prevRects) {
  if (prefersReducedMotion() || !prevRects || prevRects.size === 0) return;
  for (const el of boardEl.querySelectorAll('[data-card-id]')) {
    const prev = prevRects.get(el.dataset.cardId);
    if (!prev) continue;
    const next = el.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    requestAnimationFrame(() => {
      el.style.transition = 'transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1)';
      el.style.transform = 'translate(0, 0)';
    });
  }
}

function buildCardEl(card, opts = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.dataset.cardId = card.id;
  if (!card.faceUp) {
    el.className = 'card back';
    el.textContent = '✦';
    el.setAttribute('aria-label', 'Face-down card');
    el.tabIndex = -1;
    return el;
  }
  el.className = `card face ${isRed(card.suit) ? 'red' : 'black'}${opts.playable ? ' playable' : ''}`;
  const label = cardLabel(card);
  el.setAttribute('aria-label', label);

  const corner = document.createElement('span');
  corner.className = 'corner';
  corner.textContent = label;

  const pip = document.createElement('span');
  pip.className = 'pip';
  pip.setAttribute('aria-hidden', 'true');
  pip.textContent = SUIT_GLYPH[card.suit];

  el.append(corner, pip);
  return el;
}

function isLegalTarget(targetType, targetIdx) {
  if (!selection || !selection.cards || selection.cards.length === 0) return false;
  const lead = selection.cards[0];
  if (targetType === 'foundation') {
    return selection.cards.length === 1 && canPlaceOnFoundation(lead, targetIdx, state.foundations);
  }
  if (targetType === 'tableau') {
    if (selection.source === 'tableau' && selection.from === targetIdx) return false;
    return canPlaceOnTableau(lead, state.tableau[targetIdx]);
  }
  return false;
}

function executeMove(move) {
  ensureStartedRoundRecorded();
  ensureTimer();
  const prevRects = captureCardRects();
  const res = applyMove(state, move, { recordUndo: true });
  if (!res.ok) {
    beep(240, 0.08);
    return false;
  }
  clearSelection();
  clearHint();
  if (move.type.includes('foundation')) beep(880, 0.08);
  else if (res.flipped) beep(720, 0.07);
  else beep(540, 0.05);

  if (res.won) {
    handleVictory();
  } else {
    render({ prevRects });
    saveSession();
  }
  return true;
}

function handleVictory() {
  recordWin();
  render({ animateFlip: false });
  beep(660, 0.09);
  setTimeout(() => beep(880, 0.09), 90);
  setTimeout(() => beep(1100, 0.14), 180);
  startCascade();
  const modeLabel = state.mode === 'draw3' ? 'Draw 3' : 'Draw 1';
  const ms = stats[state.mode];
  $('overlay-title').textContent = 'Constellation Complete!';
  $('overlay-copy').textContent = `You cleared ${modeLabel} deal #${state.seed} in ${state.moves} moves (${formatTime(elapsedSec)}) · Score ${state.score} · Streak ${ms.streak}.`;
  $('start-btn').textContent = 'Play next deal';
  $('replay-btn').hidden = false;
  overlayEl.hidden = false;
  setMsg(`Victory! ${modeLabel} deal #${state.seed} cleared in ${state.moves} moves.`);
}

function smartMoveSelection(sel) {
  if (!sel || sel.cards.length === 0) return false;
  const lead = sel.cards[0];
  if (sel.cards.length === 1) {
    const fIdx = SUITS.indexOf(lead.suit);
    if (canPlaceOnFoundation(lead, fIdx, state.foundations)) {
      const mType = sel.source === 'waste' ? 'waste-to-foundation' : 'tableau-to-foundation';
      return executeMove({ type: mType, from: sel.from, to: fIdx, card: lead });
    }
  }
  // Prefer non-empty columns before empty columns for Kings/stacks
  const candidates = [];
  for (let col = 0; col < 7; col++) {
    if (sel.source === 'tableau' && sel.from === col) continue;
    if (canPlaceOnTableau(lead, state.tableau[col])) {
      candidates.push(col);
    }
  }
  candidates.sort((a, b) => (state.tableau[b].length > 0 ? 1 : 0) - (state.tableau[a].length > 0 ? 1 : 0));
  if (candidates.length > 0) {
    const to = candidates[0];
    if (sel.source === 'waste') return executeMove({ type: 'waste-to-tableau', to, card: lead });
    if (sel.source === 'foundation') return executeMove({ type: 'foundation-to-tableau', from: sel.from, to, card: lead });
    return executeMove({ type: 'tableau-to-tableau', from: sel.from, cardIndex: sel.cardIndex, to, card: lead });
  }
  return false;
}

function attemptSelectOrMove(source, fromIdx, cardIndex, cards, cardEl) {
  if (autoFinishHandle) return;
  if (selection) {
    // Tapping the same selected card again triggers smart move!
    const sameCard =
      selection.source === source &&
      selection.from === fromIdx &&
      selection.cardIndex === cardIndex;
    if (sameCard) {
      const moved = smartMoveSelection(selection);
      if (!moved && cardEl) {
        cardEl.classList.add('nudge');
        setMsg(`No move for ${cardLabel(cards[0])}.`);
        clearSelection();
        render({ animateFlip: false });
      }
      return;
    }

    // Tapping a legal tableau target executes move
    if (source === 'tableau' && isLegalTarget('tableau', fromIdx)) {
      const lead = selection.cards[0];
      if (selection.source === 'waste') {
        executeMove({ type: 'waste-to-tableau', to: fromIdx, card: lead });
      } else if (selection.source === 'foundation') {
        executeMove({ type: 'foundation-to-tableau', from: selection.from, to: fromIdx, card: lead });
      } else {
        executeMove({
          type: 'tableau-to-tableau',
          from: selection.from,
          cardIndex: selection.cardIndex,
          to: fromIdx,
          card: lead,
        });
      }
      return;
    }

    // Tapping a legal foundation target executes move
    if (source === 'foundation' && isLegalTarget('foundation', fromIdx)) {
      const lead = selection.cards[0];
      const type = selection.source === 'waste' ? 'waste-to-foundation' : 'tableau-to-foundation';
      executeMove({ type, from: selection.from, to: fromIdx, card: lead });
      return;
    }
  }

  // Otherwise select the tapped card/stack if playable
  if (!cards || cards.length === 0) {
    clearSelection();
    render({ animateFlip: false });
    return;
  }
  selection = { source, from: fromIdx, cardIndex, cards };
  setMsg(`Selected ${cardLabel(cards[0])}. Tap a highlighted destination or tap again to auto-move.`);
  render({ animateFlip: false });
}

function attachPointerHandlers(cardEl, info) {
  cardEl.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    if (autoFinishHandle) return;
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const isTouch = e.pointerType === 'touch';
    let dragging = false;
    let ghostWrap = null;
    let baseRect = null;
    let offsetX = 0;
    let offsetY = 0;

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if (ghostWrap) ghostWrap.remove();
      for (const el of boardEl.querySelectorAll('.dragging-hidden')) {
        el.style.visibility = '';
        el.classList.remove('dragging-hidden');
      }
    };

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) >= 8) {
        dragging = true;
        selection = {
          source: info.source,
          from: info.from,
          cardIndex: info.cardIndex,
          cards: info.cards,
        };
        baseRect = cardEl.getBoundingClientRect();
        offsetX = startX - baseRect.left;
        offsetY = startY - baseRect.top;

        ghostWrap = document.createElement('div');
        ghostWrap.className = 'drag-stack';
        ghostWrap.style.width = `${baseRect.width}px`;
        ghostWrap.style.height = `${baseRect.height}px`;

        const stepPx = Math.min(24, Math.max(16, baseRect.height * 0.25));
        info.cards.forEach((c, idx) => {
          const clone = buildCardEl(c, { playable: true });
          clone.style.top = `${idx * stepPx}px`;
          clone.style.width = `${baseRect.width}px`;
          ghostWrap.append(clone);
          const orig = boardEl.querySelector(`[data-card-id="${c.id}"]`);
          if (orig) {
            orig.style.visibility = 'hidden';
            orig.classList.add('dragging-hidden');
          }
        });
        dragLayerEl.append(ghostWrap);
        // Show valid drop targets while dragging
        for (const el of boardEl.querySelectorAll('[data-drop-type]')) {
          const dt = el.dataset.dropType;
          const di = Number(el.dataset.dropIdx);
          if (isLegalTarget(dt, di)) el.classList.add('target-ready');
        }
      }
      if (dragging && ghostWrap) {
        const lift = isTouch ? -18 : 0;
        ghostWrap.style.left = `${ev.clientX - offsetX}px`;
        ghostWrap.style.top = `${ev.clientY - offsetY + lift}px`;
      }
    };

    const onUp = () => {
      if (!dragging) {
        cleanup();
        attemptSelectOrMove(info.source, info.from, info.cardIndex, info.cards, cardEl);
        return;
      }

      const ghostRect = ghostWrap.firstElementChild.getBoundingClientRect();
      let bestTarget = null;
      let bestArea = 0;
      const pad = 8;
      for (const el of boardEl.querySelectorAll('[data-drop-type]')) {
        const dt = el.dataset.dropType;
        const di = Number(el.dataset.dropIdx);
        if (!isLegalTarget(dt, di)) continue;
        const r = el.getBoundingClientRect();
        const ix = Math.max(0, Math.min(ghostRect.right + pad, r.right + pad) - Math.max(ghostRect.left - pad, r.left - pad));
        const iy = Math.max(0, Math.min(ghostRect.bottom + pad, r.bottom + pad) - Math.max(ghostRect.top - pad, r.top - pad));
        const area = ix * iy;
        if (area > bestArea) {
          bestArea = area;
          bestTarget = { dt, di };
        }
      }

      cleanup();
      if (bestTarget && bestArea > 0) {
        const lead = info.cards[0];
        if (bestTarget.dt === 'foundation') {
          const type = info.source === 'waste' ? 'waste-to-foundation' : 'tableau-to-foundation';
          executeMove({ type, from: info.from, to: bestTarget.di, card: lead });
        } else if (info.source === 'waste') {
          executeMove({ type: 'waste-to-tableau', to: bestTarget.di, card: lead });
        } else if (info.source === 'foundation') {
          executeMove({ type: 'foundation-to-tableau', from: info.from, to: bestTarget.di, card: lead });
        } else {
          executeMove({
            type: 'tableau-to-tableau',
            from: info.from,
            cardIndex: info.cardIndex,
            to: bestTarget.di,
            card: lead,
          });
        }
      } else {
        clearSelection();
        render({ animateFlip: false });
      }
    };

    const onCancel = () => {
      cleanup();
      clearSelection();
      render({ animateFlip: false });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  });
}

function isHintSource(kind, idx, cardId) {
  if (!activeHint) return false;
  const m = activeHint.move;
  if (kind === 'stock' && (m.type === 'draw-stock' || m.type === 'recycle-stock')) return true;
  if (kind === 'card' && m.card && m.card.id === cardId) return true;
  return false;
}

function isHintTarget(kind, idx) {
  if (!activeHint) return false;
  const m = activeHint.move;
  if (kind === 'foundation' && (m.type === 'waste-to-foundation' || m.type === 'tableau-to-foundation') && m.to === idx) {
    return true;
  }
  if (kind === 'tableau' && (m.type === 'waste-to-tableau' || m.type === 'tableau-to-tableau' || m.type === 'foundation-to-tableau') && m.to === idx) {
    return true;
  }
  return false;
}

function render({ prevRects = null, animateFlip = true } = {}) {
  if (!state) return;

  scoreEl.textContent = String(state.score);
  movesEl.textContent = String(state.moves);
  timeEl.textContent = formatTime(elapsedSec);
  undoBtn.disabled = state.undoStack.length === 0;

  draw1Btn.setAttribute('aria-pressed', state.mode === 'draw1' ? 'true' : 'false');
  draw3Btn.setAttribute('aria-pressed', state.mode === 'draw3' ? 'true' : 'false');
  leftHandBtn.setAttribute('aria-pressed', leftHand ? 'true' : 'false');
  soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
  soundBtn.textContent = soundOn ? 'Sound on' : 'Sound off';

  const today = getUtcDateString();
  const dailyDone = (stats.daily?.completedDates || []).includes(today);
  dailyBtn.setAttribute('aria-pressed', state.isDaily ? 'true' : 'false');

  if (state.isDaily) {
    dealBadgeEl.textContent = dailyDone ? `★ Daily ${state.dailyDate} ✓` : `★ Daily ${state.dailyDate}`;
    dealBadgeEl.className = dailyDone ? 'badge daily-done' : 'badge';
  } else {
    dealBadgeEl.textContent = state.verified ? `Deal #${state.seed} · Verified` : `Deal #${state.seed} · Custom`;
    dealBadgeEl.className = 'badge';
  }

  const autoEligible = canAutoFinish(state);
  autoFinishBtn.hidden = !autoEligible;

  boardEl.innerHTML = '';

  // Top row: Stock, Waste, spacer, 4 Foundations
  const topRow = document.createElement('div');
  topRow.className = `top-row${leftHand ? ' left-hand' : ''}`;

  const stockSlot = document.createElement('button');
  stockSlot.type = 'button';
  stockSlot.className = `pile-slot stock-slot${isHintSource('stock', 0) ? ' hint-glow' : ''}`;
  stockSlot.setAttribute(
    'aria-label',
    state.stock.length > 0 ? `Stock (${state.stock.length} cards left). Tap to draw.` : 'Empty stock. Tap to recycle waste.',
  );
  if (state.stock.length > 0) {
    const backCard = buildCardEl({ ...state.stock[state.stock.length - 1], faceUp: false });
    backCard.style.pointerEvents = 'none';
    const count = document.createElement('span');
    count.textContent = String(state.stock.length);
    count.style.cssText = 'position:absolute;bottom:4px;right:6px;font-size:11px;font-weight:700;color:#c9c0ea';
    backCard.append(count);
    stockSlot.append(backCard);
  } else {
    stockSlot.textContent = state.waste.length > 0 ? '↻' : '·';
  }
  stockSlot.addEventListener('click', () => {
    if (autoFinishHandle) return;
    if (state.stock.length > 0) executeMove({ type: 'draw-stock' });
    else if (state.waste.length > 0) executeMove({ type: 'recycle-stock' });
    else setMsg('Stock and waste are both empty.');
  });
  topRow.append(stockSlot);

  // Waste slot (Draw-1 shows top; Draw-3 fans top 3)
  const wasteSlot = document.createElement('div');
  wasteSlot.className = 'pile-slot waste-slot';
  wasteSlot.setAttribute('aria-label', `Waste pile (${state.waste.length} cards)`);
  const visibleCount = state.mode === 'draw3' ? Math.min(3, state.waste.length) : Math.min(1, state.waste.length);
  const visibleWaste = state.waste.slice(state.waste.length - visibleCount);
  visibleWaste.forEach((card, idx) => {
    const isTop = idx === visibleWaste.length - 1;
    const isSelected = selection && selection.source === 'waste' && isTop;
    const cardEl = buildCardEl(card, { playable: isTop });
    if (state.mode === 'draw3') {
      cardEl.classList.add(`waste-fan-${idx}`);
    }
    if (isSelected) cardEl.classList.add('selected');
    if (isTop && isHintSource('card', 0, card.id)) cardEl.classList.add('hint-glow');
    if (isTop) {
      attachPointerHandlers(cardEl, { source: 'waste', from: 0, cardIndex: state.waste.length - 1, cards: [card] });
    } else {
      cardEl.tabIndex = -1;
      cardEl.style.cursor = 'default';
    }
    wasteSlot.append(cardEl);
  });
  topRow.append(wasteSlot);

  const spacer = document.createElement('div');
  spacer.className = 'foundations-spacer';
  spacer.setAttribute('aria-hidden', 'true');
  topRow.append(spacer);

  // 4 Foundation slots
  for (let f = 0; f < 4; f++) {
    const fSlot = document.createElement('div');
    fSlot.className = `pile-slot foundation-slot f-slot-${f}`;
    fSlot.dataset.dropType = 'foundation';
    fSlot.dataset.dropIdx = String(f);
    fSlot.setAttribute('aria-label', `${SUITS[f]} foundation (${state.foundations[f].length}/13)`);
    if (isLegalTarget('foundation', f)) fSlot.classList.add('target-ready');
    if (isHintTarget('foundation', f)) fSlot.classList.add('hint-glow');

    const pile = state.foundations[f];
    if (pile.length === 0) {
      fSlot.textContent = SUIT_GLYPH[SUITS[f]];
      fSlot.addEventListener('click', () => {
        if (selection && isLegalTarget('foundation', f)) {
          const lead = selection.cards[0];
          const type = selection.source === 'waste' ? 'waste-to-foundation' : 'tableau-to-foundation';
          executeMove({ type, from: selection.from, to: f, card: lead });
        }
      });
    } else {
      const top = pile[pile.length - 1];
      const cardEl = buildCardEl(top, { playable: true });
      if (selection && selection.source === 'foundation' && selection.from === f) {
        cardEl.classList.add('selected');
      }
      attachPointerHandlers(cardEl, { source: 'foundation', from: f, cardIndex: pile.length - 1, cards: [top] });
      fSlot.append(cardEl);
    }
    topRow.append(fSlot);
  }
  boardEl.append(topRow);

  // Tableau 7 columns
  const tabRow = document.createElement('div');
  tabRow.className = 'tableau-row';
  const boardWidth = Math.max(300, boardEl.clientWidth || 374);
  const colWidth = (boardWidth - (boardWidth >= 640 ? 60 : 24)) / 7;
  const cardHeight = colWidth * 1.4;
  const isPhone = boardWidth < 560;

  let maxColHeight = cardHeight + 40;
  for (let col = 0; col < 7; col++) {
    const colEl = document.createElement('div');
    colEl.className = 'tableau-col';
    colEl.dataset.col = String(col);

    const cards = state.tableau[col];
    if (cards.length === 0) {
      const empty = document.createElement('button');
      empty.type = 'button';
      empty.className = 'tableau-empty';
      empty.textContent = 'K';
      empty.dataset.dropType = 'tableau';
      empty.dataset.dropIdx = String(col);
      empty.setAttribute('aria-label', `Empty column ${col + 1} (Kings only)`);
      if (isLegalTarget('tableau', col)) empty.classList.add('target-ready');
      if (isHintTarget('tableau', col)) empty.classList.add('hint-glow');
      empty.addEventListener('click', () => {
        if (selection && isLegalTarget('tableau', col)) {
          const lead = selection.cards[0];
          if (selection.source === 'waste') executeMove({ type: 'waste-to-tableau', to: col, card: lead });
          else if (selection.source === 'foundation') executeMove({ type: 'foundation-to-tableau', from: selection.from, to: col, card: lead });
          else executeMove({ type: 'tableau-to-tableau', from: selection.from, cardIndex: selection.cardIndex, to: col, card: lead });
        }
      });
      colEl.append(empty);
    } else {
      // Dynamic vertical compression so tall stacks fit cleanly on 390x844
      const downCount = cards.filter((c) => !c.faceUp).length;
      const upCount = cards.length - downCount;
      let downStep = isPhone ? 9 : 14;
      let upStep = isPhone ? 21 : 28;
      const maxAllowedHeight = isPhone ? 345 : 440;
      const rawStack = downCount * downStep + Math.max(0, upCount - 1) * upStep + cardHeight;
      if (rawStack > maxAllowedHeight) {
        const avail = Math.max(80, maxAllowedHeight - cardHeight);
        const totalSteps = downCount * 0.45 + Math.max(0, upCount - 1);
        const unit = avail / Math.max(1, totalSteps);
        downStep = Math.max(5, Math.floor(unit * 0.45));
        upStep = Math.max(13, Math.floor(unit));
      }

      let y = 0;
      cards.forEach((card, idx) => {
        const isLast = idx === cards.length - 1;
        const cardEl = buildCardEl(card, { playable: card.faceUp });
        cardEl.style.top = `${y}px`;
        cardEl.style.zIndex = String(idx + 1);
        if (isLast) {
          cardEl.dataset.dropType = 'tableau';
          cardEl.dataset.dropIdx = String(col);
          if (isLegalTarget('tableau', col)) cardEl.classList.add('target-ready');
          if (isHintTarget('tableau', col)) cardEl.classList.add('hint-glow');
        }
        if (
          selection &&
          selection.source === 'tableau' &&
          selection.from === col &&
          idx >= selection.cardIndex
        ) {
          cardEl.classList.add('selected');
        }
        if (isHintSource('card', col, card.id)) {
          cardEl.classList.add('hint-glow');
        }
        if (card.faceUp) {
          attachPointerHandlers(cardEl, {
            source: 'tableau',
            from: col,
            cardIndex: idx,
            cards: cards.slice(idx),
          });
        }
        colEl.append(cardEl);
        y += card.faceUp ? upStep : downStep;
      });
      const colH = y - (cards[cards.length - 1].faceUp ? upStep : downStep) + cardHeight + 6;
      colEl.style.height = `${Math.ceil(colH)}px`;
      if (colH > maxColHeight) maxColHeight = colH;
    }
    tabRow.append(colEl);
  }
  tabRow.style.minHeight = `${Math.ceil(maxColHeight)}px`;
  boardEl.append(tabRow);

  if (animateFlip && prevRects) {
    playFlip(prevRects);
  }
  syncAgentReadout();
}

function syncAgentReadout() {
  if (!state) return;
  const snapshot = getAgentState(state, stats, { elapsedSec });
  window.__PATIENCE_SNAPSHOT__ = snapshot;
  if (agentJsonEl) {
    agentJsonEl.textContent = JSON.stringify(snapshot, null, 2);
  }
}

Object.defineProperty(window, '__PATIENCE_STATE__', {
  configurable: true,
  get() {
    if (!state) return null;
    return getAgentState(state, stats, { elapsedSec });
  },
});

function showHint() {
  if (!state || isWon(state)) return;
  if (hintQueue.length === 0) {
    hintQueue = findHints(state, (s, opts) => solveDeal(s, opts));
    hintPos = 0;
  } else {
    hintPos = (hintPos + 1) % hintQueue.length;
  }
  if (hintQueue.length === 0) {
    activeHint = null;
    setMsg('No useful moves left — try Undo or New deal.');
    beep(240, 0.09);
  } else {
    activeHint = hintQueue[hintPos];
    setMsg(`Hint: ${activeHint.text}`);
    beep(760, 0.06);
  }
  render({ animateFlip: false });
}

function triggerAutoFinish() {
  if (!state || !canAutoFinish(state) || autoFinishHandle) return;
  ensureStartedRoundRecorded();
  ensureTimer();
  const prevSnapshotForUndo = {
    stock: state.stock.map((c) => ({ ...c })),
    waste: state.waste.map((c) => ({ ...c })),
    foundations: state.foundations.map((f) => f.map((c) => ({ ...c }))),
    tableau: state.tableau.map((col) => col.map((c) => ({ ...c }))),
    score: state.score,
    moves: state.moves,
    recycles: state.recycles,
  };
  state.undoStack.push(prevSnapshotForUndo);

  if (prefersReducedMotion()) {
    let guard = 0;
    while (!isWon(state) && guard++ < 150) {
      const m = nextAutoFinishMove(state);
      if (!m) break;
      applyMove(state, m, { recordUndo: false });
    }
    if (isWon(state)) handleVictory();
    else render({ animateFlip: false });
    return;
  }

  let stepPitch = 560;
  autoFinishHandle = setInterval(() => {
    const m = nextAutoFinishMove(state);
    if (!m) {
      stopAutoFinish();
      render({ animateFlip: false });
      return;
    }
    const prevRects = captureCardRects();
    applyMove(state, m, { recordUndo: false });
    stepPitch = Math.min(1180, stepPitch + 18);
    beep(stepPitch, 0.05, 0.025);
    if (isWon(state)) {
      handleVictory();
    } else {
      render({ prevRects });
    }
  }, 85);
}

function renderStatsModal() {
  const modeCard = (title, m) => {
    const pct = m.played > 0 ? Math.round((m.wins / m.played) * 100) : 0;
    return `
      <div class="stat-card">
        <h3>${title}</h3>
        <ul>
          <li>Wins: <strong>${m.wins}/${m.played}</strong> (${pct}%)</li>
          <li>Streak: <strong>${m.streak}</strong> (Best ${m.bestStreak})</li>
          <li>Best score: <strong>${m.bestScore}</strong></li>
          <li>Fewest moves: <strong>${m.fewestMoves ?? '—'}</strong></li>
          <li>Fastest win: <strong>${m.fastestSec !== null ? formatTime(m.fastestSec) : '—'}</strong></li>
        </ul>
      </div>`;
  };
  const d = stats.daily || { completedDates: [], streak: 0, bestStreak: 0 };
  const dailyCard = `
    <div class="stat-card">
      <h3>Daily Deals</h3>
      <ul>
        <li>Completed: <strong>${(d.completedDates || []).length}</strong></li>
        <li>Streak: <strong>${d.streak || 0}</strong> (Best ${d.bestStreak || 0})</li>
        <li>Today (${getUtcDateString()}): <strong>${(d.completedDates || []).includes(getUtcDateString()) ? 'Cleared ✓' : 'Open'}</strong></li>
      </ul>
    </div>`;
  statsBodyEl.innerHTML = `<div class="stats-grid">${modeCard('Draw 1', stats.draw1)}${modeCard('Draw 3', stats.draw3)}${dailyCard}</div>`;
  statsOverlayEl.hidden = false;
}

// Button handlers
undoBtn.addEventListener('click', () => {
  if (autoFinishHandle) stopAutoFinish();
  if (undoMove(state)) {
    clearSelection();
    clearHint();
    beep(420, 0.05);
    setMsg('Undone.');
    render({ animateFlip: false });
    saveSession();
  }
});

hintBtn.addEventListener('click', showHint);
autoFinishBtn.addEventListener('click', triggerAutoFinish);

draw1Btn.addEventListener('click', () => {
  if (state.mode === 'draw1') return;
  startNewDeal({ mode: 'draw1', confirmReset: true });
});

draw3Btn.addEventListener('click', () => {
  if (state.mode === 'draw3') return;
  startNewDeal({ mode: 'draw3', confirmReset: true });
});

dailyBtn.addEventListener('click', () => {
  startNewDeal({ mode: state.mode, isDaily: true, confirmReset: true });
});

newDealBtn.addEventListener('click', () => {
  startNewDeal({ mode: state.mode, isDaily: false, confirmReset: true });
});

statsBtn.addEventListener('click', () => {
  if (!statsOverlayEl.hidden) statsOverlayEl.hidden = true;
  else renderStatsModal();
});

$('close-stats').addEventListener('click', () => {
  statsOverlayEl.hidden = true;
});

leftHandBtn.addEventListener('click', () => {
  leftHand = !leftHand;
  savePrefs();
  render({ animateFlip: false });
});

soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  savePrefs();
  render({ animateFlip: false });
  if (soundOn) beep(700, 0.07);
});

$('start-btn').addEventListener('click', () => {
  if (isWon(state)) {
    startNewDeal({ mode: state.mode, isDaily: false, confirmReset: false });
  } else {
    overlayEl.hidden = true;
  }
});

$('replay-btn').addEventListener('click', () => {
  startNewDeal({ mode: state.mode, seed: state.seed, isDaily: state.isDaily, confirmReset: false });
});

// Keyboard shortcuts (Wang VS speed + accessibility)
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();

  if (key === ' ' || key === 'd') {
    e.preventDefault();
    if (state.stock.length > 0) executeMove({ type: 'draw-stock' });
    else if (state.waste.length > 0) executeMove({ type: 'recycle-stock' });
    return;
  }
  if (key === 'z' || (e.ctrlKey && key === 'z')) {
    e.preventDefault();
    undoBtn.click();
    return;
  }
  if (key === 'h') {
    e.preventDefault();
    showHint();
    return;
  }
  if (key === 'a' && canAutoFinish(state)) {
    e.preventDefault();
    triggerAutoFinish();
    return;
  }
  if (key === 'n') {
    e.preventDefault();
    newDealBtn.click();
    return;
  }
  if (key === 'escape') {
    clearSelection();
    clearHint();
    statsOverlayEl.hidden = true;
    render({ animateFlip: false });
    return;
  }
  if (key === 'w' && state.waste.length > 0) {
    e.preventDefault();
    const top = state.waste[state.waste.length - 1];
    attemptSelectOrMove('waste', 0, state.waste.length - 1, [top], null);
    return;
  }
  if (key === 'f' && selection && selection.cards.length === 1) {
    e.preventDefault();
    const lead = selection.cards[0];
    const fIdx = SUITS.indexOf(lead.suit);
    if (isLegalTarget('foundation', fIdx)) {
      const type = selection.source === 'waste' ? 'waste-to-foundation' : 'tableau-to-foundation';
      executeMove({ type, from: selection.from, to: fIdx, card: lead });
    }
    return;
  }
  if (/^[1-7]$/.test(key)) {
    e.preventDefault();
    const col = Number(key) - 1;
    if (selection && isLegalTarget('tableau', col)) {
      const lead = selection.cards[0];
      if (selection.source === 'waste') executeMove({ type: 'waste-to-tableau', to: col, card: lead });
      else if (selection.source === 'foundation') executeMove({ type: 'foundation-to-tableau', from: selection.from, to: col, card: lead });
      else executeMove({ type: 'tableau-to-tableau', from: selection.from, cardIndex: selection.cardIndex, to: col, card: lead });
      return;
    }
    const pile = state.tableau[col];
    const firstUp = pile.findIndex((c) => c.faceUp);
    if (firstUp >= 0) {
      attemptSelectOrMove('tableau', col, firstUp, pile.slice(firstUp), null);
    }
  }
});

// Boot from URL params or saved session
soundOn = prefs.soundOn;
leftHand = prefs.leftHand;

const params = new URLSearchParams(location.search);
const urlMode = params.get('mode') === 'draw3' ? 'draw3' : params.get('mode') === 'draw1' ? 'draw1' : null;
const urlSeed = params.get('seed') ? Number(params.get('seed')) : null;
const urlDaily = params.get('daily') === '1';

$('loading').remove();

if (urlMode || urlSeed || urlDaily) {
  startNewDeal({
    mode: urlMode || 'draw1',
    seed: Number.isFinite(urlSeed) && urlSeed > 0 ? urlSeed : null,
    isDaily: urlDaily,
    confirmReset: false,
  });
} else {
  const saved = loadSession();
  if (saved && !isWon(saved.state)) {
    state = saved.state;
    elapsedSec = saved.elapsedSec || 0;
    recordedCurrentRound = !!saved.recordedCurrentRound;
    setMsg(`Resumed ${state.mode === 'draw3' ? 'Draw 3' : 'Draw 1'} deal #${state.seed}.`);
    render({ animateFlip: false });
  } else {
    startNewDeal({ mode: 'draw1', confirmReset: false });
    $('overlay-title').textContent = 'How to play';
    $('overlay-copy').textContent =
      'Build all four star foundations from Ace to King by suit. Stack tableau cards in descending rank and alternating colors. Every deal here is verified winnable.';
    $('start-btn').textContent = 'Play now';
    $('replay-btn').hidden = true;
    overlayEl.hidden = false;
  }
}
