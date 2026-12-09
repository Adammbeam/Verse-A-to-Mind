# AI coding tools and multi-agent design (2026-12-09)

Notes saved verbatim, one section per video, so Verse can keep them and build what it does not already have.

AI coding tools split into three categories (coding agents, from-scratch app builders, existing-codebase tools like Base 44); multi-agent systems work best with many readers, one writer, and a trusted checker.

## Three Categories of AI Coding Tools

- "Which AI coding tool should I use?" is the wrong question: three separate tool groups get lumped together.
- Coding agents (Claude Code, Cursor, Codex) assume developer skills: terminal, Git, cloned repo, dependencies, environment variables, CI/CD.
  - Can refactor across 50 files, chase bugs, write tests, deploy
  - The learning curve is mostly everything around the AI
- From-scratch app builders (Lovable, Bolt, V0) handle the front end, back end, database and hosting; great for greenfield work and quick demos.
- Builders struggle with existing products; Bolt and V0 can import a GitHub repo, but they work best on apps born inside them.
- Existing-codebase tools for non-developers (for example Base 44) connect a GitHub repo, take plain-English changes, show a live preview, and output a pull request.
- Base 44 sponsored the video; the comparison frames the tools as doing different jobs, not one being better.

## Same-Task Comparison: Sort Ideas by Score

- Test task: add a newest/highest-score sort to the Ideas inbox of a YouTube CMS demo; the back end endpoints already support it.
- Cursor delivered a precise result, but required cloning, Python and npm installs, fixing a port conflict, then branching, committing and opening a PR manually.
- Lovable can't connect an existing GitHub repo (per its docs); it imports only via zip or website URL, so the page was rebuilt as a separate project.
  - The result would need an engineer to port it into the real project and CI/CD
- The Base 44 walkthrough began by connecting GitHub through Base code, but the transcript cut off before results.

## Unrelated Clips: Happy One and Firecrawl

- Happy One video model: up to 45-second videos, up to 70 references, multilingual dialogue; a 20-second 1080p video costs 105 credits vs 320 for Seedance 2.5.
- Firecrawl search returns page content as markdown, solving a Claude task faster and with fewer calls than Claude's 10 search/fetch calls.
- Firecrawl scrape runs a real browser for JavaScript-heavy pages, and offers JSON, screenshots, branding formats, and saved logged-in profiles via a remote browser.

## Multi-Agent System Design

- Google and MIT tested 260 setups: the average agent team matched one agent; boss-led teams gained about 81% on financial analysis but lost 39% to 70% on sequential planning.
- A Berkeley study of seven frameworks found failure rates of 41% to almost 87%, mostly from system design and agents falling out of step.
- Core rule: many agents can read, one agent writes. Cognition's flappy bird example failed because two agents wrote in parallel.
- Five patterns that work:
  - Fan out then gather (Anthropic research, about 15 times the tokens, beat a single agent by 90%)
  - Writer plus context-free checker (Cognition review agent, about two bugs per PR)
  - Planner/worker hierarchy (Cursor built a browser, over a million lines in about a week)
  - Handoff to specialists; test-as-orchestrator (16 agents wrote a C compiler using GCC as reference)
- Before building a team ask: can the work be read in parallel, who is the one writer per piece, and what checks the result?
