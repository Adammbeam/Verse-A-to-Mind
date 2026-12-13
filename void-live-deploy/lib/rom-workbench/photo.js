// verse-rom-workbench: the photo Real-Life pipeline. Pass 1 renders four small maps at the emulator's 256x240 (materials, slope, shadow, water),
// pass 2 shades the screen from them with real photographed surfaces (shaders-photo.js). Two passes cost far less than one heavy shader over the whole
// screen, because the expensive reading of the picture happens on 61,000 pixels, not 860,000.
import { VERTEX } from './shaders-common.js';
import { GBUF, FINAL } from './shaders-photo.js';

// the sky colour of a frame: the commonest colour along the top edge, as 0..1 RGB; a ROM's palette decides it, so it is read, not assumed
export function skyColour(px, w = 256, y0 = 8, y1 = 14) {
  const seen = new Map();
  for (let y = y0; y < y1; y++) for (let x = 8; x < w - 8; x++) { const v = px[y * w + x] & 0xffffff; seen.set(v, (seen.get(v) || 0) + 1); }
  let best = 0, n = -1;
  for (const [v, c] of seen) if (c > n) { best = v; n = c; }
  return [(best & 255) / 255, ((best >> 8) & 255) / 255, ((best >> 16) & 255) / 255];
}

export const ATLAS = { albedo: '/games/rom-workbench/photo/albedo.jpg', nra: '/games/rom-workbench/photo/nra.jpg' };

function compile(gl, vs, fs, name) {
  const make = (type, text) => {
    const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, vs)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'a_pos'); gl.bindAttribLocation(p, 1, 'a_uv');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

export class PhotoPipeline {
  constructor(gl, w = 256, h = 240, atlas = ATLAS) {
    this.gl = gl; this.w = w; this.h = h; this.atlas = atlas;
    this.ok = false; this.atlasReady = false; this.error = '';
  }
  get ready() { return this.ok && this.atlasReady; }

  init() {
    const gl = this.gl;
    try {
      this.gbuf = compile(gl, VERTEX, GBUF, 'photo/maps');
      this.final = compile(gl, VERTEX, FINAL, 'photo/shade');
      this.maps = [0, 1, 2, 3].map((i) => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.w, this.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i === 0 || i === 2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      });
      this.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      this.maps.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
      gl.drawBuffers([0, 1, 2, 3].map((i) => gl.COLOR_ATTACHMENT0 + i));
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error('photo: four render targets are not available (' + status + ')');
      this.ok = true;
      this.loadAtlas();
    } catch (e) { this.error = e.message; this.ok = false; }
    return this.ok;
  }

  loadAtlas() {
    const gl = this.gl;
    const load = (url) => new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error('photo: ' + url + ' did not load')); im.src = url; });
    Promise.all([load(this.atlas.albedo), load(this.atlas.nra)]).then(([a, n]) => {
      this.alb = gl.createTexture(); this.nra = gl.createTexture();
      for (const [t, im] of [[this.alb, a], [this.nra, n]]) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      this.atlasReady = true;
    }).catch((e) => { this.error = e.message; });
  }

  // frameTex: the emulator frame (mipmapped) is bound to the 2D slot by the renderer; draws two passes and leaves the canvas finished
  draw({ frameTex, canvas, time, scroll, cut, sky }) {
    if (!this.ready) return false;
    const gl = this.gl, bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
    bind(0, frameTex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.gbuf.p);
    gl.uniform1i(this.gbuf.u.u_tex, 0); gl.uniform2f(this.gbuf.u.u_src, this.w, this.h); gl.uniform1f(this.gbuf.u.u_time, time); gl.uniform3f(this.gbuf.u.u_sky, sky[0], sky[1], sky[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    bind(1, this.maps[0]); gl.generateMipmap(gl.TEXTURE_2D);
    bind(2, this.maps[1]); bind(3, this.maps[2]); gl.generateMipmap(gl.TEXTURE_2D); bind(4, this.maps[3]); bind(5, this.alb); bind(6, this.nra);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(this.final.p);
    const u = this.final.u;
    ['u_tex', 'u_g0', 'u_g1', 'u_g2', 'u_g3', 'u_alb', 'u_nra'].forEach((n, i) => gl.uniform1i(u[n], i));
    gl.uniform2f(u.u_src, this.w, this.h); gl.uniform2f(u.u_res, canvas.width, canvas.height); gl.uniform2f(u.u_scroll, scroll[0], scroll[1]);
    gl.uniform1f(u.u_time, time); gl.uniform1f(u.u_cut, cut); gl.uniform3f(u.u_sky, sky[0], sky[1], sky[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    bind(0, frameTex);
    return true;
  }
}
