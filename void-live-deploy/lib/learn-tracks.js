// Classroom tracks taken from the 2026-12-09 education notes (docs/research/2026-12-09-ai-education-videos.md).
// Pure data: the /learn/ page shows it, and a test checks every phase, week and project is still here.
export const TRACKS = [
  {
    id: 'python-ai-90',
    title: '90-day Python for AI engineers',
    advice: 'Use an AI tool as a tutor, not for mass code generation, while learning.',
    sponsored: [
      'Python Programming Fundamentals (4 courses, about 16 hours)',
      'Associate AI Engineer for Developers (10 courses, about 29 hours)',
    ],
    phases: [
      {
        days: '1-30',
        title: 'Core Python in the browser',
        skip: 'classes, decorators, generators',
        weeks: [
          { week: 1, topic: 'variables' },
          { week: 2, topic: 'lists and dictionaries' },
          { week: 3, topic: 'loops and functions' },
          { week: 4, topic: 'modules, files, and try/except' },
        ],
      },
      {
        days: '31-60',
        title: 'Call models and search your notes',
        project: 'semantic search and RAG over your own notes',
        weeks: [
          { week: 5, topic: 'call model APIs and JSON' },
          { week: 6, topic: 'structured outputs with Pydantic' },
          { week: 7, topic: 'HTTP, environment secrets, and retries' },
          { week: 8, topic: 'embeddings, then the notes project' },
        ],
      },
      {
        days: '61-90',
        title: 'Ship a small assistant',
        project: 'a deployed RAG assistant with a public link',
        weeks: [
          { week: 9, topic: 'UV, a real IDE, and Git' },
          { week: 10, topic: 'classes and type hints' },
          { week: 11, topic: 'asyncio and pytest' },
          { week: 12, topic: 'FastAPI, then the public assistant' },
        ],
      },
    ],
  },
  {
    id: 'python-path',
    title: 'General Python learning path',
    points: [
      'The main mistake is learning everything at once. Master fundamentals, then pick one direction and go deep for 3-6 months.',
      'Order: fundamentals, OOP (classes, inheritance, dunder methods), modules, packages and virtual environments, then one specialization, then projects.',
      'Build projects slightly above your skill level and finish them. One completed project beats five half-finished ones.',
      'Underrated skills: reading others\' code, using a debugger, pytest, Git beyond basics, and being comfortable in the terminal.',
    ],
  },
  {
    id: 'agent-frameworks',
    title: 'Agent frameworks compared',
    setup: 'The same coding agent (list, read, write files, run commands) built three ways. Typed parameters and return values matter because the framework passes the function schema to the model for tool calling.',
    frameworks: [
      { name: 'CrewAI', fit: 'Simplest. An agent is a role, a goal and a backstory. Good for prototypes, demos and internal tools. It lacks native guardrails and does not survive a restart.' },
      { name: 'OpenAI Agents SDK', fit: 'The middle ground. You manage sessions (for example SQLite). Handoffs and guardrails are built in. It suits many real products.' },
      { name: 'LangGraph', fit: 'The most complex and the most controllable. Nodes, edges, state, checkpoints and a person in the loop. Best when the agent has to run in production.' },
    ],
  },
  {
    id: 'which-coding-tool',
    title: 'Which AI coding tool?',
    groups: [
      { name: 'Coding agents', fit: 'They assume a developer: a terminal, Git, a cloned repo, dependencies, environment variables and CI. They can refactor across many files, chase a bug, write tests and deploy. Most of the learning is everything around the model.' },
      { name: 'From-scratch app builders', fit: 'They handle the front end, the back end, the database and hosting. They are a good fit for a new app and a quick demo. They struggle with a product that already exists. Some can import a repo or a zip, and they work best on apps born inside them.' },
      { name: 'Existing-codebase tools', fit: 'For someone who is not a developer. They connect a GitHub repo, take a change in plain English, show a live preview, and open a pull request. The three groups do different jobs.' },
    ],
    comparison: 'The same task, adding a newest or highest-score sort where the back end already supports it: a coding agent was precise, after a clone, installs, a port fix, and a branch, commit and pull request done by hand. A from-scratch builder that cannot attach the existing repo rebuilds the page as a separate project, which an engineer would still have to port into the real one.',
  },
  {
    id: 'multi-agent',
    title: 'Multi-agent design',
    rule: 'Many agents can read. One agent writes each piece. A checker who did not write it decides whether it lands.',
    evidence: 'Across 260 setups the average team matched a single agent. A boss-led team gained about 81% on financial analysis and lost about 39% to 70% on sequential planning. A study of seven frameworks found failure rates from 41% to almost 87%, mostly from the design and from agents falling out of step.',
    patterns: [
      'Fan out then gather: many readers, then one result. It can spend about 15 times the tokens and beat one agent by about 90% on research.',
      'Writer plus a context-free checker: the reviewer sees the diff, not the author\'s plan. One such review found about two bugs per change.',
      'Planner and worker: one plan, workers who carry it out.',
      'Handoff to specialists: each agent does the job it is built for, then passes the work on.',
      'Test as the orchestrator: the passing test, not a person\'s taste, says the work is done.',
    ],
    questions: [
      'Can the work be read in parallel?',
      'Who is the one writer per piece?',
      'What checks the result?',
    ],
  },
];

/** flat week rows for the 90-day track, in order. Pure. */
export function weeksOf(tracks = TRACKS) {
  const course = tracks.find((t) => t.id === 'python-ai-90');
  return (course && course.phases || []).flatMap((p) => p.weeks.map((w) => ({ ...w, days: p.days, phase: p.title })));
}
