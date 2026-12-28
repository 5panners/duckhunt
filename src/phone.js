import { joinRoom } from './net.js';
import { makeAimer } from './aim.js';
const AV = ['🎅', '🤶', '🧝', '🦌', '⛄', '🐧', '🦆', '🍪'];
const st = localStorage, q = new URLSearchParams(location.search);
let uid = st.dhuid || (st.dhuid = crypto.randomUUID()); if (q.has('uid')) uid = q.get('uid'); // ?uid= lets one computer test several players
let av = st.dhav || AV[Math.floor(Math.random() * 8)], net, playing = false, motion = false, touch = false, aimer = makeAimer(), wake, retry = 0;
document.body.insertAdjacentHTML('beforeend', `
<section class="scr" id="join1"><h1>Christmas<br><b>Duck Hunt</b></h1>
 <label id="codeL">Code on the big screen<input type="text" id="code2" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>
 <label>Your name<input type="text" id="name" maxlength="10" autocomplete="off" spellcheck="false"></label>
 <div id="av" role="group" aria-label="Pick a character"></div>
 <button class="big" id="joinB">Join the hunt</button><p class="err" id="err" role="alert"></p></section>
<section class="scr" id="cal" hidden><h1>Point at<br>the <b>middle</b></h1>
 <div id="aimart"><svg viewBox="0 0 200 150"><rect x="35" y="6" width="130" height="74" rx="7" fill="#0a1030" stroke="#ffcf6b" stroke-width="4"/><circle cx="100" cy="43" r="13" fill="none" stroke="#fff" stroke-width="3"/><circle cx="100" cy="43" r="3" fill="#fff"/><path d="M100 104V62" stroke="#ffcf6b" stroke-width="3" stroke-dasharray="4 5"/><rect x="84" y="106" width="32" height="42" rx="6" fill="#c8202f" stroke="#fff" stroke-width="3"/></svg></div>
 <p id="calT">Hold your phone like a TV remote and aim at the centre of the big screen.</p><button class="big" id="calB">I'm pointing at it</button></section>
<section class="scr" id="pad" hidden><header><span id="who"></span><small id="lag"></small><strong id="sc">0</strong></header>
 <button id="fire"><span id="ft">Throw!</span><small id="fs"></small></button>
 <footer><button id="ctr">Re-centre</button><button id="easy" aria-pressed="false">Easy aim</button><button id="go" hidden>Start game</button></footer></section>`);
const $ = (i) => document.getElementById(i), show = (id) => ['join1', 'cal', 'pad'].forEach((s) => ($(s).hidden = s !== id));
$('codeL').hidden = q.has('room'); $('code2').value = (q.get('room') || '').toUpperCase(); $('name').value = st.dhname || '';
$('av').innerHTML = AV.map((a) => `<button aria-pressed="${a === av}">${a}</button>`).join('');
$('av').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; av = b.textContent; [...$('av').children].forEach((x) => x.setAttribute('aria-pressed', x === b)); };

// --- little sound effects through the phone speaker
let ac; const tone = (f, f2, d, type = 'sine', v = 0.25) => { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(ac.destination); o.start(); o.stop(t + d); };
const buzz = (p) => navigator.vibrate?.(p);

async function askMotion() {
  try {
    if (typeof DeviceOrientationEvent === 'undefined') return false;
    if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return false;
    return await new Promise((ok) => {
      const t = setTimeout(() => ok(false), 1200);
      addEventListener('deviceorientation', (e) => { if (e.alpha == null || e.beta == null) return; clearTimeout(t); motion = true; aimer.feed(e); ok(true); sendAim(); });
    });
  } catch { return false; }
}
const lockScreen = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && playing) lockScreen(); });

function connect(code) {
  net = joinRoom(code, { uid, name: st.dhname, av }, {
    onOpen() { retry = 0; $('err').textContent = ''; if (!playing) { show('cal'); if (touch) { $('calT').textContent = 'Motion is off, so drag your finger on the big button to aim, and tap to throw.'; $('calB').textContent = 'Got it'; } } else $('fs').textContent = ''; },
    onMsg: recv,
    onLost() { $('fs').textContent = 'Reconnecting…'; setTimeout(() => connect(code), Math.min(8000, 800 * 2 ** retry++)); },
    onError(m) { if (playing && retry < 6) { setTimeout(() => connect(code), Math.min(8000, 800 * 2 ** retry++)); return; } playing = false; show('join1'); $('codeL').hidden = false; $('err').textContent = m; $('joinB').disabled = false; $('joinB').textContent = 'Try again'; },
  });
}
$('joinB').onclick = async () => {
  const code = $('code2').value.trim().toUpperCase(); if (code.length !== 4) { $('codeL').hidden = false; $('err').textContent = 'Type the 4-letter code shown on the big screen.'; return; }
  st.dhname = $('name').value.trim() || 'Elf ' + Math.ceil(Math.random() * 99); st.dhav = av;
  ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
  $('joinB').disabled = true; $('joinB').textContent = 'Joining…'; $('err').textContent = '';
  if (!motion) touch = !(await askMotion()); // must follow the tap directly: iOS only shows its prompt for a gesture
  connect(code);
};
$('calB').onclick = () => { aimer.center(); playing = true; lockScreen(); show('pad'); net.send({ t: 'ready' }); };
$('ctr').onclick = () => { aimer.center(); tx = ty = 0; tone(500, 900, 0.1); };
$('easy').onclick = () => { const on = $('easy').getAttribute('aria-pressed') !== 'true'; $('easy').setAttribute('aria-pressed', on); net.send({ t: 'easy', on }); };
$('go').onclick = () => net.send({ t: 'start' });

