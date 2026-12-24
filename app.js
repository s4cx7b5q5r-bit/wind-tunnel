import { Scene } from './scene.js?v=6';
import { Track, Sound } from './track.js?v=6';
import { Daft, Noises } from './play.js?v=6';
import { JOBS } from './jobs.js?v=6';
const $ = id => document.getElementById(id), G = CAR.g, RHO = CAR.rho, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => Math.round(n).toLocaleString('en-GB');
const PRESETS = { 'Balanced': {}, 'Monaco: big wings': { fwMain: 6, fwFlap: 32, rwMain: 7, rwFlap: 28 }, 'Monza: skinny wings': { fwMain: 3, fwFlap: 18, rwMain: 0, rwFlap: 4 }, 'Stalled rear wing': { rwMain: 16, rwFlap: 44 } };
const SLIDERS = [['fwMain', 'Front wing', 0, 8], ['fwFlap', 'Front flaps', 6, 38, 'Teams turn these at pit stops to stop the car running wide.'], ['rwMain', 'Rear wing', 0, 16], ['rwFlap', 'Rear flaps', 4, 44, 'Push these too far and the wing stalls.']];
const SWITCHES = [['straight', 'Straight mode', 'New for 2026. Front and rear flaps lie flat to cut drag. It replaced DRS.'], ['gurney', 'Gurney flap', 'A tiny upright lip on the back edge of the rear wing. Small part, surprising effect.'], ['wake', 'Follow another car', 'Drive in the slow, messy air behind a rival.'], ['roll', 'Rolling road', "A moving belt under the car, matched to its speed. Switch it off to see why real tunnels need one."]];
const MODES = { smoke: 'Smoke', speed: 'Speed', pressure: 'Pressure', swirl: 'Swirl' };
const LEGEND = { speed: ['Still', 'Fast', 'linear-gradient(90deg,#30123b,#4675ed,#1bcfd4,#61fc6c,#fabc3b,#f05b12,#7a0403)'], pressure: ['Low', 'High', 'linear-gradient(90deg,#99d9ff,#1a4dff,#20242a,#ff2914,#ffd973)'], swirl: ['Clockwise', 'Anticlockwise', 'linear-gradient(90deg,#1ae6bf,#20242a,#ff4099)'] };
const VIEWS = { car: ['Whole car', { x: 2.5, y: 0.78, w: 6.7, h: 2.0, yaw: 0, pitch: 0.05 }], front: ['Front wing', { x: 0.25, y: 0.33, w: 2.0, h: 0.95, yaw: 0.05, pitch: 0.04 }], floor: ['Under the tail', { x: 4.1, y: 0.33, w: 2.3, h: 0.95, yaw: -0.06, pitch: 0.03 }], rear: ['Rear wing', { x: 4.75, y: 0.75, w: 1.9, h: 1.0, yaw: -0.05, pitch: 0.05 }], walk: ['Walk round', { x: 2.45, y: 0.45, w: 5.4, h: 2.1, yaw: -0.68, pitch: 0.24 }] };
const PAINTS = ['#f5c400', '#e8442e', '#1f6fe0', '#17a673', '#ef5da8', '#8b929a'];
const CARDS = [
  ['A wing upside down', "An F1 wing is an aeroplane wing flipped over. Air under the curved side speeds up, and fast air has lower pressure. The slower, high-pressure air on top pushes the wing down. That push is downforce. It presses the tyres into the road so the car can corner faster.", 'Show me the pressure', 'pressure'],
  ['Reading the colours', 'In Pressure view, red is air being squashed and blue is air being stretched thin. Look for blue under a wing with red on top: that difference is the downforce. In Speed view, red is fast air and dark blue is nearly still.', 'Show me the speed', 'speed'],
  ['Stall', "Tilt a wing too far and the air can't follow its curve any more. It tears away into swirls, downforce drops and drag shoots up. Find the angle where downforce stops going up.", 'Stall the rear wing', 'stall'],
  ['Straight mode', "Since 2026, F1 cars change shape as they drive. On straights the flaps on both wings lie flat, so the car slips through the air. For corners they stand up again for grip. Before 2026 only the rear flap moved. That was called DRS.", 'Flatten the flaps', 'straight'],
  ['Balance', "The front and back tyres share the work. If the front wing pushes much harder than the rear, the back tyres let go first and the tail slides. Too little at the front and the car won't turn in. Racing drivers call these oversteer and understeer. Matching the two ends is often worth more than adding wing.", 'Unbalance the car', 'balance'],
  ['Dirty air', 'Behind a car the air is slow and swirling. A car following through it has less air for its wings to push on, so it loses grip just when it needs it. The drag drops too. That is the slipstream, which helps on the straights.', 'Follow another car', 'wake'],
  ['The floor', 'Air squeezed under the car speeds up, so its pressure drops and the car is sucked towards the road. The ramp at the back, called the diffuser, lets that air slow down gently. The 2026 rules made floors flatter, so they suck a little less than before.', 'Look under the car', 'floor'],
];
const tuned = m => m.front >= 0.45 && m.front <= 0.48;
const CHALLENGES = [
  ['ceil2', 'Balance between 45% and 48%, with a ceiling speed below 222 km/h', m => tuned(m) && m.ceil < 222], ['top2', 'Balance between 45% and 48%, with a top speed above 349 km/h', m => tuned(m) && m.top > 349],
  ['gp', 'Lap the Grand Prix circuit in the dry in under 1:24.00', null, q => q.c === 'gp' && q.w === 'dry' && q.t < 84], ['fast2', 'Lap the fast circuit in the dry in under 1:36.30', null, q => q.c === 'speed' && q.w === 'dry' && q.t < 96.3],
  ['three', 'Set lap times with three different setups on one circuit', null, () => board().length > 2], ['race', 'Win a boost race by more than a second', null, null, w => w > 1],
  ['ride', 'Set a lap time with something daft on the car', null, q => !!q.m.p.hat], ['daft', 'Test all ten daft things in the tunnel']];
const ABOUT = { gp: 'Corner after corner with one long straight, so grip wins. Too much wing stalls, though, and the two ends of the car have to match.', speed: 'Long straights and slow corners. There is no straight mode here, so drag costs time all the way round.' };
const SKIES = { dry: '', rain: 'Rain leaves about a third less tyre grip, so downforce matters even more.', wind: 'A 50 km/h wind blows into your face on the main straight and pushes you along on the way back.' };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };

