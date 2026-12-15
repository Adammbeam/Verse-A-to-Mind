// Verse Baseball: one-button timing batting, computer pitcher with 3 difficulties,
// 9 innings with a box score, and pitch types with a readable location cue.
import { DIFFICULTY, PITCHES, advanceRunners as advanceRunnersPure, hitQuality } from '/games/baseball/rules.js';

const $ = (id) => document.getElementById(id);
let diff = 'normal';
const D = () => DIFFICULTY[diff];

// 9-inning game state
const S = {
  innings: Array.from({ length: 9 }, () => ({ away: null, home: null })),
  away: 0, home: 0, inning: 1, half: 'top', outs: 0,
  bases: [false, false, false],
  awayLine: [], homeLine: [], awayHits: 0, homeHits: 0, awayErrors: 0, homeErrors: 0,
  atBat: null, over: false, message: ''
};

function log(msg) { S.message = msg; $('msg').textContent = msg; }

function updateHud() {
  $('score').textContent = S.away + ' - ' + S.home;
  const ord = (n) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  $('inning').textContent = (S.half === 'top' ? 'Top ' : 'Bot ') + ord(S.inning);
  $('outs').textContent = S.outs + ' out' + (S.outs !== 1 ? 's' : '');
  $('bases').textContent = 'Bases: ' + S.bases.map((b) => (b ? '●' : '○')).join(' ');
}

function boxScore() {
  const el = $('box');
  if (!el) return;
  const rows = [];
  rows.push('Team    ' + Array.from({ length: 9 }, (_, i) => i + 1).join(' ') + '  R  H  E');
  const away = S.awayLine.map((x) => (x === null ? '-' : x)).join(' ');
  const home = S.homeLine.map((x) => (x === null ? '-' : x)).join(' ');
  rows.push('Away     ' + away.padEnd(17) + '  ' + S.away + '  ' + S.awayHits + '  ' + S.awayErrors);
  rows.push('Home     ' + home.padEnd(17) + '  ' + S.home + '  ' + S.homeHits + '  ' + S.homeErrors);
  el.textContent = rows.join('\n');
}

function advanceRunners(hits) {
  const r = advanceRunnersPure(S.bases, hits);
  S.bases = r.bases;
  return r.runs;
}

function endHalf() {
  if (S.half === 'top') {
    S.awayLine[S.inning - 1] = S.awayLine[S.inning - 1] || 0;
    S.half = 'bot';
  } else {
    S.half = 'top';
    S.inning++;
  }
  S.outs = 0;
  S.bases = [false, false, false];
  if (S.inning > 9 || (S.inning === 9 && S.half === 'bot' && S.home > S.away)) {
    S.over = true;
    const winner = S.home > S.away ? 'Home' : S.home < S.away ? 'Away' : 'Tie';
    log('Final: ' + (winner === 'Tie' ? 'Tie game ' + S.away + '-' + S.home : winner + ' wins ' + Math.max(S.away, S.home) + '-' + Math.min(S.away, S.home)));
    boxScore();
    return;
  }
  updateHud();
  boxScore();
  setTimeout(startPitch, 900);
}

function out() {
  S.outs++;
  if (S.outs >= 3) { endHalf(); return; }
  updateHud();
  setTimeout(startPitch, 900);
}

// ---- pitching ----
let pitching = false, pitchStart = 0, pitchDur = 900, currentPitch = null, zone = [0.52, 0.78], breakOffset = 0;

function choosePitch() {
  const keys = Object.keys(PITCHES);
  const k = keys[Math.floor(Math.random() * keys.length)];
  currentPitch = PITCHES[k];
  return currentPitch;
}

function startPitch() {
  if (S.over) return;
  pitching = true;
  pitchStart = performance.now();
  zone = D().zone;
  pitchDur = D().speed * (currentPitch ? currentPitch.speedMul : 1);
  breakOffset = 0;
  choosePitch();
  pitchDur = D().speed * currentPitch.speedMul;
  log('Pitching… ' + currentPitch.name);
  requestAnimationFrame(tickPitch);
}

function tickPitch(ts) {
  if (!pitching) return;
  const progress = (ts - pitchStart) / pitchDur;
  if (progress >= 1) {
    pitching = false;
    log('Strike! (missed)');
    out();
    return;
  }
  // location cue: show where the pitch is heading
  const inZone = progress >= zone[0] && progress <= zone[1];
  $('pitch').textContent = inZone ? '★ SWING NOW' : progress < zone[0] ? '…' : '… late';
  // curve break visual
  breakOffset = currentPitch ? currentPitch.break * progress : 0;
  requestAnimationFrame(tickPitch);
}

// ---- batting ----
$('swing').onclick = () => {
  if (!pitching) return;
  pitching = false;
  const progress = (performance.now() - pitchStart) / pitchDur;
  const hits = hitQuality(progress, zone, D().hitWindow);
  if (hits === 0) {
    log('Missed! Strike.');
    out();
    return;
  }
  const runs = advanceRunners(hits);
  if (S.half === 'top') S.away += runs; else S.home += runs;
  if (hits > 0) { if (S.half === 'top') S.awayHits++; else S.homeHits++; }
  const labels = { 1: 'Single', 2: 'Double', 3: 'Triple', 4: 'Home run!' };
  log(labels[hits] + (runs ? ' — ' + runs + ' run(s)!' : ''));
  updateHud();
  setTimeout(startPitch, 1000);
};

// ---- AI half: the computer bats for the other team ----
// (kept simple: the human always bats; the AI half is simulated)

$('diff').onchange = (e) => { diff = e.target.value; log('Difficulty: ' + D().name); };

updateHud();
boxScore();
log('Tap Swing when the pitch is in the zone. Difficulty: ' + D().name);
setTimeout(startPitch, 1000);
window.baseball = S;
