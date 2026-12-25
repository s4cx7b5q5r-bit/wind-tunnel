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
  const DEFAULTS = { fwMain: 3, fwFlap: 24, rwMain: 6, rwFlap: 24, straight: false, gurney: false, ride: 30, rake: 0.6 };   // ride: gap under the front of the floor in millimetres, at speed; rake: nose-down tilt in degrees
  const FLOOR = { x0: 1.42, kick: 3.88, x1: 4.78, th: 0.05, ramp: 12.5 }, PIVOT = 1.77, GAP = 0.03, BASE_RIDE = 0.04, BASE_RAKE = 0.6;

  // GAP: air close to a surface is thicker here than at full size and speed, so the gap under the floor is drawn 30 mm wider to let the same share of air through
  // the whole car sinks, rises and tilts together
  const heave = (p, x) => p.ride / 1000 + GAP - BASE_RIDE + (x - PIVOT) * (Math.tan(p.rake * D2R) - Math.tan(BASE_RAKE * D2R));
  // open: 0 = corner mode (flaps up), 1 = straight mode (flaps flat)
  function wings(p, open) {
    const parts = [], dy = heave(p, 0.1), tilt = -(p.rake - BASE_RAKE), a1 = p.fwMain + p.fwFlap * 0.55, a4 = p.fwMain + p.fwFlap;
    const f = stack(-0.32, 0.115 + dy, [{ c: 0.42, m: 0.05, t: 0.11 }, { c: 0.24, m: 0.055, t: 0.12 }, { c: 0.2, m: 0.055, t: 0.12 }], [p.fwMain + tilt, a1 + tilt, a4 + tilt], 0.028, 0.045);
    parts.push({ comp: 1, el: 0, poly: f[0].poly });
    for (let i = 1; i < 3; i++) parts.push({ comp: 1, el: i, poly: rot(f[i].poly, f[1].x, f[1].y, -open * Math.max(0, (a1 + a4) / 2 - 4)) });
    const a2 = p.rwMain + p.rwFlap, a3 = a2 + 11;
    const up = heave(p, 4.8), r = stack(4.52, 0.735 + up, [{ c: 0.36, m: 0.06, t: 0.12 }, { c: 0.21, m: 0.06, t: 0.13 }, { c: 0.18, m: 0.05, t: 0.13 }], [p.rwMain + tilt, a2 + tilt, a3 + tilt], 0.03, 0.04);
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
    const h0 = p.ride / 1000 + GAP, s = Math.tan(p.rake * D2R), base = h0 + (x - PIVOT) * s;
    let y = base;
    if (x < FLOOR.x0 + 0.35) { const t = 1 - (x - FLOOR.x0) / 0.35; y += 0.075 * t * t; }
    if (x > FLOOR.kick) { const t = x - FLOOR.kick, TK = Math.tan(FLOOR.ramp * D2R); y += t < 0.25 ? 0.5 * t * t / 0.25 * TK : (t - 0.125) * TK; }
    return y;
  }
  // top line of the bodywork on the centreline
  const TOP = [[0.1, 0.405], [0.14, 0.435], [0.28, 0.465], [0.55, 0.51], [0.9, 0.55], [1.3, 0.585], [1.75, 0.635], [1.98, 0.655], [2.05, 0.65],
    [2.14, 0.615], [2.24, 0.64], [2.34, 0.70], [2.46, 0.715], [2.56, 0.705], [2.62, 0.745], [2.7, 0.83], [2.8, 0.885], [2.94, 0.9], [3.2, 0.865], [3.55, 0.775], [3.95, 0.65], [4.3, 0.535], [4.55, 0.455], [4.7, 0.415]];
  function body(p) {
    const lift = x => heave(p, x), out = TOP.map(([x, y]) => [x, y + lift(x)]);
    out.push([4.78, floorY(p, 4.78) + 0.045], [4.78, floorY(p, 4.78) + 0.02]);
    for (let x = 4.6; x > FLOOR.x0; x -= 0.15) out.push([x, floorY(p, x) + FLOOR.th * 0.6]);
    for (const [x, y] of [[1.42, 0.135], [1.32, 0.168], [1.18, 0.212], [1.0, 0.262], [0.8, 0.308], [0.6, 0.344], [0.4, 0.367], [0.25, 0.376], [0.14, 0.382]]) out.push([x, y + lift(x)]);
    return out;
  }
  function floor(p) {
    const lo = [], hi = [];
    for (let i = 0; i <= 48; i++) { const x = FLOOR.x0 + (FLOOR.x1 - FLOOR.x0) * i / 48; const y = floorY(p, x); lo.push([x, y]); hi.push([x, y + FLOOR.th * Math.min(1, 0.35 + i / 4)]); }
    return lo.concat(hi.reverse());
  }
  const neutral = p => { const n = heave(p, 0.1); return section(0.42, 0, 0.055, 22).map(([x, y]) => [x - 0.32, y + 0.125 + n]); };   // the middle of the front wing is a flat plate by the rules
  /* Two slices through the car. 'centre' runs down the middle: body, floor and rear wing. 'wing' is 0.45 m to the side: the working part of the front wing, in the gap between the nose and the front tyre.
     On a real car the middle of the front wing makes almost no downforce, so putting it in the centre slice would starve the floor of air. */
  function build(p, open, slice = 'centre') {
    if (open === undefined) open = p.straight ? 1 : 0;
    const w = wings(p, open);
    return slice === 'wing' ? w.filter(q => q.comp === 1) : [{ comp: 3, poly: floor(p) }, { comp: 2, poly: body(p) }, { comp: 2, poly: neutral(p) }, ...w.filter(q => q.comp === 4)];
  }
  return { build, neutral, wings, body, floor, floorY, heave, DEFAULTS, AXLE, FLOOR, TOP, WING_Z: 0.45 };
})();

