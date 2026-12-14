// Beacon Keeper, part two: the puzzles, the hints and the ending. The rooms and things are in world-rooms.js. Each rule
// runs before the engine's plain answer for the same words. Nothing here can be lost or broken: no timers, no deaths.

const SONGS = [['sol', 'lyra', 'vega'], ['sol', 'vega', 'lyra'], ['lyra', 'sol', 'vega'], ['lyra', 'vega', 'sol'], ['vega', 'sol', 'lyra'], ['vega', 'lyra', 'sol']];
/** the order of the three stars for this seed (the seed picks it, so a playthrough replays the same way) */
export const song = (c) => SONGS[c.S.seed % 6];
const SOCKETS = ['lens', 'crystal', 'cell', 'fork'];
const SOCKET_MSG = { lens: 'The lens clicks into its socket and the cabinet\'s glass brightens.', crystal: 'The crystal slides into place and starts to glow like a small dawn.', cell: 'The power cell seats itself with a happy thunk. The Beacon begins to hum.', fork: 'The fork slips into its slot and the whole cabinet rings, softly, in tune.' };
const have = (c, id) => c.held(id) || c.S.loc[id] === 'in:beacon';
const pick = (c, list) => list[c.rng.int(list.length)];

export const HELPERS = {
  socketText: (c) => { const put = SOCKETS.filter((id) => c.S.loc[id] === 'in:beacon'); return put.length ? 'Filled so far: ' + put.join(', ') + '. ' : 'All four sockets are empty. '; },
};

const cleanLens = (c) => {
  if (c.flag('clean')) return c.say('It is already spotless.');
  if (c.i && c.i !== 'cloth') return c.say('That will not clean glass.');
  if (!c.held('cloth')) return c.say('You need something soft to polish it with.');
  c.flag('clean', true); c.say('You polish in slow circles. A small galaxy of dust sparkles away, and the glass shines like a pond at noon.'); c.award('clean', 5);
};
const fitRing = (c) => {
  if (c.flag('ringed')) return c.say('The focusing ring is already fitted.');
  if (!c.held('ring')) return c.say('The lens wobbles in its mount. It needs a focusing ring.');
  if (!c.flag('clean')) return c.say('The ring will not seat through all that dust. Polish the lens first.');
  c.flag('ringed', true); c.move('ring', 'nowhere'); c.say('You thread the ring on. Click, click, and the lens settles, steady and bright. It is a proper lens now.'); c.award('focus', 10);
};
const catchRing = (c) => {
  if (c.held('ring')) return c.say('You already have the ring.');
  if (!c.held('net')) return c.say('The ring drifts just out of reach. Something with a long handle and a wide mouth would help.');
  c.move('ring', 'inv'); c.say('Swish! You sweep the net through the air and the ring drops neatly in. Taken.'); c.award('ring', 5);
};
const feed = (c) => {
  if (c.flag('fed')) return c.say('Biscuit is full and purring. She gives you a slow, approving blink.');
  if (!c.held('tin')) return c.say('Biscuit opens one eye and looks hopeful. You have nothing to offer.');
  c.flag('fed', true); c.say('You hold out the tin. Biscuit wakes, sniffs once, and tucks in with tiny, delighted crunches. Then she stretches, hops off the vent, and curls up in the sunbeam beside it, purring.'); c.award('cat', 10, 'She likes you.');
};
const grille = (c) => {
  if (!c.flag('fed')) return c.say('Biscuit is asleep on the grille, and you are not about to move a sleeping cat.');
  if (c.flag('grilled')) return c.say('The grille is already off.');
  const tool = c.i || (c.held('screwdriver') ? 'screwdriver' : null);
  if (!tool) return c.say('You will need a tool for the little screws.');
  if (tool !== 'screwdriver') return c.say('That is not the right tool for such small screws.');
  c.flag('grilled', true); c.move('crystal', 'greenhouse'); c.say('Four quick turns and the grille lifts away. Underneath, sparkling in the dust, is a crystal!'); c.award('crystal', 10);
};
const press = (c, star) => {
  if (c.flag('tuned')) return c.say('The box plays its little tune again, softly.');
  const seq = [...(c.flag('seq') || []), star], want = song(c);
  if (!seq.every((s, k) => s === want[k])) { c.flag('seq', []); return c.say('Plink. A soft, wrong note, and the buttons spring back, ready to try again. No harm done.'); }
  if (seq.length < 3) { c.flag('seq', seq); return c.say('Ping! A clear, sweet note. The box seems to be listening.'); }
  c.flag('seq', []); c.flag('tuned', true); c.flag('open:box', true);
  c.say('Ping, ping, ping. The box plays three bright notes and its lid swings gently open. Inside, on a bed of velvet, lies a silver tuning fork.'); c.award('tune', 10);
};
const lever = (c) => {
  const missing = SOCKETS.filter((id) => c.S.loc[id] !== 'in:beacon');
  if (missing.length) return c.say('You pull the lever. It clicks, but the Beacon only gives a polite hum. Still missing: ' + missing.map((m) => c.items[m].name).join(', ') + '.');
  c.award('win', 20);
  c.win('The lever swings down with a satisfying clunk. For a moment nothing happens, and then light pours out of the Beacon, up through the dome and out into the dark, a long gold ribbon of it. Far off, the little lights turn, one by one: a mail hopper, a family of kite-sails, a grumpy freighter called Gently. They flash their lamps at you. A voice crackles over the comm: "We see you, Lumen. We are coming home." Biscuit hops onto your shoulder, purring like a small engine.\n\nTHE END. Thank you for keeping the light.');
};

