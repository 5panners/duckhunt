import qrcode from 'qrcode-generator';
import { hostRoom, PUBLIC_URL } from './net.js';
import { makeStage, TX, TY } from './stage.js';
import { initAudio, sfx, music, duck, toggleSound } from './audio.js';

const Q = new URLSearchParams(location.search), r = Math.random, rnd = (a, b) => a + r() * (b - a), pick = (a) => a[Math.floor(r() * a.length)];
const COLORS = ['#ff4d5e', '#45c4ff', '#5fe07a', '#ffc93c', '#c98bff', '#ff8f3c', '#ff8ad4', '#5ff0dc'], MAX = 8;
const LEN = +Q.get('len') || 60;
const ROUNDS = [
  { w: 'village', name: 'Twinkle Village', tip: 'Knock down the presents, baubles and ducks. Leave the penguins alone!', song: 'jingle', mix: { gift: 5, bauble: 4, duck: 4, ginger: 3, penguin: 1.2, snowman: 2, star: 0.5 } },
  { w: 'parlour', name: "Santa's Parlour", tip: 'Hit a Christmas pudding to blow up everything around it!', song: 'deck', mix: { ginger: 5, cane: 5, bauble: 4, gift: 3, pudding: 1.6, duck: 2, penguin: 1.2, star: 0.6 } },
  { w: 'aurora', name: 'Northern Lights', tip: 'The sleigh is coming. Everyone aim at it together!', song: 'jingle', rate: 1.15, mix: { duck: 5, snowman: 3, cane: 3, bauble: 3, gift: 3, pudding: 1.3, penguin: 2, star: 0.9 } },
];
const PTS = { gift: 100, bauble: 100, cane: 150, ginger: 150, snowman: 200, duck: 250, pudding: 150, star: 500, penguin: -200, sleigh: 50 };
const PIECES = { gift: ['#0c6b34', '#d01722', '#ffcf6b', '#ffffff'], bauble: ['#d01722', '#ffb52e', '#ffd9d9'], cane: ['#d01722', '#ffffff'], ginger: ['#9a5a26', '#6f3d16', '#ffffff'], snowman: ['#ffffff', '#dfeaff', '#1a1a22', '#d01722'], duck: ['#8a7a6a', '#5d4a3a', '#ffffff', '#0d6b3a'], pudding: ['#4a1d0c', '#ffffff', '#d01722'], star: ['#ffcf4a', '#ffe9a8', '#ffb01f'], sleigh: ['#d01722', '#ffcf6b', '#2c7a4b', '#2f6fd6', '#ffffff'] };

document.body.insertAdjacentHTML('beforeend', `<main id="stage"><div id="view"><canvas id="ret"></canvas><div id="pops"></div>
<div class="tools"><button id="full">Full screen</button><button id="snd">Sound on</button></div>
<section class="layer off" id="hud"><div class="clock plate" id="clock">60</div><div id="boss" hidden>Santa's runaway sleigh<div><u></u></div></div><div id="board"></div><div id="late" class="plate"><div id="qr2"></div><b id="code3"></b></div></section>
<section class="layer off" id="lobby"><h1>Christmas<br><b>Duck Hunt</b></h1>
 <div id="legend" class="plate"></div>
 <div id="join" class="plate"><div id="qr"></div><p>Scan with your iPhone camera</p><div id="code">····</div><small id="url"></small></div>
 <div id="roster"></div><div id="lobbyctl"><button class="big" id="start" disabled>Start game</button><button class="link" id="mouse">Play with the mouse</button></div></section>
<section class="layer off" id="banner"></section>
<section class="layer off" id="results"><h2></h2><div id="rows"></div></section>
<section class="layer" id="open"><h1>Christmas<br><b>Duck Hunt</b></h1><button class="big" id="enter" disabled>Loading…</button></section>
<div class="wash" id="wash"></div></div></main>`);
const $ = (i) => document.getElementById(i), view = $('view'), layer = (id, on) => $(id).classList.toggle('off', !on);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
$('legend').innerHTML = [['Present or bauble', 100], ['Candy cane or gingerbread', 150], ['Snowman', 200], ['Santa duck', 250], ['Shooting star', 500], ['Penguin (be nice!)', -200]].map(([a, b]) => `<div class="${b < 0 ? 'bad' : ''}"><span>${a}</span><b>${b}</b></div>`).join('');

const players = new Map(), byPeer = new Map(); let phase = 'open', stage, net, clock = 0, round = -1, targets = [], balls = [], spawnT = 0, bossT = null, mouse = null, lastTick = 0;

