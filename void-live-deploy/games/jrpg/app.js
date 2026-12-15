// Verse JRPG: a small, full-screen 16-bit style role-playing game. No third-party IP, no network assets.
import { howToStart, playing } from '/lib/how-to-start.js';
import { makeArt } from './art.js';
// Chapter data is served from /data/jrpg-chapters.json so #work can append acts without changing this engine.
const c = document.getElementById('c'), g = c.getContext('2d'), W = 320, H = 180, T = 16;
const msg = document.getElementById('msg'), place = document.getElementById('place');
const fit = () => art.resize();
addEventListener('resize', fit);
if (matchMedia('(pointer:coarse)').matches || innerWidth < 720) document.getElementById('pad').style.display = 'grid';

let audio = null, muted = true;
try { muted = localStorage.getItem('a2m.void.arcade.sound.v1') !== '1'; } catch (_) {}
const beep = (f = 440, d = 0.08) => { if (muted) return; try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.type = 'square'; o.frequency.value = f; v.gain.value = 0.05; o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) {} };
document.getElementById('mute').onclick = (e) => { muted = !muted; e.target.textContent = muted ? 'Sound off' : 'Sound on'; try { localStorage.setItem('a2m.void.arcade.sound.v1', muted ? '0' : '1'); } catch (_) {} if (!muted) beep(660); };
document.getElementById('mute').textContent = muted ? 'Sound off' : 'Sound on';

const S = { chapters: [], chapter: null, ci: 0, map: 'town', x: 2, y: 1, party: [], enemy: null, mode: 'world', lines: [], line: 0, pops: [], flags: {}, step: 0, menu: 0, holding: false, gold: 40, shop: null, shopSel: 0 };
function loadChapter(i) { S.ci = i; S.chapter = S.chapters[i] || S.chapters[0]; const q = S.chapter.spawn; S.map = q.map; S.x = q.x; S.y = q.y; place.textContent = S.map; say('Chapter ' + S.chapter.id + ' — ' + S.chapter.title + '.'); }
const fresh = () => S.party = [{ name: 'Kite', hp: 30, mhp: 30, mp: 10, mmp: 10, atk: 6, def: 2, spd: 8, lvl: 1, xp: 0 }, { name: 'Moth', hp: 24, mhp: 24, mp: 14, mmp: 14, atk: 5, def: 1, spd: 9, lvl: 1, xp: 0 }];
const active = () => S.party.find((p) => p.hp > 0);
const say = (t) => { msg.textContent = t; };
const key = 'a2m.jrpg.save.v1';

function save() { try { localStorage.setItem(key, JSON.stringify({ map: S.map, x: S.x, y: S.y, party: S.party, flags: S.flags, ci: S.ci, gold: S.gold })); beep(880); say('Saved on this device.'); } catch (_) { say('This browser did not allow saving.'); } }
// A Chapter 1 save (which has no ci) carries the story into Chapter 2 once its boss is marked done.
function load(d) { try { const j = d || JSON.parse(localStorage.getItem(key) || 'null'); if (!j || !j.party) { say('No save found.'); return; } Object.assign(S, { map: j.map, x: j.x, y: j.y, party: j.party, flags: j.flags || {}, gold: j.gold ?? 40 }); const i = j.ci != null ? j.ci : (j.flags && j.flags.ch1done ? 1 : 0); if (i !== j.ci) { S.chapter = S.chapters[i] || S.chapters[0]; S.ci = i; const q = S.chapter.spawn; S.map = q.map; S.x = q.x; S.y = q.y; place.textContent = S.map; } const rr0 = S.chapter.maps[S.map]; if (!rr0 || !rr0[S.y] || '#~T^=PIOKDfwhmLbBKkqBtspajuHecz'.includes(rr0[S.y][S.x] || '#')) { const q = S.chapter.spawn; S.map = q.map; S.x = q.x; S.y = q.y; }
  say('Save loaded — Chapter ' + S.chapter.id + ', ' + S.map + '.'); beep(720); } catch (_) { say('That save could not be read.'); } }
