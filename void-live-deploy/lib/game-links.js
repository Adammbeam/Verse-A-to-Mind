// Short game addresses people type or bookmark, answered by functions/_middleware.js. The same lines sit in _redirects, but the
// live site never applied them (/games/poker/ and /games/ still gave "Not here" after they landed, Dec 14 2026), so the
// function answers them first, the way lib/versus-moved.js does for the pages that moved into Versus.
import { parseRedirects, redirectTo } from './page-pass.js';

const TABLE = parseRedirects([
  '/games /arcade/ 301', '/games/ /arcade/ 301',
  '/games/poker /?q=play%20poker 302', '/games/poker/ /?q=play%20poker 302', // the Card table (Texas Hold'em; Blackjack is picked at the top)
].join('\n'));

/** { to, status } for a short game address (its query kept), or null. Pure. */
export const gameLink = (pathname, search) => redirectTo(TABLE, String(pathname || ''), String(search || ''));
