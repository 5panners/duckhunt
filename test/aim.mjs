import { makeAimer } from '../src/aim.js'; import assert from 'node:assert';
const near = (a, b) => assert(Math.abs(a[0] - b[0]) < 0.06 && Math.abs(a[1] - b[1]) < 0.06, `${a} vs ${b}`);
const run = (a, b) => { const m = makeAimer(); m.feed(a); m.center(); m.feed(b); return m.read(); };
near(run({ alpha: 5, beta: 0, gamma: 0 }, { alpha: 353, beta: 7, gamma: 0 }), [0.5, 0.5]);      // remote grip, crossing north
near(run({ alpha: 90, beta: 10, gamma: 40 }, { alpha: 102, beta: 3, gamma: -40 }), [-0.5, -0.5]); // wrist roll must not move the pointer
near(run({ alpha: 200, beta: 90, gamma: 0 }, { alpha: 188, beta: 97, gamma: 0 }), [0.5, 0.5]);   // upright grip
const m = makeAimer(); m.feed({ alpha: 0, beta: 0, gamma: 0 }); m.center(); m.feed({ alpha: 300, beta: 0, gamma: 0 }); near(m.read(), [1.08, 0]); m.feed({ alpha: 312, beta: 0, gamma: 0 }); near(m.read(), [0.58, 0]); // no dead zone after overshoot
console.log('aim maths ok');