export const RULES = [
  { verb: 'wear', obj: 'mittens', run: (c) => { if (c.S.loc.mittens === 'worn') return c.say('You are already wearing the mittens.'); c.move('mittens', 'worn'); c.say('You pull on the mittens. Snug, and smelling faintly of toast.'); c.award('mittens', 5); } },
  { verb: 'take', obj: 'cell', run: (c) => { if (c.held('cell')) return c.say('You already have the power cell.'); if (c.S.loc.mittens !== 'worn') return c.say('Ouch! The cell is much too hot to hold bare-handed. Something thick and woolly would help.'); c.move('cell', 'inv'); c.say('Padded by the mittens, you lift out the warm cell. Taken.'); c.award('cell', 10); } },
  { verb: 'give', obj: 'tin', iobj: 'cat', run: feed },
  { verb: 'give', obj: 'cat', run: feed },
  { verb: 'pet', obj: 'cat', run: (c) => c.say(c.flag('fed') ? pick(c, ['Biscuit purrs so hard her whiskers buzz.', 'Biscuit rolls over and offers her tummy, which is a great honour.', 'Biscuit headbutts your hand. You are officially hers.']) : 'Biscuit twitches an ear in her sleep. She would probably like a snack when she wakes.') },
  { verb: 'talk', obj: 'cat', run: (c) => c.say(pick(c, ['Biscuit answers with a small, polite mew.', 'Biscuit blinks slowly. In cat, that means: hello, friend.'])) },
  { verb: ['unscrew', 'open', 'remove', 'pull'], obj: 'grille', run: grille },
  { verb: 'take', obj: 'ring', run: catchRing },
  { verb: 'use', obj: 'net', run: (c) => (c.S.loc.ring === 'spin' && c.S.room === 'spin' ? catchRing(c) : c.say('You sweep the net through the air. Nothing floats in, but it is satisfying.')) },
  { verb: 'clean', obj: 'lens', run: cleanLens },
  { verb: 'clean', obj: 'telescope', run: cleanLens },
  { verb: 'focus', obj: 'telescope', run: fitRing },
  { verb: 'focus', obj: 'lens', run: fitRing },
  { verb: 'put', obj: 'ring', iobj: 'lens', run: fitRing },
  { verb: 'put', obj: 'ring', iobj: 'telescope', run: fitRing },
  { verb: 'take', obj: 'lens', run: (c) => {
    if (c.held('lens')) return c.say('You already have the lens.');
    if (!c.flag('clean')) return c.say('It is caked in dust. A polish first, perhaps?');
    if (!c.flag('ringed')) return c.say('The lens slides out but wobbles badly in your hands. It needs its focusing ring first.');
    c.move('lens', 'inv'); c.say('You unclip the gleaming lens from its mount. Taken.');
  } },
  { verb: 'take', obj: 'atlas', run: (c) => {
    if (c.held('atlas')) return c.say('You already have the atlas.');
    if (!c.held('ladder') && !c.here('ladder')) return c.say('The glowing shelf is far above you. You would need something to climb.');
    c.move('atlas', 'inv'); c.say('You prop the ladder, climb up, and bring the atlas down. Taken.'); c.award('atlas', 5);
  } },
  { verb: 'climb', obj: 'ladder', run: (c) => c.say(c.S.room === 'library' ? 'You climb up and peek along the glowing shelf. A star atlas lies there. Down you come again.' : 'You climb a couple of rungs and feel very tall. Down you come.') },
  { verb: 'read', obj: 'atlas', run: (c) => {
    if (!c.held('atlas')) return c.say('You should pick it up first.');
    c.say('The atlas is full of lovely, patient maps. A bookmark marks a page headed THE WANDERER\'S SONG: "To wake the music box, greet the stars in this order: ' + song(c).map((s) => s.toUpperCase()).join(', then ') + '."');
    c.award('read', 5);
  } },
  { verb: ['push', 'use'], obj: 'sol', run: (c) => press(c, 'sol') },
  { verb: ['push', 'use'], obj: 'lyra', run: (c) => press(c, 'lyra') },
  { verb: ['push', 'use'], obj: 'vega', run: (c) => press(c, 'vega') },
  { verb: ['open', 'search'], obj: 'box', when: (c) => !c.flag('tuned'), run: (c) => c.say('The lid is shut tight. Three buttons on the front, SOL, LYRA and VEGA, look like the key.') },
  { verb: 'play', obj: 'box', run: (c) => c.say(c.flag('tuned') ? 'The box plays its tune. It sounds like the stars saying hello.' : 'It will play when you press its buttons, in the right order.') },
  { verb: 'take', obj: 'fork', run: (c) => { if (c.held('fork')) return c.say('You already have the fork.'); c.move('fork', 'inv'); c.say('Taken. It hums in your hand.'); c.award('fork', 5); } },
  { verb: 'put', iobj: 'beacon', run: (c) => { if (!SOCKETS.includes(c.d)) return c.say('The Beacon has no socket for that.'); c.move(c.d, 'in:beacon'); c.say(SOCKET_MSG[c.d]); if (SOCKETS.every((id) => c.S.loc[id] === 'in:beacon')) c.say('All four sockets glow. The lever hums, ready to be pulled.'); } },
  { verb: ['pull', 'push', 'use', 'turn'], obj: 'lever', run: lever },
  { verb: 'wave', obj: 'ships', run: (c) => c.say('A ship blinks its lamps back at you. It is a lovely thing.') },
  { verb: 'wave', when: (c) => c.S.room === 'glasswalk', run: (c) => c.say('Out in the dark, a small light blinks twice. Someone waved back.') },
  { verb: 'jump', run: (c) => c.say(c.S.room === 'spin' ? pick(c, ['You push off and float for a long, happy moment before drifting gently back down.', 'You flip once, slowly, and land on your feet like a very pleased cat.']) : pick(c, ['Boing! You bob in the gentle gravity.', 'You hop. The station hops, a little, in sympathy.'])) },
  { verb: 'sing', run: (c) => c.say(pick(c, ['You hum a little tune. The station hums along in the walls.', 'You do a small dance. Nobody is watching, which is the best kind.', 'La la la. The fern glows a bit brighter.'])) },
];

