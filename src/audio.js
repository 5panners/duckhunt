// Everything you hear is synthesised here: public-domain carols, sleigh bells, pops, glass and quacks.
let ac, out, rev, mus, noiseBuf, on = true;
export function initAudio() {
  if (ac) return ac.resume();
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ac.destination);
  out = ac.createGain(); out.gain.value = 0.8; out.connect(comp);
  const n = ac.sampleRate * 2.4, ir = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  rev = ac.createConvolver(); rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = 0.35; rev.connect(rg).connect(out);
  mus = ac.createGain(); mus.gain.value = 0.34; mus.connect(out); mus.connect(rev);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setInterval(sched, 60);
}
export const toggleSound = () => { on = !on; if (out) out.gain.value = on ? 0.8 : 0; return on; };
function osc(f, t, d, { type = 'sine', v = 0.2, to, a = 0.004, dest = out, wet = true, pan = 0 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); p.pan.value = pan;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g).connect(p); p.connect(dest); if (wet && dest === out) p.connect(rev); o.start(t); o.stop(t + d + 0.02);
}
function hiss(t, d, { f = 3000, q = 1, v = 0.2, type = 'bandpass', to, pan = 0, dest = out } = {}) {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); p.pan.value = pan;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); s.connect(b).connect(g).connect(p); p.connect(dest); if (dest === out) p.connect(rev); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
}
export function sfx(k, pan = 0, x = 0) {
  if (!ac) return; const t = ac.currentTime;
  if (k === 'throw') hiss(t, 0.16, { f: 700, to: 2600, v: 0.16, pan });
  if (k === 'poof') { hiss(t, 0.28, { f: 1800, to: 350, v: 0.4, q: 0.6, pan }); osc(170, t, 0.16, { to: 60, v: 0.35, pan }); }
  if (k === 'glass') { hiss(t, 0.12, { f: 6500, v: 0.3, type: 'highpass', pan }); for (let i = 0; i < 9; i++) osc(2200 + Math.random() * 4200, t + Math.random() * 0.22, 0.25 + Math.random() * 0.3, { v: 0.06, pan }); }
  if (k === 'crunch') for (let i = 0; i < 5; i++) hiss(t + i * 0.022, 0.05, { f: 900 + Math.random() * 1600, q: 2, v: 0.4, pan });
  if (k === 'quack') for (const o of [0, 0.13]) { osc(430, t + o, 0.11, { type: 'sawtooth', to: 270, v: 0.17, pan }); hiss(t + o, 0.1, { f: 1150, q: 6, v: 0.35, pan }); }
  if (k === 'gift') { [523, 659, 784, 1047].forEach((f, i) => osc(f, t + i * 0.05, 0.3, { type: 'triangle', v: 0.13, pan })); hiss(t, 0.2, { f: 2400, v: 0.2, pan }); }
  if (k === 'star') [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) => osc(f, t + i * 0.055, 0.7, { v: 0.11, pan }));
  if (k === 'boom') { osc(130, t, 0.7, { to: 28, v: 0.8, pan }); hiss(t, 0.6, { f: 900, to: 90, v: 0.6, q: 0.5, pan }); }
  if (k === 'bad') { osc(330, t, 0.22, { type: 'triangle', to: 210, v: 0.25, pan }); osc(210, t + 0.2, 0.45, { type: 'triangle', to: 110, v: 0.28, pan }); }
  if (k === 'clang') { [880, 1310, 2090, 2960].forEach((f) => osc(f * (1 + x * 0.02), t, 0.35, { v: 0.09, pan })); }
  if (k === 'miss') hiss(t, 0.1, { f: 500, v: 0.12, q: 0.7, pan });
  if (k === 'tick') osc(1400, t, 0.05, { v: 0.12 });
  if (k === 'join') [659, 880, 1175].forEach((f, i) => osc(f, t + i * 0.08, 0.35, { type: 'triangle', v: 0.16 }));
  if (k === 'count') osc(660, t, 0.25, { type: 'triangle', v: 0.3 });
  if (k === 'go') [523, 659, 784, 1047].forEach((f) => osc(f, t, 0.9, { type: 'triangle', v: 0.15 }));
  if (k === 'fanfare') [[392, 0], [523, 0.14], [659, 0.28], [784, 0.42], [659, 0.6], [1047, 0.74]].forEach(([f, o]) => { osc(f, t + o, o > 0.7 ? 1.4 : 0.22, { type: 'sawtooth', v: 0.07 }); osc(f / 2, t + o, o > 0.7 ? 1.4 : 0.22, { type: 'triangle', v: 0.16 }); });
}
// --- carols as [note, beats]; '-' is a rest. All melodies are 19th century or older.
const N = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const hz = (s) => { let m = 60 + N[s[0]] + (s.includes('#') ? 1 : 0) - (s.includes('_') ? 1 : 0) + 12 * ((+s.match(/\d/)?.[0] || 4) - 4); return 440 * 2 ** ((m - 69) / 12); };
const P = (s) => s.trim().split(/\s+/).map((x) => { const [n, b] = x.split(':'); return [n, +(b || 1)]; });
const SONGS = {
  jingle: { bpm: 196, m: P('e5 e5 e5:2 e5 e5 e5:2 e5 g5 c5:1.5 d5:.5 e5:4 f5 f5 f5:1.5 f5:.5 f5 e5 e5 e5:.5 e5:.5 e5 d5 d5 e5 d5:2 g5:2 e5 e5 e5:2 e5 e5 e5:2 e5 g5 c5:1.5 d5:.5 e5:4 f5 f5 f5:1.5 f5:.5 f5 e5 e5 e5:.5 e5:.5 g5 g5 f5 d5 c5:4'), ch: 'C C C C F C D G C C C C F C G C' },
  deck: { bpm: 184, m: P('g5:1.5 f5:.5 e5 d5 c5 d5 e5 c5 d5:.5 e5:.5 f5:.5 d5:.5 e5:1.5 d5:.5 c5 b4 c5:2 g5:1.5 f5:.5 e5 d5 c5 d5 e5 c5 d5:.5 e5:.5 f5:.5 d5:.5 e5:1.5 d5:.5 c5 b4 c5:2 d5:1.5 e5:.5 f5 d5 e5:1.5 f5:.5 g5 d5 e5:.5 f#5:.5 g5 a5:.5 b5:.5 c6 b5 a5 g5:2 g5:1.5 f5:.5 e5 d5 c5 d5 e5 c5 a5:.5 a5:.5 a5:.5 a5:.5 g5:1.5 f5:.5 e5 d5 c5:2'), ch: 'C C G C C C G C G C G G C C F C' },
  night: { bpm: 96, three: true, m: P('g4:1.5 a4:.5 g4 e4:3 g4:1.5 a4:.5 g4 e4:3 d5:2 d5 b4:3 c5:2 c5 g4:3 a4:2 a4 c5:1.5 b4:.5 a4 g4:1.5 a4:.5 g4 e4:3 a4:2 a4 c5:1.5 b4:.5 a4 g4:1.5 a4:.5 g4 e4:3 d5:2 d5 f5:1.5 d5:.5 b4 c5:3 e5:3 c5 g4 e4 g4:1.5 f4:.5 d4 c4:3'), ch: 'C C C C G G C C F F C C F F C C G G C C C G C' },
};
const CH = { C: ['c3', 'e4', 'g4'], F: ['f3', 'f4', 'a4'], G: ['g3', 'd4', 'g4'], D: ['d3', 'f#4', 'a4'] };
let song = null, i = 0, nt = 0, beat = 0, bt = 0, gate = 1;
export function music(name, rate = 1) { if (!ac) return; song = name ? { ...SONGS[name], rate } : null; i = beat = 0; nt = bt = ac.currentTime + 0.15; }
export const duck = (v) => mus && mus.gain.setTargetAtTime(0.34 * v, ac.currentTime, 0.2);
function sched() {
  if (!song || !ac) return; const T = 60 / (song.bpm * song.rate), h = ac.currentTime + 0.25, o = (f, t, d, x) => osc(f, t, d, { ...x, dest: mus });
  while (nt < h) { const [n, b] = song.m[i]; if (n !== '-') { const f = hz(n); o(f * 2, nt, Math.max(0.5, b * T * 1.6), { v: 0.13, pan: 0.15 }); o(f * 4, nt, 0.35, { v: 0.04 }); o(f, nt, b * T * 1.1, { type: 'triangle', v: 0.17, a: 0.01, pan: -0.15 }); } nt += b * T; if (++i >= song.m.length) i = 0; }
  const bar = song.three ? 3 : 4, chs = song.ch.split(' ');
  while (bt < h) {
    const c = CH[chs[Math.floor(beat / bar) % chs.length]], k = beat % bar;
    if (song.three) { o(hz(c[k % 3]) * (k ? 1 : 1), bt, T * 2, { v: 0.12, a: 0.02 }); }
    else { if (k % 2 === 0) o(hz(c[0]) * (k ? 1 : 0.5) , bt, T * 1.1, { type: 'triangle', v: 0.3 }); else { o(hz(c[1]), bt, 0.18, { type: 'triangle', v: 0.1, pan: 0.3 }); o(hz(c[2]), bt, 0.18, { type: 'triangle', v: 0.1, pan: -0.3 }); } hiss(bt, 0.09, { f: 8200, type: 'highpass', v: k % 2 ? 0.075 : 0.04, dest: mus }); hiss(bt + T / 2, 0.06, { f: 9000, type: 'highpass', v: 0.028, dest: mus }); }
    bt += T; beat = (beat + 1) % (bar * chs.length);
  }
}
