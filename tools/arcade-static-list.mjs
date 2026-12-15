// The no-script "All games" list on /arcade/ (and /games/, which opens it) is built from GAMES in lib/arcade-list.js, so a game added there is linked from the page.
//   node tools/arcade-static-list.mjs          print whether the page matches
//   node tools/arcade-static-list.mjs --write  rewrite the list in void-live-deploy/arcade/index.html
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GAMES, LINKED_PAGES } from '../void-live-deploy/lib/arcade-list.js';

const FILE = fileURLToPath(new URL('../void-live-deploy/arcade/index.html', import.meta.url));
const OPEN = '<details class="games-all"><summary>All games</summary><ul>\n', CLOSE = '  </ul></details>';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** the list items: every game that has a page under /games/, in GAMES order. */
export const listItems = (games = GAMES, linked = LINKED_PAGES) => [...games.filter((g) => String(g.where).startsWith('/games/')), ...linked].map((g) => '  <li><a href="' + g.where + '">' + esc(g.name) + '</a></li>\n').join('');

/** the page text with its list replaced. */
export function withList(html, games = GAMES) {
  const a = html.indexOf(OPEN), b = html.indexOf(CLOSE, a);
  if (a < 0 || b < 0) throw new Error('the All games list was not found in arcade/index.html');
  return html.slice(0, a + OPEN.length) + listItems(games) + html.slice(b);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = readFileSync(FILE, 'utf8'), next = withList(html);
  if (process.argv.includes('--write')) { writeFileSync(FILE, next); console.log('wrote ' + listItems().split('\n').filter(Boolean).length + ' links'); }
  else { console.log(next === html ? 'ok: the list matches GAMES' : 'the list is out of date: run node tools/arcade-static-list.mjs --write'); process.exitCode = next === html ? 0 : 1; }
}
