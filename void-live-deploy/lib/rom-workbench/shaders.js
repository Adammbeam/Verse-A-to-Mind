// verse-rom-workbench: every shader the WebGL2 renderer runs, in menu order.
import { fragment } from './shaders-common.js';
import { BASIC } from './shaders-basic.js';
import { REAL } from './shaders-real.js';
// Real-Life is a pipeline, not one fragment shader: photo.js runs its two passes (the photo-textured picture), and fallback names the
// single-pass shader that draws instead when the passes cannot run or the phone cannot keep up. That one stays in the menu as Real-Life Lite.
export const PHOTO = { 'real-life': { name: 'Photo Real-Life', gated: true, pipeline: 'photo', fallback: 'real-life-lite' } };
export const PROGRAMS = { ...BASIC, ...REAL, ...PHOTO };
export const ORDER = ['original', 'real-life', 'real-life-lite', 'claymation', 'crt', 'cel', 'comic-ink', 'neon', 'plush'];
export const fragmentOf = (id) => (PROGRAMS[id] && PROGRAMS[id].body ? fragment(PROGRAMS[id].body) : null);