let tx = 0, ty = 0, pid = null, px, py, moved = 0, seq = Date.now(), sid = Date.now(), shots = [], sent = 0, rtt = 0;
const pos = () => (touch ? [tx, ty] : aimer.read());
// each throw rides along with every aim update for a moment, so one lost packet can't lose or delay it; the big screen ignores repeats
const recent = () => { const n = performance.now(); shots = shots.filter((s) => n - s[3] < 350); return shots.map(([i, x, y, t]) => [i, x, y, Math.round(n - t)]); };
// a pointer that isn't moving is repeated ten times a second instead of sixty: less Wi-Fi traffic, longer battery
let lx, ly, same = 0;
const sendAim = () => { if (!playing || !net) return; const n = performance.now(); if (n - sent < 12) return; const [x, y] = pos(); same = Math.abs(x - lx) < 2e-4 && Math.abs(y - ly) < 2e-4 ? same + 1 : 0; if (same > 3 && n - sent < 100 && !shots.length) return; sent = n; lx = x; ly = y; const m = { t: 'a', n: ++seq, x: +x.toFixed(4), y: +y.toFixed(4) }, r = recent(); if (r.length) m.r = r; net.aim(m); };
const fire = () => { if (!playing || !net) return; const [x, y] = pos().map((v) => +v.toFixed(4)); shots.push([++sid, x, y, performance.now()]); net.send({ t: 'f', x, y, r: recent() }); sent = 0; sendAim(); tone(700, 180, 0.12, 'triangle'); buzz(15); };
const F = $('fire');
F.addEventListener('pointerdown', (e) => { e.preventDefault(); F.classList.add('dn'); pid = e.pointerId; px = e.clientX; py = e.clientY; moved = 0; F.setPointerCapture(pid); if (!touch) fire(); });
F.addEventListener('pointermove', (e) => { if (!touch || e.pointerId !== pid) return; const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy); tx = Math.max(-1, Math.min(1, tx + dx / 130)); ty = Math.max(-1, Math.min(1, ty - dy / 110)); });
const up = () => { F.classList.remove('dn'); if (touch && pid != null && moved < 9) fire(); pid = null; }; F.addEventListener('pointerup', up); F.addEventListener('pointercancel', () => { pid = null; F.classList.remove('dn'); });
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false }); document.addEventListener('gesturestart', (e) => e.preventDefault());
setInterval(() => { if (performance.now() - sent > 15) sendAim(); }, 1000 / 60); // finger aiming, and a safety net if the sensor pauses
let relay = false; setInterval(() => net?.ping({ t: 'pg', k: performance.now(), l: rtt }), 500); setInterval(async () => { if (playing && net) relay = await net.relayed(); }, 5000);

const flash = (c) => { F.classList.remove('hit', 'bad'); void F.offsetWidth; F.classList.add(c); };
function recv(m) {
  if (m.t === 'pg') { const v = performance.now() - m.k; rtt = rtt ? rtt * 0.8 + v * 0.2 : v; const s = `${Math.round(rtt)} ms${relay ? ' via internet' : ''}`; if ($('lag').textContent !== s) $('lag').textContent = s; $('lag').className = relay || rtt > 90 ? 'slow' : ''; return; }
  if (m.t === 'you') { document.body.style.setProperty('--c', m.c); $('who').textContent = `${av} ${st.dhname}`; $('sc').textContent = m.s.toLocaleString(); }
  if (m.t === 'h') { $('sc').textContent = m.s.toLocaleString(); if (m.p > 0) { flash('hit'); tone(900, 1700, 0.16); buzz(35); } else { flash('bad'); tone(240, 90, 0.35, 'sawtooth', 0.18); buzz([60, 40, 60]); } $('fs').textContent = m.k || ''; }
  if (m.t === 'ph') { $('go').hidden = !m.lobby; $('go').textContent = m.again ? 'Play again' : 'Start game'; $('fs').textContent = m.msg || ''; if (m.s != null) $('sc').textContent = m.s.toLocaleString(); }
  if (m.t === 'full') { playing = false; net.close(); show('join1'); $('err').textContent = 'This game is full (8 players).'; $('joinB').disabled = false; $('joinB').textContent = 'Try again'; }
}
