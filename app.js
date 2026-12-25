import { Scene } from './scene.js?v=7';
import { Track, Sound } from './track.js?v=7';
const $ = id => document.getElementById(id), G = CAR.g, RHO = CAR.rho, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => Math.round(n).toLocaleString('en-GB'), sign = (v, dp = 0) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(dp), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
const PRESETS = { 'Baseline': {}, 'High downforce': { fwMain: 4, fwFlap: 32, rwMain: 8, rwFlap: 28, gurney: true, ride: 34 }, 'Low drag': { fwMain: 1, fwFlap: 12, rwMain: 0, rwFlap: 8, ride: 34 } };
const SLIDERS = [
  ['fwFlap', 'Front flap angle', 6, 40, 1, '°', 'The quickest way to move grip between the front and rear tyres. Teams adjust it at pit stops.'], ['fwMain', 'Front wing angle', 0, 8, 1, '°', ''],
  ['rwFlap', 'Rear flap angle', 4, 44, 1, '°', 'Past a certain angle the air lets go and the wing stalls.'], ['rwMain', 'Rear wing angle', 0, 16, 1, '°', ''],
  ['ride', 'Front ride height', 15, 60, 1, ' mm', 'The gap under the front of the floor at speed. Lower squeezes the air harder, until the gap chokes.'], ['rake', 'Rake', 0, 1.8, 0.1, '°', 'How far the back of the car sits up. A little works the floor harder. All of it moves the pull forward.']];
const SWITCHES = [['gurney', 'Gurney flap', 'A 45 mm lip on the trailing edge of the rear wing.'], ['straight', 'Lock the flaps flat', 'Straight mode, held on all the time. On track the car does this by itself on the long straights.'], ['wake', 'Follow another car', "Drive in the slow, turbulent air behind a rival."], ['roll', 'Moving ground', 'A belt under the car, matched to the air speed. Real tunnels need one, or the floor starves.']];
const MODES = { smoke: 'Smoke', speed: 'Speed', pressure: 'Pressure', swirl: 'Vorticity', change: 'What changed' };
const LEGEND = { speed: ['Still', 'Fast', 'linear-gradient(90deg,#30123b,#4675ed,#1bcfd4,#61fc6c,#fabc3b,#f05b12,#7a0403)'], pressure: ['Low', 'High', 'linear-gradient(90deg,#99d9ff,#1a4dff,#20242a,#ff2914,#ffd973)'], swirl: ['Clockwise', 'Anticlockwise', 'linear-gradient(90deg,#1ae6bf,#20242a,#ff4099)'], change: ['Slower', 'Faster', 'linear-gradient(90deg,#b3e6ff,#1f6bff,#20242a,#ff4d14,#ffe680)'] };
const VIEWS = { car: ['Whole car', { x: 2.5, y: 0.78, w: 6.7, h: 2.0, yaw: 0, pitch: 0.05 }], front: ['Front wing', { x: 0.2, y: 0.26, w: 1.5, h: 0.72, yaw: 0.05, pitch: 0.04 }, 'wing'], floor: ['Floor', { x: 2.7, y: 0.2, w: 3.6, h: 0.9, yaw: 0, pitch: 0.02 }], tail: ['Diffuser', { x: 4.35, y: 0.28, w: 1.9, h: 0.85, yaw: -0.06, pitch: 0.03 }], rear: ['Rear wing', { x: 4.85, y: 0.9, w: 1.4, h: 0.75, yaw: -0.05, pitch: 0.05 }], walk: ['Walk round', { x: 2.45, y: 0.45, w: 5.4, h: 2.1, yaw: -0.68, pitch: 0.24 }] };
const PAINTS = ['#c8102e', '#f5c400', '#0b5fd8', '#0f8a5f', '#e8eaec', '#23272c'];
const CARDS = [
  ['How a wing pulls down', 'The wing is curved on its underside, so the air there has further to turn and speeds up. Faster air has lower pressure. The higher pressure on top wins, and pushes the wing towards the road. In Pressure view, look for blue underneath and red on top.', 'Show the pressure', 'pressure'],
  ['Stall', "Steepen a flap and the air has to turn more sharply. Eventually it can't follow, and tears away into slow, swirling air. Downforce stops rising while drag keeps climbing. Nobody tells the simulation when to do this: it happens when the air gives up.", 'Stall the rear wing', 'stall'],
  ['Ride height', "Air squeezed under the floor speeds up and its pressure drops, which sucks the car down. A smaller gap squeezes harder. But the air next to the floor and the road is slowed by friction, and when those slow layers meet, the gap chokes. That's why there is a best ride height, and why losing it costs so much.", 'Look under the floor', 'floor'],
  ['Rake', 'Lifting the rear turns the whole floor into a gently widening tunnel. The throat at the front has to run faster to feed it, so the floor pulls harder, and further forward. Go too far and the air cannot keep up, so the gain fades while the balance keeps moving to the front.', 'Add some rake', 'rake'],
  ['Balance', 'The front tyres carry 46% of the weight, so they should carry about 46% of the downforce. More than that and the rear lets go first in a fast corner: oversteer. Less, and the car runs wide: understeer. A balanced car with less downforce often beats an unbalanced one with more.', 'Unbalance the car', 'balance'],
  ['The rear wing helps the floor', 'The rear wing pulls air up behind the car. That draws more air through the diffuser, so the floor works harder too. Flatten the rear wing and watch the floor lose downforce as well, though nothing under the car has moved.', 'Flatten the rear wing', 'couple'],
  ['Dirty air', 'Behind another car the air is slow and turbulent, so every surface has less to work with. The car loses grip just when it needs it most. Drag falls too, which is the slipstream.', 'Follow another car', 'wake'],
];
const ABOUT = { gp: 'Mostly medium and fast corners with one long straight. Downforce and balance decide the lap.', speed: 'Long straights joined by slow corners, with no straight mode zones. Every bit of drag costs time.' };
const SKIES = { dry: '', rain: 'Wet tyres have about 30% less grip.', wind: 'A 50 km/h headwind on the main straight.' };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };

