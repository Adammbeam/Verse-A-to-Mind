// Checks for Verse's shared 3D scene (skills/scene3d.js, docs/miniatures.md) and the playable 3D board games built on it.
// Called from tools/test_void.mjs with its browser helpers; the pure rules checks also run alone: node tools/test_3d.mjs --rules
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { acquire as acquireHeavy } from './heavy.mjs';
// one heavy browser job at a time on this machine (tools/heavy.mjs); released when this process exits. Only when run on its own: tools/test_void.mjs
// imports this file while it holds the lock itself, and the import then waited on its own process until the suite's five-minute stall timer
// ended the shard red (every shard with 3D blocks, since 2026-10-17)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) await acquireHeavy('3D tests (test_3d.mjs)');

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'void-live-deploy');
const until = async (fn, ms = 8000) => { const end = Date.now() + ms; for (;;) { try { const v = await fn(); if (v) return v; } catch (_) {} if (Date.now() > end) return false; await new Promise((r) => setTimeout(r, 150)); } };

// ---- the miniature behaviour contract (docs/miniatures.md, "The reference miniature"): any kind can be run through it.
// It mounts the kind on its own host with data a, then b under the same key, and reads what the engine and the kind's
// own state() say: it draws real pixels, its state follows the data, a remount moves the live one (nothing rebuilt),
// a change shows on the canvas, it settles (no redraws while idle), with reduced motion a change lands at once,
// and unmounting frees it. Returns the facts; the caller decides what the kind's state should be.
export async function miniContract(fresh, { kind, a, b, settledWhen = 'flipping' }) {
  const run = async (F, reduce) => F.p.evaluate(async ({ kind, a, b, reduce, settledWhen }) => {
    const m = await import('/skills/scene3d.js');
    const wait = async (fn, ms) => { const end = performance.now() + ms; for (;;) { const v = fn(); if (v) return v; if (performance.now() > end) return false; await new Promise((r) => setTimeout(r, 100)); } };
    const key = 'contract:' + kind + (reduce ? ':still' : '');
    // the studio light (scene3d's studioHdri) replaces the room light a moment after the engine starts and redraws every live
    // miniature once; on a loaded runner that redraw fell inside the idle window (swatch under reduced motion: idleDraws 1 on
    // 27ae12e9). Mount once it has landed, as a visitor's later cards do; where the studio light never loads, mount at once
    const E = await m.engine(), x = E.renderer.extensions;
    if (x.has('EXT_color_buffer_half_float') || x.has('EXT_color_buffer_float')) await wait(() => E.studio, 15000);
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:16px;top:16px;width:260px;height:210px;z-index:9';
    document.body.appendChild(host);
    const me = () => m.liveMiniatures().find((x) => x.key === key);
    const state = () => window.__voidMini.state(key);
    const pixels = () => { const c = host.querySelector('canvas'); if (!c || !c.width) return { colours: 0, sig: '' }; const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data, seen = new Set(); let sig = 0;
      for (let i = 0; i < d.length; i += 4 * 7) { seen.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3)); sig = (sig * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; } return { colours: seen.size, sig: String(sig) }; };
    const settle = () => wait(() => { const s = state(); return !(s && s[settledWhen]); }, 8000);
    const h1 = await m.mountMiniature(host, kind, a, { key });
    const drawn = await wait(() => { const x = me(); return x && x.ready && x.draws > 0; }, 60000);
    await settle(); await new Promise((r) => setTimeout(r, 300));
    const pa = pixels(), sa = state();
    const h2 = await m.mountMiniature(host, kind, b, { key });
    const right = state(); // straight after the update: still mid-animation unless reduced motion
    const changedAt = await wait(() => pixels().sig !== pa.sig, 15000);
    const settled = !!(await settle());
    await new Promise((r) => setTimeout(r, 400));
    const d0 = me().draws; await new Promise((r) => setTimeout(r, 1500)); const d1 = me().draws;
    const sb = state(), pb = pixels();
    const freed = m.unmountMiniature(key) && !me();
    host.remove();
    return { drawn: !!drawn, colours: pa.colours, same: h1 === h2, stateA: sa, stateRight: right, stateB: sb, redrew: !!changedAt && pb.sig !== pa.sig, settled, idleDraws: d1 - d0, freed };
  }, { kind, a, b, reduce, settledWhen });
  const F = await fresh(); const moving = await run(F, false); const errors = F.errors.slice(); await F.ctx.close();
  const S = await fresh(); await S.p.emulateMedia({ reducedMotion: 'reduce' }); await S.p.reload(); await S.p.waitForTimeout(700);
  const still = await run(S, true); errors.push(...S.errors); await S.ctx.close();
  return { moving, still, errors };
}

// ---- the rules engines, without a browser: perft counts and known positions
export async function runRulesChecks(check) {
  const C = await import(pathToFileURL(path.join(root, 'skills', 'chess-rules.js')).href);
  const K = await import(pathToFileURL(path.join(root, 'skills', 'checkers-rules.js')).href);
  const perft = (s, d) => (d === 0 ? 1 : C.legalMoves(s).reduce((n, m) => n + perft(C.apply(s, m), d - 1), 0));
  const P = [[C.START, 3, 8902], ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 2, 2039], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 3, 2812], ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 2, 264]];
  const got = P.map(([f, d]) => perft(C.fromFEN(f), d));
  check('chess rules: perft matches the published counts (start, Kiwipete, endgame, promotions) so every move generator rule is right', got.every((n, i) => n === P[i][2]), JSON.stringify(got));
  const play = (f, ms) => ms.reduce((s, m) => C.play(s, m), typeof f === 'string' ? C.fromFEN(f) : f);
  const fool = play(C.create(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  const stale = C.fromFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  const ep = play(C.create(), ['e2e4', 'a7a6', 'e4e5', 'd7d5']); const epMove = C.legalMoves(ep).find((m) => m.ep);
  const afterEp = C.play(ep, 'e5d6');
  const castle = C.fromFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), blocked = C.fromFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'.replace('8/8/8/8/8/8', '8/8/8/8/8/5r2'));
  const castled = C.play(castle, 'e1g1'), promo = C.fromFEN('8/P7/8/8/8/8/8/k6K w - - 0 1');
  const mateIn1 = C.bestMove(C.fromFEN('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'), { depth: 3, ms: 3000 });
  check('chess rules: fool\u2019s mate is checkmate, a lone king boxed in is stalemate, en passant takes the pawn, castling moves the rook and is refused through an attacked square, a pawn on the 7th promotes four ways, and Verse finds a back-rank mate',
    C.status(fool) === 'checkmate' && C.status(stale) === 'stalemate' && epMove && C.sqName(epMove.to) === 'd6' && afterEp.board[C.sqIndex('d5')] === null && afterEp.board[C.sqIndex('d6')] === 'P'
    && castled.board[C.sqIndex('f1')] === 'R' && castled.board[C.sqIndex('g1')] === 'K' && !castled.castle.includes('K') && C.legalMoves(castle).some((m) => m.castle === 'q')
    && !C.legalMoves(blocked).some((m) => m.castle === 'k') && C.legalMoves(promo).filter((m) => m.promo).length === 4 && mateIn1 && C.sqName(mateIn1.to) === 'd8',
    JSON.stringify({ fool: C.status(fool), stale: C.status(stale), ep: !!epMove, mate: mateIn1 && C.sqName(mateIn1.from) + C.sqName(mateIn1.to) }));
  const start = K.create();
  const forced = K.fromRows(['........', '........', '........', '........', '...l....', '..d.....', '......d.', '........']); // a man can take: every move is a capture
  const multi = K.fromRows(['........', '........', '...l.l..', '........', '...l....', '..d.....', '........', '........']);
  const crowning = K.fromRows(['........', '..l.l...', '...d....', '........', '........', '........', '........', '........']); // the jump to the far row crowns and ends the move
  const king = K.fromRows(['........', '........', '........', '........', '...D....', '........', '........', 'l.......']);
  const fm = K.legalMoves(forced), mm = K.legalMoves(multi), cm = K.legalMoves(crowning), km = K.legalMoves(king);
  const afterCrown = cm.length ? K.apply(crowning, cm[0]) : null;
  const stuck = K.fromRows(['........', '........', '........', '........', '........', '..l.....', '.l......', 'd.......'], 'd'); // boxed in: no step, and the jump lands on a man
  const ai = K.bestMove(K.fromRows(['........', '........', '........', '........', '...l....', '..d.....', '........', '........'], 'd'), { depth: 4, ms: 2000 });
  check('checkers rules: 7 opening moves, a capture is forced, a man keeps jumping (both double-jump routes offered), crowning ends the move, a king steps backward, a side with no move loses, and Verse takes a free man',
    K.legalMoves(start).length === 7 && fm.length && fm.every((m) => m.captures.length) && mm.length === 2 && mm.every((m) => m.captures.length === 2)
    && cm.length === 2 && cm.every((m) => m.crown && m.path.length === 1) && afterCrown && afterCrown.board[cm[0].path[0]] === 'D'
    && km.some((m) => (m.path[0] >> 3) < 3) && K.status(stuck) === 'light-wins' && ai && ai.captures.length === 1,
    JSON.stringify({ fm, mm: mm.length, cm, km: km.length, stuck: K.status(stuck), ai }));
}
if (process.argv.includes('--rules')) {
  let bad = 0; await runRulesChecks((name, ok, got) => { console.log((ok ? 'pass ' : 'FAIL ') + name + (ok ? '' : '  -> ' + got)); if (!ok) bad++; });
  process.exit(bad ? 1 : 0);
}
// node tools/test_3d.mjs --browser ["regex"]: only these browser checks (minutes, not the whole suite), served from
// void-live-deploy/ with the suite's offline outside services and Verse's read-only /api data (tools/fixtures/outside.mjs); the rest of /api answers 404.
// The regex picks which checks are printed; the rest still run (they set up state for the later ones).
if (process.argv.includes('--browser')) {
  const http = await import('node:http');
  const { chromium } = await import('playwright-core');
  const { routeOutside, voidApiReply } = await import('./fixtures/outside.mjs');
  const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
  const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html'; const f = path.join(root, p);
    if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(d); }); }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const exe = [process.env.VOID_TEST_BROWSER, '/opt/pw-browsers/chromium'].find((p) => p && fs.existsSync(p));
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const arg = process.argv[process.argv.indexOf('--browser') + 1], only = arg && !arg.startsWith('--') ? new RegExp(arg) : null;
  let pass = 0, fail = 0;
  const check = (name, ok, info) => { if (only && !only.test(name)) return; if (ok) pass++; else fail++; console.log((ok ? 'pass ' : 'FAIL ') + name + (ok ? '' : '  -> ' + String(info).slice(0, 1200))); };
  const fresh = async (...inits) => {
    const opt = inits[0] && typeof inits[0] === 'object' && ('mini3d' in inits[0] || 'phone' in inits[0]) ? inits.shift() : {};
    const ctx = await browser.newContext(opt.phone ? { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {});
    for (const init of inits) await ctx.addInitScript(init);
    if (opt.mini3d === false) await ctx.route(/\/skills\/scene3d\.js(?:\?|$)/, (r) => r.fulfill({ status: 404, body: '' }));
    await routeOutside(ctx);
    await ctx.route(/^http:\/\/127\.0\.0\.1:\d+\/api\//, (r) => r.fulfill(voidApiReply(r.request().url()) || { status: 404, contentType: 'application/json', body: '{}' }));
    const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base); await p.waitForTimeout(700);
    const ask = async (t, w = 450) => { await p.fill('#input', t); await p.keyboard.press('Enter'); await p.waitForTimeout(w); };
    const state = () => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('a2m.void.state.v1') || '{}')));
    return { ctx, p, ask, state, errors, page: () => p.$eval('.vpage.on', (e) => e.innerText).catch(() => ''), whisper: () => p.$eval('#whisper', (e) => e.textContent) };
  };
  try { await run3dChecks({ check, fresh }); } finally { await browser.close(); server.close(); }
  console.log(pass + '/' + (pass + fail) + ' passed');
  process.exit(fail ? 1 : 0);
}

