/**
 * card-felt: what the card table (mini/poker.js) puts around the cards for each of its games. A printed felt per game (Blackjack's
 * "pays 3 to 2" arcs and bet circles, Hold'em's star rail), Verse's dealer standing behind the table with a card shoe, floating
 * totals and results over each hand, and a small burst of stars when you win. Built from code: canvas textures and plain shapes.
 * The dealer idles (a slow bob and a glowing visor) unless the visitor asks for reduced motion.
 */
const STILL = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const arcText = (g, text, cx, cy, r, mid, font, col) => {
  g.save(); g.font = font; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width, span = w / r; let a = mid - span / 2; // feet toward the centre: upright from the player's seat once the print is on the table
  for (const ch of text) { const cw = g.measureText(ch).width, t = a + cw / r / 2; g.save(); g.translate(cx + Math.cos(t) * r, cy + Math.sin(t) * r); g.rotate(t + Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); a += cw / r; }
  g.restore();
};
/** the felt for a game: a deep green with a faint starfield, printed the way real tables are printed */
export function feltTexture(THREE, game, rules = {}) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const g = cv.getContext('2d');
  const grd = g.createRadialGradient(512, 512, 60, 512, 512, 560); grd.addColorStop(0, '#2a8a5a'); grd.addColorStop(0.7, '#1a6a44'); grd.addColorStop(1, '#0f4a30');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 1024);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(200,255,230,' + (0.05 + r() * 0.12) + ')'; g.fillRect(r() * 1024, r() * 1024, 1.5, 1.5); }
  g.strokeStyle = 'rgba(255,216,107,0.55)'; g.lineWidth = 4; g.beginPath(); g.arc(512, 512, 470, 0, Math.PI * 2); g.stroke();
  if (game === 'blackjack') {
    // the texture is seen from the player's seat with the dealer across, so the print reads along the far arc
    arcText(g, 'BLACKJACK PAYS ' + String(rules.bj || '3:2').replace(':', ' TO '), 512, 512, 300, Math.PI * 1.5, 'bold 46px Georgia, serif', '#ffd86b');
    arcText(g, rules.h17 ? 'DEALER HITS SOFT 17' : 'DEALER MUST STAND ON ALL 17s', 512, 512, 250, Math.PI * 1.5, '30px Georgia, serif', 'rgba(240,255,245,0.85)');
    arcText(g, 'INSURANCE PAYS 2 TO 1', 512, 512, 200, Math.PI * 1.5, 'italic 26px Georgia, serif', 'rgba(122,167,255,0.9)');
    g.strokeStyle = 'rgba(240,255,245,0.6)'; g.lineWidth = 5;
    for (const [x, y] of [[512, 820], [330, 770], [694, 770]]) { g.beginPath(); g.arc(x, y, 58, 0, Math.PI * 2); g.stroke(); }
  } else {
    arcText(g, "TEXAS HOLD'EM · PLAY MONEY", 512, 512, 300, Math.PI * 1.5, 'bold 40px Georgia, serif', '#ffd86b');
    g.strokeStyle = 'rgba(240,255,245,0.4)'; g.lineWidth = 3; g.strokeRect(512 - 200, 512 - 58, 400, 116);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.center.set(0.5, 0.5); t.rotation = -Math.PI / 2; return t; // a cylinder cap maps u along z: turn the print to face your seat
}
/** a floating label: a rounded tag with text that always faces the camera */
export function tag(THREE, text, col = '#f2eeff', bg = 'rgba(7,6,15,0.78)') {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g = cv.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect(8, 14, 240, 68, 30); g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.stroke();
  g.fillStyle = col; g.font = 'bold 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 50);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(0.075, 0.028, 1); sp.renderOrder = 5; return sp;
}
/** Verse's dealer: a friendly round robot in a navy vest with a bow tie, a glowing visor and a star on an antenna, beside a card shoe */
export function dealer(THREE) {
  const g = new THREE.Group(), M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, ...o });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.07, 8, 24), M('#1a1633')); body.position.y = 0.11; g.add(body);
  const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.07, 24, 1, true, -0.7, 1.4), M('#f2eeff')); shirt.position.set(0, 0.13, -0.035); shirt.rotation.y = Math.PI; g.add(shirt);
  const bow = new THREE.Group(); for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.024, 12), M('#e0445a')); w.rotation.z = sx * Math.PI / 2; w.position.x = sx * 0.012; bow.add(w); } bow.position.set(0, 0.165, -0.055); g.add(bow);
  const head = new THREE.Group(); head.position.y = 0.225; g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.048, 32, 20), M('#cfd6ff', { metalness: 0.3, roughness: 0.3 })));
  const visorM = M('#07060f', { emissive: '#4fe3e3', emissiveIntensity: 0.9 });
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.049, 32, 12, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.36, Math.PI * 0.2), visorM); head.add(visor);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.04), M('#b9b4d8')); ant.position.y = 0.065; head.add(ant);
  const starM = M('#ffd86b', { emissive: '#ffd86b', emissiveIntensity: 1 }); const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.011), starM); star.position.y = 0.09; head.add(star);
  const arm = new THREE.Group(); arm.position.set(-0.06, 0.15, 0); const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.07, 4, 12), M('#1a1633')); fore.position.y = -0.04; arm.add(fore); arm.rotation.x = 0.3; g.add(arm);
  const shoe = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.1), M('#2f2a55')); box.position.y = 0.02; shoe.add(box);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.03, 0.08), M('#5b4ed6')); deck.position.set(0, 0.03, 0.006); shoe.add(deck); shoe.position.set(-0.2, 0.02, 0.1); shoe.rotation.y = -0.4; shoe.scale.setScalar(0.55);
  let t = 0, dealT = 0;
  return {
    group: g, shoe,
    deal() { dealT = 0.6; },
    tick(dt) {
      if (STILL) return false;
      t += dt; head.position.y = 0.225 + Math.sin(t * 1.6) * 0.004; head.rotation.y = Math.sin(t * 0.5) * 0.25; visorM.emissiveIntensity = 0.7 + Math.sin(t * 3) * 0.25; star.rotation.y += dt * 2;
      if (dealT > 0) { dealT -= dt; arm.rotation.x = 0.3 - Math.sin((1 - dealT / 0.6) * Math.PI) * 1.1; } else arm.rotation.x = 0.3;
      return true;
    },
    dispose() { g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); shoe.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); },
  };
}
/** a short rise of little stars over a winning hand (none with reduced motion) */
export function burst(THREE, x, y, z) {
  const g = new THREE.Group(); if (STILL) return { group: g, tick: () => false };
  const m = new THREE.MeshBasicMaterial({ color: '#ffd86b' }), geo = new THREE.OctahedronGeometry(0.006); const parts = [];
  for (let i = 0; i < 16; i++) { const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); g.add(p); const a = (i / 16) * Math.PI * 2; parts.push({ p, v: [Math.cos(a) * 0.08, 0.12 + (i % 3) * 0.04, Math.sin(a) * 0.08] }); }
  let life = 1.1;
  return { group: g, tick(dt) { if (life <= 0) return false; life -= dt; for (const { p, v } of parts) { p.position.x += v[0] * dt; p.position.y += v[1] * dt; p.position.z += v[2] * dt; v[1] -= 0.25 * dt; p.rotation.y += dt * 6; } m.opacity = Math.max(0, life); m.transparent = true; if (life <= 0) { g.visible = false; geo.dispose(); m.dispose(); } return true; } };
}