const phone = matchMedia('(max-width: 960px)').matches || matchMedia('(pointer: coarse)').matches;
const st = { p: { ...CarGeo.DEFAULTS }, wake: false, roll: true, mode: 'smoke', view: 'car', cut: true, wand: false, arrows: true, run: true, speed: 250, res: phone ? 80 : 96, circuit: store.get('f1tunnel-circuit', 'gp') === 'speed' ? 'speed' : 'gp', wx: 'dry', short: store.get('f1tunnel-short', true) !== false, race: false, job: null, jobs: store.get('f1tunnel-jobs', {}) || {}, rival: null, logged: false, clean: null, done: store.get('f1tunnel-challenges', {}) || {}, car: { paint: PAINTS[0], num: '7', name: 'Air Lab', ...store.get('f1tunnel-car', {}) } };
// saved things are checked before use, so a damaged save can never stop the app from starting
const num = v => typeof v === 'number' && isFinite(v), goodSetup = p => !!p && typeof p === 'object' && SLIDERS.every(([k, , a, b]) => num(p[k]) && p[k] >= a && p[k] <= b);
const goodRun = q => !!q && CIRCUITS[q.c] && [q.id, q.t, q.co, q.st, q.res].every(num) && !!q.m && ['ClA', 'CdA', 'CdS', 'front', 'top', 'ceil', 'f', 'floor', 'r'].every(k => num(q.m[k])) && goodSetup(q.m.p);
const tidy = p => ({ ...CarGeo.DEFAULTS, ...Object.fromEntries(SLIDERS.map(([k]) => [k, p[k]])), straight: p.straight === true, gurney: p.gurney === true, hat: DAFT.THINGS[p.hat] ? p.hat : '' });
let runs = store.get('f1tunnel-laps', []); runs = (Array.isArray(runs) ? runs : []).filter(goodRun).map(q => ({ ...q, w: WEATHER[q.w] ? q.w : 'dry', m: { ...q.m, p: tidy(q.m.p) } }));
if (typeof st.car.paint !== 'string' || !/^#[0-9a-f]{6}$/i.test(st.car.paint)) st.car.paint = PAINTS[0]; for (const [k, d, n] of [['num', '7', 2], ['name', 'Air Lab', 12]]) st.car[k] = typeof st.car[k] === 'string' ? st.car[k].slice(0, n) : d; if (typeof st.done !== 'object' || Array.isArray(st.done)) st.done = {};
{ const p = store.get('f1tunnel-setup', null); if (goodSetup(p)) st.p = tidy(p); }
let scene, air, smoke, open = 0, dirty = true, lastShape = 0, cap = 9, slowFrames = 0, last = 0, avgMs = 16, acc, result = null, rate = 2.2, busy = [], track, sound = new Sound(), waiting = null, held = false, loading = false, sharp = 1, pace = [], paced = 0, say = { t: '', at: 0 }, noises = new Noises(), daft, stay = false, seen = true;

function fail(t) { $('fail').hidden = false; $('fail').innerHTML = ''; const p = document.createElement('p'); p.textContent = t; $('fail').append(p); $('slow').textContent = ''; }
const startField = (() => { const s = atob(START.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const q = new Uint16Array(u.buffer), n = START.nx * START.ny, d = new Float32Array(4 * n); for (let i = 0; i < n; i++) { d[4 * i] = (q[i] / 65535 - 0.5) * 0.6; d[4 * i + 1] = (q[n + i] / 65535 - 0.5) * 0.6; d[4 * i + 2] = (q[2 * n + i] / 65535 - 0.5) * 0.4; } return { nx: START.nx, ny: START.ny, data: d }; })();

/* ---------- forces ---------- */
function clearAverages(warm) { acc = { dist: 0, warm, w: 0, f: 0, r: 0, fd: 0, rd: 0, fl: 0, hd: 0, hr: 0 }; }
function addForces(list) {
  for (const s of list) { const d = s.steps * AIR.U / air.res; acc.dist += d; if (acc.dist < acc.warm) continue; const k = acc.w + d > 20 ? (20 - d) / acc.w : 1; acc.w = acc.w * k + d;   // a plain average over up to 20 metres of air
    for (const [n, v] of [['f', s.down[1]], ['r', s.down[4]], ['fd', s.drag[1]], ['rd', s.drag[4]], ['fl', s.down[3]], ['hd', s.down[5]], ['hr', s.drag[5]]]) acc[n] = acc[n] * k + v * d; }
}
const progress = () => clamp(acc.dist / (acc.warm + 8), 0, 1);
// a passenger only spoils the middle third of the rear wing; the outer parts still get clean air, worked out from earlier runs without one
const CLEAN = [[4, 0.42], [12, 0.66], [20, 0.78], [30, 0.92], [40, 1], [46, 0.94], [60, 0.64]], cleanRear = p => { const a = p.rwMain + p.rwFlap; let i = 1; while (i < CLEAN.length - 1 && CLEAN[i][0] < a) i++; const [x0, y0] = CLEAN[i - 1], [x1, y1] = CLEAN[i]; return y0 + (y1 - y0) * clamp((a - x0) / (x1 - x0), 0, 1) + (p.gurney ? 0.08 : 0); };
function measure() {
  if (acc.w < 0.6) return null;
  const B = BASE[air.res], v = k => acc[k] / acc.w, f = 0.75 + 1.3 * 0.679 * (v('f') / B.f - 1), hat = st.p.hat, R0 = cleanRear(st.p); let r = 0.9 + 1.5 * 1.204 * (v('r') / B.r - 1), rd = v('rd') / B.rd; if (hat) { r = 0.35 * Math.max(-0.4, r) + 0.65 * (st.p.straight ? 0.15 : R0); rd = 0.35 * Math.max(0, rd) + 0.65 * (R0 / 0.9) ** 1.6; }
  const floor = 1.35 * (st.roll && !st.wake ? 1 : clamp(v('fl') / B.fl, 0, 1)), wing = 0.6 * 0.196 * v('fd') / B.fd + 0.8 * 0.238 * rd + f * f / 15 + r * r / 9;
  const top = hat ? 0.165 * v('hd') : 0, body = 0.56 + (hat ? 0.165 * Math.max(0, v('hr')) : 0), ClA = f + floor + r + top, CdA = body + wing, CdS = st.p.straight ? CdA : body + 0.35 * wing;
  return { f, floor, r, ClA, CdA, CdS, p: { ...st.p }, front: clamp((f * 1.3 + floor * 0.41 - r * 0.15 + top * 0.4) / Math.max(0.1, ClA), 0, 1), top: topSpeed(CdS), ceil: ClA > 0.05 ? Math.sqrt(CAR.mass * G / (0.5 * RHO * ClA)) * 3.6 : 999 };
}
const kg = a => 0.5 * RHO * (st.speed / 3.6) ** 2 * a / G, clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
function diff(now, was, unit, upGood, dp = 0) { const d = now - was, who = st.rival ? 'rival' : 'best lap'; if (Math.abs(d) < 0.5 * 10 ** -dp) return [`Same as ${who}`, '']; return [`${d > 0 ? '+' : '−'}${dp ? Math.abs(d).toFixed(dp) : fmt(Math.abs(d))}${unit} vs ${who}`, (d > 0) === upGood ? 'up' : 'down']; }

function readout() {
  const p = progress(), done = p >= 1, m = result = measure(), b = rival()?.m;
  $('settle').classList.toggle('done', done && st.run); $('settleText').textContent = !st.run ? 'Paused' : done ? 'Settled' : 'Measuring'; $('settleBar').style.width = p * 100 + '%'; $('stats').classList.toggle('dim', !done);
  if (daft?.on) return; const real = st.speed / 3.6; if (waiting && done && m && !track.on) launch(waiting); if (!loading) $('go').textContent = waiting ? 'Measuring' : 'Get on track'; $('slow').textContent = waiting ? 'The car goes out as soon as the air settles' : st.run ? `Slow motion: ${Math.max(1, Math.round(real / Math.max(0.05, rate)))} times slower than ${st.speed} km/h` : 'Paused';
  const dash = '–', rows = [
    ['Downforce', m && fmt(kg(m.ClA)), 'kg', m && b ? diff(kg(m.ClA), kg(b.ClA), ' kg', true) : [`at ${st.speed} km/h`, '']], ['Drag', m && fmt(kg(m.CdA)), 'kg', m && b ? diff(kg(m.CdA), kg(b.CdA), ' kg', false) : ['air pushing the car back', '']],
    ['Efficiency', m && (m.ClA / m.CdA).toFixed(2), '', m && b ? diff(m.ClA / m.CdA, b.ClA / b.CdA, '', true, 2) : ['downforce ÷ drag', '']], ['Balance', m && Math.round(m.front * 100), '%', m ? Math.abs(m.front - CAR.front) < 0.02 ? ['on the front tyres, spot on', 'up'] : [`on the front tyres, aim for ${CAR.front * 100}%`, ''] : ['of downforce on the front tyres', '']],
    ['Top speed', m && fmt(m.top), 'km/h', m && b ? diff(m.top, b.top, ' km/h', true) : ['on a long straight', '']], ['Ceiling speed', m && fmt(m.ceil), 'km/h', m && b ? diff(m.ceil, b.ceil, ' km/h', false) : ['fast enough to drive upside down', '']]];
  $('stats').innerHTML = rows.map(([k, v, u, d]) => `<div><dt>${k}</dt><dd class="v">${v || dash}<small>${v ? u : ''}</small></dd><dd class="d ${d[1]}">${d[0]}</dd></div>`).join('');
  if (!m) { labels(null); return; }
  const parts = [['Front wing', m.f], ['Floor*', m.floor], ['Rear wing', m.r]], tot = parts.reduce((a, q) => a + Math.max(0, q[1]), 0.01);
  $('bars').innerHTML = parts.map(([n, v]) => `<div><span>${n}</span><i><b style="width:${clamp(v / tot, 0, 1) * 100}%"></b></i><span>${v < 0 ? 'lift' : Math.round(v / tot * 100) + '%'}</span></div>`).join('') + '<small style="color:var(--soft)">*An estimate. The flat slice is good at wings but not at floors.</small>';
  const key = JSON.stringify(st.p); if (done && st.roll && !st.wake) st.clean = { key, ClA: m.ClA };
  const df = kg(m.ClA); let t = df > CAR.mass ? `At ${st.speed} km/h this car makes <b>${fmt(df)} kg</b> of downforce, more than its own ${CAR.mass} kg. In theory it could drive upside down along a tunnel roof.` : `At ${st.speed} km/h the downforce is <b>${fmt(df)} kg</b>, less than the car's ${CAR.mass} kg. Above ${fmt(m.ceil)} km/h it would beat gravity.`;
  if (st.p.straight) t = 'The flaps are flat. Great for speed, but the car would slide wide in a corner. Stand them up before braking!';
  if (!st.roll) t = 'The road has stopped, so it drags the air under the car to a halt and the floor loses its suction. Real tunnels use a moving belt to stop that happening.';
  if (st.p.hat) t = `The ${DAFT.THINGS[st.p.hat].name} is getting in the way. It has drag of its own, and the messy air behind it spoils the middle of the rear wing.`;
  if (st.wake) t = 'You are following another car, so your wings meet slower, messier air.' + (done && st.clean && st.clean.key === key && st.roll ? ` Downforce is down <b>${Math.round((1 - m.ClA / st.clean.ClA) * 100)}%</b>.` : '') + ' Drag falls too: that is the slipstream.';
  $('fact').innerHTML = t;
  if (done && st.roll && !st.wake) { let hit = false; for (const [id, , test] of CHALLENGES) if (test && !st.done[id] && test(m))  { st.done[id] = hit = true; } if (hit) { store.set('f1tunnel-challenges', st.done); challenges(); } jobNumbers(m); }
  labels(m);
}
function labels(m) {
  if (track?.on || daft?.on) return;
  const T = $('tags'); if (!m || !st.arrows) { T.innerHTML = ''; for (const k of [1, 3, 4, 'drag']) scene.setArrow(k, 0, 0, 0); T.data = null; return; }
  const L = v => clamp(v * 0.42, -0.6, 0.75), up = (y, v) => v > 0 ? y + L(v) + 0.12 : y;
  scene.setArrow(1, -0.02, v0(m.f, 0.3), L(m.f)); scene.setArrow(3, 2.35, v0(m.floor, 0.32), L(m.floor)); scene.setArrow(4, 4.84, v0(m.r, 0.98), L(m.r)); scene.setArrow('drag', 5.35, 0.62, clamp(m.CdA * 0.75, 0, 1.2), 'x');
  T.data = [[-0.02, v0(m.f, 0.3) + 0.02, m.f], [2.35, v0(m.floor, 0.32) + 0.02, m.floor], [4.84, v0(m.r, 0.98) + 0.02, m.r], [5.9, 0.64, m.CdA, 'drag ']].map(q => [q[0], q[1], (q[3] || '') + fmt(kg(q[2])) + ' kg']);
  T.innerHTML = T.data.map(q => `<span>${q[2]}</span>`).join(''); placeTags();
}
const v0 = (v, base) => v > 0 ? base + clamp(v * 0.42, 0, 0.75) + 0.12 : base;   // arrow tail
function placeTags() { const T = $('tags'); if (!T.data) return; [...T.children].forEach((e, i) => { const [x, y] = scene.project(T.data[i][0], T.data[i][1]); e.style.left = x + 'px'; e.style.top = y - 24 + 'px'; e.style.visibility = x < 24 || x > scene.w - 24 || y < 60 || y > scene.h - (phone ? 150 : 80) ? 'hidden' : 'visible'; }); }

/* ---------- controls ---------- */
const press = (q, v) => q.setAttribute('aria-pressed', String(v));
function sync() {
  for (const [k] of SLIDERS) { $(k).value = st.p[k]; $(k + 'O').textContent = st.p[k] + '°'; }
  for (const [k] of SWITCHES) $(k).setAttribute('aria-checked', String(k in st.p ? st.p[k] : st[k]));
  for (const b of $('modes').children) press(b, b.dataset.k === st.mode); for (const b of $('views').children) press(b, b.dataset.k === st.view);
  press($('cut'), st.cut); press($('wand'), st.wand); press($('arrows'), st.arrows); press($('play'), !st.run); $('play').textContent = st.run ? 'Pause' : 'Play';
  for (const b of $('hats').children) press(b, b.dataset.k === (st.p.hat || 'none'));
  const l = LEGEND[st.mode]; $('legend').hidden = !l; if (l) { $('lo').textContent = l[0]; $('hi').textContent = l[1]; $('ramp').style.background = l[2]; }
  $('tunnel').classList.toggle('wand', st.wand); $('res').value = st.res; drawBoard();
}
/* ---------- lap board ---------- */
const round = t => Math.round(t * 100) / 100, same = (a, b) => JSON.stringify({ ...CarGeo.DEFAULTS, ...a, ride: 0, rake: 0 }) === JSON.stringify({ ...CarGeo.DEFAULTS, ...b, ride: 0, rake: 0 });
const board = (c = st.circuit) => runs.filter(q => q.c === c && q.w === st.wx && q.res === st.res).sort((a, b) => a.t - b.t);   // each detail level measures slightly differently, so it keeps its own laps
const rival = (c = st.circuit) => { const L = board(c); return L.find(q => q.id === st.rival) || L[0] || null; };
const describe = p => { const k = Object.keys(PRESETS).find(k => same({ ...p, hat: '' }, { ...CarGeo.DEFAULTS, ...PRESETS[k] })); return `${k ? k.split(':')[0] + ': front' : 'Front'} ${p.fwMain}° + ${p.fwFlap}°, rear ${p.rwMain}° + ${p.rwFlap}°${p.gurney ? ', gurney' : ''}${p.straight ? ', flaps flat' : ''}${p.hat ? `, plus a ${DAFT.THINGS[p.hat].name}` : ''}`; };
function drawBoard() {
  const L = board(), v = rival(); for (const b of $('which').children) press(b, b.dataset.k === st.circuit); for (const b of $('sky').children) press(b, b.dataset.k === st.wx); $('about').textContent = ABOUT[st.circuit] + ' ' + SKIES[st.wx];
  $('board').innerHTML = L.map((q, i) => `<li${same(q.m.p, st.p) ? ' class="now"' : ''}><b>${i + 1}</b><div><strong>${clock(q.t)}</strong><span>${i ? '+' + (q.t - L[0].t).toFixed(2) : 'Best'}</span><small>${describe(q.m.p)}</small></div><button data-use="${q.id}">Use</button><button data-race="${q.id}" aria-pressed="${q === v}">Race</button></li>`).join('');
  $('boardNote').textContent = L.length ? 'Use brings a setup back. Race picks the blue ghost car to chase, which is your best lap unless you choose another.' : 'No laps yet. The first one is your time to beat.'; $('clear').hidden = !L.length; $('clear').textContent = 'Clear these laps';
}
function card(kind) { $('finish').hidden = false; $('hSay').textContent = ''; $('raceIt').textContent = kind === 'race' ? 'Race again' : 'Race with boost'; $('fJob').textContent = ''; }
function finishJob(stars, run) { const n = stars, j = job(); if (!j || !n) return; const best = Math.max(st.jobs[j.id] || 0, n); $('fJob').textContent = `Job done: ${'★'.repeat(n)}${'☆'.repeat(3 - n)}`; if (best !== st.jobs[j.id]) { st.jobs[j.id] = best; store.set('f1tunnel-jobs', st.jobs); } if (n === 3) daft.confetti(30); drawJob(); }
function raceDone() {
  st.logged = true; const d = track.me, foe = track.other, win = foe.prof.time - d.last, u = d.used, all = u.s + u.c; $('fTime').textContent = clock(d.last); $('fGap').className = win > 0 ? 'up' : 'down'; $('fGap').textContent = win > 0.005 ? `You won by ${win.toFixed(2)} s` : win < -0.005 ? `The ghost won by ${(-win).toFixed(2)} s` : 'A dead heat!';
  $('fSplit').innerHTML = `<div>Boost on straights<b>${u.s.toFixed(1)} s</b></div><div>Boost in corners<b>${u.c.toFixed(1)} s</b></div>`;
  $('fTip').textContent = all < 1 ? 'You hardly touched the boost. Hold it down on the straights.' : u.c > all * 0.35 ? 'A lot of that boost went in the corners, where the tyres are already at their limit. Save it for the straights.' : d.bat > 0.4 ? 'There was still boost left in the battery. Use it all before the line.' : 'Good boosting. Braking tops the battery up, so spend it early on each straight.';
  card('race'); if (win > 0.005) { noises.play('fanfare'); daft.confetti(); } for (const [id, , , , w] of CHALLENGES) if (w && !st.done[id] && w(win)) { st.done[id] = true; store.set('f1tunnel-challenges', st.done); challenges(); } const j = job(); if (j.kind === 'race' && j.c === st.circuit && j.w === st.wx) finishJob(j.stars.filter(x => win >= x).length);
}
function lapDone() {
  if (st.race) return raceDone(); st.logged = true; $('skip').hidden = true; const { prof, m } = track.me, L = board(), best = L[0], old = L.find(q => same(q.m.p, m.p)), foe = track.rivalRun, run = old || { id: Math.max(0, ...runs.map(q => q.id)) + 1, c: st.circuit, w: st.wx, res: st.res, m, t: round(prof.time), co: round(prof.corners), st: round(round(prof.time) - round(prof.corners)) };
  if (!old) { runs.push(run); const all = board(); if (all.length > 10) { const drop = all[10] === run ? all[9] : all[10]; runs = runs.filter(q => q !== drop); } store.set('f1tunnel-laps', runs); }
  const by = best ? run.t - best.t : 0; $('fTime').textContent = clock(run.t); $('fGap').className = !best || old ? '' : by < 0 ? 'up' : 'down';
  $('fGap').textContent = !best ? 'Your first time on the board' : old ? 'Same setup, same time as before' : Math.abs(by) < 0.005 ? 'Level with your best' : by < 0 ? `New best by ${(-by).toFixed(2)} s` : `${by.toFixed(2)} s slower than your best`;
  const vs = foe && foe !== run ? [['Corners', run.co - foe.co], ['Straights', run.st - foe.st]] : null; $('fSplit').innerHTML = vs ? vs.map(([n, d]) => `<div>${n}<b class="${d < -0.005 ? 'up' : d > 0.005 ? 'down' : ''}">${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)} s</b></div>`).join('') : `<div>Corners<b>${run.co.toFixed(2)} s</b></div><div>Straights<b>${run.st.toFixed(2)} s</b></div>`;
  $('fTip').textContent = advice(m, vs); card('lap'); { const j = job(); if (j.kind === 'lap' && j.c === run.c && j.w === run.w && (!j.fits || j.fits(m.p))) finishJob(j.stars.filter(x => run.t <= x).length); } if (m.p.hat) { const L = DAFT.THINGS[m.p.hat].say; noises.say(L[Math.random() * L.length | 0]); }
  let hit = false; for (const [id, , , lap] of CHALLENGES) if (lap && !st.done[id] && lap(run)) st.done[id] = hit = true; if (hit) { store.set('f1tunnel-challenges', st.done); challenges(); } drawBoard();
}
/* ---------- jobs: a fresh one each visit, and any of them any time ---------- */
const job = () => JOBS.find(j => j.id === st.job) || JOBS[0];
function nextJob(step) { const left = JOBS.filter(j => j.id !== st.job && !st.jobs[j.id]), i = JOBS.findIndex(j => j.id === st.job); st.job = step ? JOBS[(i + 1) % JOBS.length].id : (left.length ? left : JOBS)[Math.random() * (left.length || JOBS.length) | 0].id; store.set('f1tunnel-job', st.job); drawJob(); }
function drawJob() { const j = job(), n = st.jobs[j.id] || 0; $('jobName').textContent = j.name; $('jobText').textContent = j.text; $('jobStars').innerHTML = [0, 1, 2].map(i => `<li class="${i < n ? 'done' : ''}">${j.goal(j.stars[i])}</li>`).join(''); $('jobGo').textContent = j.kind === 'numbers' ? 'Go to the setup' : 'Set it up'; const all = JOBS.reduce((a, q) => a + (st.jobs[q.id] || 0), 0); $('jobTotal').textContent = `${all} of ${JOBS.length * 3} stars`; }
function setJob() { const j = job(); if (track.on) leaveTrack(); if (j.c) { choose(j.c); setSky(j.w); } if (j.hat !== undefined && st.p.hat !== j.hat) { st.p.hat = j.hat; changed(); } const to = document.querySelector('.setup'); to.scrollIntoView({ behavior: calm() }); }
function jobNumbers(m) { const j = job(); if (j.kind !== 'numbers' || st.wake || !st.roll || st.p.hat) return; const n = j.stars.filter(x => j.meets(m, x)).length; if (n > (st.jobs[j.id] || 0)) { st.jobs[j.id] = n; store.set('f1tunnel-jobs', st.jobs); drawJob(); noises.play('ping'); } }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
function setSky(w) { st.wx = w; st.rival = null; drawBoard(); readout(); }
function advice(m, vs) {
  if (m.p.straight) return 'The flaps were locked flat, so there was hardly any grip in the corners. Switch straight mode off and try again.';
  if (m.p.rwMain + m.p.rwFlap > 44 && m.r < 0.95) return 'The rear wing is tilted so far that the air has let go of it. That is a stall: more drag, less grip. Flatten it a little.';
  if (m.front < CAR.front - 0.025) return 'The front tyres ran out of grip first, so the car ran wide. Try more front wing, or less at the back.';
  if (m.front > CAR.front + 0.03) return 'The back tyres ran out of grip first, so the tail tried to slide. Try more rear wing, or less at the front.';
  if (m.p.hat) return `The ${DAFT.THINGS[m.p.hat].name} enjoyed that. It costs time by dragging in the wind and spoiling the air for the rear wing.`;
  if (!vs) return 'The two ends are well matched. Now change one thing and see what it does.';
  const [c, s] = vs.map(q => q[1]); if (c < 0 && s > 0) return 'More grip in the corners, more drag on the straights. ' + (c + s < 0 ? 'A good trade here.' : 'It cost more than it gave.'); if (c > 0 && s < 0) return 'Quicker on the straights, slower in the corners. ' + (c + s < 0 ? 'A good trade here.' : 'It cost more than it gave.');
  return c + s < 0 ? 'Quicker everywhere. Keep going in that direction.' : 'Slower everywhere. Try going back the other way.';
}
function choose(k) { st.circuit = k; store.set('f1tunnel-circuit', k); st.rival = null; drawBoard(); readout(); }
/* ---------- on track ---------- */
const CAMS = { tv: 'TV', chase: 'Chase', board: 'On board', heli: 'Helicopter' };
function getOnTrack(k) {
  if (!st.run) { st.run = true; sync(); }
  if (st.wake || !st.roll) { st.wake = false; st.roll = true; air.wake = 0; air.roll = 1; changed(9); }   // lap times need clean air and a moving road
  waiting = k; if (progress() >= 1 && result) launch(k); else { readout(); if (scrollY > 4) scrollTo({ top: 0, behavior: 'smooth' }); }
}
function launch(k, race = st.race) {
  if (loading) return; if (daft.on) daft.close(); st.race = race; waiting = null; stay = false; let m = measure(); if (!m) return; if (st.circuit !== k) choose(k); const old = board().find(q => same(q.m.p, st.p)), foe = rival(); if (old) m = old.m; else for (const q in m) if (typeof m[q] === 'number') m[q] = +m[q].toFixed(4);   // the same setup always gets the same car
  st.logged = true; $('finish').hidden = true; $('go').textContent = 'Loading the circuit'; labels(null); const other = foe && foe !== old ? foe.m : race ? (foe || old || { m }).m : null;
  requestAnimationFrame(() => setTimeout(async () => {   // let the button text show before the heavy lifting
    if (loading) return; loading = true; try { await track.start(k, m, other, { sky: st.wx, race, short: st.short }); track.rivalRun = foe && foe !== old ? foe : null; } catch (e) { console.error(e); loading = false; $('go').textContent = 'Try again'; $('slow').textContent = 'The circuit did not load. Check the connection.'; waiting = null; return; } loading = false; held = false; st.logged = false; if (race) track.fast = 1;
    if (stay || !same(st.p, m.p)) { const again = !stay; stay = false; leaveTrack(true); if (again) waiting = k; readout(); return; }   // Back was pressed, or the setup changed, while the circuit was loading
    say = { t: '', at: 0 }; if (sound.on) sound.set(track.info(), true);
    for (const [id, h] of [['hud', 0], ['trackBar', 0], ['tunnelBar', 1], ['go', 1], ['tags', 1]]) $(id).hidden = !!h; $('stage').classList.add('racing'); fit(); drawMap(true); trackSync(); scrollTo({ top: 0, behavior: 'smooth' });
  }, 30));
}
function leaveTrack(force) {
  if (loading) stay = true; if (!track.on && !force) return; track.stop(); push(false); sharp = 1; paced = 0; pace = []; scene.film.blurOn = true; sound.hush(); dirty = true; setCut(st.cut); for (const [id, h] of [['hud', 1], ['finish', 1], ['boost', 1], ['trackBar', 1], ['tunnelBar', 0], ['go', 0], ['tags', 0]]) $(id).hidden = !!h; $('stage').classList.remove('racing'); fit(); sync(); readout();
}
function push(v) { track.push = v; $('boost').classList.toggle('held', v); }
function trackSync() { const r = st.race && !st.logged; $('boost').hidden = !r; $('skip').hidden = st.logged || r; $('short').hidden = st.logged || r; $('short').textContent = st.short ? 'Watch the full lap' : 'Just the highlights'; $('fast').hidden = r; $('race').textContent = st.race ? 'Timed lap' : 'Race with boost'; for (const b of $('cams').children) press(b, b.dataset.k === track.view); press($('noise'), !!sound.on); press($('fast'), track.fast > 1); press($('hold'), held); $('hold').textContent = held ? 'Play' : 'Pause'; $('swap').textContent = st.circuit === 'gp' ? 'Fast circuit' : 'Grand Prix circuit'; }
let mapBase = null;
function drawMap(fresh) {
  const c = $('map'), g = c.getContext('2d'), { road, map: b } = track.W, k = Math.min(276 / b.w, 176 / b.h), X = x => 150 + (x - b.x0 - b.w / 2) * k, Z = z => 100 + (z - b.z0 - b.h / 2) * k;
  if (fresh) { mapBase = document.createElement('canvas'); mapBase.width = 300; mapBase.height = 200; const q = mapBase.getContext('2d'); q.lineJoin = 'round'; for (const [w, s] of [[13, 'rgba(12,15,18,.7)'], [6, '#fff']]) { q.beginPath(); for (let i = 0; i < road.n; i += 2) q.lineTo(X(road.x[i]), Z(road.z[i])); q.closePath(); q.lineWidth = w; q.strokeStyle = s; q.stroke(); } }
  g.clearRect(0, 0, 300, 200); g.drawImage(mapBase, 0, 0); if (st.wx === 'wind') { g.save(); g.translate(262, 172); g.rotate(WEATHER.wind.to); g.strokeStyle = '#bfe3ff'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-26, 0); g.lineTo(26, 0); g.moveTo(12, -12); g.lineTo(26, 0); g.lineTo(12, 12); g.stroke(); g.restore(); } const dot = (d, col) => { const p = road.at(d.f); g.beginPath(); g.arc(X(p.x), Z(p.z), 10, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 3; g.strokeStyle = '#15171a'; g.stroke(); }; if (track.other) dot(track.other, '#7fd4ff'); dot(track.me, st.car.paint);
}
function hud(now) {
  const them = st.race && !track.rivalRun ? 'your ghost' : st.rival ? 'your rival' : 'your best lap';
  const i = track.info(); if (i.n > 0 && !st.logged) { lapDone(); trackSync(); } if (st.race && !st.logged) { $('bat').style.width = i.bat * 100 + '%'; $('boost').classList.toggle('empty', i.bat < 0.02); } const W = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }; W('hTime', clock(i.time)); W('hLap', i.last ? `Lap ${i.lap}, last ${clock(i.last)}` : `${st.race ? 'Race' : track.show ? 'Highlights' : 'Lap 1'}, ${CIRCUITS[st.circuit].name}${st.wx === 'dry' ? '' : ', ' + WEATHER[st.wx].name.toLowerCase()}`);
  W('hGap', i.gap === null || !$('finish').hidden ? '' : Math.abs(i.gap) < 0.005 ? `Level with ${them}` : `${Math.abs(i.gap).toFixed(2)} s ${i.gap > 0 ? 'ahead of' : 'behind'} ${them}`); $('hGap').className = i.gap > 0.005 ? 'up' : i.gap < -0.005 ? 'down' : '';
  W('hSpeed', String(Math.round(i.kmh))); W('hGear', String(i.gear)); W('hDown', fmt(i.down)); $('hGas').style.height = i.gas * 100 + '%'; $('hBrake').style.height = i.brake * 100 + '%';
  const t = i.boosting ? 'Boost! Extra power from the battery.' : i.shot ? i.shot : i.brake > 0.1 ? `Braking at ${i.slow.toFixed(1)} g. Downforce helps the tyres bite.` : i.open && st.p.straight ? 'The flaps are locked flat, so there is less grip in the corners.' : i.open ? 'Flaps flat: less drag, more speed.' : i.turn > 1.2 ? `Cornering at ${i.turn.toFixed(1)} g. ${i.limit ? `The ${i.limit === 'rear' ? 'back' : 'front'} tyres are at their limit.` : 'Both ends gripping well.'}` : i.gas === 1 ? 'Full power out of the corner.' : '';
  if (t && $('finish').hidden && t !== say.t && (now - say.at > 1100 || t === i.shot || i.boosting)) { say = { t, at: now }; W('hSay', t); } drawMap(); if (sound.on) sound.set(i, !held);
}
function changed(warm = 8) {
  if (track?.on && !loading) { const k = st.circuit; leaveTrack(); st.race = false; waiting = k; }   // a new setup goes back to the tunnel to be measured, then straight out again
  dirty = true; clearAverages(warm); store.set('f1tunnel-setup', st.p); sync(); }
function look(k) { st.view = k; const g = { ...VIEWS[k][1] }; if (scene.w / scene.h < 1.7 && k === 'car') Object.assign(g, { w: 6.1, yaw: -0.32, pitch: 0.17, y: 0.6, x: 2.3 }); if (k === 'walk') setCut(false); else if (!st.cut) setCut(true); Object.assign(scene.goal, g); sync(); }
function setCut(v) { st.cut = v; scene.setCut(v); sync(); }
function toggle(k) { if (k in st.p) st.p[k] = !st.p[k]; else st[k] = !st[k]; air.roll = st.roll ? 1 : 0; air.wake = st.wake ? 0.3 : 0; changed(k === 'wake' || k === 'roll' ? 9 : 8); }
function challenges() { $('challenges').innerHTML = CHALLENGES.map(([id, t]) => `<li class="${st.done[id] ? 'done' : ''}">${t}</li>`).join(''); }
function paint() {
  const c = st.car.paint, [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); document.documentElement.style.setProperty('--paint', c); document.documentElement.style.setProperty('--on', r * 0.3 + g * 0.59 + b * 0.11 > 125 ? '#15171a' : '#fff');
  scene.livery(c, st.car.num || '7', st.car.name || ''); for (const e of $('paint').children) press(e, e.dataset.k === c); store.set('f1tunnel-car', st.car);
}
function controls() {
  const btns = (o, id) => $(id).innerHTML = Object.entries(o).map(([k, v]) => `<button data-k="${k}">${Array.isArray(v) ? v[0] : v}</button>`).join('');
  btns(MODES, 'modes'); btns(VIEWS, 'views'); $('presets').innerHTML = Object.keys(PRESETS).map(k => `<button data-k="${k}">${k}</button>`).join('');
  $('sliders').innerHTML = SLIDERS.map(([k, n, a, b, h]) => `<label for="${k}">${n}<output id="${k}O"></output><input type="range" id="${k}" min="${a}" max="${b}">${h ? `<small>${h}</small>` : ''}</label>`).join('');
  $('hats').innerHTML = [['none', 'Nothing', 'Nothing'], ...Object.entries(DAFT.THINGS).map(([k, t]) => [k, t.icon, t.name])].map(([k, t, n]) => `<button data-k="${k}" aria-label="${n}">${t}</button>`).join('');
  $('switches').innerHTML = SWITCHES.map(([k, n, h]) => `<button role="switch" id="${k}"><i></i><span><b>${n}</b><small>${h}</small></span></button>`).join('');
  $('paint').innerHTML = PAINTS.map((c, i) => `<button data-k="${c}" style="background:${c}" aria-label="${['Yellow', 'Red', 'Blue', 'Green', 'Pink', 'Silver'][i]}"></button>`).join('');
  $('cards').innerHTML = CARDS.map(([t, p, b, k]) => `<article><h3>${t}</h3><p>${p}</p><button data-k="${k}">${b}</button></article>`).join('');
  const on = (id, f) => $(id).addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) f(b.dataset.k); });
  on('modes', k => { st.mode = k; sync(); }); on('views', look); on('presets', k => { st.p = { ...CarGeo.DEFAULTS, ...PRESETS[k], hat: st.p.hat }; changed(); }); on('hats', k => { st.p.hat = k === 'none' ? '' : k; if (st.p.hat) noises.play(DAFT.THINGS[k].noise); changed(); }); on('paint', k => { st.car.paint = k; paint(); });
  for (const [k] of SLIDERS) $(k).addEventListener('input', e => { st.p[k] = +e.target.value; changed(); }); for (const [k] of SWITCHES) $(k).addEventListener('click', () => toggle(k));
  for (const [id, k] of [['num', 'num'], ['nam', 'name']]) { $(id).value = st.car[k]; $(id).addEventListener('input', e => { st.car[k] = e.target.value; paint(); }); }
  $('cut').onclick = () => setCut(!st.cut); $('wand').onclick = () => { st.wand = !st.wand; smoke.wand = null; sync(); }; $('arrows').onclick = () => { st.arrows = !st.arrows; sync(); labels(result); }; $('play').onclick = () => { st.run = !st.run; sync(); readout(); };
  $('restart').onclick = () => { air.reset(); clearAverages(9); }; $('speed').oninput = e => { st.speed = +e.target.value; $('speedOut').textContent = st.speed + ' km/h'; readout(); };
  btns(Object.fromEntries(Object.entries(CIRCUITS).map(([k, c]) => [k, c.name])), 'which'); on('which', k => track.on ? launch(k) : choose(k)); btns(Object.fromEntries(Object.entries(WEATHER).map(([k, c]) => [k, c.name])), 'sky'); on('sky', k => { setSky(k); if (track.on) launch(st.circuit); }); $('runLap').onclick = () => { st.race = false; track.on ? launch(st.circuit) : getOnTrack(st.circuit); };
  $('board').addEventListener('click', e => { const b = e.target.closest('button'), q = b && runs.find(q => q.id === +(b.dataset.use || b.dataset.race)); if (!q) return; if (b.dataset.use) { st.p = { ...q.m.p }; changed(); return; } st.rival = q === board()[0] ? null : q.id; drawBoard(); readout(); if (track.on) launch(st.circuit); });
  $('clear').onclick = () => { if ($('clear').textContent[0] === 'C') { $('clear').textContent = 'Tap again to clear'; return; } const L = board(); runs = runs.filter(q => !L.includes(q)); st.rival = null; store.set('f1tunnel-laps', runs); drawBoard(); readout(); };
  $('skip').onclick = () => { track.skip(); held = false; trackSync(); }; $('short').onclick = () => { st.short = !st.short; store.set('f1tunnel-short', st.short); launch(st.circuit); };
  $('race').onclick = () => launch(st.circuit, !st.race); $('raceIt').onclick = () => launch(st.circuit, true); $('jobGo').onclick = setJob; $('jobNext').onclick = () => nextJob(true); $('silly').onclick = () => { waiting = null; daft.open(); };
  { const b = $('boost'); b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* fine without */ } push(true); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => push(false)); b.addEventListener('contextmenu', e => e.preventDefault()); }
  for (const [k, v] of [['keydown', true], ['keyup', false]]) addEventListener(k, e => { if (e.key === ' ' && track.on && st.race && !st.logged && !/BUTTON|INPUT|SELECT/.test(e.target.tagName) | e.target.id === 'boost') { e.preventDefault(); push(v); } }); $('again').onclick = () => { $('finish').hidden = true; }; $('tune').onclick = () => { leaveTrack(); if (innerWidth <= 960) document.querySelector('.setup').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  $('res').onchange = e => detail(+e.target.value);
  on('cards', k => { leaveTrack(); if (k === 'pressure' || k === 'speed') { st.mode = k; look(k === 'speed' ? 'car' : 'rear'); } if (k === 'stall') { Object.assign(st.p, PRESETS['Stalled rear wing'], { straight: false }); changed(); st.mode = 'swirl'; look('rear'); } if (k === 'balance') { Object.assign(st.p, { fwMain: 7, fwFlap: 34, rwMain: 1, rwFlap: 6, straight: false }); changed(); st.mode = 'smoke'; look('car'); } if (k === 'straight') { if (!st.p.straight) toggle('straight'); st.mode = 'smoke'; look('rear'); } if (k === 'wake') { if (!st.wake) toggle('wake'); st.mode = 'speed'; look('car'); } if (k === 'floor') { st.mode = 'speed'; look('floor'); } scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  btns(CAMS, 'cams'); on('cams', k => { track.view = k; track.orbit = 0; track.snap = true; trackSync(); }); $('go').onclick = () => { st.race = false; return waiting ? (waiting = null, readout()) : getOnTrack(st.circuit); };
  $('back').onclick = () => leaveTrack(); $('swap').onclick = () => { launch(st.circuit === 'gp' ? 'speed' : 'gp'); }; $('noise').onclick = () => { try { sound.toggle(); } catch { /* no audio here */ } trackSync(); }; $('fast').onclick = () => { track.fast = track.fast > 1 ? 1 : 2; trackSync(); }; $('hold').onclick = () => { held = !held; if (held) sound.hush(); trackSync(); };
  const cv = $('tunnel'), pts = new Map(); let pinch = 0, tap = null;
  const at = e => { const r = cv.getBoundingClientRect(); return scene.pick(e.clientX - r.left, e.clientY - r.top); };
  cv.addEventListener('pointerdown', e => { if (daft.on) { if (!tap) tap = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; try { cv.setPointerCapture(e.pointerId); } catch { /* gone already */ } return; } pts.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch { /* gone already */ } if (st.wand && !track.on) smoke.wand = at(e); pinch = 0; });
  cv.addEventListener('pointermove', e => { if (daft.on) { if (tap && tap.id === e.pointerId) { const d = e.clientX - tap.x; tap.far += Math.abs(d) + Math.abs(e.clientY - tap.y); tap.x = e.clientX; tap.y = e.clientY; if (tap.far > 14) daft.turnBy(-d * 0.011); } return; } const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { const k = clamp(pinch / d, 0.8, 1.25); scene.goal.w = clamp(scene.goal.w * k, 1, 9); scene.goal.h = clamp(scene.goal.h * k, 0.4, 3.4); } pinch = d; return; }
    if (track.on) { track.orbit += dx * 0.006; return; } if (st.wand) { smoke.wand = at(e); return; } scene.goal.yaw = clamp(scene.goal.yaw - dx * 0.006, -2.6, 2.6); scene.goal.pitch = clamp(scene.goal.pitch + dy * 0.004, -0.03, 1.2); });
  const end = e => { if (tap && tap.id === e.pointerId) { if (daft.on && tap.far <= 14 && e.type === 'pointerup') daft.poke(); tap = null; } pts.delete(e.pointerId); pinch = 0; if (smoke) smoke.wand = null; }; for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, end);
  cv.addEventListener('keydown', e => { if (daft.on) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); daft.poke(); } return; } const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (!d) return; e.preventDefault(); scene.goal.yaw = clamp(scene.goal.yaw + d[0], -2.6, 2.6); scene.goal.pitch = clamp(scene.goal.pitch + d[1], -0.03, 1.2); });
}
function detail(res) { if (track?.on) leaveTrack(); st.res = res; air.setup(res, startField); air.setShape(CarGeo.build(st.p, open).parts); air.reset(); const { nx, ny } = gridSize(res); $('cells').textContent = (Math.round(nx * ny / 1000) * 1000).toLocaleString('en-GB'); clearAverages(5); cap = 9; busy = []; sync(); }
function fit() { const b = $('stage').getBoundingClientRect(); if (b.width && b.height) scene.resize(b.width, b.height, Math.min(devicePixelRatio || 1, phone ? 1.6 : 2) * sharp); }

