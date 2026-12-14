// Pure Klondike Solitaire engine for Patience of Stars (zero DOM dependencies).

export const SUITS = ['S', 'H', 'C', 'D'];
export const SUIT_GLYPH = { S: '♠', H: '♥', C: '♣', D: '♦' };
export const SUIT_NAME = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
export const RANK_LABEL = {
  1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7',
  8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K',
};

export function isRed(suit) {
  return suit === 'H' || suit === 'D';
}

export function cardLabel(card) {
  return `${RANK_LABEL[card.rank]}${SUIT_GLYPH[card.suit]}`;
}

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDeck(seed) {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ suit, rank, faceUp: false, id: `${suit}${rank}` });
    }
  }
  const rng = mulberry32(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function cloneCard(c) {
  return { suit: c.suit, rank: c.rank, faceUp: c.faceUp, id: c.id };
}

export function snapshotBoard(state) {
  return {
    stock: state.stock.map(cloneCard),
    waste: state.waste.map(cloneCard),
    foundations: state.foundations.map((f) => f.map(cloneCard)),
    tableau: state.tableau.map((col) => col.map(cloneCard)),
    score: state.score,
    moves: state.moves,
    recycles: state.recycles,
  };
}

export function createGame({
  seed = 1,
  mode = 'draw1',
  verified = false,
  isDaily = false,
  dailyDate = null,
} = {}) {
  const cleanMode = mode === 'draw3' ? 'draw3' : 'draw1';
  const cleanSeed = (Number(seed) >>> 0) || 1;
  const deck = buildDeck(cleanSeed);
  const tableau = [[], [], [], [], [], [], []];
  let idx = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = deck[idx++];
      card.faceUp = row === col;
      tableau[col].push(card);
    }
  }
  const stock = deck.slice(idx).map((c) => ({ ...c, faceUp: false }));
  return {
    mode: cleanMode,
    seed: cleanSeed,
    verified: !!verified,
    isDaily: !!isDaily,
    dailyDate: dailyDate || null,
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    score: 0,
    moves: 0,
    undoCount: 0,
    recycles: 0,
    undoStack: [],
  };
}

export function isWon(state) {
  return (
    state.foundations[0].length === 13 &&
    state.foundations[1].length === 13 &&
    state.foundations[2].length === 13 &&
    state.foundations[3].length === 13
  );
}

export function canPlaceOnTableau(card, targetCol) {
  if (!card) return false;
  if (targetCol.length === 0) return card.rank === 13;
  const top = targetCol[targetCol.length - 1];
  return top.faceUp && isRed(card.suit) !== isRed(top.suit) && card.rank === top.rank - 1;
}

export function canPlaceOnFoundation(card, foundationIdx, foundations) {
  if (!card) return false;
  if (SUITS.indexOf(card.suit) !== foundationIdx) return false;
  const pile = foundations[foundationIdx];
  if (pile.length === 0) return card.rank === 1;
  return pile[pile.length - 1].rank === card.rank - 1;
}

export function isSafeFoundationCard(card, foundations) {
  if (!card) return false;
  if (card.rank <= 2) return true;
  const oppSuits = isRed(card.suit) ? [0, 2] : [1, 3];
  const minOpp = Math.min(foundations[oppSuits[0]].length, foundations[oppSuits[1]].length);
  return minOpp >= card.rank - 1;
}

export function getLegalMoves(state) {
  const moves = [];
  // 1. Waste top -> Foundation / Tableau
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    const fIdx = SUITS.indexOf(top.suit);
    if (canPlaceOnFoundation(top, fIdx, state.foundations)) {
      moves.push({ type: 'waste-to-foundation', to: fIdx, card: top });
    }
    for (let col = 0; col < 7; col++) {
      if (canPlaceOnTableau(top, state.tableau[col])) {
        moves.push({ type: 'waste-to-tableau', to: col, card: top });
      }
    }
  }

  // 2. Tableau -> Foundation (single top card) & Tableau -> Tableau (valid face-up runs)
  for (let from = 0; from < 7; from++) {
    const col = state.tableau[from];
    if (col.length === 0) continue;
    const top = col[col.length - 1];
    const fIdx = SUITS.indexOf(top.suit);
    if (top.faceUp && canPlaceOnFoundation(top, fIdx, state.foundations)) {
      moves.push({ type: 'tableau-to-foundation', from, to: fIdx, card: top });
    }
    for (let cardIndex = 0; cardIndex < col.length; cardIndex++) {
      const lead = col[cardIndex];
      if (!lead.faceUp) continue;
      for (let to = 0; to < 7; to++) {
        if (to === from) continue;
        if (canPlaceOnTableau(lead, state.tableau[to])) {
          moves.push({
            type: 'tableau-to-tableau',
            from,
            cardIndex,
            to,
            card: lead,
            count: col.length - cardIndex,
          });
        }
      }
    }
  }

  // 3. Foundation top -> Tableau (pull-back allowed)
  for (let fIdx = 0; fIdx < 4; fIdx++) {
    const pile = state.foundations[fIdx];
    if (pile.length === 0) continue;
    const top = pile[pile.length - 1];
    for (let to = 0; to < 7; to++) {
      if (canPlaceOnTableau(top, state.tableau[to])) {
        moves.push({ type: 'foundation-to-tableau', from: fIdx, to, card: top });
      }
    }
  }

  // 4. Stock draw or recycle
  if (state.stock.length > 0) {
    moves.push({ type: 'draw-stock' });
  } else if (state.waste.length > 0) {
    moves.push({ type: 'recycle-stock' });
  }

  return moves;
}

