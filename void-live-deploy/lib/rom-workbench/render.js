// verse-rom-workbench: the renderer. One WebGL2 pass per shader over the emulator's 256x240 frame (shaders.js); the canvas is 3x the frame, so
// the original shader is pixel exact. Without WebGL2 the frame is drawn plain on a 2D canvas.
import { VERTEX } from './shaders-common.js';
import { fragmentOf, PROGRAMS } from './shaders.js';
import { PhotoPipeline, skyColour } from './photo.js';
import { ScrollTracker } from './scroll.js';

export const W = 256, H = 240, SCALE = 4, OVERSCAN = 8; // the picture is the frame less 8 pixels all round, as on a television

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.backend = 'none';
    this.shaderId = 'original';
    this.cut = 0;
    this.programs = new Map();
    this.frame = null;
    this.error = '';
    this.lite = false; // set by the governor when the phone cannot keep up: Real-Life then draws as its cheap fallback
    this.mode = 'plain'; // what the last draw used: 'plain', 'photo', or 'fallback' when a photo pipeline could not run
    this.tracker = new ScrollTracker();
    this.scroll = [0, 0];
    this.sky = [0.2, 0.6, 1];
    this.seen = 0;
    this.skyAt = false;
    this.setScale(SCALE);
  }

  setScale(n) {
    this.scale = n;
    this.canvas.width = (W - 2 * OVERSCAN) * n;
    this.canvas.height = (H - 2 * OVERSCAN) * n;
  }

  init() {
    const gl = this.canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) {
      this.ctx2d = this.canvas.getContext('2d');
      this.image = this.ctx2d.createImageData(W, H);
      this.backend = '2d';
      return this.backend;
    }
    this.gl = gl;
    this.backend = 'webgl2';
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, 3, -1, 2, 1, -1, 3, 0, -1]), gl.STATIC_DRAW);
    this.vao = vao;
    this.photo = new PhotoPipeline(gl, W, H);
    this.photo.init();
    return this.backend;
  }

  program(id) {
    if (this.programs.has(id)) return this.programs.get(id);
    const gl = this.gl;
    const src = fragmentOf(id);
    let prog = null;
    if (src) {
      const make = (type, text) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(id + ': ' + gl.getShaderInfoLog(s));
        return s;
      };
      try {
        const p = gl.createProgram();
        gl.attachShader(p, make(gl.VERTEX_SHADER, VERTEX));
        gl.attachShader(p, make(gl.FRAGMENT_SHADER, src));
        gl.bindAttribLocation(p, 0, 'a_pos');
        gl.bindAttribLocation(p, 1, 'a_uv');
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(id + ': ' + gl.getProgramInfoLog(p));
        prog = { p, u: Object.fromEntries(['u_tex', 'u_src', 'u_res', 'u_time', 'u_cut'].map((n) => [n, gl.getUniformLocation(p, n)])) };
      } catch (e) {
        this.error = e.message;
        console.error(e.message);
      }
    }
    this.programs.set(id, prog);
    return prog;
  }

  setShader(id) { this.shaderId = id; }
  setCut(v) { this.cut = v; }

  // pixels: Uint32Array(256*240), RGBA bytes
  setFrame(pixels) {
    this.frame = pixels;
    if (PROGRAMS[this.shaderId] && PROGRAMS[this.shaderId].pipeline) {
      this.scroll = this.tracker.update(pixels);
      if (!this.skyAt || this.seen++ % 30 === 0) { this.sky = skyColour(pixels); this.skyAt = true; }
    }
  }

  draw(time = 0) {
    if (!this.frame) return false;
    if (this.backend === '2d') {
      new Uint32Array(this.image.data.buffer).set(this.frame);
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      c.getContext('2d').putImageData(this.image, 0, 0);
      this.ctx2d.imageSmoothingEnabled = false;
      this.ctx2d.drawImage(c, 0, 0, this.canvas.width, this.canvas.height);
      return true;
    }
    const gl = this.gl;
    const spec = PROGRAMS[this.shaderId];
    let id = this.shaderId;
    this.mode = 'plain';
    if (spec && spec.pipeline) { this.mode = 'photo'; if (this.lite || !this.photo || !this.photo.ready) { id = spec.fallback; this.mode = 'fallback'; } }
    const prog = (this.mode === 'photo' ? this.program('original') : this.program(id)) || this.program('original');
    if (!prog) return false;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(this.frame.buffer, this.frame.byteOffset, this.frame.byteLength));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    if (this.mode === 'photo') return this.photo.draw({ frameTex: this.tex, canvas: this.canvas, time, scroll: this.scroll, cut: this.cut, sky: this.sky });
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(prog.p);
    gl.uniform1i(prog.u.u_tex, 0);
    gl.uniform2f(prog.u.u_src, W, H);
    gl.uniform2f(prog.u.u_res, this.canvas.width, this.canvas.height);
    gl.uniform1f(prog.u.u_time, time);
    gl.uniform1f(prog.u.u_cut, this.cut);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
}
