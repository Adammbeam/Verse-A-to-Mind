// Verse's landing seat, off any agent machine. A cron (or POST /land) asks one Durable Object to start
// one Container. The container runs tools/verse-runner.mjs once. That file takes the code-store merge lock.
// This seat's container.running flag, plus a short boot window, stops a second start while the first is up.
// max_instances = 1 in wrangler.toml is the platform cap. Nothing here prints a secret value.
import { DurableObject } from 'cloudflare:workers';
import {
  BOOT_MS, INACTIVITY_MS, SEAT,
  containerEnv, landOnce, missingSecrets, publicLog, seatBusy, startOptions,
} from '../tools/runner-offbox.mjs';

async function readStatus(env) {
  const base = String(env.CODE_URL || 'https://a-to-mind.com/code/verse.git').replace(/\/$/, '');
  const r = await fetch(base + '/status', { headers: { authorization: 'Bearer ' + env.VOID_OWNER_TOKEN } });
  if (!r.ok) throw new Error('store status ' + r.status);
  return r.json();
}

export class VerseRunnerSeat extends DurableObject {
  async land() {
    const container = this.ctx.container;
    if (!container) return { start: false, why: 'no container configured' };
    const now = Date.now();
    const until = await this.ctx.storage.get('bootUntil');
    const running = seatBusy({ running: container.running, until, now });
    return landOnce({
      env: this.env,
      running,
      readStatus: () => readStatus(this.env),
      start: async (env) => {
        container.start({ ...startOptions(), env });
        try { await container.setInactivityTimeout(INACTIVITY_MS); }
        catch (_) { console.log(publicLog({ start: false, why: 'inactivity timeout not set' })); }
        await this.ctx.storage.put('bootUntil', Date.now() + BOOT_MS);
      },
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/land') return new Response('POST /land', { status: 405 });
    try {
      const decision = await this.land();
      return Response.json(decision);
    } catch (e) {
      return Response.json({ start: false, why: String(e && e.message || e).slice(0, 200) }, { status: 502 });
    }
  }
}

async function knock(env) {
  const missing = missingSecrets(env);
  if (missing.length) return { start: false, why: 'missing ' + missing.join(', ') };
  const r = await env.RUNNER.getByName(SEAT).fetch('https://seat/land', { method: 'POST' });
  return r.json();
}

export default {
  async scheduled(event, env, ctx) {
    const run = knock(env).then((d) => console.log(publicLog(d)), (e) => console.log(publicLog({ start: false, why: String(e && e.message || e).slice(0, 200) })));
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(run);
    await run;
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/land') return new Response('POST /land', { status: 405 });
    const got = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!env.VOID_OWNER_TOKEN || got !== env.VOID_OWNER_TOKEN) return new Response('no', { status: 401 });
    try {
      const decision = await knock(env);
      console.log(publicLog(decision));
      return Response.json(decision);
    } catch (e) {
      const why = String(e && e.message || e).slice(0, 200);
      console.log(publicLog({ start: false, why }));
      return Response.json({ start: false, why }, { status: 502 });
    }
  },
};
