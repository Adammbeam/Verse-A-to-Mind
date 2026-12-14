// Bounded thoughtful-Klondike DFS solver inspired by Blake & Gent (arXiv:1906.12314).
// Used offline to verify guaranteed-winnable Draw-1/Draw-3 seeds and online for smart hints.

import {
  SUITS,
  applyMove,
  canPlaceOnFoundation,
  canPlaceOnTableau,
  cloneCard,
  isSafeFoundationCard,
  isWon,
} from './rules.js';

function cloneSim(state) {
  return {
    mode: state.mode,
    stock: state.stock.map(cloneCard),
    waste: state.waste.map(cloneCard),
    foundations: state.foundations.map((f) => f.map(cloneCard)),
    tableau: state.tableau.map((col) => col.map(cloneCard)),
    score: state.score,
    moves: state.moves,
    recycles: state.recycles,
  };
}

function hashState(s) {
  const f = `${s.foundations[0].length},${s.foundations[1].length},${s.foundations[2].length},${s.foundations[3].length}`;
  const st = s.stock.map((c) => c.id).join('.');
  const wa = s.waste.map((c) => c.id).join('.');
  // Symmetry-break empty columns and column order when hashing
  const cols = s.tableau
    .map((col) => col.map((c) => (c.faceUp ? c.id : c.id.toLowerCase())).join('.'))
    .sort()
    .join('|');
  return `${f}#${st}#${wa}#${cols}`;
}

function autoPromoteSafe(sim, outMoves) {
  let changed = true;
  while (changed) {
    changed = false;
    if (sim.waste.length > 0) {
      const top = sim.waste[sim.waste.length - 1];
      const fIdx = SUITS.indexOf(top.suit);
      if (canPlaceOnFoundation(top, fIdx, sim.foundations) && isSafeFoundationCard(top, sim.foundations)) {
        const m = { type: 'waste-to-foundation', to: fIdx, card: cloneCard(top) };
        applyMove(sim, m, { recordUndo: false });
        outMoves.push(m);
        changed = true;
        continue;
      }
    }
    for (let col = 0; col < 7; col++) {
      const pile = sim.tableau[col];
      if (pile.length === 0) continue;
      const top = pile[pile.length - 1];
      const fIdx = SUITS.indexOf(top.suit);
      if (top.faceUp && canPlaceOnFoundation(top, fIdx, sim.foundations) && isSafeFoundationCard(top, sim.foundations)) {
        const m = { type: 'tableau-to-foundation', from: col, to: fIdx, card: cloneCard(top) };
        applyMove(sim, m, { recordUndo: false });
        outMoves.push(m);
        changed = true;
        break;
      }
    }
  }
}

function candidateMoves(sim, cycleDrawsWithoutPlay) {
  const scored = [];
  const hasWaitingKing =
    (sim.waste.length > 0 && sim.waste[sim.waste.length - 1].rank === 13) ||
    sim.tableau.some((col) => col.length > 1 && col.some((c, i) => i > 0 && c.faceUp && c.rank === 13 && !col[i - 1].faceUp));

  // Tableau -> Tableau
  let usedEmptyTarget = false;
  for (let from = 0; from < 7; from++) {
    const col = sim.tableau[from];
    if (col.length === 0) continue;
    for (let idx = 0; idx < col.length; idx++) {
      const lead = col[idx];
      if (!lead.faceUp) continue;
      const below = idx > 0 ? col[idx - 1] : null;
      const exposesDown = !!(below && !below.faceUp);
      const empties = idx === 0;
      // Only split a face-up run if it exposes a card immediately playable to foundation
      if (below && below.faceUp && !canPlaceOnFoundation(below, SUITS.indexOf(below.suit), sim.foundations)) {
        continue;
      }
      for (let to = 0; to < 7; to++) {
        if (to === from) continue;
        const target = sim.tableau[to];
        if (!canPlaceOnTableau(lead, target)) continue;
        if (empties && target.length === 0) continue;
        if (target.length === 0) {
          if (usedEmptyTarget) continue; // symmetry: all empty columns are equivalent
          if (!exposesDown && !hasWaitingKing) continue;
          usedEmptyTarget = true;
        }
        let score = 40;
        if (exposesDown) score = 120 + idx;
        else if (empties && hasWaitingKing) score = 95;
        else if (below && below.faceUp) score = 80;
        scored.push({
          score,
          play: true,
          move: { type: 'tableau-to-tableau', from, cardIndex: idx, to, card: cloneCard(lead) },
        });
      }
    }
  }

  // Waste -> Foundation (non-safe) and Waste -> Tableau
  if (sim.waste.length > 0) {
    const top = sim.waste[sim.waste.length - 1];
    const fIdx = SUITS.indexOf(top.suit);
    if (canPlaceOnFoundation(top, fIdx, sim.foundations)) {
      scored.push({
        score: 75,
        play: true,
        move: { type: 'waste-to-foundation', to: fIdx, card: cloneCard(top) },
      });
    }
    let usedEmptyWasteTarget = false;
    for (let to = 0; to < 7; to++) {
      const target = sim.tableau[to];
      if (!canPlaceOnTableau(top, target)) continue;
      if (target.length === 0) {
        if (usedEmptyWasteTarget) continue;
        usedEmptyWasteTarget = true;
      }
      scored.push({ score: 85, play: true, move: { type: 'waste-to-tableau', to, card: cloneCard(top) } });
    }
  }

  // Non-safe Tableau -> Foundation
  for (let from = 0; from < 7; from++) {
    const col = sim.tableau[from];
    if (col.length === 0) continue;
    const top = col[col.length - 1];
    const fIdx = SUITS.indexOf(top.suit);
    if (top.faceUp && canPlaceOnFoundation(top, fIdx, sim.foundations)) {
      scored.push({
        score: 65,
        play: true,
        move: { type: 'tableau-to-foundation', from, to: fIdx, card: cloneCard(top) },
      });
    }
  }

  // Stock draw or recycle (bounded so solver does not spin endlessly around empty cycles)
  const maxDrawsPerCycle = sim.stock.length + sim.waste.length + 2;
  if (cycleDrawsWithoutPlay < maxDrawsPerCycle) {
    if (sim.stock.length > 0) {
      scored.push({ score: 30, play: false, move: { type: 'draw-stock' } });
    } else if (sim.waste.length > 0) {
      scored.push({ score: 25, play: false, move: { type: 'recycle-stock' } });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export function solveDeal(state, { maxNodes = 25000, maxDepth = 260 } = {}) {
  const visited = new Set();
  let explored = 0;

  function dfs(sim, depth, cycleDraws) {
    if (explored >= maxNodes || depth >= maxDepth) return null;
    explored += 1;

    const forced = [];
    autoPromoteSafe(sim, forced);
    if (isWon(sim)) return forced;

    const key = hashState(sim);
    if (visited.has(key)) return null;
    visited.add(key);

    const nextList = candidateMoves(sim, cycleDraws);
    for (const item of nextList) {
      if (explored >= maxNodes) break;
      const child = cloneSim(sim);
      const res = applyMove(child, item.move, { recordUndo: false });
      if (!res.ok) continue;
      if (isWon(child)) {
        return [...forced, item.move];
      }
      const nextDraws = item.play ? 0 : cycleDraws + 1;
      const tail = dfs(child, depth + 1 + forced.length, nextDraws);
      if (tail) {
        return [...forced, item.move, ...tail];
      }
    }
    return null;
  }

  const root = cloneSim(state);
  const moves = dfs(root, 0, 0);
  return {
    solvable: !!moves,
    moves: moves || [],
    explored,
  };
}
