// GET or POST /api/agent/pay-token: shared payment token skeleton.
// 503 "not enabled" unless AGENT_PAY_TOKENS=1. Never calls Stripe and never touches /api/store.
import { payTokenBody } from '../../../lib/agent-catalog.js';

const reply = (env) => {
  const r = payTokenBody(env);
  return Response.json(r.body, { status: r.status, headers: { 'cache-control': 'no-store' } });
};

export function onRequestGet({ env }) { return reply(env); }
export function onRequestPost({ env }) { return reply(env); }
