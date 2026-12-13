// VoidQuest: real orbital mechanics helpers (pure, no DOM).

export const SUN = { x: 0, y: 0 };
export const FUEL_CAPACITY = 100;

export function orbitalPosition(angle, radius) {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

export function advanceAngle(angle, speed, dt) {
  return angle + speed * dt;
}

export function consumeFuel(fuel, amount) {
  return Math.max(0, fuel - amount);
}

export function refuel(fuel, amount, capacity = FUEL_CAPACITY) {
  return Math.min(capacity, fuel + amount);
}

export function outOfFuel(fuel) {
  return fuel <= 0;
}

export function gravityForce(px, py, wellX, wellY, strength = 50) {
  const dx = wellX - px;
  const dy = wellY - py;
  const dist2 = dx * dx + dy * dy;
  if (dist2 === 0) return { fx: 0, fy: 0 };
  const dist = Math.sqrt(dist2);
  const f = strength / dist2;
  return { fx: (dx / dist) * f, fy: (dy / dist) * f };
}

export function laserHit(ax, ay, bx, by, threshold = 12) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy <= threshold * threshold;
}

export const EVENT_CARDS = [
  { id: 'solar-flare', title: 'Solar Flare', text: 'Boost speed, lose a little fuel.', effect: 'boost' },
  { id: 'asteroid-field', title: 'Asteroid Field', text: 'Dodge or take hull damage.', effect: 'hazard' },
  { id: 'fuel-depot', title: 'Fuel Depot', text: 'Refuel at a station.', effect: 'refuel' },
  { id: 'gravity-slingshot', title: 'Gravity Slingshot', text: 'Gain speed around a well.', effect: 'slingshot' }
];

export function drawCard(rng = Math.random) {
  const i = Math.floor(rng() * EVENT_CARDS.length);
  return EVENT_CARDS[i];
}

export function fuelStationPositions(rings) {
  // one station per ring, at angle 0
  return rings.map((r) => ({ x: r, y: 0 }));
}