const phone = matchMedia('(max-width: 960px)').matches || matchMedia('(pointer: coarse)').matches;
const st = { p: { ...CarGeo.DEFAULTS }, wake: false, roll: true, mode: 'smoke', view: 'car', cut: false, wand: false, arrows: true, run: true, speed: 250, res: 64, circuit: store.get('f1tunnel-circuit', 'gp') === 'speed' ? 'speed' : 'gp', wx: 'dry', short: store.get('f1tunnel-short', false) === true, rival: null, pick: null, logged: false, car: { paint: PAINTS[0], num: '7', name: 'Air Lab', ...store.get('f1tunnel-car', {}) } };
// saved things are checked before use, so a damaged save can never stop the app from starting
const num = v => typeof v === 'number' && isFinite(v), goodSetup = p => !!p && typeof p === 'object' && SLIDERS.every(([k, , a, b]) => num(p[k]) && p[k] >= a && p[k] <= b);
const goodRun = q => !!q && CIRCUITS[q.c] && [q.id, q.t, q.co, q.st, q.res].every(num) && !!q.m && ['ClA', 'CdA', 'CdS', 'front', 'top', 'f', 'floor', 'r'].every(k => num(q.m[k])) && goodSetup(q.m.p);
const tidy = p => ({ ...CarGeo.DEFAULTS, ...Object.fromEntries(SLIDERS.map(([k]) => [k, p[k]])), straight: p.straight === true, gurney: p.gurney === true });
let runs = store.get('f1tunnel-runs', []); runs = (Array.isArray(runs) ? runs : []).filter(goodRun).map(q => ({ ...q, w: WEATHER[q.w] ? q.w : 'dry', m: { ...q.m, p: tidy(q.m.p) } }));
if (typeof st.car.paint !== 'string' || !/^#[0-9a-f]{6}$/i.test(st.car.paint)) st.car.paint = PAINTS[0]; for (const [k, d, n] of [['num', '7', 2], ['name', 'Air Lab', 12]]) st.car[k] = typeof st.car[k] === 'string' ? st.car[k].slice(0, n) : d;
{ const p = store.get('f1tunnel-setup-2', null); if (goodSetup(p)) st.p = tidy(p); }
let scene, air, smoke, open = 0, dirty = true, lastShape = 0, cap = 9, slowFrames = 0, last = 0, acc, result = null, rate = 2.2, busy = [], track, sound = new Sound(), waiting = null, held = false, loading = false, sharp = 1, pace = [], paced = 0, say = { t: '', at: 0 }, stay = false, seen = true, base = null, shown = 0;

function fail(t) { $('fail').hidden = false; $('fail').innerHTML = ''; const p = document.createElement('p'); p.textContent = t; $('fail').append(p); $('slow').textContent = ''; }
const unpack = q => { const s = atob(q.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const v = new Uint16Array(u.buffer), n = q.nx * q.ny, d = new Float32Array(4 * n); for (let i = 0; i < n; i++) { d[4 * i] = (v[i] / 65535 - 0.5) * 0.6; d[4 * i + 1] = (v[n + i] / 65535 - 0.5) * 0.6; d[4 * i + 2] = (v[2 * n + i] / 65535 - 0.5) * 0.4; } return { nx: q.nx, ny: q.ny, data: d }; };
const startField = { centre: unpack(START.centre), wing: unpack(START.wing) };

/* ---------- forces ---------- */
const WARM = 9, HOLD = 6;   // metres of air to let a change settle, then to average over
function clearAverages(warm) { acc = { dist: 0, warm, w: 0, f: 0, fl: 0, r: 0, fd: 0, fld: 0, rd: 0, fx: 0, flx: 0, along: { 1: new Float32Array(AIR.bins), 3: new Float32Array(AIR.bins), 4: new Float32Array(AIR.bins) }, part: { w: 0, v: 0 }, parts: [] }; }
function addForces(list) {
  for (const s of list) {
    const d = s.steps * AIR.U / air.res; acc.dist += d; if (acc.dist < acc.warm) continue; const k = acc.w + d > 10 ? (10 - d) / acc.w : 1; acc.w = acc.w * k + d;   // a plain average over the last 10 metres of air
    for (const [n, v] of [['f', s.down[1]], ['fl', s.down[3]], ['r', s.down[4]], ['fd', s.drag[1]], ['fld', s.drag[3]], ['rd', s.drag[4]], ['fx', s.mom[1]], ['flx', s.mom[3]]]) acc[n] = acc[n] * k + v * d;
    for (const c of [1, 3, 4]) { const a = acc.along[c], b = s.along[c]; for (let i = 0; i < AIR.bins; i++) a[i] = a[i] * k + b[i] * d; }
    const B = BASE[air.res], q = acc.part; q.w += d; q.v += d * (AERO.f * s.down[1] / B.f + AERO.fl * s.down[3] / B.fl + AERO.r * s.down[4] / B.r); if (q.w > 1.6) { acc.parts.push(q.v / q.w); if (acc.parts.length > 6) acc.parts.shift(); acc.part = { w: 0, v: 0 }; }
  }
}
const progress = () => clamp(acc.dist / (acc.warm + HOLD), 0, 1);
/* Turns the measured slices into a whole car. AERO holds what the default car should make; every setup is scaled in plain proportion from it. */
function measure() {
  if (acc.w < 0.6) return null;
  const B = BASE[air.res], v = k => acc[k] / acc.w, f = AERO.f * v('f') / B.f, floor = AERO.fl * v('fl') / B.fl, r = AERO.r * v('r') / B.r, lift = (a, b) => a * a / 15 + b * b / 9;
  const ClA = f + floor + r, under = AERO.fld * v('fld') / B.fld, CdA = AERO.body + under + AERO.fd * v('fd') / B.fd + AERO.rd * v('rd') / B.rd + lift(f, r), CdS = st.p.straight ? CdA : AERO.body + under + AERO.flatDrag + lift(AERO.flatF, AERO.flatR);
  const lever = x => (CarGeo.AXLE.rear - x) / (CarGeo.AXLE.rear - CarGeo.AXLE.front), P = acc.parts, mean = P.reduce((a, b) => a + b, 0) / (P.length || 1), err = P.length > 2 ? Math.sqrt(P.reduce((a, b) => a + (b - mean) ** 2, 0) / (P.length - 1) / P.length) : 0.05;
  return { f, floor, r, ClA, CdA, CdS, err, p: { ...st.p }, front: clamp((f * lever(v('fx') / v('f')) + floor * lever(v('flx') / v('fl')) + r * lever(4.86)) / Math.max(0.1, ClA), 0, 1), top: topSpeed(CdS) };
}
const alongNow = () => { const B = BASE[air.res], k = { 1: AERO.f / B.f, 3: AERO.fl / B.fl, 4: AERO.r / B.r }; return Object.fromEntries([1, 3, 4].map(c => [c, Array.from(acc.along[c], v => v / acc.w * k[c])])); };
const kg = a => 0.5 * RHO * (st.speed / 3.6) ** 2 * a / G, clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, lapOf = (m, c = st.circuit) => lapProfile(m, TRACKS[c], st.wx).time;

function readout() {
  const p = progress(), done = p >= 1, m = result = measure(); if (waiting && done && m && !track.on) launch(waiting);
  $('settle').classList.toggle('done', done && st.run); $('settleText').textContent = !st.run ? 'Paused' : done ? 'Settled' : acc.dist < acc.warm ? 'Air settling' : 'Averaging'; $('settleBar').style.width = p * 100 + '%'; $('stats').classList.toggle('dim', !done);
  const real = st.speed / 3.6; if (!loading) $('go').textContent = waiting ? 'Measuring' : 'Get on track'; $('slow').textContent = waiting ? 'The car goes out as soon as the air settles' : st.run ? `Slow motion: ${Math.max(1, Math.round(real / Math.max(0.05, rate)))} times slower than ${st.speed} km/h` : 'Paused';
  const clean = st.roll && !st.wake, lap = m && clean ? lapOf(m) : null, rows = [
    ['Downforce', m && fmt(kg(m.ClA)), 'kg', m ? `give or take ${Math.max(1, Math.round(kg(m.err * 2)))} kg` : ''], ['Drag', m && fmt(kg(m.CdA)), 'kg', m ? `CdA ${m.CdA.toFixed(3)} m²` : ''],
    ['Balance', m && (m.front * 100).toFixed(1), '% front', m ? m.front > CAR.front + 0.012 ? 'oversteer in fast corners' : m.front < CAR.front - 0.012 ? 'understeer in fast corners' : 'matches the weight, 46%' : ''], ['Efficiency', m && (m.ClA / m.CdA).toFixed(2), '', 'downforce ÷ drag'],
    ['Top speed', m && fmt(m.top), 'km/h', 'flaps flat, long straight'], ['Lap simulation', lap && clock(lap), '', clean ? CIRCUITS[st.circuit].name + (st.wx === 'dry' ? '' : ', ' + WEATHER[st.wx].name.toLowerCase()) : 'needs clean air and moving ground']];
  $('stats').innerHTML = rows.map(([k, v, u, d]) => `<div><dt>${k}</dt><dd class="v">${v || '–'}<small>${v ? u : ''}</small></dd><dd class="d">${d}</dd></div>`).join('');
  if (!m) { labels(null); compare(null); return; }
  const parts = [['Front wing', m.f], ['Floor', m.floor], ['Rear wing', m.r]], tot = parts.reduce((a, q) => a + Math.max(0, q[1]), 0.01);
  $('bars').innerHTML = parts.map(([n, v]) => `<div><span>${n}</span><i><b style="width:${clamp(v / tot, 0, 1) * 100}%"></b></i><span>${fmt(kg(v))} kg</span></div>`).join('');
  labels(m); compare(m, done);
}
/* ---------- before and after ---------- */
const names = Object.fromEntries([...SLIDERS.map(([k, n]) => [k, n]), ...SWITCHES.map(([k, n]) => [k, n])]), unit = Object.fromEntries(SLIDERS.map(([k, , , , , u]) => [k, u]));
const state = () => ({ ...st.p, wake: st.wake, roll: st.roll }), differences = (a, b) => Object.keys(names).filter(k => a[k] !== b[k]).map(k => typeof b[k] === 'boolean' ? `${names[k]} ${b[k] ? 'on' : 'off'}` : `${names[k]} ${a[k]}${unit[k]} → ${b[k]}${unit[k]}`);
function keepBase(pinned) { const m = measure(); if (!m || progress() < 1) return false; air.keep(); base = { s: state(), m, along: alongNow(), pinned }; return true; }
function compare(m, done) {
  const box = $('compare'); if (!base) { box.classList.add('none'); return; } box.classList.remove('none');
  const d = differences(base.s, state()); $('changeList').textContent = d.length ? d.join(', ') : base.pinned ? 'Nothing changed from the baseline yet.' : 'Back where you started.'; press($('pin'), !!base.pinned); $('pin').textContent = base.pinned ? 'Baseline kept' : 'Keep as baseline';
  box.classList.toggle('dim', !done); const b = base.m, noise = m ? 2 * Math.hypot(m.err, b.err) : 0, clean = st.roll && !st.wake && base.s.roll && !base.s.wake;
  const row = (n, now, was, u, good, dp, tol) => { const q = now - was, small = Math.abs(q) < tol; return `<div><span>${n}</span><b class="${small && dp === 0 ? 'nil' : small || !good ? '' : q > 0 === good > 0 ? 'up' : 'down'}">${small && dp === 0 ? 'no real change' : sign(q, dp) + u}</b></div>`; };
  $('deltas').innerHTML = !m ? '' : row('Front wing', kg(m.f), kg(b.f), ' kg', 1, 0, kg(noise * 0.4)) + row('Floor', kg(m.floor), kg(b.floor), ' kg', 1, 0, kg(noise)) + row('Rear wing', kg(m.r), kg(b.r), ' kg', 1, 0, kg(noise * 0.6)) + row('Downforce', kg(m.ClA), kg(b.ClA), ' kg', 1, 0, kg(noise)) + row('Drag', kg(m.CdA), kg(b.CdA), ' kg', -1, 0, 1) + row('Balance', m.front * 100, b.front * 100, '% front', 0, 1, 0)
    + (clean ? Object.keys(CIRCUITS).map(c => row(CIRCUITS[c].name, lapOf(m, c), lapOf(b, c), ' s', -1, 2, 0.02)).join('') : '');
  if (performance.now() - shown > 600) { shown = performance.now(); drawAlong(); }
}
// downforce along the length of the car: now (solid) against before (dashed)
function chart(id, h) { const c = $(id), r = c.clientWidth, k = Math.min(2, devicePixelRatio || 1); if (!r) return null; if (c.width !== Math.round(r * k)) { c.width = Math.round(r * k); c.height = Math.round(h * k); } const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, r, h); g.font = '600 12px Barlow, sans-serif'; return [g, r, h]; }
function drawAlong() {
  const q = chart('along', 178); if (!q || acc.w < 0.6) return; const [g, w, h] = q, now = alongNow(), x0 = -0.5, x1 = 5.5, X = x => (x - x0) / (x1 - x0) * w, sm = a => a.map((v, i) => { let s = 0, n = 0; for (let j = -2; j <= 2; j++) if (a[i + j] !== undefined) { const k = 3 - Math.abs(j); s += a[i + j] * k; n += k; } return s / n; });
  const cv = L => sm(L[1].map((v, i) => v + L[3][i] + L[4][i])), a = cv(now), b = base ? cv(base.along) : null, top = Math.max(0.8, ...a, ...(b || [])) * 1.08, low = Math.min(0, ...a, ...(b || [])), floorY = h - 46, Y = v => floorY - (v - low) / (top - low) * (floorY - 8);
  g.fillStyle = '#5b636b'; g.beginPath(); for (const [x, y] of CarGeo.body(st.p)) g.lineTo(X(x), h - 2 - y * w / 6); g.fill(); for (const p of CarGeo.wings(st.p, st.p.straight ? 1 : 0)) { g.beginPath(); for (const [x, y] of p.poly) g.lineTo(X(x), h - 2 - y * w / 6); g.fill(); } g.fillStyle = '#33383e'; for (const x of [CarGeo.AXLE.front, CarGeo.AXLE.rear]) { g.beginPath(); g.arc(X(x), h - 2 - CarGeo.AXLE.r * w / 6, CarGeo.AXLE.r * w / 6, 0, 7); g.fill(); }
  g.strokeStyle = '#4a5158'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); const line = (a, col, dash, wd) => { g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash); g.beginPath(); a.forEach((v, i) => g.lineTo(X(AIR.bin0 + (i + 0.5) * AIR.binW), Y(v))); g.stroke(); g.setLineDash([]); };
  if (b) { g.beginPath(); a.forEach((v, i) => g.lineTo(X(AIR.bin0 + (i + 0.5) * AIR.binW), Y(v))); for (let i = b.length - 1; i >= 0; i--) g.lineTo(X(AIR.bin0 + (i + 0.5) * AIR.binW), Y(b[i])); g.fillStyle = 'rgba(127,212,255,.16)'; g.fill(); line(b, '#9aa3ab', [5, 4], 1.6); } line(a, '#7fd4ff', [], 2.4);
}
function labels(m) {
  if (track?.on) return;
  const T = $('tags'); if (!m || !st.arrows) { T.innerHTML = ''; for (const k of [1, 3, 4, 'drag']) scene.setArrow(k, 0, 0, 0); T.data = null; return; }
  const L = v => clamp(v * 0.42, -0.6, 0.75), at = (v, b) => v > 0 ? b + clamp(v * 0.42, 0, 0.75) + 0.12 : b, list = VIEWS[st.view][2] === 'wing' ? [[1, -0.02, 0.3, m.f]] : [[3, 2.35, 0.32, m.floor], [4, 4.84, 0.98, m.r]];
  for (const k of [1, 3, 4, 'drag']) scene.setArrow(k, 0, 0, 0); for (const [k, x, b, v] of list) scene.setArrow(k, x, at(v, b), L(v)); if (VIEWS[st.view][2] !== 'wing') scene.setArrow('drag', 5.35, 0.62, clamp(m.CdA * 0.75, 0, 1.2), 'x');
  T.data = [...list.map(([, x, b, v]) => [x, at(v, b) + 0.02, fmt(kg(v)) + ' kg']), ...(VIEWS[st.view][2] === 'wing' ? [] : [[5.9, 0.64, 'drag ' + fmt(kg(m.CdA)) + ' kg']])]; T.innerHTML = T.data.map(q => `<span>${q[2]}</span>`).join(''); placeTags();
}
function placeTags() { const T = $('tags'); if (!T.data) return; [...T.children].forEach((e, i) => { const [x, y] = scene.project(T.data[i][0], T.data[i][1]); e.style.left = x + 'px'; e.style.top = y - 24 + 'px'; e.style.visibility = x < 24 || x > scene.w - 24 || y < 60 || y > scene.h - (phone ? 150 : 80) ? 'hidden' : 'visible'; }); }