export function applyMove(state, move, { recordUndo = true } = {}) {
  if (!move || !move.type) return { ok: false, reason: 'Invalid move' };
  const prev = recordUndo ? snapshotBoard(state) : null;
  let flipped = false;
  let deltaScore = 0;
  let movedCards = [];

  if (move.type === 'draw-stock') {
    if (state.stock.length === 0) return { ok: false, reason: 'Stock is empty' };
    const n = state.mode === 'draw3' ? Math.min(3, state.stock.length) : 1;
    for (let i = 0; i < n; i++) {
      const c = state.stock.pop();
      c.faceUp = true;
      state.waste.push(c);
      movedCards.push(c);
    }
  } else if (move.type === 'recycle-stock') {
    if (state.stock.length > 0 || state.waste.length === 0) {
      return { ok: false, reason: 'Cannot recycle stock' };
    }
    state.stock = state.waste.reverse().map((c) => ({ ...c, faceUp: false }));
    state.waste = [];
    state.recycles += 1;
  } else if (move.type === 'waste-to-foundation') {
    const top = state.waste[state.waste.length - 1];
    if (!top || !canPlaceOnFoundation(top, move.to, state.foundations)) {
      return { ok: false, reason: 'Illegal foundation move' };
    }
    state.waste.pop();
    state.foundations[move.to].push(top);
    deltaScore += 10;
    movedCards = [top];
  } else if (move.type === 'waste-to-tableau') {
    const top = state.waste[state.waste.length - 1];
    if (!top || !canPlaceOnTableau(top, state.tableau[move.to])) {
      return { ok: false, reason: 'Illegal tableau move' };
    }
    state.waste.pop();
    state.tableau[move.to].push(top);
    deltaScore += 5;
    movedCards = [top];
  } else if (move.type === 'tableau-to-foundation') {
    const col = state.tableau[move.from];
    const top = col && col[col.length - 1];
    if (!top || !top.faceUp || !canPlaceOnFoundation(top, move.to, state.foundations)) {
      return { ok: false, reason: 'Illegal foundation move' };
    }
    col.pop();
    state.foundations[move.to].push(top);
    deltaScore += 10;
    movedCards = [top];
    if (col.length > 0 && !col[col.length - 1].faceUp) {
      col[col.length - 1].faceUp = true;
      flipped = true;
      deltaScore += 5;
    }
  } else if (move.type === 'tableau-to-tableau') {
    const fromCol = state.tableau[move.from];
    const toCol = state.tableau[move.to];
    if (!fromCol || !toCol || move.from === move.to) {
      return { ok: false, reason: 'Invalid column' };
    }
    const lead = fromCol[move.cardIndex];
    if (!lead || !lead.faceUp || !canPlaceOnTableau(lead, toCol)) {
      return { ok: false, reason: 'Illegal stack move' };
    }
    const slice = fromCol.splice(move.cardIndex);
    toCol.push(...slice);
    movedCards = slice;
    if (fromCol.length > 0 && !fromCol[fromCol.length - 1].faceUp) {
      fromCol[fromCol.length - 1].faceUp = true;
      flipped = true;
      deltaScore += 5;
    }
  } else if (move.type === 'foundation-to-tableau') {
    const pile = state.foundations[move.from];
    const top = pile && pile[pile.length - 1];
    if (!top || !canPlaceOnTableau(top, state.tableau[move.to])) {
      return { ok: false, reason: 'Illegal foundation pull-back' };
    }
    pile.pop();
    state.tableau[move.to].push(top);
    deltaScore -= 15;
    movedCards = [top];
  } else {
    return { ok: false, reason: 'Unknown move type' };
  }

  if (recordUndo && prev) state.undoStack.push(prev);
  state.moves += 1;
  state.score = Math.max(0, state.score + deltaScore);
  return { ok: true, flipped, movedCards, won: isWon(state) };
}

