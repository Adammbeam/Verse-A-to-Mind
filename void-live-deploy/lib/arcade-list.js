// One row per game on /arcade/. The same name used to show up in the cabinet, the rebuild shelf,
// the full-screen list and the stage list, and those links did not open the same game.
// mode: 'vs' Verse plays the other side, 'solo' it is just you. where: 'here' plays on this page.

const q = (ask) => '/?q=' + encodeURIComponent(ask);
const row = (id, name, mode, where, line) => ({ id, name, mode, where, line });

export const GAMES = [
  row('debris-field', 'Debris Field', 'vs', 'here', 'One ship. Arrows or WASD move it, and it fires by itself. Crystals change the guns. Beat Verse’s marks.'),
  row('gap-glide', 'Gap Glide', 'vs', 'here', 'Tap or press space to lift through the gates. Verse is the ghost score to beat.'),
  row('void-breaker', 'Verse Breaker', 'solo', '/games/void-breaker/', 'Move the paddle and clear the wall (Space or a tap launches the ball), with a daily wall. Duel mode is the old Verse Pong: you against Verse, first to 7. Courts adds Doubles, Hockey, Squash and side-view Tennis.'),
  row('adventure', 'Verse Adventure', 'solo', '/games/adventure/', 'A branching story. Read a page, then pick what happens next.'),
  row('orbit-catch', 'Orbit Catch', 'solo', '/games/orbit-catch/', 'Tap or press left and right to move. Catch stars, avoid rocks.'),
  row('kaypro', 'Beacon Keeper', 'solo', '/games/kaypro/', 'A text adventure in green phosphor. Type commands, solve the station, light the Beacon.'),
  row('dim-void', 'Dim the Verse', 'solo', '/games/dim-void/', 'Tap a lamp to flip it and its neighbours until the board is dark.'),
  row('jrpg', 'Lantern Kingdom', 'solo', '/games/jrpg/', 'A short role-playing journey. Walk with the keys and talk to people you meet.'),
  row('merge-void', 'Merge Verse', 'solo', '/games/merge-void/', 'Slide the board and fuse tiles of the same number.'),
  row('null-sweep', 'Null Sweep', 'solo', '/games/null-sweep/', 'Open the safe cells. The first tap is always safe. Flag the mines.'),
  row('parlor', 'Verse Puzzle Parlor', 'solo', '/games/parlor/', 'Quiz questions, sums, a word garden, a colour code to crack, falling tiles to catch and line up, and picture pairs.'),
  row('cubes', 'Verse Cubes', 'solo', '/games/cubes/', 'Hop a fuzzy explorer over a sunset pyramid of cubes, or fence off a meadow to reveal a hidden painting.'),
  row('speedway', 'Verse Speedway', 'solo', '/games/speedway/', 'Race three Verse drivers around a seaside circuit, or drive a highway through day, sunset, night and snow.'),
  row('climb', 'Verse Climb', 'solo', '/games/climb/', 'Run, jump, climb and punch: a treehouse of rolling logs, a jungle of vines, ponds and treasure, and a dojo with a big panda.'),
  row('skyway', 'Verse Skyway', 'solo', '/games/skyway/', 'Fly a scrolling course through a jungle river, cloud canyons and a coral reef. Watch the fuel, blow each bridge, pick up rescues.'),
  row('sky-guard', 'Sky Garden Guard', 'solo', '/games/sky-guard/', 'Guard the sunset garden from marching, diving sky critters. Hedge shelters, a balloon bonus, a great bird every fourth wave.'),
  row('orbit-arena', 'Orbit Arena', 'vs', '/games/orbit-arena/', 'Head-to-head duels: Star Duel around a star that pulls ships and torpedoes in, and Tank Maze with ricochet shells. Play Verse or a friend.'),
  row('baseball', 'Baseball', 'vs', '/games/baseball/', 'Bat with one-button timing and pitch to a target. Verse reads the pitches you repeat and says why it swung or laid off.'),
  row('bowling', 'Bowling', 'vs', '/games/bowling/', 'Ten frames against a Verse bowler: pick your spot, aim, spin and time the throw. Real strike and spare scoring, and bowlers that say what they are aiming at.'),
  row('roguelike', 'Voidspire Descent', 'solo', '/games/roguelike/', 'A turn-based descent. You are the gold square. Arrows or WASD move.'),
  row('snake', 'Verse Snake', 'solo', '/games/snake/', 'Steer the snake. Edges wrap. Golden fruit is worth three.'),
  row('quick-hands', 'Quick Hands', 'solo', '/games/quick-hands/', 'Four quick tap games on a night fairground midway: Star Tap (catch fading stars, gold is worth three), Number Climb (1 to 16 in order), Color Match (tap the ink, not the word) and Memory Pairs (easy or hard). A daily board for each, and your old bests carry over (Star Tap, Number Climb, Color Match and Memory Pairs live here now).'),
  row('bulbglow', 'Bulbglow', 'vs', '/games/bulbglow/', 'The very first screen games, glowing again: a lamp board (Bertie the Brain), counters (Nimrod), a dot screen (OXO) and a light pen (TX-0 Tic-Tac-Toe), each its own level with four ways to play.'),
  row('ridge-duel', 'Ridge Duel', 'vs', '/games/ridge-duel/', 'A cannon duel across rolling hills at sunset: set angle and power, read the wind, blast craters, and beat Verse\'s gunner over three skill levels.'),
  row('patience', 'Patience', 'solo', '/games/patience/', 'Solitaire on a warm card table: tap or drag cards, undo any move, hints, auto-finish, draw one or three, a daily deal and your best kept.'),
  row('starfall-stacks', 'Starfall Stacks', 'solo', '/games/starfall-stacks/', 'Pack falling star shards into full lines: hold, five next, twists, combos, Sprint, Ultra, Zen, Tower (Stack Tower lives here now) and a daily seed.'),
  row('starcode', 'Starcode', 'solo', '/games/starcode/', 'Crack the hidden word or code. Word (one, two or four boards, hard mode), Trickster, Code, Digits and Lantern, each with a daily seed, a coach that explains the best guess, and stats.'),
  row('comet-chase', 'Comet Chase', 'solo', '/games/comet-chase/', 'Steer a comet through star lanes and slip past four wisps that each hunt their own way. Modes: Classic, Rush, Dash (Maze Dash lives here now), Duel, Daily.'),
  row('verse', 'Verse', 'solo', '/games/verse/', 'One run through every world: Starfall Stacks, Comet Chase, Verse Breaker, Bowling, Baseball, Verse Snake, Orbit Arena, Memory Pairs, Beacon Keeper, Starcode, Null Sweep, Merge Verse, Star Tap, Color Match, Number Climb, Skyway, Sky Garden Guard, Courts, Orbit Catch, Verse Climb and Verse Cubes in turn, with score, lives, combo and power stars carried along, what you leave behind falling into the next world, and a last stage that plays them all at once.'),
  row('chess', 'Chess', 'vs', q('play chess'), 'You play white. Verse plays black.'),
  row('checkers', 'Checkers', 'vs', q('play checkers'), 'You take the light pieces. Verse takes the dark ones.'),
  row('go', 'Go', 'vs', q('play go'), 'You and Verse place stones in turn.'),
  row('othello', 'Reversi', 'vs', q('play othello'), 'You and Verse flip discs.'),
  row('connect4', 'Four in a Row', 'vs', q('play connect 4'), 'You drop a disc. Verse answers.'),
  row('tictactoe', 'Tic-tac-toe', 'vs', q('play tic tac toe'), 'You take a square. Verse takes the next.'),
  row('mancala', 'Mancala', 'vs', q('play mancala'), 'You sow one side. Verse sows the other.'),
  row('battleship', 'Sea Battle', 'vs', q('play battleship'), 'You fire. Verse fires back.'),
  row('monopoly', 'The Landlord’s Game', 'vs', q('play monopoly'), 'You roll and buy. Verse plays the other seat.'),
  row('voidquest', 'VoidQuest', 'vs', q('play voidquest'), 'A property game on Verse’s own board.'),
  row('poker', 'Card table', 'vs', q('play poker'), 'One table, one set of chips, two games against Verse: Texas Hold’em or Blackjack with a coach and a drill. Pick the game at the top.'),
  row('fireworks', 'Fireworks', 'vs', q('play fireworks'), 'A card game you play with Verse.'),
  row('aggravation', 'Star Marbles', 'vs', q('play aggravation'), 'You race one set of marbles. Verse races the other.'),
  row('ringer', 'Ringer', 'solo', q('play marbles'), 'Flick a marble on the ring.'),
  row('sorry', 'Back to Start', 'vs', q('play sorry'), 'A race that can send a piece home. Verse plays the other set.'),
  row('quiz', 'Quiz', 'solo', q('quiz me'), 'Questions from a card already on the stage.'),
  row('math', 'Math quiz', 'solo', q('math quiz'), 'Ten sums, checked as you answer.'),
  row('rps', 'Rock paper scissors', 'vs', q('rock paper scissors'), 'You pick one. Verse picks one. Score and streak stay on the card.'),
  row('reaction', 'Reaction time', 'solo', q('reaction time test'), 'Wait for the signal, then tap. Five tries.'),
  row('typing', 'Typing', 'solo', q('typing speed test'), 'Type the passage. The card gives words a minute and accuracy.'),
  row('zorbleflux', 'Zorbleflux', 'solo', q('zorbleflux'), 'Steer a glowing zorb and collect motes.'),
];