/* ---------- controls ---------- */
const press = (q, v) => q.setAttribute('aria-pressed', String(v)), show = (k, v) => (k === 'rake' ? v.toFixed(1) : v) + unit[k];
function sync() {
  for (const [k] of SLIDERS) { $(k).value = st.p[k]; $(k + 'O').textContent = show(k, st.p[k]); }
  for (const [k] of SWITCHES) $(k).setAttribute('aria-checked', String(k in st.p ? st.p[k] : st[k]));
  for (const b of $('modes').children) { press(b, b.dataset.k === st.mode); if (b.dataset.k === 'change') b.disabled = !air.hasRef; } for (const b of $('views').children) press(b, b.dataset.k === st.view); for (const b of $('presets').children) press(b, same(st.p, { ...CarGeo.DEFAULTS, ...PRESETS[b.dataset.k] }));
  press($('cut'), st.cut); press($('wand'), st.wand); press($('arrows'), st.arrows); press($('play'), !st.run); $('play').textContent = st.run ? 'Pause' : 'Play';
  for (const id of ['modes', 'views']) { const r = $(id), b = r.querySelector('[aria-pressed=true]'); if (b) r.scrollLeft = clamp(r.scrollLeft, b.offsetLeft + b.offsetWidth - r.clientWidth + 24, Math.max(0, b.offsetLeft - 24)); }
  const l = LEGEND[st.mode]; $('legend').hidden = !l; if (l) { $('lo').textContent = l[0]; $('hi').textContent = l[1]; $('ramp').style.background = l[2]; }
  $('tunnel').classList.toggle('wand', st.wand); $('res').value = st.res; drawBoard();
}
/* ---------- laps and telemetry ---------- */
const round = t => Math.round(t * 100) / 100, same = (a, b) => [...SLIDERS.map(q => q[0]), 'straight', 'gurney'].every(k => a[k] === b[k]);
const board = (c = st.circuit) => runs.filter(q => q.c === c && q.w === st.wx && q.res === st.res).sort((a, b) => a.t - b.t);   // each detail level keeps its own laps
const rival = () => { const L = board(); return L.find(q => q.id === st.rival) || L[0] || null; };
const describe = p => { const d = differences({ ...CarGeo.DEFAULTS }, { ...CarGeo.DEFAULTS, ...p }); return d.length ? d.map(q => q.replace(/ \S+( mm)? → /, ' ')).join(', ') : 'Baseline setup'; };
function drawBoard() {
  const L = board(), v = rival(); for (const b of $('which').children) press(b, b.dataset.k === st.circuit); for (const b of $('sky').children) press(b, b.dataset.k === st.wx); $('about').textContent = ABOUT[st.circuit] + (SKIES[st.wx] ? ' ' + SKIES[st.wx] : '');
  $('board').innerHTML = L.map((q, i) => `<li${same(q.m.p, st.p) ? ' class="now"' : ''}><b>${i + 1}</b><div><strong>${clock(q.t)}</strong><span>${i ? '+' + (q.t - L[0].t).toFixed(2) : 'Best'}</span><small>${describe(q.m.p)}</small></div><button data-use="${q.id}">Load</button><button data-race="${q.id}" aria-pressed="${q === v}">Compare</button></li>`).join('');
  $('boardNote').textContent = L.length > 1 ? 'Compare picks the lap that others are measured against. It also drives round as the blue ghost.' : L.length ? '' : 'No laps yet.'; $('clear').hidden = !L.length; $('clear').textContent = 'Clear these laps'; telemetry();
}
// corners of a circuit, in driving order
const corners = {}; for (const k in TRACKS) { const P = TRACKS[k].pts, n = P.length, L = corners[k] = []; for (let i = 0; i < n; i++) if (P[i].k && P[i].k !== P[(i + n - 1) % n].k) { let j = i; while (P[(j + 1) % n].k === P[i].k) j++; L.push([i, j]); } }
let tele = null;
function telemetry() {
  const L = board(), chosen = rival(), pick = L.find(q => q.id === st.pick) || L.find(q => q !== chosen), run = L.length > 1 ? pick : null, ref = run && run === chosen ? L.find(q => q !== run) : chosen; $('tele').hidden = !L.length; if (!L.length) { tele = null; return; }
  const T = TRACKS[st.circuit], A = lapProfile((run || ref).m, T, st.wx), B = run ? lapProfile(ref.m, T, st.wx) : null; tele = { T, A, B, run, ref, at: tele?.at ?? null };
  $('teleWho').innerHTML = run ? `<b class="a">${clock(run.t)}</b> ${describe(run.m.p)}<br><b class="b">${clock(ref.t)}</b> ${describe(ref.m.p)}` : `<b class="a">${clock(ref.t)}</b> ${describe(ref.m.p)}. Run another setup to compare them corner by corner.`;
  $('corners').innerHTML = '<tr><th>Corner</th><th>Radius</th><th>Apex speed</th>' + (B ? '<th>Change</th><th>Time so far</th>' : '') + '</tr>' + corners[st.circuit].map(([i, j], c) => { const n = A.v.length, low = P => { let v = 1e9; for (let q = i; q <= j; q++) v = Math.min(v, P.v[q % n]); return v * 3.6; }, a = low(A), b = B && low(B), e = Math.min(j, n - 1), gap = B && A.t[e] - B.t[e]; return `<tr><td>${c + 1}</td><td>${Math.round(1 / Math.abs(T.pts[i].k))} m</td><td>${Math.round(a)} km/h</td>${B ? `<td class="${a - b > 0.15 ? 'up' : a - b < -0.15 ? 'down' : ''}">${sign(a - b, 1)}</td><td class="${gap < -0.005 ? 'up' : gap > 0.005 ? 'down' : ''}">${sign(gap, 2)} s</td>` : ''}</tr>`; }).join('');
  drawTele();
}
function drawTele() {
  if (!tele) return; const q = chart('trace', 250); if (!q) return; const [g, w, h] = q, { T, A, B, at } = tele, n = A.v.length, X = i => i / n * w, sp = B ? 168 : 226, Y = v => sp - (v * 3.6 - 50) / 320 * (sp - 18);
  g.fillStyle = 'rgba(255,255,255,.05)'; corners[st.circuit].forEach(([i, j], c) => { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(X(i), 14, Math.max(2, X(j - i)), h - 14); g.fillStyle = '#8f989f'; g.textAlign = 'center'; if (w > 520 || c % 2 === 0) g.fillText(c + 1, X((i + j) / 2), 10); });
  g.textAlign = 'left'; for (const v of [100, 200, 300]) { g.strokeStyle = '#363c42'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(v / 3.6)); g.lineTo(w, Y(v / 3.6)); g.stroke(); g.fillStyle = '#8f989f'; g.fillText(v, 2, Y(v / 3.6) - 3); }
  const line = (f, col, wd) => { g.strokeStyle = col; g.lineWidth = wd; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < n; i += 2) g.lineTo(X(i), f(i)); g.stroke(); }; if (B) line(i => Y(B.v[i]), '#7fd4ff', 1.6); line(i => Y(A.v[i]), '#ffb648', 2);
  let D = null; if (B) { D = i => A.t[i] - B.t[i]; let m = 0.1; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(D(i))); const mid = 212, Z = v => mid + v / m * 30; g.strokeStyle = '#4a5158'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke(); line(i => Z(D(i)), '#f1f2f0', 2); g.fillStyle = '#8f989f'; g.fillText('ahead ' + m.toFixed(2) + ' s', 2, 182); g.fillText('behind', 2, 248); }
  if (at !== null) { const i = clamp(Math.round(at * n), 0, n - 1); g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(i), 14); g.lineTo(X(i), h); g.stroke(); const c = corners[st.circuit].findIndex(([a, b]) => i >= a && i <= b); $('teleAt').textContent = `${(i * T.ds / 1000).toFixed(2)} km${c >= 0 ? `, corner ${c + 1}` : ''}: ${Math.round(A.v[i] * 3.6)} km/h${B ? ` against ${Math.round(B.v[i] * 3.6)}, ${Math.abs(D(i)).toFixed(2)} s ${D(i) <= 0 ? 'ahead' : 'behind'}` : ''}`; } else $('teleAt').textContent = 'Touch the trace to read off a point on the lap.';
}
function lapDone() {
  st.logged = true; const { prof, m } = track.me, L = board(), best = L[0], old = L.find(q => same(q.m.p, m.p)), foe = track.rivalRun, run = old || { id: Math.max(0, ...runs.map(q => q.id)) + 1, c: st.circuit, w: st.wx, res: st.res, m, t: round(prof.time), co: round(prof.corners), st: round(round(prof.time) - round(prof.corners)) };
  if (!old) { runs.push(run); const all = board(); if (all.length > 12) { const drop = all[12] === run ? all[11] : all[12]; runs = runs.filter(q => q !== drop); } store.set('f1tunnel-runs', runs); } st.pick = run.id;
  const by = best ? run.t - best.t : 0; $('fTime').textContent = clock(run.t); $('fGap').className = !best || old ? '' : by < 0 ? 'up' : 'down'; $('fGap').textContent = !best ? 'First lap on the board' : old ? 'Same setup, same time' : Math.abs(by) < 0.005 ? 'Level with your best' : by < 0 ? `Quickest yet, by ${(-by).toFixed(2)} s` : `${by.toFixed(2)} s off your best`;
  const vs = foe && foe !== run ? [['Corners', run.co - foe.co], ['Straights', run.st - foe.st]] : null; $('fSplit').innerHTML = vs ? vs.map(([n, d]) => `<div>${n}<b class="${d < -0.005 ? 'up' : d > 0.005 ? 'down' : ''}">${sign(d, 2)} s</b></div>`).join('') : `<div>Corners<b>${run.co.toFixed(2)} s</b></div><div>Straights<b>${run.st.toFixed(2)} s</b></div>`;
  $('fTip').textContent = advice(m, vs); $('finish').hidden = false; $('hSay').textContent = ''; drawBoard();
}
function advice(m, vs) {
  if (m.p.straight) return 'The flaps were locked flat, so the car had very little grip in the corners.';
  if (m.front < CAR.front - 0.02) return `Understeer: only ${(m.front * 100).toFixed(1)}% of the downforce is on the front tyres, and they gave up first. More front flap, more rake or less rear wing will help.`;
  if (m.front > CAR.front + 0.02) return `Oversteer: ${(m.front * 100).toFixed(1)}% of the downforce is on the front tyres, so the rear gave up first. Less front flap, less rake or more rear wing will help.`;
  if (!vs) return 'The car is balanced. Change one thing at a time from here, so you know what did what.';
  const [c, s] = vs.map(q => q[1]); if (c < 0 && s > 0) return `Quicker through the corners, slower down the straights. ${c + s < 0 ? 'Worth it here.' : 'Not worth it here.'}`; if (c > 0 && s < 0) return `Quicker down the straights, slower through the corners. ${c + s < 0 ? 'Worth it here.' : 'Not worth it here.'}`;
  return c + s < 0 ? 'Quicker everywhere.' : 'Slower everywhere.';
}
function choose(k) { st.circuit = k; store.set('f1tunnel-circuit', k); st.rival = st.pick = null; if (tele) tele.at = null; drawBoard(); readout(); }
function setSky(w) { st.wx = w; st.rival = st.pick = null; drawBoard(); readout(); }
/* ---------- on track ---------- */
const CAMS = { tv: 'TV', chase: 'Chase', board: 'On board', heli: 'Helicopter' };
function getOnTrack(k) {
  if (!st.run) { st.run = true; sync(); }
  if (st.wake || !st.roll) { st.wake = false; st.roll = true; air.wake = 0; air.roll = 1; changed(); }   // lap times need clean air and a moving road
  waiting = k; if (progress() >= 1 && result) launch(k); else { readout(); if (scrollY > 4) scrollTo({ top: 0, behavior: calm() }); }
}
function launch(k) {
  if (loading) return; waiting = null; stay = false; let m = measure(); if (!m) return; if (st.circuit !== k) choose(k); const old = board().find(q => same(q.m.p, st.p)), foe = rival(); if (old) m = old.m; else { m = { ...m }; for (const q in m) if (typeof m[q] === 'number') m[q] = +m[q].toFixed(4); }   // the same setup always gets the same car
  st.logged = true; $('finish').hidden = true; $('go').textContent = 'Loading the circuit'; labels(null); const other = foe && foe !== old ? foe : null;
  requestAnimationFrame(() => setTimeout(async () => {   // let the button text show before the heavy lifting
    if (loading) return; loading = true; try { await track.start(k, m, other ? other.m : null, { sky: st.wx, short: st.short }); track.rivalRun = other; } catch (e) { console.error(e); loading = false; $('go').textContent = 'Try again'; $('slow').textContent = 'The circuit did not load. Check the connection.'; waiting = null; return; } loading = false; held = false; st.logged = false;
    if (stay || !same(st.p, m.p)) { const again = !stay; stay = false; leaveTrack(true); if (again) waiting = k; readout(); return; }   // Back was pressed, or the setup changed, while the circuit was loading
    say = { t: '', at: 0 }; if (sound.on) sound.set(track.info(), true);
    for (const [id, h] of [['hud', 0], ['trackBar', 0], ['tunnelBar', 1], ['go', 1], ['tags', 1], ['legend', 1]]) $(id).hidden = !!h; $('stage').classList.add('racing'); fit(); drawMap(true); trackSync(); scrollTo({ top: 0, behavior: calm() });
  }, 30));
}
function leaveTrack(force) {
  if (loading) stay = true; if (!track.on && !force) return; track.stop(); sharp = 1; paced = 0; pace = []; scene.film.blurOn = true; sound.hush(); dirty = true; setCut(st.cut); for (const [id, h] of [['hud', 1], ['finish', 1], ['trackBar', 1], ['tunnelBar', 0], ['go', 0], ['tags', 0]]) $(id).hidden = !!h; $('stage').classList.remove('racing'); fit(); sync(); readout();
}
function trackSync() { for (const b of $('cams').children) press(b, b.dataset.k === track.view); press($('noise'), !!sound.on); press($('fast'), track.fast > 1); press($('hold'), held); $('hold').textContent = held ? 'Play' : 'Pause'; $('skip').hidden = $('short').hidden = st.logged; $('short').textContent = st.short ? 'Full lap' : 'Highlights'; $('swap').textContent = st.circuit === 'gp' ? 'Fast circuit' : 'Grand Prix circuit'; }
let mapBase = null;
function drawMap(fresh) {
  const c = $('map'), g = c.getContext('2d'), { road, map: b } = track.W, k = Math.min(276 / b.w, 176 / b.h), X = x => 150 + (x - b.x0 - b.w / 2) * k, Z = z => 100 + (z - b.z0 - b.h / 2) * k;
  if (fresh) { mapBase = document.createElement('canvas'); mapBase.width = 300; mapBase.height = 200; const q = mapBase.getContext('2d'); q.lineJoin = 'round'; for (const [w, s] of [[13, 'rgba(12,15,18,.7)'], [6, '#fff']]) { q.beginPath(); for (let i = 0; i < road.n; i += 2) q.lineTo(X(road.x[i]), Z(road.z[i])); q.closePath(); q.lineWidth = w; q.strokeStyle = s; q.stroke(); } }
  g.clearRect(0, 0, 300, 200); g.drawImage(mapBase, 0, 0); if (st.wx === 'wind') { g.save(); g.translate(262, 172); g.rotate(WEATHER.wind.to); g.strokeStyle = '#bfe3ff'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-26, 0); g.lineTo(26, 0); g.moveTo(12, -12); g.lineTo(26, 0); g.lineTo(12, 12); g.stroke(); g.restore(); }
  const dot = (d, col) => { const p = road.at(d.f); g.beginPath(); g.arc(X(p.x), Z(p.z), 10, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 3; g.strokeStyle = '#15171a'; g.stroke(); }; if (track.other) dot(track.other, '#7fd4ff'); dot(track.me, st.car.paint);
}
function hud(now) {
  const i = track.info(), them = st.rival ? 'comparison' : 'your best'; if (i.n > 0 && !st.logged) { lapDone(); trackSync(); } const W = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  W('hTime', clock(i.time)); W('hLap', i.last ? `Lap ${i.lap}, last ${clock(i.last)}` : `${track.show ? 'Highlights' : 'Lap 1'}, ${CIRCUITS[st.circuit].name}${st.wx === 'dry' ? '' : ', ' + WEATHER[st.wx].name.toLowerCase()}`);
  W('hGap', i.gap === null || !$('finish').hidden ? '' : `${sign(-i.gap, 2)} s to ${them}`); $('hGap').className = i.gap > 0.005 ? 'up' : i.gap < -0.005 ? 'down' : '';
  W('hSpeed', String(Math.round(i.kmh))); W('hGear', String(i.gear)); W('hDown', fmt(i.down)); $('hGas').style.height = i.gas * 100 + '%'; $('hBrake').style.height = i.brake * 100 + '%';
  const j = Math.floor(track.me.f), c = corners[st.circuit].findIndex(([a, b]) => j >= a - 4 && j <= b + 4), t = i.shot ? i.shot : i.brake > 0.1 ? `Braking, ${i.slow.toFixed(1)} g` : c >= 0 ? `Corner ${c + 1}, ${i.turn.toFixed(1)} g${i.limit && i.turn > 2 ? i.limit === 'front' ? ', understeer' : ', oversteer' : ''}` : i.open ? 'Straight mode, flaps flat' : i.gas === 1 ? 'Full throttle' : '';
  if ($('finish').hidden && t !== say.t && (now - say.at > 500 || t === i.shot)) { say = { t, at: now }; W('hSay', t); } drawMap(); if (sound.on) sound.set(i, !held);
}
function changed(warm = WARM) {
  if (track?.on && !loading) { const k = st.circuit; leaveTrack(); waiting = k; }   // a new setup goes back to the tunnel to be measured, then straight out again
  dirty = true; clearAverages(warm); store.set('f1tunnel-setup-2', st.p); sync(); }
