// Per-key MCP scopes for /api/mcp, in the style of a connector that lets the holder tick allowed
// actions (read-only vs write) when the key is minted. Pure: the route stores the scopes next to
// the key and asks allowTool before a call. No key still sees only Verse's public read-only tools.
// Tests: tools/mcp-scopes.test.mjs.

export const SCOPE = Object.freeze({ read: 'read', write: 'write' });
export const SCOPES = Object.freeze([SCOPE.read, SCOPE.write]);

/** unique valid scopes, dropping anything unknown. An empty list means no tools. Pure. */
export function parseScopes(list) {
  const raw = Array.isArray(list) ? list : typeof list === 'string' ? list.split(/[,\s]+/) : [];
  const out = [];
  for (const x of raw) {
    const s = String(x || '').trim().toLowerCase();
    if (SCOPES.includes(s) && !out.includes(s)) out.push(s);
  }
  return out;
}

/** the default for a newly minted key: read-only, matching today's public /api/mcp. Pure. */
export const defaultScopes = () => [SCOPE.read];

/** whether a listed tool may run under these scopes. A tool is write when it is not marked
 *  read-only (annotations.readOnlyHint === true). Pure. */
export function toolAllowed(tool, scopes) {
  const have = new Set(parseScopes(scopes));
  if (!tool || !tool.name) return false;
  const readOnly = !!(tool.annotations && tool.annotations.readOnlyHint === true);
  if (readOnly) return have.has(SCOPE.read) || have.has(SCOPE.write);
  return have.has(SCOPE.write);
}

/** tools/list filtered to what this key may call. Pure. */
export const toolsFor = (tools, scopes) => (Array.isArray(tools) ? tools : []).filter((t) => toolAllowed(t, scopes));
