/* A simple lap: corners limited by grip, straights by power and drag, for a 2026-style car. */
const CAR = { mass: 768, rho: 1.225, g: 9.81 };
// engine plus electric motor; the 2026 rules fade the electric part out between 290 and 345 km/h
function power(v) { const k = v * 3.6; return 1000 * 0.93 * (400 + Math.max(0, Math.min(350, k < 340 ? 1800 - 5 * k : 6900 - 20 * k))); }
function topSpeed(CdA) { let a = 30, b = 160; for (let i = 0; i < 40; i++) { const v = (a + b) / 2; if (power(v) > (0.5 * CAR.rho * CdA * v * v + 0.012 * 810 * CAR.g) * v) a = v; else b = v; } return a * 3.6; }
// Speed at every point of a flying lap. ClA and CdA are with the flaps up; CdS is the drag with the flaps open on the straights.
function lapProfile(ClA, CdA, CdS, track) {
  const m = 810, mu = 1.9, LS = 0.5, W0 = m * CAR.g, { ds, pts } = track, n = pts.length, grip = N => mu * Math.pow(W0, 1 - LS) * Math.pow(N, LS), lim = new Float64Array(n), cd = new Float64Array(n), zone = new Uint8Array(n), vmax = {};
  for (let i = 0; i < n; i++) {
    const { k, L, u } = pts[i]; lim[i] = 1e9;
    if (k) { if (!vmax[k]) { const r = 1 / Math.abs(k); let v2 = mu * CAR.g * r; for (let j = 0; j < 40; j++) v2 = grip(W0 + 0.5 * CAR.rho * ClA * v2) * r / m; vmax[k] = Math.min(Math.sqrt(v2), 120); } lim[i] = vmax[k]; }
    zone[i] = !k && L >= 300 && u > 40 && u < L - 100 ? 1 : 0; cd[i] = zone[i] ? CdS : CdA;
  }
  const v = new Float64Array(n); let st = 0; for (let i = 1; i < n; i++) if (lim[i] < lim[st]) st = i;
  let u = lim[st];
  for (let k = 0; k < 2 * n; k++) { const i = (st + k) % n, q = 0.5 * CAR.rho * u * u; u = Math.min(lim[i], Math.sqrt(Math.max(1, u * u + 2 * (Math.min(power(u) / Math.max(u, 5), grip(W0 + q * ClA) * 0.75) - q * cd[i] - 0.012 * W0) / m * ds))); v[i] = u; }
  u = v[st];
  for (let k = 0; k < 2 * n; k++) { const i = ((st - k) % n + n) % n; u = Math.min(v[i], u); const q = 0.5 * CAR.rho * u * u; v[i] = u; u = Math.sqrt(u * u + 2 * (grip(W0 + q * ClA) + q * CdA) / m * ds); }
  const t = new Float64Array(n + 1); for (let i = 0; i < n; i++) t[i + 1] = t[i] + ds / v[i];
  return { v, t, zone, time: t[n] };
}
const lapTime = (ClA, CdA, CdS, track) => lapProfile(ClA, CdA, CdS, track).time;
