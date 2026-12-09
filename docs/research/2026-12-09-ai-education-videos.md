# AI education videos (2026-12-09)

Notes saved verbatim, one section per video, so Verse can keep them and build what it does not already have.

## Agentic Payments Platforms

- Agentic payments: infrastructure letting AI agents find, buy and pay on a user's behalf, within permissions and spending limits.
- Ranked top 5: 5 Mastercard Agent Pay and Agent Pay for Machines (AP4M, machine-to-machine); 4 Visa Intelligent Commerce with Trusted Agent Protocol (TAP), cryptographic agent verification for merchants; 3 Google Agent Payments Protocol (AP2), verifiable intent, donated to the FIDO alliance in 2026; 2 Coinbase agentic wallets (hold USDC, send funds) and the x402 payment protocol; 1 Stripe Agentic Commerce Suite, a single integration for agent discovery and checkout, using shared payment tokens that hide customer credentials.

## 90-Day Python Plan for AI Engineers

- Days 1-30: core Python in the browser (variables, lists, dictionaries, loops, functions, modules, files, try/except); skip classes, decorators, generators.
- Days 31-60: call model APIs, JSON and structured outputs with Pydantic, HTTP, environment secrets, retries, embeddings; project: semantic search/RAG over your own notes.
- Days 61-90: UV, a real IDE, Git, classes, type hints, asyncio, pytest, FastAPI; project: a deployed RAG assistant with a public link.
- Advice: use AI tools like Claude or Copilot as a tutor, not for mass code generation, while learning.
- Sponsored DataCamp tracks: Python Programming Fundamentals (4 courses, about 16 hours) and Associate AI Engineer for Developers (10 courses, about 29 hours).

## General Python Learning Path

- Main mistake: learning everything at once. Master fundamentals, then pick one direction and go deep for 3-6 months.
- Order: fundamentals, OOP (classes, inheritance, dunder methods), modules/packages/virtual environments, pick a specialization, build projects.
- Build projects slightly above your skill level and finish them; one completed project beats five half-finished ones.
- Underrated skills: reading others' code, using a debugger, pytest testing, Git beyond basics, terminal comfort.

## AI Agent Frameworks Compared

- The same coding agent (list, read, write files, run commands) built in CrewAI, OpenAI Agents SDK and LangGraph.
- CrewAI: simplest; agents are described by role, goal and backstory; good for prototypes, demos and internal tools; lacks native guardrails and restart survival.
- OpenAI Agents SDK: middle ground; you manage sessions (for example SQLite); built-in handoffs and guardrails; suits many real products.
- LangGraph: most complex but most controllable; nodes, edges, state, checkpoints, human-in-the-loop; best for production.
- Typed parameters and return values matter because frameworks pass function schemas to the model for tool calling.

## Production AI Agents with Agent Span

- Production needs: durability, retries, human in the loop, observability, long-running tasks, scaling, testing.
- Agent Span (likely from Orkes) is a free open-source server handling state, queueing, retries and a dashboard; workers connect to it.
- Provider API keys can be stored on the server rather than in worker code; it connects to LangGraph, the OpenAI SDK and Google ADK.

## MCP Servers and Authentication

- An MCP server is a program exposing functions an AI model may call; clients like Claude, Cursor and ChatGPT discover and call them via JSON.
- Local servers run as STDIO subprocesses; remote servers run over HTTP with a URL and need access control.
- Audits reportedly found about a quarter of public MCP servers lack authentication; most others use shared static API keys that can't be revoked per agent.
- The MCP spec references OAuth 2.1 with PKCE: the server returns 401 with an authorization server URL, and tokens carry the user ID and scopes like notes:read and notes:write.
- The demo was built with FastMCP, with auth added via Descope's agentic identity hub (login, consent, dynamic client registration); remote URLs need the /mcp suffix.

## Hermes Agent 1.0.0 Release

- Nous Research's open-source Hermes agent is out of beta (Olympus release): over 20,000 commits and about 2,300 contributors since 0.23.
- Setup asks one question; a free model trial needs no account or API key but is offered once per user per computer.
- It runs in the background after reboot; channels connect without restart; updates wait for work to finish; new installers make updates about 50x faster.
- New inbox for routine results, group chats on the gateway with bots from multiple machines, and Hermes Cloud with backup and transfer.
- Cloud agents can act on the local computer only when enabled; off by default, with ask-every-time approval recommended.
- Efficiency: prompt cache management for about 15% leaner API use, about 2,600 fewer tokens per request.
- Safety: unattended runs refuse to merge code, publish releases or push to main; the plugin catalog (Hermes Market) has over 2,900 entries.

## Hermes Redesign Terminology

- Renames: sessions to chats, profiles/bots to agents, plugins and skills to Hermes Market, artifacts to library, cron jobs to routines, gateways to machines.
- Projects and chats nest under each agent, so you can work with several agents at once; the classic layout is still in settings.
- Existing users should download the new installer instead of pressing update, to get faster future updates.
