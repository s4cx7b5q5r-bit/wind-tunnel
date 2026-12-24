/* A simple lap: corners limited by grip, straights by power and drag, for a 2026-style car. */
const CAR = { mass: 768, rho: 1.225, g: 9.81, front: 0.46 };   // front: the share of the weight on the front tyres
// weather: grip is a multiplier on the tyres; wind is in m/s, blowing towards the angle `to` (radians on the map)
const WEATHER = { dry: { name: 'Dry', grip: 1, wind: 0, to: 0 }, rain: { name: 'Rain', grip: 0.7, wind: 0, to: 0 }, wind: { name: 'Windy', grip: 1, wind: 14, to: 0 } };
// engine plus electric motor; the 2026 rules fade the electric part out between 290 and 345 km/h
function power(v) { const k = v * 3.6; return 1000 * 0.93 * (400 + Math.max(0, Math.min(350, k < 340 ? 1800 - 5 * k : 6900 - 20 * k))); }
function topSpeed(CdA) { let a = 30, b = 160; for (let i = 0; i < 40; i++) { const v = (a + b) / 2; if (power(v) > (0.5 * CAR.rho * CdA * v * v + 0.012 * 810 * CAR.g) * v) a = v; else b = v; } return a * 3.6; }
const BOOST = { kW: 600, secs: 12, refill: 0.8 };   // extra power, how long a full battery lasts, and how fast braking tops it up
/* What limits the car at every point of the track. ClA and CdA are with the flaps up; CdS is the drag with them flat on the straights; front is the share of downforce on the front tyres.
   Tyres give more grip with more load, but less and less for each extra kilo. If the downforce doesn't match the weight front to back, one end runs out of grip first and holds the car back. */
function carOn({ ClA, CdA, CdS, front }, track, sky = 'dry') {
  const m = 810, wx = WEATHER[sky] || WEATHER.dry, mu = 1.8 * wx.grip, p = 0.7, W0 = m * CAR.g, wf = CAR.front, { ds, pts, flat } = track, n = pts.length, lim = new Float64Array(n), cd = new Float64Array(n), zone = new Uint8Array(n), head = new Float64Array(n), vmax = {};
  const load = a => 0.5 * CAR.rho * a * a * ClA / W0, grip = s => mu * CAR.g * (1 + s) ** p;   // a: speed through the air
  const turn = s => { const a = Math.max(0.05, 1 + s * front / wf) ** p, b = Math.max(0.05, 1 + s * (1 - front) / (1 - wf)) ** p; return mu * CAR.g * (0.7 * Math.min(a, b) + 0.3 * (wf * a + (1 - wf) * b)); };
  const drive = s => 0.75 * grip(s) * Math.min(1.1, (1 - wf + s * (1 - front)) / (1 + s) / (1 - wf));
  for (let i = 0; i < n; i++) {
    const { k, L, u } = pts[i]; lim[i] = 1e9; if (wx.wind) { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]; head[i] = -wx.wind * Math.cos(Math.atan2(b.z - a.z, b.x - a.x) - wx.to); }
    if (k) { const key = wx.wind ? i : k; if (!vmax[key]) { const r = 1 / Math.abs(k); let v = Math.sqrt(mu * CAR.g * r); for (let j = 0; j < (wx.wind ? 30 : 60); j++) v = Math.min(120, Math.sqrt(turn(load(Math.min(v + head[i], 120))) * r)); vmax[key] = v; } lim[i] = vmax[key]; }
    zone[i] = !k && L >= flat && u > 40 && u < L - 100 ? 1 : 0; cd[i] = zone[i] ? CdS : CdA;
  }
  // pull in m/s2 at point i and speed u, with any extra power in watts
  const pull = (i, u, extra = 0) => { const a = u + head[i]; return Math.min((power(u) + extra) / Math.max(u, 5) / m, drive(load(a))) - (0.5 * CAR.rho * a * a * cd[i] + 0.012 * W0) / m; };
  const stop = (i, u) => { const a = u + head[i]; return grip(load(a)) + 0.5 * CAR.rho * a * a * CdA / m; };
  let st = 0; for (let i = 1; i < n; i++) if (lim[i] < lim[st]) st = i;
  // the fastest you can be going and still make the next corner
  const cap = Float64Array.from(lim, v => Math.min(v, 130)); let u = cap[st]; for (let k = 0; k < 2 * n; k++) { const i = ((st - k) % n + n) % n; u = Math.min(cap[i], u); cap[i] = u; u = Math.sqrt(u * u + 2 * stop(i, u) * ds); }
  return { n, ds, cap, zone, head, pull, st, step: (i, u, extra) => Math.min(cap[(i + 1) % n], Math.sqrt(Math.max(1, u * u + 2 * pull(i, u, extra) * ds))) };
}
/* Speed at every point of a flying lap. */
function lapProfile(m, track, sky) {
  const car = carOn(m, track, sky), { n, ds, cap, zone, st } = car, v = new Float64Array(n), t = new Float64Array(n + 1); let u = cap[st], corners = 0;
  for (let k = 0; k < 2 * n; k++) { const i = (st + k) % n; v[i] = u; u = car.step(i, u); }
  for (let i = 0; i < n; i++) { t[i + 1] = t[i] + ds / v[i]; if (track.pts[i].c) corners += ds / v[i]; }
  return { v, t, zone, car, time: t[n], corners, straights: t[n] - corners };
}
if (typeof module !== 'undefined') module.exports = { CAR, WEATHER, BOOST, power, topSpeed, carOn, lapProfile };