// remember the settled car just before a change, to compare the new one against
const before = () => { if (!base?.pinned) keepBase(false); };
function look(k) { st.view = k; const g = { ...VIEWS[k][1] }, slice = VIEWS[k][2] || 'centre'; if (scene.w / scene.h < 1.7 && k === 'car') Object.assign(g, { w: 6.1, yaw: -0.32, pitch: 0.17, y: 0.6, x: 2.3 }); if (scene.h < 480 && scene.w > scene.h) Object.assign(g, { w: g.w * 1.4, h: g.h * 1.3, x: g.x - g.w * 0.13, y: g.y - g.h * 0.3 }); if (scene.slice !== slice) scene.setSlice(slice); section(); Object.assign(scene.goal, g); sync(); labels(result); }
// close-ups and the coloured views cut the car open; otherwise it stays whole
function section() { setCut(!(st.view === 'walk' || st.view === 'car' && st.mode === 'smoke')); }
function setCut(v) { scene.deep = st.view === 'floor' || st.view === 'tail' || st.mode !== 'smoke'; st.cut = v; scene.setCut(v); sync(); }
function toggle(k) { before(); if (k in st.p) st.p[k] = !st.p[k]; else st[k] = !st[k]; air.roll = st.roll ? 1 : 0; air.wake = st.wake ? 0.3 : 0; changed(k === 'wake' || k === 'roll' ? 9 : WARM); }
function setTo(p) { before(); st.p = { ...st.p, ...p }; changed(); }
function paint() {
  const c = st.car.paint, [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), dark = r * 0.3 + g * 0.59 + b * 0.11 < 60; document.documentElement.style.setProperty('--paint', dark ? '#cfd4d8' : c); document.documentElement.style.setProperty('--on', dark || r * 0.3 + g * 0.59 + b * 0.11 > 125 ? '#15171a' : '#fff');
  scene.livery(c, st.car.num || '7', st.car.name || ''); for (const e of $('paint').children) press(e, e.dataset.k === c); store.set('f1tunnel-car', st.car);
}
function controls() {
  const btns = (o, id) => $(id).innerHTML = Object.entries(o).map(([k, v]) => `<button data-k="${k}">${Array.isArray(v) ? v[0] : v}</button>`).join('');
  btns(MODES, 'modes'); btns(VIEWS, 'views'); $('presets').innerHTML = Object.keys(PRESETS).map(k => `<button data-k="${k}">${k}</button>`).join('');
  $('sliders').innerHTML = SLIDERS.map(([k, n, a, b, s, , h]) => `<div class="sl"><label for="${k}">${n}</label><output id="${k}O"></output><button data-d="-1" data-s="${k}" aria-label="${n} down">−</button><input type="range" id="${k}" min="${a}" max="${b}" step="${s}"><button data-d="1" data-s="${k}" aria-label="${n} up">+</button>${h ? `<small>${h}</small>` : ''}</div>`).join('');
  $('switches').innerHTML = SWITCHES.map(([k, n, h]) => `<button role="switch" id="${k}"><i></i><span><b>${n}</b><small>${h}</small></span></button>`).join('');
  $('paint').innerHTML = PAINTS.map((c, i) => `<button data-k="${c}" style="background:${c}" aria-label="${['Red', 'Yellow', 'Blue', 'Green', 'White', 'Black'][i]}"></button>`).join('');
  $('cards').innerHTML = CARDS.map(([t, p, b, k]) => `<article><h3>${t}</h3><p>${p}</p><button data-k="${k}">${b}</button></article>`).join('');
  const on = (id, f) => $(id).addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b && !b.disabled) f(b.dataset.k); }), names = o => Object.fromEntries(Object.entries(o).map(([k, c]) => [k, c.name]));
  on('modes', k => { st.mode = k; section(); }); on('views', look); on('presets', k => { before(); st.p = { ...CarGeo.DEFAULTS, ...PRESETS[k] }; changed(); }); on('paint', k => { st.car.paint = k; paint(); });
  for (const [k] of SLIDERS) $(k).addEventListener('input', e => { before(); st.p[k] = +e.target.value; changed(); }); $('sliders').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; const [k, , lo, hi, s] = SLIDERS.find(q => q[0] === b.dataset.s), v = clamp(+(st.p[k] + b.dataset.d * s).toFixed(2), lo, hi); if (v !== st.p[k]) setTo({ [k]: v }); }); for (const [k] of SWITCHES) $(k).addEventListener('click', () => toggle(k));
  for (const [id, k] of [['num', 'num'], ['nam', 'name']]) { $(id).value = st.car[k]; $(id).addEventListener('input', e => { st.car[k] = e.target.value; paint(); }); }
  $('cut').onclick = () => setCut(!st.cut); $('wand').onclick = () => { st.wand = !st.wand; smoke.wand = null; sync(); }; $('arrows').onclick = () => { st.arrows = !st.arrows; sync(); labels(result); }; $('play').onclick = () => { st.run = !st.run; sync(); readout(); };
  $('restart').onclick = () => { air.reset(); clearAverages(9); }; $('speed').oninput = e => { st.speed = +e.target.value; $('speedOut').textContent = st.speed + ' km/h'; readout(); };
  $('pin').onclick = () => { if (base?.pinned) base.pinned = false; else if (!keepBase(true)) return; sync(); readout(); }; $('undo').onclick = () => { if (!base) return; const { wake, roll, ...p } = base.s; st.wake = wake; st.roll = roll; air.roll = roll ? 1 : 0; air.wake = wake ? 0.3 : 0; st.p = { ...p }; changed(); }; $('seeIt').onclick = () => { st.mode = 'change'; section(); if (innerWidth <= 960) scrollTo({ top: Math.max(0, document.querySelector('.compare').offsetTop - innerHeight * 0.55), behavior: calm() }); };
  btns(names(CIRCUITS), 'which'); on('which', k => track.on ? launch(k) : choose(k)); btns(names(WEATHER), 'sky'); on('sky', k => { setSky(k); if (track.on) launch(st.circuit); }); $('runLap').onclick = () => track.on ? launch(st.circuit) : getOnTrack(st.circuit);
  $('board').addEventListener('click', e => { const b = e.target.closest('button'), q = b && runs.find(q => q.id === +(b.dataset.use || b.dataset.race)); if (!q) return; if (b.dataset.use) { setTo(q.m.p); return; } if (st.pick === q.id) st.pick = null; st.rival = q === board()[0] ? null : q.id; drawBoard(); if (track.on) launch(st.circuit); });
  $('clear').onclick = () => { if ($('clear').textContent[0] === 'C') { $('clear').textContent = 'Tap again to clear'; return; } const L = board(); runs = runs.filter(q => !L.includes(q)); st.rival = st.pick = null; store.set('f1tunnel-runs', runs); drawBoard(); readout(); };
  { const c = $('trace'), at = e => { const r = c.getBoundingClientRect(); if (tele) { tele.at = clamp((e.clientX - r.left) / r.width, 0, 1); drawTele(); } }; c.addEventListener('pointerdown', at); c.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.pressure > 0) at(e); }); }
  const goTo = q => { leaveTrack(); if (innerWidth <= 960 || q === '.laps') document.querySelector(q).scrollIntoView({ behavior: calm() }); }; $('skip').onclick = () => { track.skip(); held = false; trackSync(); }; $('short').onclick = () => { st.short = !st.short; store.set('f1tunnel-short', st.short); launch(st.circuit); }; $('again').onclick = () => { $('finish').hidden = true; }; $('tune').onclick = () => goTo('.setup'); $('seeTele').onclick = () => goTo('.laps');
  $('res').onchange = e => detail(+e.target.value);
  on('cards', k => { leaveTrack(); const D = CarGeo.DEFAULTS; if (k === 'pressure') { st.mode = k; look('rear'); } if (k === 'stall') { setTo({ rwMain: 16, rwFlap: 44, straight: false }); st.mode = 'speed'; look('rear'); } if (k === 'floor') { st.mode = 'speed'; look('floor'); } if (k === 'rake') { setTo({ rake: 1.4 }); st.mode = 'speed'; look('floor'); } if (k === 'balance') { setTo({ fwMain: 7, fwFlap: 36, rwMain: 1, rwFlap: 8, straight: false }); st.mode = 'smoke'; look('car'); } if (k === 'couple') { setTo({ ...D, rwMain: 0, rwFlap: 4 }); st.mode = 'pressure'; look('tail'); } if (k === 'wake') { if (!st.wake) toggle('wake'); st.mode = 'speed'; look('car'); } scrollTo({ top: 0, behavior: calm() }); });
  btns(CAMS, 'cams'); on('cams', k => { track.view = k; track.orbit = 0; track.snap = true; trackSync(); }); $('go').onclick = () => waiting ? (waiting = null, readout()) : getOnTrack(st.circuit);
  $('back').onclick = () => leaveTrack(); $('swap').onclick = () => launch(st.circuit === 'gp' ? 'speed' : 'gp'); $('noise').onclick = () => { try { sound.toggle(); } catch { /* no audio here */ } trackSync(); }; $('fast').onclick = () => { track.fast = track.fast > 1 ? 1 : 2; trackSync(); }; $('hold').onclick = () => { held = !held; if (held) sound.hush(); trackSync(); };
  const cv = $('tunnel'), pts = new Map(); let pinch = 0; const at = e => { const r = cv.getBoundingClientRect(); return scene.pick(e.clientX - r.left, e.clientY - r.top); };
  cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch { /* gone already */ } if (st.wand && !track.on) smoke.wand = at(e); pinch = 0; });
  cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { const k = clamp(pinch / d, 0.8, 1.25); scene.goal.w = clamp(scene.goal.w * k, 0.5, 9); scene.goal.h = clamp(scene.goal.h * k, 0.25, 3.4); } pinch = d; return; }
    if (track.on) { track.orbit += dx * 0.006; return; } if (st.wand) { smoke.wand = at(e); return; } scene.goal.yaw = clamp(scene.goal.yaw - dx * 0.006, -2.6, 2.6); scene.goal.pitch = clamp(scene.goal.pitch + dy * 0.004, -0.03, 1.2); });
  const end = e => { pts.delete(e.pointerId); pinch = 0; if (smoke) smoke.wand = null; }; for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, end);
  cv.addEventListener('keydown', e => { const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (!d) return; e.preventDefault(); scene.goal.yaw = clamp(scene.goal.yaw + d[0], -2.6, 2.6); scene.goal.pitch = clamp(scene.goal.pitch + d[1], -0.03, 1.2); });
}
const shapes = () => ({ centre: CarGeo.build(st.p, open, 'centre'), wing: CarGeo.build(st.p, open, 'wing') });
function detail(res) { if (track?.on) leaveTrack(); st.res = res; air.setup(res, startField); air.setShape(shapes()); air.reset(); $('cells').textContent = (Math.round(air.cells / 1000) * 1000).toLocaleString('en-GB'); base = null; if (st.mode === 'change') { st.mode = 'smoke'; if (scene.sheetM) section(); } clearAverages(WARM); cap = 6; busy = []; sync(); }
function fit() { const b = $('stage').getBoundingClientRect(); if (b.width && b.height) scene.resize(b.width, b.height, Math.min(devicePixelRatio || 1, phone ? 1.6 : 2) * sharp); }

