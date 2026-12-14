/**
 * poker miniature — a felt card table standing in the void: your two cards face up in front of you, Verse's two face down
 * across the table (they turn over only at a showdown, because they are only in `data` then), the board in the middle,
 * and the stacks and the pot as clay chips. Built from code; the card keeps the rules (skills/poker-rules.js).
 * data: { mine: [c, c], theirs: [c, c] | null, board: [c...], pot, stacks: { you, void }, hand }
 * Blackjack (data.game 'blackjack'): { dealer: [c | null...], hands: [{ seat, cards, bet, total, result, active }], dealerTotal, rules, stacks, hand }:
 * the felt changes to Blackjack's print, Verse's dealer stands behind the table with the shoe, each hand fans out over its bet.
 */
import { tweens } from './tabletop.js';
import { feltTexture, tag, dealer, burst } from './card-felt.js';

const CW = 0.063, CH = 0.088, CT = 0.0008; // a poker card, 63 x 88 mm
const RANKS = '23456789TJQKA', SUITS = '♠♥♦♣';
export default async function build(ctx, data) {
  const { THREE, root } = ctx;
  const felt = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }), feltMaps = {};
  const feltFor = (game, rules) => { const k = game + (rules ? rules.bj + rules.h17 : ''); feltMaps[k] ||= feltTexture(THREE, game, rules); if (felt.map !== feltMaps[k]) { felt.map = feltMaps[k]; felt.needsUpdate = true; } };
  const rail = new THREE.MeshPhysicalMaterial({ color: '#4a2e1a', roughness: 0.4, clearcoat: 0.6 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 96).scale(1, 1, 0.62), [rail, felt, rail]);
  const dl = dealer(THREE); dl.group.position.set(0, 0, 0.2); dl.group.scale.setScalar(0.55); dl.group.rotation.y = Math.PI; root.add(dl.group, dl.shoe); let fx = [];
  top.position.y = 0.01; top.receiveShadow = true; root.add(top);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 20, 120).rotateX(Math.PI / 2).scale(1, 1, 0.62), rail);
  ring.position.y = 0.022; ring.castShadow = true; root.add(ring);
  const Y = 0.0205;
  const faces = new Map();
  const faceTex = (c) => {
    if (faces.has(c)) return faces.get(c);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 358; const g = cv.getContext('2d');
    g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, 256, 358);
    if (c == null) { g.fillStyle = '#5b4ed6'; g.fillRect(14, 14, 228, 330); g.strokeStyle = '#a99cff'; g.lineWidth = 6; for (let k = -360; k < 360; k += 22) { g.beginPath(); g.moveTo(14 + k, 14); g.lineTo(14 + k + 330, 344); g.stroke(); } }
    else {
      const red = ((c / 13) | 0) === 1 || ((c / 13) | 0) === 2; g.fillStyle = red ? '#c0262b' : '#15161a';
      g.font = 'bold 64px Georgia, serif'; g.textAlign = 'left'; g.fillText(RANKS[c % 13].replace('T', '10'), 18, 70);
      g.font = '58px serif'; g.fillText(SUITS[(c / 13) | 0], 20, 130); g.font = '150px serif'; g.textAlign = 'center'; g.fillText(SUITS[(c / 13) | 0], 128, 250);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; faces.set(c, t); return t;
  };
  const cardGeo = new THREE.BoxGeometry(CW, CT, CH);
  const edge = new THREE.MeshStandardMaterial({ color: '#f1efe6' });
  const card = (c) => { const m = new THREE.Mesh(cardGeo, [edge, edge, new THREE.MeshStandardMaterial({ map: faceTex(c), roughness: 0.5 }), edge, edge, edge]); m.castShadow = true; return m; };
  // chips: stacks of clay discs in four colours by value
  const chipGeo = new THREE.CylinderGeometry(0.0115, 0.0115, 0.0033, 40); // 23 mm clay chips, sized to the cards
  const chipM = [['#f4f1ea', 1], ['#c0262b', 5], ['#1f5fbf', 25], ['#15161a', 100]].map(([col, v]) => ({ m: new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }), v }));
  const chips = (n, x, z) => { const g = new THREE.Group(); let left = Math.round(n), k = 0;
    for (const { m, v } of [...chipM].reverse()) { let cnt = Math.min(12, Math.floor(left / v)); left -= cnt * v; const off = (k++ - 1.5) * 0.026;
      for (let i = 0; i < cnt; i++) { const c = new THREE.Mesh(chipGeo, m); c.position.set(x + off, Y + 0.0017 + i * 0.0034, z); c.castShadow = true; g.add(c); } }
    return g; };
  const layer = new THREE.Group(); root.add(layer);
  const tw = tweens();
  let lastHand = null, lastBoard = 0;
  function paint(d) {
    feltFor(d.game === 'blackjack' ? 'blackjack' : 'holdem', d.rules); dl.group.visible = dl.shoe.visible = d.game === 'blackjack';
    if (d.game === 'blackjack') return paintBJ(d);
    for (const o of [...layer.children]) { layer.remove(o); if (Array.isArray(o.material)) o.material[2].dispose(); } // card faces are made per paint; the textures stay cached
    const fresh = d.hand !== lastHand; lastHand = d.hand;
    // you sit at -z: your cards near you, Verse's across the table, the board in a row in the middle
    (d.mine || []).forEach((c, k) => { const m = card(c); m.position.set((0.5 - k) * (CW + 0.008), Y + CT / 2, -0.11); m.rotation.y = Math.PI + (k ? 0.06 : -0.06); layer.add(m); // turned to read the right way up from your seat
      if (fresh) { const to = m.position.clone(); m.position.set(0, Y + 0.05, 0.16); tw.add(m, to, { dur: 0.4, hop: 0.03, delay: k * 0.15 }); } });
    const theirs = d.theirs || [null, null];
    theirs.forEach((c, k) => { const m = card(c); m.position.set((k - 0.5) * (CW + 0.008), Y + CT / 2, 0.12); m.rotation.y = Math.PI + (k ? 0.06 : -0.06); layer.add(m); });
    (d.board || []).forEach((c, k) => { const m = card(c); m.position.set((2 - k) * (CW + 0.01), Y + CT / 2, 0.005); m.rotation.y = Math.PI; layer.add(m);
      if (k >= lastBoard && !fresh) { const to = m.position.clone(); m.position.set(0.25, Y + 0.04, 0.12); tw.add(m, to, { dur: 0.35, hop: 0.02, delay: (k - lastBoard) * 0.12 }); } });
    lastBoard = (d.board || []).length;
    if (d.stacks) { layer.add(chips(d.stacks.you, -0.17, -0.07)); layer.add(chips(d.stacks.void, -0.17, 0.07)); } // stacks on your right
    if (d.pot) layer.add(chips(d.pot, 0.2, 0.0));
  }
  // Blackjack: the dealer's cards along the far side, each of your hands fanned over its bet in front of you, Verse's seat to your left
  let lastRound = null, lastDone = '';
  function paintBJ(d) {
    for (const o of [...layer.children]) { layer.remove(o); if (Array.isArray(o.material)) o.material[2].dispose(); else if (o.material && o.material.map && o.isSprite) { o.material.map.dispose(); o.material.dispose(); } }
    const fresh = d.hand !== lastRound; lastRound = d.hand; if (fresh) dl.deal();
    const fan = (cards, x, z, rot = 0, from = null) => cards.forEach((c, k) => { const m = card(c); m.position.set(x - k * 0.017, Y + CT / 2 + k * CT * 1.5, z - k * 0.012); m.rotation.y = Math.PI + rot; layer.add(m);
      if (fresh && from) { const to = m.position.clone(); m.position.set(from[0], Y + 0.05, from[1]); tw.add(m, to, { dur: 0.35, hop: 0.03, delay: k * 0.18 }); } });
    const dc = d.dealer || []; fan(dc, (dc.length - 1) * 0.0085, 0.1, 0, [-0.2, 0.1]);
    if (dc.length) { const t = tag(THREE, d.dealerTotal || '?'); t.position.set(0.06, Y + 0.045, 0.1); layer.add(t); }
    const mine = (d.hands || []).filter((h) => h.seat === 'you'), vs = (d.hands || []).filter((h) => h.seat !== 'you');
    const settled = (d.hands || []).map((h) => h.result || '').join();
    mine.forEach((h, i) => { const x = (i - (mine.length - 1) / 2) * -0.12, z = -0.09; fan(h.cards, x + 0.01, z, 0, [-0.2, 0.1]); layer.add(chips(h.bet, x, z - 0.075));
      const col = h.result === 'win' || h.result === 'blackjack' ? '#4fe3e3' : h.result === 'bust' || h.result === 'lose' ? '#ff8aa1' : h.active ? '#ffd86b' : '#f2eeff';
      const t = tag(THREE, h.result ? ({ win: 'WIN', blackjack: 'BLACKJACK!', bust: 'BUST', lose: 'LOSE', push: 'PUSH', surrender: 'SURRENDER' }[h.result] || h.result) : String(h.total || ''), col); t.position.set(x, Y + 0.05, z + 0.02); layer.add(t);
      if ((h.result === 'win' || h.result === 'blackjack') && settled !== lastDone) { const b = burst(THREE, x, Y + 0.03, z); layer.add(b.group); fx.push(b); } });
    vs.forEach((h) => { fan(h.cards, 0.21, -0.02, -0.5, [-0.2, 0.1]); layer.add(chips(h.bet, 0.2, -0.08)); const t = tag(THREE, 'Verse ' + (h.result ? h.result.toUpperCase() : h.total || ''), '#b9b4d8'); t.position.set(0.2, Y + 0.05, -0.01); layer.add(t); });
    lastDone = settled;
    if (d.stacks) { layer.add(chips(d.stacks.you, -0.17, -0.07)); layer.add(chips(d.stacks.void, 0.17, 0.05)); }
  }
  paint(data);
  ctx.addContactShadow({ y: 0.0005, size: 0.8, opacity: 0.7, blur: 3.2, darkness: 0.9, exclude: [] });
  ctx.frame(top, { view: [0, 1.25, -1], pad: 0.72, ground: 'none', minZoom: 0.5, maxZoom: 2.4, light: [-0.4, 1.4, -0.5] });
  return {
    update(d) { paint(d); ctx.requestRender(); },
    tick(dt) { const a = tw.tick(dt), b = dl.group.visible && dl.tick(dt); fx = fx.filter((f) => f.tick(dt)); return a || b || fx.length > 0; },
    state() { return { cards: layer.children.filter((o) => o.geometry === cardGeo).length }; },
    dispose() { for (const x of [top.geometry, ring.geometry, cardGeo, chipGeo]) x.dispose(); for (const m of [felt, rail, edge, ...chipM.map((c) => c.m)]) m.dispose(); for (const t of faces.values()) t.dispose(); for (const t of Object.values(feltMaps)) t.dispose(); dl.dispose(); },
  };
}
