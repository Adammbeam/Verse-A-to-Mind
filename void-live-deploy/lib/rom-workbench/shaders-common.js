// verse-rom-workbench: the GLSL every shader shares (WebGL2). A shader is a body that defines vec3 shade(vec2 uv): uv runs 0..1 over the
// 256x240 frame, top left first. The wrapper adds the split (u_cut) so the original stays visible on its side of the line.
export const VERTEX = '#version 300 es\nin vec2 a_pos; in vec2 a_uv; out vec2 v_uv;\nvoid main(){ v_uv = a_uv; gl_Position = vec4(a_pos, 0.0, 1.0); }\n';

export const PRELUDE = '#version 300 es\n' +
'precision highp float;\n' +
'uniform sampler2D u_tex; uniform vec2 u_src; uniform vec2 u_res; uniform float u_time; uniform float u_cut;\n' +
'in vec2 v_uv; out vec4 o;\n' +
'const float OVERSCAN = 8.0;\n' +
'vec3 T(vec2 uv){ return texture(u_tex, uv).rgb; }\n' +
'vec3 TL(vec2 uv, float r){ return textureLod(u_tex, uv, log2(max(r, 1.0))).rgb; }\n' +
'float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }\n' +
'float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n' +
'float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);\n' +
'  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }\n' +
'float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }\n' +
'vec3 blur(vec2 uv, float r){ vec2 px = r / u_src; float lod = r * 0.8; vec3 s = TL(uv, lod) * 0.2;\n' +
'  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996; float d = sqrt((float(i) + 0.5) / 12.0); s += TL(uv + vec2(cos(a), sin(a)) * d * px, lod) * (0.8 / 12.0); }\n' +
'  return s; }\n' +
'float edge(vec2 uv){ vec2 e = 1.0 / u_src; float a = L(T(uv + vec2(-e.x, -e.y))), b = L(T(uv + vec2(0.0, -e.y))), c = L(T(uv + vec2(e.x, -e.y)));\n' +
'  float d = L(T(uv + vec2(-e.x, 0.0))), f = L(T(uv + vec2(e.x, 0.0)));\n' +
'  float g = L(T(uv + vec2(-e.x, e.y))), h = L(T(uv + vec2(0.0, e.y))), i = L(T(uv + vec2(e.x, e.y)));\n' +
'  float sx = (c + 2.0 * f + i) - (a + 2.0 * d + g), sy = (g + 2.0 * h + i) - (a + 2.0 * b + c); return length(vec2(sx, sy)); }\n';

export const MAIN = '\nvoid main(){\n' +
'  vec2 uv = (vec2(OVERSCAN) + v_uv * (u_src - 2.0 * vec2(OVERSCAN))) / u_src;\n' +
'  vec3 c = shade(uv);\n' +
'  if (v_uv.x < u_cut) c = T((floor(uv * u_src) + 0.5) / u_src);\n' +
'  if (u_cut > 0.0 && abs(v_uv.x - u_cut) < 1.5 / u_res.x) c = vec3(1.0);\n' +
'  o = vec4(clamp(c, 0.0, 1.0), 1.0);\n}\n';

export const fragment = (body) => PRELUDE + body + MAIN;