// ---------------------------------------------------------------- players
function addPlayer(uid, peer, name, av) {
  let p = players.get(uid);
  if (!p) {
    if (players.size >= MAX) { const g = [...players.values()].find((x) => !x.on); if (g) players.delete(g.uid); else { net.send(peer, { t: 'full' }); setTimeout(() => net.drop(peer), 500); return; } }
    const used = new Set([...players.values()].map((x) => x.c)); p = { uid, c: COLORS.find((c) => !used.has(c)), score: 0, x: 0, y: 0, tx: 0, ty: 0, seq: 0, streak: 0, best: 0, shots: 0, hits: 0, kinds: {}, easy: false }; players.set(uid, p);
  } else if (p.peer && p.peer !== peer) byPeer.delete(p.peer);
  Object.assign(p, { peer, name: String(name || 'Elf').slice(0, 10), av: String(av || '🧝').slice(0, 4), on: true, seq: 0 }); if (peer) byPeer.set(peer, p);
  sfx('join'); tell(p, { t: 'you', c: p.c, s: p.score }); sendPhase(p); roster(); return p;
}
const tell = (p, m) => p.peer && net.send(p.peer, m);
const sendPhase = (p, msg) => tell(p, { t: 'ph', lobby: phase === 'lobby' || phase === 'results', again: phase === 'results', s: p.score, msg: msg ?? (phase === 'lobby' ? 'Practise while you wait' : '') });
function onMsg(id, m) {
  const p = byPeer.get(id); if (!p) return; const num = (v) => (Number.isFinite(v) ? Math.max(-1.1, Math.min(1.1, v)) : 0);
  if (m.t === 'a') { if (m.n > p.seq) { p.seq = m.n; p.tx = num(m.x); p.ty = num(m.y); } thrown(p, m.r, num); }
  else if (m.t === 'f') { if (m.r) thrown(p, m.r, num); else shoot(p, num(m.x), num(m.y)); }
  else if (m.t === 'pg') { p.lat = Math.max(0, Math.min(200, (+m.l || 0) / 2)); net.fast(id, m); }
  else if (m.t === 'easy') p.easy = !!m.on;
  else if (m.t === 'ready') { p.ready = true; roster(); }
  else if (m.t === 'start') begin();
}
// throws arrive several times over (see phone.js); act on each one once
function thrown(p, list, num) { if (!Array.isArray(list)) return; for (const s of list.slice(-6)) if (Array.isArray(s) && s[0] > (p.sid || 0)) { p.sid = s[0]; shoot(p, num(s[1]), num(s[2]), (p.lat || 0) + Math.max(0, Math.min(350, +s[3] || 0))); } }
function roster() {
  const a = [...players.values()];
  $('roster').innerHTML = a.length ? a.filter((p) => p.on).map((p) => `<div class="chip" style="--c:${p.c}"><i>${esc(p.av)}</i>${esc(p.name)}</div>`).join('') : '<div class="chip" style="--c:#ffcf6b">Waiting for the first player</div>';
  $('start').disabled = !a.some((p) => p.on); board();
}
function board() { $('board').innerHTML = [...players.values()].map((p) => `<div class="pl ${p.on ? '' : 'gone'}" id="p-${p.c.slice(1)}" style="--c:${p.c}"><span>${esc(p.av)} ${esc(p.name)}</span><strong>${p.score.toLocaleString()}</strong><em>${mult(p) > 1 ? '×' + mult(p) : ''}</em></div>`).join(''); }
const mult = (p) => Math.min(5, 1 + Math.floor(p.streak / 4));
function paint(p) { const e = $('p-' + p.c.slice(1)); if (!e) return; e.querySelector('strong').textContent = p.score.toLocaleString(); e.querySelector('em').textContent = mult(p) > 1 ? '×' + mult(p) : ''; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }

