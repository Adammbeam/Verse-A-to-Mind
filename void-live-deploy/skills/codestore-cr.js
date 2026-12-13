/**
 * codestore-cr skill — bypass the GitHub PR/Actions landing gate by using Verse's own
 * R2/D1 codestore Change Requests (/code/verse.git, tools/codestore.mjs, tools/verse-runner.mjs),
 * reusing the existing estate documented in BASE.md, docs/SALVAGE.md, and docs/github-free.md.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
import { REPO, BRANCH, CR_STATES, crIdOf, crRefFrom } from '../lib/codestore.js';

const ASK_RE = /^(?:please\s+)?(?:(?:show|open|explain|how\s+to)\s+)?(?:(?:verse(?:'s)?\s+)?codestore\s+(?:cr|change\s+requests?)|(?:ship|land|deploy|merge)\s+without\s+github|bypass\s+github(?:\s+pr|\s+actions)?\s+gate|github\s+(?:pr\s+)?gate\s+simpler\s+path)(?:\s+(?:for|on|:)\s+(.+))?$/i;

/** Parse a codestore-cr ask -> { slug } or null. Pure. */
export function codestoreCrAsk(text) {
  const t = String(text || '').trim().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  if (!t || t.length > 120) return null;
  const m = ASK_RE.exec(t);
  if (!m) return null;
  return { slug: (m[1] || '').trim() };
}

/** Build the codestore CR bypass plan reusing lib/codestore.js helpers. Pure. */
export function codestoreCrPlan(slugInput) {
  const raw = String(slugInput || '').trim();
  const id = crIdOf(raw) || crIdOf('cr/' + raw) || 'seat/fix-1';
  const ref = crRefFrom(id) || ('refs/heads/cr/' + id);
  const commands = [
    'node tools/codestore.mjs status',
    'node tools/codestore.mjs push --ref HEAD --to cr/' + id,
    'POST /code/' + REPO + '/crs  {"ref":"cr/' + id + '","title":"<summary>","job_id":"<id>"}',
    'node tools/verse-runner.mjs',
    'node tools/codestore.mjs to-github',
  ];
  return {
    id,
    ref,
    repo: REPO,
    branch: BRANCH,
    gate: 'GitHub PR, OAuth app token, and GitHub Actions approval/queue bottleneck for landing changes.',
    simplerPath: 'Verse R2/D1 git codestore (/code/' + REPO + ') Change Requests checked and CAS-merged by tools/verse-runner.mjs; GitHub stays a mirror.',
    commands,
    states: CR_STATES.slice(),
    reuses: [
      'R2 pack store (CODE / FILMS under verse-code/) and D1 tables (void_code_refs, void_code_cr, void_code_merge_lock) from BASE.md',
      'lib/codestore.js + functions/code/[[path]].js dumb-HTTP git host and CR status API',
      'tools/codestore.mjs (push --to cr/<name>, status, clone, to-github) + tools/verse-runner.mjs (local gate + Direct Upload deploy)',
    ],
  };
}

function run(text, api) {
  const parsed = codestoreCrAsk(text);
  if (!parsed) return 'none';
  const plan = codestoreCrPlan(parsed.slug);
  const { showPage, esc } = api;
  showPage((el) => {
    const cmdText = plan.commands.join('\n');
    const stateChips = plan.states
      .map((s) => '<code style="margin:2px 4px 2px 0;display:inline-block">' + esc(s) + '</code>')
      .join('');
    const reuseList = plan.reuses.map((r) => '<li>' + esc(r) + '</li>').join('');
    el.innerHTML = '<h2>Codestore Change Request (' + esc(plan.id) + ')</h2>'
      + '<p><b>Gate removed:</b> ' + esc(plan.gate) + '</p>'
      + '<p><b>Simpler path:</b> ' + esc(plan.simplerPath) + '</p>'
      + '<label style="display:block;margin:8px 0 4px">CR slug (<code>cr/&lt;seat&gt;/&lt;slug&gt;</code>): '
      + '<input class="cr-slug-input" type="text" value="' + esc(plan.id) + '" aria-label="CR slug" style="width:100%;max-width:340px"></label>'
      + '<div class="sub cr-ref-label">Ref: ' + esc(plan.ref) + ' · Target: ' + esc(plan.branch) + '</div>'
      + '<h3>Commands</h3>'
      + '<pre class="cr-cmd-preview" style="white-space:pre-wrap;overflow-x:auto">' + esc(cmdText) + '</pre>'
      + '<button type="button" class="cr-copy-btn">Copy commands</button> <span class="cr-copy-status sub"></span>'
      + '<h3>CR Lifecycle States</h3><div>' + stateChips + '</div>'
      + '<h3>Estate Reused</h3><ul style="padding-left:18px">' + reuseList + '</ul>'
      + '<div class="src">Source: lib/codestore.js, tools/codestore.mjs, BASE.md, docs/SALVAGE.md, docs/github-free.md · offline plan, nothing sent</div>';

    const input = el.querySelector && el.querySelector('.cr-slug-input');
    const pre = el.querySelector && el.querySelector('.cr-cmd-preview');
    const refLbl = el.querySelector && el.querySelector('.cr-ref-label');
    const copyBtn = el.querySelector && el.querySelector('.cr-copy-btn');
    const copyStatus = el.querySelector && el.querySelector('.cr-copy-status');
    if (input && pre && refLbl) {
      input.addEventListener('input', () => {
        const next = codestoreCrPlan(input.value);
        refLbl.textContent = 'Ref: ' + next.ref + ' · Target: ' + next.branch;
        pre.textContent = next.commands.join('\n');
      });
    }
    if (copyBtn && pre && copyStatus) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(pre.textContent || '');
          copyStatus.textContent = 'Copied';
        } catch (_) {
          copyStatus.textContent = 'Copy manually from the box above';
        }
      });
    }
  });
  if (typeof api.say === 'function') api.say('Codestore CR ready: ' + plan.ref);
  return 'codestore-cr';
}

export default {
  name: 'codestore-cr',
  examples: [
    'codestore cr',
    'codestore change request',
    'ship without github',
    'land without github',
    'bypass github gate',
    'codestore cr for antigravity/fix-1',
  ],
  nearMisses: [
    'merge conflict',
    'git merge conflict',
    'what did you merge',
    'what is in github.com/Adammbeam/Verse-A-to-Mind',
    'open the codex',
    'file this in the codex',
  ],
  codestoreCrAsk,
  codestoreCrPlan,
  match(lower, text) { return !!codestoreCrAsk(text || lower); },
  run,
};
