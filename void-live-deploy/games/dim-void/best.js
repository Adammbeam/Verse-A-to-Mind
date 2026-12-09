/** The best line for the level on screen. A best just set on the previous level stays visible. */
export function bestText(best, level) {
  const n = Number(level) || 1;
  if (best && best[n] != null) return 'Best ' + best[n];
  if (best && best[n - 1] != null) return 'Best ' + best[n - 1] + ' on level ' + (n - 1);
  return 'Best —';
}