// ---------------------------------------------------------------- targets
const variants = {};
function prep() {
  const T = stage.THREE, recolor = (src, name, col) => { const o = src.clone(true); o.traverse((m) => { if (m.isMesh && m.material.name === name) { m.material = m.material.clone(); m.material.color.set(col); } }); return o; };
  const M = stage.models; variants.bauble = [M.bauble, recolor(M.bauble, 'bauble_main', '#e09a1c'), recolor(M.bauble, 'bauble_main', '#0b5fc4'), recolor(M.bauble, 'bauble_main', '#0f8a46'), recolor(M.bauble, 'bauble_main', '#a21caf')];
  variants.gift = [M.gift, recolor(recolor(M.gift, 'gift_paper', '#b80f1c'), 'gift_ribbon', '#f3c04b'), recolor(recolor(M.gift, 'gift_paper', '#1549b0'), 'gift_ribbon', '#e8edf5'), recolor(recolor(M.gift, 'gift_paper', '#7a1fa2'), 'gift_ribbon', '#f3c04b')];
  for (const k of ['duck', 'ginger', 'cane', 'snowman', 'star', 'pudding', 'penguin', 'sleigh']) variants[k] = [M[k]];
  snowGeo = new T.IcosahedronGeometry(0.15, 4); { const a = snowGeo.attributes.position, v = new T.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); v.multiplyScalar(1 + 0.07 * Math.sin(v.x * 61 + 1) * Math.sin(v.y * 53) + 0.05 * Math.sin(v.z * 97 + v.x * 40)); a.setXYZ(i, v.x, v.y, v.z); } snowGeo.computeVertexNormals(); } snowMat = new T.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.7 });
  // draw everything once now, so nothing stutters the first time it appears
  const all = Object.values(variants).flat().map((v) => v.clone(true)); all.push(new T.Mesh(snowGeo, snowMat), new T.Mesh(stage.shadowGeo, stage.shadowMat)); all.forEach((o, i) => { o.position.set((i % 6) - 2.5, Math.floor(i / 6) - 1.5, -9); stage.scene.add(o); }); stage.fx.puff({ x: 0, y: 0, z: -9 }, 1, { l: 0.01 }); stage.fx.burst({ x: 0, y: 0, z: -9 }, 1, ['#fff'], { l: 0.01 }); stage.render(0.001); all.forEach((o) => stage.scene.remove(o));
}
let snowGeo, snowMat;
const lane = (z) => (ROUNDS[Math.max(0, round)]?.w === 'parlour' ? -1.7 : Math.max(-1.95, Math.min(...[-0.55, -0.3, -0.12, 0.12, 0.3, 0.55].map((u) => stage.groundAt(u * z * TX, z)))));
const RAD = { gift: 1.05, bauble: 1.1, cane: 1.15, ginger: 1.1, snowman: 1.25, duck: 1.05, pudding: 1, star: 1, penguin: 1.15, sleigh: 1.6 };
function spawn(kind, o = {}) {
  const T = stage.THREE, g = new T.Group(), m = pick(variants[kind]).clone(true); m.position.set(0, 0, 0); g.add(m); stage.scene.add(g);
  const z = o.z ?? rnd(8, 15), edge = z * TX + 2, dir = o.dir ?? (r() < 0.5 ? 1 : -1);
  const t = { kind, g, m, z, dir, age: 0, s: 0.62, spin: rnd(1, 2.4) * (r() < 0.5 ? -1 : 1), ph: r() * 6.28, hp: 1, x: 0, y: 0, ...o };
  const floor = (s) => { t.shadow = new T.Mesh(stage.shadowGeo, stage.shadowMat); t.shadow.scale.setScalar(s); stage.scene.add(t.shadow); };
  if (kind === 'duck') { t.z = o.z ?? rnd(8, 17); t.s = rnd(0.62, 0.78); t.v = rnd(3.2, 5) * (1 + round * 0.12); t.x = -dir * (t.z * TX + 1.6); t.y0 = rnd(-0.05, 0.62) * t.z * TY; t.amp = rnd(0.3, 0.9); t.wL = m.getObjectByName('wingL'); t.wR = m.getObjectByName('wingR'); }
  if (kind === 'star') { t.z = 12; t.v = 9.5; t.x = -dir * edge; t.y0 = 0.72 * t.z * TY; t.s = 0.55; }
  if (kind === 'cane') { t.v = rnd(3, 4.4); t.x = -dir * edge; t.y0 = rnd(-0.25, 0.4) * t.z * TY; t.s = 0.58; }
  if (kind === 'bauble') { t.x = rnd(-0.75, 0.75) * z * TX; t.y = z * TY + 1.6; t.v = rnd(0.9, 1.6); t.s = 0.55; }
  if (kind === 'gift' || kind === 'pudding') { t.x = o.x ?? rnd(-0.7, 0.7) * z * TX; t.y = o.y ?? -z * TY - 1.2; const top = rnd(0.25, 0.75) * z * TY, G = 4.6; t.G = G; t.vy = o.vy ?? Math.sqrt(2 * G * (top - t.y)); t.vx = o.vx ?? -Math.sign(t.x) * rnd(0.2, 1.3); t.s = kind === 'gift' ? 0.52 : 0.6; }
  if (kind === 'ginger' || kind === 'penguin') { t.z = o.z ?? rnd(7.5, 10.5); t.x = -dir * (t.z * TX + 1.4); t.v = kind === 'ginger' ? rnd(2.2, 3.2) : rnd(1.5, 2.2); t.s = kind === 'ginger' ? 0.62 : 0.56; t.gy = lane(t.z); floor(t.s); }
  if (kind === 'snowman') { for (let i = 0; i < 12; i++) { t.z = rnd(8, 13); t.x = rnd(-0.7, 0.7) * t.z * TX; t.gy = stage.groundAt(t.x, t.z); if (t.gy < -0.6 && t.gy / (t.z * TY) > -0.62 && !targets.some((o) => o.kind === 'snowman' && Math.abs(o.x - t.x) < 1.6) && stage.depthAt(t.x / (t.z * TX), (t.gy + 1) / (t.z * TY)) > t.z) break; } t.life = rnd(3.2, 4.6); t.s = 0.62; floor(t.s * 1.1); }
  if (kind === 'sleigh') { t.z = 13; t.s = 1.0; t.x = -t.z * TX - 5; t.y = 1.5; t.hp = t.max = 14 + 10 * Math.max(1, active().length); t.team = [0, 1, 2].map((i) => { const d = variants.duck[0].clone(true); d.scale.setScalar(0.62); stage.scene.add(d); return { d, wL: d.getObjectByName('wingL'), wR: d.getObjectByName('wingR'), i }; }); $('boss').hidden = false; sfx('fanfare'); }
  g.scale.setScalar(t.s); g.position.set(t.x, t.y || -99, -t.z); targets.push(t); return t;
}
const active = () => [...players.values()].filter((p) => p.on);
const flap = (L, R, a) => { if (L) { L.rotation.x = -a; R.rotation.x = a; } };
function step(t, dt) {
  t.age += dt; const { g, m } = t, a = t.age; let gone = false;
  if (t.fall) { // knocked duck: a beat of surprise, then tumbles down
    t.ft += dt; if (t.ft > 0.22) { t.vy -= 11 * dt; t.y += t.vy * dt; t.x += t.dir * 0.8 * dt; m.rotation.z += dt * 9; flap(t.wL, t.wR, Math.sin(a * 40) * 0.3 + 0.9); if (r() < 0.4) stage.fx.burst(g.position, 1, PIECES.duck, { v: 0.8, s: 0.09 }); } g.position.set(t.x, t.y, -t.z); return t.y < -t.z * TY - 2;
  }
  if (t.kind === 'duck') { t.x += t.dir * t.v * dt; const w = a * 1.9 + t.ph; t.y = t.y0 + Math.sin(w) * t.amp; g.rotation.set(0, t.dir > 0 ? -0.42 : Math.PI + 0.42, Math.cos(w) * 0.16); const f = Math.sin(a * 15 + t.ph); flap(t.wL, t.wR, f * 0.75 + 0.12); m.position.y = -f * 0.06; gone = Math.abs(t.x) > t.z * TX + 3; if (!t.q && Math.abs(t.x) < t.z * TX * 0.7 && r() < 0.01) { t.q = 1; sfx('quack', t.x / (t.z * TX) * 0.7); } }
  else if (t.kind === 'star') { t.x += t.dir * t.v * dt; t.y = t.y0 - (t.x * t.dir + t.z * TX) * 0.14; m.rotation.set(0.2, a * 5, -a * 2 * t.dir); stage.fx.puff(g.position, 2, { c: [3.2, 2.1, 0.7], v: 0.35, s: 0.2, l: 0.8, a: 0.8, g: 0.6 }); gone = Math.abs(t.x) > t.z * TX + 3; }
  else if (t.kind === 'cane') { t.x += t.dir * t.v * dt; t.y = t.y0 + Math.sin(a * 2.4 + t.ph) * 0.9; m.rotation.set(0.25, Math.sin(a) * 0.4, -a * 4.2 * t.dir); gone = Math.abs(t.x) > t.z * TX + 3; }
  else if (t.kind === 'bauble') { t.y -= t.v * dt; g.position.x = t.x + Math.sin(a * 1.5 + t.ph) * 0.7; m.rotation.set(0.12, a * t.spin, Math.sin(a * 1.5 + t.ph) * 0.3); g.position.y = t.y; g.position.z = -t.z; return t.y < -t.z * TY - 1.5; }
  else if (t.kind === 'gift' || t.kind === 'pudding') { t.vy -= t.G * dt; t.y += t.vy * dt; t.x += t.vx * dt; m.rotation.set(a * t.spin * 0.8, a * t.spin, 0.2); if (t.kind === 'pudding') { m.rotation.x = Math.sin(a * 2) * 0.35; m.rotation.z = Math.sin(a * 3) * 0.3; if (r() < 0.6) stage.fx.puff({ x: t.x, y: t.y + 0.7, z: -t.z }, 1, { c: [4, 1.6, 0.4], v: 0.8, s: 0.11, l: 0.4, a: 1 }); } gone = t.y < -t.z * TY - 1.5 && t.vy < 0; }
  else if (t.kind === 'ginger' || t.kind === 'penguin') { t.x += t.dir * t.v * dt; const h = Math.abs(Math.sin(a * (t.kind === 'ginger' ? 6 : 4.5))), gy = t.gy; if (t.kind === 'ginger') { t.y = gy + 0.72 + h * 0.75; g.rotation.set(0, t.dir * 0.55, Math.cos(a * 6) * 0.16 - t.dir * 0.08); m.scale.set(1.06 - h * 0.08, 0.92 + h * 0.12, 1); } else { t.y = gy + 0.58 + h * 0.1; g.rotation.set(0, t.dir * 0.75, Math.sin(a * 4.5) * 0.17); } t.shadow.position.set(t.x, gy + 0.03, -t.z); gone = Math.abs(t.x) > t.z * TX + 2.5; }
  else if (t.kind === 'snowman') { const k = Math.min(1, a / 0.35), e = Math.min(1, Math.max(0, (t.life - a) / 0.35)), up = Math.min(1 + Math.sin(k * 3.14) * 0.12, k * 1.05) * e; t.y = t.gy + 0.72 - (1 - up) * 2.1; g.rotation.set(0, Math.sin(a * 2.2) * 0.35 - t.x * 0.04, Math.sin(a * 4) * 0.07); t.shadow.position.set(t.x, t.gy + 0.03, -t.z); if (a < 0.3) stage.fx.puff({ x: t.x, y: t.gy + 0.1, z: -t.z + 0.3 }, 2, { s: 0.35, v: 1.2 }); gone = a > t.life; }
  else if (t.kind === 'sleigh') {
    const span = t.z * TX + 6, L = Math.floor(a / 7), u = (a % 7) / 7, d = L % 2 ? -1 : 1; if (L !== t.L) { t.L = L; t.z = [13, 10.5, 15, 11.5][L % 4]; } t.x = d * (-span + 2 * span * u); t.y = (0.42 - 0.12 * (L % 3)) * t.z * TY + Math.sin(a * 2.2) * 0.35; t.dir = d;
    g.rotation.set(0, d > 0 ? -0.3 : Math.PI + 0.3, Math.cos(a * 2.2) * 0.07 * d); if (t.shake > 0) { t.shake -= dt; g.rotation.x = Math.sin(a * 60) * t.shake * 0.6; }
    t.team.forEach((k) => { const f = Math.sin(a * 13 + k.i); k.d.position.set(t.x + d * (2.5 + k.i * 1.25), t.y - 0.15 + Math.sin(a * 2.2 - k.i * 0.4) * 0.3 + k.i * 0.12, -t.z + (k.i % 2 ? 0.35 : -0.15) + 0.1); k.d.rotation.set(0, d > 0 ? -0.3 : Math.PI + 0.3, 0); flap(k.wL, k.wR, f * 0.75); });
    if (r() < 0.8) stage.fx.puff({ x: t.x - d * 1.6, y: t.y - 0.4, z: -t.z }, 1, { c: [2.6, 1.9, 0.8], v: 0.5, s: 0.16, l: 1, a: 0.8 }); if (r() < dt * 0.9 && Math.abs(t.x) < t.z * TX * 0.8) spawn(r() < 0.8 ? 'gift' : 'pudding', { x: t.x, y: t.y, z: t.z - 0.8, vy: 2, vx: rnd(-1, 1) });
  }
  g.position.set(t.x, t.y, -t.z); return gone;
}
function kill(t) { stage.scene.remove(t.g); if (t.shadow) stage.scene.remove(t.shadow); t.team?.forEach((k) => stage.scene.remove(k.d)); t.dead = true; if (t.kind === 'sleigh') $('boss').hidden = true; }
const clearTargets = () => { targets.forEach(kill); targets = []; };