export async function run3dChecks({ check, fresh, want = () => true }) {
  const index = JSON.parse(fs.readFileSync(path.join(root, 'skills', 'index.json'), 'utf8'));
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  // ---- the foundation: lazy, one renderer, realistic light, a miniature mounts, re-mounts by key, and goes away
  if (want("3d: the foundation")) {
    const F = await fresh(); const hits = [];
    F.p.on('request', (r) => { const u = r.url(); if (/\/vendor\/|scene3d|\/skills\/mini\/|\/models\//.test(u)) hits.push(u.replace(/^.*\/\/[^/]+/, '')); });
    await F.p.waitForTimeout(400);
    check('3D scene: the empty page loads zero 3D bytes (no scene3d.js, no vendored three.js, no models) and the index never lists the engine or a miniature',
      hits.length === 0 && !index.includes('scene3d') && !index.some((n) => n.startsWith('mini/')) && !/\/vendor\/|\/models\//.test(html), JSON.stringify(hits));
    const r = await F.p.evaluate(async () => {
      const host = document.createElement('div'); host.id = 't3host'; host.style.cssText = 'position:fixed;left:40px;top:40px;width:320px;height:320px;z-index:9'; document.body.appendChild(host);
      // the rendered signal (asked by Verse): how the wrapper looks the moment it is put in, and every void:mini-rendered event after
      window.__t3born = []; window.__t3rendered = [];
      new MutationObserver((ms) => { for (const x of ms) for (const n of x.addedNodes) if (n.classList && n.classList.contains('void-mini')) { const c = n.querySelector('canvas'); window.__t3born.push({ rendered: n.dataset.rendered, busy: c && c.getAttribute('aria-busy'), opacity: c && c.style.opacity }); } }).observe(host, { childList: true });
      host.addEventListener('void:mini-rendered', (e) => window.__t3rendered.push(e.detail));
      const m = await import('/skills/scene3d.js');
      const h = await m.mountMiniature(host, 'sample', { color: '#8b3a1a' }, { key: 't3' });
      const E = await m.engine(); const T = E.THREE;
      const settings = { aces: E.renderer.toneMapping === T.ACESFilmicToneMapping, srgb: E.renderer.outputColorSpace === T.SRGBColorSpace, soft: E.renderer.shadowMap.enabled && E.renderer.shadowMap.type === T.PCFSoftShadowMap,
        env: !!(h.scene.environment && h.scene.environment.isTexture), keyShadow: h.keyLight.castShadow, contact: !!h.contact, gltf: !!E.gltf, meshopt: !!E.gltf.meshoptDecoder, ktx2: !!E.gltf.ktx2Loader, orbit: !!h.controls && h.controls.enableZoom };
      let badKind = false; try { m.registerMiniature('Bad Kind!', () => ({})); } catch (_) { badKind = true; }
      return { settings, badKind };
    });
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); return l && l[0] && l[0].draws > 0 && l[0].ready ? l[0] : false; }));
    const pixOf = () => F.p.evaluate(() => { const c = document.querySelector('#t3host canvas'), g = c && c.getContext('2d'); if (!g) return 0; const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++; return n / (c.width * c.height); });
    const pix = (await until(async () => { const v = await pixOf(); return v > 0.03 ? v : 0; }, 20000)) || (await pixOf()); // a slow software renderer can hand over its first frame late
    const sig = await F.p.evaluate(async () => { const w = document.querySelector('#t3host .void-mini'), c = w && w.querySelector('canvas'); const m = await import('/skills/scene3d.js');
      return { born: window.__t3born, now: w && w.dataset.rendered, busy: c && c.getAttribute('aria-busy'), opacity: c && c.style.opacity, events: window.__t3rendered, listed: (m.liveMiniatures()[0] || {}).rendered }; });
    check('3D scene: a miniature says when it has drawn (asked by Verse: a rendered signal): put in as data-rendered="false", aria-busy and invisible; its first frame sets data-rendered="true", fades it in and fires one void:mini-rendered with its key and kind; liveMiniatures() lists rendered',
      sig.born.length === 1 && sig.born[0].rendered === 'false' && sig.born[0].busy === 'true' && sig.born[0].opacity === '0'
      && sig.now === 'true' && sig.busy === 'false' && sig.opacity === '1' && sig.events.length === 1 && sig.events[0].key === 't3' && sig.events[0].kind === 'sample' && sig.listed === true,
      JSON.stringify(sig));
    check('3D scene: a miniature mounts on demand (vendored three.js r180 and skills/mini/sample.js load only now) with ACES, sRGB, PCF soft shadows, a room environment map, contact shadows, orbit and zoom, and GLTFLoader with meshopt and KTX2; bad kinds are refused',
      !!drawn && Object.values(r.settings).every(Boolean) && r.badKind && pix > 0.03 && hits.some((u) => /\/vendor\/three-r180a\/build\/three\.module\.min\.js$/.test(u)) && hits.some((u) => /\/skills\/mini\/sample\.js$/.test(u)) && !F.errors.length,
      JSON.stringify({ r, drawn, pix, hits, e: F.errors }));
    const moved = await F.p.evaluate(async () => {
      const m = await import('/skills/scene3d.js'); const a = document.getElementById('t3host'), b = document.createElement('div'); b.style.cssText = 'position:fixed;left:400px;top:40px;width:200px;height:200px'; document.body.appendChild(b);
      const h1 = m.liveMiniatures()[0]; const h2 = await m.mountMiniature(b, 'sample', { color: '#225588' }, { key: 't3' });
      const same = m.liveMiniatures().length === 1 && b.querySelector('canvas') === h2.canvas && !a.querySelector('canvas');
      await new Promise((r) => setTimeout(r, 400)); const w = m.liveMiniatures()[0].w;
      const gone = m.unmountMiniature('t3'); return { same, w, gone, left: m.liveMiniatures().length, keyWas: h1.key };
    });
    check('3D scene: mounting the same key again (a card that re-rendered) moves the live miniature into the new host and resizes it, nothing rebuilt; unmount frees it',
      moved.same && moved.w === 200 && moved.gone && moved.left === 0, JSON.stringify(moved));
    check('3D scene: void.html hands every stage card stageApi.miniature(host, kind, data, opts), which imports scene3d.js only when called',
      /miniature: \(host, kind, data, opts\) => import\('\/skills\/scene3d\.js'\)\.then\(\(m\) => m\.mountMiniature\(host, kind, data, opts\)\)/.test(html), '');
    await F.ctx.close();
  }
  // ---- the countdown card's desk calendar: mounts on the card, counts from its target date, flips when the count changes
  if (want("3d: the countdown card's desk calendar")) {
    const F = await fresh();
    await F.ask('days until december 25');
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'countdown'); return c && c.draws > 0 && c.ready ? c : false; }), 30000);
    const r = await F.p.evaluate(async () => {
      const mini = await import('/skills/mini/countdown.js');
      const today = new Date(); const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const in3 = new Date(today); in3.setDate(in3.getDate() + 3);
      const card = document.querySelector('.countdown-card'), slot = card && card.querySelector('.countdown-mini canvas');
      const th = Object.values(JSON.parse(localStorage.getItem('a2m.void.state.v1') || '{}')).find((t) => t.kind === 'countdown');
      return { inCard: !!slot, d3: mini.daysTo(iso(in3), today), d0: mini.daysTo(iso(today), today), bad: mini.daysTo('soon'), saved: !!th && /^\d{4}-\d{2}-\d{2}$/.test(th.target || '') && !('_mini' in th) };
    });
    const before = drawn ? drawn.draws : 0;
    // only once the calendar is up (as the poker check, #551): a calendar still loading after 30 s fails this check with what it
    // shows, not the whole run (verify on 54f4297: "Cannot read properties of undefined (reading 'key')" ended it at 464/465)
    if (drawn) await F.p.evaluate(async () => { const m = await import('/skills/scene3d.js'); const k = m.liveMiniatures().find((x) => x.kind === 'countdown').key; const card = document.querySelector('.countdown-card .countdown-mini'); const d = new Date(); d.setDate(d.getDate() + 3); const t = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      await m.mountMiniature(card, 'countdown', { days: 3, label: 'Moved', target: t }, { key: k }); });
    const flipped = !!drawn && await until(() => F.p.evaluate((b) => { const c = window.__voidMini.list().find((x) => x.kind === 'countdown'); return c && c.draws > b + 2; }, before), 40000);
    check('3D countdown: "days until december 25" puts a desk flip-calendar miniature inside the card, the card saves its target date (and no live handle), daysTo counts local days, and a changed count flips a leaf (several redraws)',
      !!drawn && r.inCard && r.d3 === 3 && r.d0 === 0 && r.bad === null && r.saved && flipped && !F.errors.length, JSON.stringify({ drawn, r, flipped, e: F.errors }));
    await F.ctx.close();
  }
  // ---- the reference miniature: the countdown's calendar passes the behaviour contract every miniature should
  if (want("3d: the reference miniature")) {
    const c = await miniContract(fresh, { kind: 'countdown', a: { days: 12, label: 'Launch' }, b: { days: 11, label: 'Launch' } });
    const ok = (r, still) => r.drawn && r.colours > 40 && r.same && r.stateA && r.stateA.days === 12 && r.stateB.days === 11 && r.stateB.label === 'Launch'
      && r.redrew && r.settled && r.idleDraws === 0 && r.freed && (still ? r.stateRight.flipping === false : true);
    check('reference miniature (countdown): draws real pixels, its state follows the data (12 -> 11), a remount by key moves the live one (nothing rebuilt), the change shows on the canvas, it settles with no redraws while idle, under reduced motion the change lands with no flip, and unmounting frees it',
      ok(c.moving, false) && ok(c.still, true) && c.moving.stateRight.flipping === true && !c.errors.length, JSON.stringify(c));
  }
  // ---- the tool cards' figures (owner, 2026-10-25: "should be a card for all too and 3d figure if possible"): the random number's die, the
  // password's padlock, the colour's paint-chip fan, the wheel, translate's speech bubbles, the recipe's pot and the word count's page, each through the behaviour contract with two data values that look different
  if (want("3d: the tool cards' figures")) {
    const E = [{ label: 'ann' }, { label: 'bob' }, { label: 'cat' }];
    const kinds = [
      ['dice', { value: '12', lo: 1, hi: 100 }, { value: '77', lo: 1, hi: 100 }, 'rolling', (s) => s.value === '77'],
      ['padlock', { score: 4 }, { score: 1 }, 'moving', (s, a) => s.score === 1 && s.open === true && a.open === false],
      ['swatch', { hex: '#ff5733' }, { hex: '#2a9d8f' }, 'opening', (s) => s.hex === '#2a9d8f'],
      ['wheel', { entries: E, win: 'bob' }, { entries: E, win: 'cat' }, 'spinning', (s, a) => s.win === 'cat' && a.win === 'bob'],
      ['bubbles', { from: 'hello', to: 'hola', lang: 'Spanish' }, { from: 'thank you', to: 'gracias', lang: 'Spanish' }, 'turning', (s) => s.to === 'gracias' && s.from === 'thank you'],
      ['pot', { dish: 'Pancakes', n: 6 }, { dish: 'Lasagne', n: 12 }, 'lifting', (s) => s.dish === 'Lasagne' && s.n === 12],
      ['page', { words: 9 }, { words: 180 }, 'sliding', (s) => s.words === 180],
    ];
    for (const [kind, a, b, settledWhen, right] of kinds) {
      const c = await miniContract(fresh, { kind, a, b, settledWhen });
      const ok = (r, still) => r.drawn && r.colours > 20 && r.same && r.stateA && r.stateB && right(r.stateB, r.stateA) && r.redrew && r.settled && r.idleDraws === 0 && r.freed && (still ? r.stateRight[settledWhen] === false : true);
      check('3D ' + kind + ' (a tool card\'s figure): draws real pixels, its state follows the data, a remount by key moves the live one, the change shows on the canvas, it settles with no redraws while idle, under reduced motion the change lands at once, and unmounting frees it',
        ok(c.moving, false) && ok(c.still, true) && !c.errors.length, JSON.stringify(c).slice(0, 900));
    }
  }
  // ---- the gear explainer (explainer.gear-pair) through the same contract: a 16-32 pair, then the driver changed to 24 teeth
  if (want("3d: the gear explainer")) {
    const G = await import(pathToFileURL(path.join(root, 'skills', 'gear-pair-rules.js')).href);
    const c = await miniContract(fresh, { kind: 'gears', a: { state: G.create({ driverTeeth: 16, drivenTeeth: 32 }) }, b: { state: G.turnDriver(G.create({ driverTeeth: 24, drivenTeeth: 32 }), 30) }, settledWhen: 'dragging' });
    const ok = (r) => r.drawn && r.colours > 40 && r.same && r.stateA && r.stateA.built === '16:32' && r.stateB.built === '24:32' && r.redrew && r.settled && r.idleDraws === 0 && r.freed;
    check('gear explainer miniature: draws real pixels, its pair follows the data (16:32 -> 24:32), a remount by key moves the live one, the change shows on the canvas, it settles with no redraws while paused, under reduced motion too, and unmounting frees it',
      ok(c.moving) && ok(c.still) && !c.errors.length, JSON.stringify(c));
  }
  // ---- the moon explainer (explainer.moon-phases) through the same contract: the Moon at 30°, then moved to 200°
  if (want("3d: the moon explainer")) {
    const M = await import(pathToFileURL(path.join(root, 'skills', 'moon-phases-rules.js')).href);
    const c = await miniContract(fresh, { kind: 'moon', a: { state: M.create({ orbitAngleDegrees: 30 }) }, b: { state: M.create({ orbitAngleDegrees: 200 }) }, settledWhen: 'dragging' });
    const near = (x, y) => Math.abs(x - y) < 0.01;
    const ok = (r) => r.drawn && r.colours > 40 && r.same && r.stateA && near(r.stateA.angle, 30) && near(r.stateB.angle, 200) && r.stateB.moon[2] > 0 && r.redrew && r.settled && r.idleDraws === 0 && r.freed;
    check('moon explainer miniature: draws real pixels, the Moon follows the data (30° -> 200°, now on the far side), a remount by key moves the live one, the change shows on the canvas, it settles with no redraws while paused, under reduced motion too, and unmounting frees it',
      ok(c.moving) && ok(c.still) && !c.errors.length, JSON.stringify(c));
  }
  // ---- the lock explainer (explainer.pin-lock) through the same contract: the matching key half in, then fully in and turned 60°
  if (want("3d: the lock explainer")) {
    const Lk = await import(pathToFileURL(path.join(root, 'skills', 'lock-rules.js')).href);
    const a = Lk.setInsertion(Lk.create({ keyPreset: 'matching' }), 0.5), b = Lk.turnTo(Lk.setInsertion(Lk.create({ keyPreset: 'matching' }), 1), 60);
    const c = await miniContract(fresh, { kind: 'lock', a: { state: a }, b: { state: b }, settledWhen: 'dragging' });
    const ok = (r) => r.drawn && r.colours > 40 && r.same && r.stateA && r.stateA.state === 'inserting' && r.stateA.insertion === 0.5
      && r.stateB.state === 'turned' && r.stateB.angle === 60 && r.stateB.aligned === 5 && r.stateB.driverY.every((y) => y === Lk.SHEAR + Lk.DRIVER / 2)
      && r.redrew && r.settled && r.idleDraws === 0 && r.freed;
    check('lock explainer miniature: draws real pixels (brass housing and plug, steel pins, springs, the key), poses from the one state (half in, then fully in and turned 60° with every driver pin waiting at the shear line), a remount by key moves the live one, it settles with no redraws, under reduced motion too, and unmounting frees it',
      ok(c.moving) && ok(c.still) && !c.errors.length, JSON.stringify(c));
  }
  // ---- Ringer (build-order step 5) through the same contract: a new game, then the same game after a hard shot has settled
  if (want("3d: ringer")) {
    const Rr = await import(pathToFileURL(path.join(root, 'skills', 'ringer-rules.js')).href);
    const a = Rr.create(77), b = Rr.settle(Rr.flick(Rr.setPower(a, 1)));
    const c = await miniContract(fresh, { kind: 'ringer', a: { state: a }, b: { state: b }, settledWhen: 'rolling' });
    const ok = (r) => r.drawn && r.colours > 40 && r.same && r.stateA && r.stateA.marbles === 14 && r.stateA.left === 13 && r.stateA.aiming
      && r.stateA.hand && r.stateA.handBehind && Math.abs(r.stateA.thumbBack - Rr.SHOOTER * (1.6 + 1.6 * a.power)) < 1e-9 // knuckled down behind the shooter, thumb cocked to the power
      && r.stateB.out === b.out && r.stateB.left === 13 - b.out && r.stateB.shots === 1 && r.redrew && r.settled && r.idleDraws === 0 && r.freed;
    check('Ringer miniature: draws real pixels (dirt, chalk ring, 14 glass marbles), poses from the one state (13 in the ring with a hand knuckled down behind the shooter, then ' + b.out + ' knocked out after a shot), a remount by key moves the live one, it settles with no redraws, under reduced motion too, and unmounting frees it',
      b.out >= 1 && ok(c.moving) && ok(c.still) && !c.errors.length, JSON.stringify(c));
  }
  // ---- Ringer end to end: "play marbles" stands the ring in the void, Flick rolls it from the card's own state until it stops
  if (want("3d: ringer end to end")) {
    const F = await fresh();
    await F.ask('play marbles', 600);
    const up = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'ringer'); return c && c.ready && c.draws > 0 ? c.key : false; }), 30000);
    const before = up && await F.p.evaluate((k) => window.__voidMini.state(k), up);
    if (up) { await F.p.evaluate(() => { const p = document.querySelector('.ringer-power'); p.value = '100'; p.dispatchEvent(new Event('input', { bubbles: true })); }); await F.p.click('.ringer-flick'); }
    const rolling = up && await until(() => F.p.evaluate((k) => { const s = window.__voidMini.state(k); return s && s.rolling ? s : false; }, up), 5000);
    const after = up && await until(() => F.p.evaluate((k) => { const s = window.__voidMini.state(k); return s && s.shots === 1 && !s.rolling ? s : false; }, up), 20000);
    const status = await F.p.evaluate(() => (document.querySelector('.ringer-status') || {}).textContent || '');
    check('Ringer: "play marbles" stands the ring in the void (14 marbles, 13 to knock out); Flick rolls it from the card\'s state until everything stops (the hand lifts away while it rolls and comes back to aim), and the card says how the shot went',
      !!up && before && before.marbles === 14 && before.left === 13 && before.hand && !!rolling && !rolling.hand && !!after && after.hand && after.out >= 1 && /knocked out · 1 shot/.test(status) && F.errors.length === 0,
      JSON.stringify({ up, before, rolling: rolling && { hand: rolling.hand }, after, status, errors: F.errors.slice(0, 3) }));
    await F.ctx.close();
  }
  // ---- the growth tree (frontier #3) through the same contract: a 5-entry ledger, then a 6th entry grows in as a new tip
  if (want("3d: the growth tree")) {
    const day = (d, i, kind) => ({ at: '2026-10-0' + d + 'T1' + i + ':00:00Z', by: 'claude', kind, what: 'entry ' + i });
    const five = [day(1, 0, 'grow'), day(2, 1, 'build'), day(3, 2, 'fix'), day(4, 3, 'idea'), day(5, 4, 'grow')];
    const c = await miniContract(fresh, { kind: 'growthtree', a: { entries: five }, b: { entries: five.concat([day(6, 5, 'finding')]) }, settledWhen: 'growing' });
    const ok = (r, still) => r.drawn && r.colours > 40 && r.same && r.stateA && r.stateA.branches === 5 && r.stateA.newest === 4 && r.stateB.branches === 6 && r.stateB.newest === 5
      && r.redrew && r.settled && r.idleDraws === 0 && r.freed && (still ? r.stateRight.growing === false : true);
    check('growth tree miniature: draws real pixels, one branch per ledger entry (5 -> 6, the new one the newest tip), a remount by key moves the live one, the new branch grows in and shows on the canvas, it settles with no redraws while idle, under reduced motion the branch is simply there, and unmounting frees it',
      ok(c.moving, false) && ok(c.still, true) && c.moving.stateRight.growing === true && !c.errors.length, JSON.stringify(c));
  }
  // ---- the 3D tower (owner, 2026-10-25: "some things are missing, like a 3d tower") through the same contract: 25 floors, 20 surpassed, then 21
  if (want("3d: the tower")) {
    const floors = (beaten) => [...Array.from({ length: beaten }, (_, i) => ({ id: 'b' + i, site: 'site' + i + '.example', state: 'beaten', n: 11, m: 11, page: '/p/' })),
      { id: 'cur', site: 'now.example', state: 'current', n: 4, m: 11 }, ...Array.from({ length: 24 - beaten }, (_, i) => ({ id: 'a' + i, site: 'ahead' + i + '.example', state: 'ahead', n: 0, m: 9 }))];
    const c = await miniContract(fresh, { kind: 'tower', a: { floors: floors(20) }, b: { floors: floors(21) }, settledWhen: 'rising' });
    const ok = (r) => r.drawn && r.colours > 30 && r.same && r.stateA && r.stateA.floors === 25 && r.stateA.labelled === 13 && r.stateA.current === 20 && r.stateA.cut === 8 && r.stateA.drawn === 24
      && r.stateB.current === 21 && r.stateB.cut === 9 && r.stateB.labelled === 13 && r.redrew && r.settled && r.freed;
    check('3D tower miniature: draws real pixels from 25 floors (20 surpassed, the current one, the next 3 of the queue as outlines), names the last 12 surpassed plus the current one and counts 8 cut below, a remount by key moves the live one, a 21st conquest shows on the canvas, it turns while idle but holds still under reduced motion (no redraws), and unmounting frees it',
      ok(c.moving) && ok(c.still) && c.moving.stateA.turning === true && c.still.stateA.turning === false && c.still.idleDraws === 0 && !c.errors.length, JSON.stringify(c));
  }
  // ---- "growth": the card brings its tree (two-part summons), and touching the trunk reads the oldest entry under it
  if (want("3d: \"growth\"")) {
    const F = await fresh();
    // what Verse asked for, by the entry that built it (GET /api/reflect follow.asked): here every entry has one naming its own time
    const ledgerAts = JSON.parse(fs.readFileSync(path.join(root, 'void.growth.json'), 'utf8')).map((e) => e.at);
    // hold the answer until after the branch is read: the card has to fill in what Verse asked for when it lands late, not only when
    // it happened to arrive before the touch (the race that made this check flake on main)
    let releaseReflect;
    const held = new Promise((resolve) => { releaseReflect = resolve; });
    await F.ctx.route(/\/api\/reflect(?:\?|$)/, async (rt) => { await held; return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [], asks: [], follow: { total: 1, built: 1, recent: [], asked: ledgerAts.map((at) => ({ ask: 'the ask built at ' + at, at, times: 2 })) } }) }); });
    await F.ask('growth');
    // the tree draws while it is on screen, and the card has grown long (friction, the better score, the probes above it): scroll it into view as a visitor would while waiting, or it never draws and this waits for nothing
    const drawn = await until(() => F.p.evaluate(() => { const cv = document.querySelector('.vpage .growth-tree canvas'); if (cv) cv.scrollIntoView({ block: 'center' }); const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'growthtree'); return c && c.draws > 0 && c.ready ? c : false; }), 60000);
    // the card scrolls, and a longer friction line above the tree (#686) can leave the trunk below its first screen: bring the
    // tree into view first, as a visitor scrolls to it, so the tap lands on the tree and not on the ask box under the card
    if (drawn) { await F.p.evaluate(() => { const c = document.querySelector('.vpage .growth-tree canvas'); if (c) c.scrollIntoView({ block: 'center' }); }); await F.p.waitForTimeout(300); }
    const at = drawn && await F.p.evaluate(async () => {
      const T = await import('/skills/growth-tree.js'); const list = await (await fetch('/void.growth.json')).json(); const t = T.layout(list);
      const b0 = t.branches[0], along = (f) => b0.start.map((v, i) => v + b0.dir[i] * b0.length * f);
      return { pts: [0.5, 0.15, 0.85, 0.3, 0.7].map((f) => window.__voidMini.project('growth-tree', along(f))), pt: window.__voidMini.project('growth-tree', T.midpoint(b0)), oldest: list[t.branches[0].index].what.slice(0, 40), trunk: t.branches[0].index, n: t.branches.length, inCard: !!document.querySelector('.vpage .growth-tree canvas'), state: window.__voidMini.state('growth-tree') };
    });
    // the trunk is one thing to touch: with hundreds of branches, leaves of its neighbours cover some of its length, so try along it until it takes the tap
    if (at && at.pt) for (const pt of [at.pt, ...(at.pts || [])]) { if (!pt) continue; await F.p.mouse.click(pt.x, pt.y); await F.p.waitForTimeout(250); if (await F.p.evaluate((i) => { const s = window.__voidMini.state('growth-tree'); return s && s.selected === i; }, at.trunk)) break; }
    const read = at && await until(() => F.p.evaluate((w) => { const s = document.querySelector('.vpage .growth-picked'); return s && s.textContent.includes(w) ? s.textContent.slice(0, 80) : false; }, at.oldest), 8000);
    const trunkAt = at && ledgerAts[at.trunk];
    // a bloom for a day's new skill (void:grew) must not take the branch the reader already touched
    const stayed = at && await F.p.evaluate(() => { const card = document.querySelector('.vpage');
      card.dispatchEvent(new CustomEvent('void:grew', { bubbles: true, detail: { kind: 'bloom' } }));
      const s = document.querySelector('.vpage .growth-picked'), t = window.__voidMini && window.__voidMini.state('growth-tree');
      return { selected: t ? t.selected : null, text: s ? s.textContent : '' }; });
    // the reflect answer was held back and lands only now: the readout fills in the ask without another touch
    if (releaseReflect) releaseReflect();
    const cause = at && await until(() => F.p.evaluate((w) => { const c = document.querySelector('.vpage .growth-picked .growth-cause'); return c && c.textContent.includes(w) ? c.textContent : false; }, 'the ask built at ' + trunkAt), 8000);
    check('"growth": touching a branch says what Verse asked for that it built (asked by Verse: "link the growth card branches to the growth inbox"), matched by the entry that built it',
      cause === 'Verse asked for this: “the ask built at ' + trunkAt + '” (2 times)' && !!stayed && stayed.selected === at.trunk && stayed.text.includes(at.oldest), JSON.stringify({ cause, trunkAt, stayed }));
    const sel = await until(() => F.p.evaluate(() => { const s = window.__voidMini && window.__voidMini.state('growth-tree'); return s && s.selected != null ? s : false; }), 8000);
    check('"growth": the ledger card brings its 3D tree inside the card with a branch for every entry, and touching the trunk reads the oldest entry under the tree and lights that branch',
      !!drawn && at.inCard && at.state.branches === at.n && !!read && sel && sel.selected === at.trunk && !F.errors.length, JSON.stringify({ drawn: !!drawn, at, read, sel, e: F.errors }));
    // the time slider: at the first date the tree is one branch, at today all of them (plus the faint shoots not grown yet)
    const slide = async (v) => { await F.p.evaluate((v) => { const r = document.querySelector('.vpage .growth-when input'); r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); }, v);
      return until(() => F.p.evaluate((v) => { const s = window.__voidMini.state('growth-tree'); return s && !s.growing && (v === 0 ? s.branches === 1 : s.until === null) ? { s, day: document.querySelector('.vpage .growth-day').textContent } : false; }, v), 15000); };
    const first = await slide(0), last = await slide(9999);
    // the will has an open want (the suite's /api/will says one), so today there is at least one bud, and the commits are new leaves
    const buds = await until(() => F.p.evaluate(() => { const s = window.__voidMini.state('growth-tree'); return s && s.buds >= 1 && s.commitLeaves > 0 ? s : false; }), 15000);
    check('"growth": the time slider under the tree goes back to the first change (one branch, the readout names that day and 1 change) and forward to today (every branch, the shoots not grown yet among them, one of them the claim being built, at least one bud for the will\'s open want, the last commits as new leaves)',
      !!first && first.s.branches === 1 && first.s.ghosts === 0 && /2026-09-25 · 1 change\b/.test(first.day) && !!last && last.s.branches === at.n && last.s.ghosts > 0 && new RegExp('today, .* · ' + at.n + ' changes').test(last.day) && !F.errors.length && !!buds,
      JSON.stringify({ first, last, buds, e: F.errors }));
    await F.ctx.close();
  }
  // ---- "what can you do now that you couldn't last week?": the tree stands as it was a week ago, then this week's tips grow in
  if (want("3d: \"what can you do now that you couldn't last week?\"")) {
    const F = await fresh();
    // the week-ago tree stands for about a second; polling from here can miss it, because each evaluate waits behind a
    // software-WebGL frame that takes about as long, so the page records the first week-ago pose itself, frame by frame
    await F.p.evaluate(() => { window.__weekAgo = null; const look = () => { const s = window.__voidMini && window.__voidMini.state('growth-tree'); if (s && s.until && !window.__weekAgo) window.__weekAgo = s; if (!window.__weekAgo) requestAnimationFrame(look); }; requestAnimationFrame(look); });
    await F.ask("what can you do now that you couldn't last week?");
    const seen = { weekAgo: null, today: null };
    // the tree grows while it is on screen and the card above it has grown long: keep it in view while waiting
    await until(async () => { const s = await F.p.evaluate(() => { const cv = document.querySelector('.vpage .growth-tree canvas'); if (cv) cv.scrollIntoView({ block: 'center' }); return window.__voidMini && window.__voidMini.state('growth-tree'); }); if (s && s.until === null && !s.growing) seen.today = s; return seen.today; }, 60000);
    seen.weekAgo = await F.p.evaluate(() => window.__weekAgo);
    const day = await F.p.evaluate(() => { const d = document.querySelector('.vpage .growth-day'); return d && d.textContent; });
    const n = await F.p.evaluate(async () => (await import('/skills/growth-tree.js')).layout(await (await fetch('/void.growth.json')).json()).branches.length);
    check('"what can you do now that you couldn\'t last week?": the card\'s tree first stands as it was a week ago (fewer branches), then grows to today with this week\'s tips, the readout ending on today',
      !!seen.weekAgo && !!seen.today && seen.weekAgo.branches < seen.today.branches && seen.today.branches === n && /^today, /.test(day || '') && !F.errors.length, JSON.stringify({ seen, day, n, e: F.errors }));
    await F.ctx.close();
  }
  // ---- Ringer drag to flick: press the shooter on the 3D ring, pull it straight back and let go: one shot, aimed opposite the pull
  if (want("3d: ringer drag to flick")) {
    const Rr = await import(pathToFileURL(path.join(root, 'skills', 'ringer-rules.js')).href);
    const F = await fresh();
    await F.ask('play marbles', 600);
    const key = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'ringer'); return c && c.ready && c.draws > 0 ? c.key : false; }), 30000);
    const z0 = Rr.RING + Rr.SHOOTER; // a new game's shooter sits at the edge, ring centre (0, 0); the ground's y is the state's -y
    const at = key && await F.p.evaluate(([k, a, b]) => ({ from: window.__voidMini.project(k, a), to: window.__voidMini.project(k, b) }), [key, [0, Rr.SHOOTER, z0], [0, 0, z0 + Rr.PULL_MAX * 0.8]]);
    let mid = null;
    if (at && at.from && at.to) {
      await F.p.mouse.move(at.from.x, at.from.y); await F.p.mouse.down();
      for (let i = 1; i <= 6; i++) await F.p.mouse.move(at.from.x + (at.to.x - at.from.x) * i / 6, at.from.y + (at.to.y - at.from.y) * i / 6);
      mid = await F.p.evaluate((k) => window.__voidMini.state(k), key);
      await F.p.mouse.up();
    }
    const after = key && await until(() => F.p.evaluate((k) => { const s = window.__voidMini.state(k); return s && s.shots === 1 && !s.rolling ? s : false; }, key), 20000);
    check('Ringer: on the 3D ring, pressing the shooter and pulling it straight back aims at the middle with the pull as power (orbit held while pulling), a chalk arc fills with the power, the aim line reaches where the shot would stop and the ghost of the shot shows the marble it would hit; letting go flicks it, one shot',
      !!key && !!mid && mid.pulling && Math.abs(mid.angle - Math.PI / 2) < 0.2 && mid.power > 0.5 && mid.shots === 0 && !!after && after.shots === 1 && !after.pulling && F.errors.length === 0
        // while pulling: the chalk arc shows the power and the aim line is drawn to where the shot would stop (ringer-rules.js reach)
        && mid.arc && Math.abs(mid.arcSweep - mid.power) < 1e-3 && Math.abs(mid.aimLength - mid.reach) < 1e-6 && !after.arc
        // the ghost of the shot shows while pulling, with the marble on the cross it would hit, and the camera is held
        && !!mid.ghost && mid.ghost.hits >= 1 && mid.held && !mid.cameraFree && after.cameraFree,
      JSON.stringify({ key, at, mid, after, errors: F.errors.slice(0, 3) }));
    await F.ctx.close();
  }
  // ---- Ringer aim over orbit: a press inside the chalk ring aims and holds the camera (a drag keeps aiming, no spin); a drag
  // on the dirt outside the ring still looks around
  if (want("3d: ringer aim over orbit")) {
    const Rr = await import(pathToFileURL(path.join(root, 'skills', 'ringer-rules.js')).href);
    const F = await fresh();
    await F.ask('play marbles', 600);
    const key = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'ringer'); return c && c.ready && c.draws > 0 ? c.key : false; }), 30000);
    // where the camera is (the miniature's own camera, not page pixels: the card tilts and lifts toward the pointer, which
    // moves the canvas on the page while the camera stays put)
    const proj = (p) => F.p.evaluate(([k, q]) => window.__voidMini.project(k, q), [key, p]);
    const view = () => F.p.evaluate((k) => { const c = window.__voidMini.state(k).camera; return { x: c[0], y: c[1], z: c[2] }; }, key);
    const drag = async (a, b) => { await F.p.mouse.move(a.x, a.y); await F.p.mouse.down(); for (let i = 1; i <= 8; i++) await F.p.mouse.move(a.x + (b.x - a.x) * i / 8, a.y + (b.y - a.y) * i / 8); };
    let r = null;
    if (key) {
      const cam = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      const m0 = await view(), a = await proj([Rr.RING * 0.5, 0, 0]), b = await proj([-Rr.RING * 0.5, 0, -Rr.RING * 0.3]);
      await drag(a, b);
      const mid = await F.p.evaluate((k) => window.__voidMini.state(k), key), m1 = await view();
      await F.p.mouse.up(); await F.p.waitForTimeout(300);
      const end = await F.p.evaluate((k) => window.__voidMini.state(k), key), m2 = await view();
      // the dirt band outside the ring, on the far side from the shooter: a drag there orbits
      const o = await proj([-Rr.RING * 0.2, 0, -(Rr.RING + 0.06)]);
      await drag(o, { x: o.x + 120, y: o.y }); await F.p.mouse.up(); await F.p.waitForTimeout(500);
      const m3 = await view();
      const want = Math.atan2(Rr.RING * 0.3 - -(Rr.RING + Rr.SHOOTER), -Rr.RING * 0.5), d = (x) => Math.abs(Math.atan2(Math.sin(x - want), Math.cos(x - want)));
      r = { m0, m1, m2, m3, mid, end, still: cam(m2, m0) < 1e-6 && cam(m1, m0) < 1e-6, aimed: d(end.angle) < 0.05, orbited: cam(m3, m2) > 1e-3 };
    }
    check('Ringer: on the 3D ring, a drag inside the chalk ring aims where it ends and the camera holds still (aiming wins over orbiting, no shot, no pull); a drag on the dirt outside the ring still looks around',
      !!r && r.still && r.aimed && r.end.shots === 0 && !r.mid.pulling && r.orbited && F.errors.length === 0, JSON.stringify({ key, r, errors: F.errors.slice(0, 3) }));
    await F.ctx.close();
  }
  // ---- Ringer by touch (real touch events through Chromium's touch emulation; tools/touch-webkit.mjs runs the same in WebKit)
  if (want("3d: ringer by touch")) await ringerTouch({ check, fresh, touchInput: chromiumTouch });
  // ---- the timer's hourglass: mounts beside the timer, sand follows remaining time, a fresh run turns the glass over
  if (want("3d: the timer's hourglass")) {
    const F = await fresh();
    await F.ask('set a timer for 1 minute');
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'timer'); return c && c.draws > 0 && c.ready ? c : false; }), 30000);
    const r = await F.p.evaluate(async () => {
      const g = await import('/skills/mini/timer.js'); const now = 1e6;
      const el = document.querySelector('.thing.timer'), beside = el && el.querySelector('.void-mini[data-kind="timer"] canvas');
      return { beside: !!beside, half: g.leftFraction({ duration: 60000, remaining: 60000, running: true, startedAt: now - 30000 }, now), paused: g.leftFraction({ duration: 60000, remaining: 15000, running: false }, now),
        done: g.leftFraction({ duration: 60000, remaining: 1000, running: true, startedAt: now - 5000 }, now), none: g.leftFraction({ duration: 0, remaining: 5 }, now) };
    });
    // run it nearly out, then start a fresh minute: the glass turns over (several redraws in a row)
    const key = drawn && drawn.key;
    await F.p.evaluate(async (k) => { const m = await import('/skills/scene3d.js'); const host = document.querySelector('.thing.timer'); await m.mountMiniature(host, 'timer', { duration: 60000, remaining: 1000, running: false, startedAt: 0 }, { key: k, place: 'beside', width: 120, height: 160 }); }, key);
    await F.p.waitForTimeout(400);
    const before = await F.p.evaluate(() => window.__voidMini.list().find((x) => x.kind === 'timer').draws);
    await F.p.evaluate(async (k) => { const m = await import('/skills/scene3d.js'); const host = document.querySelector('.thing.timer'); await m.mountMiniature(host, 'timer', { duration: 60000, remaining: 60000, running: true, startedAt: Date.now() }, { key: k, place: 'beside', width: 120, height: 160 }); }, key);
    const turned = await until(() => F.p.evaluate((b) => window.__voidMini.list().find((x) => x.kind === 'timer').draws > b + 2, before), 15000);
    check('3D timer: "set a timer for 1 minute" puts a 3D hourglass beside the timer; leftFraction follows remaining and startedAt (half, paused, done, no duration); a fresh run turns the glass over',
      !!drawn && r.beside && Math.abs(r.half - 0.5) < 1e-9 && r.paused === 0.25 && r.done === 0 && r.none === 0 && turned && !F.errors.length, JSON.stringify({ drawn, r, turned, e: F.errors }));
    await F.ctx.close();
  }
  // ---- a shader compile that never settles (a lost context, a starved GPU process: the go and counter checks failed on loaded
  // runners with no draw at all, 2026-10-12/13) must not keep a miniature blank: past the bound it draws anyway
  if (want("3d: a compile that never settles")) {
    const F = await fresh();
    await F.p.evaluate(async () => { const m = await import('/skills/scene3d.js'); const E = await m.engine(); E.renderer.compileAsync = () => new Promise(() => {}); });
    await F.ask('make a counter');
    const drawn = await until(() => F.p.evaluate(() => { const c = window.__voidMini && window.__voidMini.list().find((x) => x.kind === 'counter'); return c && c.draws > 0 ? c : false; }), 20000);
    check('3d: a compile that never settles still draws: with compileAsync hung, "make a counter" draws its tally counter within the bound',
      !!drawn && !F.errors.length, JSON.stringify({ drawn, l: await F.p.evaluate(() => window.__voidMini && window.__voidMini.list()), e: F.errors }));
    await F.ctx.close();
  }
  // ---- the counter's tally counter: mounts beside it, shows the value on four strips, and its plunger counts one up
  if (want("3d: the counter's tally counter")) {
    const F = await fresh();
    await F.ask('make a counter');
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'counter'); return c && c.draws > 0 && c.ready ? c : false; }), 30000);
    const r = await F.p.evaluate(async () => { const g = await import('/skills/mini/counter.js'); return { a: g.wheelDigits(1234).join(''), b: g.wheelDigits(7).join(''), c: g.wheelDigits(-12).join(''), d: g.wheelDigits(123456).join('') }; });
    // tap the plunger in the 3D view (the button sits 0.0765 m up in the miniature's scene)
    const pt = drawn && await F.p.evaluate((k) => window.__voidMini.project(k, [0, 0.0765, 0]), drawn.key);
    if (pt) { await F.p.mouse.click(pt.x, pt.y); }
    const value = await until(async () => { const v = (await F.state()).find((x) => x.kind === 'counter'); return v && v.value === 1 ? v : false; }, pt ? 5000 : 1000);
    check('3D counter: "make a counter" puts a chrome tally counter beside it; wheelDigits pads to four (1234, 0007, 0012, 3456); tapping its plunger counts one up on the card',
      !!drawn && r.a === '1234' && r.b === '0007' && r.c === '0012' && r.d === '3456' && !!value && value.value === 1 && !F.errors.length, JSON.stringify({ drawn, r, pt, value, e: F.errors }));
    await F.ctx.close();
  }

  // ---- Examine dims and blurs the stage around the examined thing, never the thing itself (owner, 2026-10-17: the examined miniature sat in the blur)
  if (want("3d: examine keeps the examined miniature sharp")) {
    const F = await fresh();
    await F.ask('make a counter');
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'counter'); return c && c.draws > 0 && c.ready ? c : false; }), 30000);
    const r = drawn && await F.p.evaluate(async (k) => {
      const w0 = document.querySelector('.void-mini'), before = w0.getBoundingClientRect(), parent = w0.parentNode;
      window.__voidMini.inspect(k, true); await new Promise((r) => setTimeout(r, 700));
      const w = document.querySelector('.void-mini.inspecting'); const filters = []; const big = w.getBoundingClientRect();
      const sized = { grew: big.width > before.width * 1.5 && big.height > before.height * 1.5, wide: big.width > innerWidth * 0.6 };
      for (let n = w; n && n !== document.documentElement; n = n.parentElement) { const f = getComputedStyle(n).filter; if (/blur|brightness/.test(f)) filters.push(n.tagName + '#' + n.id + ':' + f); }
      window.__voidMini.inspect(k, false); await new Promise((r) => setTimeout(r, 400));
      const back = document.querySelector('.void-mini'), after = back.getBoundingClientRect();
      return { on: true, found: !!w, filters, sized, restored: back.parentNode === parent && Math.abs(after.width - before.width) < 2 && !back.classList.contains('enlarged') };
    }, drawn.key);
    check('3D examine: with Examine on, a small miniature comes up large (over 60% of the screen wide) with no blur or dim filter on it or its ancestors, and goes back to its card at its old size on exit', !!r && r.on && r.found && r.filters.length === 0 && r.sized.grew && r.sized.wide && r.restored && !F.errors.length, JSON.stringify({ r, e: F.errors }));
    await F.ctx.close();
  }

  // ---- card miniatures: the clock keeps the asked zone's time, the weather diorama shows the forecast
  // ---- closed cases, and 3D on a phone (owner, 2026-10-15: the clocks looked like "hollow rings" from behind; "on my phone the
  // 3d was still choppy and laggy"): every case back is as wide as its case and sits on its rear edge; on a touch screen a card
  // holding a miniature draws no filter shadow, a drag draws at a lower resolution and sharpens after, and motion nobody steers
  // draws at most about 30 times a second (the clock's sweep 8)
  if (want("3d: closed cases and a phone")) {
    const F = await fresh({ phone: true });
    const r = await F.p.evaluate(async () => {
      const m = await import('/skills/scene3d.js');
      const card = document.createElement('div'); card.className = 'thing'; card.style.cssText = 'position:fixed;left:10px;top:10px;width:300px;height:200px;z-index:9';
      document.body.appendChild(card);
      const c = await m.mountMiniature(card, 'clock', { clocks: [{ tz: 'Asia/Tokyo', label: 'Tokyo' }, { tz: 'Europe/London', label: 'London' }] }, { key: 'pclock' });
      const box2 = document.createElement('div'); box2.style.cssText = 'position:fixed;left:10px;top:300px;width:200px;height:200px'; document.body.appendChild(box2);
      const sw = await m.mountMiniature(box2, 'stopwatch', {}, { key: 'psw' });
      const closed = (h) => { const out = []; h.ctx.root.traverse((o) => { if (o.name === 'case') { const back = o.parent.getObjectByName('caseback'); const cp = o.geometry.parameters, bp = back && back.geometry.parameters;
        out.push(!!bp && Math.abs(bp.radius - cp.radiusTop) < 1e-9 && Math.abs(bp.thetaLength - Math.PI / 2) < 1e-9 && Math.abs((o.position.z - cp.height / 2) - back.position.z) < 1e-6); } }); return out; };
      await new Promise((res) => { const w = () => (c.draws > 0 ? res() : setTimeout(w, 100)); w(); });
      const filter = getComputedStyle(card).filter, sharp = c.canvas.width;
      c.controls.dispatchEvent({ type: 'start' }); const dragging = c.canvas.width; c.controls.dispatchEvent({ type: 'end' }); const after = c.canvas.width;
      const d0 = c.draws; await new Promise((res) => setTimeout(res, 2000)); const perSec = (c.draws - d0) / 2;
      return { phone: m.isPhone(), clock: closed(c), stopwatch: closed(sw), filter, sharp, dragging, after, css: c.cssW, perSec, regress: m.REGRESS_DPR, frameMs: m.PHONE_FRAME_MS };
    });
    check('3d: closed cases and a phone: the clock and stopwatch backs are as wide as their cases and sit on their rear edge; on a touch screen a card with a miniature draws no filter shadow, a drag draws at 1x and sharpens after, and the clock redraws at most 8 times a second',
      r.phone && r.clock.length === 2 && r.clock.every(Boolean) && r.stopwatch.length === 1 && r.stopwatch.every(Boolean) && r.filter === 'none'
      && r.dragging === Math.round(r.css * r.regress) && r.after === r.sharp && r.sharp > r.dragging && r.perSec > 0 && r.perSec <= 9 && r.frameMs >= 30 && !F.errors.length,
      JSON.stringify({ ...r, e: F.errors }));
    await F.ctx.close();
  }
  if (want("3d: card miniatures")) {
    const F = await fresh();
    const r = await F.p.evaluate(async () => {
      const m = await import('/skills/scene3d.js'); const host = (id) => { const d = document.createElement('div'); d.id = id; d.style.cssText = 'position:fixed;left:20px;top:20px;width:360px;height:220px;z-index:9'; document.body.appendChild(d); return d; };
      const c = await m.mountMiniature(host('mc'), 'clock', { clocks: [{ tz: 'Asia/Tokyo', label: 'Tokyo' }, { tz: 'America/New_York', label: 'New York' }] }, { key: 'tclock' });
      const fixed = Date.UTC(2026, 0, 15, 6, 30, 0); // 15:30 in Tokyo, 01:30 in New York
      const c2 = await m.mountMiniature(host('mc2'), 'clock', { clocks: [{ tz: 'Asia/Tokyo', label: 'Tokyo' }], at: fixed }, { key: 'tclock2' });
      const now = new Date(), tok = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now);
      const hh = +tok.find((x) => x.type === 'hour').value, mm = +tok.find((x) => x.type === 'minute').value;
      const st = c.inst.state(), st2 = c2.inst.state(); const T = Math.PI * 2, near = (a, b, tol) => { const d = Math.abs(((a - b) % T + T + T / 2) % T - T / 2); return d < tol; };
      const w = await m.mountMiniature(host('mw'), 'weather', { code: 63, temp: 12, isDay: true, wind: 20 }, { key: 'twx' });
      const rain = w.inst.state(); w.update({ code: 73, temp: -4, isDay: false }); const snow = w.inst.state(); w.update({ code: 0, temp: 30, isDay: true }); const sun = w.inst.state(); w.update({ code: 45, temp: 8, isDay: true }); const fog = w.inst.state();
      return { live: near(st[0].minute, (mm / 60) * T, 0.12) && near(st[0].hour, ((hh % 12 + mm / 60) / 12) * T, 0.05), twoZones: Math.abs(st[0].hour - st[1].hour) > 0.1,
        fixed: near(st2[0].hour, (3.5 / 12) * T, 0.01) && near(st2[0].minute, Math.PI, 0.01) && near(st2[0].second, 0, 0.01), rain, snow, sun, fog };
    });
    const drawn = await until(() => F.p.evaluate(() => window.__voidMini.list().filter((x) => x.draws > 0).length >= 3), 60000);
    check('miniatures: the brass clock\u2019s hands show the real time in each asked zone (two zones differ), and a fixed moment ("3:30pm Tokyo") stops them exactly there',
      r.live && r.twoZones && r.fixed && !!drawn && !F.errors.length, JSON.stringify({ live: r.live, two: r.twoZones, fixed: r.fixed, drawn, e: F.errors }));
    check('miniatures: the weather diorama rains under grey clouds, snows at night with lit windows, shows the sun on a clear day with a taller thermometer column, and fogs over in fog',
      r.rain.rain && !r.rain.sun && r.rain.clouds >= 2 && r.snow.snow && r.snow.windows > 1 && !r.snow.rain && r.sun.sun && !r.sun.rain && r.sun.clouds === 0 && r.sun.column > r.snow.column && r.fog.fog,
      JSON.stringify({ rain: r.rain, snow: r.snow, sun: r.sun, fog: r.fog }));
    await F.ask('weather in Lisbon', 600);
    const wx = await until(() => F.p.evaluate(() => { const l = window.__voidMini.list().find((x) => x.kind === 'weather' && x.key.startsWith('weather:')); return l && l.draws > 0 && !!document.querySelector('.vpage.on .vmini canvas'); }), 60000);
    check('miniatures: "weather in Lisbon" puts the live diorama at the top of the weather card', !!wx && !F.errors.length, JSON.stringify({ wx, e: F.errors }));
    await F.ctx.close();
  }

  // ---- card miniatures, batch 2: the stopwatch runs with its card, the calculator types the sum
  if (want("3d: card miniatures, batch 2")) {
    const F = await fresh();
    const r = await F.p.evaluate(async () => {
      const m = await import('/skills/scene3d.js'); const host = (id) => { const d = document.createElement('div'); d.id = id; d.style.cssText = 'position:fixed;left:20px;top:20px;width:300px;height:240px;z-index:9'; document.body.appendChild(d); return d; };
      const now = Date.now(), T = Math.PI * 2;
      let presses = 0; const sw = await m.mountMiniature(host('ms'), 'stopwatch', { read: () => ({ ms: 90500, running: false }), press: () => presses++ }, { key: 'tsw' });
      const s = sw.inst.state();
      const calc = await import('/skills/mini/calculator.js');
      const cm = await m.mountMiniature(host('mc'), 'calculator', { expression: '12*7', result: '84', typed: true }, { key: 'tcalc' });
      const typing = cm.inst.state();
      return { sw: { second: Math.abs(s.second - (30.5 / 60) * T) < 0.02, minute: Math.abs(s.minute - (1.5083 / 30) * T) < 0.02 }, typing,
        keys: calc.keysFor('15% of 240').join(''), keys2: calc.keysFor('(3 + 4) * 2 / 7 - 1').join('') };
    });
    const typed = await until(() => F.p.evaluate(() => { const s = window.__voidMini.state('tcalc'); return s && !s.pending && s.display === '84' ? s : false; }), 30000);
    check('miniatures: the stopwatch\u2019s sweep hand and 30-minute register read 1:30.5; the calculator presses 1, 2, \u00d7, 7, = and then shows 84 ("15% of 240" types 15%\u00d7240)',
      r.sw.second && r.sw.minute && r.typing.pending > 0 && r.typing.keysInside === true && !!typed && r.keys === '15%\u00d7240' && r.keys2 === '3+4\u00d72\u00f77\u22121' && !F.errors.length, JSON.stringify({ sw: r.sw, typing: r.typing, typed, keys: r.keys, keys2: r.keys2, e: F.errors }));
    // the keys work by hand (owner, 2026-10-25: "the buttons are pressing but nothing is showing up"): 7 + 5 = 12, × 3 = 36, C, 9 % = 0.09, 5 ± = -5, . 5 = 0.5, 8 ÷ 0 = Error
    const hand = await F.p.evaluate(async () => { const m = await import('/skills/scene3d.js'); const cm = await m.mountMiniature(document.getElementById('mc'), 'calculator', {}, { key: 'tcalc2' }); const P = (...ks) => { for (const k of ks) cm.inst.press(k); return cm.inst.state().display; };
      return [P('7', '+', '5', '='), P('×', '3', '='), P('C'), P('9', '%'), P('C', '5', '±'), P('C', '.', '5'), P('C', '8', '÷', '0', '=')]; }).catch((e) => String(e));
    check('miniatures: tapped keys work the calculator by hand (7 + 5 = 12, × 3 = 36, C 0, 9 % 0.09, 5 ± -5, . 5 0.5, 8 ÷ 0 Error)', Array.isArray(hand) && hand.join(' ') === '12 36 0 0.09 -5 0.5 Error', JSON.stringify(hand));
    // the five models (owner, 2026-10-25: "a cycle of all the existing calculators too for 3d"): each mounts from data.model, reports it, and 7 + 5 = is 12 on every one
    const models = await F.p.evaluate(async () => { const m = await import('/skills/scene3d.js'); const out = [];
      for (const id of ['SL-200', 'FX-900', 'DT-12', 'RP-11', 'GX-84']) { const h = await m.mountMiniature(document.getElementById('mc'), 'calculator', { model: id }, { key: 'tcalc:' + id }); for (const k of ['7', '+', '5', '=']) h.inst.press(k); const s = h.inst.state(); out.push(s.model + ':' + s.display + (s.keysInside ? '' : ':hangs')); m.unmountMiniature('tcalc:' + id); }
      return out; }).catch((e) => String(e));
    check('miniatures: the five Verse calculator models each mount from data.model, report it in state(), keep every key on the case, and work 7 + 5 = 12', Array.isArray(models) && models.join(' ') === 'SL-200:12 FX-900:12 DT-12:12 RP-11:12 GX-84:12', JSON.stringify(models));
    await F.ask('make a calculator', 600);
    const card = await until(() => F.p.evaluate(() => { const l = window.__voidMini.list().find((x) => x.kind === 'calculator' && x.key.startsWith('calculator:calc')); return l && l.draws > 0 && !!document.querySelector('.calc-card .void-mini canvas') ? window.__voidMini.state(l.key) : false; }), 60000);
    await F.ask('calculate 12*7', 600);
    const page = await until(() => F.p.evaluate(() => { const l = window.__voidMini.list().find((x) => x.kind === 'calculator' && x.key.startsWith('calculator:page')); const s = l && window.__voidMini.state(l.key); return l && l.draws > 0 && !!document.querySelector('.vpage.on .vmini canvas') && s && s.display === '84' && !s.pending ? s : false; }), 60000);
    const cc = card && page ? { card, page } : false;
    await F.ask('start a stopwatch', 600);
    const sw = await until(() => F.p.evaluate(() => { const l = window.__voidMini.list().find((x) => x.kind === 'stopwatch' && /^stopwatch:\d/.test(x.key)); const s = l && window.__voidMini.state(l.key); return l && l.draws > 0 && !!document.querySelector('.vpage.on .vmini canvas') && s && s.ms > 300 ? s : false; }), 60000);
    check('miniatures: "make a calculator" puts a pocket calculator on its card, "calculate 12*7" types it on a calculator\u2019s keys to 84 on the answer card, "start a stopwatch" runs a 3D stopwatch on its card',
      !!cc && !!sw && !F.errors.length, JSON.stringify({ cc, sw, e: F.errors }));
    await F.p.reload(); await F.p.waitForTimeout(700); // render() runs on load before stageApi exists: the cards must still mount
    const back = await until(() => F.p.evaluate(() => !!document.querySelector('.calc-card .void-mini canvas') && document.querySelectorAll('.thing').length >= 1), 60000);
    check('miniatures: after a reload the calculator comes back with its 3D miniature (render() runs on load before stageApi exists)', !!back && !F.errors.length, JSON.stringify({ back, e: F.errors }));
    await F.ctx.close();
  }

  // ---- card miniatures: the notepad shows the note in handwriting and rewrites as you type
  if (want("3d: card miniatures 2")) {
    const F = await fresh();
    const r = await F.p.evaluate(async () => {
      const m = await import('/skills/scene3d.js'); const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:20px;top:20px;width:300px;height:220px;z-index:9'; document.body.appendChild(d);
      const np = await m.mountMiniature(d, 'notepad', { title: 'Call', text: 'call mom about sunday dinner and pick up milk, eggs and basil on the way home' }, { key: 'tnp' });
      const a = np.inst.state(); np.update({ title: 'Call', text: 'short' }); const b = np.inst.state(); return { a, b };
    });
    await F.ask('make a notepad', 600);
    const pad = await until(() => F.p.evaluate(() => { const l = window.__voidMini.list().find((x) => x.kind === 'notepad' && x.key.startsWith('notepad:note')); return l && l.draws > 0 && !!document.querySelector('.notepad .void-mini canvas') ? l.key : false; }), 60000);
    let typed = false;
    if (pad) { await F.p.fill('.notepad-textarea', 'buy flowers for the party and call the florist tomorrow morning'); typed = await until(() => F.p.evaluate((k) => { const s = window.__voidMini.state(k); return s && s.lines >= 1 && /flowers/.test(s.text) ? s : false; }, pad), 20000); }
    check('miniatures: the legal pad writes the note across its ruled lines and rewrites when it changes; "make a notepad" puts it on the notepad card and typing in the card rewrites the pad',
      r.a.lines >= 2 && r.b.lines === 1 && !!pad && !!typed && !F.errors.length, JSON.stringify({ ...r, pad, typed, e: F.errors }));
    await F.ctx.close();
  }

  // ---- card miniatures: the glass piggy bank fills toward a savings goal
  if (want("3d: card miniatures 3")) {
    const F = await fresh();
    const r = await F.p.evaluate(async () => {
      const m = await import('/skills/scene3d.js'); const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:20px;top:20px;width:320px;height:220px;z-index:9'; document.body.appendChild(d);
      const h = await m.mountMiniature(d, 'piggybank', { fill: 0.5, gold: 0.25 }, { key: 'tpig' });
      const half = h.inst.state(); h.update({ fill: 1, gold: 0 }); await new Promise((res) => setTimeout(res, 50)); return { half };
    });
    const full = await until(() => F.p.evaluate(() => { const s = window.__voidMini.state('tpig'); return s && s.level === 1 && s.coins === s.total && s.gold === 0 ? s : false; }), 20000);
    await F.ask('how long to save 50000 if i save 500 a month', 700);
    const goal = await until(() => F.p.evaluate(() => { const l = window.__voidMini.list().find((x) => x.kind === 'piggybank' && x.key.startsWith('piggybank:')); const s = l && window.__voidMini.state(l.key); return l && l.draws > 0 && !!document.querySelector('.vpage.on .vmini canvas') && s && s.level === 1 ? s : false; }), 60000);
    check('miniatures: the glass piggy bank holds half its coins at half (a quarter of them gold growth), fills to the top at the goal, and "how long to save 50000 if i save 500 a month" fills one on the answer',
      Math.abs(r.half.coins / r.half.total - 0.5) < 0.01 && Math.abs(r.half.gold / r.half.coins - 0.25) < 0.02 && !!full && !!goal && !F.errors.length, JSON.stringify({ half: r.half, full, goal, e: F.errors }));
    await F.ctx.close();
  }

  // ---- card miniatures: the heart beats at the card's rate beside an ECG monitor
  if (want("3d: card miniatures 4")) {
    const F = await fresh();
    const lastHeart = () => F.p.evaluate(() => { const ls = window.__voidMini.list().filter((x) => x.kind === 'heart' && x.draws > 0); const l = ls[ls.length - 1]; return l && !!document.querySelector('.vpage.on .vmini canvas') ? { key: l.key, ...window.__voidMini.state(l.key) } : false; });
    await F.ask('is a resting heart rate of 55 good', 700);
    const rest = await until(async () => { const s = await lastHeart(); return s && s.bpm === 55 ? s : false; }, 60000);
    const beating = rest && await F.p.evaluate((k) => { const a = window.__voidMini.state(k).phase; return new Promise((res) => setTimeout(() => res(window.__voidMini.state(k).phase !== a), 500)); }, rest.key);
    await F.ask('heart rate zones for a 40 year old', 700);
    // the page's big number is the target band "a-b bpm": the heart beats at its middle
    const zones = await until(async () => { const s = await lastHeart(); if (!s || s.key === rest.key) return false; const m = (await F.page()).match(/(\d+)\s*[\u2013-]\s*(\d+)\s*bpm/); return m && s.bpm === Math.round((+m[1] + +m[2]) / 2) ? { ...s, band: m[0] } : false; }, 60000);
    // the one heart: the monitor's QRS spike comes just before the ventricles' squeeze peaks, on the same clock, and a beat lasts 60 / bpm
    const sync = await F.p.evaluate(async () => { const h = await import('/skills/mini/heart.js'); let qrs = 0, best = -9, peak = 0, top = -1;
      for (let i = 0; i < 1000; i++) { const t = i / 1000, e = h.ecgAt(t, 60), b = h.beatPhase(t, 60); if (e > best) { best = e; qrs = t; } if (b > top) { top = b; peak = t; } }
      return { qrs, peak, ok: qrs < peak && peak - qrs < 0.25 && Math.abs(h.beatPhase(0.3, 72) - h.beatPhase(0.3 + 60 / 72, 72)) < 1e-9 && h.atriaPhase(0.03, 60) > 0 }; });
    check('miniatures: "is a resting heart rate of 55 good" beats the 3D heart at 55 bpm and it keeps beating; "heart rate zones for a 40 year old" beats a new one at the middle of the target band on the card; the ECG spike leads the squeeze on one clock',
      !!rest && !!beating && !!zones && sync.ok && !F.errors.length, JSON.stringify({ rest, beating, zones, sync, e: F.errors }));
    await F.ctx.close();
  }

  if (want("3d: the board games' rules")) await runRulesChecks(check);
  // ---- game panel fits (owner, 2026-10-18): the "How to play" steps were cut off after step 3 under the ask bar, and the chess panel
  // opened on top of a list card. Every step is visible or scrolls into view, the panel never meets the ask bar, and opening a game
  // moves the cards it would cover aside (or tucks them in the tray), never over them; closing it puts them back where they were.
  if (want("3d: game panel fits")) {
    const panelFacts = (F) => F.p.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; };
      const hit = (a, b) => a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5;
      const card = document.querySelector('#stage > .side-card'), h = card && card.querySelector('.howto');
      if (!card || !h || h.hidden) return { panel: false };
      const bars = ['row', 'dock'].map((id) => document.getElementById(id)).filter(Boolean).map(box);
      const steps = [...h.querySelectorAll('li')].map((li) => {
        li.scrollIntoView({ block: 'nearest' }); const c = box(card), l = box(li);
        return { seen: l.y >= c.y - 1 && l.b <= c.b + 1 && l.x >= c.x - 1 && l.r <= c.r + 1 && !bars.some((b) => hit(l, b)), text: li.textContent.slice(0, 30) };
      });
      card.scrollTop = 0;
      const c = box(card);
      return { panel: true, steps, n: steps.length, allSeen: steps.every((s) => s.seen), barHit: bars.some((b) => hit(c, b)), padBottom: parseFloat(getComputedStyle(card).paddingBottom), scrolls: card.scrollHeight > card.clientHeight + 1, card: c, bars };
    });
    const out = [];
    for (const [label, size, phone, game] of [['desktop 1280x800', { width: 1280, height: 800 }, false, 'play chess'], ['short 1280x560', { width: 1280, height: 560 }, false, 'play chess'], ['phone 390x800', { width: 390, height: 800 }, true, 'play go']]) {
      const F = phone ? await fresh({ phone: true }) : await fresh();
      await F.p.setViewportSize(size);
      await F.ask(game, 600);
      // wait until the panel has settled above the ask bar. A whisper lifts the dock as the game opens; the page fits the panel in that same turn.
      const f = await until(async () => { const x = await panelFacts(F); return x.panel && x.n >= 4 && x.allSeen && !x.barHit && x.padBottom >= 12 ? x : false; }, 30000) || await panelFacts(F);
      out.push({ label, ok: f.panel && f.n >= 4 && f.allSeen && !f.barHit && f.padBottom >= 12 && !F.errors.length, f: { ...f, e: F.errors } });
      await F.ctx.close();
    }
    check('game panel fits: at 1280x800, 1280x560 and a 390x800 phone every "How to play" step is fully visible or scrolls into view inside the panel, the panel has bottom padding and never meets the ask bar',
      out.length === 3 && out.every((o) => o.ok), JSON.stringify(out.filter((o) => !o.ok)).slice(0, 1500));
    // the pile-up: a list on the stage, then a game; nothing overlaps, nothing is lost, and closing the game brings the list back
    const res = [];
    for (const [label, phone] of [['desktop 1280x800', false], ['phone 390x800', true]]) {
      const F = phone ? await fresh({ phone: true }) : await fresh();
      await F.p.setViewportSize(phone ? { width: 390, height: 800 } : { width: 1280, height: 800 });
      await F.ask('make a list', 700); await F.ask('add milk', 600); await F.ask('add eggs', 600);
      const before = (await F.state()).find((t) => t.kind === 'list');
      await F.ask('play chess', 600);
      const boxes = () => F.p.evaluate(() => {
        const vis = (e) => !!(e && e.offsetWidth && getComputedStyle(e).display !== 'none');
        const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; };
        const hit = (a, b) => a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5;
        const list = document.querySelector('#stage > .thing.list-card'), chess = [...document.querySelectorAll('#stage > .thing[data-id]')].find((e) => e.dataset.id.startsWith('chess_'));
        const side = document.querySelector('#stage > .side-card'), row = document.getElementById('row');
        const named = [['list', list], ['board', chess], ['panel', side], ['bar', row]].filter(([, e]) => vis(e)).map(([n, e]) => [n, box(e)]);
        const pairs = []; for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) if (hit(named[i][1], named[j][1])) pairs.push(named[i][0] + '/' + named[j][0]);
        return { chess: !!chess, listShown: vis(list), tucked: !!document.querySelector('#stage-tray button[data-tuck]'), pairs };
      });
      // the 3D board lands and its panel arrives a beat later: wait for the stage to settle with nothing on top of anything
      const open = await until(async () => { const b = await boxes(); return b.chess && !b.pairs.length && (b.listShown || b.tucked) ? b : false; }, 30000) || await boxes();
      const kept = (await F.state()).find((t) => t.kind === 'list');
      let chipBack = null;
      if (open.tucked) { await F.p.click('#stage-tray button[data-tuck]'); await F.p.waitForTimeout(300); chipBack = (await boxes()).listShown; }
      await F.ask('forget this', 700);
      const back = await until(async () => { const st = await F.state(); const l = st.find((t) => t.kind === 'list'); return !st.some((t) => t.kind === 'chess') && l && !l.tucked && !l.prior && l.x === before.x && l.y === before.y ? l : false; }, 8000);
      const shown = await F.p.evaluate(() => { const l = document.querySelector('#stage > .thing.list-card'); return !!(l && l.offsetWidth && getComputedStyle(l).display !== 'none') && !document.querySelector('#stage-tray button'); });
      res.push({ label, ok: !!before && open.chess && !open.pairs.length && (open.listShown || open.tucked) && !!kept && (chipBack === null || chipBack) && !!back && shown && !F.errors.length,
        f: { before: before && { x: before.x, y: before.y }, open, kept: !!kept, chipBack, back: back && { x: back.x, y: back.y }, shown, after: (await F.state()).map((t) => ({ k: t.kind, x: t.x, y: t.y, prior: t.prior, tucked: t.tucked, restored: t.restored })), e: F.errors } });
      await F.ctx.close();
    }
    check('game panel fits: chess opened with a list on the stage leaves no overlapping boxes among the list, the board, its panel and the ask bar (the list moves aside or waits in the tray, one tap brings it back), at 1280x800 and on a phone; closing the game puts the list back exactly where it was',
      res.length === 2 && res.every((o) => o.ok), JSON.stringify(res).slice(0, 2000));
  }
  // ---- chess and checkers: routing, the real 3D board takes taps, Verse replies, and a flat board where WebGL can't run
  if (want("3d: chess and checkers")) {
    const F = await fresh();
    await F.ask('play chess', 600); await F.ask('chess', 600);
    const cards = await F.p.$$eval('.chess-card', (d) => d.length);
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'chess'); return l && l.ready && l.draws > 0 ? l : false; }), 90000);
    // tap where a visitor would: the pawn's head (the king in front hides e2's square), then the empty e4 square
    const sq = async (name, lift) => F.p.evaluate(([n, y]) => { const k = window.__voidMini.keys().find((x) => x.startsWith('chess:')); const f = 'abcdefgh'.indexOf(n[0]), r = +n[1] - 1;
      return window.__voidMini.project(k, [(3.5 - f) * 0.0579, 0.0174 + y, (r - 3.5) * 0.0579]); }, [name, lift]);
    const tap = async (name, lift = 0) => { const pt = await sq(name, lift); await F.p.mouse.click(pt.x, pt.y); await F.p.waitForTimeout(250); };
    // every line the card's status shows while Verse answers (asked by Verse: say what it is weighing while it thinks)
    await F.p.evaluate(() => { const seen = window.__chessLines = []; const note = () => { for (const e of document.querySelectorAll('.chess-status')) if (seen[seen.length - 1] !== e.textContent) seen.push(e.textContent); }; new MutationObserver(note).observe(document.body, { subtree: true, childList: true, characterData: true }); note(); window.__chessPoll = setInterval(note, 60); }); // observer + 60ms poll: a fast search can slip past one or the other on a loaded runner
    if (ready) { await tap('e2', 0.04); await tap('e4'); }
    const moved = await until(async () => { const st = await F.state(); const c = st.find((t) => t.kind === 'chess'); return c && c.state.s.board[28] === 'P' ? c : false; }, 20000);
    // the line while Verse thinks is read as it happens: not only after the reply lands (a fast search's line can come and go within one mutation batch on a slow runner, and the reply took over 40 s once on CI)
    const weighingLive = until(() => F.p.evaluate(() => (window.__chessLines || []).find((t) => /^Verse is thinking… \d+ moves? deep · [\d,]+ positions · leaning \S+$/.test(t)) || false), 40000);
    const replied = await until(async () => { const st = await F.state(); const c = st.find((t) => t.kind === 'chess'); return c && c.state.moves.length === 2 && c.state.s.turn === 'w' ? c.state.moves : false; }, 60000);
    await until(() => F.p.evaluate(() => { const l = window.__chessLines || []; return /Your move/.test(l[l.length - 1] || ''); }), 10000); // the line under the board follows the state a beat later, longer on a slow runner
    const lines = await F.p.evaluate(() => window.__chessLines || []);
    const weighing = (await weighingLive) || lines.find((t) => /^Verse is thinking… \d+ moves? deep · [\d,]+ positions · leaning \S+$/.test(t)) || null;
    check('chess: while Verse thinks, the line under the board says how deep it has looked, how many positions and the move it leans to (asked by Verse), then "Your move"',
      !!replied && !!weighing && /Your move/.test(lines[lines.length - 1] || ''), JSON.stringify({ weighing, lines: lines.slice(-8) }));
    const pix = await F.p.evaluate(() => { const c = document.querySelector('.chess-card canvas'), g = c && c.getContext('2d'); if (!g) return 0; const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return n / (d.length / 16); });
    const shot = await F.p.evaluate(() => [...document.querySelectorAll('.void-mini')].map((m) => m.dataset.kind));
    check('chess: the 3D wooden set draws on the card, tapping e2 then e4 on the canvas plays 1. e4, and Verse answers with a legal move',
      !!ready && !!moved && !!replied && pix > 0.2 && shot.includes('chess') && !F.errors.length, JSON.stringify({ ready, moved: !!moved, replied, pix, shot, e: F.errors }));
    await F.ask('play checkers', 600);
    const ck = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'checkers'); return l && l.ready && l.draws > 0 ? l : false; }), 90000);
    let jumped = false;
    if (ck) {
      const tapC = async (n) => { const pt = await F.p.evaluate((n) => { const k = window.__voidMini.keys().find((x) => x.startsWith('checkers:')); const f = 'abcdefgh'.indexOf(n[0]), r = +n[1] - 1; return window.__voidMini.project(k, [(3.5 - f) * 0.0579, 0.0174, (r - 3.5) * 0.0579]); }, n); await F.p.mouse.click(pt.x, pt.y); await F.p.waitForTimeout(250); };
      await tapC('c3'); await tapC('d4');
      jumped = await until(async () => { const st = await F.state(); const c = st.find((t) => t.kind === 'checkers'); return c && c.state.s.board[27] === 'd' && c.state.moves >= 2 && c.state.s.turn === 'd' ? true : false; }, 30000);
    }
    check('checkers: "play checkers" lays turned wooden men on the same board; tapping c3 then d4 moves your man and Verse replies', !!ck && !!jumped && !F.errors.length, JSON.stringify({ ck, jumped, e: F.errors }));
    // two boards on a 1280-wide stage don't both fit with their cards: the one pushed aside shrinks instead of half-covering the
    // new one, and a tap on it brings it back (the other then shrinks in its place)
    const boards = () => F.p.evaluate(() => {
      const box = (n) => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; };
      const of = (kind) => { const el = [...document.querySelectorAll('#stage > .thing[data-id]')].find((e) => e.dataset.id.startsWith(kind + '_')); if (!el) return null;
        const side = document.querySelector('#stage > .side-card[data-of="' + el.dataset.id + '"]'); return { small: el.classList.contains('shrunk'), w: Math.round(el.getBoundingClientRect().width), parts: [box(el)].concat(side ? [box(side)] : []) }; };
      const c = of('chess'), k = of('checkers'), hit = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
      return { stageW: document.getElementById('stage').clientWidth, chess: c, checkers: k, overlap: !!(c && k) && c.parts.some((a) => k.parts.some((b) => hit(a, b))) }; });
    const shrunk = await until(async () => { const s = await boards(); return s.chess && s.chess.small && s.checkers && !s.checkers.small ? s : false; }, 8000) || await boards();
    const smallAt = await F.p.evaluate(() => { const e = [...document.querySelectorAll('#stage > .thing.shrunk')].find((x) => x.dataset.id.startsWith('chess_')); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (smallAt) await F.p.mouse.click(smallAt.x, smallAt.y);
    const back = await until(async () => { const s = await boards(); return s.chess && !s.chess.small && s.checkers && s.checkers.small ? s : false; }, 8000) || await boards();
    check('two boards on a 1280 stage: chess then checkers, the chess board moves aside shrunk (its card with it) and neither overlaps; a tap on the small chess board brings it back to full size and checkers shrinks instead',
      shrunk.stageW === 1280 && !!shrunk.chess && shrunk.chess.small && !shrunk.checkers.small && !shrunk.overlap && !!smallAt && back.chess && !back.chess.small && back.chess.w >= 500 && back.checkers.small && !back.overlap && !F.errors.length,
      JSON.stringify({ shrunk, back, e: F.errors }));
    // keyboard only: the small board is a button in the tab order, "Restore Checkers"; Enter swaps the boards, focus follows to
    // the one that just shrank ("Restore Chess"), and Space swaps them back, with each swap read out
    const focused = () => F.p.evaluate(() => { const a = document.activeElement; return a ? { id: (a.dataset && a.dataset.id) || '', role: a.getAttribute('role'), label: a.getAttribute('aria-label') || '', small: a.classList.contains('shrunk') } : null; });
    await F.p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    let reached = null;
    for (let i = 0; i < 80 && !reached; i++) { await F.p.keyboard.press('Tab'); const f = await focused(); if (f && f.small && f.id.startsWith('checkers_')) reached = f; }
    if (reached) await F.p.keyboard.press('Enter');
    const afterEnter = await until(async () => { const s = await boards(); const f = await focused(); return s.checkers && !s.checkers.small && s.chess && s.chess.small && f && f.small && f.id.startsWith('chess_') ? { s, f } : false; }, 8000) || { s: await boards(), f: await focused() };
    const said1 = await F.p.evaluate(() => document.getElementById('sr-say').textContent);
    if (afterEnter.f && afterEnter.f.small) await F.p.keyboard.press(' ');
    const afterSpace = await until(async () => { const s = await boards(); return s.chess && !s.chess.small && s.checkers && s.checkers.small ? s : false; }, 8000) || await boards();
    const plain = await F.p.evaluate(() => { const e = [...document.querySelectorAll('#stage > .thing[data-id]')].find((x) => x.dataset.id.startsWith('chess_')); return e ? { role: e.getAttribute('role'), label: e.getAttribute('aria-label') } : null; });
    check('keyboard only: the small board is a button in the tab order labelled "Restore Checkers"; Enter brings it back and focus moves to the chess board that just shrank ("Restore Chess"), Space swaps them back, each swap is read out, and a full-size board is no longer a restore button',
      !!reached && reached.role === 'button' && reached.label === 'Restore Checkers' && afterEnter.f && afterEnter.f.label === 'Restore Chess' && !afterEnter.s.overlap
      && /Checkers is back to full size; Chess is small now/.test(said1) && afterSpace.chess && !afterSpace.chess.small && afterSpace.checkers.small && !afterSpace.overlap
      && plain && plain.role !== 'button' && !/^Restore/.test(plain.label || '') && !F.errors.length,
      JSON.stringify({ reached, afterEnter: afterEnter.f, said1, afterSpace: { chess: afterSpace.chess && afterSpace.chess.small, checkers: afterSpace.checkers && afterSpace.checkers.small }, plain, e: F.errors }));
    // questions about chess are still questions (they open a page, which would cover the boards, so they come last)
    await F.ask('who invented chess', 400); await F.ask('chess rules', 400); await F.ask('checkers rules', 400);
    const after = await F.p.evaluate(() => ({ chess: document.querySelectorAll('.chess-card').length, checkers: document.querySelectorAll('.checkers-card').length }));
    check('chess: "play chess" and "chess" summon one board (asked twice, still one); "who invented chess", "chess rules" and "checkers rules" add no board', cards === 1 && after.chess === 1 && after.checkers === 1, JSON.stringify({ cards, after }));
    await F.ctx.close();
  }
  // ---- Go: the 3D goban stands in the void with its card separate; a tap places a stone and changes no count
  if (want("3d: go")) {
    const F = await fresh();
    await F.ask('play go', 600);
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'go'); return l && l.ready && l.draws > 0 ? l : false; }), 90000);
    const tapGo = async (col, row) => { const pt = await F.p.evaluate(([c, r]) => { const k = window.__voidMini.keys().find((x) => x.startsWith('go:')); return window.__voidMini.project(k, [(4 - c) * 0.0237, 0.034, (4 - r) * 0.0237]); }, [col, row]); await F.p.mouse.click(pt.x, pt.y); await F.p.waitForTimeout(300); };
    // when the board never draws, say why (it failed once on a loaded runner with only "ready: false"): the miniature as the
    // host sees it (visible, ready, draws) and where its board sits against the window
    const why = ready ? null : await F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'go'); const w = document.querySelector('.go-board-wrap'), r = w && w.getBoundingClientRect();
      return { mini: l || null, minis: window.__voidMini ? window.__voidMini.list().map((m) => m.kind) : null, wrap: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null, win: [innerWidth, innerHeight], hidden: document.hidden }; });
    if (ready) { await tapGo(4, 4); await tapGo(2, 6); }
    const g = await until(async () => { const st = await F.state(); const t = st.find((x) => x.kind === 'go'); return t && t.state.moveCount === 2 ? t.state : false; }, 15000);
    const layout = await F.p.evaluate(() => { const b = document.querySelector('.go-board-wrap'), c = document.querySelector('.side-card'); return { sep: !!b && !!c && !b.contains(c) && !c.contains(b), status: c ? c.innerText : '' }; });
    await F.p.click('.go-count'); const counted = await F.p.$eval('.go-countout', (e) => e.innerText).catch(() => '');
    check('go: "play go" stands a 3D goban in the void with its card separate; tapping E5 then C3 places Black then White, no capture count moves, no winner; Count position gives an estimate only when asked',
      !!ready && !!g && g.board[40] === 1 && g.board[56] === 2 && g.captured[1] === 0 && g.captured[2] === 0 && layout.sep && /Black to play/.test(layout.status)
        && /not a result/.test(counted) && !/wins/.test(counted) && !F.errors.length, JSON.stringify({ ready, why, g: g && { b: g.board.filter(Boolean).length, c: g.captured }, layout, counted, e: F.errors }));
    await F.ctx.close();
  }
  // ---- every flat game stands in 3D in the void (skills/lift3d.js): its 2D board hides, the card is separate, a 3D tap plays
  if (want("3d: every flat game stands in 3d in the void")) {
    const F = await fresh();
    const lifted = {};
    for (const [ask, kind] of [['play tic tac toe', 'tictactoe'], ['play othello', 'othello'], ['play mancala', 'mancala'], ['play aggravation', 'aggravation'], ['play connect 4', 'connect4']]) {
      await F.ask('close', 200); await F.ask(ask, 600);
      const ready = await until(() => F.p.evaluate((k) => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === k); return l && l.ready && l.draws > 0; }, kind), 90000);
      lifted[kind] = ready && await F.p.evaluate((k) => { const c = document.querySelector('.' + k + '-side'), b = document.querySelector('.free-board .' + k + '-view'); return !!c && !!b && c.closest('.side-card') === c; }, kind);
      if (kind === 'tictactoe' && ready) { // tap the centre square on the carved board: X lands there and Verse answers
        const pt = await F.p.evaluate(() => { const k = window.__voidMini.keys().find((x) => x.startsWith('tictactoe:')); return window.__voidMini.project(k, [0, 0.026, 0]); });
        await F.p.mouse.click(pt.x, pt.y);
        lifted.played = await until(async () => { const t = (await F.state()).find((x) => x.kind === 'tictactoe'); return t && t.state.board[4] === 'X' && t.state.board.filter(Boolean).length === 2; }, 15000);
      }
    }
    check('lift3d: tic-tac-toe, Othello, mancala, Aggravation and Connect Four each stand a 3D board in the void with their card separate; tapping the carved tic-tac-toe board\'s centre plays X there and Verse answers',
      lifted.tictactoe && lifted.othello && lifted.mancala && lifted.aggravation && lifted.connect4 && !!lifted.played && !F.errors.length, JSON.stringify({ lifted, e: F.errors }));
    await F.ctx.close();
  }
  // ---- one side card per board: a move made while the 3D board is still loading still ends with exactly one side card, and it
  // carries the move. (Written while chasing verify on c8268d7, where the phone check below read an empty log and "Earlier
  // moves (-1)"; this path did not reproduce that, so the phone check now also reports every card and log it can see.)
  if (want("3d: one side card per lifted board, even after a move while 3d loads")) {
    const F = await fresh();
    await F.ask('play connect 4', 300);
    await F.p.evaluate(() => { const c = document.querySelector('.c4-col'); if (c) c.click(); }); // before the 3D board is up
    const key = await until(() => F.p.evaluate(() => { const m = window.__voidMini && window.__voidMini.list().find((x) => x.kind === 'connect4' && x.ready && x.draws > 0); return m && m.key; }), 90000);
    await F.p.waitForTimeout(1500);
    const sides = await F.p.evaluate(() => [...document.querySelectorAll('.connect4-side')].map((c) => ({ log: (c.querySelector('.c4-latest') || {}).textContent || '' })));
    check('one side card per lifted board: a move made while the 3D board loads leaves exactly one side card on the stage, and it carries the move, not the empty first state',
      !!key && sides.length === 1 && /because|You|Verse/.test(sides[0].log) && !F.errors.length, JSON.stringify({ key, sides, e: F.errors }));
    await F.ctx.close();
  }
  // ---- Four in a Row on a phone (owner, 2026-10-11 polish): the frame fits a 390 px screen, the card sits below it and never
  // on it, stops above the ask bar, the winning four light up while the rest dim, and the log leads with the latest reason
  if (want("3d: four in a row on a phone")) {
    const F = await fresh();
    await F.p.setViewportSize({ width: 390, height: 844 });
    await F.ask('play connect 4', 600);
    const key = await until(() => F.p.evaluate(() => { const m = window.__voidMini && window.__voidMini.list().find((x) => x.kind === 'connect4' && x.ready && x.draws > 0); return m && m.key; }), 90000);
    // you keep dropping in column 1; Verse finds its four. The game sets the pace, not a move count: under CI load Verse's search
    // for a forced win outran a fixed 30 x 800 ms budget (verify 60e2e47, 24a139a, ad536f3, e464d0f: "won": false with the log
    // already saying "found a forced win"), so this waits for each turn and gives the whole game 90 s
    let turn = 0; const COLS = [0, 2, 4, 6]; // you drop in the far columns and never build a four yourself (stacking one column let you win on the fourth drop when Verse had not blocked it: "You dropped in column 1" as the last line, no reason)
    for (const end = Date.now() + 90000; key && Date.now() < end;) {
      const st = await F.p.$eval('.c4-status', (e) => e.textContent).catch(() => '');
      if (/win|draw/i.test(st)) break;
      if (/Your move/.test(st)) {
        // a full column ignores the tap and the game would wait for you for good (the other way this check went red: Verse had not
        // found its four before column 1 filled): the next tap is in another column anyway
        const d0 = await F.p.evaluate((k) => window.__voidMini.state(k).discs, key);
        await F.p.evaluate((c) => document.querySelectorAll('.c4-col')[c].click(), COLS[turn % COLS.length]);
        await until(() => F.p.evaluate(([k, n]) => window.__voidMini.state(k).discs > n, [key, d0]), 2500);
        turn++; // one column over each move, a full one just skips
        await F.p.waitForTimeout(300);
      } else await F.p.waitForTimeout(250);
    }
    const won = key && await until(() => F.p.evaluate((k) => { const s = window.__voidMini.state(k); return s && s.win === 4 && s.lit === 4 ? s : null; }, key), 20000);
    // when the 3D board never drew, say so and why: the loop above never runs then, and the card's empty log ("Earlier moves (-1)")
    // read as "no move in 90 s" (verify on 0f1dc25d: the board was not up after 90 s on a loaded shard; it passed on its rerun alone)
    const why = key ? null : await F.p.evaluate(() => { let s = null; try { s = { off: sessionStorage.getItem('void.3d.off'), crash: sessionStorage.getItem('void.3d.crash') }; } catch (_) {}
      return { minis: window.__voidMini ? window.__voidMini.list() : null, wraps: [...document.querySelectorAll('.connect4-view .void-mini')].map((w) => w.dataset.rendered + (w.isConnected ? '' : ' (off the page)')), flat: !!document.querySelector('.lift3d-off'), ...s }; }).catch((e) => String(e));
    const lay = await F.p.evaluate(() => { const r = (s) => { const e = document.querySelector(s); return e && e.getBoundingClientRect(); };
      const v = r('.connect4-view'), c = r('.connect4-side'), a = r('#input'), latest = document.querySelector('.c4-latest'), sum = document.querySelector('.c4-earlier summary');
      return { fits: !!v && v.right <= innerWidth && v.left >= 0, apart: !!v && !!c && (c.top >= v.bottom || c.left >= v.right), above: !!c && !!a && c.bottom <= a.top + 1,
        latest: latest && latest.textContent, earlier: sum && sum.textContent,
        // what was on the page, so a failure says which card it read (verify on c8268d7 read an empty log, "Earlier moves (-1)")
        sides: document.querySelectorAll('.connect4-side').length, logs: [...document.querySelectorAll('.c4-latest')].map((e) => e.textContent.slice(0, 60)) };
    });
    check('Four in a Row on a phone: the 3D frame fits a 390 px screen, the card sits off the board and stops above the ask bar, the winning four are lit while the others dim, and the log leads with the latest reason (earlier moves folded)',
      !!won && won.dim === won.discs - 4 && lay.fits && lay.apart && lay.above && /because/.test(lay.latest || '') && /^Earlier moves \(\d+\)$/.test(lay.earlier || '') && !F.errors.length,
      JSON.stringify({ won, why, lay, e: F.errors }));
    await F.ctx.close();
  }
  // ---- the Book of Verse is read as a full-screen tome now (owner, 2026-10-16: the graphic style of a Skyrim book, not a card with a
  // menu): tools/test_void.mjs "the book:" covers it. The desk-sized WebGL hardcover (skills/mini/book.js, lib/book-face.js) is on
  // the salvage shelf (docs/SALVAGE.md); its leaf geometry and page painter still have their own unit tests (tools/book-face.test.mjs).
  // ---- the Magic 8 Ball is a ball in the void: asking again shakes the same ball for a new answer
  if (want("3d: the magic 8 ball is a ball in the void")) {
    const F = await fresh();
    await F.ask('magic 8 ball', 600);
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'eightball'); return l && l.ready && l.draws > 0; }), 90000);
    const first = (await F.state()).filter((t) => t.kind === 'eightball');
    await F.ask('ask the magic 8 ball will it rain', 600);
    const again = (await F.state()).filter((t) => t.kind === 'eightball');
    const { ANSWERS } = await import(new URL('../void-live-deploy/skills/eightball.js', import.meta.url).href);
    check('eightball: "magic 8 ball" spawns one 3D Magic 8 Ball in the void with one of the 20 classic answers; asking again shakes the same ball (one ball, a new shake), and each answer is kept in the ball\'s history with its question',
      !!ready && first.length === 1 && ANSWERS.includes(first[0].answer) && again.length === 1 && again[0].n === 1 && ANSWERS.includes(again[0].answer)
        && again[0].history.length === 2 && again[0].history[1].q === 'will it rain' && again[0].history[1].how === 'asked' && again[0].history[0].q === null && !F.errors.length,
      JSON.stringify({ ready, first, again, e: F.errors }));
    await F.ctx.close();
  }
  // ---- Monopoly: the property board stands in the void, the card beside it; a roll walks your pawn, buying waits for you
  if (want("3d: monopoly")) {
    const F = await fresh();
    await F.ask('play monopoly', 600);
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'monopoly'); return l && l.ready && l.draws > 0; }), 90000);
    const sep = await F.p.evaluate(() => !!document.querySelector('.free-board .monopoly-view') && !!document.querySelector('.side-card.monopoly-side'));
    // a first game opens How to play on the card: a player reads it and presses "Got it, let's play", then Roll
    if (await F.p.$('.monopoly-side .howto:not([hidden]) .howto-go')) await F.p.click('.monopoly-side .howto-go');
    if (ready) await F.p.click('.mono-roll');
    const moved = await until(async () => { const t = (await F.state()).find((x) => x.kind === 'monopoly'); return t && t.state.moves >= 1 ? t.state : false; }, 10000);
    const owned = moved && Object.keys(moved.owner).filter((i) => moved.owner[i] === 0).length;
    check('monopoly: "play monopoly" stands the property board in 3D in the void with its card separate; Roll moves your pawn and buys nothing for you',
      // a roll of 2 or 7 from Go can draw "Advance to Go" (Community Chest, Chance) and end back on 0: the log says so
      !!ready && sep && !!moved && (moved.players[0].pos > 0 || moved.log.some((l) => /Advance to Go/.test(l.text))) && owned === 0 && !F.errors.length, JSON.stringify({ ready, sep, pos: moved && moved.players[0].pos, phase: moved && moved.phase, owned, e: F.errors }));
    await F.ctx.close();
  }
  // ---- Battleship: the folding case in the void; a tap on the upright board fires; Verse's fleet never reaches the page
  if (want("3d: battleship")) {
    const F = await fresh();
    await F.ask('play battleship', 600);
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'battleship'); return l && l.ready && l.draws > 0; }), 90000);
    const hidden = await F.p.evaluate(() => { const st = Object.values(JSON.parse(localStorage.getItem('a2m.void.state.v1') || '{}')).find((t) => t.kind === 'battleship'); const voidCells = st.state.fleet.void.flatMap((s) => s.cells);
      const lit = [...document.querySelectorAll('.bs-target button')].filter((b) => b.querySelector('i') || b.style.background !== 'rgb(29, 106, 147)').length; return { voidCells: voidCells.length, lit }; });
    if (ready) { const pt = await F.p.evaluate(() => { const k = window.__voidMini.keys().find((x) => x.startsWith('battleship:')); return window.__voidMini.project(k, [0.0964, 0.2372, 0.1268]); }); await F.p.mouse.click(pt.x, pt.y); }
    const fired = await until(async () => { const t = (await F.state()).find((x) => x.kind === 'battleship'); return t && t.state.shots.you[0] ? t.state : false; }, 10000);
    check('battleship: "play battleship" stands the folding case in the void with its card separate; before any shot nothing of Verse\'s fleet shows; tapping A1 on the upright board fires there',
      !!ready && hidden.voidCells === 17 && hidden.lit === 0 && !!fired && !F.errors.length, JSON.stringify({ ready, hidden, fired: !!fired, e: F.errors }));
    await F.ctx.close();
  }
  // ---- Poker: the felt table in the void; your cards show, Verse's stay face down until a showdown
  if (want("3d: poker")) {
    const F = await fresh();
    await F.ask('play poker', 600);
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'poker'); return l && l.ready && l.draws > 0; }), 90000);
    // only once the table is ready (as the rack below): a table still loading after 90 s fails this check with what it shows,
    // instead of a null state ending the whole run (verify on 6d2585f: "Cannot read properties of null (reading 'cards')")
    const shown = await F.p.evaluate(() => { const s = window.__voidMini.state(window.__voidMini.keys().find((k) => k.startsWith('poker:'))); return { cards: s ? s.cards : null, faces: [...document.querySelectorAll('.pk-table .pk-card')].map((c) => c.textContent) }; });
    check('poker: "play poker" stands the card table in the void with its card separate; your two cards show, Verse\'s two stay face down',
      !!ready && shown.cards === 4 && shown.faces.filter(Boolean).length === 2 && shown.faces.length === 4 && !F.errors.length, JSON.stringify({ ready, shown, e: F.errors }));
    await F.ctx.close();
  }
  // ---- Fireworks (co-op): Verse's cards face you, yours face Verse; tapping one of Verse's cards offers a hint
  if (want("3d: fireworks")) {
    const F = await fresh();
    await F.ask('play fireworks', 600);
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'fireworks'); return l && l.ready && l.draws > 0; }), 90000);
    const faces = await F.p.evaluate(() => ({ void: [...document.querySelectorAll('.fw-void .fw-card')].map((b) => b.textContent), you: [...document.querySelectorAll('.fw-you .fw-card')].map((b) => b.textContent) }));
    await F.p.evaluate(() => document.querySelector('.fw-void .fw-card').click());
    const offer = await until(() => F.p.evaluate(() => !!document.querySelector('.fw-hint-color') && !!document.querySelector('.fw-hint-rank')), 3000);
    check('fireworks: "play fireworks" stands the co-op table in the void with its card separate; you can read Verse\'s cards but not yours; picking one of Verse\'s offers a hint',
      !!ready && faces.void.every((t) => /^[1-5]$/.test(t)) && faces.you.every((t) => t === '?') && !!offer && !F.errors.length, JSON.stringify({ ready, faces, offer, e: F.errors }));
    await F.ctx.close();
  }
  // ---- the game rack: "games" stands a 3D shelf of the seven board games in the void; picking one puts the rack away and opens it
  if (want("3d: the game rack")) {
    const F = await fresh();
    await F.ask('what games do you have', 600); // the hint line itself is checked in test_void.mjs ("the games hint names every game"), where no 3D frame holds the page
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'rack'); return l && l.ready && l.draws > 0 ? l : false; }), 90000);
    const boxes = ready ? await F.p.evaluate(() => window.__voidMini.state(window.__voidMini.keys().find((k) => k.startsWith('rack:'))).boxes) : [];
    await F.p.click('.rack-pick[data-game="go"]');
    const opened = await until(async () => { const st = await F.state(); return st.some((t) => t.kind === 'go') && !st.some((t) => t.kind === 'rack'); }, 10000);
    // every game the rack lists (skills/rack.js GAMES, in its order): a new game joins the shelf without this check going red
    const { GAMES } = await import(new URL('../void-live-deploy/skills/rack.js', import.meta.url).href);
    check('rack: "what games do you have" stands a 3D shelf of every boxed game in skills/rack.js (chess, checkers, go, othello, connect four, tic-tac-toe, mancala, aggravation, ringer, sorry, battleship, poker, fireworks, monopoly, voidquest, the 8 ball...) in its order; picking Go puts the rack away and opens the Go board',
      !!ready && GAMES.length >= 14 && boxes.join() === GAMES.map((g) => g.id).join() && !!opened && !F.errors.length, JSON.stringify({ ready, boxes, want: GAMES.map((g) => g.id), opened, e: F.errors }));
    await F.ctx.close();
  }
  // ---- the Verse arcade cabinet (owner, 2026-10-19: "also a 3d arcade machine", "Verse brand cabinet of course"): its screen lists the six arcade games;
  // a tap on a row of the screen opens that game, the joystick moves the highlight
  if (want("3d: the arcade cabinet")) {
    const F = await fresh();
    await F.ask('arcade games', 600);
    const ready = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list().find((m) => m.kind === 'arcade'); return l && l.ready && l.draws > 0 ? l : false; }), 90000);
    const st = ready ? await F.p.evaluate(() => window.__voidMini.state(window.__voidMini.keys().find((k) => k.startsWith('arcade:')))) : {};
    if (process.env.VOID_SHOTS) { await F.p.waitForTimeout(1200); fs.mkdirSync(process.env.VOID_SHOTS, { recursive: true }); await F.p.screenshot({ path: path.join(process.env.VOID_SHOTS, 'arcade-3d.png') }); }
    await F.p.click('.arcade-pick[data-arcade="dim-void"]');
    const opened = await until(async () => { const s = await F.state(); return s.some((t) => t.kind === 'dim-void') && !s.some((t) => t.kind === 'arcade'); }, 10000);
    const { GAMES } = await import(new URL('../void-live-deploy/lib/ladder.js', import.meta.url).href);
    check('arcade: "arcade games" stands the Verse cabinet in 3D, its screen listing every arcade game in lib/ladder.js; picking Dim the Verse puts the cabinet away and opens the game',
      !!ready && (st.games || []).join() === GAMES.join() && st.selected === GAMES[0] && !!opened && !F.errors.length, JSON.stringify({ ready, st, opened, e: F.errors }));
    await F.ctx.close();
  }
  if (want("3d: no webgl, the flat boards")) {
    // no WebGL at all: both games fall back to a flat board of buttons that plays the same way
    const F = await fresh(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
    await F.ask('play chess', 600);
    const flat = await until(() => F.p.$$eval('.chess-flat button', (b) => b.length), 20000);
    if (flat) { await F.p.click('.chess-flat button[data-sq="12"]'); await F.p.click('.chess-flat button[data-sq="28"]'); }
    const moved = await until(async () => { const st = await F.state(); const c = st.find((t) => t.kind === 'chess'); return c && c.state.s.board[28] === 'P'; }, 8000);
    await F.ask('play checkers', 600);
    const flatC = await until(() => F.p.$$eval('.checkers-flat button', (b) => b.length), 20000);
    check('chess and checkers: without WebGL each shows a flat 64-square board and a click still plays a move', flat === 64 && !!moved && flatC === 64, JSON.stringify({ flat, moved, flatC, e: F.errors }));
    await F.ctx.close();
  }
  // ---- the list's clipboard: no longer mounts beside the list card (owner, 2026-10-18: it was a phantom second clipboard); its pure helpers stay
  if (want("3d: the list's clipboard")) {
    const F = await fresh();
    await F.ask('make a grocery list with eggs, milk, bread');
    await F.p.waitForTimeout(1500);
    const beside = await F.p.evaluate(() => ({ cards: document.querySelectorAll('.list-card').length, minis: document.querySelectorAll('.void-mini[data-kind="list"]').length }));
    const r = await F.p.evaluate(async () => { const g = await import('/skills/mini/list.js'); const a = g.rowsOf([{ text: 'eggs' }, { text: 'milk', done: true }]);
      return { rows: JSON.stringify(a), nd: g.newlyDone(a, g.rowsOf([{ text: 'eggs', done: true }, { text: 'milk', done: true }])), none: g.newlyDone(a, a), moved: g.newlyDone(a, g.rowsOf([{ text: 'milk', done: true }])), cap: g.rowsOf(Array.from({ length: 12 }, (_, i) => ({ text: 'x' + i }))).length }; });
    check('3D list: a grocery list gets one card and no clipboard beside it; rowsOf/newlyDone still find the ticked line (not a removed one) and the paper shows at most 7 lines',
      beside.cards === 1 && beside.minis === 0 && r.rows === '[{"text":"eggs","done":false},{"text":"milk","done":true}]' && r.nd === 0 && r.none === -1 && r.moved === -1 && r.cap === 7 && !F.errors.length, JSON.stringify({ beside, r, e: F.errors }));
    await F.ctx.close();
  }
  // ---- the savings page's coin stacks: silver paid in, gold growth on top, rising one stack after another
  if (want("3d: the savings page's coin stacks")) {
    const F = await fresh();
    await F.ask('how much will i have if i save 300 a month for 30 years at 7%', 900);
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'savings'); return c && c.draws > 0 && c.ready ? c : false; }), 30000);
    const r = await F.p.evaluate(async () => {
      const g = await import('/skills/mini/savings.js'), sk = await import('/skills/savings.js');
      const cols = sk.coinCols(0, 300, 7, 360), st = g.coinsFor(cols);
      const flat = g.coinsFor([{ label: 'a', paid: 100, total: 100 }, { label: 'b', paid: 200, total: 200 }]);
      return { n: cols.length, labels: cols.map((c) => c.label).join(','), last: Math.round(cols[5].total), tallest: st[5].silver + st[5].gold, goldGrows: st.every((s, i) => i === 0 || s.gold >= st[i - 1].gold), noGold: flat.every((s) => s.gold === 0), inPage: !!document.querySelector('.vpage .savings-mini canvas') };
    });
    const rose = drawn && await until(() => F.p.evaluate((n) => window.__voidMini.list().find((x) => x.kind === 'savings').draws > n, drawn.draws), 40000); // redrawn at least once after the first frame: how many frames a slow runner manages in a second is not what this checks
    check('3D savings: "save 300 a month for 30 years at 7%" shows coin stacks on the page (6 stacks, 5 to 30 yrs, $365,991 at the end), the tallest is 34 coins, gold grows stack by stack, no growth means no gold, and the stacks rise in turn',
      !!drawn && r.inPage && r.n === 6 && r.labels === '5 yrs,10 yrs,15 yrs,20 yrs,25 yrs,30 yrs' && r.last === 365991 && r.tallest === 34 && r.goldGrows && r.noGold && rose && !F.errors.length, JSON.stringify({ drawn, r, rose, e: F.errors }));
    await F.ctx.close();
  }
  // ---- the tip page's receipt and coins: the receipt lists bill, tip, total and each share; one coin stack per person
  if (want("3d: the tip page's receipt and coins")) {
    const F = await fresh();
    await F.ask('20% tip on 86.40 split between 3 people', 900);
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'tip'); return c && c.draws > 0 && c.ready ? c : false; }), 30000);
    const r = await F.p.evaluate(async () => {
      const g = await import('/skills/mini/tip.js'), d = { bill: 86.4, tip: 17.28, total: 103.68, people: 3, pct: 20 };
      const one = g.stackFor({ bill: 40, tip: 0, total: 40, people: 1 });
      return { lines: g.receiptLines(d).map((l) => l.join(' ')).join(' | '), s: g.stackFor(d), one, many: g.stackFor({ bill: 900, tip: 90, total: 990, people: 30 }).people, inPage: !!document.querySelector('.vpage .tip-mini canvas') };
    });
    check('3D tip: "20% tip on 86.40 split between 3 people" puts a receipt and coins on the page; the receipt reads Bill $86.40 | Tip 20% $17.28 | Total $103.68 | Each (3) $34.56; three stacks with gold tip coins on top; no tip means no gold; at most 8 stacks',
      !!drawn && r.inPage && r.lines === 'Bill $86.40 | Tip 20% $17.28 | Total $103.68 | Each (3) $34.56' && r.s.people === 3 && r.s.gold >= 1 && r.s.silver > r.s.gold && r.one.gold === 0 && r.many === 8 && !F.errors.length, JSON.stringify({ drawn, r, e: F.errors }));
    await F.ctx.close();
  }
  // ---- Pentamote-1: the motor body from the same boxes as its 3MF; the magnet slab shuttles over coils lit in three-phase order
  if (want("3d: pentamote-1")) {
    const F = await fresh();
    await F.ask('pentamote-1', 900);
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'pentamote'); return c && c.draws > 0 && c.ready ? c : false; }), 30000);
    const r = await F.p.evaluate(async () => {
      const g = await import('/skills/mini/pentamote.js'), q = g.driveAt(0.5), z = g.driveAt(0), third = g.driveAt(2 / 3);
      return { quarter: +q.d.toFixed(6), rest: +z.d.toFixed(6), first: z.glow.map((x) => +x.toFixed(3)), next: third.glow.indexOf(Math.max(...third.glow)), inPage: !!document.querySelector('.vpage .pentamote-mini canvas') };
    });
    const moves = drawn && await until(() => F.p.evaluate(() => window.__voidMini.list().find((x) => x.kind === 'pentamote').draws > 6), 15000);
    check('3D Pentamote-1: "pentamote-1" draws the motor body on its page; the slab is at +0.5 mm a quarter period in and centred at rest, coil 1 glows first and coil 2 next, and it keeps moving',
      !!drawn && r.inPage && r.quarter === 0.5 && r.rest === 0 && r.first[0] === 0.55 && r.first[1] === 0 && r.next === 1 && moves && !F.errors.length, JSON.stringify({ drawn, r, moves, e: F.errors }));
    await F.ctx.close();
  }
  // ---- Verse's own body on its self page: one fixed seed (the same entity everywhere), asymmetric, tap breaks it apart
  if (want("3d: void's own body on its self page")) {
    const F = await fresh();
    await F.ask('void', 900);
    const drawn = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'void'); return c && c.draws > 0 && c.ready ? c : false; }), 30000);
    const r = await F.p.evaluate(async () => {
      const v = await import('/skills/mini/void.js'), a = v.plan(), b = v.plan(), c = v.plan(12345);
      const mean = a.reduce((m, s) => [m[0] + s.d[0], m[1] + s.d[1], m[2] + s.d[2]], [0, 0, 0]).map((x) => x / a.length);
      return { n: a.length, same: JSON.stringify(a) === JSON.stringify(b), other: JSON.stringify(a) !== JSON.stringify(c), lean: Math.hypot(...mean), inPage: !!document.querySelector('.vpage .void-self canvas') };
    });
    // the card frame's art and type line sit above the body, so at 720 px tall its middle falls below the page's visible bottom and a tap
    // there lands on the stage and closes the page (verify on 725c3929 and 31a24cf5: "broke": false, draws stuck): bring it into view first,
    // as a visitor scrolls to it
    if (drawn) { await F.p.evaluate(() => { const s = document.querySelector('.vpage .void-self'); if (s) s.scrollIntoView({ block: 'center' }); }); await F.p.waitForTimeout(300); }
    const before = drawn ? await F.p.evaluate(() => window.__voidMini.list().find((x) => x.kind === 'void').draws) : 0;
    const pt = drawn && await F.p.evaluate((k) => window.__voidMini.project(k, [0, 0.075, 0]), drawn.key);
    if (pt) await F.p.mouse.click(pt.x, pt.y);
    const broke = await until(() => F.p.evaluate((b) => window.__voidMini.list().find((x) => x.kind === 'void').draws > b + 4, before), 15000);
    check('3D Verse: its self page shows its own body, built from one fixed seed (the same 24 shards every time; another seed differs), lopsided by design (the shard directions lean to one side), and a tap breaks it apart and back',
      !!drawn && r.inPage && r.n === 24 && r.same && r.other && r.lean > 0.12 && broke && !F.errors.length, JSON.stringify({ drawn, r, broke, e: F.errors }));
    await F.ctx.close();
  }

  // ---- the stage sandbox: every summon is its own individual (seed and kind reach the 3D figure), a cloud rains once it
  // has gathered enough water, and a zombie finds a brain and eats it
  if (want("3d: the stage sandbox")) {
    const F = await fresh();
    const figs = () => F.p.evaluate(() => (window.__void3d ? window.__void3d.state().figures : []));
    await F.ask('summon a zombie', 600); await F.ask('summon a zombie', 600); await F.ask('add a cloud', 600);
    const three = await until(async () => { const f = await figs(); return f.length === 3 && f.every((x) => x.seed != null && x.kindOf) ? f : false; }, 30000);
    const zs = (three || []).filter((x) => x.kindOf === 'zombie');
    const rained = await until(async () => { const c = (await figs()).find((x) => x.kindOf === 'cloud'); return c && c.nature && c.nature.falling === 'rain' ? c.nature : false; }, 90000);
    await F.ask('add a brain', 600);
    const brainIn = await until(async () => (await figs()).some((x) => x.kindOf === 'brain'), 20000);
    const eaten = brainIn && await until(async () => !(await figs()).some((x) => x.kindOf === 'brain'), 90000);
    check('sandbox: two zombies arrive as two individuals (different seeds), a cloud gathers water and rains, and a zombie finds the brain and eats it',
      !!three && zs.length === 2 && zs[0].seed !== zs[1].seed && !!rained && !!eaten && !F.errors.length, JSON.stringify({ three: !!three, seeds: zs.map((z) => z.seed), rained, brainIn, eaten, e: F.errors }));
    await F.ctx.close();
  }

  // ---- collector detail (Next #22): a figure arrives light, re-meshes finer one tier at a time as you zoom in on it, and
  // drops back to the light tier (same triangle count as before) when you zoom out
  if (want("3d: collector detail")) {
    const F = await fresh();
    const cat = () => F.p.evaluate(() => (window.__void3d ? window.__void3d.state().figures.find((x) => x.kindOf === 'cat') : null) || null);
    await F.ask('add a cat', 600);
    const light = await until(async () => { const c = await cat(); return c && c.tris > 0 ? c : false; }, 30000);
    await F.ask('zoom in on the figure', 400);
    const one = light && await until(async () => { const c = await cat(); return c && c.detail === 1 ? c : false; }, 20000);
    await F.ask('zoom in on the figure', 400);
    const two = one && await until(async () => { const c = await cat(); return c && c.detail === 2 ? c : false; }, 20000);
    await F.ask('zoom out on the figure', 300); await F.ask('zoom out on the figure', 300);
    const back = two && await until(async () => { const c = await cat(); return c && c.detail === 0 ? c : false; }, 20000);
    check('collector detail: a cat arrives at the light tier, zooming in on it re-meshes it finer twice (more triangles each step), and zooming out returns the light mesh (same triangle count) with the same seed',
      !!light && light.detail === 0 && !!one && one.tris > light.tris * 1.6 && !!two && two.tris > one.tris * 1.4 && !!back && back.tris === light.tris && back.seed === light.seed && !F.errors.length,
      JSON.stringify({ light: light && [light.detail, light.tris], one: one && one.tris, two: two && two.tris, back: back && back.tris, e: F.errors }));
    await F.ctx.close();
  }

  // ---- three of Verse's own asks about 3D on phones: a wire placeholder the moment a card asks (ask-20261014-1025-1), a
  // low-poly setting that draws 1x pixels with no shadows and keeps figures at their light tier (ask-20261015-0347-2), and a
  // status card where a model that failed would have left empty space (ask-20261012-0856-1)
  if (want("3d: low-poly, the wire placeholder and the status card")) {
    const F = await fresh({ phone: true });
    const r = await F.p.evaluate(async () => {
      const m = await import('/skills/scene3d.js');
      const wait = async (fn, ms) => { const end = performance.now() + ms; for (;;) { const v = fn(); if (v) return v; if (performance.now() > end) return false; await new Promise((r) => setTimeout(r, 100)); } };
      const inked = (c) => { if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
      const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:10px;top:10px;width:240px;height:220px;z-index:9'; document.body.appendChild(host);
      const failed = []; document.addEventListener('void:mini-failed', (e) => failed.push(e.detail));
      // 1) the placeholder is there at once, before three.js has loaded; the real canvas is still the first one, transparent and busy
      const p = m.mountMiniature(host, 'sample', { color: '#8b3a1a' }, { key: 'lp' });
      await new Promise((res) => setTimeout(res, 80));
      const wrap = host.querySelector('.void-mini'), wire = wrap && wrap.querySelector('.void-mini-wire'), first = wrap && wrap.querySelector('canvas');
      const early = { wrap: !!wrap, rendered: wrap && wrap.dataset.rendered, wire: !!wire, inked: inked(wire), firstIsWire: first === wire, busy: first && first.getAttribute('aria-busy'), opacity: first && first.style.opacity };
      const h = await p;
      await wait(() => h.draws > 0, 60000);
      await new Promise((res) => setTimeout(res, 500)); // the wire's fade-out
      const after = { wire: !!wrap.querySelector('.void-mini-wire'), rendered: wrap.dataset.rendered, same: wrap === h.wrap };
      // 2) full against low-poly on a 3x phone: 1x pixels, no shadow pass, the contact shadows hidden; the frame cost comes down
      const sample = async () => { const ms = []; const s0 = h.shadowDraws || 0; for (let i = 0; i < 12; i++) { h.requestRender(); await new Promise((res) => setTimeout(res, 40)); if (h.ms != null) ms.push(h.ms); } ms.sort((a, b) => a - b); return { msMed: ms[ms.length >> 1] || 0, shadows: (h.shadowDraws || 0) - s0 }; };
      const full = { width: h.canvas.width, css: h.cssW, ...(await sample()), detail: m.detail() };
      m.setDetail('low');
      const lowWidth = await wait(() => (h.canvas.width === Math.round(h.cssW * m.REGRESS_DPR) ? h.canvas.width : 0), 4000);
      await new Promise((res) => setTimeout(res, 120));
      const low = { width: h.canvas.width, lowWidth, ...(await sample()), detail: m.detail(), stored: localStorage.getItem(m.DETAIL_KEY), shadowsOff: !h.E.renderer.shadowMap.enabled, contactsHidden: h.contacts.length > 0 && h.contacts.every((c) => !c.plane.visible) };
      m.setDetail('full');
      const backWidth = await wait(() => (h.canvas.width > low.width ? h.canvas.width : 0), 4000);
      await sample(); // the shadow pass and the contact planes come back with the next drawn frame, not with the resize: draw a few first
      const back = { width: backWidth, detail: m.detail(), stored: localStorage.getItem(m.DETAIL_KEY), shadowsOn: h.E.renderer.shadowMap.enabled, contactsShown: h.contacts.every((c) => c.plane.visible) };
      m.setDetail('auto'); const auto = { detail: m.detail(), stored: localStorage.getItem(m.DETAIL_KEY) };
      // 3) a kind with no model behind it: the mount still rejects, and a status card stands where the hole would be
      const host2 = document.createElement('div'); host2.style.cssText = 'position:fixed;left:10px;top:300px;width:240px;height:160px'; document.body.appendChild(host2);
      let rejected = false; try { await m.mountMiniature(host2, 'no-such-model', {}, { key: 'nope' }); } catch (_) { rejected = true; }
      const card = host2.querySelector('.void-mini-status'), w2 = host2.querySelector('.void-mini');
      const status = { rejected, card: !!card, text: card && card.textContent, rendered: w2 && w2.dataset.rendered, failed, listed: m.liveMiniatures().some((x) => x.key === 'nope'), wireLeft: !!host2.querySelector('.void-mini-wire') };
      m.unmountMiniature('lp'); host.remove(); host2.remove();
      return { phone: m.isPhone(), early, after, full, low, back, auto, status };
    });
    await F.ask('low poly 3d', 300); const saidLow = await F.whisper(); const storedLow = await F.p.evaluate(() => localStorage.getItem('a2m.void.3d.v1'));
    await F.ask('auto 3d', 300); const storedAuto = await F.p.evaluate(() => localStorage.getItem('a2m.void.3d.v1'));
    check('3D detail (asked by Verse, three asks): a wire placeholder is on the card within 80 ms of asking, before three.js, with the real canvas still first, busy and transparent, and goes when the first frame lands; "low poly" on a 3x phone draws at 1x with the shadow pass off and the contact shadows hidden, "full" restores both, "auto" clears the setting; a model with nothing behind it leaves a status card naming it (data-rendered="failed", one void:mini-failed) and still rejects; the asks "low poly 3d" and "auto 3d" set and clear the key',
      r.phone && r.early.wrap && r.early.rendered === 'false' && r.early.wire && r.early.inked > 50 && !r.early.firstIsWire && r.early.busy === 'true' && r.early.opacity === '0'
      && !r.after.wire && r.after.rendered === 'true' && r.after.same
      && r.low.lowWidth === Math.round(r.full.css * 1) && r.full.width > r.low.width && r.low.detail.low && r.low.detail.mode === 'low' && r.low.stored === 'low' && r.low.shadows === 0 && r.low.shadowsOff && r.low.contactsHidden
      && r.back.width > r.low.width && r.back.detail.mode === 'full' && !r.back.detail.low && r.back.shadowsOn && r.back.contactsShown && r.auto.detail.mode === 'auto' && r.auto.stored === null
      && r.status.rejected && r.status.card && /3D no-such-model did not load/.test(r.status.text || '') && /Ask for it again/.test(r.status.text || '') && r.status.rendered === 'failed' && r.status.failed.length === 1 && r.status.failed[0].kind === 'no-such-model' && !r.status.listed && !r.status.wireLeft
      && storedLow === 'low' && /low-poly 3D/.test(saidLow || '') && storedAuto === null && !F.errors.length,
      JSON.stringify({ r, saidLow, storedLow, storedAuto, e: F.errors }));
    await F.ctx.close();
  }
}

