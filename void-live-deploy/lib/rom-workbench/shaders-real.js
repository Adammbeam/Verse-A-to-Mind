// verse-rom-workbench: the two MultiVerse shaders (see access.js for who gets the whole screen).
// Real-Life: the pixels are read as materials (foliage, wood and skin, stone, water, sky, cloud), given real surface relief, lit by a moving sun with
// shadows, ambient occlusion and bounce light, shot with a tilt-shift lens, bloom, filmic tone mapping and sensor grain.
// Claymation: chunky hand-modelled clay with thumbprints, soft wrap light and a 12 fps stop-motion wobble.
export const REAL = {
  'real-life-lite': { name: 'Real-Life Lite', gated: true, body: String.raw`
float hl(vec2 uv, float r){ vec2 e = r / u_src;
  float lod = r;
  return L(TL(uv, lod)) * 0.36 + (L(TL(uv + vec2(e.x, 0.0), lod)) + L(TL(uv - vec2(e.x, 0.0), lod)) + L(TL(uv + vec2(0.0, e.y), lod)) + L(TL(uv - vec2(0.0, e.y), lod))) * 0.16; }
float f3(vec2 p){ return vn(p) * 0.57 + vn(p * 2.03 + 17.0) * 0.29 + vn(p * 4.1 + 31.0) * 0.14; }
vec3 skyAt(vec2 uv){
  vec3 s = mix(vec3(0.20, 0.42, 0.82), vec3(0.74, 0.85, 0.96), smoothstep(0.0, 0.75, uv.y * 1.05));
  return s + vec3(1.0, 0.9, 0.7) * pow(max(0.0, 1.0 - length(uv - vec2(0.12, 0.04)) * 1.5), 3.0) * 0.35; }
float detail(vec2 uv, vec4 k, float cloud){
  vec2 P = uv * u_src;
  float d = 0.0;
  d += k.x * ((f3(P * 0.8) - 0.5) + (vn(P * 1.7) - 0.5) * 0.5);
  d += k.y * ((f3(vec2(P.x * 0.1, P.y * 1.1)) - 0.5) * 1.2 + (vn(P * 1.9) - 0.5) * 0.3);
  d += k.z * ((f3(P * 0.5) - 0.5) - abs(vn(P * 1.2) - 0.5) * 0.8);
  d += k.w * (f3(P * 0.22 + vec2(u_time * 0.35, u_time * 0.12)) - 0.5) * 1.1;
  d += cloud * (f3(P * 0.15 + 4.0) - 0.5) * 2.2;
  return d; }
float solid(vec2 uv){ vec3 c = T(uv); float b = smoothstep(0.0, 0.12, c.b - max(c.r, c.g)); return 1.0 - b; }
float dome(vec2 uv){ vec2 px = 1.0 / u_src; float s = solid(uv) * 0.2;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; s += solid(uv + vec2(cos(a), sin(a)) * px * 5.0) * 0.1; }
  return s * s * 1.6; }
float H(vec2 uv, vec4 k, float cloud, float water){ return (hl(uv, 2.2) * 1.2 + dome(uv) * 2.0) * (1.0 - 0.9 * water) + detail(uv, k, cloud) * 0.5; }
vec3 shade(vec2 uv){
  float dof = 0.9 + 3.2 * smoothstep(0.3, 1.0, abs(uv.y - 0.52) * 2.0);
  vec3 base = blur(uv, dof);
  float lum = L(base);
  float mx = max(base.r, max(base.g, base.b)), mn = min(base.r, min(base.g, base.b));
  float sat = (mx - mn) / (mx + 0.001);
  float green = smoothstep(0.0, 0.12, base.g - max(base.r, base.b));
  float blue = smoothstep(0.0, 0.12, base.b - max(base.r, base.g));
  float sky = blue * smoothstep(0.45, 0.6, lum);
  float water = blue * (1.0 - smoothstep(0.4, 0.55, lum));
  float cloud = (1.0 - smoothstep(0.05, 0.14, sat)) * smoothstep(0.78, 0.92, lum);
  float warm = smoothstep(0.0, 0.1, base.r - base.b) * (1.0 - green) * (1.0 - blue);
  float stone = (1.0 - smoothstep(0.06, 0.22, sat)) * smoothstep(0.1, 0.25, lum) * (1.0 - cloud);
  vec4 k = vec4(green, warm, stone, water);
  vec2 P = uv * u_src;
  vec2 e = 0.9 / u_src;
  float h0 = H(uv, k, cloud, water), hx = H(uv + vec2(e.x, 0.0), k, cloud, water), hy = H(uv + vec2(0.0, e.y), k, cloud, water);
  vec3 N = normalize(vec3(-(hx - h0) * 2.2, -(hy - h0) * 2.2, 1.0));
  vec3 Ld = normalize(vec3(-0.55 + 0.12 * sin(u_time * 0.35), -0.6, 0.62));
  vec2 sd = normalize(Ld.xy) / u_src;
  float occ = 0.0;
  for (int i = 1; i <= 6; i++) { float fi = float(i); occ = max(occ, hl(uv + sd * fi * 1.6, 1.0) * 1.7 - (h0 + fi * 0.07)); }
  float shadow = 1.0 - 0.65 * smoothstep(0.0, 0.12, occ) * (1.0 - sky) * (1.0 - water);
  float ao = 1.0 - clamp((hl(uv, 4.0) * 1.7 - hl(uv, 0.6) * 1.7) * 1.6, 0.0, 0.5);
  float dt = detail(uv, k, cloud);
  vec3 alb = mix(vec3(lum), base, 0.88);
  alb *= 1.0 + dt * (0.8 * green + 0.7 * warm + 0.6 * stone + 0.25 * water);
  alb = mix(alb, alb * vec3(0.8, 1.12, 0.65), green * 0.5 * vn(P * 1.1));
  alb = mix(alb, alb * vec3(1.1, 0.95, 0.8), warm * 0.35 * vn(P * 0.5));
  alb = mix(alb, skyAt(uv), sky * 0.92);
  alb = mix(alb, mix(blur(uv, 3.5), skyAt(uv) * 0.72 + vec3(0.0, 0.05, 0.08), 0.35), water);
  alb = pow(clamp(alb, 0.0, 1.0), vec3(2.2));
  float diff = max(dot(N, Ld), 0.0);
  vec3 sun = vec3(1.0, 0.9, 0.74) * 1.35;
  vec3 amb = mix(vec3(0.16, 0.14, 0.12), vec3(0.2, 0.3, 0.45), clamp(0.75 - N.y * 0.5, 0.0, 1.0));
  float nh = max(dot(N, normalize(Ld + vec3(0.0, 0.0, 1.0))), 0.0);
  float glint = pow(nh, 34.0) * (0.1 + 0.35 * stone + 0.15 * warm + 0.06 * green) + water * pow(nh, 60.0) * 1.1;
  vec3 bounce = pow(blur(uv, 6.0), vec3(2.2)) * 0.22;
  vec3 lit = alb * (amb * ao + sun * diff * shadow + bounce * ao);
  vec3 col = mix(lit, alb * 1.05, sky * 0.9) + sun * glint * shadow;
  col += pow(max(blur(uv, 5.0) - 0.55, 0.0), vec3(2.2)) * 0.8 * (1.0 - sky);
  col += vec3(1.0, 0.95, 0.85) * water * smoothstep(0.8, 1.0, L(T(uv))) * (0.35 + 0.65 * hash(floor(uv * u_src) + floor(u_time * 3.0))) * 0.6;
  col = mix(col, vec3(0.72, 0.82, 0.93), smoothstep(0.62, 0.36, uv.y) * (1.0 - sky) * 0.3);
  col *= 1.1;
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  float l2 = L(col);
  col = mix(col * vec3(0.94, 1.0, 1.08), col * vec3(1.06, 1.0, 0.92), smoothstep(0.2, 0.8, l2));
  vec2 q = uv - 0.5;
  col *= 1.0 - 0.5 * dot(q, q);
  col += (hash(gl_FragCoord.xy + fract(u_time) * 61.0) - 0.5) * 0.02 * (1.0 - 0.6 * sky);
  return col; }` },
  claymation: { name: 'Claymation', gated: true, body: String.raw`
float hl(vec2 uv, float r){ vec2 e = r / u_src;
  return L(T(uv)) * 0.36 + (L(T(uv + vec2(e.x, 0.0))) + L(T(uv - vec2(e.x, 0.0))) + L(T(uv + vec2(0.0, e.y))) + L(T(uv - vec2(0.0, e.y)))) * 0.16; }
float HC(vec2 uv){ return hl(uv, 2.0) * 2.2 + (fbm(uv * u_src * 2.0) - 0.5) * 0.25; }
vec3 shade(vec2 uv){
  float st = floor(u_time * 12.0);
  vec2 P = uv * u_src * 3.0;
  uv += (vec2(vn(P * 0.7 + st * 1.3), vn(P.yx * 0.7 - st * 0.9)) - 0.5) * 1.3 / u_src;
  vec3 base = blur(uv, 1.0);
  base = floor(base * 7.0 + 0.5) / 7.0 * 0.6 + base * 0.4;
  base = mix(vec3(L(base)), base, 1.25);
  vec2 e = 1.5 / u_src;
  float h0 = HC(uv), hx = HC(uv + vec2(e.x, 0.0)), hy = HC(uv + vec2(0.0, e.y));
  vec3 N = normalize(vec3(-(hx - h0) * 2.2, -(hy - h0) * 2.2, 1.0));
  vec3 Ld = normalize(vec3(-0.5, -0.6, 0.65));
  float wrap = pow(clamp(dot(N, Ld) * 0.5 + 0.5, 0.0, 1.0), 1.5);
  float sp = pow(max(dot(N, normalize(Ld + vec3(0.0, 0.0, 1.0))), 0.0), 20.0) * 0.3;
  vec3 clay = base * (0.88 + 0.24 * fbm(P * 1.5));
  vec3 col = clay * (0.35 + 0.95 * wrap) + vec3(sp);
  float ink = smoothstep(0.25, 0.9, edge(uv));
  return mix(col, base * 0.35, ink * 0.55); }` }
};
