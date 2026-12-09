// Fill the inbox from /api/routine-inbox. Text only. A miss leaves the sentence that was already on the page.
const list = document.querySelector('#results');
if (list) {
  fetch('/api/routine-inbox').then((r) => (r.ok ? r.json() : null)).then((body) => {
    const rows = body && Array.isArray(body.results) ? body.results : [];
    if (!rows.length) return;
    list.textContent = '';
    for (const row of rows) {
      const li = document.createElement('li');
      li.textContent = [row.at, row.name, row.ok ? 'finished' : 'failed', row.trigger].filter(Boolean).join(' · ');
      list.appendChild(li);
    }
  }).catch(() => {});
}
