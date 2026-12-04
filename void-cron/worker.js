// Verse's clock, off GitHub.
//
// Pages Functions cannot have a cron trigger: void-live-deploy/functions/api/catalog.js says so in its own header, and
// functions/api/automations/tick.js already says "a Cloudflare cron Worker can call the same route later". This is that Worker.
//
// Every 5 minutes it POSTs /api/automations/tick, with the owner token the workflows already use. The route runs the due automations,
// then the crew and its wants, so moving the trigger off Actions moved no logic.
// Once a day (FACTORY_CRON) it also POSTs /api/factory: the software factory (lib/factory.js) groups the day's signals (misses, misreads,
// failed actions, model errors) and files each recurring one as a build-queue job. The route is once-per-UTC-day by itself, so an extra
// knock (POST /factory below) files nothing twice.
//
//   npx wrangler secret put VOID_OWNER_TOKEN --config void-cron/wrangler.toml
//   npx wrangler deploy --config void-cron/wrangler.toml
//
// The old workflow (.github/workflows/void-tick.yml) can stay as a second knock: the tick is idempotent per rule and per window, so
// two callers make a missed one less likely, not a double run.

const TICK = 'https://a-to-mind.com/api/automations/tick';
const FACTORY = 'https://a-to-mind.com/api/factory';
const FACTORY_CRON = '17 6 * * *'; // the second cron in wrangler.toml (06:17 UTC); the route reads the 24 hours before it

async function knock(env, url = TICK) {
  const token = env.VOID_OWNER_TOKEN;
  if (!token) return { ok: false, why: 'VOID_OWNER_TOKEN is not set on this Worker' };
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: '{}',
    });
    const text = await r.text();
    return { ok: r.ok, status: r.status, body: text.slice(0, 400) };
  } catch (e) {
    return { ok: false, why: String(e && e.message ? e.message : e) };
  }
}

export default {
  /** The cron trigger. waitUntil keeps the knock alive after the event returns. */
  async scheduled(event, env, ctx) {
    const run = knock(env, event && event.cron === FACTORY_CRON ? FACTORY : TICK);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(run);
    const r = await run;
    // a failed knock is worth seeing in the Worker's logs; it is not worth failing the schedule over
    console.log('verse-cron ' + new Date(event?.scheduledTime || Date.now()).toISOString() + ': ' + JSON.stringify(r));
  },

  /** A manual knock, for proving the token works without waiting for the clock. Owner token only. */
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || !/^\/(tick|factory)$/.test(url.pathname)) return new Response('POST /tick or /factory', { status: 405 });
    const got = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!env.VOID_OWNER_TOKEN || got !== env.VOID_OWNER_TOKEN) return new Response('no', { status: 401 });
    const r = await knock(env, url.pathname === '/factory' ? FACTORY : TICK);
    return Response.json(r, { status: r.ok ? 200 : 502 });
  },
};
