// Beacon Keeper, part one: Lumen Station's fourteen rooms and everything in them. The puzzles and the ending are in
// world-rules.js. Original story and text for Verse; nothing here is taken from any other game.

const room = (name, short, xy, words, desc, exits, extra = {}) => ({ name, short, xy, words, desc, exits, ...extra });
const thing = (name, words, desc, loc, extra = {}) => ({ name, words, desc, loc, ...extra });
const scenery = (name, words, desc, loc, extra = {}) => thing(name, words, desc, loc, { fixed: true, scenery: true, ...extra });

export const INTRO = [
  'BEACON KEEPER', 'A Verse adventure in the spirit of the Kaypro II. Type HELP for commands and HINT if you are stuck.', '',
  'Lumen Station is a small, warm lighthouse in the dark between stars. The old Keeper has retired to a farm on a green planet and left the Beacon to you, and the Beacon has gone dim. Little ships are out there looking for home. Time to light it up.', '',
].join('\n');

export const HELP = [
  'GO by typing a direction: N S E W U D, or "go north". LOOK (L) shows the room, EXAMINE (X) a thing, INVENTORY (I) what you carry.',
  'TAKE, DROP, OPEN, CLOSE, PUT X IN Y, GIVE X TO Y, WEAR, READ, PUSH, PULL, CLEAN, UNSCREW X WITH Y, FOCUS, CLIMB, PET, WAVE, PLAY.',
  'Say several things at once: "take fern. north". TAKE ALL works. IT means the last thing you named. AGAIN (G) repeats, UNDO steps back.',
  'HINT gives a nudge, and again for more; it costs nothing. MAP draws the station. SCORE shows your rank. SAVE and LOAD keep a slot; the game also saves itself.',
  'Misspell a word and the game will ask "Did you mean...?". Answer Y.',
].join('\n');

export const RANKS = [[0, 'Dock Visitor'], [20, 'Station Helper'], [50, 'Apprentice Keeper'], [80, 'Station Keeper'], [100, 'Beacon Keeper']];

export const ROOMS = {
  dock: room('Dock Ring', 'Dock', [0, 3], ['dock', 'ring'], 'Your little pod, the Pebble, sits snug in its cradle, still ticking as it cools. A friendly noticeboard glows beside the hatch. The Commons is north, the galley smells of toast to the east, and a round door south leads to your bunk.', { north: 'commons', east: 'galley', south: 'bunk' }),
  commons: room('The Commons', 'Commons', [0, 2], ['commons', 'hub'], 'A round, sunlit hub with a small fountain whose water rises in lazy silver blobs and drifts back down. Doors lead everywhere: the dock to the south, stairs up to the Dome north, the workshop west, the greenhouse east.', { south: 'dock', north: 'dome', west: 'workshop', east: 'greenhouse' }),
  dome: room('Observatory Dome', 'Dome', [0, 1], ['dome', 'observatory'], 'A glass dome open to the stars. A big brass telescope stands in the middle. A spiral stair climbs up to the Beacon room, the Library is west, a glass walkway runs east, and the Commons is back south.', { south: 'commons', east: 'glasswalk', west: 'library', up: 'beacon' }),
  beacon: room('The Beacon Room', 'Beacon', [0, 0], ['beacon', 'room'], (c) => 'At the very top of the station stands the Beacon: a tall cabinet of brass and glass with four sockets labelled LENS, CRYSTAL, CELL and FORK, and a big green lever on its side. ' + (c.socketText ? c.socketText() : '') + 'The stair winds down to the Dome.', { down: 'dome' }),
  library: room('The Library', 'Library', [-1, 1], ['library', 'books'], 'Round shelves of star charts, paper books and one very comfortable beanbag. One tall shelf glows faintly, far above your head. The Dome is east and the Workshop is south.', { east: 'dome', south: 'workshop' }),
  workshop: room('The Workshop', 'Workshop', [-1, 2], ['workshop', 'shop'], 'Benches, hooks and a hundred small drawers of useful things, each one labelled in cheerful handwriting. The Library is north, the Commons east, a round door west opens on the Spin Hall, and a hatch south leads to the Storage Bay.', { north: 'library', east: 'commons', west: 'spin', south: 'storage' }),
  storage: room('Storage Bay', 'Storage', [-1, 3], ['storage', 'bay'], 'Crates and shelves, labelled in the old Keeper\'s round handwriting. A tall folding ladder leans against the wall. The hatch back to the Workshop is north.', { north: 'workshop' }, { dark: true, darkText: 'It is dark in here, properly and cozily dark. You can feel a hatch behind you, back to the north. Something glowing would help.' }),
  spin: room('Spin Hall', 'Spin Hall', [-2, 2], ['spin', 'hall'], 'A big drum of a room, turning just enough to keep your feet near the floor. The gravity is so gentle that anything you drop drifts down slowly like a feather. The Workshop is east and the Quiet Room is south.', { east: 'workshop', south: 'music' }),
  music: room('The Quiet Room', 'Quiet', [-2, 3], ['quiet', 'room'], 'A small padded room where the station keeps its quiet. A music box the size of a bread bin sits on a velvet stool, its lid shut. Three round buttons on the front are labelled SOL, LYRA and VEGA. The Spin Hall is north.', { north: 'spin' }),
  greenhouse: room('The Greenhouse', 'Greenhouse', [1, 2], ['greenhouse', 'garden'], 'Warm, damp and full of leaves. Glow-ferns light the paths in soft blue. A sunbeam slants through the glass onto a vent in the floor. A net hangs from a hook by the door. The Commons is west, the galley south, the Glass Walk north, and a warm door east leads to the Boiler Nook.', { west: 'commons', south: 'galley', north: 'glasswalk', east: 'boiler' }),
  galley: room('The Galley', 'Galley', [1, 3], ['galley', 'kitchen'], 'A snug kitchen where something is always about to be toast. A small kettle ticks on its stand and a cupboard drawer is set into the counter. The Dock is west and the Greenhouse north.', { west: 'dock', north: 'greenhouse' }),
  boiler: room('Boiler Nook', 'Boiler', [2, 2], ['boiler', 'nook'], 'A small warm room around a humming, glowing machine that keeps the whole station cozy. Set into its side, shimmering with heat, is a fat power cell. The Greenhouse is west.', { west: 'greenhouse' }),
  glasswalk: room('The Glass Walk', 'Glass Walk', [1, 1], ['walk', 'glass'], 'A long curved corridor with a glass wall and nothing beyond it but stars. Far off, tiny lights drift: the little ships, waiting for the Beacon. The Greenhouse is south and the Dome west.', { south: 'greenhouse', west: 'dome' }),
  bunk: room('Your Bunk', 'Bunk', [0, 4], ['bunk', 'cabin'], 'A cozy cabin with a round window, a bed you could get used to, and a shelf of the old Keeper\'s things. Everything is lightly floating. The Dock is north.', { north: 'dock' }),
};