export function undoMove(state) {
  if (!state.undoStack || state.undoStack.length === 0) return false;
  const prev = state.undoStack.pop();
  state.stock = prev.stock;
  state.waste = prev.waste;
  state.foundations = prev.foundations;
  state.tableau = prev.tableau;
  state.score = prev.score;
  state.moves = prev.moves;
  state.recycles = prev.recycles;
  state.undoCount += 1;
  return true;
}

export function canAutoFinish(state) {
  if (isWon(state)) return false;
  for (let c = 0; c < 7; c++) {
    for (const card of state.tableau[c]) {
      if (!card.faceUp) return false;
    }
  }
  if (state.mode === 'draw3') {
    return state.stock.length === 0 && state.waste.length <= 1;
  }
  return true;
}

export function nextAutoFinishMove(state) {
  if (!canAutoFinish(state)) return null;
  let best = null;
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    const fIdx = SUITS.indexOf(top.suit);
    if (canPlaceOnFoundation(top, fIdx, state.foundations)) {
      best = { type: 'waste-to-foundation', to: fIdx, card: top };
    }
  }
  for (let col = 0; col < 7; col++) {
    const pile = state.tableau[col];
    if (pile.length === 0) continue;
    const top = pile[pile.length - 1];
    const fIdx = SUITS.indexOf(top.suit);
    if (canPlaceOnFoundation(top, fIdx, state.foundations)) {
      if (!best || top.rank < best.card.rank) {
        best = { type: 'tableau-to-foundation', from: col, to: fIdx, card: top };
      }
    }
  }
  if (best) return best;
  // Draw-1 may still have ordered cards in stock/waste that become playable once drawn
  if (state.mode === 'draw1') {
    if (state.stock.length > 0) return { type: 'draw-stock' };
    if (state.waste.length > 0) return { type: 'recycle-stock' };
  }
  return null;
}

function stockCycleHasPlayableCard(state) {
  if (state.stock.length === 0 && state.waste.length === 0) return false;
  const sim = {
    mode: state.mode,
    stock: state.stock.map(cloneCard),
    waste: state.waste.map(cloneCard),
    foundations: state.foundations.map((f) => f.map(cloneCard)),
    tableau: state.tableau.map((col) => col.map(cloneCard)),
    score: state.score,
    moves: state.moves,
    recycles: state.recycles,
  };
  const limit = sim.stock.length + sim.waste.length + 4;
  for (let step = 0; step < limit; step++) {
    if (sim.stock.length > 0) {
      applyMove(sim, { type: 'draw-stock' }, { recordUndo: false });
    } else if (sim.waste.length > 0) {
      applyMove(sim, { type: 'recycle-stock' }, { recordUndo: false });
    } else {
      break;
    }
    const top = sim.waste[sim.waste.length - 1];
    if (!top) continue;
    if (canPlaceOnFoundation(top, SUITS.indexOf(top.suit), sim.foundations)) return true;
    for (let c = 0; c < 7; c++) {
      if (canPlaceOnTableau(top, sim.tableau[c])) return true;
    }
  }
  return false;
}

export function describeMove(move) {
  if (!move) return 'No useful moves left — try Undo or New deal.';
  if (move.type === 'draw-stock') return 'Draw from the stock pile.';
  if (move.type === 'recycle-stock') return 'Recycle the waste pile back to stock.';
  if (move.type === 'waste-to-foundation' || move.type === 'tableau-to-foundation') {
    return `Move ${cardLabel(move.card)} to the ${SUIT_GLYPH[move.card.suit]} foundation.`;
  }
  if (move.type === 'waste-to-tableau' || move.type === 'tableau-to-tableau' || move.type === 'foundation-to-tableau') {
    return `Move ${cardLabel(move.card)} to column ${move.to + 1}.`;
  }
  return 'Make the highlighted move.';
}

