// Turns DeviceOrientation (iPhone accelerometer + gyroscope fusion) into a pointer.
const R = Math.PI / 180;
// World-space direction of a phone axis. 'top' = out of the top edge (held like a remote); 'back' = out of the rear camera (held upright).
export function axis(e, kind) {
  const a = e.alpha * R, b = e.beta * R, g = e.gamma * R;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  if (kind === 'top') return [-cb * sa, cb * ca, sb];
  return [-(ca * sg + sa * sb * cg), -(sa * sg - ca * sb * cg), -cb * cg];
}
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
export function makeAimer({ spanX = 24, spanY = 14 } = {}) {
  let kind = 'top', y0 = 0, p0 = 0, last = null, set = false;
  const yp = (d) => [Math.atan2(d[0], d[1]), Math.asin(Math.max(-1, Math.min(1, d[2])))];
  return {
    feed(e) { last = { alpha: e.alpha, beta: e.beta, gamma: e.gamma }; if (!set) this.center(); },
    ready: () => !!last,
    center() { if (!last) return; kind = Math.abs(axis(last, 'top')[2]) > 0.75 ? 'back' : 'top'; [y0, p0] = yp(axis(last, kind)); set = true; },
    // -1..1 across the screen; when you push past an edge the centre follows so the pointer never sticks
    read() {
      if (!last) return [0, 0];
      const [y, p] = yp(axis(last, kind)); let x = wrap(y - y0) / (spanX * R), v = (p - p0) / (spanY * R);
      if (Math.abs(x) > 1.08) { y0 = wrap(y - Math.sign(x) * 1.08 * spanX * R); x = Math.sign(x) * 1.08; }
      if (Math.abs(v) > 1.08) { p0 = p - Math.sign(v) * 1.08 * spanY * R; v = Math.sign(v) * 1.08; }
      return [x, v];
    },
  };
}