export const ITEMS = {
  pod: scenery('pod', ['pod', 'pebble', 'ship'], 'The Pebble: small, round, and very pleased to have brought you here.', 'dock'),
  board: scenery('noticeboard', ['noticeboard', 'board', 'notice', 'sign'], 'It glows with a welcome message. You could READ it.', 'dock', { text: 'WELCOME, NEW KEEPER! The Beacon needs four things to shine: a clear LENS, a warm power CELL, a bright CRYSTAL and the old tuning FORK. Everything is somewhere on the station. Put them in the Beacon, then pull the lever. Be kind to the cat.' }),
  fountain: scenery('fountain', ['fountain', 'water', 'blobs'], 'Silver blobs of water rise, wobble, and drift back down. Very soothing.', 'commons'),
  telescope: thing('telescope', ['telescope', 'scope'], (c) => 'A fine old brass telescope. ' + (c.flag('clean') ? 'Its lens is spotless. ' : 'Its lens is dusty. ') + (c.flag('ringed') ? 'A brass focusing ring sits snug around it.' : 'It wobbles loose in its mount; a focusing ring is missing from the front.'), 'dome', { fixed: true, scenery: true }),
  lens: thing('lens', ['lens', 'glass'], (c) => 'The telescope\'s big lens. ' + (c.flag('clean') ? 'It is spotless. ' : 'It is caked in dust. ') + (c.flag('ringed') ? 'Its focusing ring is fitted.' : 'It has no focusing ring and wobbles in the mount.'), 'dome', { unlisted: true }),
  beacon: thing('Beacon', ['beacon', 'cabinet', 'sockets'], (c) => 'A tall cabinet of brass and glass with four sockets: LENS, CRYSTAL, CELL, FORK. ' + (c.socketText ? c.socketText() : ''), 'beacon', { fixed: true, scenery: true, container: true, open: true }),
  lever: scenery('lever', ['lever', 'green'], 'A big green lever. It looks very pleased to be pulled, once the Beacon has everything it needs.', 'beacon'),
  shelf: scenery('high shelf', ['shelf', 'shelves'], 'The glowing shelf is far above you. Something flat and book-shaped lies on it.', 'library'),
  beanbag: scenery('beanbag', ['beanbag', 'bag', 'seat'], 'It sighs when you look at it. You resist the urge to nap.', 'library'),
  atlas: thing('star atlas', ['atlas', 'book', 'star'], 'A big, creased atlas of the nearby stars. Someone has left a bookmark in it. You could READ it.', 'library', { unlisted: true }),
  screwdriver: thing('screwdriver', ['screwdriver', 'driver', 'small'], 'A small, well-loved screwdriver with a worn blue handle.', 'workshop'),
  bench: scenery('workbench', ['bench', 'workbench', 'drawers', 'hooks'], 'Tidy as a whistle. Everything useful has been taken from it already, except the screwdriver.', 'workshop'),
  ladder: thing('folding ladder', ['ladder', 'folding'], 'A tall folding ladder that is lighter than it looks.', 'storage'),
  crates: scenery('crates', ['crates', 'crate', 'shelves'], 'Labelled SPARE SOCKS, SPARE SOCKS and, mysteriously, NOT SOCKS. You leave them alone.', 'storage'),
  ring: thing('brass ring', ['ring', 'brass', 'focusing'], 'A brass ring about the size of a bracelet, with fine threads on the inside. It looks made to fit a lens.', 'spin', { listed: (c) => (c.S.loc.ring === 'spin' ? 'A brass ring drifts near the ceiling, turning slowly, just out of reach.' : 'A brass ring lies on the floor.') }),
  box: thing('music box', ['box', 'music', 'musicbox'], (c) => 'A music box with three buttons: SOL, LYRA and VEGA. ' + (c.flag('tuned') ? 'Its lid is open.' : 'Its lid is shut.'), 'music', { fixed: true, scenery: true, container: true, openable: true }),
  sol: scenery('SOL button', ['sol', 'button', 'buttons', 'sun'], 'A round button marked SOL.', 'music'),
  lyra: scenery('LYRA button', ['lyra', 'button', 'buttons'], 'A round button marked LYRA.', 'music'),
  vega: scenery('VEGA button', ['vega', 'button', 'buttons'], 'A round button marked VEGA.', 'music'),
  fork: thing('tuning fork', ['fork', 'tuning'], 'A small silver tuning fork. It hums faintly on its own, which is either magic or manners.', 'in:box'),
  fern: thing('glow-fern', ['fern', 'glow-fern', 'glow', 'plant'], 'A little potted fern that glows a soft blue. It is warm and seems happy to come along.', 'greenhouse', { light: true }),
  net: thing('net', ['net', 'butterfly', 'hook'], 'A butterfly net on a long handle, handy for things that float.', 'greenhouse'),
  cat: thing('Biscuit', ['cat', 'biscuit', 'ginger', 'kitten'], (c) => (c.flag('fed') ? 'Biscuit is a round ginger cat with an opinion about everything, currently a very good one.' : 'A round ginger cat asleep on the floor vent, nose tucked under a paw. A tag on her collar says BISCUIT.'), 'greenhouse', { proper: true, fixed: true, fixedMsg: 'Biscuit lets you know that she is not luggage.', listed: (c) => (c.flag('fed') ? 'Biscuit is curled in the sunbeam beside the vent, purring.' : 'A ginger cat sleeps on the floor vent in the sunbeam.') }),
  grille: scenery('grille', ['grille', 'vent', 'screws'], (c) => (c.flag('fed') ? 'A square floor grille held down by four little screws. Something small glints underneath.' : 'A floor grille, mostly hidden under a ginger cat.'), 'greenhouse'),
  crystal: thing('crystal', ['crystal', 'gem'], 'A palm-sized crystal that holds a little light inside it, like a captured dawn.', 'nowhere'),
  drawer: scenery('drawer', ['drawer', 'cupboard', 'counter'], 'A drawer in the counter.', 'galley', { container: true, openable: true }),
  mittens: thing('oven mittens', ['mittens', 'mitts', 'oven', 'woolly'], 'Thick, woolly oven mittens with a pattern of tiny comets.', 'in:drawer', { wearable: true, plural: true }),
  tin: thing('tin of sardines', ['tin', 'sardines', 'fish', 'sardine', 'can'], 'A tin of moon-sardines, the good kind. The lid is already peeled back.', 'galley'),
  kettle: scenery('kettle', ['kettle', 'stand'], 'It ticks the way a kettle does when it is thinking about boiling.', 'galley'),
  boiler: scenery('boiler', ['boiler', 'machine'], 'A cheerful, glowing machine. It hums when you look at it.', 'boiler'),
  cell: thing('power cell', ['cell', 'power', 'battery'], 'A fat, humming power cell, warm as a loaf of bread.', 'boiler'),
  ships: scenery('little ships', ['ships', 'lights', 'ship', 'stars'], 'Small lights, drifting patiently. You could WAVE.', 'glasswalk'),
  bed: scenery('bed', ['bed', 'bunk', 'window', 'shelf'], 'Soft, round and very floaty. The window shows the stars.', 'bunk'),
  diary: scenery('diary', ['diary', 'journal', 'notebook'], 'The old Keeper\'s diary, left open. You could READ it.', 'bunk', { text: 'Keeper\'s diary: "I always forget which star comes first. The atlas on the high shelf reminds me; the music box only wakes in the order the atlas gives. And if I ever lose a crystal, I look where the cat sleeps. She sleeps on everything important."' }),
  cloth: thing('polishing cloth', ['cloth', 'polishing', 'rag'], 'A soft, clean cloth for polishing glass.', 'bunk'),
};
