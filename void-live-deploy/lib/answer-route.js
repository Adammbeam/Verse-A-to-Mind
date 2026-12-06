// Which model answers a visitor's open ask right now, from /api/free's own rows (lib/free-router.js status). Workers AI (binding AI,
// no key) is answer.js's direct call and needs nothing anyone pastes; the keyed free tiers (lib/answer-free.js LLM_ENDPOINTS) are the
// failover once their one key is set, Gemini included. AGENT_PRIVATE_FREE off, false, or 0 drops Gemini and OpenRouter from a visitor's
// chain (owner and house traffic still get them). A tier the registry marks ended is not available, so it drops out. Pure.
import { privateFreeHeld, HELD_WHEN_OFF } from './agent-providers.js';
export const FAILOVER = ['groq-free', 'gemini-free', 'cerebras-free', 'openrouter-free', 'mistral-free', 'github-models'];

export function answerRoute(rows = [], { env = null, owner = false } = {}) {
  const by = Object.fromEntries((rows || []).map((r) => [r.id, r]));
  const up = (id) => !!(by[id] && by[id].available);
  const held = !owner && privateFreeHeld(env);
  const failover = FAILOVER.filter((id) => up(id) && !(held && HELD_WHEN_OFF.has(id)));
  return { model: up('workers-ai-chat') ? 'workers-ai-chat' : failover[0] || null, keyless: up('workers-ai-chat'), failover };
}
