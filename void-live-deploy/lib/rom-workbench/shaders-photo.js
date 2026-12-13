// verse-rom-workbench: the two passes of the photo Real-Life pipeline (photo.js runs them).
// Pass 1 runs once per emulator pixel (256x240): it reads each pixel as a material (grass and leaves, bark, soil and brick, stone, water, sky, cloud),
// works out the surface slope, the sun shadow and the ambient occlusion, and finds how far each water pixel is below the waterline. Four small maps.
// Pass 2 runs once per screen pixel: it lays real photographed surfaces (CC0 photo textures, anchored to the scrolling world) over those materials,
// lights them with the sun, mirrors the scene in the water, paints the sky, then grades like a camera.
export const GBUF = String.raw`#version 300 es
precision highp float;
uniform sampler2D u_tex; uniform vec2 u_src; uniform float u_time; uniform vec3 u_sky;
in vec2 v_uv;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2; layout(location = 3) out vec4 o3;
vec3 T(vec2 uv){ return texture(u_tex, uv).rgb; }
vec3 P(vec2 d){ return texelFetch(u_tex, clamp(ivec2(v_uv * u_src) + ivec2(d), ivec2(0), ivec2(u_src) - 1), 0).rgb; }
vec3 TL(vec2 uv, float r){ return textureLod(u_tex, uv, log2(max(r, 1.0))).rgb; }
float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float skyM(vec3 c){ vec3 d = abs(c - u_sky); return 1.0 - smoothstep(0.04, 0.1, max(d.r, max(d.g, d.b))); }
float blueOf(vec3 c){ return smoothstep(0.0, 0.12, c.b - max(c.r, c.g)); }
float warmOf(vec3 c){
  float g = smoothstep(0.0, 0.12, c.g - max(c.r, c.b)), b = blueOf(c);
  float red = smoothstep(0.4, 0.2, c.g / (c.r + 0.01)) * smoothstep(0.3, 0.5, c.r);
  return smoothstep(0.0, 0.1, c.r - c.b) * (1.0 - g) * (1.0 - b) * (1.0 - red) * (1.0 - skyM(c)); }
float waterOf(vec3 c){ return blueOf(c) * (1.0 - smoothstep(0.4, 0.55, L(c))) * (1.0 - skyM(c)); }
float skyOf(vec3 c){ return skyM(c); }
float hl(vec2 uv, float r){ vec2 e = r / u_src; float lod = r;
  return L(TL(uv, lod)) * 0.36 + (L(TL(uv + vec2(e.x, 0.0), lod)) + L(TL(uv - vec2(e.x, 0.0), lod)) + L(TL(uv + vec2(0.0, e.y), lod)) + L(TL(uv - vec2(0.0, e.y), lod))) * 0.16; }
float solid(vec2 uv){ return 1.0 - blueOf(T(uv)); }
float dome(vec2 uv){ vec2 px = 1.0 / u_src; float s = solid(uv) * 0.2;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; s += solid(uv + vec2(cos(a), sin(a)) * px * 5.0) * 0.1; }
  return s * s * 1.6; }
float Hh(vec2 uv){ float w = waterOf(T(uv)); return (hl(uv, 2.2) * 1.2 + dome(uv) * 2.0) * (1.0 - 0.9 * w); }
void main(){
  vec2 uv = v_uv;
  vec3 c = P(vec2(0.0));
  float lum = L(c);
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / (mx + 0.001);
  float green = smoothstep(0.0, 0.12, c.g - max(c.r, c.b)), blue = blueOf(c);
  float sky = skyM(c), water = waterOf(c);
  float cloud = (1.0 - sky) * (1.0 - smoothstep(0.1, 0.28, sat)) * smoothstep(0.3, 0.5, lum);
  float wN = 0.0, sN = 0.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; vec2 dd = vec2(cos(a), sin(a));
    sN += skyOf(P(dd * 10.0)); wN += waterOf(P(dd * 4.0)); }
  cloud *= smoothstep(0.2, 0.5, sN / 8.0 * 2.0);
  float foam = smoothstep(0.55, 0.8, wN / 8.0) * smoothstep(0.6, 0.8, lum) * (1.0 - smoothstep(0.1, 0.25, sat));
  float wReg = smoothstep(0.12, 0.4, wN / 8.0);
  water = max(water, wReg * max(blue, foam)); sky *= 1.0 - wReg; cloud *= 1.0 - max(foam, wReg);
  float warm = warmOf(c);
  float stone = (1.0 - smoothstep(0.06, 0.22, sat)) * smoothstep(0.1, 0.25, lum) * (1.0 - cloud) * (1.0 - water) * (1.0 - sky);
  float vc = 0.0, hc = 0.0;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; float k = float(i) * 4.0; vc += warmOf(P(vec2(0.0, k))); hc += warmOf(P(vec2(k, 0.0))); }
  float bark = warm * smoothstep(-0.05, 0.2, (vc - hc) / 6.0);
  float ground = warm - bark;
  float d = 0.0;
  if (water > 0.3) { int gap = 0; for (int i = 1; i <= 30; i++) { vec3 q = P(vec2(0.0, -float(i))); bool wq = waterOf(q) > 0.3 || (L(q) > 0.75 && blueOf(q) < 0.05 && wN > 2.0); if (wq) gap = 0; else gap++; if (gap >= 3) { d = float(i - 2); break; } d = float(i); } }
  float h0 = Hh(uv); vec2 e = 0.9 / u_src;
  vec3 N = normalize(vec3(-(Hh(uv + vec2(e.x, 0.0)) - h0) * 2.2, -(Hh(uv + vec2(0.0, e.y)) - h0) * 2.2, 1.0));
  vec3 Ld = normalize(vec3(-0.55 + 0.12 * sin(u_time * 0.35), -0.6, 0.62));
  vec2 sd = normalize(Ld.xy) / u_src; float occ = 0.0;
  for (int i = 1; i <= 6; i++) { float fi = float(i); occ = max(occ, hl(uv + sd * fi * 1.6, 1.0) * 1.7 - (h0 + fi * 0.07)); }
  float shadow = 1.0 - 0.65 * smoothstep(0.0, 0.12, occ) * (1.0 - sky) * (1.0 - water);
  float ao = 1.0 - clamp((hl(uv, 4.0) * 1.7 - hl(uv, 0.6) * 1.7) * 1.6, 0.0, 0.5);
  o0 = vec4(c, 1.0);
  o1 = vec4(green, bark, ground, stone);
  o2 = vec4(sky, cloud, shadow, ao);
  o3 = vec4(water, d / 32.0, N.xy * 0.5 + 0.5);
}
`;
export const FINAL = String.raw`#version 300 es
precision highp float;
uniform sampler2D u_tex, u_g0, u_g1, u_g2, u_g3, u_alb, u_nra;
uniform vec2 u_src, u_res, u_scroll; uniform float u_time, u_cut; uniform vec3 u_sky;
in vec2 v_uv; out vec4 o;
const float OS = 8.0;
const vec3 MEAN[6] = vec3[6](vec3(0.267,0.359,0.158), vec3(0.290,0.397,0.097), vec3(0.484,0.476,0.449), vec3(0.598,0.576,0.343), vec3(0.724,0.581,0.418), vec3(0.399,0.385,0.350));
float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float f3(vec2 p){ return vn(p) * 0.57 + vn(p * 2.03 + 17.0) * 0.29 + vn(p * 4.1 + 31.0) * 0.14; }
vec2 G(vec2 uv){ return vec2(uv.x, 1.0 - uv.y); }
vec3 lin(vec3 c){ return pow(clamp(c, 0.0, 1.0), vec3(2.2)); }
// one atlas tile, repeating, with the gradients of the unwrapped coordinate so the seams stay clean
vec4 tile(sampler2D S, int t, vec2 Q, vec2 dx, vec2 dy){
  vec2 o0 = vec2(float(t - (t / 3) * 3), float(t / 3)); vec2 f = fract(Q);
  return textureGrad(S, (o0 + 0.0078 + f * 0.9844) / vec2(3.0, 2.0), dx * 0.9844 / vec2(3.0, 2.0), dy * 0.9844 / vec2(3.0, 2.0)); }
vec3 skyAt(vec2 uv);
vec3 skyFull(vec2 uvq, vec2 PWq);
float dayf(){ return smoothstep(0.08, 0.5, L(u_sky)); }
vec3 skyAt(vec2 uv){
  vec3 s = mix(u_sky * vec3(0.7, 0.78, 0.92), mix(u_sky, vec3(L(u_sky) * 0.5 + 0.55), 0.5), smoothstep(0.0, 0.8, uv.y * 1.05));
  return s + vec3(1.0, 0.9, 0.7) * pow(max(0.0, 1.0 - length(uv - vec2(0.12, 0.04)) * 1.5), 3.0) * 0.35 * dayf(); }
vec3 skyFull(vec2 uvq, vec2 PWq){
  vec3 s = lin(skyAt(uvq)); float cn = f3(PWq * 0.045 + vec2(u_time * 0.2, 0.0));
  vec3 cc = mix(vec3(0.55, 0.62, 0.74), vec3(1.05, 1.0, 0.95), smoothstep(0.25, 0.7, cn + 0.25 * (0.5 - uvq.y)));
  return mix(s, cc * (0.2 + 0.8 * dayf()), 0.22 * smoothstep(0.55, 0.8, cn) * dayf()); }
void main(){
  vec2 uvc = (vec2(OS) + v_uv * (u_src - 2.0 * vec2(OS))) / u_src;
  vec2 px = uvc * u_src;
  float k = u_res.x / (u_src.x - 2.0 * OS);
  vec2 fr = fract(px); float w = 0.5 / k;
  vec2 m = clamp((fr - 1.0 + w) / (2.0 * w), 0.0, 1.0) - clamp((w - fr) / (2.0 * w), 0.0, 1.0);
  vec2 s = (floor(px) + 0.5 + m) / u_src;
  vec2 PWw = px + u_scroll;
  s += (vec2(f3(PWw * 0.11), f3(PWw * 0.11 + 19.0)) - 0.5) * 1.3 / u_src;
  vec2 gs = G(s);
  float dofLod = 0.3 + 1.4 * smoothstep(0.3, 1.0, abs(uvc.y - 0.55) * 2.0);
  vec3 base = textureLod(u_g0, gs, dofLod).rgb;
  vec4 g1 = texture(u_g1, gs), g2 = texture(u_g2, gs), g3 = texture(u_g3, gs);
  float wF = g1.r, wB = g1.g, wD = g1.b, wS = g1.a, sky = g2.r, cloud = g2.g, shadow = g2.b, ao = g2.a, water = g3.r;
  vec3 Nm = vec3(g3.ba * 2.0 - 1.0, 0.0); Nm.z = sqrt(max(0.0, 1.0 - dot(Nm.xy, Nm.xy)));
  vec2 PW = px + u_scroll;
  vec2 ddx = dFdx(PW), ddy = dFdy(PW);
  vec3 detail = vec3(1.0); vec3 tn = vec3(0.0); float tao = 1.0, spec = 0.0; vec3 pc = vec3(0.0); float pw = 0.0; float bl = L(base);
  float mixN = f3(PW * 0.05);
  if (wF > 0.02) {
    vec2 Q = PW / 36.0; vec4 a = tile(u_alb, 0, Q, ddx / 36.0, ddy / 36.0);
    vec2 Q2 = PW / 52.0 + 3.7; vec4 b = tile(u_alb, 1, Q2, ddx / 52.0, ddy / 52.0);
    vec3 t = mix(a.rgb, b.rgb, smoothstep(0.3, 0.7, mixN)); vec3 mean = mix(MEAN[0], MEAN[1], smoothstep(0.3, 0.7, mixN));
    detail = mix(detail, clamp(t / mean, 0.25, 3.0), wF * 0.95); pc += t * clamp(bl / L(mean), 0.45, 2.2) * wF; pw += wF;
    vec4 n = tile(u_nra, 0, Q, ddx / 36.0, ddy / 36.0); tn += vec3(n.rg * 2.0 - 1.0, 0.0) * wF * 0.7; tao = mix(tao, n.b, wF * 0.6);
    vec2 cq = PW * 0.2; float ch = f3(cq); vec2 cg = vec2(f3(cq + vec2(0.7, 0.0)) - ch, f3(cq + vec2(0.0, 0.7)) - ch);
    tn += vec3(cg * 3.2, 0.0) * wF * (1.0 - 0.5 * g2.r); tao *= mix(1.0, 0.55 + 0.9 * ch, wF * 0.8); }
  if (wB > 0.02) {
    vec2 Q = PW / vec2(26.0, 38.0) + 1.3; vec4 a = tile(u_alb, 2, Q, ddx / vec2(26.0, 38.0), ddy / vec2(26.0, 38.0));
    detail = mix(detail, clamp(a.rgb / MEAN[2], 0.25, 3.0), wB * 0.95); pc += a.rgb * clamp(bl / L(MEAN[2]), 0.45, 2.2) * wB; pw += wB;
    vec4 n = tile(u_nra, 2, Q, ddx / vec2(26.0, 38.0), ddy / vec2(26.0, 38.0)); tn += vec3(n.rg * 2.0 - 1.0, 0.0) * wB * 1.3; tao = mix(tao, n.b, wB * 0.4); }
  if (wD > 0.02) {
    vec2 Q = PW / 44.0 + 5.1; vec4 a = tile(u_alb, 3, Q, ddx / 44.0, ddy / 44.0);
    vec2 Q2 = PW / 40.0 + 2.2; vec4 b = tile(u_alb, 4, Q2, ddx / 40.0, ddy / 40.0);
    float bm = smoothstep(0.35, 0.65, f3(PW * 0.03 + 9.0));
    vec3 t = mix(a.rgb / MEAN[3], b.rgb / MEAN[4], bm);
    detail = mix(detail, clamp(t, 0.25, 3.0), wD * 0.95); pc += mix(a.rgb, b.rgb, bm) * clamp(bl / L(mix(MEAN[3], MEAN[4], bm)), 0.45, 2.2) * wD; pw += wD;
    vec4 n = mix(tile(u_nra, 3, Q, ddx / 44.0, ddy / 44.0), tile(u_nra, 4, Q2, ddx / 40.0, ddy / 40.0), bm); tn += vec3(n.rg * 2.0 - 1.0, 0.0) * wD * 1.0; tao = mix(tao, n.b, wD * 0.6); }
  if (wS > 0.02) {
    vec2 Q = PW / 42.0 + 7.7; vec4 a = tile(u_alb, 5, Q, ddx / 42.0, ddy / 42.0);
    detail = mix(detail, clamp(a.rgb / MEAN[5], 0.25, 3.0), wS * 0.9); pc += a.rgb * clamp(bl / L(MEAN[5]), 0.45, 2.2) * wS; pw += wS;
    vec4 n = tile(u_nra, 5, Q, ddx / 42.0, ddy / 42.0); tn += vec3(n.rg * 2.0 - 1.0, 0.0) * wS * 1.1; tao = mix(tao, n.b, wS * 0.5); spec = wS * 0.25; }
  vec3 alb = lin(mix(base * detail, pc / max(pw, 0.001), 0.85 * clamp(pw, 0.0, 1.0)));
  vec3 Ld = normalize(vec3(-0.55 + 0.12 * sin(u_time * 0.35), -0.6, 0.62));
  vec3 N = normalize(Nm + vec3(tn.x, -tn.y, 0.0) * 0.9);
  float diff = max(dot(N, Ld), 0.0);
  vec3 sun = vec3(1.0, 0.9, 0.74) * 1.35 * mix(0.3, 1.0, dayf());
  vec3 amb = mix(vec3(0.16, 0.14, 0.12), vec3(0.2, 0.3, 0.45), clamp(0.75 - N.y * 0.5, 0.0, 1.0));
  vec3 bounce = lin(textureLod(u_g0, gs, 4.0).rgb) * 0.22;
  float aoT = ao * tao;
  float nh = max(dot(N, normalize(Ld + vec3(0.0, 0.0, 1.0))), 0.0);
  vec3 lit = alb * (amb * aoT + sun * diff * shadow + bounce * aoT) + sun * pow(nh, 30.0) * (0.04 + spec) * shadow;
  // water: the scene above the waterline mirrored (sky and clouds where the mirror looks up), rippled, over a dark teal depth
  float dist = g3.g * 32.0;
  vec2 wp = PW * vec2(0.5, 1.2) + vec2(u_time * 0.6, u_time * 0.2);
  vec2 rip = vec2(vn(wp) - 0.5, vn(wp + 11.0) - 0.5);
  vec2 ruv = vec2(uvc.x + rip.x * (0.4 + dist * 0.1) * 2.0 / u_src.x, uvc.y - (2.0 * dist + 1.5) / u_src.y + rip.y * 0.6 / u_src.y);
  vec3 reflA = lin(textureLod(u_g0, G(ruv), 1.2 + dist * 0.12).rgb);
  float rsky = clamp(textureLod(u_g2, G(ruv), 1.0).r + step(ruv.y, 0.0), 0.0, 1.0);
  vec3 reflG = mix(vec3(L(reflA)), reflA, 0.3);
  vec3 refl = vec3(0.55, 0.8, 0.95) * mix(reflG, skyFull(clamp(ruv, 0.0, 1.0), PW + (ruv - uvc) * u_src), rsky);
  float fres = mix(0.7, 0.45, smoothstep(0.0, 22.0, dist)) * smoothstep(3.0, 12.0, dist);
  vec3 wb = lin(textureLod(u_g0, gs, 3.0).rgb);
  vec3 deep = vec3(0.012, 0.075, 0.115) + (wb.b - wb.r) * vec3(0.0, 0.06, 0.1);
  vec3 wcol = mix(deep, refl, fres);
  float gl = smoothstep(0.78, 1.0, vn(wp * vec2(2.5, 5.0) + u_time * 0.8) * 0.6 + vn(wp * 5.0 - u_time) * 0.5);
  wcol += vec3(1.0, 0.95, 0.85) * gl * 0.12 * shadow;
  wcol = mix(vec3(L(wcol)), wcol, 0.8);
  vec3 col = mix(lit, wcol, smoothstep(0.08, 0.45, water));
  // sky and cloud
  vec3 skc = lin(skyAt(uvc));
  float cn = f3(PW * 0.045 + vec2(u_time * 0.2, 0.0));
  float soft = textureLod(u_g2, gs, 2.4).g, toward = textureLod(u_g2, gs + vec2(-0.55, -0.6) * 5.0 / u_src, 2.4).g;
  float cd = soft + (f3(PW * 0.11 + 3.0) - 0.5) * 1.1 + (cn - 0.5) * 0.5;
  cloud = smoothstep(0.18, 0.62, cd) * smoothstep(0.01, 0.12, soft);
  float cshade = clamp(0.62 + (toward - soft) * -1.4 + (f3(PW * 0.2 + 9.0) - 0.5) * 0.5, 0.0, 1.0);
  vec3 cloudc = mix(vec3(0.5, 0.58, 0.72), vec3(1.08, 1.03, 0.97), cshade) * (0.18 + 0.82 * dayf());
  skc = mix(skc, cloudc, cloud * 0.95 + 0.22 * smoothstep(0.55, 0.8, cn) * sky);
  float skyE = smoothstep(0.42, 0.58, textureLod(u_g2, gs, 1.0).r + (f3(PW * 0.4) - 0.5) * 0.7);
  col = mix(col, skc, clamp(max(skyE, sky) * 0.0 + skyE + cloud, 0.0, 1.0));
  col = mix(col, vec3(0.62, 0.72, 0.85), smoothstep(0.62, 0.36, uvc.y) * (1.0 - sky) * (1.0 - cloud) * 0.3);
  col += pow(max(lin(textureLod(u_g0, gs, 3.0).rgb) - 0.45, 0.0), vec3(1.0)) * 0.5 * (1.0 - sky);
  col *= 1.1;
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  float l2 = L(col);
  col = mix(col * vec3(0.94, 1.0, 1.08), col * vec3(1.06, 1.0, 0.92), smoothstep(0.2, 0.8, l2));
  vec2 q = uvc - 0.5; col *= 1.0 - 0.5 * dot(q, q);
  col += (hash(gl_FragCoord.xy + fract(u_time) * 61.0) - 0.5) * 0.015;
  if (v_uv.x < u_cut) col = texture(u_tex, (floor(px) + 0.5) / u_src).rgb;
  if (u_cut > 0.0 && abs(v_uv.x - u_cut) < 1.5 / u_res.x) col = vec3(1.0);
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
