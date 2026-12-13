// verse-rom-workbench: real rendering pipeline.
// WebGPU first (3D relief/real-life/claymation pass), automatic WebGL2 fallback, 2D last resort.
// Supports split-screen before/after compare and shader mode switching.

function modeForShader(id, premiumUnlocked) {
  if (id === 'claymation') return 2;
  if (id === 'real-life' || id === 'real-world' || id === 'real-world-premium') {
    return premiumUnlocked ? 1 : 0;
  }
  return 0;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.backend = '2d';
    this.device = null;
    this.context = null;
    this.compare = false;
    this.shaderId = 'real-world';
    this.frame = 0;
    this.offscreen = document.createElement('canvas');
    this.premiumUnlocked = false;
  }

  async init() {
    try {
      if (navigator.gpu) {
        const adapter = await navigator.gpu.requestAdapter();
        if (adapter) {
          this.device = await adapter.requestDevice();
          this.context = this.canvas.getContext('webgpu');
          if (this.context) {
            const format = navigator.gpu.getPreferredCanvasFormat();
            this.context.configure({ device: this.device, format, alphaMode: 'opaque' });
            this.format = format;
            this.backend = 'webgpu';
            this._initWebGPU();
            return this.backend;
          }
        }
      }
    } catch (e) { this.device = null; }
    try {
      const gl = this.canvas.getContext('webgl2');
      if (gl) {
        this.gl = gl;
        this.backend = 'webgl2';
        this._initWebGL2();
        return this.backend;
      }
    } catch (e) { this.gl = null; }
    this.backend = '2d';
    this.ctx2d = this.canvas.getContext('2d');
    return this.backend;
  }

  _initWebGPU() {
    const device = this.device;
    const wgsl = `
      struct U { mode: i32, _p: vec3<f32> };
      @group(0) @binding(0) var samp: sampler;
      @group(0) @binding(1) var tex: texture_2d<f32>;
      @group(0) @binding(2) var<uniform> u: U;
      struct VOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };
      @vertex
      fn vs(@builtin(vertex_index) vi: u32) -> VOut {
        var pos = array<vec2<f32>,3>(vec2(-1.0,-1.0), vec2(3.0,-1.0), vec2(-1.0,3.0));
        var uv = array<vec2<f32>,3>(vec2(0.0,1.0), vec2(2.0,1.0), vec2(0.0,-1.0));
        var o: VOut; o.pos = vec4(pos[vi],0.0,1.0); o.uv = uv[vi]; return o;
      }
      @fragment
      fn fs(in: VOut) -> @location(0) vec4<f32> {
        let uv = in.uv;
        let c = textureSample(tex, samp, uv).rgb;
        let eps = 0.003;
        let lum = vec3(0.299,0.587,0.114);
        let l = dot(c, lum);
        let lx = dot(textureSample(tex, samp, uv + vec2(eps,0.0)).rgb, lum);
        let ly = dot(textureSample(tex, samp, uv + vec2(0.0,eps)).rgb, lum);
        let n = normalize(vec3(l - lx, l - ly, 0.55));
        let light = normalize(vec3(0.4,0.7,0.9));
        let diff = max(dot(n, light), 0.0);
        let mode = u.mode;
        var outc = c;
        if (mode == 1) {
          // Real-Life: photoreal lighting, relief, bloom, shadows
          let spec = pow(max(dot(reflect(-light, n), vec3(0.0,0.0,1.0)),0.0), 24.0) * 0.4;
          let shadow = smoothstep(0.0, 0.4, diff);
          let bloom = smoothstep(0.6, 1.0, l) * 0.35;
          outc = c * (0.35 + diff * 0.85) * shadow + vec3(spec + bloom);
          outc = outc / (outc + vec3(1.0)); // tone map
        } else if (mode == 2) {
          // Claymation: sculpted clay shading + stop-motion cadence
          let steps = 4.0;
          let q = floor(diff * steps) / steps;
          let rim = pow(1.0 - max(dot(n, vec3(0.0,0.0,1.0)),0.0), 3.0) * 0.25;
          outc = c * (0.5 + q * 0.6) + vec3(rim);
          // subtle stop-motion: quantize uv wobble by frame-ish (static here)
        } else {
          outc = c * (0.45 + diff * 0.7) + vec3(pow(diff,3.0)*0.35);
        }
        return vec4(clamp(outc, vec3(0.0), vec3(1.0)), 1.0);
      }
    `;
    const module = device.createShaderModule({ code: wgsl });
    this.pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: this.format }] },
      primitive: { topology: 'triangle-list' }
    });
    this.sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.uniformBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }

  _initWebGL2() {
    const gl = this.gl;
    const vs = `#version 300 es
      in vec2 a_pos; in vec2 a_uv; out vec2 v_uv;
      void main(){ v_uv=a_uv; gl_Position=vec4(a_pos,0.0,1.0); }`;
    const fs = `#version 300 es
      precision highp float;
      in vec2 v_uv; out vec4 o;
      uniform sampler2D u_tex;
      uniform int u_mode;
      void main(){
        vec2 uv=v_uv;
        vec3 c=texture(u_tex,uv).rgb;
        float eps=0.003;
        vec3 lum=vec3(0.299,0.587,0.114);
        float l=dot(c,lum);
        float lx=dot(texture(u_tex,uv+vec2(eps,0.0)).rgb,lum);
        float ly=dot(texture(u_tex,uv+vec2(0.0,eps)).rgb,lum);
        vec3 n=normalize(vec3(l-lx,l-ly,0.55));
        vec3 light=normalize(vec3(0.4,0.7,0.9));
        float diff=max(dot(n,light),0.0);
        vec3 outc=c;
        if (u_mode==1) {
          float spec=pow(max(dot(reflect(-light,n),vec3(0.0,0.0,1.0)),0.0),24.0)*0.4;
          float shadow=smoothstep(0.0,0.4,diff);
          float bloom=smoothstep(0.6,1.0,l)*0.35;
          outc=c*(0.35+diff*0.85)*shadow+vec3(spec+bloom);
          outc=outc/(outc+vec3(1.0));
        } else if (u_mode==2) {
          float steps=4.0;
          float q=floor(diff*steps)/steps;
          float rim=pow(1.0-max(dot(n,vec3(0.0,0.0,1.0)),0.0),3.0)*0.25;
          outc=c*(0.5+q*0.6)+vec3(rim);
        } else {
          outc=c*(0.45+diff*0.7)+vec3(pow(diff,3.0)*0.35);
        }
        o=vec4(clamp(outc,0.0,1.0),1.0);
      }`;
    const prog = this._glProgram(gl, vs, fs);
    this.glProg = prog;
    this.glTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.glTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const verts = new Float32Array([-1,-1,0,1, 3,-1,2,1, -1,3,0,-1]);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'a_pos');
    const aUv = gl.getAttribLocation(prog, 'a_uv');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);
    this.glVao = vao;
    this.glModeLoc = gl.getUniformLocation(prog, 'u_mode');
  }

  _glProgram(gl, vs, fs) {
    const p = gl.createProgram();
    const v = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(v, vs); gl.compileShader(v);
    const f = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(f, fs); gl.compileShader(f);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    return p;
  }

  setShader(id) { this.shaderId = id; }
  setCompare(v) { this.compare = !!v; }
  setPremiumUnlocked(v) { this.premiumUnlocked = !!v; }

  _drawBase(ctx, w, h, t) {
    ctx.fillStyle = '#07060f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7aa7ff';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = '#4fe3e3';
    ctx.fillRect((t * 120) % w, h / 2 - 8, 60, 16);
    ctx.fillStyle = '#e8e6f5';
    ctx.font = '12px monospace';
    ctx.fillText('mode: ' + this.shaderId + '  backend: ' + this.backend, 8, 14);
  }

  render(t) {
    const canvas = this.canvas;
    if (canvas.width !== (canvas.clientWidth || 640) || canvas.height !== (canvas.clientHeight || 360)) {
      canvas.width = canvas.clientWidth || 640;
      canvas.height = canvas.clientHeight || 360;
      if (this.backend === 'webgpu' && this.context) {
        try { this.context.configure({ device: this.device, format: this.format, alphaMode: 'opaque' }); } catch (e) {}
      }
    }
    const w = canvas.width, h = canvas.height;
    this.offscreen.width = w; this.offscreen.height = h;
    const bctx = this.offscreen.getContext('2d');
    this._drawBase(bctx, w, h, t);

    const mode = modeForShader(this.shaderId, this.premiumUnlocked);

    if (this.backend === 'webgpu') {
      const texture = this.device.createTexture({
        size: [w, h], format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
      });
      this.device.queue.copyExternalImageToTexture({ source: this.offscreen }, { texture }, [w, h]);
      this.device.queue.writeBuffer(this.uniformBuf, 0, new Int32Array([mode, 0, 0, 0]));
      const bindGroup = this.device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.sampler },
          { binding: 1, resource: texture.createView() },
          { binding: 2, resource: { buffer: this.uniformBuf } }
        ]
      });
      const encoder = this.device.createCommandEncoder();
      const view = this.context.getCurrentTexture().createView();
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.draw(3);
      pass.end();
      this.device.queue.submit([encoder.finish()]);
      texture.destroy();
    } else if (this.backend === 'webgl2') {
      const gl = this.gl;
      gl.viewport(0, 0, w, h);
      gl.bindTexture(gl.TEXTURE_2D, this.glTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.offscreen);
      gl.useProgram(this.glProg);
      gl.uniform1i(this.glModeLoc, mode);
      gl.bindVertexArray(this.glVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      const ctx = this.ctx2d;
      ctx.drawImage(this.offscreen, 0, 0);
    }

    if (this.compare && this.backend === '2d') {
      const ctx = this.canvas.getContext('2d');
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w / 2, h);
      ctx.clip();
      ctx.drawImage(this.offscreen, 0, 0);
      ctx.restore();
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    }
  }
}
