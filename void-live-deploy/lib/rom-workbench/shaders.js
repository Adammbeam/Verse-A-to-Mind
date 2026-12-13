// verse-rom-workbench: every shader the WebGL2 renderer runs, in menu order.
import { fragment } from './shaders-common.js';
import { BASIC } from './shaders-basic.js';
import { REAL } from './shaders-real.js';
export const PROGRAMS = { ...BASIC, ...REAL };
export const ORDER = ['original', 'real-life', 'claymation', 'crt', 'cel', 'comic-ink', 'neon', 'plush'];
export const fragmentOf = (id) => (PROGRAMS[id] ? fragment(PROGRAMS[id].body) : null);
