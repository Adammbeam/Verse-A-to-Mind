/** Safe cells that are open. The counter used to stay at 0 until the whole board was clear. */
export function clearedCount(grid) {
  let n = 0;
  if (!grid) return 0;
  for (const row of grid) for (const cell of row) if (cell && cell.open && !cell.mine) n++;
  return n;
}
