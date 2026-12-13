// Dependency vulnerability & supply-chain scanner over OSV.dev (free, no key) + static manifest risk checks.
// Compatible with toSarif() in lib/code-review.js. Tests: tools/dep-scan.test.mjs.
const OSV_BATCH_URL = 'https://api.osv.dev/v1/querybatch';
const MAX_DEPS = 200;
const LIFECYCLE_HOOKS = ['preinstall', 'install', 'postinstall', 'prepare'];

const cleanVer = (v) => {
  const s = String(v || '').trim().replace(/^[~^=v<> ]+/, '').split(/\s+/)[0];
  return /^\d+\.\d+(?:\.\d+)?(?:[-+][\w.-]+)?$/.test(s) ? s : '';
};

export function parseManifest(filename, content) {
  const name = String(filename || '').toLowerCase(), text = String(content || ''), deps = [];
  if (name.endsWith('package-lock.json')) {
    try {
      const j = JSON.parse(text), pkgs = j && j.packages && typeof j.packages === 'object' ? j.packages : {};
      for (const [k, info] of Object.entries(pkgs)) {
        if (!k || !info || !info.version) continue;
        const pkgName = k.replace(/^.*node_modules\//, '');
        if (pkgName) deps.push({ ecosystem: 'npm', name: pkgName, version: String(info.version) });
      }
    } catch (_) { return []; }
  } else if (name.endsWith('package.json')) {
    try {
      const j = JSON.parse(text);
      for (const sec of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        const obj = j && j[sec];
        if (!obj || typeof obj !== 'object') continue;
        for (const [pkg, range] of Object.entries(obj)) {
          const version = cleanVer(range);
          if (version) deps.push({ ecosystem: 'npm', name: pkg, version });
        }
      }
    } catch (_) { return []; }
  } else if (name.endsWith('requirements.txt')) {
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.replace(/#.*$/, '').trim();
      const m = /^([A-Za-z0-9_.-]+)\s*==\s*([A-Za-z0-9._+-]+)/.exec(line);
      if (m) deps.push({ ecosystem: 'PyPI', name: m[1], version: m[2] });
    }
  } else if (name.endsWith('go.mod')) {
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.replace(/\/\/.*$/, '').trim();
      const m = /^([a-z0-9.-]+\/[^\s]+)\s+v([0-9]+\.[0-9]+\.[0-9]+[^\s]*)$/i.exec(line);
      if (m) deps.push({ ecosystem: 'Go', name: m[1], version: m[2] });
    }
  }
  const seen = new Set();
  return deps.filter((d) => { const k = d.ecosystem + ':' + d.name + '@' + d.version; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, MAX_DEPS);
}

export function checkPackageRisks(packageJsonText, uri = 'package.json') {
  const findings = [];
  let j; try { j = JSON.parse(String(packageJsonText || '')); } catch (_) { return findings; }
  const scripts = j && j.scripts && typeof j.scripts === 'object' ? j.scripts : {};
  for (const hook of LIFECYCLE_HOOKS) {
    if (typeof scripts[hook] === 'string' && scripts[hook].trim()) {
      findings.push({ line: 1, kind: 'risk', rule: 'dep-lifecycle-script', uri, message: 'Package defines "' + hook + '" script, which runs automatically on install.' });
    }
  }
  for (const sec of ['dependencies', 'devDependencies']) {
    const obj = j && j[sec];
    if (!obj || typeof obj !== 'object') continue;
    for (const [pkg, range] of Object.entries(obj)) {
      const v = String(range || '').trim();
      if (v === '*' || v === 'latest') {
        findings.push({ line: 1, kind: 'risk', rule: 'dep-unpinned-range', uri, message: pkg + ' uses unpinned version "' + v + '". Pin an exact or semver range.' });
      } else if (/^(?:http:|git\+http:)/i.test(v)) {
        findings.push({ line: 1, kind: 'risk', rule: 'dep-insecure-source', uri, message: pkg + ' is fetched over unencrypted HTTP (' + v.slice(0, 60) + ').' });
      }
    }
  }
  return findings;
}

export async function checkDependencies(deps, { fetchFn = fetch, uri = 'package-lock.json', timeoutMs = 8000 } = {}) {
  const list = Array.isArray(deps) ? deps.filter((d) => d && d.ecosystem && d.name && d.version).slice(0, MAX_DEPS) : [];
  if (!list.length) return { ok: true, checked: 0, findings: [] };
  const queries = list.map((d) => ({ package: { name: d.name, ecosystem: d.ecosystem }, version: d.version }));
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  let r;
  try {
    r = await fetchFn(OSV_BATCH_URL, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', 'user-agent': 'Verse/1 (https://a-to-mind.com; dependency scanner)' }, body: JSON.stringify({ queries }) });
  } catch (_) { clearTimeout(timer); return { ok: false, checked: list.length, error: ctl.signal.aborted ? 'OSV query timed out' : 'OSV unreachable', findings: [] }; }
  clearTimeout(timer);
  if (!r.ok) return { ok: false, checked: list.length, error: 'OSV answered ' + r.status, findings: [] };
  const body = await r.json().catch(() => null);
  const results = body && Array.isArray(body.results) ? body.results : [];
  const findings = [];
  for (let i = 0; i < list.length; i++) {
    const dep = list[i], vulns = results[i] && Array.isArray(results[i].vulns) ? results[i].vulns : [];
    for (const v of vulns) {
      const id = String((v && v.id) || 'OSV-UNKNOWN');
      const summary = String((v && v.summary) || 'Known vulnerability').slice(0, 180);
      findings.push({ line: 1, kind: 'bug', rule: id, uri, dependency: dep.name + '@' + dep.version, ecosystem: dep.ecosystem, message: dep.ecosystem + ' ' + dep.name + '@' + dep.version + ' affected by ' + id + ': ' + summary });
    }
  }
  return { ok: true, checked: list.length, findings };
}
