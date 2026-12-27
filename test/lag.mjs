// Fair-hit test: a player holds still ahead of a moving target and throws when they SEE it under their pointer, over a slow, lossy link.
// ROOT=folder tests another copy, DELAY/JITTER in ms (each way), LOSS 0..1 (only applied to channels that don't re-send; others are held up instead).
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(process.env.ROOT || '.'), N = +process.env.N || 24, cfg = { D: +(process.env.DELAY ?? 60), J: +(process.env.JITTER ?? 60), L: +(process.env.LOSS ?? 0.08) };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(0, '127.0.0.1');
await new Promise((k) => srv.on('listening', k)); const U = `http://localhost:${srv.address().port}/`, errs = [];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const slow = (c) => { const S = RTCDataChannel.prototype.send, line = new Map(); RTCDataChannel.prototype.send = function (d) { const lossy = this.maxRetransmits === 0, lost = Math.random() < c.L; if (lossy && lost) return; let at = performance.now() + c.D + Math.random() * c.J + (lost ? 200 : 0); if (this.ordered) { at = Math.max(at, line.get(this) || 0); line.set(this, at); } setTimeout(() => { try { S.call(this, d); } catch {} }, at - performance.now()); }; };
try {
  const host = await b.newPage({ viewport: { width: 1280, height: 720 } }), phone = await (await b.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true })).newPage();
  for (const p of [host, phone]) { p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(slow, cfg); }
  await phone.addInitScript(() => { window.__o = { alpha: 350, beta: 5, gamma: 0 }; setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', window.__o)), 16); DeviceOrientationEvent.requestPermission = async () => 'granted'; });
  await host.goto(U + '?host&nofull'); await host.waitForFunction(() => !document.getElementById('enter').disabled, null, { timeout: 60000 }); await host.click('#enter'); await host.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('code').textContent), null, { timeout: 20000 });
  await phone.goto(U + `?room=${await host.textContent('#code')}`); await phone.fill('#name', 'Lag'); await phone.click('#joinB'); await phone.waitForSelector('#cal:not([hidden])', { timeout: 20000 }); await phone.click('#calB'); await phone.evaluate(() => { document.getElementById('fire').setPointerCapture = () => {}; }); await phone.waitForTimeout(1500);
  const res = {}; let hits = 0, wait = 0;
  for (let i = 0; i < N; i++) {
    const kind = ['duck', 'star', 'cane', 'ginger'][i % 4], X = 0;
    const y = await host.evaluate((k) => { const d = window.__dh, t = d.spawn(k, { dir: 1 }), hw = t.z * Math.tan(Math.PI / 6); t.x = -0.75 * hw; t.amp = 0; window.__t = t; return new Promise((ok) => setTimeout(() => ok(d.scr(t.g.position)[1]), 120)); }, kind);
    await phone.evaluate(([x, v]) => { window.__o = { alpha: (350 - x * 24 + 360) % 360, beta: 5 + v * 14, gamma: 0 }; }, [X, kind === 'star' ? y - 0.13 : y]);
    // the "eye": waits in the big screen's page until the drawn target reaches the drawn pointer
    const seen = await host.evaluate(() => new Promise((ok) => { const d = window.__dh, t0 = performance.now(), f = () => { const p = d.s.players[0], [x, y] = d.scr(window.__t.g.position); if (window.__t.dead || performance.now() - t0 > 6000) return ok(0); if (x >= p.x - 0.02 && p.ammo > 0) return ok(Math.abs(y - p.y) < 0.16 ? 1 : 0); requestAnimationFrame(f); }; f(); }));
    if (!seen) { await host.evaluate(() => { window.__t.x = 99; }); continue; }
    await phone.evaluate(() => { for (const k of ['pointerdown', 'pointerup']) document.getElementById('fire').dispatchEvent(new PointerEvent(k, { pointerId: 1, bubbles: true, cancelable: true })); });
    const ms = await host.evaluate(() => new Promise((ok) => { const t0 = performance.now(), f = () => { if (window.__t.fall || window.__t.dead) return ok(performance.now() - t0); if (performance.now() - t0 > 900) return ok(-1); requestAnimationFrame(f); }; f(); }));
    const r = (res[kind] ||= [0, 0]); r[1]++; if (ms >= 0) { r[0]++; hits++; wait += ms; } await host.evaluate(() => { window.__t.x = 99; });
  }
  const tot = Object.values(res).reduce((a, r) => a + r[1], 0); console.log(`${JSON.stringify(cfg)} hits ${hits}/${tot}`, JSON.stringify(res), `tap to hit ${Math.round(wait / Math.max(1, hits))} ms`, 'phone shows:', await phone.evaluate(() => document.getElementById('lag')?.textContent)); if (!process.env.ROOT && (tot < N / 2 || hits < tot * 0.85)) process.exitCode = 1;
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); process.exitCode = 1; } finally { console.log('errors:', [...new Set(errs)].slice(0, 5)); await b.close(); srv.close(); }