// ---------------------------------------------------------------- shooting
const scr = (v) => [v.x / (-v.z * TX), v.y / (-v.z * TY)];
// Judge a throw by what the player saw. Their tap reaches us late, and they were looking at a picture that was already a little old,
// so compare the pointer and the targets as they were drawn at each moment of the last fraction of a second, and keep the best match.
const SEEN = 170, KEEP = 700; // ms: screen delay plus finger time; how much history to hold
function remember(now) {
  for (const t of targets) { const [x, y] = scr(t.g.position), h = (t.h ||= []); h.push([now, x, y, t.z]); while (h[0][0] < now - KEEP) h.shift(); }
  for (const p of players.values()) { const h = (p.h ||= []); h.push([now, p.x, p.y]); while (h[0][0] < now - KEEP) h.shift(); }
}
function find(p, x, y, late = 0) {
  const now = performance.now(), from = now - late - (p.uid === 'mouse' ? 60 : SEEN), mid = now - late - 60, ptr = new Map((p.h || []).map((h) => [h[0], h])); let best = null, bd = 1e9;
  for (const t of targets) {
    if (t.dead || t.fall) continue; let H = (t.h || []).filter((h) => h[0] >= from); if (!H.length) H = [[now, ...scr(t.g.position), t.z]];
    if (t.kind === 'penguin') H = [H.reduce((a, b) => (Math.abs(b[0] - mid) < Math.abs(a[0] - mid) ? b : a))]; // never stretch the window for the ones to avoid
    const taken = t.claimed && t.kind !== 'sleigh' ? 2 : 0; // someone's snowball is already on its way: only if nothing else fits
    for (const h of H) { const q = ptr.get(h[0]); let d = near(p, t, h, x, y); if (q) d = Math.min(d, near(p, t, h, q[1], q[2])); if (d + taken < bd) { bd = d + taken; best = t; } }
  } return best;
}
function near(p, t, [, sx, sy, z], x, y) { // 0 = dead centre, 1 = edge, 1e9 = miss
  const pen = t.kind === 'penguin', grow = p.easy ? 1.75 : 1.2; if (Math.abs(sx) > 1.05 || Math.abs(sy) > 1.05) return 1e9;
  const R = Math.max((RAD[t.kind] * t.s) / (z * TX), 0.05) * (pen ? 0.85 : grow); let d = Math.hypot(x - sx, ((y - sy) * 9) / 16) / R;
  if (t.kind === 'sleigh') for (const k of [2.5, 3.75, 5]) d = Math.min(d, Math.hypot(x - sx - (t.dir * k) / (z * TX), ((y - sy) * 9) / 16) / R); // the ducks pulling it count too
  if (d > 1 || (stage.depthAt(sx, sy) < z - 0.6 && stage.depthAt(x, y) < z - 0.6)) return 1e9; // off target, or safely behind something
  return d + (pen ? 0.4 : 0);
}
function shoot(p, x, y, late) {
  if (!['lobby', 'play'].includes(phase)) return; const pan = x * 0.7;
  sfx('throw', pan); p.kick = 1; const t = find(p, x, y, late); if (phase === 'play') p.shots++; if (t && t.kind !== 'sleigh') t.claimed = true;
  const z = t ? t.z : Math.min(26, Math.max(4, stage.depthAt(x, y) - 0.15)), T = stage.THREE, m = new T.Mesh(snowGeo, snowMat), n = [...players.values()].indexOf(p), from = new T.Vector3(((n + 0.5) / Math.max(1, players.size) - 0.5) * 2.2, -1.15, -2.2);
  stage.scene.add(m); balls.push({ p, t, m, from, to: new T.Vector3(x * z * TX, y * z * TY, -z), a: 0, d: 0.06 + z * 0.0025, sky: !t && stage.depthAt(x, y) > 60 });
}
function land(b) {
  stage.scene.remove(b.m); const { p, t } = b;
  if (!t || t.dead || t.fall) { if (!b.sky) { stage.fx.puff(b.to, 9, { s: 0.28, v: 1.3, l: 0.5 }); sfx('miss', 0); } if (phase === 'play' && !t) { p.streak = 0; paint(p); } return; }
  hit(p, t);
}
function award(p, base, t, label) {
  const lobby = phase !== 'play', k = base > 0 ? mult(p) : 1, pts = base * k; if (base > 0) { p.streak++; p.best = Math.max(p.best, p.streak); } else p.streak = 0;
  if (!lobby) { p.score = Math.max(0, p.score + pts); p.hits++; p.kinds[t.kind] = (p.kinds[t.kind] || 0) + 1; paint(p); }
  tell(p, { t: 'h', p: base, s: p.score, k: label || (k > 1 ? `×${k} streak!` : '') });
  const [sx, sy] = scr(t.g.position), e = document.createElement('div'); e.className = 'pt'; e.style.cssText = `left:${50 + sx * 50}%;top:${50 - sy * 50}%;--c:${base < 0 ? '#ff8a8a' : p.c}`; e.textContent = label || (pts > 0 ? '+' : '') + pts; $('pops').append(e); setTimeout(() => e.remove(), 1000);
}
let shake = 0;
function hit(p, t, chain) {
  const pos = t.g.position.clone(), pan = (pos.x / (t.z * TX)) * 0.7, F = stage.fx; if (t.dead) return;
  if (t.kind === 'sleigh') {
    t.hp--; t.shake = 0.35; award(p, 50, t); F.burst(pos, 8, PIECES.sleigh, { v: 4 }); F.puff(pos, 8, { s: 0.5 }); sfx('clang', pan, r() * 9); $('boss').querySelector('u').style.width = `${(100 * t.hp) / t.max}%`;
    if (t.hp <= 0) { for (const q of active()) award(q, 500, t, 'Sleigh saved! +' + 500 * mult(q)); F.burst(pos, 160, PIECES.sleigh, { v: 9, s: 0.18, l: 2 }); F.puff(pos, 60, { c: [2.4, 1.7, 0.7], v: 6, s: 0.8, l: 1.2 }); shake = 1; sfx('boom', pan); sfx('star', pan); kill(t); for (let i = 0; i < 9; i++) spawn('gift', { x: pos.x + rnd(-1, 1), y: pos.y, z: rnd(9, 13), vy: rnd(3, 6), vx: rnd(-3, 3) }); } return;
  }
  if (t.kind === 'penguin') { award(p, PTS.penguin, t, 'Oh no! −200'); F.puff(pos, 14, { s: 0.35 }); sfx('bad', pan); t.claimed = false; t.v *= 1.8; t.kindSafe = 1; return; }
  award(p, PTS[t.kind], t); F.puff(pos, 14, { s: 0.42, v: 2.4 }); sfx('poof', pan);
  if (t.kind === 'duck') { t.fall = true; t.ft = 0; t.vy = 2.2; F.burst(pos, 16, PIECES.duck, { v: 2.4, s: 0.12 }); sfx('quack', pan); return; }
  F.burst(pos, { gift: 34, star: 40, pudding: 46 }[t.kind] || 26, PIECES[t.kind], { v: 4.4, s: t.kind === 'bauble' ? 0.1 : 0.13 }); sfx({ bauble: 'glass', gift: 'gift', star: 'star', ginger: 'crunch', cane: 'crunch', snowman: 'crunch', pudding: 'boom' }[t.kind], pan);
  if (t.kind === 'star') F.puff(pos, 30, { c: [3.4, 2.3, 0.8], v: 5, s: 0.4, l: 1 });
  kill(t);
  if (t.kind === 'pudding') { shake = 0.7; F.puff(pos, 34, { c: [2.6, 1.1, 0.35], v: 6, s: 0.8, l: 0.6 }); const [x, y] = scr(pos); for (const o of [...targets]) { if (o.dead || o.fall || o.kind === 'penguin' || o.kind === 'sleigh') continue; const [a, b] = scr(o.g.position); if (Math.hypot(a - x, ((b - y) * 9) / 16) < 0.42) { o.claimed = true; setTimeout(() => !o.dead && !o.fall && hit(p, o, true), rnd(60, 260)); } } }
}

