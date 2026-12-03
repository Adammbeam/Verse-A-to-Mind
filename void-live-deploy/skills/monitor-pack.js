/**
 * monitor-pack skill — propose the monitors, alerts and status checks Verse will own
 * for a business process so the client does not have to watch it.
 * Reduces client work: the card lists what is watched, how the client is told, and
 * what stays off their plate. Nothing is invented as already green. Nothing is sent.
 * "monitor pack for client onboarding", "set up monitors for the invoice reminders",
 * "what will Verse watch for the support router".
 */
export function isMonitorPack(text) {
  const t = String(text || '').trim().replace(/[?!.]+$/, '');
  return /^(?:monitor|watch)\s+pack\b/i.test(t)
    || /^(?:set\s+up|propose|make|generate)\s+(?:a\s+)?(?:monitors?|watch(?:er)?s?)\s+for\b/i.test(t)
    || /^(?:set\s+up|propose|make|generate)\s+(?:a\s+)?(?:monitor|watch)\s+(?:pack|setup|plan)\b/i.test(t)
    || /^(?:what|which)\s+(?:will|does)\s+verse\s+watch\s+for\b/i.test(t);
}

export function subjectOf(text) {
  const m = String(text || '').match(/\b(?:for|of|:)\s+(?:the\s+|my\s+|a\s+)?(.+)/i);
  const s = m ? m[1].trim() : '';
  return s.length >= 3 ? s.slice(0, 160) : 'the process';
}

// One domain per card. The first hit wins, and the list is a copy: a later card cannot
// push lines onto an earlier one, and "client" inside "weekly client reports" does not
// also take the onboarding lines.
const MONITOR_DOMAINS = [
  { test: /invoice|\bbills?\b|payment|\bremind/, lines: ['reminders sent vs paid', 'overdue count that has not been acted on'] },
  { test: /\breports?\b|\bweekly\b|\bdashboard\b/, lines: ['report generated on schedule', 'last green check age'] },
  { test: /onboard|signup|\bwelcome\b/, lines: ['onboarding steps completed vs stalled', 'welcome sequence delivery'] },
  { test: /\bsupports?\b|\btickets?\b|\binbox\b|\bemail\b|\bmessages?\b|\bcustomers?\b/, lines: ['incoming volume and unanswered age', 'confirm-line queue depth'] },
  { test: /deliver|milestone|\bprojects?\b/, lines: ['the core flow still runs', 'any step that waited past its window'] },
];
const MONITOR_FALLBACK = ['the core flow still runs', 'any step that waited past its window'];

export function suggestMonitors(subject) {
  const t = String(subject || '').toLowerCase();
  const hit = MONITOR_DOMAINS.find((d) => d.test.test(t));
  return (hit ? hit.lines : MONITOR_FALLBACK).slice();
}

function run(text, api) {
  const { showPage, esc } = api;
  const subject = subjectOf(text);
  const monitors = suggestMonitors(subject);
  showPage((el) => {
    const list = monitors.map((m) => '<li>' + esc(m) + '</li>').join('');
    el.innerHTML = '<h2>Monitor pack: ' + esc(subject) + '</h2>'
      + '<p><b>What Verse owns:</b> the watching, the alerts, and the status the client can summon. The client keeps the outcome.</p>'
      + '<h3>Monitors Verse will set up</h3><ul>' + list + '</ul>'
      + '<h3>How the client is told</h3><ul>'
      + '<li>A status ask: "system status for ' + esc(subject) + '"</li>'
      + '<li>An alert only when something needs a person (confirm line first)</li>'
      + '</ul>'
      + '<p class="sub">Nothing is painted green until a real check answers. Client does not watch dashboards.</p>'
      + '<div class="src">Source: A-to-Mind delivery practice · nothing sent</div>';
  });
  return 'monitor-pack';
}

export default {
  name: 'monitor-pack',
  examples: [
    'monitor pack for client onboarding',
    'set up monitors for the invoice reminders',
    'what will Verse watch for the support router',
    'propose a watch pack for weekly status reports',
  ],
  nearMisses: [
    'systems monitor',
    'system status for the onboarding flow',
    'what is a monitor',
    'monitor the weather',
  ],
  match(lower, text) { return isMonitorPack(text || lower); },
  run,
};
