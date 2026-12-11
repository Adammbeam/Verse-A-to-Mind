import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import * as H from './house-builder.js';

const repo = process.env.REPO || 'Adammbeam/Verse-A-to-Mind';
const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' });
const noteOf = (s) => String(s || '').replace(/gh[pousr]_[A-Za-z0-9]+/g, '[token]').replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[jwt]').slice(0, 180);

async function oidc() {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, tok = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !tok) throw new Error('Actions did not mint an identity token');
  const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'audience=' + encodeURIComponent(H.AUD), { headers: { authorization: 'bearer ' + tok } });
  if (!r.ok) throw new Error('identity token ' + r.status);
  const j = await r.json();
  if (!j.value) throw new Error('identity token was empty');
  return j.value;
}
const api = (token, body) => fetch('https://a-to-mind.com/api/team', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', 'user-agent': 'verse-house' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));

async function changeFor(job) {
  const failed = [];
  let m;
  while ((m = H.nextModel(failed))) {
    failed.push(m.name);
    const r = await fetch(m.url, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { authorization: 'Bearer ' + (process.env.GH_TOKEN || ''), 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-4o-mini', temperature: 0, messages: [{ role: 'system', content: 'Return only a unified git diff. No prose. Do not touch void.html, workflows, or env files.' }, { role: 'user', content: String(job.ask || '').slice(0, 1500) + '\n' + String(job.note || '').slice(0, 400) }] }) }).catch(() => null); // void-review: ok (at most two model calls, not a database query)
    if (!r || !r.ok) continue;
    const j = await r.json().catch(() => null);
    const text = (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
    const i = text.indexOf('diff --git');
    if (i < 0) continue;
    const diff = text.slice(i);
    const adds = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).length;
    if (adds > 250 || diff.includes('+++ /dev/null') || /void\.html|\.env|\/workflows\//.test(diff)) continue;
    writeFileSync('patch.diff', diff.endsWith('\n') ? diff : diff + '\n');
    try { sh('git', ['apply', '--check', 'patch.diff']); sh('git', ['apply', 'patch.diff']); unlinkSync('patch.diff'); return 'diff'; } catch (_) { try { unlinkSync('patch.diff'); } catch (__) { /* unused */ } }
  }
  const path = 'docs/house-plans/' + String(job.job).replace(/[^A-Za-z0-9._-]/g, '') + '.md';
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, H.planText({ id: job.job, ask: job.ask, note: job.note, why: failed.join(', ') || 'no model' }));
  return 'plan';
}

async function run() {
  const token = await oidc();
  const only = String(process.env.ONLY || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 80);
  const got = await api(token, { do: 'next', auto: false, ...(only ? { only } : {}) });
  if (!got.job || !got.job.job) { console.log(got.say || 'idle'); return; }
  const id = got.job.job, branch = H.branchName(id);
  if (!branch.startsWith('verse-job/')) throw new Error('refused branch');
  const finish = (body) => api(token, { do: 'done', auto: false, ...body });
  try {
    sh('git', ['fetch', 'origin', 'main']);
    try { sh('git', ['fetch', 'origin', branch + ':refs/remotes/origin/' + branch]); } catch (_) { /* first run of this job */ }
    let base = 'origin/main';
    try { sh('git', ['rev-parse', '--verify', '--quiet', 'origin/' + branch]); base = 'origin/' + branch; } catch (_) { /* new branch */ }
    sh('git', ['checkout', '-B', branch, base]);
    sh('git', ['config', 'user.name', 'verse-house']);
    sh('git', ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
    const how = await changeFor(got.job);
    if (!sh('git', ['status', '--porcelain']).trim()) { await finish({ ok: false, failed: true, kind: 'permanent', note: 'no change' }); console.log('no change'); return; }
    sh('git', ['add', '-A']);
    sh('git', ['commit', '-m', 'house ' + id]);
    try {
      sh('node', ['tools/secret-scan.mjs']);
      sh('node', ['tools/review-pr.mjs', '--gate']);
      for (const t of sh('git', ['diff', '--name-only', 'origin/main...HEAD']).split('\n').filter((f) => /^tools\/.*\.test\.mjs$/.test(f))) sh('node', ['--test', t]);
    } catch (e) {
      try { sh('git', ['reset', '--hard', base]); } catch (_) { /* the branch is unchanged */ }
      const note = noteOf(e.stderr || e.message);
      await finish({ ok: false, failed: true, kind: H.classifyFailure(note), note });
      console.log('checks failed');
      return;
    }
    sh('git', ['push', 'origin', 'HEAD:refs/heads/' + branch]);
    const pulls = JSON.parse(sh('gh', ['pr', 'list', '--repo', repo, '--head', branch, '--state', 'all', '--json', 'number,state,headRefName', '--limit', '10']) || '[]');
    const choice = H.prChoice(branch, pulls.map((p) => ({ head: p.headRefName, number: p.number, state: p.state })));
    let link = '';
    if (choice.action === 'update') {
      const st = pulls.find((p) => p.number === choice.number);
      if (st && st.state !== 'OPEN' && st.state !== 'MERGED') sh('gh', ['pr', 'reopen', String(choice.number), '--repo', repo]);
      link = 'https://github.com/' + repo + '/pull/' + choice.number;
    } else {
      link = sh('gh', ['pr', 'create', '--repo', repo, '--base', 'main', '--head', branch, '--title', ('House ' + id).slice(0, 70), '--body', 'Opened by the house builder for queue job ' + id + '. One pull request. It does not merge.']).trim();
    }
    await finish({ ok: true, link, note: how === 'plan' ? 'plan only, no model diff' : 'built' });
    console.log(how + ' ' + link);
  } catch (e) {
    await finish({ ok: false, failed: true, kind: 'transient', note: noteOf(e.stderr || e.message) }).catch(() => null);
    throw e;
  }
}
run().catch((e) => { console.error(String(e && e.message || e).slice(0, 300)); process.exit(1); });