// ---------------------------------------------------------------- game flow
const wait = (s) => new Promise((k) => (timers.push({ s, k }))); const timers = [];
function banner(h, p = '') { $('banner').innerHTML = `<h2>${h}</h2><p>${p}</p>`; layer('banner', true); }
const everyone = (msg) => players.forEach((p) => sendPhase(p, msg));
async function cut(world, fn) { const w = $('wash').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, fill: 'forwards' }); await wait(0.5); clearTargets(); await stage.need(world).catch(() => {}); stage.setWorld(world); fn?.(); await wait(0.15); w.cancel(); $('wash').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700 }); }
function lobby() { phase = 'lobby'; round = 0; layer('open', false); layer('results', false); layer('hud', false); layer('lobby', true); stage.setWorld('village'); for (const [k, p] of players) if (!p.on) players.delete(k); music('night'); roster(); everyone(); spawnT = 0.5; }
async function begin() {
  if ((phase !== 'lobby' && phase !== 'results') || !active().length) return; phase = 'intro'; layer('lobby', false); layer('results', false); music(null);
  for (const p of players.values()) Object.assign(p, { score: 0, streak: 0, best: 0, shots: 0, hits: 0, kinds: {} }); board(); everyone('Get ready…');
  for (round = 0; round < ROUNDS.length; round++) {
    const R = ROUNDS[round]; clock = LEN; $('clock').textContent = LEN; bossT = round === 2 ? Math.min(32, LEN * 0.55) : null; await cut(R.w, () => layer('hud', true));
    banner(R.name, R.tip); everyone(R.name); await wait(3.4); for (const n of [3, 2, 1]) { banner(n); sfx('count'); await wait(0.8); } banner('Throw!'); sfx('go'); music(R.song, R.rate || 1); phase = 'play'; spawnT = 0; lastTick = 0; everyone(''); wait(0.8).then(() => phase === 'play' && layer('banner', false));
    await new Promise((k) => (roundDone = k)); phase = 'intro'; music(null); sfx('fanfare'); const top = ranked()[0]; banner("Time's up!", top?.score ? `${esc(top.av)} ${esc(top.name)} leads with ${top.score.toLocaleString()}` : ''); everyone("Time's up!"); await wait(3.6); layer('banner', false);
  }
  results();
}
let roundDone = null; const ranked = () => [...players.values()].sort((a, b) => b.score - a.score);
function results() {
  clearTargets(); phase = 'results'; layer('hud', false); layer('results', true); music('deck'); sfx('fanfare'); const L = ranked(), used = new Set();
  const top = (f, txt, min = 1) => { const c = L.filter((p) => !used.has(p.uid) && f(p) >= min).sort((a, b) => f(b) - f(a))[0]; if (c) { used.add(c.uid); c.award = txt; } }; L.forEach((p) => (p.award = 'Merry marksman'));
  top((p) => (p.shots > 14 ? p.hits / p.shots : 0), 'Sharpest eye', 0.3); top((p) => p.kinds.duck || 0, 'Duck champion'); top((p) => p.best, 'Longest streak', 3); top((p) => p.kinds.star || 0, 'Star catcher'); top((p) => p.kinds.penguin || 0, 'Penguin botherer'); top((p) => p.shots, 'Fastest thrower');
  $('results').querySelector('h2').textContent = L.length > 1 && L[0].score === L[1].score ? "It's a tie!" : `${L[0]?.name ?? 'Nobody'} wins!`;
  $('rows').innerHTML = L.map((p, i) => `<div class="row" style="--c:${p.c};animation-delay:${(L.length - i) * 0.25}s"><span>${i + 1}</span><span>${esc(p.av)}</span><span>${esc(p.name)}</span><small>${p.award}</small><strong>${p.score.toLocaleString()}</strong></div>`).join('');
  L.forEach((p, i) => sendPhase(p, `You came ${['1st', '2nd', '3rd'][i] || i + 1 + 'th'}!`)); wait(45).then(() => phase === 'results' && lobby()); spawnT = 0;
}
function spawner(dt) {
  spawnT -= dt; const n = Math.max(1, active().length), alive = targets.filter((t) => !t.fall).length;
  if (phase === 'lobby') { if (spawnT <= 0 && alive < 5) { spawn(pick(['duck', 'duck', 'gift', 'bauble', 'cane', 'ginger'])); spawnT = 1.1; } return; }
  if (phase === 'results') { if (spawnT <= 0) { stage.fx.burst({ x: rnd(-5, 5), y: rnd(0, 2.5), z: -9 }, 40, PIECES.sleigh, { v: 5, s: 0.13, l: 2 }); spawnT = 0.7; } return; }
  if (phase !== 'play') return;
  if (bossT != null && clock <= bossT) { bossT = null; spawn('sleigh'); $('boss').querySelector('u').style.width = '100%'; }
  const prog = 1 - clock / LEN, cap = Math.min(16, 4 + n * 1.5 + prog * 3);
  if (spawnT <= 0 && alive < cap) { const mix = ROUNDS[round].mix; let s = r() * Object.values(mix).reduce((a, b) => a + b); let k = 'gift'; for (const [q, w] of Object.entries(mix)) if ((s -= w) <= 0) { k = q; break; }
    if (k === 'duck' && r() < 0.35) { const z = rnd(9, 14), d = r() < 0.5 ? 1 : -1; for (let i = 0; i < 3; i++) { const t = spawn('duck', { z: z + i * 0.7, dir: d }); t.v = 3.8; t.y0 = 0.25 * z * TY + (i % 2) * 0.7; t.x -= d * i * 1.5; } } else if (k === 'gift' && r() < 0.4) for (let i = 0; i < 3; i++) spawn('gift'); else spawn(k);
    spawnT = rnd(0.55, 1.05) * (1.25 - prog * 0.5) / (0.75 + n * 0.25); }
}