document.getElementById('save').onclick = save;
document.getElementById('load').onclick = () => load();
document.getElementById('export').onclick = async () => { const s = btoa(JSON.stringify({ map: S.map, x: S.x, y: S.y, party: S.party, flags: S.flags })); try { await navigator.clipboard.writeText(s); say('Save string copied (' + s.length + ' chars).'); } catch (_) { say('Save string: ' + s.slice(0, 70) + '…'); } };

const art = makeArt(c, g, matchMedia('(prefers-reduced-motion: reduce)').matches);
const cmds = ['Attack', 'Skill (3 MP)', 'Potion', 'Defend'];
function drawWorld() { art.world(S, S.chapter.maps[S.map], S.step / 60); }
function drawBattle() { const p = active(); if (p) art.battle(S, p, cmds, S.step / 60); }
fit();
function frame() { S.step++; S.pops = S.pops.filter((q) => (q.y -= 0.5) > 0); if (S.mode === 'battle') drawBattle(); else drawWorld(); requestAnimationFrame(frame); }
function pop(t, x = 200, y = 90) { S.pops.push({ t, x, y }); }

function battle(e) { S.enemy = { ...e, hp: e.hp, max: e.hp, phase: 1 }; S.mode = 'battle'; S.menu = 0; say(e.name + ' blocks the way. Choose a command.'); beep(220); }
function win() { const e = S.enemy, xp = e.xp || 20; for (const p of S.party) { if (p.hp <= 0) continue; p.xp += xp; if (p.xp >= p.lvl * 20) { p.xp -= p.lvl * 20; p.lvl++; p.mhp += 6; p.hp = p.mhp; p.atk++; say(p.name + ' reached level ' + p.lvl + '!'); } }
  if (e.boss) { if (S.chapter.id === 1) { S.flags.ch1done = true; loadChapter(1); } else { S.flags.ch2done = true; say('Chapter 2 complete — the choir is silent. The story can continue in the chapter file.'); } }
  S.enemy = null; S.mode = 'world'; beep(880); }
