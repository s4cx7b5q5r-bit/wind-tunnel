/* ---------- Car shape: side profile in metres, ground at y = 0, air flows +x ---------- */
const CarGeo = (() => {
  const D2R = Math.PI / 180;
  // Upside-down wing section (cambered NACA 4-digit style), closed polygon, leading edge at the origin
  function section(chord, camber, thick, n) {
    const p = 0.4, lower = [], upper = [];
    for (let i = 0; i <= n; i++) {
      const x = (1 - Math.cos(i / n * Math.PI)) / 2;
      const yt = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
      const yc = x < p ? camber / (p * p) * (2 * p * x - x * x) : camber / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x);
      const th = Math.atan(x < p ? 2 * camber / (p * p) * (p - x) : 2 * camber / ((1 - p) ** 2) * (p - x));
      lower.push([(x - yt * Math.sin(th)) * chord, -(yc + yt * Math.cos(th)) * chord]);
      upper.push([(x + yt * Math.sin(th)) * chord, -(yc - yt * Math.cos(th)) * chord]);
    }
    return lower.concat(upper.reverse());
  }
  const rot = (pts, ox, oy, deg) => {
    const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
    return pts.map(([x, y]) => [ox + (x - ox) * c - (y - oy) * s, oy + (x - ox) * s + (y - oy) * c]);
  };
  const put = (poly, x, y, deg) => rot(poly.map(([a, b]) => [a + x, b + y]), x, y, deg);
  const along = (x, y, deg, u, v) => {
    const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
    return [x + u * c - v * s, y + u * s + v * c];
  };
  // A main plane with slotted flaps stepping up behind it
  function stack(x, y, els, angles, gap, overlap) {
    const out = [];
    let px = x, py = y;
    els.forEach((e, i) => {
      out.push({ poly: put(section(e.c, e.m, e.t, 22), px, py, angles[i]), x: px, y: py, a: angles[i], c: e.c });
      [px, py] = along(px, py, angles[i], e.c - overlap, gap);
    });
    return out;
  }

  const AXLE = { front: 0.98, rear: 4.38, r: 0.355 };
  const DEFAULTS = { fwMain: 3, fwFlap: 22, rwMain: 6, rwFlap: 24, straight: false, gurney: false, ride: 45, rake: 0.9, hat: '' };
  const TK = Math.tan(12.5 * D2R);
  const FLOOR = { x0: 1.42, kick: 3.88, x1: 4.78, th: 0.05 };

  // open: 0 = corner mode (flaps up), 1 = straight mode (flaps flat)
  function wings(p, open) {
    const parts = [];
    const f = stack(-0.3, 0.12, [{ c: 0.5, m: 0.05, t: 0.11 }, { c: 0.3, m: 0.06, t: 0.12 }], [p.fwMain, p.fwMain + p.fwFlap], 0.03, 0.05);
    const ff = f[1];
    f[1].poly = rot(ff.poly, ff.x, ff.y, -open * Math.max(0, p.fwMain + p.fwFlap - 4));
    parts.push({ comp: 1, el: 0, poly: f[0].poly }, { comp: 1, el: 1, poly: f[1].poly });
    const a2 = p.rwMain + p.rwFlap, a3 = a2 + 11;
    const r = stack(4.52, 0.735, [{ c: 0.36, m: 0.06, t: 0.12 }, { c: 0.21, m: 0.06, t: 0.13 }, { c: 0.18, m: 0.05, t: 0.13 }], [p.rwMain, a2, a3], 0.03, 0.04);
    const last = r[2], [tx, ty] = along(last.x, last.y, last.a, last.c, 0);
    const swing = -open * Math.max(0, (a2 + a3) / 2 - 1);
    let gurney = null;
    if (p.gurney) {
      const [bx, by] = along(tx, ty, last.a, -0.02, 0), [cx, cy] = along(tx, ty, last.a, 0, 0.045), [dx, dy] = along(tx, ty, last.a, -0.02, 0.045);
      gurney = [[bx, by], [tx, ty], [cx, cy], [dx, dy]];
    }
    parts.push({ comp: 4, el: 0, poly: r[0].poly });
    for (let i = 1; i < 3; i++) parts.push({ comp: 4, el: i, poly: rot(r[i].poly, tx, ty, swing) });
    if (gurney) parts.push({ comp: 4, el: 3, poly: rot(gurney, tx, ty, swing) });
    return parts;
  }

  // underside height of the floor at x
  function floorY(p, x) {
    const h0 = p.ride / 1000, s = Math.tan(p.rake * D2R), base = h0 + (x - FLOOR.x0) * s;
    let y = base;
    if (x < FLOOR.x0 + 0.35) { const t = 1 - (x - FLOOR.x0) / 0.35; y += 0.075 * t * t; }
    if (x > FLOOR.kick) { const t = x - FLOOR.kick; y += t < 0.25 ? 0.5 * t * t / 0.25 * TK : (t - 0.125) * TK; }
    return y;
  }
  // top line of the bodywork on the centreline
  const TOP = [[0.1, 0.405], [0.14, 0.435], [0.28, 0.465], [0.55, 0.51], [0.9, 0.55], [1.3, 0.585], [1.75, 0.635], [1.98, 0.655], [2.05, 0.65],
    [2.14, 0.615], [2.24, 0.64], [2.34, 0.70], [2.46, 0.715], [2.56, 0.705], [2.62, 0.745], [2.7, 0.83], [2.8, 0.885], [2.94, 0.9], [3.2, 0.865], [3.55, 0.775], [3.95, 0.65], [4.3, 0.535], [4.55, 0.455], [4.7, 0.415]];
  function body(p) {
    const lift = (x) => (p.ride / 1000 - 0.045) + (x - 1.42) * (Math.tan(p.rake * D2R) - Math.tan(0.9 * D2R));
    const out = TOP.map(([x, y]) => [x, y + (x > 1 ? lift(x) : lift(x) * 0)]);
    out.push([4.78, floorY(p, 4.78) + 0.045], [4.78, floorY(p, 4.78) + 0.02]);
    for (let x = 4.6; x > FLOOR.x0; x -= 0.15) out.push([x, floorY(p, x) + FLOOR.th * 0.6]);
    out.push([1.42, 0.17], [1.36, 0.22], [1.24, 0.30], [0.98, 0.35], [0.55, 0.375], [0.3, 0.375], [0.14, 0.38]);
    return out;
  }
  function floor(p) {
    const lo = [], hi = [];
    for (let i = 0; i <= 48; i++) { const x = FLOOR.x0 + (FLOOR.x1 - FLOOR.x0) * i / 48; const y = floorY(p, x); lo.push([x, y]); hi.push([x, y + FLOOR.th * Math.min(1, 0.35 + i / 4)]); }
    return lo.concat(hi.reverse());
  }
  function build(p, open) {
    if (open === undefined) open = p.straight ? 1 : 0;
    return { parts: [{ comp: 3, poly: floor(p) }, { comp: 2, poly: body(p) }, ...wings(p, open), ...(p.hat && typeof DAFT !== 'undefined' && DAFT.THINGS[p.hat] ? DAFT.parts(p.hat, DAFT.ride(p.hat)) : [])] };
  }
  return { build, wings, body, floor, floorY, DEFAULTS, AXLE, FLOOR, TOP };
})();

