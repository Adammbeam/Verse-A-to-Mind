
// Verse Puzzle Parlor, content: original quiz questions (general knowledge, written for Verse), word lists for the word garden, and a seeded generator for sums.
export const QUIZ = [
  ['Which planet is known as the Red Planet?', 'Mars', 'Venus', 'Jupiter', 'Mercury'],
  ['How many legs does a spider have?', 'Eight', 'Six', 'Ten', 'Four'],
  ['What is the largest ocean on Earth?', 'Pacific', 'Atlantic', 'Indian', 'Arctic'],
  ['Which gas do plants take in to make food?', 'Carbon dioxide', 'Oxygen', 'Helium', 'Nitrogen'],
  ['How many sides does a hexagon have?', 'Six', 'Five', 'Seven', 'Eight'],
  ['What is the tallest animal in the world?', 'Giraffe', 'Elephant', 'Moose', 'Camel'],
  ['Which instrument has black and white keys?', 'Piano', 'Violin', 'Flute', 'Drum'],
  ['What is frozen water called?', 'Ice', 'Steam', 'Fog', 'Dew'],
  ['How many minutes are in two hours?', '120', '100', '90', '150'],
  ['Which bird is famous for copying sounds?', 'Mockingbird', 'Penguin', 'Ostrich', 'Kiwi'],
  ['What is the hardest natural substance?', 'Diamond', 'Gold', 'Iron', 'Quartz'],
  ['Which continent is Egypt in?', 'Africa', 'Asia', 'Europe', 'Australia'],
  ['How many colors are in a rainbow?', 'Seven', 'Five', 'Six', 'Eight'],
  ['What do bees collect from flowers?', 'Nectar', 'Sand', 'Seeds', 'Sap'],
  ['Which is the smallest prime number?', '2', '1', '3', '0'],
  ['What is the capital of Japan?', 'Tokyo', 'Kyoto', 'Osaka', 'Seoul'],
  ['How many players are on a soccer team on the field?', 'Eleven', 'Nine', 'Ten', 'Twelve'],
  ['Which organ pumps blood around the body?', 'Heart', 'Liver', 'Lung', 'Kidney'],
  ['What is the closest star to Earth?', 'The Sun', 'Polaris', 'Sirius', 'The Moon'],
  ['Which shape has three sides?', 'Triangle', 'Square', 'Circle', 'Pentagon'],
  ['What is a baby goat called?', 'Kid', 'Calf', 'Foal', 'Cub'],
  ['How many strings does a standard guitar have?', 'Six', 'Four', 'Five', 'Seven'],
  ['Which metal is liquid at room temperature?', 'Mercury', 'Lead', 'Tin', 'Copper'],
  ['What is the largest mammal?', 'Blue whale', 'Elephant', 'Hippo', 'Walrus'],
  ['How many degrees are in a right angle?', '90', '45', '180', '60'],
  ['Which fruit is dried to make a raisin?', 'Grape', 'Plum', 'Fig', 'Date'],
  ['What is H2O more commonly called?', 'Water', 'Salt', 'Sugar', 'Air'],
  ['Which animal carries its home on its back?', 'Snail', 'Frog', 'Crab', 'Mouse'],
  ['How many days are in a leap year?', '366', '365', '364', '360'],
  ['What is the longest river often listed in Africa?', 'Nile', 'Amazon', 'Congo', 'Zambezi'],
  ['Which sense does the nose give us?', 'Smell', 'Taste', 'Touch', 'Hearing'],
  ['What do caterpillars turn into?', 'Butterflies', 'Beetles', 'Spiders', 'Worms'],
  ['How many zeros are in one thousand?', 'Three', 'Two', 'Four', 'One'],
  ['Which planet has the most famous rings?', 'Saturn', 'Mars', 'Neptune', 'Venus'],
  ['What is the name of a shape with eight sides?', 'Octagon', 'Hexagon', 'Heptagon', 'Nonagon'],
  ['Which country is home to the kangaroo?', 'Australia', 'Brazil', 'India', 'Kenya'],
  ['What is the boiling point of water in Celsius?', '100', '90', '120', '80'],
  ['Which part of a plant grows underground?', 'Roots', 'Leaves', 'Petals', 'Buds'],
  ['How many wheels does a tricycle have?', 'Three', 'Two', 'Four', 'Five'],
  ['What is a group of lions called?', 'Pride', 'Pack', 'Herd', 'Flock'],
];
export const WORDS = ('APPLE RIVER GARDEN PLANET ROCKET CASTLE PUZZLE BRIDGE FLOWER ORANGE PURPLE YELLOW SILVER GUITAR PLANET BUTTER CANDLE FOREST ISLAND JUNGLE KITTEN LEMON MARBLE NEEDLE OCEAN PEPPER QUILT RABBIT SUNSET TIGER UMBRELLA VELVET WALNUT YACHT ZEBRA ANCHOR BASKET CIRCUS DRAGON EAGLE FEATHER GOBLIN HARBOR INSECT JACKET KOALA LANTERN MEADOW NECTAR ORCHID PENGUIN QUARTZ RIBBON SADDLE TEMPLE VILLAGE WINDOW ACORN BANANA CORAL DONKEY FALCON GINGER HAMMER IGLOO JIGSAW KERNEL LADDER MAGNET NUTMEG OTTER PARROT RADISH SPIDER TURTLE VIOLET WALRUS').split(' ').filter((w, i, a) => a.indexOf(w) === i);
export const CATS = { animals: 'LION TIGER ZEBRA KOALA OTTER PARROT RABBIT TURTLE WALRUS EAGLE FALCON DONKEY KITTEN SPIDER PENGUIN GOBLIN DRAGON'.split(' '),
  nature: 'RIVER GARDEN FLOWER FOREST ISLAND JUNGLE OCEAN MEADOW CORAL ORCHID ACORN SUNSET PLANET NECTAR QUARTZ VIOLET'.split(' '),
  things: 'ROCKET CASTLE PUZZLE BRIDGE GUITAR CANDLE MARBLE NEEDLE QUILT UMBRELLA ANCHOR BASKET LANTERN RIBBON SADDLE WINDOW LADDER MAGNET HAMMER JIGSAW JACKET YACHT TEMPLE'.split(' ') };
export function mathQ(R, level) { // a sum with four choices; harder levels add multiplication, division and bigger numbers
  const kind = level < 2 ? Math.floor(R() * 2) : Math.floor(R() * 4), top = 9 + level * 4; let a, b, ans, text;
  if (kind === 0) { a = 2 + Math.floor(R() * top); b = 2 + Math.floor(R() * top); ans = a + b; text = a + ' + ' + b; }
  else if (kind === 1) { a = 5 + Math.floor(R() * top); b = 1 + Math.floor(R() * a); ans = a - b; text = a + ' − ' + b; }
  else if (kind === 2) { a = 2 + Math.floor(R() * (4 + level * 2)); b = 2 + Math.floor(R() * 9); ans = a * b; text = a + ' × ' + b; }
  else { b = 2 + Math.floor(R() * 8); ans = 2 + Math.floor(R() * (4 + level * 2)); a = b * ans; text = a + ' ÷ ' + b; }
  const set = new Set([ans]); while (set.size < 4) { const d = ans + Math.floor(R() * 11) - 5; if (d >= 0 && d !== ans) set.add(d); }
  const opts = [...set]; for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return { text: text + ' = ?', answer: opts.indexOf(ans), opts: opts.map(String) };
}