/* ---------- main loop ---------- */
function feed(dt) {
  // feed the graphics chip as much air as it can handle, up to a comfortable slow-motion speed
  busy.push(dt); if (busy.length >= 24) { const m = busy.sort((a, b) => a - b)[12]; busy = []; const top = 2.4 * air.res / AIR.U / 60; if (m < 21) cap = Math.min(top, cap * 1.25 + 1); else if (m > 27) cap = Math.max(3, cap * 0.75); if (m > 45 && cap <= 3 && air.res > 80 && !daft.on && ++slowFrames > 2) detail(80); }
}
let push5 = null, daftDirty = false, daftAt = 0;
function daftFrame(dt, now, forced) {
  daft.frame(Math.min(0.05, dt / 1000)); if (!daft.on) return; if (!forced) feed(dt); if (daftDirty && (now - daftAt > 70 || forced)) { daftAt = now; daftDirty = false; air.setShape(daft.parts()); }
  const n = Math.max(1, Math.round(+forced || Math.min(cap, 2.4 * air.res / AIR.U * dt / 1000)) | 1); air.step(n); air.requestForces(n); smoke.advance(n);
  for (const s of air.collectForces()) { const d = s.steps * AIR.U / air.res; push5.dist += d; if (push5.dist > 4) { push5.w += d; push5.v += s.drag[5] * d; } } if (air.broken) { air.broken = false; air.reset(true); }
  if (push5.w > 5 && daft.state === 'sit' && !daft.parade) { daft.result(push5.v / push5.w, BASE[air.res].rd); push5.w *= 0.5; push5.v *= 0.5; }
  scene.ease = 1 - Math.exp(-dt / 170); scene.render(0, n * AIR.U / air.res, 1, phone ? 1024 : 2048);
}
function frame(now, forced) {
  if (!forced) requestAnimationFrame(frame);
  const dt = clamp(now - last, 1, 100); last = now; avgMs += (dt - avgMs) * 0.06;
  if (!seen && !forced && !waiting) return;   // nothing to draw while the picture is scrolled out of sight
  if (daft.on) return daftFrame(dt, now, forced);
  if (track.on) {
    if (!held) track.update(dt / 1000); track.still = held; track.render(); hud(now);
    if (!forced && !held) { pace.push(dt); if (pace.length >= 45) { const m = pace.sort((a, b) => a - b)[22]; pace = []; if (paced >= 0 && m > 24) { if (paced && m > paced * 0.94) { sharp = 1; paced = -1; fit(); } else if (sharp > 0.55) { paced = m; sharp *= 0.82; fit(); } else { paced = -1; scene.film.blurOn = false; } } } }   // keep it smooth: soften the picture, unless that doesn't help (a phone in Low Power Mode is held at 30 frames a second)
    return;
  }
  if (!forced && st.run) feed(dt);
  const want = st.p.straight ? 1 : 0; if (open !== want) { open = want > open ? Math.min(1, open + dt / 450) : Math.max(0, open - dt / 450); dirty = true; }
  if (dirty && (now - lastShape > 70 || forced)) { lastShape = now; dirty = false; const parts = CarGeo.build(st.p, open).parts; air.setShape(parts); scene.shape(st.p, open); }
  let n = 0;
  if (st.run) { n = Math.round(+forced || Math.min(cap, 2.4 * air.res / AIR.U * dt / 1000)); n = Math.max(1, n | 1); air.step(n); air.requestForces(n); smoke.advance(n); addForces(air.collectForces()); rate += (n * AIR.U / air.res / dt * 1000 - rate) * 0.04; if (air.broken) { air.broken = false; air.reset(); clearAverages(5); } }
  scene.ease = 1 - Math.exp(-dt / 170); scene.render(Object.keys(MODES).indexOf(st.mode), n * AIR.U / air.res, st.roll, phone ? 1024 : 2048); placeTags();
}
function boot(saved) {
  try { scene = new Scene($('tunnel'), () => fail('The graphics chip dropped out. Reload the page to restart the tunnel.')); air = new AirSim(scene.gl); }
  catch (e) { console.error(e); fail("This browser can't run the airflow. It needs WebGL 2 graphics. Try an up-to-date Safari, Chrome or Edge."); return; }
  if (saved && saved.p) { Object.assign(st.p, saved.p); for (const k of ['wake', 'roll', 'mode', 'speed']) if (k in saved) st[k] = saved[k]; }
  air.roll = st.roll ? 1 : 0; air.wake = st.wake ? 0.3 : 0; clearAverages(3); controls(); challenges(); fit(); $('speed').value = st.speed; $('speedOut').textContent = st.speed + ' km/h';
  scene.shape(st.p, 0); detail(st.res); smoke = new Smoke(air, phone ? [320, 256] : [512, 384]); smoke.advance(400, true); for (let i = 0; i < 36; i++) smoke.advance(Math.round(3.2 * air.res)); 
  daft = new Daft(scene, store, noises, {
    shape: () => { daftDirty = true; push5 = { dist: 0, w: 0, v: 0 }; }, opened: () => { if (track.on) leaveTrack(); if (!st.run) st.run = true; setCut(false); $('tags').innerHTML = ''; $('tags').data = null; for (const k of [1, 3, 4, 'drag']) scene.setArrow(k, 0, 0, 0); air.roll = 1; air.wake = 0; air.setShape([]); air.alone(true); air.reset(true); smoke.wand = null; st.wand = false; fit(); const tall = innerHeight > innerWidth; Object.assign(scene.goal, { x: 2.2, y: tall ? 0.62 : 0.8, w: tall ? 2.5 : 4.4, h: tall ? 3 : 2.5, yaw: -0.24, pitch: 0.07 }); },
    closed: () => { air.alone(false); air.roll = st.roll ? 1 : 0; air.wake = st.wake ? 0.3 : 0; air.setShape(CarGeo.build(st.p, open).parts); air.reset(); clearAverages(8); look('car'); Object.assign(scene.view, scene.goal); fit(); sync(); readout(); },
    ride: id => { st.p.hat = id; changed(); }, tested: n => { if (n >= 10 && !st.done.daft) { st.done.daft = true; store.set('f1tunnel-challenges', st.done); challenges(); } } });
  track = new Track(scene); scene.sheet(air, smoke); setCut(true); paint(); look('car'); Object.assign(scene.view, scene.goal); document.fonts?.ready.then(paint);
  addEventListener('resize', () => { fit(); }); st.job = store.get('f1tunnel-job', null); if (typeof st.jobs !== 'object' || Array.isArray(st.jobs)) st.jobs = {}; nextJob();
  new IntersectionObserver(q => { seen = q[q.length - 1].isIntersecting; }).observe($('stage')); document.addEventListener('visibilitychange', () => { sound.rest(document.hidden); noises.rest(document.hidden); push(false); });
  new ResizeObserver(fit).observe($('stage'));
  window.tunnel = { st, scene, board, daft, noises, get loading() { return loading; }, get waiting() { return waiting; }, track, launch, getOnTrack, setHeld: v => { held = v; },  air, smoke, frame, readout, measure, progress, get acc() { return acc; } };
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

const hot = self.claude?.hot; hot?.snapshot?.(() => ({ p: st.p, wake: st.wake, roll: st.roll, mode: st.mode, speed: st.speed })); if (hot?.ready) hot.ready(boot); else boot(hot?.data);
