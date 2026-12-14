const $ = (id) => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
const W = 320, H = 400;
const PINS = [{x:160,y:60},{x:130,y:90},{x:190,y:90},{x:100,y:120},{x:160,y:120},{x:220,y:120},{x:70,y:150},{x:130,y:150},{x:190,y:150},{x:250,y:150}];
let pins = [], ball = null, rolling = false, frame = 1, ballNum = 1, totalScore = 0;
let frameScores = []; // per-frame pin counts
let spin = 0;
let state = 'idle';

function resetPins() { pins = PINS.map((p) => ({ x: p.x, y: p.y, standing: true })); }

function draw() {
  g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H);
  // lane
  g.fillStyle = '#1a2140'; g.fillRect(40, 0, W - 80, H);
  // pins
  for (const p of pins) {
    if (!p.standing) continue;
    g.fillStyle = '#f2f0ff'; g.beginPath(); g.arc(p.x, p.y, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#dc2626'; g.fillRect(p.x - 2, p.y - 8, 4, 4);
  }
  // ball
  if (ball) {
    g.fillStyle = '#7aa7ff'; g.beginPath(); g.arc(ball.x, ball.y, 10, 0, Math.PI * 2); g.fill();
  }
  // foul line
  g.strokeStyle = '#4fe3e3'; g.beginPath(); g.moveTo(40, H - 40); g.lineTo(W - 40, H - 40); g.stroke();
}

function updateHud() {
  $('frame').textContent = 'Frame ' + frame;
  $('score').textContent = 'Score ' + totalScore;
  $('ball').textContent = 'Ball ' + ballNum;
  $('spinVal').textContent = spin.toFixed(1);
}

function roll() {
  if (rolling || state === 'done') return;
  rolling = true;
  spin = +$('spin').value;
  ball = { x: W / 2, y: H - 30, vx: spin * 2, vy: -8 };
  $('msg').textContent = 'Rolling…';
  requestAnimationFrame(tick);
}

function tick() {
  if (!rolling) return;
  ball.x += ball.vx;
  ball.y += ball.vy;
  ball.vx += spin * 0.05; // curve
  // wall bounce
  if (ball.x < 50 || ball.x > W - 50) ball.vx *= -0.5;
  // pin collision
  for (const p of pins) {
    if (!p.standing) continue;
    const dx = ball.x - p.x, dy = ball.y - p.y;
    if (dx * dx + dy * dy < 14 * 14) { p.standing = false; ball.vx += (p.x - ball.x) * 0.1; }
  }
  if (ball.y < 40) {
    rolling = false;
    ball = null;
    // count pins
    const standing = pins.filter((p) => p.standing).length;
    const knocked = 10 - standing;
    // scoring
    let frameScore = knocked;
    if (ballNum === 1 && knocked === 10) { frameScore = 10; $('msg').textContent = 'Strike!'; }
    else if (ballNum === 2 && knocked + (frameScores[frame - 1] || 0) === 10) { frameScore = 10 - (frameScores[frame - 1] || 0); $('msg').textContent = 'Spare!'; }
    else { $('msg').textContent = knocked + ' pin(s)'; }
    frameScores[frame - 1] = (frameScores[frame - 1] || 0) + knocked;
    totalScore += knocked;
    // strike: skip second ball
    if (ballNum === 1 && knocked === 10) {
      ballNum = 2; // skip to next frame
    }
    ballNum++;
    if (ballNum > 2 || (frameScores[frame - 1] >= 10 && ballNum === 2 && frameScores[frame - 1] === 10)) {
      // end of frame
      if (frame >= 10) { state = 'done'; $('msg').textContent += ' Game over! Score: ' + totalScore; }
      else { frame++; ballNum = 1; resetPins(); }
    }
    updateHud();
    draw();
    return;
  }
  draw();
  requestAnimationFrame(tick);
}

$('roll').onclick = roll;
$('spin').oninput = () => { $('spinVal').textContent = (+$('spin').value).toFixed(1); };

resetPins();
updateHud();
draw();
window.bowling = { frame, ballNum, totalScore, pins: pins.map((p) => ({ ...p })), state };
setInterval(() => { window.bowling = { frame, ballNum, totalScore, pins: pins.map((p) => ({ ...p })), state }; }, 200);