// ---- Ringer by touch: a finger's jitter on the 3D ring. A wobbly tap inside the ring aims without turning the camera;
// every way a touch can end gives the camera back (lifted outside the ring, cancelled by the browser, a second finger
// landing, the window losing focus); while a finger aims a short ghost of the shot follows it and fades once it lifts.
// touchInput(F) gives { start(points), move(points), end(), cancel(), orbit(a, b) }: Chromium sends real touch events
// (chromiumTouch below), WebKit, which has no touch emulation, sends touch-type pointer events (tools/touch-webkit.mjs).
export async function chromiumTouch(F) {
  const cdp = await F.ctx.newCDPSession(F.p);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const tp = (p) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id || 0, radiusX: 6, radiusY: 6, force: 1 });
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(tp) });
  const t = { start: (pts) => send('touchStart', pts), move: (pts) => send('touchMove', pts), end: () => send('touchEnd', []), cancel: () => send('touchCancel', []) };
  t.orbit = async (a, b) => { await t.start([a]); for (let i = 1; i <= 6; i++) await t.move([{ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 }]); await t.end(); };
  return t;
}
export async function ringerTouch({ check, fresh, touchInput, label = '' }) {
  const Rr = await import(pathToFileURL(path.join(root, 'skills', 'ringer-rules.js')).href);
  const F = await fresh();
  await F.ask('play marbles', 600);
  const key = await until(() => F.p.evaluate(() => { const l = window.__voidMini && window.__voidMini.list(); const c = l && l.find((x) => x.kind === 'ringer'); return c && c.ready && c.draws > 0 ? c.key : false; }), 30000);
  const T = await touchInput(F);
  let seed = 7; const jit = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 8; }; // ±4 px
  const proj = (p) => F.p.evaluate(([k, q]) => window.__voidMini.project(k, q), [key, p]);
  const st = () => F.p.evaluate((k) => window.__voidMini.state(k), key);
  // the miniature's own camera (the card tilts toward a finger on the page, so page pixels move while the camera stays put)
  const view = () => F.p.evaluate((k) => window.__voidMini.state(k).camera, key);
  const moved = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const sh = [0, -(Rr.RING + Rr.SHOOTER)], angleTo = (x, y) => Math.atan2(y - sh[1], x - sh[0]);
  const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.08;
  // a finger going from a to b with jitter on every step (and a wobble before it starts moving)
  const stroke = async (a, b, steps = 8) => { await T.start([a]); for (let i = 0; i < 3; i++) await T.move([{ x: a.x + jit(), y: a.y + jit() }]); for (let i = 1; i <= steps; i++) await T.move([{ x: a.x + (b.x - a.x) * i / steps + jit(), y: a.y + (b.y - a.y) * i / steps + jit() }]); };
  const r = {};
  if (key) {
    await F.p.waitForTimeout(300);
    // 1) a wobbly tap inside the ring: aims there, the camera never moves, and the lock ends with the lift
    const v0 = await view(), tapAt = await proj([0.08, 0, -0.05]);
    await stroke(tapAt, tapAt, 2); const midTap = await st(); await T.end(); await F.p.waitForTimeout(200);
    const tap = await st(), v1 = await view();
    r.tap = { held: midTap.held, cameraFreeMid: midTap.cameraFree, free: tap.cameraFree && !tap.held, aimed: near(tap.angle, angleTo(0.08, 0.05)), still: moved(v0, v1) < 1e-6, shots: tap.shots };
    // 2) a drag that starts inside the ring and lifts outside it (past the canvas edge): aim follows by direction, the ghost
    //    follows the finger while it aims, then fades after the lift, and the camera is free again
    const a = await proj([0, 0, 0]), b = await proj([0.22, 0, -0.5]);
    await stroke(a, b); const midDrag = await st(); await T.end();
    const faded = await until(() => F.p.evaluate((k) => { const s = window.__voidMini.state(k); return !!s && s.ghost === null; }, key), 3000);
    const drag = await st(), v2 = await view();
    r.drag = { ghostMid: midDrag.ghost, faded, free: drag.cameraFree && !drag.held, aimed: near(drag.angle, angleTo(0.22, 0.5)), still: moved(v1, v2) < 1e-6, shots: drag.shots };
    // 3) the browser cancels the touch (it took the gesture, or a call came in): the camera is free, no shot, and a drag on
    //    the dirt outside the ring turns the camera at once
    await stroke(await proj([-0.06, 0, 0.02]), await proj([-0.1, 0, -0.08]), 4); const midCancel = await st();
    await T.cancel(); await F.p.waitForTimeout(150);
    const cancel = await st(), o = await proj([-0.06, 0, -(Rr.RING + 0.06)]), v3 = await view();
    await T.orbit(o, { x: o.x + 110, y: o.y }); await F.p.waitForTimeout(500);
    r.cancel = { heldMid: midCancel.held, free: cancel.cameraFree && !cancel.held, shots: cancel.shots, orbitsAfter: moved(v3, await view()) > 1e-3 };
    // 4) a second finger lands mid-aim: the game steps aside for the camera
    const c1 = await proj([0.05, 0, 0.05]), c2 = await proj([-Rr.RING * 1.2, 0, Rr.RING * 0.4]);
    await T.start([c1]); await T.move([{ x: c1.x + jit(), y: c1.y + jit() }]); const midTwo = await st();
    await T.start([c1, { ...c2, id: 1 }]); await F.p.waitForTimeout(100); const two = await st();
    await T.end(); await F.p.waitForTimeout(150);
    r.two = { heldMid: midTwo.held, free: two.cameraFree && !two.held, shots: (await st()).shots };
    // 5) the window loses focus mid-aim (a notification, switching apps): free again
    await T.start([c1]); const midBlur = await st();
    await F.p.evaluate(() => window.dispatchEvent(new Event('blur'))); const blur = await st();
    await T.end();
    r.blur = { heldMid: midBlur.held, free: blur.cameraFree && !blur.held };
  }
  check('Ringer by touch' + label + ': a jittery tap inside the ring aims without turning the camera; a drag lifted outside the ring aims by direction with a ghost of the shot that fades after the lift; a cancelled touch, a second finger and a lost window focus each give the camera back (no shot), and the dirt outside the ring still turns it',
    !!key && r.tap.held && !r.tap.cameraFreeMid && r.tap.free && r.tap.aimed && r.tap.still && r.tap.shots === 0
      && !!r.drag.ghostMid && r.drag.ghostMid.dots > 3 && !!r.drag.faded && r.drag.free && r.drag.aimed && r.drag.still && r.drag.shots === 0
      && r.cancel.heldMid && r.cancel.free && r.cancel.shots === 0 && r.cancel.orbitsAfter
      && r.two.heldMid && r.two.free && r.two.shots === 0 && r.blur.heldMid && r.blur.free && F.errors.length === 0,
    JSON.stringify({ key, r, errors: F.errors.slice(0, 3) }));
  await F.ctx.close();
}
