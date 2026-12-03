/**
 * dice miniature: a table die that tumbles, bounces, and settles with the reported face up.
 * data: { value, lo?, hi?, sides?, roll? }. state(): { value, rolling, settled }.
 */
export default function build(ctx, data) {
  const { THREE, root, still } = ctx;
  const S = 0.03; // a 3 cm die
  const geo = new THREE.BoxGeometry(S, S, S, 1, 1, 1);
  const face = (text, top) => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 108, 24, 128, 128, 190);
    grd.addColorStop(0, top ? '#fffaf0' : '#fbf6ea'); grd.addColorStop(1, top ? '#efe3c4' : '#e6dcc4');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(120,100,70,.35)'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 246);
    const t = String(text); g.fillStyle = top ? '#b3261e' : '#3a3428'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 ' + Math.round(Math.min(150, 360 / Math.max(1, t.length))) + 'px system-ui, sans-serif';
    g.fillText(t, 128, 136);
    if (t === '6' || t === '9') g.fillRect(96, 214, 64, 8);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
  };
  // BoxGeometry face order: +x, -x, +y (top), -y, +z, -z
  const mats = Array.from({ length: 6 }, () => new THREE.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  const die = new THREE.Mesh(geo, mats); die.castShadow = true; die.receiveShadow = true;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(S * 0.72, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.001;
  const holder = new THREE.Group(); holder.add(shadow, die); root.add(holder);
  let value = '', lo = 1, hi = 6, rollId = null, rolling = 0, settled = true, spin = null;
  const ROLL = 1.05;

  const paint = (d) => {
    value = String(d.value == null ? '' : d.value);
    const sides = Number.isFinite(+d.sides) ? Math.max(2, Math.floor(+d.sides)) : null;
    lo = Number.isFinite(+d.lo) ? Math.floor(+d.lo) : 1;
    hi = Number.isFinite(+d.hi) ? Math.floor(+d.hi) : (sides || Math.max(6, +value || 6));
    if (hi < lo) { const t = lo; lo = hi; hi = t; }
    const span = Math.max(1, hi - lo + 1);
    const v = Number(value);
    const side = (k) => (Number.isFinite(v) ? String(lo + ((v - lo + k * 7 + span) % span)) : '?');
    const texts = [side(1), side(2), value, side(3), side(4), side(5)];
    mats.forEach((m, i) => { if (m.map) m.map.dispose(); m.map = face(texts[i], i === 2); m.needsUpdate = true; });
  };

  const settleNow = () => {
    rolling = 0; settled = true; spin = null;
    die.rotation.set(0, 0, 0); die.position.y = S / 2; shadow.scale.setScalar(1); shadow.material.opacity = 0.18;
  };

  const startRoll = (d) => {
    paint(d);
    if (still) { settleNow(); return; }
    rolling = ROLL; settled = false;
    const seed = (Number(d.roll) || Date.now()) + Number(value || 0) * 17;
    const a = (n) => { const x = Math.sin(seed * 0.001 + n) * 10000; return x - Math.floor(x); };
    spin = {
      x: Math.PI * (4 + a(1) * 4) * (a(2) < 0.5 ? -1 : 1),
      z: Math.PI * (4 + a(3) * 4) * (a(4) < 0.5 ? -1 : 1),
      y: Math.PI * (1.5 + a(5) * 3) * (a(6) < 0.5 ? -1 : 1),
    };
  };

  paint(data);
  startRoll(data);
  ctx.frame(root, { view: [0.35, 0.75, 1], pad: 1.6 });

  return {
    update(d) {
      const nextRoll = d && d.roll != null ? d.roll : rollId;
      const changed = String(d.value) !== value || nextRoll !== rollId;
      rollId = nextRoll;
      if (changed) startRoll(d);
      else { paint(d); if (still) settleNow(); }
      ctx.requestRender();
    },
    tick(dt) {
      if (!rolling || !spin) return false;
      rolling = Math.max(0, rolling - dt);
      const k = rolling / ROLL; // 1 -> 0
      const e = k * k;
      const bounce = Math.abs(Math.sin(k * Math.PI * 3.2)) * S * 1.35 * k;
      die.rotation.set(spin.x * e, spin.y * e * 0.7, spin.z * e);
      die.position.y = S / 2 + bounce;
      const squash = 1 - Math.min(0.22, bounce / (S * 3));
      shadow.scale.setScalar(1 + k * 0.35);
      shadow.material.opacity = 0.12 + (1 - k) * 0.08;
      die.scale.set(1 + (1 - squash) * 0.2, squash, 1 + (1 - squash) * 0.2);
      if (!rolling) { die.scale.set(1, 1, 1); settleNow(); }
      return true;
    },
    state() { return { value, rolling: rolling > 0, settled }; },
    dispose() { geo.dispose(); mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); shadow.geometry.dispose(); shadow.material.dispose(); },
  };
}
