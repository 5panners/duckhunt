// Speed check for the big screen. ROOT=folder measures another copy; SHOTS=folder also saves repeatable pictures for comparing.
import { chromium } from 'playwright-core';
import zlib from 'node:zlib'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(process.env.ROOT || '.'), W = +process.env.W || 2560, H = Math.round((W * 9) / 16), SH = process.env.SHOTS, NET = +(process.env.MBIT ?? 20);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const gz = {}; // squeezed the same way GitHub Pages does it
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', ...(/js|css|json|glb|hdr/.test(path.extname(f)) && { 'content-encoding': 'gzip' }) }); /js|css|json|glb|hdr/.test(path.extname(f)) ? s.end(gz[f] ||= zlib.gzipSync(fs.readFileSync(f))) : fs.createReadStream(f).pipe(s); }).listen(0, '127.0.0.1');
await new Promise((k) => srv.on('listening', k)); const U = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ready = (p) => p.waitForFunction(() => document.getElementById('enter')?.disabled === false, null, { timeout: 60000, polling: 20 });
try {
  if (!SH) { // time until the start button works, on a typical home connection, nothing cached
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(), d = await c.newCDPSession(p); await d.send('Network.enable'); await d.send('Network.emulateNetworkConditions', { offline: false, latency: 30, downloadThroughput: (NET * 1e6) / 8, uploadThroughput: 1e6 });
    let bytes = 0, at = 0; d.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; }); await p.addInitScript(() => { const i = setInterval(() => { if (document.getElementById('enter')?.disabled === false) { window.__at = performance.now(); clearInterval(i); } }, 5); }); await p.goto(U + '?host&nofull', { waitUntil: 'commit' }); await ready(p); at = bytes; console.log(`ready in ${((await p.evaluate(() => window.__at)) / 1000).toFixed(2)} s at ${NET} Mbit, ${(at / 1e6).toFixed(2)} MB by then`); await p.waitForTimeout(2500); console.log(`total ${(bytes / 1e6).toFixed(2)} MB`); await c.close();
  }
  const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => console.log('ERR', e.message));
  // same dice and same clock every run; frames only advance when told to
  await p.addInitScript(() => { let s = 1; window.__seed = (n) => { s = n; }; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; const q = []; window.requestAnimationFrame = (f) => q.push(f); window.__now = 1000; window.__step = (n) => { while (n--) { window.__now += 1000 / 60; for (const f of q.splice(0)) f(window.__now); } }; });
  await p.goto(U + '?host&nofull'); await ready(p);
  for (const w of ['village', 'parlour', 'aurora']) {
    const r = await p.evaluate(async ([w, deep]) => {
      const d = window.__dh, st = d.stage; await st.need?.(w); __seed(7); st.setWorld(w); d.targets().forEach((t) => { t.x = t.y = -999; }); __step(5); __seed(11);
      const gl = document.querySelector('#view canvas').getContext('webgl2'), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), K = ['duck', 'duck', 'duck', 'gift', 'gift', 'bauble', 'cane', 'ginger', 'penguin', 'snowman', 'star', 'pudding', 'duck', 'bauble', 'gift', 'ginger'];
      const place = (k, i) => { const t = d.spawn(k); t.x = ((i % 8) - 3.5) * 1.4; t.y = t.y0 = (i < 8 ? 1 : -0.6); t.z = 10; t.G = t.vy = 0; t.life = 99; t.v *= 0.05; }; K.forEach(place); __step(20); st.fx.burst({ x: 0, y: 0, z: -9 }, 120, ['#d01722', '#ffcf6b'], {}); st.fx.puff({ x: 1, y: 0, z: -9 }, 60, {}); __step(6);
      const n = d.targets().length; sync(); let t = performance.now(); for (let i = 0; i < 60; i++) st.render(0.0001); const cpu = (performance.now() - t) / 60; sync(); const all = (performance.now() - t) / 60; const time = () => { sync(); const t = performance.now(); for (let i = 0; i < 40; i++) st.render(0.0001); sync(); return +((performance.now() - t) / 40).toFixed(1); }, only = {}; if (deep) { const all = st.scene.children.filter((o) => !o.isLight), tg = new Set(d.targets().map((t) => t.g)); const hide = (f) => { const h = all.filter((o) => o.visible && f(o)); h.forEach((o) => (o.visible = false)); const v = time(); h.forEach((o) => (o.visible = true)); return v; }; Object.assign(only, { nothing: hide(() => true), noTargets: hide((o) => tg.has(o)), noBackdrop: hide((o) => o.renderOrder === -1000), noPoints: hide((o) => o.isPoints), noShards: hide((o) => o.isInstancedMesh) }); }
      return { w, ...only, targets: n, cpu: +cpu.toFixed(2), frame: +all.toFixed(2), ...st.info() };
    }, [w, !!process.env.DEEP]);
    if (SH) { fs.mkdirSync(SH, { recursive: true }); await p.addStyleTag({ content: '.layer,.tools{display:none!important}' }); await p.screenshot({ path: `${SH}/${w}.png` }); } console.log(JSON.stringify(r));
  }
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); process.exitCode = 1; } finally { await b.close(); srv.close(); }
