// verse-rom-workbench: the free shaders. Each is the body of vec3 shade(vec2 uv) (see shaders-common.js).
export const BASIC = {
  original: { name: 'Original', nearest: true, body: 'vec3 shade(vec2 uv){ return T((floor(uv * u_src) + 0.5) / u_src); }' },
  crt: { name: 'CRT', body: [
    'vec3 shade(vec2 uv){',
    '  vec3 c = T(uv) * 0.65 + blur(uv, 1.6) * 0.5;',
    '  float line = 0.62 + 0.38 * sin(uv.y * u_src.y * 6.2831853 - 1.5708);',
    '  float m = mod(floor(gl_FragCoord.x), 3.0);',
    '  vec3 mask = vec3(m < 1.0 ? 1.0 : 0.62, (m >= 1.0 && m < 2.0) ? 1.0 : 0.62, m >= 2.0 ? 1.0 : 0.62);',
    '  vec2 q = uv - 0.5; c = c * line * mask * 1.35 * (1.0 - 0.45 * dot(q, q) * 2.0);',
    '  return c; }'].join('\n') },
  cel: { name: 'Cel', body: [
    'vec3 shade(vec2 uv){',
    '  vec3 c = blur(uv, 0.7); float l = L(c);',
    '  float q = floor(l * 4.0 + 0.5) / 4.0; c = c * (q / (l + 0.02));',
    '  c = floor(c * 5.0 + 0.5) / 5.0;',
    '  float e = smoothstep(0.35, 0.9, edge(uv));',
    '  return mix(c, vec3(0.03, 0.02, 0.05), e); }'].join('\n') },
  'comic-ink': { name: 'Comic ink', body: [
    'vec3 shade(vec2 uv){',
    '  vec3 c = blur(uv, 0.6); c = floor(c * 4.0 + 0.5) / 4.0;',
    '  vec2 g = gl_FragCoord.xy / 5.0; vec2 cell = fract(g) - 0.5;',
    '  float dots = smoothstep(0.42, 0.28, length(cell) + (1.0 - L(c)) * -0.35 + 0.1);',
    '  vec3 paper = vec3(0.96, 0.93, 0.84);',
    '  vec3 col = mix(paper, c * 1.05, 0.72 + 0.28 * dots);',
    '  float ink = smoothstep(0.3, 0.8, edge(uv));',
    '  return mix(col, vec3(0.05, 0.04, 0.08), ink); }'].join('\n') },
  neon: { name: 'Neon', body: [
    'vec3 shade(vec2 uv){',
    '  vec3 b = blur(uv, 0.8); float e = edge(uv);',
    '  float glow = (edge(uv + vec2(0.004, 0.0)) + edge(uv - vec2(0.004, 0.0)) + edge(uv + vec2(0.0, 0.004)) + edge(uv - vec2(0.0, 0.004))) * 0.25;',
    '  vec3 hue = 0.5 + 0.5 * cos(6.2831853 * (L(b) * 1.3 + vec3(0.0, 0.33, 0.67) + u_time * 0.05));',
    '  vec3 base = b * 0.18;',
    '  return base + hue * (smoothstep(0.1, 0.8, e) * 1.2 + glow * 0.6); }'].join('\n') },
  plush: { name: 'Plush', body: [
    'vec3 shade(vec2 uv){',
    '  vec2 P = uv * u_src * 9.0;',
    '  vec2 j = (vec2(vn(P), vn(P + 31.7)) - 0.5) * 1.6 / u_src;',
    '  vec3 c = (T(uv + j) + T(uv - j * 0.6) + blur(uv, 1.1)) / 3.0;',
    '  float fiber = vn(P * 1.7) * 0.5 + vn(P * 3.9) * 0.5;',
    '  float rim = smoothstep(0.1, 0.7, edge(uv)) * 0.25;',
    '  return c * (0.82 + 0.34 * fiber) + vec3(rim * 0.9, rim * 0.85, rim); }'].join('\n') }
};
