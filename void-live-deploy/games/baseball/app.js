const $ = (id) => document.getElementById(id);
let awayRuns = 0, homeRuns = 0, inning = 1, half = 'top', outs = 0;
let bases = [false, false, false]; // 1st, 2nd, 3rd
let pitching = false, pitchStart = 0, pitchDur = 900;
let state = 'idle';

function updateHud() {
  $('score').textContent = awayRuns + ' - ' + homeRuns;
  $('inning').textContent = (half === 'top' ? 'Top ' : 'Bot ') + inning + (inning === 1 ? 'st' : inning === 2 ? 'nd' : inning === 3 ? 'rd' : 'th');
  $('outs').textContent = outs + ' out' + (outs !== 1 ? 's' : '');
  $('bases').textContent = 'Bases: ' + bases.map((b) => b ? '●' : '○').join(' ');
}

function resetBases() { bases = [false, false, false]; }

function advanceRunners(hits) {
  // hits: 1=single,2=double,3=triple,4=hr
  let runs = 0;
  if (hits >= 4) { runs += bases.filter(Boolean).length + 1; resetBases(); return runs; }
  // move runners
  const newBases = [false, false, false];
  for (let i = 2; i >= 0; i--) {
    if (bases[i]) {
      const ni = i + hits;
      if (ni >= 3) runs++; else newBases[ni] = true;
    }
  }
  if (hits >= 1) newBases[hits - 1] = true;
  bases = newBases;
  return runs;
}

function endHalf() {
  if (half === 'top') { half = 'bot'; } else { half = 'top'; inning++; }
  outs = 0; resetBases();
  if (inning > 9 && half === 'top' && homeRuns !== awayRuns) {
    // game over
    state = 'done';
    $('msg').textContent = (homeRuns > awayRuns ? 'Home wins ' : 'Away wins ') + homeRuns + '-' + awayRuns;
    return;
  }
  updateHud();
  $('msg').textContent = half === 'top' ? 'Top ' + inning : 'Bottom ' + inning;
}

function out() {
  outs++;
  $('msg').textContent = 'Out! ' + outs + ' out' + (outs !== 1 ? 's' : '');
  if (outs >= 3) endHalf();
  updateHud();
  state = 'idle';
  setTimeout(startPitch, 800);
}

function startPitch() {
  if (state === 'done') return;
  state = 'pitching';
  pitchStart = performance.now();
  pitching = true;
  $('pitch').textContent = 'Pitch coming…';
  requestAnimationFrame(tickPitch);
}

function tickPitch(ts) {
  if (!pitching) return;
  const elapsed = ts - pitchStart;
  const progress = elapsed / pitchDur;
  if (progress >= 1) {
    // missed
    pitching = false;
    $('pitch').textContent = 'Strike! (missed)';
    out();
    return;
  }
  // zone: 0.55-0.75
  const inZone = progress >= 0.55 && progress <= 0.75;
  $('pitch').textContent = inZone ? '★ SWING NOW' : '…';
  requestAnimationFrame(tickPitch);
}

$('swing').onclick = () => {
  if (!pitching) return;
  pitching = false;
  const elapsed = performance.now() - pitchStart;
  const progress = elapsed / pitchDur;
  if (progress < 0.55 || progress > 0.75) {
    $('pitch').textContent = 'Missed! Strike.';
    out();
    return;
  }
  // hit quality: center = HR, edges = single
  const center = 0.65;
  const dist = Math.abs(progress - center);
  let hits = 1;
  if (dist < 0.02) hits = 4;
  else if (dist < 0.05) hits = 3;
  else if (dist < 0.08) hits = 2;
  const runs = advanceRunners(hits);
  if (half === 'top') awayRuns += runs; else homeRuns += runs;
  const labels = { 1: 'Single', 2: 'Double', 3: 'Triple', 4: 'Home run!' };
  $('pitch').textContent = labels[hits] + (runs ? ' — ' + runs + ' run(s)!' : '');
  if (runs > 0) $('msg').textContent = runs + ' run(s) scored!';
  state = 'idle';
  updateHud();
  setTimeout(startPitch, 1000);
};

updateHud();
setTimeout(startPitch, 1000);
window.baseball = { awayRuns, homeRuns, inning, half, outs, bases, state };
// keep window.baseball updated
setInterval(() => { window.baseball = { awayRuns, homeRuns, inning, half, outs, bases: [...bases], state }; }, 200);
