import { orbitalPosition, advanceAngle, consumeFuel, refuel, outOfFuel, gravityForce, laserHit, drawCard, fuelStationPositions } from '../../lib/voidquest/orbital.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
const ctx = canvas.getContext('2d');
let w = 0, h = 0;
function resize() { w = canvas.width = canvas.clientWidth; h = canvas.height = canvas.clientHeight; }
window.addEventListener('resize', resize); resize();

const rings = [80, 140, 200];
const stations = fuelStationPositions(rings);
let player = { ring: 1, angle: 0, speed: 0.8, fuel: 100, hp: 100, x: 0, y: 0 };
let wells = [{ x: 60, y: -40, strength: 800 }];
let enemies = [{ ring: 2, angle: Math.PI, speed: 0.5, hp: 40, x: 0, y: 0 }];
let card = null;
let running = false;
let t = 0;

function update(dt) {
  if (!running) return;
  t += dt;
  player.angle = advanceAngle(player.angle, player.speed, dt);
  const pp = orbitalPosition(player.angle, rings[player.ring]);
  player.x = pp.x; player.y = pp.y;
  // gravity wells
  for (const well of wells) {
    const f = gravityForce(player.x, player.y, well.x, well.y, well.strength);
    player.x += f.fx * dt; player.y += f.fy * dt;
  }
  player.fuel = consumeFuel(player.fuel, 2 * dt);
  // enemies
  for (const e of enemies) {
    e.angle = advanceAngle(e.angle, e.speed, dt);
    const ep = orbitalPosition(e.angle, rings[e.ring]);
    e.x = ep.x; e.y = ep.y;
  }
  // fuel stations
  for (const st of stations) {
    const dx = player.x - st.x, dy = player.y - st.y;
    if (dx * dx + dy * dy < 15 * 15) {
      player.fuel = refuel(player.fuel, 40 * dt);
    }
  }
  if (outOfFuel(player.fuel)) running = false;
}

function render() {
  const cx = w / 2, cy = h / 2;
  ctx.fillStyle = '#05050a'; ctx.fillRect(0, 0, w, h);
  // sun
  ctx.fillStyle = '#ffcc33'; ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill();
  // rings
  ctx.strokeStyle = '#273047'; ctx.lineWidth = 1;
  for (const r of rings) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
  // stations
  ctx.fillStyle = '#4fe3e3';
  for (const st of stations) { ctx.beginPath(); ctx.arc(cx + st.x, cy + st.y, 4, 0, Math.PI * 2); ctx.fill(); }
  // wells
  ctx.strokeStyle = '#a58bff';
  for (const well of wells) { ctx.beginPath(); ctx.arc(cx + well.x, cy + well.y, 10, 0, Math.PI * 2); ctx.stroke(); }
  // enemies
  ctx.fillStyle = '#ff6b6b';
  for (const e of enemies) { ctx.beginPath(); ctx.arc(cx + e.x, cy + e.y, 6, 0, Math.PI * 2); ctx.fill(); }
  // player
  ctx.fillStyle = '#7aa7ff'; ctx.beginPath(); ctx.arc(cx + player.x, cy + player.y, 7, 0, Math.PI * 2); ctx.fill();
  // hud
  $('hud').textContent = 'fuel ' + Math.round(player.fuel) + '  hp ' + player.hp + '  speed ' + player.speed.toFixed(2);
  // card
  const cardEl = $('card');
  if (card) { cardEl.style.display = 'block'; cardEl.textContent = card.title + ': ' + card.text; }
  else cardEl.style.display = 'none';
}

let last = 0;
function loop(ts) {
  const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
  last = ts;
  update(dt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

$('start').addEventListener('click', () => { running = true; player.fuel = 100; player.hp = 100; });
$('boost').addEventListener('click', () => { player.speed = Math.min(2, player.speed + 0.2); player.fuel = consumeFuel(player.fuel, 5); });
$('fire').addEventListener('click', () => {
  for (const e of enemies) {
    if (laserHit(player.x, player.y, e.x, e.y, 200)) { e.hp -= 20; if (e.hp <= 0) enemies = enemies.filter((x) => x !== e); }
  }
});
$('refuel').addEventListener('click', () => { player.fuel = refuel(player.fuel, 30); });
$('draw').addEventListener('click', () => { card = drawCard(); });
canvas.addEventListener('click', (e) => { const rect = canvas.getBoundingClientRect(); /* no-op */ });
// one state shape for agents and the readout panel (games/verse-play.js)
window.verseGame && window.verseGame.register({ title: 'VoidQuest', state: () => ({ lives: player.hp, phase: running ? 'playing' : 'stopped', positions: { player: { ring: player.ring, angle: +player.angle.toFixed(3), x: Math.round(player.x), y: Math.round(player.y) }, enemies: enemies.map((e) => ({ ring: e.ring, angle: +e.angle.toFixed(3), hp: e.hp })), wells }, fuel: player.fuel, card }) });
