// Beacon Keeper's seeded random numbers (mulberry32). The game never calls Math.random: a seed and a list of commands
// always replay the same game, and the generator's state is part of every save.
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n) => Math.floor(next() * n),
    pick: (list) => list[Math.floor(next() * list.length)],
    get state() { return a; },
    set state(v) { a = v >>> 0; },
  };
}
