// Verse play kit: one shape for every Arcade game, loaded as a plain script in each game's <head> so it runs before the game.
// It gives every game: (1) a state readout, window.verseGame.state() plus a JSON element (#verse-game-state) and a visible, optional panel;
// (2) a daily challenge, the same seed for everyone on a UTC day (?vdaily=1); (3) replay, the run's seed plus every input, to watch or replay;
// (4) a layout guard that keeps the game's controls clear of the Arcade button, the Ask bar and each other on phones and computers.
// Games add detail with verseGame.register({ title, state: () => ({ score, lives, level, turn, over, positions, ... }) }).
// Randomness: Math.random is a seeded generator on game pages, so the seed fixes every shuffle and spawn; verseGame.random is the browser's own.
(function () {
  'use strict';
  if (window.verseGame) return;
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var dayKey = function (d) { d = d || new Date(); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  var seedOf = function (text) { var h = 2166136261, s = String(text == null ? '' : text); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  var rng = function (seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  var STD = ['score', 'best', 'lives', 'level', 'turn', 'over', 'paused', 'phase', 'positions'];
  // reads "Score 12", "Lives 3", "HP 20/20", "You 0 · Verse 1" out of a HUD's text into numbers. Pure.
  var hudOf = function (text) {
    var out = {}, parts = String(text || '').split(/\s*(?:\n|·|\|)\s*|\s{2,}/);
    parts.forEach(function (p) { var m = p.trim().match(/^([A-Za-z][A-Za-z ]{0,18}?)[:\s]+(-?\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?/); if (m) { var k = m[1].trim().toLowerCase().replace(/\s+(\w)/g, function (_, c) { return c.toUpperCase(); }); out[k] = +m[2]; if (m[3]) out[k + 'Max'] = +m[3]; } });
    return out;
  };
  // the one shape every game's state takes: the standard keys on top, the rest under detail. Pure.
  var shapeOf = function (base, own, hud) {
    var s = { game: base.game, title: base.title, kit: 1, seed: base.seed, daily: base.daily || null, mode: base.mode, t: base.t }, detail = {};
    own = own && typeof own === 'object' ? own : {}; hud = hud || {};
    STD.forEach(function (k) { s[k] = own[k] !== undefined ? own[k] : null; });
    if (s.score == null && hud.score != null) s.score = hud.score;
    if (s.best == null && hud.best != null) s.best = hud.best;
    if (s.lives == null) s.lives = hud.lives != null ? hud.lives : hud.hp != null ? hud.hp : null;
    if (s.level == null) s.level = hud.level != null ? hud.level : hud.depth != null ? hud.depth : null;
    Object.keys(own).forEach(function (k) { if (STD.indexOf(k) < 0 && k !== 'title') detail[k] = own[k]; });
    s.hud = hud; s.detail = detail;
    return s;
  };
  var core = { dayKey: dayKey, seedOf: seedOf, rng: rng, hudOf: hudOf, shapeOf: shapeOf };
  if (!window.document || !window.location || !/\/games\//.test(location.pathname)) { window.verseGameCore = core; return; }

  var nST = window.setTimeout.bind(window), nSI = window.setInterval.bind(window), nCT = window.clearTimeout.bind(window), nRAF = window.requestAnimationFrame.bind(window), nCAF = window.cancelAnimationFrame.bind(window), nPerf = performance.now.bind(performance);
  var q = new URLSearchParams(location.search);
  var id = location.pathname.replace(/^\/games\//, '').replace(/\/(index\.html)?$/, '').replace(/\//g, '-') || 'game';
  var today = dayKey();
  var daily = q.get('vdaily'); if (daily === '' || daily === '1') daily = today; if (daily && !/^\d{4}-\d\d-\d\d$/.test(daily)) daily = null;
  var RK = 'verse.replay.' + id, WK = RK + '.watch';
  var store = { get: function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* full or blocked */ } } };
  var watch = q.has('vreplay') ? store.get(WK) : null;
  var native = Math.random;
  var seed = watch ? watch.seed >>> 0 : q.has('vseed') ? (Number(q.get('vseed')) >>> 0) : daily ? seedOf('verse-daily:' + id + ':' + daily) : (Math.floor(native() * 4294967296) >>> 0);
  if (watch && watch.daily) daily = watch.daily;
  Math.random = rng(seed);
  var mode = watch ? 'replay' : daily ? 'daily' : 'play';

  // exact games (<script src="/games/verse-play.js" data-exact>): the game runs on a virtual clock that moves one recorded step per frame, so a replay
  // that feeds the same inputs on the same frames ends in the same state. Timers and requestAnimationFrame run off that clock; performance.now and
  // Date.now read it. The step lengths are recorded with the inputs. Once a replay has finished the browser's own clock is handed back.
  var exact = !!(document.currentScript && document.currentScript.hasAttribute('data-exact'));
  var vt = 0, vf = 0, dts = [], tq = [], tseq = 0, tid = 0, rq = [], rid = 0, running = false, pumped = false, exactLost = false, evi = 0, fastWatch = q.get('vfast') === '1', result = null, label = null;
  var baseDate = watch && watch.base ? watch.base : Date.now();
  var digest = function () { var s = state(), d = {}; Object.keys(s.detail || {}).forEach(function (k) { if (k !== 'raw' && k !== 'fps') d[k] = s.detail[k]; }); return JSON.stringify([s.score, s.lives, s.level, s.turn, s.over, s.phase, s.positions, d]); };
  var fail = function (e) { nST(function () { throw e; }, 0); };
  var runFrame = function (dt) {
    var evs = watch && watch.exact ? watch.events : null;
    while (evs && evi < evs.length && evs[evi].f <= vf) { try { fire(evs[evi]); } catch (_) { /* target gone */ } evi++; }
    vt += dt; if (!watch) dts.push(dt);
    for (var guardN = 0; guardN < 400; guardN++) {
      var due = null; tq.forEach(function (t) { if (t.at <= vt && (!due || t.at < due.at || (t.at === due.at && t.seq < due.seq))) due = t; });
      if (!due) break;
      if (due.rep) { due.at += due.rep; due.seq = tseq++; } else tq.splice(tq.indexOf(due), 1);
      try { due.fn.apply(window, due.a); } catch (e) { fail(e); }
    }
    var cbs = rq; rq = []; cbs.forEach(function (c) { try { c[1](vt); } catch (e) { fail(e); } });
    vf++;
  };
  var finishReplay = function () { running = false; var left = rq; rq = []; left.forEach(function (c) { nRAF(c[1]); }); result = { frames: vf, match: digest() === watch.final, expected: watch.frames }; if (label) label.textContent = 'Replay finished · ' + (result.match ? 'ends where your game did' : 'ended differently'); };
  var startExact = function () {
    if (running) return; running = true; pumped = true;
    if (watch && watch.exact) {
      var stopAt = watch.frames;
      var batch = function () { if (!running) return; if (vf >= stopAt) return finishReplay(); var n = 1; /* one frame per task so promise callbacks settle between frames */ while (n-- > 0 && vf < stopAt) runFrame(watch.dts[vf] || 16); if (vf >= stopAt) return finishReplay(); if (fastWatch) nST(batch, 0); else nRAF(batch); };
      nRAF(batch);
    } else {
      var last = 0, frame = function (ts) { if (!running) return; nRAF(frame); if (!last) { last = ts; return; } var d = Math.max(1, Math.min(50, Math.round(ts - last))); last = ts; if (dts.length >= 120000) exactLost = true; runFrame(d); };
      nRAF(frame);
    }
  };
  if (exact) {
    window.requestAnimationFrame = function (cb) { if (pumped && !running) return nRAF(cb); var id = ++rid; rq.push([id, cb]); return id; };
    window.cancelAnimationFrame = function (id) { nCAF(id); rq = rq.filter(function (c) { return c[0] !== id; }); };
    window.setTimeout = function (fn, ms) { if (pumped && !running) return nST.apply(window, arguments); var id = ++tid; tq.push({ id: id, at: vt + Math.max(1, +ms || 0), fn: fn, a: [].slice.call(arguments, 2), rep: 0, seq: tseq++ }); return id; };
    window.setInterval = function (fn, ms) { if (pumped && !running) return nSI.apply(window, arguments); var id = ++tid, m = Math.max(1, +ms || 0); tq.push({ id: id, at: vt + m, fn: fn, a: [].slice.call(arguments, 2), rep: m, seq: tseq++ }); return id; };
    window.clearTimeout = window.clearInterval = function (id) { nCT(id); tq = tq.filter(function (t) { return t.id !== id; }); };
    performance.now = function () { return vt; };
    Date.now = function () { return baseDate + vt; };
    // a replay waits until the page has loaded and its own dynamic imports have settled, so a recorded click never lands before the game is ready
    var begin = function () { if (watch && watch.exact) { var later = function () { nST(startExact, 900); }; if (document.readyState === 'complete') later(); else addEventListener('load', later); } else startExact(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin); else begin();
  }
  var adapter = null, t0 = nPerf(), loaded = false;
  var now = function () { return Math.round(nPerf() - t0); };

  var flight = function (o) { var s = o.state || {}; return { score: s.score, lives: s.lives != null ? s.lives : s.hull, level: s.wave != null ? s.wave : s.level, phase: s.phase || null, over: !!(s.over || s.phase === 'over'), paused: !!o.paused, raw: s }; };
  var autoAdapters = [ // games that already expose their own object get read without a line of their own
    ['cometChase', function (o) { var s = o.state; return { score: s.score, lives: s.lives, level: s.level, phase: s.phase, over: s.phase === 'over', positions: { comet: s.comet, wisps: s.wisps }, raw: s }; }],
    ['baseball', function (o) { var s = o.state; return { phase: s.phase, over: !!s.over, turn: s.batting || null, raw: s }; }],
    ['bowling', function (o) { var s = o.state; return { phase: s.phase, over: !!s.over, turn: s.turn, level: s.vs, raw: s }; }],
    ['beaconKeeper', function (o) { var s = o.state; return { score: s.score, phase: 'explore', positions: { room: s.room, roomName: s.roomName }, raw: s }; }],
    ['starfallStacks', function (o) { var s = o.state; return { score: s.score, level: s.level, over: !!s.over, raw: s }; }],
    ['orbitArena', function (o) { var s = o.state || {}, sh = s.ships || []; return { phase: s.phase || null, over: s.phase === 'over' || !!s.over, score: sh[0] ? sh[0].score : s.score, paused: !!o.paused, positions: { ships: sh.map(function (q) { return [Math.round(q.x), Math.round(q.y), Math.round(q.a * 100) / 100, q.score]; }), round: s.round, winner: s.winner, mode: s.mode }, raw: s }; }],
    ['verseAdventure', function (o) { var s = o.state || {}; return { level: s.step, phase: s.node || null, positions: { book: s.book, node: s.node, path: s.path, pack: s.pack }, raw: s }; }],
    ['verseClimb', function (o) { var s = o.state || {}, m = s.me || {}, R = function (v) { return Math.round(v * 10) / 10; }; return { score: s.score, lives: s.lives, level: s.stage, phase: s.phase, over: s.phase === 'over' || !!s.over, paused: !!o.paused, positions: { me: [R(m.x), R(m.y), R(m.vx || 0), R(m.vy || 0)], foes: (s.foes || []).map(function (f) { return [R(f.x), R(f.y)]; }), items: (s.items || []).length, room: s.room, stage: s.stage } }; }],
    ['verseRally', flight],
    ['verseSpeedway', function (o) { var s = o.state || {}, R = function (v) { return Math.round(v * 10) / 10; }; return { score: s.score, phase: s.phase, over: s.phase === 'over' || s.phase === 'done' || !!s.over, paused: !!o.paused, positions: { cars: (s.cars || []).map(function (c) { return [R(c.x), R(c.y), R(c.v || 0), c.lap]; }), mode: s.mode } }; }],
    ['verseCubes', function (o) { var s = o.state || {}, h = s.hero || {}; return { score: s.score, lives: s.lives, level: s.stage, phase: s.phase, over: s.phase === 'over' || !!s.over, paused: !!o.paused, positions: { hero: [h.r, h.c], cubes: s.cubes, foes: (s.foes || []).length, game: s.game } }; }],
    ['quickHands', function (o) { var s = o.state || {}; return { score: s.score, over: !o.running, mode: o.mode, raw: s }; }],
    ['skyGuard', flight], ['skyway', flight], ['versePong', flight],
    ['verseGame', function (o) { if (o.kit) return null; var s = o.state || {}; return { score: s.score, lives: s.lives, level: s.index != null ? s.index + 1 : null, phase: s.phase, over: s.phase === 'over' || s.phase === 'ended', paused: undefined, mode: s.mode, positions: { zone: s.zone, lap: s.lap }, raw: s }; }],
    ['romWorkbench', function (o) { var s = o.state; return { phase: s.running ? 'running' : 'paused', rom: s.name || null, compare: !!s.compare }; }],
    ['__game', function (f) { var s = f(); return { score: s.score, lives: s.lives, level: s.level, over: !!s.over, raw: s }; }],
  ];
  var hudEl = function () { return document.getElementById('hud') || document.getElementById('status') || document.querySelector('.hud,.g-hud,[data-hud]'); };
  var state = function () {
    var own = null, title = (adapter && adapter.title) || document.title.replace(/\s*·\s*Verse\s*$/, '');
    try { if (adapter && adapter.state) own = adapter.state(); else for (var i = 0; i < autoAdapters.length; i++) { var o = window[autoAdapters[i][0]]; if (o) { own = autoAdapters[i][1](o); if (own) break; } } } catch (e) { own = { error: String(e && e.message || e) }; }
    var h = hudEl();
    return shapeOf({ game: id, title: title, seed: seed, daily: daily, mode: mode, t: now() }, own, hudOf(h ? h.innerText || h.textContent : ''));
  };

  // replay: every input, as when it happened after the page loaded, with targets named by a stable path
  var keepQ = function () { var u = new URLSearchParams(location.search); ['vdaily', 'vseed', 'vreplay', 'vfast'].forEach(function (k) { u.delete(k); }); return u.toString(); };
  var rec = { game: id, seed: seed, daily: daily, search: keepQ(), at: new Date().toISOString(), url: location.pathname, events: [] };
  // saved games: remember what the device had saved when recording began, and put it back before a replay loads the game
  var snapKeys = function () { var o = {}; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('verse.') !== 0) o[k] = localStorage.getItem(k); } } catch (_) {} return o; };
  if (exact && watch && watch.exact && watch.ls0) { try { var cur = snapKeys(); Object.keys(cur).forEach(function (k) { if (!(k in watch.ls0)) localStorage.removeItem(k); }); Object.keys(watch.ls0).forEach(function (k) { localStorage.setItem(k, watch.ls0[k]); }); } catch (_) {} }
  if (exact && !watch) { try { var prev = store.get(RK); rec.ls0 = snapKeys(); } catch (_) { rec.ls0 = snapKeys(); } }
  var pathOf = function (el) {
    if (!el || el === document || el === window) return 'window';
    if (el === document.body) return 'body';
    if (el.id) return '#' + CSS.escape(el.id);
    var hc = el.closest && el.closest('.how-start'); if (hc && el.tagName === 'BUTTON') return '.how-start .' + (el.classList.contains('how-start-x') ? 'how-start-x' : 'how-start-go');
    var p = el.parentElement; if (!p) return 'body';
    return pathOf(p) + '>' + el.tagName.toLowerCase() + ':nth-child(' + (Array.prototype.indexOf.call(p.children, el) + 1) + ')';
  };
  var mine = function (el) { return el && el.closest && el.closest('#vg-ui,#vg-sheet,#vg-play'); };
  var saveSoon = null, down = false, lastMove = 0;
  var save = function () { if (exact && !exactLost) { rec.exact = true; rec.frames = vf; rec.dts = dts; rec.base = baseDate; try { rec.final = digest(); } catch (_) { rec.exact = false; } } store.set(RK, rec); };
  var push = function (e) { if (rec.events.length >= 20000) return; if (exact) e.f = vf; rec.events.push(e); nCT(saveSoon); saveSoon = nST(function () { if (rec.events.length) save(); }, 400); };
  var hear = function (ev) {
    if (!ev.isTrusted || mode === 'replay' || !loaded || mine(ev.target)) return;
    var t = now(), ty = ev.type;
    if (ty === 'keydown' || ty === 'keyup') return push({ t: t, k: ty, key: ev.key, code: ev.code, sh: ev.shiftKey || undefined, to: ev.target === document.body ? 'window' : pathOf(ev.target) });
    if (ty === 'input') return push({ t: t, k: 'input', to: pathOf(ev.target), v: ev.target.value });
    if (/^pointer|^click$/.test(ty)) {
      if (ty === 'pointerdown') down = true; if (ty === 'pointerup' || ty === 'pointercancel') down = false;
      if (ty === 'pointermove') { if (exact) { var lastE = rec.events[rec.events.length - 1]; if (lastE && lastE.k === 'pointermove' && lastE.f === vf) rec.events.pop(); } else { if (!down || t - lastMove < 30) return; lastMove = t; } }
      var r = ev.target.getBoundingClientRect ? ev.target.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 };
      push({ t: t, k: ty, to: pathOf(ev.target), fx: +((ev.clientX - r.left) / (r.width || 1)).toFixed(4), fy: +((ev.clientY - r.top) / (r.height || 1)).toFixed(4), pt: ev.pointerType || undefined, b: ev.button });
    }
  };
  ['keydown', 'keyup', 'input', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click'].forEach(function (t) { window.addEventListener(t, hear, true); });
  addEventListener('pagehide', function () { if (rec.events.length && mode !== 'replay') save(); });

  var timers = [];
  var fire = function (e) {
    var el = e.to === 'window' ? null : document.querySelector(e.to);
    if (e.k === 'keydown' || e.k === 'keyup') { var tgt = el || document.activeElement || document.body; tgt.dispatchEvent(new KeyboardEvent(e.k, { key: e.key, code: e.code, shiftKey: !!e.sh, bubbles: true, cancelable: true })); return; }
    if (!el) return;
    if (e.k === 'input') { el.value = e.v; el.dispatchEvent(new Event('input', { bubbles: true })); return; }
    var r = el.getBoundingClientRect(), x = r.left + e.fx * r.width, y = r.top + e.fy * r.height, o = { clientX: x, clientY: y, bubbles: true, cancelable: true, button: e.b || 0, pointerId: 1, pointerType: e.pt || 'mouse', isPrimary: true };
    el.dispatchEvent(e.k === 'click' ? new MouseEvent('click', o) : new PointerEvent(e.k, o));
  };
  var banner = null;
  var mkBanner = function () {
    banner = document.createElement('div'); banner.id = 'vg-play'; banner.setAttribute('role', 'status');
    banner.style.cssText = 'position:fixed;z-index:45;right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));max-width:min(70vw,calc(100vw - 190px));display:flex;gap:8px;align-items:center;background:#141028f2;color:#f4f1ea;border:1px solid #b79bff;border-radius:22px;padding:4px 6px 4px 12px;font:600 12px/1.25 system-ui,sans-serif';
    var lab = document.createElement('span'), stop = document.createElement('button');
    stop.textContent = 'Stop'; stop.style.cssText = 'min-height:36px;border-radius:999px;border:1px solid #7aa7ff;background:#151a33;color:#f4f1ea;padding:0 12px;font:inherit';
    stop.onclick = function () { timers.forEach(function (x) { nCT(x); }); running = false; location.href = location.pathname + (watch && watch.search ? '?' + watch.search : ''); };
    banner.append(lab, stop); document.body.append(banner); return lab;
  };
  var playBack = function () {
    var evs = watch.events || [], end = evs.length ? evs[evs.length - 1].t : 0, label = mkBanner();
    var tick = nSI(function () { var t = Math.min(now(), end); label.textContent = 'Replay · ' + Math.round(t / 1000) + 's of ' + Math.round(end / 1000) + 's · seed ' + seed; if (now() > end + 1500) { clearInterval(tick); label.textContent = 'Replay finished · seed ' + seed; } }, 250);
    evs.forEach(function (e) { timers.push(nST(function () { try { fire(e); } catch (_) { /* target gone */ } }, Math.max(0, e.t - now()))); });
  };
  var go = function (params, keep) { var u = new URL(location.pathname, location.origin); new URLSearchParams(keep == null ? keepQ() : keep).forEach(function (v, k) { u.searchParams.set(k, v); }); Object.keys(params).forEach(function (k) { u.searchParams.set(k, params[k]); }); location.href = u.href; };
  var replay = {
    last: function () { return store.get(RK); },
    watch: function (o) { var r = store.get(RK); if (!r || !r.events || !r.events.length) return false; store.set(WK, r); go(o && o.fast ? { vreplay: '1', vfast: '1' } : { vreplay: '1' }, r.search || ''); return true; },
    rerun: function () { var r = store.get(RK); go(r ? (r.daily ? { vdaily: r.daily } : { vseed: r.seed }) : { vseed: seed }, r ? r.search || '' : undefined); },
    current: function () { return rec; },
    get result() { return result; }, get frame() { return vf; },
  };

  // the readout: hidden JSON for agents, a quiet live line for screen readers, a visible panel on request
  var json = null, live = null, panel = null, lastSaid = '';
  var paint = function () {
    if (document.hidden) return;
    var s = state(), txt = JSON.stringify(s);
    if (json && json.textContent !== txt) json.textContent = txt;
    var said = [s.level != null ? 'Level ' + s.level : '', s.lives != null ? 'Lives ' + s.lives : '', s.turn ? 'Turn: ' + s.turn : '', s.over ? 'Game over, score ' + s.score : ''].filter(Boolean).join('. ');
    if (live && said !== lastSaid) { lastSaid = said; live.textContent = said; }
    if (panel && !panel.hidden) panel.firstChild.textContent = readable(s);
  };
  var readable = function (s) {
    var lines = [s.title + (s.mode !== 'play' ? ' · ' + s.mode + (s.daily ? ' ' + s.daily : '') : ''), 'seed ' + s.seed + ' · ' + Math.round(s.t / 1000) + 's'];
    ['score', 'best', 'lives', 'level', 'turn', 'phase', 'over', 'paused'].forEach(function (k) { if (s[k] != null && s[k] !== false) lines.push(k + ': ' + s[k]); });
    if (s.positions) lines.push('positions: ' + JSON.stringify(s.positions).slice(0, 400));
    var d = Object.keys(s.detail).filter(function (k) { return k !== 'raw'; }); if (d.length) lines.push(JSON.stringify(Object.fromEntries(d.map(function (k) { return [k, s.detail[k]]; }))).slice(0, 400));
    if (!d.length && !s.positions) Object.keys(s.hud).forEach(function (k) { if (STD.indexOf(k) < 0) lines.push(k + ': ' + s.hud[k]); });
    return lines.join('\n');
  };

  // the layout guard: things pinned to the bottom rise above the Arcade button and Ask bar; a HUD that runs into the button bar moves under it
  var moved = new Map();
  var vis = function (el) { if (!el || !el.isConnected) return false; var cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; var r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  var hit = function (a, b) { return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2; };
  var guard = function () {
    moved.forEach(function (v, el) { el.style.top = v.top; el.style.bottom = v.bottom; }); moved.clear();
    var W = innerWidth, H = innerHeight, keep = function (el) { if (!moved.has(el)) moved.set(el, { top: el.style.top, bottom: el.style.bottom }); };
    var floor = [].slice.call(document.querySelectorAll('a.g-back,#vg-ui,#void-anchor,[data-ask-bar],.ask-bar')).filter(function (el) { return vis(el) && getComputedStyle(el).position === 'fixed'; }).map(function (el) { return el.getBoundingClientRect(); });
    var bar = document.getElementById('bar'), hud = document.getElementById('hud');
    if (vis(bar) && vis(hud) && hit(bar.getBoundingClientRect(), hud.getBoundingClientRect())) { keep(hud); hud.style.bottom = 'auto'; hud.style.top = Math.ceil(bar.getBoundingClientRect().bottom + 6) + 'px'; }
    if (!floor.length) return;
    var top = Math.min.apply(null, floor.map(function (r) { return r.top; }));
    [].slice.call(document.body.children).forEach(function (el) {
      if (mine(el) || el.matches('a.g-back,#void-anchor,canvas,script,style,.how-start') || !vis(el)) return;
      var cs = getComputedStyle(el); if (!/^(absolute|fixed)$/.test(cs.position)) return;
      var r = el.getBoundingClientRect(); if (r.width >= W * 0.97 && r.height >= H * 0.9) return;
      if (r.bottom < H - 120 || !floor.some(function (f) { return hit(r, f); })) return;
      keep(el); el.style.top = 'auto'; el.style.bottom = Math.ceil(H - top + 8) + 'px';
    });
  };
  var guardSoon = (function () { var q = 0; return function () { nCAF(q); q = nRAF(guard); }; })();

  // one small button beside the Arcade button opens the tools: the live state, today's daily, watch or replay the last run
  var ui = function () {
    var css = document.createElement('style');
    css.textContent = '#vg-ui{position:fixed;z-index:9;bottom:max(8px,env(safe-area-inset-bottom));min-height:44px;min-width:44px;padding:0 12px;border-radius:999px;background:#141028ee;color:#f4f1ea;border:1px solid #b79bff;font:600 14px system-ui,sans-serif;cursor:pointer}'
      + '#vg-sheet{position:fixed;z-index:44;left:50%;transform:translateX(-50%);bottom:calc(max(8px,env(safe-area-inset-bottom)) + 56px);width:min(94vw,440px);max-height:min(70dvh,560px);overflow:auto;box-sizing:border-box;background:#141028f7;color:#f4f1ea;border:1px solid #7aa7ff;border-radius:14px;padding:12px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 10px 40px #000a}'
      + '#vg-ui.inline{position:static;flex:none;border-radius:inherit}#vg-sheet[hidden]{display:none}#vg-sheet h2{margin:0 0 8px;font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#b79bff;display:flex;justify-content:space-between;align-items:center}'
      + '#vg-sheet .row{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}#vg-sheet button,#vg-sheet a{min-height:44px;padding:0 12px;border-radius:10px;border:1px solid #7aa7ff;background:#151a33;color:#f4f1ea;font:inherit;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}'
      + '#vg-sheet button:disabled{opacity:.5;cursor:default}#vg-sheet pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0 0;padding:8px;background:#05050a;border:1px solid #2a2f55;border-radius:8px;font:12px/1.35 ui-monospace,monospace;max-height:38dvh;overflow:auto}'
      + '#vg-sheet small{color:#c9c3e8}.vg-sr{position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}';
    document.head.append(css);
    json = document.createElement('script'); json.type = 'application/json'; json.id = 'verse-game-state';
    live = document.createElement('div'); live.className = 'vg-sr'; live.setAttribute('aria-live', 'polite'); live.id = 'verse-game-live';
    var btn = document.createElement('button'); btn.id = 'vg-ui'; btn.type = 'button'; btn.textContent = daily ? 'Daily ' + daily.slice(5) : 'Tools'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'vg-sheet'); btn.title = 'State readout, daily challenge, replay';
    var sheet = document.createElement('div'); sheet.id = 'vg-sheet'; sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Play tools');
    var last = store.get(RK), lastN = last && last.events ? last.events.length : 0;
    sheet.innerHTML = '<h2>Play tools <button type="button" data-a="close" aria-label="Close">×</button></h2>'
      + '<div class="row"><button type="button" data-a="daily"></button><button type="button" data-a="watch">Watch last game</button><button type="button" data-a="rerun">Replay its seed</button></div>'
      + '<small data-a="info"></small><div class="row"><button type="button" data-a="copy">Copy state</button></div><pre data-a="state"></pre>';
    var $ = function (a) { return sheet.querySelector('[data-a="' + a + '"]'); };
    $('daily').textContent = daily === today && mode === 'daily' ? 'Leave daily' : "Today's daily (" + today.slice(5) + ')';
    $('watch').disabled = $('rerun').disabled = !lastN;
    $('info').textContent = (mode === 'replay' ? 'Watching a replay. ' : mode === 'daily' ? 'Daily challenge ' + daily + ': the same game for everyone today. ' : '') + 'This run: seed ' + seed + '. ' + (lastN ? 'Last game: ' + lastN + ' moves, seed ' + last.seed + (last.daily ? ', daily ' + last.daily : '') + '.' : 'No game recorded yet.');
    panel = { hidden: true, firstChild: $('state') };
    var open = function (on) { sheet.hidden = !on; panel.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (on) paint(); };
    btn.onclick = function () { open(sheet.hidden); };
    sheet.onclick = function (ev) {
      var a = ev.target.closest('[data-a]'); a = a && a.getAttribute('data-a'); if (!a) return;
      if (a === 'close') open(false);
      if (a === 'daily') go(mode === 'daily' && daily === today ? { vseed: Math.floor(native() * 4294967296) >>> 0 } : { vdaily: today });
      if (a === 'watch') replay.watch();
      if (a === 'rerun') replay.rerun();
      if (a === 'copy') { var t = JSON.stringify(state(), null, 1); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { $('copy').textContent = 'Copied'; }, function () { $('copy').textContent = 'Copy blocked'; }); }
    };
    addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !sheet.hidden) open(false); });
    document.body.append(json, live, sheet); if (!btn.isConnected) document.body.append(btn);
    // beside the Arcade button: pinned next to it when it floats, or in the same bar when it sits in one
    var back = [].slice.call(document.querySelectorAll('a.g-back,a[href="/arcade/"]')).filter(vis)[0];
    var bar0 = document.getElementById('bar');
    if (back && getComputedStyle(back).position !== 'fixed') { btn.className = 'inline'; back.after(btn); }
    else if (!back && bar0 && vis(bar0) && /flex/.test(getComputedStyle(bar0).display)) { btn.className = 'inline'; bar0.append(btn); }
    if (btn.className === 'inline') { // in a crowded bar it shrinks to a dot button; if the bar still overflows it wraps, and the game is told to refit
      var host = btn.parentElement, over = function () { return host.scrollWidth > host.clientWidth + 1 || btn.getBoundingClientRect().right > innerWidth + 1 || [].some.call(host.children, function (k) { return k.getBoundingClientRect().right > innerWidth + 1; }); };
      if (over()) { btn.textContent = '⋯'; btn.setAttribute('aria-label', 'Play tools: state, daily, replay'); btn.style.padding = '0 8px'; }
      if (over()) { host.style.flexWrap = 'wrap'; dispatchEvent(new Event('resize')); }
    }
    var place = function () { if (btn.className === 'inline') return; var r = back && vis(back) && back.getBoundingClientRect(); btn.style.left = r ? Math.round(r.right + 8) + 'px' : 'max(8px,env(safe-area-inset-left))'; };
    place(); addEventListener('resize', function () { place(); guardSoon(); });
  };

  window.verseGame = window.verseKit = {
    kit: 1, id: id, seed: seed, daily: daily, today: today, mode: mode, random: native,
    state: state,
    register: function (a) { adapter = a || null; return this; },
    dailyUrl: function (day) { return location.origin + location.pathname + '?vdaily=' + (day || today); },
    replay: replay,
    layout: function () { guard(); var out = []; [].slice.call(document.querySelectorAll('button,a[href],select,input,[role=button]')).filter(vis).forEach(function (el) { var r = el.getBoundingClientRect(); if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < -1 || r.left < -1) out.push({ el: pathOf(el), text: (el.textContent || '').trim().slice(0, 24), rect: [r.left, r.top, r.right, r.bottom].map(Math.round) }); }); return out; },
    core: core,
  };
  var ready = function () {
    loaded = true; t0 = nPerf(); ui(); paint(); nSI(paint, 500);
    guard(); nST(guard, 400); nST(guard, 1500);
    if (window.ResizeObserver) { var ro = new ResizeObserver(guardSoon); ['bar', 'hud', 'msg', 'pad'].forEach(function (k) { var el = document.getElementById(k); if (el) ro.observe(el); }); }
    if (watch && watch.exact && exact) { label = mkBanner(); label.textContent = 'Replay · exact'; if (result) finishReplay(); }
    else if (watch) playBack();
  };
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready);
  // the answer panel (what this game answers, its flaw fixed, length, replay/daily/saves) reads /games/answers.json and joins the Tools sheet
  try { var ap = document.createElement('script'); ap.src = '/games/answer-panel.js'; ap.defer = true; document.head.append(ap); } catch (_) {}
})();