function enemyTurn() { const p = active(), e = S.enemy; if (!p || !e) return; let d = Math.max(1, e.atk + (e.phase === 2 ? 3 : 0) - p.def + (S.defending ? 3 : 0)); p.hp = Math.max(0, p.hp - d); pop('-' + d, 40, 118); beep(140); S.hurtAt = S.step; S.defending = false; if (!active()) { say('Your party cannot continue. Load a save to try again.'); S.mode = 'world'; S.enemy = null; } }
function command() {
  const p = active(), e = S.enemy; if (!p || !e) return;
  if (S.menu === 0) { const d = Math.max(1, p.atk - e.def); e.hp -= d; pop('-' + d); beep(420); S.atkAt = S.step; }
  if (S.menu === 1) { if (p.mp >= 3) { p.mp -= 3; const d = Math.max(2, 9 + p.atk - e.def); e.hp -= d; pop('-' + d); beep(560); S.atkAt = S.step; } else say('Not enough MP.'); }
  if (S.menu === 2) { if (p.hp < p.mhp) { p.hp = Math.min(p.mhp, p.hp + 12); pop('+12', 40, 118); beep(660); } else say(p.name + ' is already at full health.'); }
  if (S.menu === 3) { S.defending = true; say(p.name + ' braces for the next hit.'); }
  if (e.hp <= 0 && e.boss && e.phase === 1 && e.max > 30) { e.phase = 2; e.hp = Math.floor(e.max / 2); e.atk += 3; say(e.name + ' changes form!'); beep(180); return; }
  if (e.hp <= 0) { win(); return; }
  enemyTurn(); say(e.name + ' has ' + Math.max(0, e.hp) + ' HP. ' + (p.name + ' ' + p.hp + '/' + p.mhp + ' HP'));
}
const SHOPS = {
  I: { name: 'Inn', items: [['Rest (heal all HP and MP)', 6, 'rest'], ['Leave', 0, 'leave']] },
  O: { name: 'Item Shop', items: [['Potion: heal 15 HP', 8, 'potion'], ['Ether: restore 8 MP', 10, 'ether'], ['Leave', 0, 'leave']] },
  K: { name: 'Weapons Shop', items: [['Bronze blade: +2 ATK', 20, 'atk'], ['Iron shield: +2 DEF', 20, 'def'], ['Leave', 0, 'leave']] },
};
function openShop(kind) { S.shop = kind; S.shopSel = 0; S.shopMenu = SHOPS[kind]; say('Welcome to the ' + SHOPS[kind].name + '. You have ' + S.gold + ' gold. Up and down to choose, Enter to buy.'); beep(600); }
function shopKey(k) {
  const items = SHOPS[S.shop].items;
  if (k === 'ArrowUp') S.shopSel = (S.shopSel + items.length - 1) % items.length;
  if (k === 'ArrowDown') S.shopSel = (S.shopSel + 1) % items.length;
  if (k === 'Escape') { S.shop = null; say('Come again!'); return; }
  if (k !== 'Enter' && k !== ' ') return;
  const [label, cost, act] = items[S.shopSel];
  if (act === 'leave') { S.shop = null; say('Come again!'); return; }
  if (S.gold < cost) { say('Not enough gold. You have ' + S.gold + '.'); beep(160); return; }
  S.gold -= cost; const p = active();
  if (act === 'rest') for (const m of S.party) { m.hp = m.mhp; m.mp = m.mmp; }
  if (act === 'potion') p.hp = Math.min(p.mhp, p.hp + 15);
  if (act === 'ether') p.mp = Math.min(p.mmp, p.mp + 8);
  if (act === 'atk') p.atk += 2;
  if (act === 'def') p.def += 2;
  say('Bought: ' + label + '. ' + S.gold + ' gold left.'); beep(880);
}
function shopAt(x, y) { const rows = S.chapter.maps[S.map], ch = (rows[y] || '')[x]; if (ch !== 'D') return null; for (let yy = y - 1; yy >= 0 && yy > y - 4; yy--) for (let xx = x - 2; xx <= x + 2; xx++) { const k = ((rows[yy] || '')[xx] || ''); if ('IOK'.includes(k)) return k; } return null; }
function talk() {
  const rows = S.chapter.maps[S.map], at = (x, y) => (rows[y] || '')[x];
  const here = shopAt(S.x, S.y); if (here) { openShop(here); return true; }
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const ch = at(S.x + dx, S.y + dy); const sk = shopAt(S.x + dx, S.y + dy); if (sk) { openShop(sk); return true; }
    if (ch === 'P') { say(['A fine day for a walk, rain or not.', 'The road east leads to the old tower.', 'Mind the pond. It is deeper than it looks.'][(S.x + S.y) % 3]); beep(520); return true; }
    if (ch === 'k' || ch === 'q') { S.lines = S.chapter.dialogue.k || ['The king is away.']; S.line = 0; say(S.lines[0]); beep(520); return true; }
    if (ch === 'N') { S.lines = S.chapter.dialogue.N; S.line = 0; say(S.lines[0]); beep(520); return true; }
    if (ch === 'C') { rows[S.y + dy] = rows[S.y + dy].split('').map((v, i) => i === S.x + dx ? '.' : v).join(''); const p = active(); p.atk++; say('A small battery. ' + p.name + ' gained 1 ATK.'); beep(780); return true; }
    const R = S.chapter.recruit; if (R && ch === R.tile) { if (!S.party.some((p) => p.name === R.name)) { const { tile, ...mate } = R; S.party.push(mate); say(R.name + ' joined the party.'); beep(760); } else say(R.name + ' is already with you.'); return true; }
    if (ch === 'B') { if (S.flags['ch' + S.chapter.id + 'done']) { say('This boss is already at rest.'); return true; } battle({ ...S.chapter.boss, boss: true }); return true; } }
  return false;
}
function step(dx, dy) {
  if (dx) S.face = dx;
  S.dir = dy < 0 ? 3 : dy > 0 ? 0 : dx < 0 ? 1 : 2; S.walk = (S.walk || 0) + 1; S.walkAt = S.step;
  const rows = S.chapter.maps[S.map], nx = S.x + dx, ny = S.y + dy, ch = (rows[ny] || '')[nx];
  if (!ch || '#~T^=IOKfwhmLbBKkqBtspajuHecz'.includes(ch)) return;
  S.x = nx; S.y = ny; place.textContent = S.map;
  if (ch === 'o') { const back = S.map === 'throne'; S.from = S.map; S.map = back ? 'castle' : S.map === 'town' ? 'castle' : 'throne'; const e = back ? { x: 14, y: 6 } : S.map === 'castle' && S.from === 'town' ? { x: 14, y: 12 } : (S.chapter.entry[S.map] || { x: 14, y: 6 }); S.x = e.x; S.y = e.y; place.textContent = S.map; say(S.map === 'throne' ? 'Entered the throne room.' : S.map === 'castle' ? 'The castle courtyard.' : 'Entered ' + S.map + '.'); return; }
  if ((ch === 'G' || ch === '>') && S.map === 'castle') { S.map = 'town'; S.x = 2; S.y = 1; place.textContent = S.map; say('Back in town.'); return; }
  if (ch === 'G' || ch === '>') { const to = S.chapter.link[S.map]; if (to) { S.map = to; const e = S.chapter.entry[to] || { x: 1, y: 1 }; S.x = e.x; S.y = e.y; place.textContent = S.map; say('Entered ' + S.map + '.'); } return; }
  if ((S.map === 'road' || S.map === 'dungeon') && Math.random() < 0.06) { const e = S.chapter.enemies[Math.floor(Math.random() * S.chapter.enemies.length)]; battle(e); }
}
addEventListener('keydown', (e) => {
  if (!playing()) return;
  const k = e.key; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
  if (S.shop) { shopKey(k); return; }
  if (S.mode === 'battle') { if (k === 'ArrowLeft') S.menu = (S.menu + 3) % 4; if (k === 'ArrowRight') S.menu = (S.menu + 1) % 4; if (k === 'Enter' || k === ' ') command(); return; }
  if (S.lines.length) { if (k === 'Enter' || k === ' ') { S.line++; if (S.line >= S.lines.length) { S.lines = []; say('Move on. Arrows to walk, Enter to talk.'); } else say(S.lines[S.line]); } return; }
  if (k === 'ArrowUp') step(0, -1); if (k === 'ArrowDown') step(0, 1); if (k === 'ArrowLeft') step(-1, 0); if (k === 'ArrowRight') step(1, 0);
  if (k === 'Enter' || k === ' ') talk();
});
for (const b of document.querySelectorAll('#pad button')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); dispatchEvent(new KeyboardEvent('keydown', { key: b.dataset.k })); });

howToStart('jrpg');
fetch('/data/jrpg-chapters.json').then((r) => r.json()).then((d) => {
  S.chapters = d.chapters; fresh(); loadChapter(0); frame(); say('Chapter 1 — ' + S.chapter.title + '. Arrows to move, Enter to talk. Load brings back a saved party and chapter.');
}).catch(() => { say('The chapter file could not be read. Reload to try again.'); });
// one state shape for agents and the readout panel (games/verse-play.js)
window.verseGame && window.verseGame.register({ title: 'Lantern Kingdom', state: () => ({ phase: S.mode, turn: S.mode === 'battle' ? 'you' : null, positions: { map: S.map, x: S.x, y: S.y }, chapter: S.ci, gold: S.gold, shop: S.shop, party: S.party.map((p) => ({ name: p.name, hp: p.hp, mhp: p.mhp, mp: p.mp, lvl: p.lvl })), enemy: S.enemy && { name: S.enemy.name, hp: S.enemy.hp }, menu: S.menu }) });
