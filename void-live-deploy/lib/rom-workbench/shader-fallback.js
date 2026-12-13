// verse-rom-workbench: GPU backend selection (WebGPU first, WebGL2 fallback)
// and the always-on stylized shader catalog.

export const BACKENDS = ['webgpu', 'webgl2', 'none'];

export function selectBackend({ webgpuAvailable = false, webgl2Available = false } = {}) {
  if (webgpuAvailable) return 'webgpu';
  if (webgl2Available) return 'webgl2';
  return 'none';
}

export const SHADERS = [
  { id: 'claymation', name: 'Claymation (sculpted clay + stop-motion cadence)', backend: 'any', tier: 'free' },
  { id: 'real-life', name: 'Real-Life (photoreal lighting, relief, bloom, shadows)', backend: 'webgpu', tier: 'free' },
  { id: 'plush', name: 'Fuzzy / plush', backend: 'any' },
  { id: 'comic-ink', name: 'Comic ink', backend: 'any' },
  { id: 'crt', name: 'CRT / scanline', backend: 'any' },
  { id: 'neon', name: 'Neon', backend: 'any' },
  { id: 'cel', name: 'Cel-shaded', backend: 'any' },
  { id: 'pbr', name: 'Realistic lighting / PBR post', backend: 'webgpu' },
  { id: 'real-world', name: 'Real-World (WebSR Real Life + 3D lighting)', backend: 'webgpu', tier: 'free' },
  { id: 'real-world-premium', name: 'Real-World Premium (cloud GPU photoreal)', backend: 'cloud', tier: 'paid' },
  { id: 'palette', name: 'Custom color palette', backend: 'any' },
  { id: 'fsr', name: 'AMD FSR 1.0 (EASU + RCAS)', backend: 'any' }
];

export const WEBSR_PRESETS = ['real-life', '3d', 'animation'];

export function listShaders({ backend } = {}) {
  if (!backend || backend === 'any') return SHADERS.map((s) => ({ ...s }));
  return SHADERS.filter((s) => s.backend === 'any' || s.backend === backend).map((s) => ({ ...s }));
}

export function getShader(id) {
  const s = SHADERS.find((x) => x.id === id);
  return s ? { ...s } : null;
}

export function isShaderAvailable(shaderId, backend) {
  const s = getShader(shaderId);
  if (!s) return false;
  if (s.backend === 'any') return true;
  return s.backend === backend;
}

export function selectShaderBackend(shaderId, backend) {
  // returns the effective backend to run a shader, or null if impossible
  const s = getShader(shaderId);
  if (!s) return null;
  if (s.backend !== 'any' && s.backend !== backend) return null;
  return backend === 'none' ? null : backend;
}

export function fsrPasses() {
  return ['EASU', 'RCAS'];
}

export function shaderTier(id) {
  const s = getShader(id);
  return s ? (s.tier || 'free') : null;
}

export function isPaidShader(id) {
  return shaderTier(id) === 'paid';
}

export function isShaderRunnable(id, backend, { premiumUnlocked = false } = {}) {
  const s = getShader(id);
  if (!s) return false;
  if (isPaidShader(id) && !premiumUnlocked) return false;
  if (s.backend === 'any') return backend !== 'none';
  if (s.backend === 'cloud') return premiumUnlocked;
  return s.backend === backend;
}
