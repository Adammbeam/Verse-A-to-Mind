// Score and streak for a short game against Verse. A win adds one and builds the streak.
// A loss clears it. A tie leaves the streak as it is.

export function noteWin(tally, who) {
  const t = { you: (tally && tally.you) || 0, verse: (tally && tally.verse) || 0, streak: (tally && tally.streak) || 0 };
  if (who === 'you') { t.you++; t.streak = t.streak > 0 ? t.streak + 1 : 1; }
  else if (who === 'verse') { t.verse++; t.streak = 0; }
  return t;
}

export function tallyLine(tally) {
  const t = tally || { you: 0, verse: 0, streak: 0 };
  const streak = t.streak > 1 ? ' · streak ' + t.streak : '';
  return 'You ' + t.you + ' · Verse ' + t.verse + streak;
}