// ---------------------------------------------------------------- reticles
const ret = $('ret'), cx = ret.getContext('2d'); let vw = 0, vh = 0, dirty = [];
new ResizeObserver(() => { vw = view.clientWidth; vh = view.clientHeight; const d = Math.min(2, devicePixelRatio, 2560 / Math.max(1, vw)); ret.width = Math.round(vw * d); ret.height = Math.round(vh * d); dirty = []; for (const p of players.values()) p.art = null; }).observe(view);
// each player's crosshair and name are drawn once and then stamped, instead of being redrawn 60 times a second
function artwork(p, w, d, key) {
  const R = w * (p.easy ? 0.027 : 0.021), mk = (W, H, f) => { const c = document.createElement('canvas'); c.width = Math.ceil(W * d); c.height = Math.ceil(H * d); const x = c.getContext('2d'); x.scale(d, d); f(x); return { c, w: c.width / d, h: c.height / d }; };
  const s = R * 2.7 + w * 0.014, ring = mk(s, s, (x) => { x.translate(s / 2, s / 2); x.lineCap = 'round'; for (const [c, l] of [['#000a', 0.0062], [p.c, 0.0034]]) { x.strokeStyle = c; x.lineWidth = w * l; x.beginPath(); x.arc(0, 0, R, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(a * R * 0.72, b * R * 0.72); x.lineTo(a * R * 1.35, b * R * 1.35); } x.stroke(); } });
  cx.font = `700 ${w * 0.0125}px ui-rounded,system-ui`; const lw = Math.max(cx.measureText(p.name).width + w * 0.01, w * 0.03);
  const name = mk(lw, w * 0.024, (x) => { x.lineJoin = 'round'; x.font = cx.font; x.textAlign = 'center'; x.lineWidth = w * 0.003; x.strokeStyle = '#000b'; x.strokeText(p.name, lw / 2, w * 0.016); x.fillStyle = '#fff'; x.fillText(p.name, lw / 2, w * 0.016); });
  const face = mk(w * 0.028, w * 0.026, (x) => { x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `${w * 0.016}px system-ui`; x.fillText(p.av, w * 0.014, w * 0.02); });
  return (p.art = { key, R, ring, name, face });
}
function reticles(dt) {
  const w = vw, h = vh; if (!w) return; const d = ret.width / w; cx.setTransform(d, 0, 0, d, 0, 0); for (const b of dirty) cx.clearRect(...b); dirty = []; if (!['lobby', 'play', 'intro'].includes(phase)) return;
  for (const p of players.values()) {
    if (!p.on) continue; const far = Math.hypot(p.tx - p.x, p.ty - p.y), k = 1 - Math.exp(-dt * Math.min(130, 32 + far * 900)); // steady when still, instant when swinging
    p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.kick = Math.max(0, (p.kick || 0) - dt * 6);
    const x = (p.x * 0.5 + 0.5) * w, y = (0.5 - p.y * 0.5) * h, key = `${p.name}|${p.av}|${p.easy}`, { ring, name, face, R: R0 } = p.art?.key === key ? p.art : artwork(p, w, d, key), g = 1 + p.kick * 0.35, R = R0 * g, rw = ring.w * g;
    cx.drawImage(ring.c, x - rw / 2, y - rw / 2, rw, rw); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x, y, w * 0.0022, 0, 7); cx.fill();
    const ny = y + R * 1.35, fx = x - R * 1.2 - face.w / 2, fy = y - R * 0.95 - w * 0.02; cx.drawImage(name.c, x - name.w / 2, ny, name.w, name.h); cx.drawImage(face.c, fx, fy, face.w, face.h);
    const m = Math.max(rw, name.w) / 2 + 2, l = Math.min(x - m, fx - 2), t = Math.min(y - rw / 2, fy) - 2; dirty.push([l, t, x + m - l, ny + name.h + 2 - t]);
  }
}
let last = 0;
function tick(dt) {
  for (let i = timers.length; i--;) if ((timers[i].s -= dt) <= 0) timers.splice(i, 1)[0].k();
  if (phase === 'play') { clock -= dt; const c = Math.max(0, Math.ceil(clock)); if (c !== lastTick) { lastTick = c; $('clock').textContent = c; $('clock').classList.toggle('low', c <= 10); if (c <= 5 && c) sfx('tick'); } if (clock <= 0) { const f = roundDone; roundDone = null; clearTargets(); f?.(); } }
  spawner(dt); for (const t of [...targets]) if (!t.dead && step(t, dt)) kill(t); targets = targets.filter((t) => !t.dead);
  for (const b of balls) { b.a += dt; const k = Math.min(1, b.a / b.d), e = b.t && !b.t.dead ? b.t.g.position : b.to; b.m.position.lerpVectors(b.from, e, k); b.m.position.y += Math.sin(k * 3.14) * 0.5; b.m.rotation.x += dt * 20; b.m.scale.setScalar(0.3 + 0.7 * k); if (k >= 1) { land(b); b.done = 1; } } balls = balls.filter((b) => !b.done);
  shake = Math.max(0, shake - dt * 2); view.style.transform = shake ? `translate(${(r() - 0.5) * shake * 1.6}%,${(r() - 0.5) * shake * 1.6}%) scale(1.01)` : '';
}
function frame(now) { const was = last || now, dt = Math.min(0.05, (now - was) / 1000); last = now; tick(dt); stage.render(dt, (now - was) / 1000); reticles(dt); remember(performance.now()); requestAnimationFrame(frame); }

