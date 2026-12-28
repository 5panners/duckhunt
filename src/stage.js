// Film-rendered backdrops (Blender Cycles, HDR + per-pixel depth) with live PBR targets composited into them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const TX = Math.tan(Math.PI / 6), TY = (TX * 9) / 16;
const NEAR = 0.3, FAR = 1000, r = Math.random;
const NOISE = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}`;

export async function makeStage(el, onProgress) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping; el.prepend(renderer.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(TY)), 16 / 9, NEAR, FAR);
  const time = { value: 0 };
  const key = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(); scene.add(key, key.target, rim, rim.target);

  // ---- backdrop
  const pu = { map: { value: null }, dep: { value: null }, time, mode: { value: 0 } };
  const plate = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({
    uniforms: pu, depthTest: false, depthWrite: true,
    vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 v;uniform sampler2D map,dep;uniform float time;uniform int mode;${NOISE}
    void main(){ vec2 d=texture2D(dep,vec2(v.x,1.-v.y)).rg; float z=1./max(1e-4,1.-(d.r*65280.+d.g*255.)/65535.); vec2 q=v; float g=1.;
      if(mode==1){ // living fire
        float m=smoothstep(.095,.06,abs(v.x-.5))*smoothstep(.27,.33,v.y)*smoothstep(.50,.44,v.y);
        if(m>0.) q+=m*vec2((ns(vec2(v.x*38.,v.y*26.-time*3.4))-.5)*.013,(ns(vec2(v.x*30.+9.,v.y*18.-time*2.6))-.5)*.022);
        float f=.88+.24*ns(vec2(time*5.,2.)); g=mix(1.,f*(.75+.5*ns(vec2(v.x*22.,v.y*14.-time*3.))),m); g*=mix(1.,.94+.12*ns(vec2(time*4.,7.)),smoothstep(.55,.0,distance(v,vec2(.5,.35)))); }
      if(mode==2&&z>500.){ g=.55+.9*ns(vec2(v.x*7.+time*.10,v.y*1.2-time*.03))*(.7+.6*ns(vec2(v.x*42.-time*.35,1.))); }
      vec3 c=pow(texture2D(map,vec2(q.x,1.-q.y)).rgb,vec3(2.2)); c=min(c/max(vec3(.016),1.-c),vec3(9.))*g;
      gl_FragColor=vec4(c,1.); z=clamp(z,${NEAR}+.001,${FAR - 1}.); gl_FragDepth=${FAR}.*(z-${NEAR})/(z*${FAR - NEAR}); }`,
  }));
  plate.frustumCulled = false; plate.renderOrder = -1000; scene.add(plate);

  // ---- point sprites: twinkling bulbs, snow, chimney smoke, puffs
  const size = { value: 1080 }, mode = pu.mode;
  const pts = (n, attrs, vs, fs, blending = THREE.NormalBlending, uniforms = {}) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (const [k, s] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: { time, H: size, ...uniforms }, vertexShader: `uniform float time,H;${NOISE}\n${vs}`, fragmentShader: `uniform float time;${NOISE}\n${fs}` })); m.frustumCulled = false; scene.add(m); return m;
  };
  const bulbs = pts(700, { col: 3, k: 2 }, 'attribute vec3 col;attribute vec2 k;varying vec3 c;void main(){vec4 p=viewMatrix*vec4(position,1.);float t=.55+.45*sin(time*(1.+k.y*2.4)+k.y*50.);t*=t;c=col*(.1+.75*t)*(.5+.15*k.x);gl_Position=projectionMatrix*p;gl_PointSize=(.17+.05*k.x)*(.8+.5*t)*H*1.54/-p.z;}',
    'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=exp(-d*d*7.)-.001;if(d>1.)discard;gl_FragColor=vec4(c*a,1.);}', THREE.AdditiveBlending);
  const flakes = pts(2600, { s: 3 }, `uniform int mode;attribute vec3 s;varying float a;varying vec3 tint;void main(){vec3 p=position;float sp=mode==1?.07:.75;
    p.y=mod(position.y-time*sp*(.6+s.x*.8),16.)-6.;p.x+=sin(time*(.4+s.y)+s.z*40.)*.5+(mode==1?0.:.35*sin(time*.13)*8.*s.x);
    vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;a=mode==1?(.10+.25*pow(.5+.5*sin(time*(.5+s.y)+s.z*30.),4.))*step(s.x,.3):.35+.5*s.y;tint=mode==1?vec3(1.6,.9,.35):vec3(.85,.92,1.05);
    gl_PointSize=min(H*.035,(mode==1?.018:.03+.05*s.x)*H*1.54/-q.z);a*=smoothstep(.8,2.5,-q.z);}`,
    'varying float a;varying vec3 tint;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(tint,a*smoothstep(1.,.25,d));}', THREE.NormalBlending, { mode });
  { const p = flakes.geometry.attributes.position, s = flakes.geometry.attributes.s; for (let i = 0; i < p.count; i++) { const z = 1.5 + r() ** 1.5 * 34; p.setXYZ(i, (r() - 0.5) * (z * 1.4 + 6), r() * 16, -z); s.setXYZ(i, r(), r(), r()); } }
  const smoke = pts(140, { s: 2 }, 'attribute vec2 s;varying float a;varying float q;void main(){float t=fract(time*.055+s.x);q=s.y;vec3 p=position+vec3(sin(t*4.+s.y*6.)*.35+t*1.1,t*3.6,0.);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=(.4+t*1.9)*H*1.54/-v.z;a=.09*smoothstep(0.,.08,t)*pow(1.-t,1.4);}',
    'varying float a;varying float q;void main(){vec2 u=gl_PointCoord-.5;float d=length(u)*2.;float n=ns(u*5.+q*30.+time*.15);gl_FragColor=vec4(vec3(.62,.60,.74),a*smoothstep(1.,.1,d+n*.4));}');
  const NP = 700, puffs = pts(NP, { col: 4, s: 1 }, 'attribute vec4 col;attribute float s;varying vec4 c;varying float q;void main(){c=col;q=s;vec4 v=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=s*H*1.54/max(.5,-v.z);}',
    'varying vec4 c;varying float q;void main(){vec2 u=gl_PointCoord-.5;float d=length(u)*2.;gl_FragColor=vec4(c.rgb,c.a*smoothstep(1.,.15,d+.35*ns(u*6.+q*9.)));if(d>1.)discard;}');
  const pf = Array.from({ length: NP }, () => ({ l: 0 })); let pi = 0, pLive = false;
  const NS = 520, shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.22), new THREE.MeshPhysicalMaterial({ roughness: 0.25, metalness: 0.35, clearcoat: 0.6 }), NS);
  shards.frustumCulled = false; scene.add(shards); const sd = Array.from({ length: NS }, () => ({ l: 0 })); let si = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  for (let i = 0; i < NS; i++) { shards.setMatrixAt(i, M.makeScale(0, 0, 0)); shards.setColorAt(i, C.set(1, 1, 1)); }

  const fx = {
    puff(p, n, { c = [0.95, 0.98, 1.05], v = 2, s = 0.35, l = 0.7, a = 0.7, g = 0.4, dir = [0, 0, 0] } = {}) { pLive = true; for (let i = 0; i < n; i++) { const o = pf[pi = (pi + 1) % NP]; Object.assign(o, { x: p.x, y: p.y, z: p.z, vx: (r() - 0.5) * 2 * v + dir[0], vy: (r() - 0.35) * 2 * v + dir[1], vz: (r() - 0.3) * v + dir[2], s: s * (0.5 + r()), l: l * (0.6 + r() * 0.7), a, g, c }); o.m = o.l; } },
    burst(p, n, cols, { v = 4, s = 0.11, l = 1.3, thin = 0.3 } = {}) { shards.visible = true; for (let i = 0; i < n; i++) { si = (si + 1) % NS; const o = sd[si], t = r() * 6.28, u = r() * 2 - 1, k = v * (0.4 + r() * 0.8), w = Math.sqrt(1 - u * u); Object.assign(o, { x: p.x, y: p.y, z: p.z, vx: Math.cos(t) * w * k, vy: u * k + v * 0.35, vz: Math.sin(t) * w * k * 0.7, s: s * (0.5 + r()), l: l * (0.7 + r() * 0.6), rx: r() * 9, ry: r() * 9, rz: r() * 6, w: (r() - 0.5) * 22, k: r() < thin ? 0.35 : 1 }); shards.setColorAt(si, C.set(cols[Math.floor(r() * cols.length)])); } shards.instanceColor.needsUpdate = true; },
  };

  // ---- output: glow, filmic curve, vignette, dither. The big smoothed picture is drawn once and read once;
  // the glow is worked out on a quarter-size copy, so it costs next to nothing even on a 4K TV.
  const half = { type: THREE.HalfFloatType, depthBuffer: false }, rt = new THREE.WebGLRenderTarget(16, 9, { type: THREE.HalfFloatType, samples: 4, resolveDepthBuffer: false, ...(renderer.extensions.has('EXT_color_buffer_float') && { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' }) }); // half the memory of the usual format, looks the same
  const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', quad = new FullScreenQuad();
  const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false });
  const bright = new THREE.WebGLRenderTarget(4, 4, half), glow = new THREE.WebGLRenderTarget(4, 4, half), mips = [5, 7, 9, 11].map((n) => ({ n, h: new THREE.WebGLRenderTarget(4, 4, half), v: new THREE.WebGLRenderTarget(4, 4, half) }));
  const mBright = pass({ t: { value: rt.texture }, px: { value: new THREE.Vector2() } }, `varying vec2 v;uniform sampler2D t;uniform vec2 px;vec3 b(vec2 o){vec3 c=texture2D(t,v+o*px).rgb;return c*smoothstep(1.5,1.51,dot(c,vec3(.2126,.7152,.0722)));}
    void main(){gl_FragColor=vec4((b(vec2(-1,-1))+b(vec2(1,-1))+b(vec2(-1,1))+b(vec2(1,1)))*.25,1.);}`);
  for (const m of mips) m.mat = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, `varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 s=texture2D(t,v).rgb;float w=1.;for(int i=1;i<${m.n};i++){float x=float(i),k=exp(-.5*x*x/${(m.n * m.n).toFixed(1)});vec2 o=d*x;s+=(texture2D(t,v+o).rgb+texture2D(t,v-o).rgb)*k;w+=2.*k;}gl_FragColor=vec4(s/w,1.);}`);
  const mGlow = pass({ a: { value: bright.texture }, b: { value: mips[0].v.texture }, c: { value: mips[1].v.texture }, d: { value: mips[2].v.texture }, e: { value: mips[3].v.texture } }, 'varying vec2 v;uniform sampler2D a,b,c,d,e;void main(){gl_FragColor=vec4(.0507*(.56*texture2D(a,v).rgb+.58*texture2D(b,v).rgb+.6*texture2D(c,v).rgb+.62*texture2D(d,v).rgb+.64*texture2D(e,v).rgb),1.);}');
  const grade = pass({ tDiffuse: { value: rt.texture }, gl: { value: glow.texture }, time, ex: { value: 1.2 } }, `varying vec2 v;uniform sampler2D tDiffuse,gl;uniform float time,ex;${NOISE}void main(){vec3 x=(texture2D(tDiffuse,v).rgb+texture2D(gl,v).rgb)*ex;vec2 p=v-.5;x*=1.-dot(p,p)*.75;x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);x=mix(x*12.92,1.055*pow(max(x,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,x));gl_FragColor=vec4(x+(h1(v*913.+fract(time))-.5)*.012,1.);}`);
  const draw = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); quad.render(renderer); };
  const output = () => {
    renderer.setRenderTarget(rt); renderer.render(scene, cam); calls = renderer.info.render.calls; draw(mBright, bright); let src = bright;
    for (const { mat, h, v } of mips) { mat.uniforms.t.value = src.texture; mat.uniforms.d.value.set(1 / v.width, 0); draw(mat, h); mat.uniforms.t.value = h.texture; mat.uniforms.d.value.set(0, 1 / v.height); draw(mat, v); src = v; }
    draw(mGlow, glow); draw(grade, null);
  };
  let q = 1, calls = 0; const resize = () => {
    const b = el.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2560 / Math.max(1, b.width)) * q; renderer.setPixelRatio(dpr); renderer.setSize(b.width, b.height, false); size.value = b.height * dpr;
    const c = renderer.domElement; if (rt.width === c.width && rt.height === c.height) return; rt.setSize(c.width, c.height); mBright.uniforms.px.value.set(1 / c.width, 1 / c.height);
    let w = Math.max(1, Math.round(c.width / 4)), h = Math.max(1, Math.round(c.height / 4)); bright.setSize(w, h); glow.setSize(w, h); for (const m of mips) { m.h.setSize(w, h); m.v.setSize(w, h); w = Math.max(1, Math.round(w / 2)); h = Math.max(1, Math.round(h / 2)); }
  };
  addEventListener('resize', resize); renderer.domElement.addEventListener('webglcontextrestored', () => location.reload()); // the graphics chip was reset: start clean, phones rejoin by themselves
  // Lower the sharpness only if that really makes it smoother: a 30 Hz TV or a busy computer is slow at any size, and shouldn't also be blurry.
  let slow = 0, trial = null; const steady = (dt) => {
    if (document.hidden || dt > 0.25) return; // switched away, or a one-off hitch
    if (trial) { if (++trial.n <= 20) return; trial.sum += dt; if (trial.n < 80) return; const ok = trial.sum / 60 < trial.was * 0.92; if (!ok) { q = trial.q; resize(); } trial = ok ? null : { n: -36000, sum: 0, was: Infinity, q }; slow = 0; return; }
    slow = slow * 0.97 + (dt > 0.024 ? 0.03 : 0); avg = avg * 0.95 + dt * 0.05; if (slow > 0.6 && q > 0.5) { trial = { n: 0, sum: 0, was: avg, q }; q *= 0.8; slow = 0; resize(); }
  }; let avg = 1 / 60;

  // ---- assets
  const pic = async (u) => { const x = await fetch(u); if (!x.ok) throw new Error(u + ' ' + x.status); return createImageBitmap(await x.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }; // unpacked off the main thread
  const tex = (img, f) => { const t = new THREE.Texture(img); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = f; t.needsUpdate = true; renderer.initTexture(t); return t; };
  // models are stored as differences between neighbouring points (see art/pack.mjs); add them back up
  const unpack = (g) => {
    const { po, ps, us } = g.userData, sum = (at, n, K, f) => { const st = at.isInterleavedBufferAttribute ? at.data.stride : at.itemSize, off = at.offset || 0, a = at.isInterleavedBufferAttribute ? at.data.array : at.array, out = new K(at.count * n), acc = new a.constructor(n); for (let i = 0; i < at.count; i++) for (let k = 0; k < n; k++) { acc[k] += a[i * st + off + k]; out[i * n + k] = f ? f(acc[k], k) : acc[k]; } return out; };
    const A = g.attributes; if (!ps || g.userData.done) return; g.userData.done = 1;
    g.setAttribute('position', new THREE.BufferAttribute(sum(A.position, 3, Float32Array, (x, k) => x * ps + po[k]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(sum(A.normal, 3, Float32Array, (x) => x / 127), 3)); if (A.uv) g.setAttribute('uv', new THREE.BufferAttribute(sum(A.uv, 2, Float32Array, (x) => x * us), 2));
    g.setIndex(new THREE.BufferAttribute(sum(g.index, 1, g.index.array.constructor), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  };
  const models = {}, loadModels = async () => {
    const gltf = await new GLTFLoader().loadAsync('assets/targets.pack.glb'); for (const c of gltf.scene.children) models[c.name] = c;
    gltf.scene.traverse((o) => { if (o.isMesh) { unpack(o.geometry); o.material.envMapIntensity = 1.15; } if (o.parent !== gltf.scene && !/^wing[LR]$/.test(o.name)) { o.updateMatrix(); o.matrixAutoUpdate = false; } }); // only wings and whole targets ever move
  };
  const pm = new THREE.PMREMGenerator(renderer), worlds = {}, coming = {};
  const cfg = { village: { mode: 0, ex: 1.2, key: ['#ffc48f', 1.7, [-3, 5, 7]], rim: ['#8fa8ff', 2.0, [4, 5, -6]], env: 1.25 }, parlour: { mode: 1, ex: 1.2, key: ['#ffd2a0', 1.9, [2, 4, 8]], rim: ['#ff7a30', 2.6, [0, -1, -8]], env: 1.5 }, aurora: { mode: 2, ex: 1.2, key: ['#dfe9ff', 1.7, [-3, 5, 7]], rim: ['#4dffb0', 2.6, [2, 6, -6]], env: 1.25 } };
  const loadWorld = async (n) => {
    const [mi, di, hdr, info] = await Promise.all([pic(`assets/${n}.webp`), pic(`assets/${n}_depth.webp`), new HDRLoader().loadAsync(`assets/${n}_env.hdr`), fetch(`assets/${n}.json`).then((x) => x.json())]);
    const map = tex(mi, THREE.LinearFilter), dep = tex(di, THREE.NearestFilter);
    const W = hdr.image.width, H = hdr.image.height, a = hdr.image.data, turn = W; for (let y = 0; y < H; y++) { const row = a.slice(y * W * 4, (y + 1) * W * 4); a.set(row.subarray(turn), y * W * 4); a.set(row.subarray(0, turn), (y + 1) * W * 4 - turn); } // turn so "ahead" is -Z
    hdr.mapping = THREE.EquirectangularReflectionMapping; const env = pm.fromEquirectangular(hdr).texture; hdr.dispose();
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingEnabled = false; cx.drawImage(di, 0, 0, 640, 360); const px = cx.getImageData(0, 0, 640, 360).data, dz = new Float32Array(640 * 360); for (let i = 0; i < dz.length; i++) dz[i] = 1 / Math.max(1e-4, 1 - (px[i * 4] * 256 + px[i * 4 + 1]) / 65535);
    mi.close(); di.close(); worlds[n] = { ...info, ...cfg[n], map, dep, envTex: env, dz };
  };
  // resolves once a world can be shown; a dropped connection is tried again a few times
  const need = (n) => (coming[n] ||= (async () => { for (let i = 0; ; i++) try { return await loadWorld(n); } catch (e) { if (i >= 3) { delete coming[n]; throw e; } await new Promise((k) => setTimeout(k, 700 * (i + 1))); } })());
  let k = 0; const part = (p) => p.then(() => onProgress(++k / 2)); await Promise.all([part(loadModels()), part(need('village'))]);
  let W;
  const setWorld = (n) => {
    W = worlds[n] || worlds.village; W.name = n; pu.map.value = W.map; pu.dep.value = W.dep; mode.value = W.mode; scene.environment = W.envTex; scene.environmentIntensity = W.env; grade.uniforms.ex.value = W.ex;
    for (const [l, d] of [[key, W.key], [rim, W.rim]]) { l.color.set(d[0]); l.intensity = d[1]; l.position.set(...d[2]); }
    const g = bulbs.geometry.attributes, L = W.lights.slice(0, 700); L.forEach((l, i) => { const f = 1 - 0.14 / Math.max(1, -l[2]); g.position.setXYZ(i, l[0] * f, l[1] * f, l[2] * f + 0.05); g.col.setXYZ(i, l[3], l[4], l[5]); g.k.setXY(i, l[6], r()); }); bulbs.geometry.setDrawRange(0, L.length); for (const a of Object.values(g)) a.needsUpdate = true;
    const sg = smoke.geometry.attributes, nS = W.smoke.length; for (let i = 0; i < 140; i++) { const s = nS ? W.smoke[i % nS] : [0, -99, 0]; sg.position.setXYZ(i, s[0], s[1], s[2]); sg.s.setXY(i, r(), r()); } sg.position.needsUpdate = sg.s.needsUpdate = true; smoke.visible = nS > 0;
  };
  // distance to the backdrop at a screen point (-1..1), used for cover, snow splats and standing on the ground
  const depthAt = (x, y) => { const i = Math.max(0, Math.min(639, Math.round((x * 0.5 + 0.5) * 640))), j = Math.max(0, Math.min(359, Math.round((0.5 - y * 0.5) * 360))); return W.dz[j * 640 + i]; };
  const groundAt = (x, z) => { const u = x / (z * TX); for (let j = 359; j > 150; j--) { const y = 1 - (j / 360) * 2; if (depthAt(u, y) >= z) return y * z * TY; } return -1.7; };
  const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, depthTest: true, color: 0x0a1030, polygonOffset: true, polygonOffsetFactor: -40, polygonOffsetUnits: -400 }), shadowGeo = new THREE.PlaneGeometry(2.4, 1.1).rotateX(-Math.PI / 2);

  function render(dt, real = dt) {
    time.value += dt; let any = false;
    if (pLive) { pLive = false; const { position: gp, col, s: gs } = puffs.geometry.attributes, P = gp.array, L = col.array, Z = gs.array, d = Math.exp(-2.6 * dt); for (let i = 0; i < NP; i++) { const o = pf[i]; if (o.l > 0) { pLive = true; o.l -= dt; o.vx *= d; o.vy = o.vy * d - o.g * dt; o.vz *= d; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const t = Math.max(0, o.l / o.m), j = i * 3, h = i * 4; P[j] = o.x; P[j + 1] = o.y; P[j + 2] = o.z; L[h] = o.c[0]; L[h + 1] = o.c[1]; L[h + 2] = o.c[2]; L[h + 3] = o.a * t; Z[i] = o.s * (1.7 - t); } else Z[i] = L[i * 4 + 3] = 0; } gp.needsUpdate = col.needsUpdate = gs.needsUpdate = true; } puffs.visible = pLive;
    if (shards.visible) { for (let i = 0; i < NS; i++) { const o = sd[i]; if (o.l > 0) { any = true; o.l -= dt; o.vy -= 9 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += o.w * dt; o.ry += o.w * 0.7 * dt; const s = o.l > 0 ? o.s * Math.min(1, o.l * 4) : 0; shards.setMatrixAt(i, M.compose(V.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.rx, o.ry, o.rz)), S.set(s * o.k, s, s))); } } if (any) shards.instanceMatrix.needsUpdate = true; else shards.visible = false; }
    output(); steady(real);
  }
  setWorld('village'); resize();
  return { THREE, scene, cam, models, fx, setWorld, depthAt, groundAt, render, resize, shadowMat, shadowGeo, need, info: () => ({ q: +q.toFixed(2), calls }) };
}
