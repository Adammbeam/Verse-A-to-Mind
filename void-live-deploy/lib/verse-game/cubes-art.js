// Verse Cubes world art for the Verse combination game: the same all-ages look as the standalone Verse Cubes (lib/cubes/art.js), so the two never drift apart.
// A dusk stone pyramid with a hooded wanderer and a lantern, foes with some menace, and a painted meadow reveal. The combination game draws its own score and lives, so the art's HUD is left off.
import { paint } from '../cubes/art.js';

export function paintCubesWorld(x, s, t, calm, vw = 480) { paint(x, s, t, [], calm, vw, false); }
