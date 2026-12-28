// Shrinks the Blender exports for the web: node art/pack.mjs
// assets/targets.glb -> assets/targets.pack.glb (16-bit positions, 8-bit normals, stored as differences so gzip squeezes them; stage.js undoes it)
// assets/*_depth.png -> assets/*_depth.webp (lossless, after rounding off the 3 finest of 16 bits: about 1 cm where the targets fly)
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import zlib from 'node:zlib';
const d = fs.readFileSync('assets/targets.glb'), jl = d.readUInt32LE(12), J = JSON.parse(d.subarray(20, 20 + jl)), bin = d.subarray(28 + jl), A = J.accessors, V = J.bufferViews;
const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3 };
const read = (i) => { const a = A[i], v = V[a.bufferView], n = N[a.type], K = T[a.componentType], bs = K.BYTES_PER_ELEMENT, st = v.byteStride || n * bs, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new K(a.count * n); for (let k = 0; k < a.count; k++) out.set(new K(bin.buffer.slice(bin.byteOffset + o + k * st, bin.byteOffset + o + k * st + n * bs)), k * n); return out; };
const parts = [], views = [], accs = []; let len = 0;
const view = (buf, extra = {}) => { const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength), pad = (4 - (b.length % 4)) % 4; views.push({ buffer: 0, byteOffset: len, byteLength: b.length, ...extra }); parts.push(b, Buffer.alloc(pad)); len += b.length + pad; return views.length - 1; };
const acc = (buf, type, componentType, count, extra) => { accs.push({ bufferView: view(buf, extra), componentType, count, type, ...(type === 'VEC3' && { min: [0, 0, 0], max: [1, 1, 1] }) }); return accs.length - 1; };
const delta = (q, n, pad, K) => { const c = q.length / n, o = new K(c * pad); for (let i = 0; i < c; i++) for (let k = 0; k < n; k++) o[i * pad + k] = q[i * n + k] - (i ? q[(i - 1) * n + k] : 0); return o; };
const textured = (m) => /"index"/.test(JSON.stringify(J.materials[m] || {})), done = new Map();
for (const m of J.meshes) for (const p of m.primitives) {
  const key = JSON.stringify([p.attributes, p.indices, textured(p.material)]); if (done.has(key)) { const e = done.get(key); Object.assign(p, structuredClone(e)); continue; }
  const pos = read(p.attributes.POSITION), nor = read(p.attributes.NORMAL), n = pos.length / 3, lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; pos.forEach((x, i) => { lo[i % 3] = Math.min(lo[i % 3], x); hi[i % 3] = Math.max(hi[i % 3], x); });
  const s = Math.max(...hi.map((h, i) => h - lo[i])) / 16383 || 1, ex = { po: lo, ps: s }, at = {}; // 1/16383 of the part's size: far below a pixel
  at.POSITION = acc(delta(Int32Array.from(pos, (x, i) => Math.round((x - lo[i % 3]) / s)), 3, 4, Int16Array), 'VEC3', 5122, n, { byteStride: 8 });
  at.NORMAL = acc(delta(Int32Array.from(nor, (x) => Math.round(x * 127)), 3, 4, Int8Array), 'VEC3', 5120, n, { byteStride: 4 });
  if (textured(p.material) && p.attributes.TEXCOORD_0 != null) { const uv = read(p.attributes.TEXCOORD_0); ex.us = Math.max(...uv.map(Math.abs)) / 16383 || 1; at.TEXCOORD_0 = acc(delta(Int32Array.from(uv, (x) => Math.round(x / ex.us)), 2, 2, Int16Array), 'VEC2', 5122, n); }
  const ix = read(p.indices), e = { attributes: at, indices: acc(delta(Int32Array.from(ix), 1, 1, n > 65535 ? Uint32Array : Uint16Array), 'SCALAR', n > 65535 ? 5125 : 5123, ix.length), extras: ex }; done.set(key, e); Object.assign(p, structuredClone(e));
}
for (const im of J.images || []) { const v = V[im.bufferView]; im.bufferView = view(Buffer.from(bin.subarray(v.byteOffset, v.byteOffset + v.byteLength))); }
J.accessors = accs; J.bufferViews = views; J.buffers = [{ byteLength: len }]; J.extensionsUsed = [...(J.extensionsUsed || []), 'KHR_mesh_quantization'];
let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); const u = (...x) => { const b = Buffer.alloc(x.length * 4); x.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; };
const out = Buffer.concat([u(0x46546c67, 2, 28 + js.length + len, js.length, 0x4e4f534a), js, u(len, 0x004e4942), ...parts]); fs.writeFileSync('assets/targets.pack.glb', out);
console.log('models', d.length, '->', out.length, 'gzipped', zlib.gzipSync(d).length, '->', zlib.gzipSync(out).length);
const b = await chromium.launch({ channel: 'chrome', headless: true }), pg = await b.newPage();
for (const n of ['village', 'parlour', 'aurora']) {
  const src = fs.readFileSync(`assets/${n}_depth.png`), r = await pg.evaluate(async (s) => {
    const px = async (u) => { const m = await createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = new OffscreenCanvas(m.width, m.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m, 0, 0); return [c, x.getImageData(0, 0, m.width, m.height).data]; };
    const [c, a] = await px('data:image/png;base64,' + s), el = document.createElement('canvas'); el.width = c.width; el.height = c.height; const g = el.getContext('2d'), im = g.createImageData(c.width, c.height); for (let i = 0; i < a.length; i += 4) { const v = a[i] * 256 + a[i + 1], q = v >= 65404 ? 65535 : Math.min(65403, Math.round(v / 8) * 8); a[i] = q >> 8; a[i + 1] = q & 255; a[i + 2] = 0; } im.data.set(a); g.putImageData(im, 0, 0);
    const w = el.toDataURL('image/webp', 1), [, z] = await px(w); let bad = 0; for (let i = 0; i < a.length; i++) if (a[i] !== z[i]) bad++; return { w: w.split(',')[1], bad, type: w.slice(5, 15) };
  }, src.toString('base64'));
  const o = Buffer.from(r.w, 'base64'); console.log(n, src.length, '->', o.length, r.type, 'different values:', r.bad); if (r.bad) process.exitCode = 1; else fs.writeFileSync(`assets/${n}_depth.webp`, o);
}
await b.close();