/* ---------- Turn the shape into grid cells ---------- */
const GRID = { X0: -1.5, len: 9.6, hgt: 2.8 };
function gridSize(res) { return { nx: Math.round(GRID.len * res), ny: Math.round(GRID.hgt * res) + 1 }; }
// 0 air, 1 front wing, 2 body, 3 floor, 4 rear wing, 10 road. Scanline fill with 4 sub-rows, a cell is solid when half covered.
function rasterise(parts, res) {
  const { nx, ny } = gridSize(res), out = new Uint8Array(nx * ny), cov = new Float32Array(nx);
  for (let i = 0; i < nx; i++) out[i] = 10;
  for (const part of parts) {
    const P = part.poly.map(([x, y]) => [(x - GRID.X0) * res, y * res]);   // cell i spans [i, i+1], row j spans [j-1, j]
    let lo = 1e9, hi = -1e9; for (const q of P) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }
    for (let j = Math.max(1, Math.floor(lo) + 1); j <= Math.min(ny - 2, Math.floor(hi) + 1); j++) {
      cov.fill(0); let a0 = nx, a1 = 0;
      for (let s = 0; s < 4; s++) {
        const y = j - 1 + (s + 0.5) / 4, xs = [];
        for (let k = 0, m = P.length - 1; k < P.length; m = k++) {
          const [x1, y1] = P[m], [x2, y2] = P[k];
          if ((y1 > y) !== (y2 > y)) xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const l = Math.max(1, xs[k]), r = Math.min(nx - 1.01, xs[k + 1]);
          for (let i = Math.floor(l); i <= Math.floor(r); i++) { cov[i] += Math.max(0, Math.min(r, i + 1) - Math.max(l, i)) / 4; a0 = Math.min(a0, i); a1 = Math.max(a1, i); }
        }
      }
      for (let i = a0; i <= a1; i++) if (cov[i] >= 0.5 && !out[j * nx + i]) out[j * nx + i] = part.comp;
    }
  }
  // plug single-cell pockets that air can't flow through
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = j * nx + i; if (out[c]) continue;
    const l = out[c - 1], r = out[c + 1], d = out[c - nx], u = out[c + nx];
    if ((l > 0) + (r > 0) + (d > 0) + (u > 0) >= 3) out[c] = [l, r, u, d].find(v => v && v !== 10) || 2;
  }
  return out;
}
if (typeof module !== 'undefined') module.exports = { CarGeo, GRID, gridSize, rasterise };