const hint = (id, done, tiers, when) => ({ id, done, tiers, when });
export const HINTS = [
  hint('cell', (c) => have(c, 'cell'), ['The Boiler Nook, east of the Greenhouse, has something you want, but it is too hot to hold bare-handed.', 'Something thick and woolly in the Galley drawer would help.', 'In the Galley, OPEN DRAWER, TAKE MITTENS, WEAR MITTENS. Then TAKE CELL in the Boiler Nook.']),
  hint('cat', (c) => c.flag('fed'), ['A sleepy cat in the Greenhouse is sitting on something.', 'The Galley has a tin that a cat would love.', 'TAKE TIN in the Galley, then GIVE TIN TO CAT in the Greenhouse.']),
  hint('crystal', (c) => have(c, 'crystal'), ['Now that Biscuit has moved, look at what she was sitting on.', 'The grille has little screws. The Workshop has a tool for them.', 'TAKE SCREWDRIVER in the Workshop, then UNSCREW GRILLE WITH SCREWDRIVER in the Greenhouse, then TAKE CRYSTAL.']),
  hint('ring', (c) => have(c, 'ring') || c.flag('ringed'), ['Something small floats near the ceiling in the Spin Hall, west of the Workshop.', 'A long-handled net hangs in the Greenhouse.', 'TAKE NET in the Greenhouse, then TAKE RING in the Spin Hall.']),
  hint('clean', (c) => c.flag('clean'), ['The telescope in the Dome has a lens, and it is dusty.', 'Your Bunk, south of the Dock, has something soft.', 'TAKE CLOTH in your Bunk, then CLEAN LENS in the Dome.']),
  hint('focus', (c) => c.flag('ringed'), ['The lens wobbles in its mount. The brass ring would steady it.', 'Hold the ring and the cloth-polished lens together: try FOCUS TELESCOPE.', 'With the ring in your hands, type FOCUS TELESCOPE in the Dome. Then TAKE LENS.']),
  hint('lens', (c) => have(c, 'lens'), ['The finished lens is ready to be carried to the Beacon.', 'TAKE LENS in the Dome.', 'TAKE LENS in the Dome.']),
  hint('atlas', (c) => have(c, 'atlas') || c.flag('tuned'), ['The Library has a glowing shelf, too high to reach.', 'A ladder is stored in the dark Storage Bay, south of the Workshop. A glow-fern from the Greenhouse makes light.', 'TAKE FERN in the Greenhouse, TAKE LADDER in the Storage Bay, then TAKE ATLAS in the Library.']),
  hint('read', (c) => c.flag('tuned') || c.S.scored.includes('read'), ['The atlas has a bookmark. Try reading it.', 'READ ATLAS, and note the order of the three stars.', 'READ ATLAS.']),
  hint('tune', (c) => c.flag('tuned'), ['The Quiet Room, south of the Spin Hall, has a music box with three buttons.', 'Press the buttons in the order the atlas gives.', (c) => 'PRESS ' + song(c).map((s) => s.toUpperCase()).join(', then PRESS ') + ' in the Quiet Room.']),
  hint('fork', (c) => have(c, 'fork'), ['The music box is open. What is inside?', 'TAKE FORK in the Quiet Room.', 'TAKE FORK in the Quiet Room.']),
  hint('beacon', (c) => c.S.won, ['You have everything. Take the lens, crystal, cell and fork up the stair from the Dome to the Beacon room.', 'PUT each thing IN BEACON, one at a time.', 'PUT LENS IN BEACON, PUT CRYSTAL IN BEACON, PUT CELL IN BEACON, PUT FORK IN BEACON, then PULL LEVER.'], (c) => ['lens', 'crystal', 'cell', 'fork'].every((id) => have(c, id))),
];
