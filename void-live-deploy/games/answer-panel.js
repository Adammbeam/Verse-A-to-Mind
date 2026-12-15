// Answer panel for every Verse game page: what it answers, the flaw it fixes, its length against the original, and replay / daily / saves.
// It reads one data file, /games/answers.json (the same file the timeline page at /games/timeline/ reads). verse-play.js loads this script on game pages.
// Inside the play kit's Tools sheet it is the top section; on a page without the kit it brings its own small About button and sheet.
(function () {
  'use strict';
  var NM = 'not yet measured';
  var cap = function (a, n) { return a.length > n ? a.slice(0, n) : a; };
  // pure: the four parts for one game, from the data file. No DOM.
  function model(data, slug) {
    var g = data && data.games && data.games[slug]; if (!g) return null;
    var mine = (data.timeline || []).filter(function (t) { return t.game === slug && t.status !== 'next'; });
    var answers = mine.map(function (t) { return { rival: t.rival, year: t.year, level: t.level || null, status: t.status }; });
    var flaws = (data.timeline || []).filter(function (t) { return t.game === slug && t.flaw; }).map(function (t) { return { next: t.status === 'next', note2: t.note, rival: t.rival.replace(/\s*\(.*$/, ''), year: t.year, kind: t.flaw.kind || 'flaw', text: t.flaw.flaw, fix: t.flaw.fix, fixStatus: t.flaw.fixStatus, source: t.flaw.source, note: t.flaw.note }; });
    var lens = (g.length || []).map(function (l) { return { level: l.level, rival: l.rival, original: l.original || NM, ours: l.ours, verdict: l.verdict, source: l.source }; });
    mine.forEach(function (t) {
      if (!t.length) return; var base = String(t.rival).replace(/\s*[(!].*$/, ''), hit = false;
      lens.forEach(function (l) { if (l.rival.indexOf(base) === 0) { hit = true; l.original = NM; l.verdict = null; l.ours = NM; } });
      if (!hit) lens.push({ level: t.level || null, rival: t.rival + ' (' + t.year + ')', original: NM, ours: NM, verdict: null, source: '' });
    });
    var un = mine.filter(function (t) { var base = String(t.rival).replace(/\s*[(!].*$/, ''); return !t.length && !lens.some(function (l) { return l.rival.indexOf(base) >= 0; }); }).map(function (t) { return t.rival; });
    if (un.length) lens.push({ level: null, rival: cap(un, 4).join(', ') + (un.length > 4 ? ' and ' + (un.length - 4) + ' more' : ''), original: NM, ours: NM, verdict: null, source: '' });
    return { slug: slug, name: g.name, tool: !!g.tool, answers: answers, compared: !answers.length && lens.length ? lens[0].rival : null, flaws: flaws, firstRival: answers[0] ? answers[0].rival : (lens[0] ? lens[0].rival : null), lengths: lens,
      beaten: beatenOf(g), replay: !!g.replay, daily: !!g.daily, saves: !!g.saves };
  }
  // pure: the 7-item checklist and the overall state. Only a separate checker ticks an item (checkedBy), so a yes without one counts as not yet.
  var IDS = ['length', 'looks', 'controls', 'multiplayer', 'fullscreen', 'flaw', 'sound'];
  var LABEL = { length: 'Length', looks: 'Looks', controls: 'Controls', multiplayer: 'Multiplayer', fullscreen: 'Full screen', flaw: 'Famous flaw fixed', sound: 'Sound and music' };
  var TESTS = [['grokBotPhone', 'Grok Bot on a fresh phone'], ['atom', 'Atom himself'], ['newVisitor', 'a real new visitor']];
  var STATE = { recheck: 'Recheck needed: the game changed after a tick', 'not-yet': 'Not yet beaten', awaiting: 'Checked, awaiting stranger test', beaten: 'Beaten' };
  function beatenOf(src) {
    src = src || {}; var c = src.checks || {}, dates = src.checkDates || {}, ch = src.lastChanged || null;
    // a tick needs a checker and a date; a tick dated before the game's last change shows recheck
    var stale = function (on) { return !on || !ch || String(on) < ch; };
    var items = IDS.map(function (id) { var v = c[id] || 'not yet', on = dates[id] || null; if (v === 'yes') { if (!src.checkedBy || !on) v = 'not yet'; else if (stale(on)) v = 'recheck'; } return { id: id, label: LABEL[id], v: v, on: on }; });
    var app = items.filter(function (i) { return i.v !== 'n/a'; }), done = app.filter(function (i) { return i.v === 'yes'; }).length;
    var st = src.strangerTest || {}, tests = TESTS.map(function (t) { var on = typeof st[t[0]] === 'string' ? st[t[0]] : null; return { id: t[0], label: t[1], on: on, done: !!on && !stale(on), recheck: !!on && stale(on) }; }), tdone = tests.filter(function (t) { return t.done; }).length;
    var rech = items.filter(function (i) { return i.v === 'recheck'; }).length + tests.filter(function (t) { return t.recheck; }).length;
    var state = rech ? 'recheck' : app.length && done === app.length ? (tdone === tests.length ? 'beaten' : 'awaiting') : 'not-yet';
    return { state: state, text: STATE[state], done: done, total: app.length, items: items, tests: tests, testsDone: tdone, recheck: rech, lastChanged: ch };
  }
  // one line for a checklist item or tester: ticked <date>, recheck (ticked <date>, game changed <date>), not yet, N/A
  function tickText(x, ch) { var v = x.v || (x.done ? 'yes' : x.recheck ? 'recheck' : 'not yet'); return v === 'yes' ? 'ticked ' + x.on : v === 'recheck' ? 'recheck (ticked ' + x.on + ', game changed ' + ch + ')' : v === 'n/a' ? 'N/A' : 'not yet'; }
  function slugOf(path) { var m = /^\/games\/([\w-]+)\//.exec(path || ''); return m ? m[1] : null; }
  var core = { model: model, slugOf: slugOf, beatenOf: beatenOf, tickText: tickText };
  if (typeof window === 'undefined' || !window.document) { if (typeof module !== 'undefined') module.exports = core; return; }
  window.verseAnswers = { core: core };
  var slug = slugOf(location.pathname); if (!slug || slug === 'timeline') return;
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var yes = function (on, a, b) { return on ? a : b; };
  function render(m) {
    var s = el('section', 'va-panel'); s.id = 'va-panel'; s.setAttribute('aria-label', 'What this game answers');
    var part = function (title) { var d = el('div', 'va-part'); d.append(el('h3', null, title)); s.append(d); return d; };
    // 1. Answers
    var a = part('Answers');
    if (m.tool) a.append(el('p', null, 'A tool, not a game, so there is no rival to answer.'));
    else if (m.answers.length) {
      var ul = el('ul'); cap(m.answers, 5).forEach(function (x) { var li = el('li'); if (x.level) li.append(el('b', null, x.level), document.createTextNode(' answers ')); else li.append(document.createTextNode('Answers ')); li.append(el('span', null, x.rival + ' (' + x.year + ')')); if (x.status !== 'live') li.append(el('em', 'va-tag', ' ' + x.status)); ul.append(li); });
      a.append(ul); if (m.answers.length > 5) a.append(el('p', 'va-more', '+' + (m.answers.length - 5) + ' more on the timeline'));
    } else a.append(el('p', null, m.compared ? 'Compared with ' + m.compared + '. No original is marked as answered yet.' : 'No original is marked as answered yet.'));
    // 2. Flaw fixed
    var f = part('Flaw fixed');
    if (m.flaws.length) {
      var fu = el('ul'); cap(m.flaws, 3).forEach(function (x) {
        var li = el('li'); li.append(el('b', null, (x.next ? 'Next: ' : '') + x.rival + ' (' + x.year + ')'));
        if (x.next && x.note2) li.append(el('p', null, x.note2));
        li.append(el('p', null, (x.kind === 'limitation' ? 'Sourced limitation: ' : 'Flaw: ') + (x.text || x.note || NM)));
        if (x.fix) li.append(el('p', null, 'Verse (' + (x.fixStatus || 'planned') + '): ' + x.fix));
        if (x.source) { var l = el('a', null, 'Source'); l.href = x.source; l.rel = 'noopener'; li.append(l); }
        fu.append(li);
      }); f.append(fu); if (m.flaws.length > 3) f.append(el('p', 'va-more', '+' + (m.flaws.length - 3) + ' more on the timeline'));
    } else f.append(el('p', null, NM + (m.firstRival ? ': no sourced flaw is on file yet for ' + m.firstRival + '.' : '.')));
    // 3. Length
    var L = part('Length vs original');
    if (m.lengths.length) {
      var lu = el('ul'); cap(m.lengths, 3).forEach(function (x) {
        var li = el('li'); li.append(el('b', null, (x.level ? x.level + ' vs ' : 'vs ') + x.rival));
        li.append(el('p', null, 'Original: ' + (x.original || NM)));
        li.append(el('p', null, 'Verse: ' + (x.ours || NM) + (x.verdict ? ' (' + x.verdict + ')' : '')));
        if (x.source) { var l = el('a', null, 'Source'); l.href = x.source; l.rel = 'noopener'; li.append(l); }
        lu.append(li);
      }); L.append(lu); if (m.lengths.length > 3) L.append(el('p', 'va-more', '+' + (m.lengths.length - 3) + ' more in the data file'));
      L.append(el('p', 'va-more', 'Length audit of Dec 14 2026, measured on the live game.'));
    } else L.append(el('p', null, NM + '.'));
    // 4. Replay / Daily / Saves
    var R = part('Replay / Daily / Saves'); var ul2 = el('ul', 'va-chips');
    [['Replay', m.replay, 'watch your last run', 'none'], ['Daily', m.daily, 'one shared game a day', 'none'], ['Saves', m.saves, 'kept on this device', 'none']].forEach(function (x) { ul2.append(el('li', x[1] ? 'on' : 'off', x[0] + ': ' + yes(x[1], 'yes, ' + x[2], 'no'))); });
    R.append(ul2);
    // 5. Beaten checklist
    var B = part('Beaten checklist'), bs = el('p', 'va-state ' + m.beaten.state, m.beaten.text + ' (' + m.beaten.done + ' of ' + m.beaten.total + ' ticked)'); B.append(bs);
    var bl = el('ul', 'va-check'); m.beaten.items.forEach(function (i) { var li = el('li', i.v === 'yes' ? 'on' : i.v === 'n/a' ? 'na' : 'off'); li.append(el('span', 'va-mark', i.v === 'yes' ? '\u2713' : i.v === 'n/a' ? 'N/A' : i.v === 'recheck' ? '\u21bb' : '\u2022'), document.createTextNode(' ' + i.label + ': ' + tickText(i, m.beaten.lastChanged))); bl.append(li); });
    var tl = el('ul', 'va-check'); tl.setAttribute('aria-label', 'Stranger tests'); m.beaten.tests.forEach(function (x) { var li = el('li', x.done ? 'on' : 'off'); li.append(el('span', 'va-mark', x.done ? '\u2713' : x.recheck ? '\u21bb' : '\u2022'), document.createTextNode(' Tested by ' + x.label + ': ' + (x.done ? 'done ' + x.on : x.recheck ? 'recheck (done ' + x.on + ', game changed ' + m.beaten.lastChanged + ')' : 'not yet'))); tl.append(li); });
    B.append(bl, tl, el('p', 'va-more', (m.beaten.lastChanged ? 'Game last changed ' + m.beaten.lastChanged + '. ' : '') + 'Every tick is dated; a tick older than the last change shows recheck. Only a separate checker who saw it on the live site ticks an item. Beaten also needs all three stranger tests.'));
    var t = el('a', 'va-link', 'See the game timeline'); t.href = '/games/timeline/'; s.append(t);
    return s;
  }
  var css = '#va-panel{margin:0 0 10px;padding:0 0 8px;border-bottom:1px solid #2b3350;color:#e8eaf2;font:13px/1.4 Inter,system-ui,sans-serif}'
    + '#va-panel .va-part{margin:0 0 8px}#va-panel h3{margin:0 0 3px;font:600 11px/1.2 Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#f2c777}'
    + '#va-panel ul{margin:0;padding:0;list-style:none}#va-panel li{margin:0 0 5px;overflow-wrap:anywhere}#va-panel p{margin:2px 0;overflow-wrap:anywhere}'
    + '#va-panel .va-more,#va-panel .va-tag{color:#9aa3bc;font-size:12px}#va-panel a{color:#7fd6cb;display:inline-flex;align-items:center;min-height:24px}'
    + '#va-panel .va-state{font-weight:600}#va-panel .va-state.recheck{color:#c9566b}#va-panel .va-state.awaiting{color:#e2a64b}#va-panel .va-state.beaten{color:#3fb6a8}#va-panel .va-check li{margin:0 0 2px}#va-panel .va-check .off{color:#9aa3bc}#va-panel .va-mark{display:inline-block;min-width:2.2em;text-align:center}'
    + '#va-panel .va-link{min-height:44px}#va-panel .va-chips li.on{color:#e8eaf2}#va-panel .va-chips li.off{color:#9aa3bc}'
    + '#va-ui2{position:fixed;z-index:9;right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));min-height:44px;min-width:44px;padding:0 12px;border-radius:8px;background:#141826ee;color:#e8eaf2;border:1px solid #2b3350;font:600 14px Inter,system-ui,sans-serif;cursor:pointer}'
    + '#va-sheet{position:fixed;z-index:44;left:50%;transform:translateX(-50%);bottom:calc(max(8px,env(safe-area-inset-bottom)) + 56px);width:min(94vw,440px);max-height:min(70dvh,560px);overflow:auto;box-sizing:border-box;background:#141826f7;color:#e8eaf2;border:1px solid #2b3350;border-radius:8px;padding:12px}#va-sheet[hidden]{display:none}';
  var started = false;
  function start(data) {
    if (started) return; started = true;
    var m = model(data, slug); if (!m) return;
    var st = el('style'); st.textContent = css; document.head.append(st);
    var panel = render(m), sheet = document.getElementById('vg-sheet');
    if (sheet) { var h = sheet.querySelector('h2'); if (h) h.after(panel); else sheet.prepend(panel); return; }
    var btn = el('button', null, 'About'); btn.id = 'va-ui2'; btn.type = 'button'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'va-sheet');
    var own = el('div'); own.id = 'va-sheet'; own.hidden = true; own.setAttribute('role', 'dialog'); own.setAttribute('aria-label', 'About this game'); own.append(panel);
    var x = el('button', null, 'Close'); x.type = 'button'; x.style.cssText = 'min-height:44px;min-width:44px;margin-top:6px;background:#1e2436;color:#e8eaf2;border:1px solid #2b3350;border-radius:8px;font:inherit'; own.append(x);
    var tog = function (on) { own.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
    btn.onclick = function () { tog(own.hidden); }; x.onclick = function () { tog(false); };
    document.body.append(btn, own);
  }
  function go() {
    fetch('/games/answers.json').then(function (r) { return r.json(); }).then(function (d) {
      // the play kit builds its Tools sheet a moment after load; wait for it up to ~2.5 s, then fall back to our own button
      var tries = 0; (function wait() { if (document.getElementById('vg-sheet') || tries++ > 12) start(d); else setTimeout(wait, 200); })();
    }).catch(function (e) { if (window.console) console.warn('Answer panel: /games/answers.json did not load, so no panel on this page', e); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
