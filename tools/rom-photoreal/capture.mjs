// tools/rom-photoreal/capture.mjs: drives the ROM Workbench in headless Chrome one emulator frame at a time and saves PNGs.
//   node tools/rom-photoreal/capture.mjs --base https://a-to-mind.com --rom sample --scene sample --shader real-life --skip 60 --frames 90 --out /tmp/rp
//   --rom      'sample' (the page's own Sample ROM) or a path to a .nes file
//   --shader   a shader id from the page's select; 'none' saves only the 256x240 source frames
//   --sources  also save src-NNNN.png (256x240, the emulator frame before any shader)
//   --maps     for the photo pipeline, also save map0..map3 (its four small maps)
// Output: <out>/<scene>/src-NNNN.png and <out>/<scene>/<shader>-NNNN.png (the canvas, 960x896 at scale 4).
// The page loop is stopped and the emulator frame and the shader clock (u_time = frame/60) are driven here, so two runs give the same frames.
// The member gate is opened with the same localStorage key the page's own tests use (a2m.void.owner.v1); no secret is read or set.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] === undefined || process.argv[i + 1].startsWith('--') ? true : process.argv[i + 1]); };
const base = arg('base', 'https://a-to-mind.com'), rom = arg('rom', 'sample'), scene = arg('scene', 'sample'), shader = arg('shader', 'none');
const skip = +arg('skip', 60), frames = +arg('frames', 90), out = arg('out', '/tmp/rom-photoreal'), scale = arg('scale', '');
const sources = arg('sources', false) || shader === 'none';
const dir = out + '/' + scene; fs.mkdirSync(dir, { recursive: true });
const port = 9500 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--user-data-dir=/tmp/rp-' + port, '--remote-debugging-port=' + port, '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs; for (let i = 0; i < 80; i++) { try { const r = await fetch('http://127.0.0.1:' + port + '/json'); if (!r.ok) throw new Error('HTTP ' + r.status); tabs = await r.json(); if (tabs.length) break; } catch (e) { await sleep(250); } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300));
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value || a.description).join(' ').slice(0, 300)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
await send('Runtime.enable'); await send('Page.enable');
const url = base + '/games/rom-workbench/' + (rom === 'sample' ? '?sample' : '') + (shader !== 'none' ? (rom === 'sample' ? '&' : '?') + 'shader=' + shader : '');
await send('Page.navigate', { url: base + '/games/rom-workbench/' }); await sleep(1200);
await ev("localStorage.clear(); localStorage.setItem('a2m.void.owner.v1','test')");
await send('Page.navigate', { url }); await sleep(2500);
if (rom !== 'sample') {
  const doc = await send('DOM.getDocument'); const q = await send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '#rom' });
  await send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [fs.realpathSync(rom)] }); await sleep(1500);
}
await ev("(()=>{romWorkbench.state.running=false; const s=document.getElementById('shader'); if('" + shader + "'!=='none'){s.value='" + shader + "'; s.dispatchEvent(new Event('change'));}" + (scale ? 'romWorkbench.renderer.setScale(' + scale + ');' : '') + " return romWorkbench.state.core.loaded})()");
if (!(await ev('romWorkbench.state.core.loaded'))) { console.error('ROM did not load'); process.exit(2); }
await ev('(()=>{const c=romWorkbench.state.core; for(let i=0;i<' + skip + ';i++) c.frame(); return c.frames})()');
const saveUrl = (name, d) => fs.writeFileSync(dir + '/' + name + '.png', Buffer.from(d.split(',')[1], 'base64'));
if (shader !== 'none') { for (let i = 0; i < 40 && !(await ev('!romWorkbench.renderer.photo || !!(romWorkbench.renderer.photo.ready || romWorkbench.renderer.photo.error)')); i++) await sleep(250); }
const t0 = Date.now(); const ms = [], modes = new Set();
for (let i = 0; i < frames; i++) {
  const n = String(i).padStart(4, '0');
  const r = await ev("(async()=>{const w=romWorkbench, c=w.state.core; c.frame(); const t0=performance.now(); if('" + shader + "'!=='none'){ w.renderer.draw(" + i + "/60); if (w.renderer.gl) w.renderer.gl.finish(); } const dt=performance.now()-t0;" +
    "const px=c.pixels; const cv=document.createElement('canvas'); cv.width=256; cv.height=240; const x=cv.getContext('2d'); x.putImageData(new ImageData(new Uint8ClampedArray(new Uint8Array(px.buffer, px.byteOffset, px.byteLength)).slice(), 256, 240), 0, 0);" +
    "return {mode: w.renderer.mode, src: " + (sources ? 'cv.toDataURL()' : 'null') + ", out: '" + shader + "'!=='none' ? w.canvas.toDataURL('image/png') : null, dt}})()");
  modes.add(r.mode);
  if (r.src) saveUrl('src-' + n, r.src);
  if (r.out) { saveUrl(shader + '-' + n, r.out); ms.push(r.dt); }
}
if (arg('maps', false) && shader === 'photoreal') {
  for (let m = 0; m < 4; m++) {
    const d = await ev("(()=>{const r=romWorkbench.renderer,gl=r.gl,ph=r.photo;gl.bindFramebuffer(gl.FRAMEBUFFER,ph.fbo);gl.readBuffer(gl.COLOR_ATTACHMENT0+" + m + ");const a=new Uint8Array(256*240*4);gl.readPixels(0,0,256,240,gl.RGBA,gl.UNSIGNED_BYTE,a);gl.bindFramebuffer(gl.FRAMEBUFFER,null);const cv=document.createElement('canvas');cv.width=256;cv.height=240;const x=cv.getContext('2d');const im=x.createImageData(256,240);for(let y=0;y<240;y++)for(let i=0;i<256*4;i++)im.data[y*1024+i]=(i%4===3)?255:a[(239-y)*1024+i];x.putImageData(im,0,0);return cv.toDataURL()})()");
    saveUrl('map' + m, d);
  }
}
console.log(JSON.stringify({ scene, shader, frames, dir, backend: await ev('romWorkbench.renderer.backend'), modes: [...modes], photoError: await ev('romWorkbench.renderer.photo ? romWorkbench.renderer.photo.error : ""'), shaderError: await ev('romWorkbench.renderer.error'), meanDrawMs: ms.length ? +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(1) : 0, consoleErrors: errors.length, seconds: +((Date.now() - t0) / 1000).toFixed(1) }));
if (errors.length) console.error(errors.join('\n'));
ws.close(); chrome.kill('SIGKILL'); process.exit(errors.length ? 1 : 0);