/* ---------- main loop ---------- */
// feed the graphics chip as much air as it can handle, up to a comfortable slow-motion speed
function feed(dt) {
  busy.push(dt); if (busy.length < 24) return; const m = busy.sort((a, b) => a - b)[12]; busy = []; const top = 2.4 * air.res / AIR.U / 60;
  if (m < 21) cap = Math.min(top, cap * 1.25 + 1); else if (m > 27) cap = Math.max(2, cap * 0.75); if (m > 45 && cap <= 2 && air.res > 48 && ++slowFrames > 2) detail(48);
}
function frame(now, forced) {
  if (!forced) requestAnimationFrame(frame);
  const dt = clamp(now - last, 1, 100); last = now;
  if (!seen && !forced && !waiting) return;   // nothing to do while the picture is scrolled out of sight
  if (track.on) {
    if (!held) track.update(dt / 1000); track.still = held; track.render(); hud(now);
    if (!forced && !held) { pace.push(dt); if (pace.length >= 45) { const m = pace.sort((a, b) => a - b)[22]; pace = []; if (paced >= 0 && m > 24) { if (paced && m > paced * 0.94) { sharp = 1; paced = -1; fit(); } else if (sharp > 0.55) { paced = m; sharp *= 0.82; fit(); } else { paced = -1; scene.film.blurOn = false; } } } }   // keep it smooth: soften the picture, unless that doesn't help (a phone in Low Power Mode is held at 30 frames a second)
    return;
  }
  if (!forced && st.run) feed(dt);
  const want = st.p.straight ? 1 : 0; if (open !== want) { open = want > open ? Math.min(1, open + dt / 450) : Math.max(0, open - dt / 450); dirty = true; }
  if (dirty && (now - lastShape > 90 || forced)) { lastShape = now; dirty = false; air.setShape(shapes()); scene.shape(st.p, open); }
  let n = 0;
  if (st.run) {
    n = Math.max(1, Math.round(+forced || Math.min(cap, 2.4 * air.res / AIR.U * dt / 1000)) | 1); air.step(n); air.requestForces(n); smoke.advance(n); const d = n * AIR.U / air.res; addForces(air.collectForces()); if (acc.dist >= acc.warm) { acc.pic = Math.min(10, (acc.pic || 0) + d); air.average(d / acc.pic); }
    rate += (d / dt * 1000 - rate) * 0.04; if (air.broken) { air.broken = false; air.reset(); clearAverages(WARM); }
  }
  scene.ease = 1 - Math.exp(-dt / 170); scene.render(Object.keys(MODES).indexOf(st.mode), n * AIR.U / air.res, st.roll, phone ? 1024 : 2048); placeTags();
}
function boot() {
  try { scene = new Scene($('tunnel'), () => fail('The graphics chip dropped out. Reload the page to restart the tunnel.')); air = new AirSim(scene.gl); }
  catch (e) { console.error(e); fail("This browser can't run the airflow. It needs WebGL 2 graphics. Try an up-to-date Safari, Chrome or Edge."); return; }
  open = st.p.straight ? 1 : 0; clearAverages(WARM); controls(); fit(); $('speed').value = st.speed; $('speedOut').textContent = st.speed + ' km/h';
  scene.shape(st.p, open); detail(st.res); smoke = new Smoke(air, phone ? [320, 256] : [512, 384]); smoke.advance(400, true); for (let i = 0; i < 36; i++) smoke.advance(Math.round(3.2 * air.res));
  track = new Track(scene); scene.sheet(air, smoke); paint(); look('car'); Object.assign(scene.view, scene.goal); document.fonts?.ready.then(paint);
  addEventListener('resize', () => { fit(); drawAlong(); drawTele(); }); new ResizeObserver(fit).observe($('stage'));
  new IntersectionObserver(q => { seen = q[q.length - 1].isIntersecting; }).observe($('stage')); document.addEventListener('visibilitychange', () => sound.rest(document.hidden));
  window.tunnel = { st, scene, board, get base() { return base; }, get loading() { return loading; }, get waiting() { return waiting; }, track, launch, getOnTrack, air, smoke, frame, readout, measure, progress, get acc() { return acc; } };
  if (!window.STILL) { setInterval(readout, 350); requestAnimationFrame(frame); }
}
/* ---------- test readout: add ?test to the address ---------- */
if (new URLSearchParams(location.search).has('test')) {
  const box = document.createElement('pre'), errs = []; box.id = 'testinfo'; $('stage').append(box);
  addEventListener('error', e => errs.push(e.message)); addEventListener('unhandledrejection', e => errs.push(String(e.reason)));
  const ce = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 300)); ce(...a); };
  let n = 0, t0 = performance.now(), fps = 0; const tick = () => { n++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  setInterval(() => {
    const t = performance.now(); fps = n * 1000 / (t - t0); n = 0; t0 = t; let gpu = 'none';
    if (air) { const x = air.gl.getExtension('WEBGL_debug_renderer_info'); gpu = air.gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : air.gl.RENDERER); }
    box.textContent = `${fps.toFixed(0)} frames a second\nair moves ${rate.toFixed(2)} m a second\ndetail ${st.res}, sharpness ${Math.round(sharp * 100)}%, ${Math.round(cap)} steps a frame max\n${air ? (air.fmt === air.gl.RGBA32F ? 'full' : 'half') + ' precision' : 'no simulation'}\nscreen ${innerWidth} x ${innerHeight} at ${devicePixelRatio}\n${gpu}${errs.length ? '\nERRORS:\n' + errs.slice(-4).join('\n') : ''}`;
  }, 1000);
}
boot();
