/* The two made-up circuits. Each is a loop of corner points [x, z, corner radius] in metres, driven in order. The lap model and the 3D world both use these. */
const CIRCUITS = {
  street: { name: 'Street circuit', width: 11, points: [
    [560, 0, 34], [60, 0, 26], [20, 34, 26], [-330, 34, 24], [-352, -70, 26], [-520, -92, 15], [-500, -250, 40],
    [-250, -300, 60], [-190, -440, 36], [40, -520, 70], [190, -500, 18], [215, -400, 13], [120, -350, 13], [120, -250, 20], [330, -190, 62], [380, -110, 42], [570, -130, 24]] },
  speed: { name: 'Fast circuit', width: 14, points: [
    [1010, 0, 30], [-430, 0, 17], [-462, 42, 18], [-900, 42, 420], [-1080, -470, 460], [-880, -790, 17], [-820, -765, 17], [-560, -890, 24], [-420, -720, 22],
    [250, -650, 24], [300, -600, 24], [380, -625, 26], [1230, -540, 32]] },
};
// fillet the corners: gives straights and arcs, then evenly spaced points a couple of metres apart
function buildCircuit(c) {
  const P = c.points, n = P.length, T = [], segs = [];
  for (let i = 0; i < n; i++) {
    const [ax, az] = P[(i + n - 1) % n], [x, z, r] = P[i], [bx, bz] = P[(i + 1) % n];
    const h0 = Math.atan2(z - az, x - ax), h1 = Math.atan2(bz - z, bx - x), turn = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)), t = r * Math.tan(Math.abs(turn) / 2);
    T.push({ h0, h1, turn, t, r, ix: x - t * Math.cos(h0), iz: z - t * Math.sin(h0), ox: x + t * Math.cos(h1), oz: z + t * Math.sin(h1) });
  }
  // the lap starts part-way down the first straight, which runs from point 0 to point 1
  for (let i = 0; i < n; i++) { const a = T[i], b = T[(i + 1) % n], L = Math.hypot(b.ix - a.ox, b.iz - a.oz) * (Math.cos(a.h1) * (b.ix - a.ox) + Math.sin(a.h1) * (b.iz - a.oz) >= 0 ? 1 : -1);
    segs.push({ x: a.ox, z: a.oz, h: a.h1, L, k: 0 }); segs.push({ x: b.ix, z: b.iz, h: b.h0, L: b.r * Math.abs(b.turn), k: Math.sign(b.turn) / b.r }); }
  const start = segs[0].L * 0.42, len = segs.reduce((q, s) => q + s.L, 0), N = Math.round(len / 2), ds = len / N, pts = [];
  let i = 0, base = 0;
  for (let j = 0; j < N; j++) {
    let s = (start + j * ds) % len; if (s < base) { i = 0; base = 0; } while (s >= base + segs[i].L) { base += segs[i].L; i++; if (i === segs.length) { i = 0; base = 0; s -= len; s = Math.max(0, s); } }
    const g = segs[i], u = s - base, h = g.h + g.k * u;
    pts.push(g.k ? { x: g.x + (Math.sin(h) - Math.sin(g.h)) / g.k, z: g.z - (Math.cos(h) - Math.cos(g.h)) / g.k, k: g.k, L: g.L, u } : { x: g.x + Math.cos(h) * u, z: g.z + Math.sin(h) * u, k: 0, L: g.L, u });
  }
  return { ...c, segs, len, ds, pts };
}
const TRACKS = {}; for (const k in CIRCUITS) TRACKS[k] = buildCircuit(CIRCUITS[k]);
