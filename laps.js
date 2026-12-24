/* A simple lap: corners limited by grip, straights by power and drag, for a 2026-style car. */
const CAR = { mass: 768, rho: 1.225, g: 9.81, front: 0.46 };   // front: the share of the weight on the front tyres
// engine plus electric motor; the 2026 rules fade the electric part out between 290 and 345 km/h
function power(v) { const k = v * 3.6; return 1000 * 0.93 * (400 + Math.max(0, Math.min(350, k < 340 ? 1800 - 5 * k : 6900 - 20 * k))); }
function topSpeed(CdA) { let a = 30, b = 160; for (let i = 0; i < 40; i++) { const v = (a + b) / 2; if (power(v) > (0.5 * CAR.rho * CdA * v * v + 0.012 * 810 * CAR.g) * v) a = v; else b = v; } return a * 3.6; }
/* Speed at every point of a flying lap. ClA and CdA are with the flaps up; CdS is the drag with them flat on the straights; front is the share of downforce on the front tyres.
   Tyres give more grip with more load, but less and less for each extra kilo. If the downforce doesn't match the weight front to back, one end runs out of grip first and holds the car back. */
function lapProfile({ ClA, CdA, CdS, front }, track) {
  const m = 810, mu = 1.8, p = 0.7, W0 = m * CAR.g, wf = CAR.front, { ds, pts, flat } = track, n = pts.length, lim = new Float64Array(n), cd = new Float64Array(n), zone = new Uint8Array(n), vmax = {};
  const load = v2 => 0.5 * CAR.rho * v2 * ClA / W0, grip = s => mu * CAR.g * (1 + s) ** p;
  const turn = s => { const a = Math.max(0.05, 1 + s * front / wf) ** p, b = Math.max(0.05, 1 + s * (1 - front) / (1 - wf)) ** p; return mu * CAR.g * (0.7 * Math.min(a, b) + 0.3 * (wf * a + (1 - wf) * b)); };
  const drive = s => 0.75 * grip(s) * Math.min(1.1, (1 - wf + s * (1 - front)) / (1 + s) / (1 - wf));
  for (let i = 0; i < n; i++) {
    const { k, L, u } = pts[i]; lim[i] = 1e9;
    if (k) { if (!vmax[k]) { const r = 1 / Math.abs(k); let v2 = mu * CAR.g * r; for (let j = 0; j < 60; j++) v2 = turn(load(Math.min(v2, 14400))) * r; vmax[k] = Math.min(Math.sqrt(v2), 120); } lim[i] = vmax[k]; }
    zone[i] = !k && L >= flat && u > 40 && u < L - 100 ? 1 : 0; cd[i] = zone[i] ? CdS : CdA;
  }
  const v = new Float64Array(n); let st = 0; for (let i = 1; i < n; i++) if (lim[i] < lim[st]) st = i;
  let u = lim[st];
  for (let k = 0; k < 2 * n; k++) { const i = (st + k) % n, q = 0.5 * CAR.rho * u * u; u = Math.min(lim[i], Math.sqrt(Math.max(1, u * u + 2 * (Math.min(power(u) / Math.max(u, 5) / m, drive(load(u * u))) - (q * cd[i] + 0.012 * W0) / m) * ds))); v[i] = u; }
  u = v[st];
  for (let k = 0; k < 2 * n; k++) { const i = ((st - k) % n + n) % n; u = Math.min(v[i], u); v[i] = u; u = Math.sqrt(u * u + 2 * (grip(load(u * u)) + 0.5 * CAR.rho * u * u * CdA / m) * ds); }
  const t = new Float64Array(n + 1); let corners = 0; for (let i = 0; i < n; i++) { t[i + 1] = t[i] + ds / v[i]; if (pts[i].c) corners += ds / v[i]; }
  return { v, t, zone, time: t[n], corners, straights: t[n] - corners };
}
