// Film-rendered backdrops (Blender Cycles, HDR + per-pixel depth) with live PBR targets composited into them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const TX = Math.tan(Math.PI / 6), TY = (TX * 9) / 16;
const NEAR = 0.3, FAR = 1000, r = Math.random;
const NOISE = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}`;

export async function makeStage(el, onProgress) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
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
    void main(){ vec2 d=texture2D(dep,v).rg; float z=1./max(1e-4,1.-(d.r*65280.+d.g*255.)/65535.); vec2 q=v; float g=1.;
      if(mode==1){ // living fire
        float m=smoothstep(.095,.06,abs(v.x-.5))*smoothstep(.27,.33,v.y)*smoothstep(.50,.44,v.y);
        q+=m*vec2((ns(vec2(v.x*38.,v.y*26.-time*3.4))-.5)*.013,(ns(vec2(v.x*30.+9.,v.y*18.-time*2.6))-.5)*.022);
        float f=.88+.24*ns(vec2(time*5.,2.)); g=mix(1.,f*(.75+.5*ns(vec2(v.x*22.,v.y*14.-time*3.))),m); g*=mix(1.,.94+.12*ns(vec2(time*4.,7.)),smoothstep(.55,.0,distance(v,vec2(.5,.35)))); }
      if(mode==2&&z>500.){ g=.55+.9*ns(vec2(v.x*7.+time*.10,v.y*1.2-time*.03))*(.7+.6*ns(vec2(v.x*42.-time*.35,1.))); }
      vec3 c=pow(texture2D(map,q).rgb,vec3(2.2)); c=min(c/max(vec3(.016),1.-c),vec3(9.))*g;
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
  const pf = Array.from({ length: NP }, () => ({ l: 0 })); let pi = 0;
  const NS = 520, shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.22), new THREE.MeshPhysicalMaterial({ roughness: 0.25, metalness: 0.35, clearcoat: 0.6 }), NS);
  shards.frustumCulled = false; scene.add(shards); const sd = Array.from({ length: NS }, () => ({ l: 0 })); let si = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  for (let i = 0; i < NS; i++) { shards.setMatrixAt(i, M.makeScale(0, 0, 0)); shards.setColorAt(i, C.set(1, 1, 1)); }

  const fx = {
    puff(p, n, { c = [0.95, 0.98, 1.05], v = 2, s = 0.35, l = 0.7, a = 0.7, g = 0.4, dir = [0, 0, 0] } = {}) { for (let i = 0; i < n; i++) { const o = pf[pi = (pi + 1) % NP]; Object.assign(o, { x: p.x, y: p.y, z: p.z, vx: (r() - 0.5) * 2 * v + dir[0], vy: (r() - 0.35) * 2 * v + dir[1], vz: (r() - 0.3) * v + dir[2], s: s * (0.5 + r()), l: l * (0.6 + r() * 0.7), a, g, c }); o.m = o.l; } },
    burst(p, n, cols, { v = 4, s = 0.11, l = 1.3, thin = 0.3 } = {}) { for (let i = 0; i < n; i++) { si = (si + 1) % NS; const o = sd[si], t = r() * 6.28, u = r() * 2 - 1, k = v * (0.4 + r() * 0.8), w = Math.sqrt(1 - u * u); Object.assign(o, { x: p.x, y: p.y, z: p.z, vx: Math.cos(t) * w * k, vy: u * k + v * 0.35, vz: Math.sin(t) * w * k * 0.7, s: s * (0.5 + r()), l: l * (0.7 + r() * 0.6), rx: r() * 9, ry: r() * 9, rz: r() * 6, w: (r() - 0.5) * 22, k: r() < thin ? 0.35 : 1 }); shards.setColorAt(si, C.set(cols[Math.floor(r() * cols.length)])); } shards.instanceColor.needsUpdate = true; },
  };

  // ---- output: bloom, filmic curve, vignette, dither
  const rt = new THREE.WebGLRenderTarget(16, 9, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(renderer, rt);
  comp.addPass(new RenderPass(scene, cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(960, 540), 0.13, 0.55, 1.5); comp.addPass(bloom);
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, time, ex: { value: 1.2 }, dim: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float time,ex,dim;${NOISE}void main(){vec3 x=texture2D(tDiffuse,v).rgb*ex*(1.-dim);vec2 p=v-.5;x*=1.-dot(p,p)*.75;x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);x=mix(x*12.92,1.055*pow(max(x,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,x));gl_FragColor=vec4(x+(h1(v*913.+fract(time))-.5)*.012,1.);}` }); comp.addPass(grade);
  let q = 1, slow = 0; const resize = () => { const b = el.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2560 / Math.max(1, b.width)) * q; renderer.setPixelRatio(dpr); comp.setPixelRatio(dpr); renderer.setSize(b.width, b.height, false); comp.setSize(b.width, b.height); size.value = b.height * dpr; };
  addEventListener('resize', resize);

  // ---- assets
  const gltf = await new GLTFLoader().loadAsync('assets/targets.glb'); onProgress(0.3); const models = {}; for (const c of gltf.scene.children) models[c.name] = c;
  gltf.scene.traverse((o) => { if (o.isMesh) { o.material.envMapIntensity = 1.15; } });
  const pm = new THREE.PMREMGenerator(renderer), tl = new THREE.TextureLoader(), worlds = {};
  const cfg = { village: { mode: 0, ex: 1.2, key: ['#ffc48f', 1.7, [-3, 5, 7]], rim: ['#8fa8ff', 2.0, [4, 5, -6]], env: 1.25 }, parlour: { mode: 1, ex: 1.2, key: ['#ffd2a0', 1.9, [2, 4, 8]], rim: ['#ff7a30', 2.6, [0, -1, -8]], env: 1.5 }, aurora: { mode: 2, ex: 1.2, key: ['#dfe9ff', 1.7, [-3, 5, 7]], rim: ['#4dffb0', 2.6, [2, 6, -6]], env: 1.25 } };
  let k = 0;
  await Promise.all(Object.keys(cfg).map(async (n) => {
    const [map, dep, hdr, info] = await Promise.all([tl.loadAsync(`assets/${n}.webp`), tl.loadAsync(`assets/${n}_depth.png`), new HDRLoader().loadAsync(`assets/${n}_env.hdr`), fetch(`assets/${n}.json`).then((x) => x.json())]);
    map.minFilter = THREE.LinearFilter; map.generateMipmaps = false; dep.minFilter = dep.magFilter = THREE.NearestFilter; dep.generateMipmaps = false;
    const W = hdr.image.width, H = hdr.image.height, a = hdr.image.data, b = a.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) a[(y * W + x) * 4 + c] = b[(y * W + ((x + W / 4) % W)) * 4 + c]; // turn so "ahead" is -Z
    hdr.mapping = THREE.EquirectangularReflectionMapping; const env = pm.fromEquirectangular(hdr).texture; hdr.dispose();
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingEnabled = false; cx.drawImage(dep.image, 0, 0, 640, 360); const px = cx.getImageData(0, 0, 640, 360).data, dz = new Float32Array(640 * 360); for (let i = 0; i < dz.length; i++) dz[i] = 1 / Math.max(1e-4, 1 - (px[i * 4] * 256 + px[i * 4 + 1]) / 65535);
    worlds[n] = { ...info, ...cfg[n], map, dep, envTex: env, dz }; onProgress(0.3 + 0.7 * (++k / 3));
  }));
  let W;
  const setWorld = (n) => {
    W = worlds[n]; W.name = n; pu.map.value = W.map; pu.dep.value = W.dep; mode.value = W.mode; scene.environment = W.envTex; scene.environmentIntensity = W.env; grade.uniforms.ex.value = W.ex;
    for (const [l, d] of [[key, W.key], [rim, W.rim]]) { l.color.set(d[0]); l.intensity = d[1]; l.position.set(...d[2]); }
    const g = bulbs.geometry.attributes, L = W.lights.slice(0, 700); L.forEach((l, i) => { const f = 1 - 0.14 / Math.max(1, -l[2]); g.position.setXYZ(i, l[0] * f, l[1] * f, l[2] * f + 0.05); g.col.setXYZ(i, l[3], l[4], l[5]); g.k.setXY(i, l[6], r()); }); bulbs.geometry.setDrawRange(0, L.length); for (const a of Object.values(g)) a.needsUpdate = true;
    const sg = smoke.geometry.attributes, nS = W.smoke.length; for (let i = 0; i < 140; i++) { const s = nS ? W.smoke[i % nS] : [0, -99, 0]; sg.position.setXYZ(i, s[0], s[1], s[2]); sg.s.setXY(i, r(), r()); } sg.position.needsUpdate = sg.s.needsUpdate = true; smoke.visible = nS > 0;
  };
  // distance to the backdrop at a screen point (-1..1), used for cover, snow splats and standing on the ground
  const depthAt = (x, y) => { const i = Math.max(0, Math.min(639, Math.round((x * 0.5 + 0.5) * 640))), j = Math.max(0, Math.min(359, Math.round((0.5 - y * 0.5) * 360))); return W.dz[j * 640 + i]; };
  const groundAt = (x, z) => { const u = x / (z * TX); for (let j = 359; j > 150; j--) { const y = 1 - (j / 360) * 2; if (depthAt(u, y) >= z) return y * z * TY; } return -1.7; };
  const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, depthTest: true, color: 0x0a1030, polygonOffset: true, polygonOffsetFactor: -40, polygonOffsetUnits: -400 }), shadowGeo = new THREE.PlaneGeometry(2.4, 1.1).rotateX(-Math.PI / 2);

  function render(dt) {
    time.value += dt; let any = false;
    const g = puffs.geometry.attributes;
    for (let i = 0; i < NP; i++) { const o = pf[i]; if (o.l > 0) { o.l -= dt; const d = Math.exp(-2.6 * dt); o.vx *= d; o.vy = o.vy * d - o.g * dt; o.vz *= d; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const t = Math.max(0, o.l / o.m); g.position.setXYZ(i, o.x, o.y, o.z); g.col.setXYZW(i, o.c[0], o.c[1], o.c[2], o.a * t); g.s.setX(i, o.s * (1.7 - t)); } else g.s.setX(i, 0), g.col.setW(i, 0); } g.position.needsUpdate = g.col.needsUpdate = g.s.needsUpdate = true;
    for (let i = 0; i < NS; i++) { const o = sd[i]; if (o.l > 0) { any = true; o.l -= dt; o.vy -= 9 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += o.w * dt; o.ry += o.w * 0.7 * dt; const s = o.l > 0 ? o.s * Math.min(1, o.l * 4) : 0; shards.setMatrixAt(i, M.compose(V.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.rx, o.ry, o.rz)), S.set(s * o.k, s, s))); } } if (any) shards.instanceMatrix.needsUpdate = true;
    comp.render(dt);
    slow = slow * 0.97 + (dt > 0.024 ? 0.03 : 0); if (slow > 0.6 && q > 0.5 && !document.hidden) { q *= 0.8; slow = 0; resize(); }
  }
  setWorld('village'); resize();
  return { THREE, scene, cam, models, fx, setWorld, depthAt, groundAt, render, resize, shadowMat, shadowGeo, dim: grade.uniforms.dim, info: () => ({ q, calls: renderer.info.render.calls }) };
}
