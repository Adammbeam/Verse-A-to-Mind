const summary = document.querySelector('#summary');
const list = document.querySelector('#lines');
const days = new URLSearchParams(location.search).get('days') || '7';
fetch('/api/whats-new?days=' + encodeURIComponent(days)).then((r) => r.ok ? r.json() : null).then((body) => {
  if (!body) return;
  summary.textContent = body.summary || summary.textContent;
  const lines = Array.isArray(body.lines) ? body.lines : [];
  if (!lines.length) return;
  list.textContent = '';
  for (const line of lines) {
    const li = document.createElement('li');
    li.textContent = line;
    list.appendChild(li);
  }
}).catch(() => {});