// pages under /games/ that open a game owned by another row (the Card table opens Blackjack): linked from the no-script list, never a second shelf entry
export const LINKED_PAGES = [
  { name: 'Blackjack (at the Card table)', where: '/games/blackjack/' },
];

export const MORE = [
  { id: 'game-box', name: 'Game box', where: q('game box'), line: 'Dice, a coin, a deck, an answer orb, a timer and every game.' },
  { id: 'draw', name: 'Learn to draw', where: '/learn-to-draw/', line: 'Eight drawing drills, scored from what you draw.' },
  { id: 'random', name: 'Random', where: '/random/', line: 'A number, a coin, a wheel of names, or made-up people.' },
  { id: 'fantasy', name: 'Fantasy tools', where: '/fantasy/', line: 'Compare players from a sheet you paste.' },
  { id: 'paint', name: 'Paint', where: '/paint/', line: 'A colouring book that keeps your progress on this device.' },
];

export function labelOf(row) {
  if (!row || !row.name) return '';
  if (row.mode === 'vs') return row.name + ' · vs Verse';
  if (row.mode === 'solo') return row.name + ' · solo';
  return row.name;
}

/** names that show up more than once, or a game row with no side. */
export function listProblems(games = GAMES) {
  const seen = new Map();
  const bad = [];
  for (const row of games) {
    const key = String(row.name || '').trim().toLowerCase();
    if (!key) bad.push('a row has no name');
    else if (seen.has(key)) bad.push(row.name + ' is listed twice');
    else seen.set(key, row.where);
    if (row.mode !== 'vs' && row.mode !== 'solo') bad.push(row.name + ' needs vs or solo');
    if (!row.where) bad.push(row.name + ' has nowhere to open');
    if (!row.line) bad.push(row.name + ' has no description');
  }
  return bad;
}
