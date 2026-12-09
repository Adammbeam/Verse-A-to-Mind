/**
 * rps skill — play a quick game of rock paper scissors
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 * "rock paper scissors", "play rps", "play rock paper scissors".
 */
import { noteWin, tallyLine } from '../lib/game-tally.js';

export function isRPS(text) {
  return /^(?:please\s+)?(?:play\s+)?(?:rock\s+paper\s+scissors|rps|rock\s+paper\s+scissor)(?:\s+please)?$/i.test(String(text || '').trim().replace(/[?!.]+$/, ''));
}

const CHOICES = ['rock', 'paper', 'scissors'];
const TALLY_KEY = 'a2m.rps.tally.v1';

function beats(a, b) {
  return (a === 'rock' && b === 'scissors') || (a === 'scissors' && b === 'paper') || (a === 'paper' && b === 'rock');
}

function run(text, api) {
  const { showPage, esc } = api;
  const el = showPage((p) => {
    p.dataset.noShare = '1';
    let tally = { you: 0, verse: 0, streak: 0 };
    try { const saved = JSON.parse(localStorage.getItem(TALLY_KEY) || 'null'); if (saved && typeof saved === 'object') tally = noteWin(saved, 'tie'); } catch (_) {}
    p.innerHTML = '<h2>Rock Paper Scissors</h2><p id="score"></p><p>Choose:</p><div style="display:flex;gap:12px;justify-content:center;margin:16px 0">'
      + CHOICES.map(c => `<button data-choice="${c}" style="font-size:18px;min-height:44px;padding:8px 16px">${esc(c)}</button>`).join('')
      + '</div><div id="result" class="sub"></div>';
    const showScore = () => { const s = p.querySelector('#score'); if (s) s.textContent = tallyLine(tally); };
    showScore();
    // a typed throw from the ask box uses the same result line as a button, so the game card stays the one card
    p.play = (you) => {
      const choice = String(you || '').toLowerCase();
      if (!CHOICES.includes(choice)) return false;
      const me = CHOICES[Math.floor(Math.random() * 3)];
      let msg = `You: ${choice} · Me: ${me} · `;
      if (choice === me) msg += 'Tie!';
      else if (beats(choice, me)) { msg += 'You win!'; tally = noteWin(tally, 'you'); }
      else { msg += 'I win!'; tally = noteWin(tally, 'verse'); }
      try { localStorage.setItem(TALLY_KEY, JSON.stringify(tally)); } catch (_) {}
      const result = p.querySelector('#result'); if (result) result.textContent = msg;
      showScore();
      return true;
    };
    p.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => p.play(btn.dataset.choice));
    });
  });
  return 'rps';
}

export default {
  name: 'rps',
  examples: ['rock paper scissors', 'play rps', 'play rock paper scissors'],
  nearMisses: ['what is rock paper scissors', 'rock music', 'paper airplane'],
  match(lower, text) { return isRPS(text); },
  run,
  suite() {
    const ok = isRPS('rock paper scissors') && isRPS('play rps') && !isRPS('what is rock paper scissors');
    return { ok, got: 'match works' };
  }
};
