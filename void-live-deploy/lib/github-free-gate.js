// gate.mjs — Build 42: the GitHub-free gate.
// Adam: independent from GitHub, actually updating the self site.
// Independence is not a hope, it is a gate: a change counts as
// independent only if no GitHub remains in it AND the live public
// surfaces no longer point at GitHub. This is that gate, as pure
// functions — no keys, no network. The caller supplies the text and
// the live surface facts; the gate names every hit, never 'unknown'.
export const GITHUB_PATTERNS = Object.freeze([
  Object.freeze({ kind: 'github-domain', re: /github\.com/i }),
  Object.freeze({ kind: 'github-user-content', re: /githubusercontent\.com/i }),
  Object.freeze({ kind: 'github-ssh', re: /git@github\.com/i }),
  Object.freeze({ kind: 'atomeam', re: /atomeam/i }),
  Object.freeze({ kind: 'void-loop', re: /void-loop/i }),
  Object.freeze({ kind: 'verse-a-to-mind-github', re: /Adammbeam\/Verse-A-to-Mind/i }),
  Object.freeze({ kind: 'github-action', re: /uses:\s*[^\s]+\/[\w.-]+@/i }),
  Object.freeze({ kind: 'github-io', re: /github\.io/i }),
]);
export function scanText(text) {
  const hits = [];
  String(text || '').split('\n').forEach((line, i) => {
    for (const p of GITHUB_PATTERNS) {
      const m = line.match(p.re);
      if (m) hits.push({ line: i + 1, kind: p.kind, match: m[0] });
    }
  });
  return { ok: hits.length === 0, hits, say: hits.length === 0 ? 'GitHub-free: no GitHub reference found.' : `Not GitHub-free: ${hits.length} hit(s), first is ${hits[0].kind} on line ${hits[0].line}.` };
}
export function scanDiff(diff) {
  const added = String(diff || '').split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  return scanText(added);
}
// Live public surfaces, as facts supplied by the caller (fetched live
// elsewhere — this function never fetches, so it never invents a fact).
export function checkSurfaces(s = {}) {
  const results = [];
  const name = String(s.serverCardName || '');
  results.push({ surface: 'mcp-server-card-name', ok: name !== '' && !/^io\.github\./i.test(name), got: name || 'missing', want: 'a Verse-owned name, not io.github.*' });
  const repo = String(s.serverCardRepoUrl || '');
  results.push({ surface: 'mcp-server-card-repo', ok: repo === 'https://a-to-mind.com/code/verse.git', got: repo || 'missing', want: 'https://a-to-mind.com/code/verse.git' });
  results.push({ surface: 'mcp-server-card-source', ok: String(s.serverCardSource || '') === 'verse', got: String(s.serverCardSource || 'missing'), want: 'verse' });
  const contact = String(s.securityContact || '');
  results.push({ surface: 'security-contact', ok: contact.includes('atom@a-to-mind.com') && !/github\.com/i.test(contact), got: contact || 'missing', want: 'atom@a-to-mind.com, no github.com' });
  results.push({ surface: 'verse-git-public-read', ok: Number(s.verseGitStatus) === 200, got: 'HTTP ' + String(s.verseGitStatus ?? 'missing'), want: 'HTTP 200 without auth' });
  const failed = results.filter((r) => !r.ok);
  return { ok: failed.length === 0, results, failed: failed.map((r) => r.surface), say: failed.length === 0 ? 'All public surfaces are GitHub-free.' : `GitHub still on: ${failed.map((r) => r.surface).join(', ')}.` };
}
export function suite() {
  if (!scanText('hello verse\nno github here\n').ok) return { ok: false, got: 'clean text must pass' };
  const bad = scanText('see https://github.com/Adammbeam/Verse-A-to-Mind\n');
  if (bad.ok || !bad.hits.some((h) => h.kind === 'github-domain')) return { ok: false, got: 'a github.com line must fail as github-domain' };
  if (scanText('atomeam/void-loop review@main').hits.length < 2) return { ok: false, got: 'atomeam + void-loop must both be named' };
  if (scanDiff('--- a/x\n+++ b/x\n+hello\n').ok === false) return { ok: false, got: 'a clean diff must pass' };
  const live = checkSurfaces({ serverCardName: 'io.github.atomeam/void', serverCardRepoUrl: 'https://github.com/Adammbeam/Verse-A-to-Mind', serverCardSource: 'github', securityContact: 'https://github.com/Adammbeam/Verse-A-to-Mind/issues', verseGitStatus: 404 });
  if (live.ok || live.failed.length !== 5) return { ok: false, got: 'the live surfaces as they are today must fail all 5' };
  const fixed = checkSurfaces({ serverCardName: 'io.a-to-mind.verse', serverCardRepoUrl: 'https://a-to-mind.com/code/verse.git', serverCardSource: 'verse', securityContact: 'mailto:atom@a-to-mind.com', verseGitStatus: 200 });
  if (!fixed.ok) return { ok: false, got: 'the fixed surfaces must pass' };
  return { ok: true, got: 'all pass' };
}
export default { GITHUB_PATTERNS, scanText, scanDiff, checkSurfaces, suite };
