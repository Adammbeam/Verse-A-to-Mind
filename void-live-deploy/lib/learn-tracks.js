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
];

/** flat week rows for the 90-day track, in order. Pure. */
export function weeksOf(tracks = TRACKS) {
  const course = tracks.find((t) => t.id === 'python-ai-90');
  return (course && course.phases || []).flatMap((p) => p.weeks.map((w) => ({ ...w, days: p.days, phase: p.title })));
}
