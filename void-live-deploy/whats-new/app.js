const summary = document.querySelector('#summary');
const list = document.querySelector('#lines');
const days = new URLSearchParams(location.search).get('days') || '7';
function item(text) { const li = document.createElement('li'); li.textContent = text; return li; }
fetch('/api/whats-new?days=' + encodeURIComponent(days)).then((r) => r.ok ? r.json() : null).then((body) => {
  if (!body) return;
  summary.textContent = body.summary || summary.textContent;
  const lines = Array.isArray(body.lines) ? body.lines : [];
  if (!lines.length) return;
  const groups = Array.isArray(body.groups) ? body.groups.filter((g) => g && Array.isArray(g.lines) && g.lines.length) : [];
  list.textContent = '';
  if (!groups.length) { list.classList.remove('grouped'); for (const line of lines) list.appendChild(item(line)); return; }
  list.classList.add('grouped');
  for (const g of groups) {
    const li = document.createElement('li'), h = document.createElement('h2'), ul = document.createElement('ul');
    li.className = 'vg';
    h.textContent = g.heading || ('Verse ' + g.version + ' · ' + (g.day || ''));
    for (const line of g.lines) ul.appendChild(item(line));
    li.append(h, ul);
    list.appendChild(li);
  }
}).catch(() => {});