/* ---------- Turn the shapes into grids: a coarse one for the whole tunnel, with finer blocks set into it around the wings and floor ---------- */
const GRID = { R: 3, centre: { x0: -1.5, x1: 8.1, h: 2.8, blocks: [[-0.5, 5.4, 0, 0.46], [4.25, 5.5, 0.58, 1.2]] }, wing: { x0: -1.5, x1: 2.6, h: 1.4, blocks: [[-0.6, 0.9, 0, 0.5]] } };
function gridLayout(slice, res) {
  const g = GRID[slice], R = GRID.R, snap = v => Math.round(v * res), out = [{ x0: g.x0, y0: 0, nx: snap(g.x1 - g.x0), ny: snap(g.h) + 1, res, ci: 0, cj: 0 }];
  for (const [a, b, c, d] of g.blocks) { const i0 = snap(a - g.x0), i1 = snap(b - g.x0), j0 = snap(c), j1 = snap(d); out.push({ x0: g.x0 + i0 / res, y0: j0 / res, nx: (i1 - i0) * R, ny: (j1 - j0) * R + 1, res: res * R, ci: i0, cj: j0 }); }
  return out;
}
// 0 air, 1 front wing, 2 body, 3 floor, 4 rear wing, 10 road. Scanline fill with 4 sub-rows; a cell is solid when half covered.
function rasterise(parts, box) {
  const { nx, ny, res, x0, y0 } = box, out = new Uint8Array(nx * ny), cov = new Float32Array(nx), ground = y0 <= 0;
  if (ground) out.fill(10, 0, nx);
  for (const part of parts) {
    const P = part.poly.map(([x, y]) => [(x - x0) * res, (y - y0) * res]);   // cell i spans [i, i+1], row j spans [j-1, j]
    let lo = 1e9, hi = -1e9; for (const q of P) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }
    for (let j = Math.max(ground ? 1 : 0, Math.floor(lo) + 1); j <= Math.min(ny - 1, Math.floor(hi) + 1); j++) {
      cov.fill(0); let a0 = nx, a1 = 0;
      for (let s = 0; s < 4; s++) {
        const y = j - 1 + (s + 0.5) / 4, xs = [];
        for (let k = 0, m = P.length - 1; k < P.length; m = k++) { const [x1, y1] = P[m], [x2, y2] = P[k]; if ((y1 > y) !== (y2 > y)) xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1)); }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) { const l = Math.max(0, xs[k]), r = Math.min(nx - 0.01, xs[k + 1]); for (let i = Math.floor(l); i <= Math.floor(r); i++) { cov[i] += Math.max(0, Math.min(r, i + 1) - Math.max(l, i)) / 4; a0 = Math.min(a0, i); a1 = Math.max(a1, i); } }
      }
      for (let i = a0; i <= a1; i++) if (cov[i] >= 0.5 && !out[j * nx + i]) out[j * nx + i] = part.comp;
    }
  }
  // plug single-cell pockets that air can't flow through
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const c = j * nx + i; if (out[c]) continue; const l = out[c - 1], r = out[c + 1], d = out[c - nx], u = out[c + nx]; if ((l > 0) + (r > 0) + (d > 0) + (u > 0) >= 3) out[c] = [l, r, u, d].find(v => v && v !== 10) || 2; }
  return out;
}
if (typeof module !== 'undefined') module.exports = { CarGeo, GRID, gridLayout, rasterise };
