import { PIN_LAYOUT, runningTotals, SPARE_CHALLENGES, knockedPins } from '/games/bowling/rules.js';

const $ = (id) => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
const W = 320, H = 400;
const pinPos = (p) => ({ x: 40 + p.x * (W - 80), y: p.y * H });

let pins = [], ball = null, rolling = false, mode = 'game';
let frame = 1, ballNum = 1, scores = { you: [], cpu: [] }, turn = 'you';
let spin = 0, path = [], replayIdx = -1, challenge = 0;

function resetPins(standingIds = null) {
  pins = PIN_LAYOUT.map((p) => ({ ...pinPos(p), id: p.id, standing: !standingIds || standingIds.includes(p.id) }));
}

function draw() {
  g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1a2140'; g.fillRect(40, 0, W - 80, H);
  for (const p of pins) {
    if (!p.standing) continue;
    g.fillStyle = '#f2f0ff'; g.beginPath(); g.arc(p.x, p.y, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#dc2626'; g.fillRect(p.x - 2, p.y - 8, 4, 4);
  }
  // replay trail
  if (replayIdx >= 0) {
    g.strokeStyle = '#4fe3e3'; g.lineWidth = 2; g.beginPath();
    path.slice(0, replayIdx).forEach((pt, i) => (i ? g.lineTo(pt.x, pt.y) : g.moveTo(pt.x, pt.y)));
    g.stroke();
  }
  if (ball) {
    g.fillStyle = '#7aa7ff'; g.beginPath(); g.arc(ball.x, ball.y, 10, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = '#4fe3e3'; g.beginPath(); g.moveTo(40, H - 40); g.lineTo(W - 40, H - 40); g.stroke();
}

function updateHud() {
  $('frame').textContent = mode === 'spare' ? 'Spare: ' + SPARE_CHALLENGES[challenge].name : 'Frame ' + frame + ' · ' + turn;
  $('score').textContent = mode === 'spare' ? 'You ' + scores.you.reduce((a, b) => a + b, 0) + ' · CPU ' + scores.cpu.reduce((a, b) => a + b, 0) : 'You ' + (runningTotals(scores.you).filter((x) => x != null).pop() || 0) + ' · CPU ' + (runningTotals(scores.cpu).filter((x) => x != null).pop() || 0);
  $('ball').textContent = 'Ball ' + ballNum;
  $('spinVal').textContent = spin.toFixed(1);
}

function roll() {
  if (rolling) return;
  rolling = true; replayIdx = -1; path = [];
  spin = +$('spin').value;
  ball = { x: W / 2, y: H - 30, vx: spin * 2, vy: -8 };
  requestAnimationFrame(tick);
}

function settle() {
  const knocked = pins.filter((p) => !p.standing).length;
  const before = pins.filter((p) => p.standing).length;
  scores[turn].push(knocked);
  $('msg').textContent = knocked === 10 && ballNum === 1 ? 'Strike!' : knocked + ' pin(s)';
  if (mode === 'spare') {
    ballNum = 1; resetPins(SPARE_CHALLENGES[challenge].standing); challenge = (challenge + 1) % SPARE_CHALLENGES.length;
    turn = turn === 'you' ? 'cpu' : 'you';
    if (turn === 'cpu') setTimeout(cpuRoll, 700);
    updateHud(); draw(); return;
  }
  if (knocked === 10 && ballNum === 1) { ballNum = 2; }
  ballNum++;
  if (ballNum > 2 || (pins.filter((p) => p.standing).length === 0 && ballNum === 2)) {
    frame++; ballNum = 1; resetPins();
    if (frame > 10) { frame = 10; $('msg').textContent = 'Game over.'; }
  }
  turn = turn === 'you' ? 'cpu' : 'you';
  if (turn === 'cpu') setTimeout(cpuRoll, 700);
  updateHud(); draw();
}

function cpuRoll() {
  if (rolling) return;
  // deterministic-ish CPU: aims near center with slight offset
  const offset = ((scores.cpu.length * 7) % 11 - 5) / 40;
  $('spin').value = String(Math.round(offset * 10) / 10);
  roll();
}

function tick() {
  if (!rolling) return;
  ball.x += ball.vx; ball.y += ball.vy;
  ball.vx += (+$('spin').value) * 0.05;
  if (ball.x < 50 || ball.x > W - 50) ball.vx *= -0.5;
  for (const p of pins) {
    if (!p.standing) continue;
    const dx = ball.x - p.x, dy = ball.y - p.y;
    if (dx * dx + dy * dy < 14 * 14) { p.standing = false; ball.vx += (p.x - ball.x) * 0.1; }
  }
  path.push({ x: ball.x, y: ball.y });
  if (ball.y < 40) {
    rolling = false; ball = null; replayIdx = -1;
    settle();
    return;
  }
  draw();
  requestAnimationFrame(tick);
}

// replay the last ball path
$('replay').onclick = () => {
  if (!path.length) { $('msg').textContent = 'Nothing to replay yet.'; return; }
  replayIdx = 0;
  const step = () => {
    if (replayIdx >= path.length) { replayIdx = -1; draw(); return; }
    replayIdx++; draw(); requestAnimationFrame(step);
  };
  step();
};

$('roll').onclick = roll;
$('spin').oninput = () => { spin = +$('spin').value; updateHud(); };
$('mode').onchange = (e) => {
  mode = e.target.value;
  if (mode === 'spare') { challenge = 0; resetPins(SPARE_CHALLENGES[0].standing); } else resetPins();
  updateHud(); draw();
};

resetPins(); updateHud(); draw();
window.bowling = { get state() { return { frame, ballNum, mode, turn, scores: JSON.parse(JSON.stringify(scores)), pins: pins.map((p) => ({ id: p.id, standing: p.standing })) }; } };
