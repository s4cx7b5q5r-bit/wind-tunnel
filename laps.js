/* A simple lap: corners limited by grip, straights by power and drag, for a 2026-style car. */
const CAR = { mass: 768, rho: 1.225, g: 9.81 };
const TRACKS = {
  street: [['s', 420], ['c', 22, 70], ['s', 480], ['c', 60, 140], ['s', 90], ['c', 40, 70], ['s', 140], ['c', 20, 55], ['s', 70], ['c', 10, 45], ['s', 60], ['c', 20, 60], ['s', 140], ['c', 16, 45], ['s', 620], ['c', 18, 55], ['s', 240], ['c', 50, 80], ['s', 110], ['c', 35, 110], ['s', 90], ['c', 15, 65], ['s', 70], ['c', 20, 50], ['s', 300]],
  speed: [['s', 1300], ['c', 16, 80], ['s', 350], ['c', 350, 450], ['s', 560], ['c', 15, 75], ['s', 340], ['c', 26, 60], ['s', 180], ['c', 22, 50], ['s', 1050], ['c', 22, 70], ['s', 1150], ['c', 45, 130]],
};
// engine plus electric motor; the 2026 rules fade the electric part out between 290 and 345 km/h
function power(v) { const k = v * 3.6; return 1000 * 0.93 * (400 + Math.max(0, Math.min(350, k < 340 ? 1800 - 5 * k : 6900 - 20 * k))); }
function topSpeed(CdA) { let a = 30, b = 160; for (let i = 0; i < 40; i++) { const v = (a + b) / 2; if (power(v) > (0.5 * CAR.rho * CdA * v * v + 0.012 * 810 * CAR.g) * v) a = v; else b = v; } return a * 3.6; }
// ClA and CdA with the flaps up; CdS is the drag with the flaps open on the straights
function lapTime(ClA, CdA, CdS, segs) {
  const m = 810, mu = 1.9, LS = 0.5, ds = 2, W0 = m * CAR.g, grip = N => mu * Math.pow(W0, 1 - LS) * Math.pow(N, LS), lim = [], cd = [];
  for (const sg of segs) {
    const c = sg[0] === 'c', L = c ? sg[2] : sg[1]; let vl = 1e9;
    if (c) { let v2 = mu * CAR.g * sg[1]; for (let i = 0; i < 40; i++) v2 = grip(W0 + 0.5 * CAR.rho * ClA * v2) * sg[1] / m; vl = Math.min(Math.sqrt(v2), 120); }
    for (let x = 0; x < L; x += ds) { lim.push(vl); cd.push(!c && L >= 300 && x > 40 && x < L - 100 ? CdS : CdA); }
  }
  const n = lim.length, v = new Float64Array(n); let st = 0; for (let i = 1; i < n; i++) if (lim[i] < lim[st]) st = i;
  let u = lim[st];
  for (let k = 0; k < 2 * n; k++) { const i = (st + k) % n, q = 0.5 * CAR.rho * u * u; u = Math.min(lim[i], Math.sqrt(Math.max(1, u * u + 2 * (Math.min(power(u) / Math.max(u, 5), grip(W0 + q * ClA) * 0.75) - q * cd[i] - 0.012 * W0) / m * ds))); v[i] = u; }
  u = v[st];
  for (let k = 0; k < 2 * n; k++) { const i = ((st - k) % n + n) % n; u = Math.min(v[i], u); const q = 0.5 * CAR.rho * u * u; v[i] = u; u = Math.sqrt(u * u + 2 * (grip(W0 + q * ClA) + q * CdA) / m * ds); }
  let t = 0; for (let i = 0; i < n; i++) t += ds / v[i]; return t;
}
