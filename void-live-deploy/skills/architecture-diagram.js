/**
 * architecture-diagram skill — interactive SVG system architecture diagram builder.
 * Visitors describe systems and connections in text (A -> B, C), edit live, export SVG or the buildable spec.
 * Offline. Empty surface stays empty.
 * Recovered from the older repo's open pull request helper/architecture-diagram. The label escape is a real escape.
 */
export function isArchDiagram(text) {
  const t = String(text || '').trim().replace(/[?!.]+$/, '');
  return /^(?:architecture|arch|system)\s+diagram\b/i.test(t)
    || /^(?:system\s+architecture|architecture\s+diagram)\b/i.test(t)
    || /^(?:draw|make|show|build)\s+(?:an?\s+)?(?:architecture|system)\s+diagram/i.test(t)
    || /^(?:architecture|system)\s+diagram\s+(?:for|of|:)/i.test(t);
}

export function subjectOf(text) {
  const m = String(text || '').match(/(?:for|of|:)\s*(.+)/i);
  const s = m ? m[1].trim().replace(/[?!.]+$/, '') : '';
  return s.length >= 2 ? s.slice(0, 80) : '';
}

export function defaultSpec(subject) {
  const base = subject || 'Client';
  return base + ' -> Verse intake -> System slice -> Monitors -> Handoff';
}

function parseSpec(spec) {
  const edges = [];
  const nodes = [];
  const seen = new Set();
  const add = (n) => {
    const label = String(n || '').trim().slice(0, 32);
    if (!label) return '';
    if (!seen.has(label)) { seen.add(label); nodes.push(label); }
    return label;
  };
  for (const line of String(spec || '').split(/[,;\n]/)) {
    const parts = line.split(/\s*(?:->|=>|→|-->)\s*/).map((s) => s.trim()).filter(Boolean);
    for (let i = 0; i < parts.length; i++) add(parts[i]);
    for (let i = 0; i + 1 < parts.length; i++) {
      const a = add(parts[i]), b = add(parts[i + 1]);
      if (a && b && a !== b) edges.push([a, b]);
    }
  }
  return { nodes, edges };
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderSvg({ nodes, edges }) {
  if (!nodes.length) return '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="80"></svg>';
  const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(nodes.length))));
  const bw = 140, bh = 40, gx = 40, gy = 30, pad = 20;
  const pos = new Map();
  nodes.forEach((n, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    pos.set(n, { x: pad + col * (bw + gx), y: pad + row * (bh + gy) });
  });
  const W = pad * 2 + cols * bw + (cols - 1) * gx;
  const rows = Math.ceil(nodes.length / cols);
  const H = pad * 2 + rows * bh + Math.max(0, rows - 1) * gy;
  const lines = edges.map(([a, b]) => {
    const p1 = pos.get(a), p2 = pos.get(b);
    if (!p1 || !p2) return '';
    const x1 = p1.x + bw / 2, y1 = p1.y + bh / 2;
    const x2 = p2.x + bw / 2, y2 = p2.y + bh / 2;
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#7aa2ff" stroke-width="2" marker-end="url(#ad-arrow)"/>';
  }).join('');
  const boxes = nodes.map((n) => {
    const p = pos.get(n);
    return '<g><rect x="' + p.x + '" y="' + p.y + '" width="' + bw + '" height="' + bh + '" rx="8" fill="#1b2238" stroke="#7aa2ff" stroke-width="1.5"/>'
      + '<text x="' + (p.x + bw / 2) + '" y="' + (p.y + bh / 2 + 5) + '" text-anchor="middle" fill="#eef2ff" font-family="system-ui,sans-serif" font-size="12">' + esc(n) + '</text></g>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" style="max-width:100%;height:auto;display:block">'
    + '<defs><marker id="ad-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#7aa2ff"/></marker></defs>'
    + lines + boxes + '</svg>';
}

async function run(text, api) {
  const { showPage, esc: apiEsc } = api;
  const start = defaultSpec(subjectOf(text));
  const el = showPage((p) => {
    p.innerHTML = '<h2>Architecture diagram</h2>'
      + '<p class="sub">Describe systems and connections. Edit the spec; the diagram updates. Export SVG or the buildable text spec.</p>'
      + '<div style="margin:8px 0"><textarea id="ad-in" rows="4" aria-label="Architecture spec" style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:inherit;font:13px ui-monospace,monospace">' + apiEsc(start) + '</textarea></div>'
      + '<div id="ad-svg" style="padding:8px;border-radius:10px;background:rgba(255,255,255,.04);overflow:auto;min-height:80px"></div>'
      + '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">'
      + '<button id="ad-dl-svg" type="button" style="padding:5px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.24);background:transparent;color:inherit;cursor:pointer;font-size:13px">Download SVG</button>'
      + '<button id="ad-dl-spec" type="button" style="padding:5px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.24);background:transparent;color:inherit;cursor:pointer;font-size:13px">Download spec</button>'
      + '</div>'
      + '<div class="src">Live architecture diagram. Separate steps with -&gt; and branches with commas.</div>';
  });
  const inp = el && el.querySelector && el.querySelector('#ad-in');
  const box = el && el.querySelector && el.querySelector('#ad-svg');
  const dlSvg = el && el.querySelector && el.querySelector('#ad-dl-svg');
  const dlSpec = el && el.querySelector && el.querySelector('#ad-dl-spec');
  if (!inp || !box) return 'architecture-diagram';
  let latestSvg = '';
  const paint = () => {
    latestSvg = renderSvg(parseSpec(inp.value));
    box.innerHTML = latestSvg; // void-review: ok (renderSvg escapes every label before this SVG is assigned)
  };
  inp.addEventListener('input', paint);
  if (dlSvg) dlSvg.addEventListener('click', () => {
    const blob = new Blob([latestSvg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'architecture.svg';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  if (dlSpec) dlSpec.addEventListener('click', () => {
    const blob = new Blob([inp.value], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'architecture-spec.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  paint();
  return 'architecture-diagram';
}

export default {
  name: 'architecture-diagram',
  examples: [
    'architecture diagram for client onboarding',
    'system architecture: Client -> Verse -> Monitors -> Handoff',
    'draw an architecture diagram for the support flow',
    'make a system diagram for invoice reminders',
  ],
  nearMisses: ['what is architecture', 'flowchart for onboarding', 'system design for onboarding', 'draw a diagram'],
  match(lower, text) { return isArchDiagram(text || lower); },
  run,
  suite() {
    const ok = this.examples.every(isArchDiagram) && !this.nearMisses.some(isArchDiagram);
    return { ok, got: ok ? 'match works' : 'match broke' };
  },
};