export function findHints(state, solverFn = null) {
  if (isWon(state)) return [];
  const ranked = [];

  // Optional fast solver lookahead so hints lead to actual wins when within quick node budget.
  if (typeof solverFn === 'function') {
    const res = solverFn(state, { maxNodes: 3500 });
    if (res && res.solvable && res.moves && res.moves.length > 0) {
      const first = res.moves[0];
      ranked.push({ move: first, priority: 1000, text: describeMove(first), fromSolver: true });
    }
  }

  const legal = getLegalMoves(state);
  const hasPlayableKing =
    (state.waste.length > 0 && state.waste[state.waste.length - 1].rank === 13) ||
    state.tableau.some((col) => {
      const i = col.findIndex((c) => c.faceUp);
      return i > 0 && col[i].rank === 13;
    });

  for (const m of legal) {
    if (m.type === 'foundation-to-tableau') continue; // never hint pulling back unless solver chose it
    if (m.type === 'tableau-to-foundation' || m.type === 'waste-to-foundation') {
      const safe = isSafeFoundationCard(m.card, state.foundations);
      ranked.push({
        move: m,
        priority: safe ? 900 : 520,
        text: describeMove(m),
      });
      continue;
    }
    if (m.type === 'tableau-to-tableau') {
      const fromCol = state.tableau[m.from];
      const below = m.cardIndex > 0 ? fromCol[m.cardIndex - 1] : null;
      const exposesFaceDown = below && !below.faceUp;
      const emptiesColumn = m.cardIndex === 0;
      // Forbid pointless King shuffle between empty columns
      if (emptiesColumn && state.tableau[m.to].length === 0) continue;
      // Forbid splitting a face-up run unless it directly exposes a card needed on foundation
      if (below && below.faceUp) {
        const neededOnFoundation = canPlaceOnFoundation(below, SUITS.indexOf(below.suit), state.foundations);
        if (!neededOnFoundation) continue;
        ranked.push({ move: m, priority: 580, text: describeMove(m) });
        continue;
      }
      if (exposesFaceDown) {
        const hiddenCount = fromCol.filter((c) => !c.faceUp).length;
        ranked.push({ move: m, priority: 800 + hiddenCount, text: describeMove(m) });
        continue;
      }
      if (emptiesColumn && state.tableau[m.to].length > 0) {
        if (!hasPlayableKing) continue;
        ranked.push({ move: m, priority: 720, text: describeMove(m) });
        continue;
      }
      ranked.push({ move: m, priority: 500, text: describeMove(m) });
      continue;
    }
    if (m.type === 'waste-to-tableau') {
      ranked.push({ move: m, priority: 660, text: describeMove(m) });
      continue;
    }
    if (m.type === 'draw-stock' || m.type === 'recycle-stock') {
      if (stockCycleHasPlayableCard(state)) {
        ranked.push({ move: m, priority: 400, text: describeMove(m) });
      }
    }
  }

  // Deduplicate identical move signatures keeping highest priority
  const seen = new Set();
  const deduped = [];
  ranked.sort((a, b) => b.priority - a.priority);
  for (const item of ranked) {
    const key = JSON.stringify([item.move.type, item.move.from ?? '', item.move.cardIndex ?? '', item.move.to ?? '']);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  return deduped;
}

export function getUtcDateString(now = new Date()) {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailySeed(utcDateStr, mode, seedBank) {
  const bank = seedBank && seedBank[mode] ? seedBank[mode] : [];
  if (bank.length === 0) return 1;
  let hash = 2166136261;
  const key = `${utcDateStr}:${mode}`;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return bank[(hash >>> 0) % bank.length];
}

export function getAgentState(state, stats = null, extra = {}) {
  const hints = findHints(state);
  return {
    game: 'patience-of-stars',
    mode: state.mode,
    seed: state.seed,
    verified: !!state.verified,
    isDaily: !!state.isDaily,
    dailyDate: state.dailyDate || null,
    score: state.score,
    moves: state.moves,
    undos: state.undoCount,
    elapsedSec: extra.elapsedSec || 0,
    canAutoFinish: canAutoFinish(state),
    isWon: isWon(state),
    stockCount: state.stock.length,
    wasteCount: state.waste.length,
    wasteVisible: state.waste.slice(state.mode === 'draw3' ? -3 : -1).map(cardLabel),
    foundations: state.foundations.map((f, i) => ({
      suit: SUITS[i],
      count: f.length,
      top: f.length ? cardLabel(f[f.length - 1]) : null,
    })),
    tableau: state.tableau.map((col, idx) => ({
      col: idx + 1,
      hidden: col.filter((c) => !c.faceUp).length,
      faceUp: col.filter((c) => c.faceUp).map(cardLabel),
    })),
    legalMovesCount: getLegalMoves(state).length,
    topHint: hints.length > 0 ? hints[0].text : null,
    stats,
  };
}