// A flat picture with its own white border: dark-mode tools recolour SVG and CSS, but leave pictures alone.
function qrImage(q) {
  const n = q.getModuleCount(), S = 12, B = 3, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = (n + B * 2) * S;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + B) * S, (i + B) * S, S, S);
  return c.toDataURL('image/png');
}

// ---------------------------------------------------------------- boot
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen?.()); $('snd').onclick = () => ($('snd').textContent = toggleSound() ? 'Sound on' : 'Sound off');
$('start').onclick = begin; let idle; addEventListener('pointermove', () => { document.body.classList.add('awake'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.remove('awake'), 2500); });
$('mouse').onclick = () => { mouse = addPlayer('mouse', null, 'Mouse', '🖱️'); $('mouse').hidden = !!mouse; };
const mpos = (e) => { const b = view.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2]; };
view.addEventListener('pointermove', (e) => { if (mouse) [mouse.tx, mouse.ty] = mpos(e); }); view.addEventListener('pointerdown', (e) => { if (mouse && !e.target.closest('button')) { [mouse.tx, mouse.ty] = mpos(e); shoot(mouse, mouse.tx, mouse.ty); } });
$('results').onclick = () => phase === 'results' && lobby();
(async () => {
  try { stage = await makeStage(view, (p) => ($('enter').textContent = `Loading ${Math.round(p * 100)}%`)); } catch (e) { console.error(e); $('enter').textContent = 'Could not load the game. Refresh to retry.'; return; }
  prep(); $('enter').textContent = 'Open the big screen'; $('enter').disabled = false; requestAnimationFrame(frame);
  stage.need('parlour').catch(() => {}).then(() => stage.need('aurora')).catch(() => {}); // the later rounds arrive while people join
  $('enter').onclick = () => {
    initAudio(); if (!Q.has('nofull')) $('stage').requestFullscreen?.().catch(() => {}); navigator.wakeLock?.request('screen').catch(() => {}); lobby();
    net = hostRoom({
      onOpen(code) { const base = location.protocol === 'https:' ? location.origin + location.pathname.replace(/index\.html$/, '') : PUBLIC_URL, u = `${base}?room=${code}`, q = qrcode(0, 'M'); q.addData(u); q.make(); $('qr').innerHTML = `<img alt="QR code to join the game" src="${qrImage(q)}">`; $('qr2').innerHTML = $('qr').innerHTML; $('code').textContent = $('code3').textContent = code; $('url').textContent = base.replace('https://', ''); },
      onJoin: (id, m) => addPlayer(String(m.uid || id), id, m.name, m.av), onMsg,
      onLeave(id) { const p = byPeer.get(id); byPeer.delete(id); if (p && p.peer === id) { p.on = false; p.peer = null; if (phase === 'lobby') players.delete(p.uid); roster(); } },
      onError(m) { $('url').textContent = m; },
    });
  };
})();
window.__dh = { get s() { return { phase, round, clock, n: targets.length, players: [...players.values()].map(({ name, score, hits, shots, x, y, on }) => ({ name, score, hits, shots, x, y, on })), ...stage?.info() }; }, targets: () => targets, scr, spawn, get stage() { return stage; } };
