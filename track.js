/* Get on track: the same 3D car, driven round a circuit at the speeds the lap model works out from its measured downforce and drag. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { sky, photos, vary } from './film.js?v=4';
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const mod = (i, n) => ((i % n) + n) % n;
function blur(a, r, passes = 1) { const n = a.length; for (let p = 0; p < passes; p++) { const o = new Float64Array(n); let s = 0; for (let i = -r; i <= r; i++) s += a[mod(i, n)]; for (let i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += a[mod(i + r + 1, n)] - a[mod(i - r, n)]; } a = o; } return a; }
function random(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

/* ---------- the road: a smooth racing line along the circuit ---------- */
class Road {
  constructor(track) {
    this.t = track; const P = track.pts, n = this.n = P.length; this.ds = track.ds; this.w = track.width;
    this.x = blur(Float64Array.from(P, p => p.x), 3, 2); this.z = blur(Float64Array.from(P, p => p.z), 3, 2);
    this.h = new Float64Array(n); for (let i = 0; i < n; i++) { const a = mod(i - 1, n), b = mod(i + 1, n); this.h[i] = Math.atan2(this.z[b] - this.z[a], this.x[b] - this.x[a]); }
    this.k = blur(Float64Array.from(P, p => p.k), 5, 2);
    const sign = Float64Array.from(P, p => p.k ? Math.sign(p.k) * Math.min(1, 90 * Math.abs(p.k)) : 0), near = blur(sign, 11, 2), wide = blur(sign, 34, 2), reach = this.w / 2 - 1.7;
    this.o = blur(near.map((v, i) => clamp((1.75 * v - 1.35 * wide[i]) * reach, -reach, reach)), 6, 2);   // out wide, clip the inside, run out wide again
    // tightest nearby bend, so walls on the inside never fold over themselves
    this.tight = new Float64Array(n); for (let i = 0; i < n; i++) for (let j = -14; j <= 14; j++) { const k = P[mod(i + j, n)].k; if (Math.abs(k) > Math.abs(this.tight[i])) this.tight[i] = k; }
  }
  at(f) { const n = this.n, i = Math.floor(f), t = f - i, a = mod(i, n), b = mod(i + 1, n), dh = Math.atan2(Math.sin(this.h[b] - this.h[a]), Math.cos(this.h[b] - this.h[a])); return { x: lerp(this.x[a], this.x[b], t), z: lerp(this.z[a], this.z[b], t), h: this.h[a] + dh * t, o: lerp(this.o[a], this.o[b], t), k: lerp(this.k[a], this.k[b], t), slope: (this.o[mod(a + 2, n)] - this.o[mod(a - 2, n)]) / (4 * this.ds) }; }
  side(i, off) { i = mod(Math.round(i), this.n); return [this.x[i] - Math.sin(this.h[i]) * off, this.z[i] + Math.cos(this.h[i]) * off]; }
  gap(x, z) { let m = 1e9; for (let i = 0; i < this.n; i += 3) { const a = this.x[i] - x, b = this.z[i] - z, d = a * a + b * b; if (d < m) m = d; } return Math.sqrt(m); }
  safe(off) { return i => { const k = this.tight[i]; return k * off > 0 ? Math.sign(off) * Math.min(Math.abs(off), 0.72 / Math.abs(k)) : off; }; }
}

export class Track {
  constructor(S) { this.S = S; this.worlds = {}; this.on = false; this.cam = new THREE.PerspectiveCamera(50, 2, 0.08, 5200); this.rig = new THREE.Group(); this.orbit = 0; this.view = 'tv'; this.fast = 1;
    // soft dark patch where the car sits close to the road
    const t = S.canvasTex(256, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.filter = 'blur(9px)'; c.fillStyle = 'rgba(0,0,0,.85)'; c.fillRect(34, 34, 176, 60); for (const [x, y] of [[62, 18], [62, 92], [206, 18], [206, 92]]) c.fillRect(x - 13, y, 26, 18); }), m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.5), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.8 })); m.rotation.x = -Math.PI / 2; m.position.set(-0.05, 0.02, 0); m.renderOrder = 1; this.rig.add(m);
  }

  // photographed skies and surfaces, fetched the first time you go out
  async load(key) {
    const C = { color: true }, A = this.A || (this.A = {}); Object.assign(A, await photos({ road: ['asphalt.jpg', { ...C, aniso: 16 }], roadN: ['asphalt-n.jpg', { aniso: 16 }], ...(key === 'street' ? Object.fromEntries([0, 1, 2].flatMap(i => [['f' + i, [`facade${i}.jpg`, C]], ['fn' + i, [`facade${i}-n.jpg`]], ['fr' + i, [`facade${i}-r.jpg`]]])) : { grass: ['grass.jpg', C], grassN: ['grass-n.jpg'], gravel: ['gravel.jpg', C], gravelN: ['gravel-n.jpg'] }), trees: ['trees.webp', { ...C, repeat: false }] }));
    A[key] = await sky(this.S.film, key === 'street' ? 'sky-harbour.jpg' : 'sky-park.jpg', key === 'street' ? 1 : 2.5);
  }

  /* ---------- building a circuit ---------- */
  world(key) {
    if (this.worlds[key]) return this.worlds[key];
    const S = this.S, street = key === 'street', road = new Road(TRACKS[key]), s = new THREE.Scene(), W = { key, road, s, cams: [] }, n = road.n, half = road.w / 2, rnd = random(street ? 77 : 1234);
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }), dbl = { side: THREE.DoubleSide };
    const add = (g, m, shadow) => { const q = new THREE.Mesh(g, m); q.receiveShadow = !!shadow; s.add(q); return q; };
    // flat strip along the road between two offsets, or an upright one when given heights
    const strip = (a, b, ya, yb, m, { use, len = 8, shadow, tile, cast } = {}) => {
      const fa = typeof a === 'function' ? a : () => a, fb = typeof b === 'function' ? b : () => b, pos = [], uv = [], idx = []; let c = 0;
      for (let i = 0; i < n; i++) { if (use && !use[i]) continue; const j = (i + 1) % n, q = [[i, fa, ya, 0], [i, fb, yb, 1], [j, fa, ya, 0], [j, fb, yb, 1]]; q.forEach(([p, f, y, u], z) => { const [x, w] = road.side(p, f(p)); pos.push(x, y, w); tile ? uv.push(f(p) / tile, (z < 2 ? i : i + 1) * road.ds / tile) : uv.push(u, (z < 2 ? i : i + 1) * road.ds / len); }); fa(i) < fb(i) ? idx.push(c, c + 1, c + 2, c + 1, c + 3, c + 2) : idx.push(c, c + 2, c + 1, c + 1, c + 2, c + 3); c += 4; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      if (fa(0) !== fb(0)) { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0); } const q = add(g, m, shadow); q.castShadow = !!cast; return q;
    };
    const speckle = (c, w, h, cols, k, big = 3) => { for (let i = 0; i < k; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * big, 1 + rnd() * big); } };
    this.sky(W, street); const A = this.A, N = v => new THREE.Vector2(v, v), wide = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
    // ground
    const slabs = street && S.canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#8d877b'; c.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 128 + (rnd() - 0.5) * 24; c.fillStyle = `rgb(${v + 10},${v + 4},${v - 8})`; c.fillRect(x * 128 + (y % 2) * 64 + 1, y * 128 + 1, 126, 126); if (y % 2 && x === 7) c.fillRect(1 - 64, y * 128 + 1, 126, 126); } speckle(c, w, h, ['rgba(60,56,48,.22)', 'rgba(210,204,190,.18)', 'rgba(90,84,74,.2)'], 30000, 3); for (let i = 0; i < 40; i++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 90, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(50,46,40,.16)'); g.addColorStop(1, 'rgba(50,46,40,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); } }, [1500, 1500]);
    const ground = add(new THREE.PlaneGeometry(9000, 9000), street ? vary(std({ map: slabs, roughness: 0.9 }), 0.13, 0.5) : vary(std({ map: wide(A.grass, 3750, 3750), normalMap: wide(A.grassN, 3750, 3750), normalScale: N(0.8), roughness: 0.95, color: '#e6e2c0' }), 0.093, 0.7, 'diffuseColor.rgb *= 1.+.13*sign(sin(vMapUv.y*.72));'), true); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03;
    // road surface, rubbered line, paint
    const tarmac = o => vary(std({ map: A.road, normalMap: A.roadN, normalScale: N(0.75), roughness: 0.86, ...o }), 0.077, 0.55);
    strip(-half, half, 0, 0, tarmac({ color: street ? '#d9d6d2' : '#d2cbbf' }), { tile: 2.4, shadow: true });
    const lay = o => std({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o });
    const rub = S.canvasTex(64, 8, (c, w) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(12,12,13,0)'); g.addColorStop(0.25, 'rgba(12,12,13,.5)'); g.addColorStop(0.5, 'rgba(12,12,13,.3)'); g.addColorStop(0.75, 'rgba(12,12,13,.5)'); g.addColorStop(1, 'rgba(12,12,13,0)'); c.clearRect(0, 0, w, 8); c.fillStyle = g; c.fillRect(0, 0, w, 8); });
    strip(i => road.o[i] - 1.7, i => road.o[i] + 1.7, 0.006, 0.006, lay({ map: rub, roughness: 0.8 }), { shadow: true });
    // repairs, seams, cracks and skid marks into the braking zones
    const scars = S.canvasTex(1024, 2048, (c, w, h) => { c.clearRect(0, 0, w, h); for (let i = 0; i < (street ? 6 : 3); i++) { const x = rnd() * w * 0.8, y = rnd() * h * 0.9, a = 60 + rnd() * 150, b = 80 + rnd() * 300; c.fillStyle = `rgba(${18 + rnd() * 22 | 0},${18 + rnd() * 20 | 0},${20 + rnd() * 20 | 0},${0.1 + rnd() * 0.16})`; c.fillRect(x, y, a, b); c.strokeStyle = 'rgba(8,8,9,.45)'; c.lineWidth = 2.5; c.strokeRect(x, y, a, b); } c.strokeStyle = 'rgba(8,8,9,.55)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(w * 0.5, 0); c.lineTo(w * 0.5, h); c.stroke(); for (let i = 0; i < (street ? 10 : 5); i++) { let x = rnd() * w, y = rnd() * h; c.lineWidth = 1.2 + rnd() * 1.4; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 40; j++) c.lineTo(x += (rnd() - 0.5) * 22, y += 4 + rnd() * 14); c.stroke(); } for (let i = 0; i < 30; i++) { const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * 46, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(6,6,8,.3)'); g.addColorStop(1, 'rgba(6,6,8,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); } }, [1, 1]);
    strip(-half, half, 0.004, 0.004, lay({ map: scars, roughness: 0.75 }), { len: road.w * 2, shadow: true });
    const stops = new Uint8Array(n); for (let i = 0; i < n; i++) if (road.t.pts[i].k && Math.abs(road.t.pts[i].k) > 1 / 60 && !road.t.pts[mod(i - 1, n)].k) for (let j = -46; j < 4; j++) stops[mod(i + j, n)] = 1;
    const skid = S.canvasTex(256, 2048, (c, w, h) => { c.clearRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const x = 30 + rnd() * 130, y = rnd() * h, L = 200 + rnd() * 1100, a = 0.12 + rnd() * 0.3, d = (rnd() - 0.5) * 30; for (const o of [0, 62]) { const g = c.createLinearGradient(0, y, 0, y + L); g.addColorStop(0, 'rgba(5,5,6,0)'); g.addColorStop(0.25, `rgba(5,5,6,${a})`); g.addColorStop(0.9, `rgba(5,5,6,${a})`); g.addColorStop(1, 'rgba(5,5,6,0)'); c.strokeStyle = g; c.lineWidth = 7 + rnd() * 5; c.beginPath(); c.moveTo(x + o, y); c.lineTo(x + o + d, y + L); c.stroke(); } } }, [1, 1]);
    strip(i => road.o[i] - 3, i => road.o[i] + 3, 0.007, 0.007, lay({ map: skid, roughness: 0.7 }), { use: stops, len: 100, shadow: true });
    const white = lay({ color: '#d4d4ce', roughness: 0.6 }); for (const q of [-1, 1]) strip(q * (half - 0.32), q * (half - 0.16), 0.008, 0.008, white, { shadow: true });
    // kerbs through the corners
    const bend = new Uint8Array(n), hard = new Uint8Array(n); for (let i = 0; i < n; i++) if (Math.abs(road.t.pts[i].k) > 1 / 120) { for (let j = -5; j <= 6; j++) bend[mod(i + j, n)] = 1; for (let j = -10; j <= 22; j++) hard[mod(i + j, n)] = 1; }
    const kt = S.canvasTex(16, 128, (c) => { c.fillStyle = '#f0efe9'; c.fillRect(0, 0, 16, 128); c.fillStyle = street ? '#b81f27' : '#bf261f'; c.fillRect(0, 0, 16, 64); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(20,20,22,${rnd() * 0.22})`; c.fillRect(rnd() * 16, rnd() * 128, 1 + rnd() * 5, 1 + rnd() * 6); } }, [1, 1]);
    for (const q of [-1, 1]) strip(road.safe(q * (half - 0.1)), road.safe(q * (half + 1.15)), 0.012, 0.05, std({ map: kt, roughness: 0.5, bumpMap: kt, bumpScale: 1.5, ...dbl }), { use: bend, len: 3, shadow: true });
    // run-off, walls and fences
    const out = new Float64Array(n).fill(street ? half + 2 : half + 9), offs = {}; const words = ['AIR LAB', 'DOWNFORCE', 'SMOKE & CO', 'GURNEY', 'SLIPSTREAM', 'TUNNEL'];
    const wall = S.canvasTex(2048, 64, (c, w, h) => { const col = street ? ['#1f4fa8', '#e8e6df', '#c8232b', '#e8e6df', '#157a5a', '#e8e6df'] : ['#e8e6df', '#2a2d31', '#e8e6df', '#1f4fa8', '#e8e6df', '#c8232b']; words.forEach((t, i) => { const x = i * w / 6; c.fillStyle = col[i]; c.fillRect(x, 0, w / 6, h); c.fillStyle = col[i] === '#e8e6df' ? '#1c1e20' : '#f4f2ea'; c.font = '700 46px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + w / 12, h / 2 + 2); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, 0, 3, h); }); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.08)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(20,18,16,.5)'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(15,14,14,${rnd() * 0.18})`; c.fillRect(rnd() * w, h * (0.4 + rnd() * 0.6), 10 + rnd() * 90, 1 + rnd() * 3); } }, [1, 1]);
    wall.wrapS = wall.wrapT = THREE.RepeatWrapping;
    if (!street) {
      for (const q of [-1, 1]) { const u = hard.map((v, i) => v && road.tight[i] * q < 0 ? 1 : 0); strip(q * (half + 1.2), q * (half + 16), -0.012, -0.012, vary(std({ map: A.gravel, normalMap: A.gravelN, normalScale: N(1), roughness: 1, color: '#d8cdb8' }), 0.083, 0.5), { use: u, tile: 1.5, shadow: true }); offs[q] = blur(out.map((v, i) => u[i] ? half + 17 : v), 14, 2); }
    } else { for (const q of [-1, 1]) { offs[q] = out; strip(road.safe(q * half), road.safe(q * (half + 2)), 0.004, 0.004, tarmac({ color: '#f2ede6' }), { tile: 2.4, shadow: true }); } }
    // where the track doubles back near itself, pull both barriers in to meet half way instead of crossing
    for (const q of [-1, 1]) { let o = Float64Array.from(offs[q]); for (let pass = 0; pass < 4; pass++) { const cut = o.map((v, i) => { const e = Math.abs(road.safe(q * v)(i)), g = road.gap(...road.side(i, q * e)); return g < e - 0.6 ? Math.max(half + 1.2, (e + g) / 2 - 0.4) : v; }); o = blur(cut.map((v, i) => { for (let j = -5; j <= 5; j++) v = Math.min(v, cut[mod(i + j, n)]); return v; }), 5); } offs[q] = o; }
    const board = std({ map: wall, roughness: 0.42, ...dbl }), signs = q => { const m = board.clone(); m.onBeforeCompile = h => { h.fragmentShader = h.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n if(gl_FrontFacing == ${q > 0 ? 'FRONT' : '!FRONT'}) diffuseColor.rgb = vec3(.34,.34,.33);`.replace('!FRONT', 'false').replace('FRONT', 'true')); }; m.customProgramCacheKey = () => 'wall' + q; return m; };   // plain concrete from behind
    for (const q of [-1, 1]) {
      const f = i => road.safe(q * offs[q][i])(i), g = strip(f, f, 0, 1.05, signs(q), { cast: true }), top = strip(i => f(i) + (q > 0 ? 0 : -0.24), i => f(i) + (q > 0 ? 0.24 : 0), 1.05, 1.05, std({ color: '#b9b6ae' })); const uv = g.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i) * 8; uv.setXY(i, -q * v / 48, u); }
      const net = S.canvasTex(128, 128, (c) => { c.clearRect(0, 0, 128, 128); c.strokeStyle = 'rgba(150,156,160,.75)'; c.lineWidth = 1.5; for (let i = -128; i < 256; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 128, 128); c.moveTo(i + 128, 0); c.lineTo(i, 128); c.stroke(); } c.fillStyle = '#83898d'; c.fillRect(0, 0, 5, 128); }, [1, 1]);
      const fence = strip(f, f, 1.05, 3.5, new THREE.MeshBasicMaterial({ map: net, transparent: true, depthWrite: false, opacity: 0.55, color: '#c9ced1', ...dbl })), fu = fence.geometry.attributes.uv; for (let i = 0; i < fu.count; i++) fu.setXY(i, fu.getY(i) * 8 / 3, fu.getX(i));
    }
    W.offs = offs; this.startLine(W, half, std); if (street) this.town(W, rnd, std, offs[1][0]); else this.country(W, rnd, std); this.boards(W, half);
    // trackside cameras: one on the outside of every corner, then fill the gaps
    const spots = []; for (let i = 0; i < n; i++) if (road.t.pts[i].k && !road.t.pts[mod(i - 1, n)].k) { let e = i; while (road.t.pts[mod(e, n)].k) e++; spots.push([mod(Math.round((i + e) / 2), n), -Math.sign(road.t.pts[i].k)]); }
    spots.sort((a, b) => a[0] - b[0]); const min = street ? 26 : 45, keep = []; for (const q of spots) if (!keep.length || q[0] - keep[keep.length - 1][0] > min) keep.push(q);
    const all = []; keep.forEach((q, i) => { all.push(q); const nx = keep[(i + 1) % keep.length], g = mod(nx[0] - q[0], n), parts = Math.floor(g / (street ? 80 : 130)); for (let j = 1; j <= parts; j++) all.push([mod(Math.round(q[0] + g * j / (parts + 1)), n), j % 2 ? 1 : -1]); });
    W.cams = all.map(([i, q], j) => { const [x, z] = road.side(i, q * (offs[q][i] + (street ? 0.6 : 1.5))); return { i, p: V(x, [3.9, 5.6, 4.4][j % 3], z) }; });
    // map for the corner of the screen
    const x0 = Math.min(...road.x), x1 = Math.max(...road.x), z0 = Math.min(...road.z), z1 = Math.max(...road.z); W.map = { x0, z0, w: x1 - x0, h: z1 - z0 };
    return this.worlds[key] = W;
  }
  sky(W, street) {
    const { bg, env } = this.A[street ? 'street' : 'speed'], s = W.s; s.background = bg; s.environment = env; s.environmentIntensity = street ? 0.62 : 0.55; s.backgroundIntensity = street ? 1.05 : 0.72; s.fog = new THREE.Fog(street ? '#aebccb' : '#b4c6dc', street ? 260 : 420, street ? 3400 : 5200);
    W.sunDir = street ? V(0.4757, 0.735, 0.4833).normalize() : V(0.42, 0.8, 0.36).normalize();   // matches the sun in the photograph
    const sun = W.sun = new THREE.DirectionalLight(street ? '#fff0d8' : '#fff4e2', street ? 3.4 : 3.9), far = new THREE.DirectionalLight('#000', 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 10, far: 130 }); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.018; sun.shadow.radius = 2.2; s.add(sun, sun.target, far, far.target);
    // one wide shadow map for all the scenery, drawn once
    const { road } = W, x0 = Math.min(...road.x), x1 = Math.max(...road.x), z0 = Math.min(...road.z), z1 = Math.max(...road.z), R = Math.hypot(x1 - x0, z1 - z0) / 2 + 40, c = V((x0 + x1) / 2, 0, (z0 + z1) / 2); far.target.position.copy(c); far.position.copy(c).addScaledVector(W.sunDir, R + 200); far.castShadow = true; const big = Math.min(4096, this.S.r.capabilities.maxTextureSize); far.shadow.mapSize.set(big, big); Object.assign(far.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 20, far: 2 * R + 400 }); far.shadow.bias = -0.0012; far.shadow.normalBias = 0.3; far.shadow.radius = 1.6; far.shadow.autoUpdate = false; W.far = far;
  }
  box(W, x, y, z, w, h, d, m, rot = 0) { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.rotation.y = rot; q.receiveShadow = q.castShadow = true; W.s.add(q); return q; }
  many(W, geo, mat, list, solid) { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length), d = new THREE.Object3D(), c = new THREE.Color(); list.forEach((q, i) => { d.position.set(q.x, q.y || 0, q.z); d.rotation.set(0, q.r || 0, 0); d.scale.set(q.sx || 1, q.sy || 1, q.sz || q.sx || 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.set(q.c || '#fff')); }); m.frustumCulled = false; m.castShadow = m.receiveShadow = !!solid; W.s.add(m); return m; }
  startLine(W, half, std) {
    const { road } = W, S = this.S, p = road.at(0), rot = -p.h, chk = S.canvasTex(256, 32, (c) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#17181a' : '#f2f1ec'; c.fillRect(i * 8, j * 8, 8, 8); } });
    const l = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 1.5), std({ map: chk, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); l.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - p.h); l.position.set(p.x, 0.014, p.z); l.receiveShadow = true; W.s.add(l);
    const steel = std({ color: '#3a3e43', roughness: 0.5, metalness: 0.5 }), sign = S.canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#15171a'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4f2ea'; c.font = '700 84px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('WIND TUNNEL GRAND PRIX', w / 2, h / 2 + 4); });
    const i = Math.round(14 / road.ds), g = road.at(i), span = half * 2 + 7; for (const q of [-1, 1]) { const [x, z] = road.side(i, q * span / 2); this.box(W, x, 3.5, z, 0.5, 7, 0.5, steel, -g.h); }
    const b = this.box(W, g.x, 7, g.z, 0.7, 1.6, span + 0.5, steel, -g.h), f = new THREE.Mesh(new THREE.PlaneGeometry(span - 3, 1.35), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 })); f.position.set(-0.37, 0, 0); f.rotation.y = -Math.PI / 2; b.add(f); const f2 = f.clone(); f2.position.x = 0.37; f2.rotation.y = Math.PI / 2; b.add(f2);
  }
  stand(W, i, side, off, len, std) {
    const { road } = W, S = this.S; if (!this.crowd) this.crowd = S.canvasTex(1024, 256, (c, w, h) => { c.fillStyle = '#4b5058'; c.fillRect(0, 0, w, h); const col = ['#e8442e', '#f5c400', '#1f6fe0', '#f2f0ea', '#ef5da8', '#17a673', '#26282b', '#d9b48f']; for (let y = 0; y < 16; y++) { c.fillStyle = '#6a7078'; c.fillRect(0, y * 16 + 13, w, 3); for (let x = 0; x < 170; x++) if (Math.random() < 0.86) { c.fillStyle = col[Math.random() * col.length | 0]; c.fillRect(x * 6 + 1, y * 16 + 6, 4, 7); c.fillStyle = ['#e6bd98', '#b98a63', '#7a5238'][Math.random() * 3 | 0]; c.fillRect(x * 6 + 2, y * 16 + 2, 3, 4); } } }, [1, 1]);
    const g = new THREE.Group(), p = road.at(i), [x, z] = road.side(i, side * off); g.position.set(x, 0, z); g.rotation.y = -p.h + (side > 0 ? 0 : Math.PI); W.s.add(g); const grey = std({ color: '#8b9096' });
    const slope = new THREE.Mesh(new THREE.PlaneGeometry(len, 15), new THREE.MeshStandardMaterial({ map: this.crowd, color: '#b9b6b0', roughness: 1, side: THREE.DoubleSide })); slope.rotation.x = 0.965; slope.position.set(0, 5.7, 6.3); g.add(slope);
    const add = (w, h, d, X, Y, Z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(X, Y, Z); g.add(q); }; add(len, 1.4, 0.3, 0, 0.7, 0, grey); add(len, 13, 0.4, 0, 6.5, 12.7, grey); add(len + 2, 0.3, 15, 0, 13.6, 6.5, std({ color: '#d9dcde', roughness: 0.5 })); for (let q = -len / 2; q <= len / 2; q += len / 4) add(0.3, 13.4, 0.3, q, 6.7, 11.5, grey);
  }
  town(W, rnd, std, edge) {
    const { road } = W, S = this.S, n = road.n, shore = Math.max(...road.z) + road.w / 2 + 13;
    // a block of flats: shops at street level, then as many floors as needed, from the same photo-style front
    const block = floors => { const pos = [], uv = [], idx = [], nor = []; for (const [nx, nz, bays] of [[0, 1, 1], [0, -1, 1], [1, 0, 0.834], [-1, 0, 0.834]]) { let y = 0, left = floors; const seg = [[0, 0.2, 1]]; left--; while (left > 0) { const k = Math.min(4, left); seg.push([0.2, 0.2 + 0.2 * k, k]); left -= k; } for (const [v0, v1, k] of seg) { const y0 = y / floors - 0.5, y1 = (y + k) / floors - 0.5, b = pos.length / 3; y += k; for (const [a, h, u, v] of [[-0.5, y0, 0, v0], [0.5, y0, bays, v0], [0.5, y1, bays, v1], [-0.5, y1, 0, v1]]) { pos.push(nx ? nx * 0.5 : a * nz, h, nz ? nz * 0.5 : -a * nx); uv.push(u, v); nor.push(nx, 0, nz); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };
    const A = this.A, skins = [0, 1, 2].map(i => std({ map: A['f' + i], normalMap: A['fn' + i], normalScale: new THREE.Vector2(1.6, 1.6), roughnessMap: A['fr' + i], metalnessMap: A['fr' + i], roughness: 1, metalness: 1, envMapIntensity: 1.25 })), kinds = [3, 4, 5, 6, 9].flatMap(f => skins.map(m => ({ h: f * 3.5, f, m, list: [] }))), roofs = [], flats = [], placed = [], tint = ['#ffffff', '#f6ead8', '#fff4e4', '#ece6dc', '#fbe6d4', '#e6e9ea'];
    for (let ring = 0; ring < 4; ring++) for (let i = 0; i < n; i += 8) for (const q of [-1, 1]) {
      const w = 13 + rnd() * 6, d = 11 + rnd() * 5, off = q * (edge + 5 + d / 2 + ring * 24 + rnd() * 3), [x, z] = road.side(i, off), r = Math.hypot(w, d) / 2; if (z > shore - 42 && ring >= 0 && z > -24 && road.z[i] > -12 && q < 0) continue; if (z + r > shore - 14) continue;
      if (road.gap(x, z) < road.w / 2 + 3.4 + r * 0.92) continue; if (placed.some(b => Math.hypot(b[0] - x, b[1] - z) < (b[2] + r) * 0.8)) continue; placed.push([x, z, r]); const k = kinds[Math.min(4, Math.floor(rnd() * (ring > 1 ? 5 : ring ? 4 : 3.3))) * 3 + (rnd() * 3 | 0)], rot = -road.h[i]; k.list.push({ x, z, y: k.h / 2, r: rot, sx: w, sy: k.h, sz: d, c: tint[rnd() * tint.length | 0] }); (k.f < 6 ? roofs : flats).push({ x, z, y: k.h, r: rot, sx: w + 1.1, sy: k.f < 6 ? 2.3 : 0.9, sz: d + 1.1, c: k.f < 6 ? ['#8f5a46', '#84513f', '#996552', '#7a4c3d'][rnd() * 4 | 0] : '#b5b1a8' });
    }
    const unit = new THREE.BoxGeometry(1, 1, 1), slab = unit.clone().translate(0, 0.5, 0), hip = unit.clone().translate(0, 0.5, 0), hp = hip.attributes.position; for (let i = 0; i < hp.count; i++) if (hp.getY(i) > 0.5) hp.setXYZ(i, hp.getX(i) * 0.5, 1, hp.getZ(i) * 0.3); hip.computeVertexNormals();
    const tiles = S.canvasTex(256, 256, (c) => { c.fillStyle = '#c9b8b0'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = 170 + rnd() * 80; c.fillStyle = `rgb(${v},${v * 0.95},${v * 0.92})`; c.fillRect(x * 16 + 1, y * 16, 14, 13); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x * 16, y * 16 + 13, 16, 3); } }, [3, 2]);
    for (const k of kinds) this.many(W, block(k.f), k.m, k.list, true); this.many(W, hip, std({ map: tiles, bumpMap: tiles, bumpScale: 2, roughness: 0.85 }), roofs, true); this.many(W, slab, std({}), flats, true);
    // harbour
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 4000), W.sea = new THREE.MeshStandardMaterial({ color: '#0d3a4c', roughness: 0.09, metalness: 0.0, normalMap: this.ripples(rnd), normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 1.5 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.02, shore + 2000); W.s.add(sea); this.box(W, 0, 0.1, shore, 9000, 0.5, 1.2, std({ color: '#cfcabd' }));
    const hull = new THREE.Shape(); hull.moveTo(-9, 0); hull.lineTo(6, 0); hull.quadraticCurveTo(10.5, 1.2, 12, 2.6); hull.lineTo(-9, 2.4); const hg = new THREE.ExtrudeGeometry(hull, { depth: 4.4, bevelEnabled: false }); hg.translate(0, 0, -2.2); const boats = [], cab = [], deck = [], mast = [];
    for (let row = 0; row < 3; row++) for (let x = -420; x < 640; x += 11 + rnd() * 9) { const z = shore + 18 + row * 46 + rnd() * 5, k = 0.6 + rnd() * 0.75, r = Math.PI / 2 + (rnd() - 0.5) * 0.08; boats.push({ x, z, y: -0.2, r, sx: k, c: rnd() < 0.8 ? '#fbfbf8' : '#20364f' }); if (rnd() < 0.6) { cab.push({ x, z, y: 3.1 * k, r, sx: 9 * k, sy: 1.7 * k, sz: 3.4 * k, c: '#f4f4f0' }); deck.push({ x, z, y: 3.2 * k, r, sx: 9.1 * k, sy: 0.6 * k, sz: 3.5 * k, c: '#1e2a35' }); } else mast.push({ x, z, y: 9 * k, r, sx: 0.14, sy: 18 * k, sz: 0.14, c: '#e4e4e0' }); }
    const gel = new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }); this.many(W, hg, gel, boats, true); for (const l of [cab, deck, mast]) this.many(W, unit, gel, l, true);
    this.trees(W, rnd, 110, edge + 2.4, 5, 0.62); this.hills(W, rnd, '#7f8f86', 330, true); this.stand(W, Math.round(40 / road.ds), 1, edge + 5, 70, std); this.stand(W, Math.round(-70 / road.ds), 1, edge + 5, 60, std);
  }
  country(W, rnd, std) {
    const { road } = W, n = road.n, S = this.S, edge = road.w / 2 + 12, pit = std({ map: S.canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#e6e7e6'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = '#23272b'; c.fillRect(i * 64 + 6, 62, 52, 66); c.fillStyle = ['#c8232b', '#1f4fa8', '#157a5a', '#d8a400'][i % 4]; c.fillRect(i * 64 + 6, 50, 52, 9); c.fillStyle = '#4b6275'; c.fillRect(i * 64 + 4, 8, 56, 30); } }), roughness: 0.6 });
    for (const [a, l] of [[-150, 70], [-70, 70], [20, 70], [110, 70]]) this.stand(W, Math.round(a / road.ds), -1, edge, l, std); const p = road.at(Math.round(-30 / road.ds)), [x, z] = road.side(Math.round(-30 / road.ds), edge + 12); this.box(W, x, 4.5, z, 210, 9, 13, pit, -p.h); this.box(W, x, 9.4, z, 214, 0.8, 16, std({ color: '#c9ccce' }), -p.h);
    const sl = W.road.t.pts; let last = -999; for (let i = 0; i < n; i++) if (sl[i].k && Math.abs(sl[i].k) > 1 / 60 && i - last > 160) { last = i; this.stand(W, i + 16, -Math.sign(sl[i].k), road.w / 2 + 24, 46, std); }
    this.trees(W, rnd, 1900, road.w / 2 + 40, 190, 1); this.tyres(W, rnd, std);
  }
  // photo trees that always turn to face the camera
  trees(W, rnd, count, from, spread, size) {
    const { road } = W, L = [], shade = [], sea = size < 1 ? Math.max(...road.z) + road.w / 2 + 11 : 1e9;
    for (let j = 0; j < count; j++) { const i = rnd() * road.n | 0, q = rnd() < 0.5 ? -1 : 1, [x, z] = road.side(i, q * (from + rnd() ** 1.6 * spread)); if (road.gap(x, z) < from - 0.5 || z > sea) continue; const h = (11 + rnd() * 9) * size; L.push([x, z, h, rnd()]); shade.push({ x: x - W.sunDir.x * h * 0.62, z: z - W.sunDir.z * h * 0.62, y: 0.006, r: Math.atan2(-W.sunDir.x, -W.sunDir.z), sx: h * 0.42, sy: 1, sz: h * 0.52 }); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(L.flat()), 4)); g.instanceCount = L.length; const f = W.s.fog;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: this.A.trees }, sun: { value: W.sunDir }, fogC: { value: f.color }, fog: { value: new THREE.Vector2(f.near, f.far) }, lift: { value: 1.5 } }, alphaToCoverage: true, side: THREE.DoubleSide,
      vertexShader: `in vec4 at; uniform vec3 sun; out vec2 vUv; out vec3 vL; out float vD; void main(){ vec3 b = vec3(at.x,0.,at.y), d = cameraPosition-(b+vec3(0,at.z*.5,0)); float up = smoothstep(.45,.95,d.y/length(d)); vec3 r = normalize(cross(vec3(0,1,0),vec3(d.x,0.,d.z)+1e-4)), u = normalize(mix(vec3(0,1,0),cross(normalize(d),r),up*.9));
        float flip = fract(at.w*7.) < .5 ? -1. : 1.; vec3 p = b+r*position.x*at.z+u*position.y*at.z; float k = floor(at.w*4.); vUv = (vec2(mod(k,2.),floor(k/2.))+vec2(position.x*flip+.5,position.y)*.985+.007)*.5; float side = dot(r,sun)*position.x*1.4; vL = vec3(.86,.92,1.)*.62+vec3(1.,.94,.82)*(.55+.55*side+.35*(position.y-.5)); vL *= .85+.35*fract(at.w*31.); vL.rb *= .92+.2*fract(at.w*17.); vec4 q = viewMatrix*vec4(p,1.); vD = -q.z; gl_Position = projectionMatrix*q; }`,
      fragmentShader: `precision highp float; uniform sampler2D t; uniform vec3 fogC; uniform vec2 fog; uniform float lift; in vec2 vUv; in vec3 vL; in float vD; out vec4 o; void main(){ vec4 c = texture(t,vUv); float a = (c.a-.42)/max(fwidth(c.a),.0001)+.5; if(a < .02) discard; vec3 l = c.rgb*vL*lift; o = vec4(mix(l,fogC,smoothstep(fog.x,fog.y,vD)*.85),clamp(a,0.,1.)); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; W.s.add(mesh);
    const soft = this.S.canvasTex(128, 128, (c) => { c.clearRect(0, 0, 128, 128); for (let i = 0; i < 70; i++) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 46, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, q = c.createRadialGradient(x, y, 0, x, y, 17); q.addColorStop(0, 'rgba(0,0,0,.34)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); } }), disc = new THREE.PlaneGeometry(2, 2); disc.rotateX(-Math.PI / 2); const sh = this.many(W, disc, new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), shade); if (sh) sh.renderOrder = 1;
  }
  // stacks of belted tyres on the outside of the slow corners
  tyres(W, rnd, std) {
    const { road } = W, P = road.t.pts, n = road.n, L = []; for (let i = 0; i < n; i++) { let k = 0; for (let j = -16; j <= 4 && !k; j++) if (Math.abs(P[mod(i + j, n)].k) > 1 / 60) k = P[mod(i + j, n)].k; if (!k) continue; for (let d = 0; d < road.ds; d += 0.68) for (let row = 0; row < 2; row++) { const q = -Math.sign(k), o = i => W.offs[q][mod(i, n)] - 0.4 - row * 0.66, [x, z] = road.side(i, q * o(i)), [x2, z2] = road.side(i + 1, q * o(i + 1)), t = d / road.ds; if (o(i) < road.w / 2 + 11 || road.gap(x, z) < road.w / 2 + 9) continue; const s = Math.floor((i * road.ds + d) / 4) % 2; L.push({ x: lerp(x, x2, t), z: lerp(z, z2, t), y: 0.6, sx: 1, sy: 1, r: rnd() * 6, c: row ? (s ? '#e8e6e0' : '#b3231f') : '#555' }); } }
    const t = this.S.canvasTex(64, 256, (c) => { for (let i = 0; i < 5; i++) { const g = c.createLinearGradient(0, i * 51, 0, i * 51 + 51); g.addColorStop(0, '#2a2a2a'); g.addColorStop(0.5, '#f4f4f4'); g.addColorStop(1, '#2a2a2a'); c.fillStyle = g; c.fillRect(0, i * 51, 64, 51); } }); this.many(W, new THREE.CylinderGeometry(0.33, 0.33, 1.2, 14, 1), std({ map: t, bumpMap: t, bumpScale: 4, roughness: 0.8 }), L, true);
  }
  ripples(rnd) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128), w = Array.from({ length: 9 }, () => [1 + rnd() * 6 | 0, 1 + rnd() * 6 | 0, rnd() * 6]); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { let a = 0, b = 0; for (const [i, j, p] of w) { const q = Math.cos((x * i + y * j) / 128 * 6.2832 + p); a += q * i; b += q * j; } const k = (y * 128 + x) * 4; d.data[k] = 128 + a * 5; d.data[k + 1] = 128 + b * 5; d.data[k + 2] = 235; d.data[k + 3] = 255; } g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(500, 220); t.anisotropy = 4; return t; }
  hills(W, rnd, col, height, north) { const N = 150, pos = [], idx = [], a = rnd() * 9; for (let i = 0; i <= N; i++) { const q = i / N * Math.PI * 2, side = north ? Math.max(0, -Math.sin(q)) ** 0.6 : 1, h = height * side * (0.35 + 0.28 * Math.sin(q * 3 + a) ** 2 + 0.2 * Math.sin(q * 7 + a * 2) ** 2 + 0.12 * Math.sin(q * 17 + a)), R = 2100; pos.push(Math.cos(q) * R, -5, Math.sin(q) * R - 250, Math.cos(q) * (R + 500), h, Math.sin(q) * (R + 500) - 250); if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 1, side: THREE.DoubleSide, fog: true })); W.s.add(m); }
  boards(W, half) {
    const { road } = W, P = road.t.pts, n = road.n, S = this.S; const tex = {}; for (const d of [150, 100, 50]) tex[d] = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide, map: S.canvasTex(128, 128, (c) => { c.fillStyle = '#f4f2ea'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#c8232b'; c.fillRect(0, 0, 128, 14); c.fillStyle = '#15171a'; c.font = '700 74px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d, 64, 76); }) });
    for (let i = 0; i < n; i++) if (P[i].k && Math.abs(P[i].k) > 1 / 50 && !P[mod(i - 1, n)].k && P[mod(i - 1, n)].L > 170) for (const d of [150, 100, 50]) { const j = i - d / road.ds, p = road.at(j), [x, z] = road.side(j, -Math.sign(P[i].k) * (half + 1.7)), m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tex[d]); m.position.set(x, 1.65, z); m.rotation.y = -p.h - Math.PI / 2; W.s.add(m); }
  }

  /* ---------- driving ---------- */
  driver(m) { const T = TRACKS[this.key]; return { m, prof: lapProfile(m.ClA, m.CdA, m.CdS, T), t: 0, lap: 0, last: 0, j: 0, f: 0, v: 0, a: 0, open: 0 }; }
  async start(key, me, pinned) {
    if (!this.worlds[key]) await this.load(key);
    const S = this.S, W = this.W = this.world(key); this.key = key; this.on = true; this.me = this.driver(me); this.other = pinned ? this.driver(pinned) : null; this.orbit = 0; this.snap = true; this.shown = -1; this.sparks = 0;
    if (!this.home) this.home = { p: S.carG.parent }; S.setCut(false); W.s.add(this.rig); this.rig.add(S.carG); S.carG.position.set(-2.68, 0, 0);
    if (this.ghost) { W.s.remove(this.ghost); this.ghost.parent?.remove(this.ghost); this.ghost = null; }
    if (pinned) { S.shape(pinned.p, pinned.p.straight ? 1 : 0); const mat = this.gm || (this.gm = new THREE.MeshPhysicalMaterial({ color: '#7fd4ff', transparent: true, opacity: 0.3, roughness: 0.2, depthWrite: false })), c = S.carG.clone(true); c.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; o.renderOrder = 3; if (o.geometry) o.geometry = o.geometry.clone(); } }); this.ghost = new THREE.Group(); this.ghost.add(c); W.s.add(this.ghost); }
    S.shape(me.p, me.p.straight ? 1 : 0); S.film.first = true; W.far.shadow.needsUpdate = true; this.update(0.001);
  }
  stop() { const S = this.S; this.on = false; this.home.p.add(S.carG); S.carG.position.set(0, 0, 0); S.carG.rotation.set(0, 0, 0); S.upper.rotation.set(0, 0, 0); S.spin.forEach(g => { g.rotation.y = 0; }); S.film.first = true; S.wheelLook(false, 0); }
  move(d, dt) {
    const { prof } = d, n = prof.v.length, T = prof.t; d.t += dt; while (d.t >= prof.time) { d.t -= prof.time; d.lap++; d.last = prof.time; d.j = 0; } while (d.j < n - 1 && T[d.j + 1] <= d.t) d.j++; while (d.j > 0 && T[d.j] > d.t) d.j--;
    const j = d.j, q = (d.t - T[j]) / (T[j + 1] - T[j]), nx = (j + 1) % n; d.f = j + q; d.v = lerp(prof.v[j], prof.v[nx], q); const a = prof.v[mod(j - 3, n)], b = prof.v[mod(j + 4, n)]; d.a = (b * b - a * a) / (14 * TRACKS[this.key].ds); d.open = d.m.p.straight || (prof.zone[j] && d.a > -1.5) ? 1 : 0;
  }
  place(g, d, shift) { const r = this.W.road.at(d.f), o = r.o + shift; g.position.set(r.x - Math.sin(r.h) * o, 0, r.z + Math.cos(r.h) * o); g.rotation.y = Math.PI - r.h - Math.atan(r.slope); return r; }
  update(dt) {
    const S = this.S, W = this.W, me = this.me, step = dt * this.fast; this.move(me, step); const r = this.place(this.rig, me, 0), P = this.rig.position, h = r.h + Math.atan(r.slope), dir = V(Math.cos(h), 0, Math.sin(h)), right = V(-Math.sin(h), 0, Math.cos(h)); this.r = r;
    if (this.other) { this.move(this.other, step); this.place(this.ghost, this.other, r.o > 0 ? -2.3 : 2.3); }
    // wheels, steering, flaps, body movement
    S.spin.forEach((g, i) => { g.rotation.z -= me.v * step / CarGeo.AXLE.r; if (i < 2) g.rotation.y = -Math.atan(3.4 * r.k) * 1.15; });
    this.flap = this.flap === undefined ? me.open : clamp(this.flap + Math.sign(me.open - this.flap) * step / 0.3, 0, 1); const want = Math.round(this.flap * 5) / 5; if (want !== this.shown) { this.shown = want; S.shape(me.m.p, want); }
    this.heat = clamp((this.heat || 0) + (me.a < -6 ? 2.6 : -0.75) * step, 0, 1.6); S.wheelLook(me.v > 14, this.heat ** 1.5 * 1.1); if (W.sea) { W.sea.normalMap.offset.x += step * 0.012; W.sea.normalMap.offset.y += step * 0.02; }
    this.lean = lerp(this.lean || 0, clamp(me.v * me.v * r.k / 9.81, -4, 4), 1 - Math.exp(-dt * 7)); const buzz = me.v / 90 * 0.004; S.upper.rotation.set(this.lean * 0.0035, 0, clamp(me.a / 9.81, -5, 1.5) * -0.0005); S.upper.position.y = (Math.random() - 0.5) * buzz * 0.6;
    W.sun.target.position.copy(P); W.sun.position.copy(P).addScaledVector(W.sunDir, 70);
    // cameras
    const c = this.cam, k = this.snap ? 1 : 1 - Math.exp(-dt * 9), pace = clamp(me.v / 90, 0, 1); let fov = 50; if (this.snap) this.cutTo = true; this.snap = false; const jig = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    if (this.view === 'chase') { this.ch = this.ch === undefined ? h : this.ch + Math.atan2(Math.sin(h - this.ch), Math.cos(h - this.ch)) * k * 0.75; const a = this.ch + this.orbit, d = V(Math.cos(a), 0, Math.sin(a)); c.position.copy(P).addScaledVector(d, -6.6).add(V(0, 1.95, 0)).addScaledVector(jig, 0.02 * pace); c.lookAt(P.x + d.x * 5, 0.75, P.z + d.z * 5); fov = 52 + 14 * pace; }
    else if (this.view === 'board') { c.position.copy(P).addScaledVector(dir, 0.2).add(V(0, 1.12, 0)).addScaledVector(jig, 0.006 * pace); const t = V(P.x, 0.5, P.z).addScaledVector(dir, 14).addScaledVector(right, r.k * 60); c.lookAt(t); c.rotateZ(-this.lean * 0.012); fov = 68 + 8 * pace; }
    else if (this.view === 'heli') { const a = h * 0 + this.orbit - 0.9; const q = V(P.x + Math.cos(a) * 24, 50, P.z - Math.sin(a) * 24); c.position.lerp(q, this.heli ? k * 0.4 : 1); this.heli = true; if (c.position.distanceTo(q) > 40) c.position.copy(q); c.lookAt(P.x + dir.x * 4, 0, P.z + dir.z * 4); fov = 30; }
    else { const n = W.road.n; let best = 1e9, sel = W.cams[0]; for (const q of W.cams) { const g = Math.abs(mod(me.f - q.i + n / 2, n) - n / 2 - 6); if (g < best) { best = g; sel = q; } } const cut = this.tv !== sel; if (cut) this.cutTo = true; this.tv = sel; c.position.copy(sel.p).addScaledVector(jig, 0.004); const d = sel.p.distanceTo(P), want = clamp(2 * Math.atan(4.6 / d) * 180 / Math.PI, 7, 58); this.tf = cut ? want : lerp(this.tf, want, 1 - Math.exp(-dt * 5)); fov = this.tf; this.tt = (this.tt || 0) + dt; const w = d * 0.0045, a = this.tt; c.lookAt(P.x + dir.x * 0.6 + (Math.sin(a * 1.7) + Math.sin(a * 3.1 + 1) * 0.5) * w, 0.55 + (Math.sin(a * 2.3 + 2) + Math.sin(a * 4.3) * 0.4) * w * 0.6, P.z + dir.z * 0.6 + Math.cos(a * 1.9) * w); }
    if (this.view !== 'heli') this.heli = false; if (this.view !== 'chase') this.ch = undefined;
    const low = matchMedia('(max-width: 960px)').matches ? 78 : this.view === 'chase' ? 70 : 40; c.setViewOffset(S.w, S.h, 0, low, S.w, S.h); c.aspect = S.w / S.h;   // frame the car above the dials
    c.fov = c.aspect < 1.2 && this.view !== 'tv' ? Math.min(82, fov * 1.2) : fov; c.updateProjectionMatrix();
  }
  render() {
    const S = this.S, st = this.W.key === 'street'; this.rig.updateMatrixWorld(); S.r.resetState();
    S.film.render(this.W.s, this.cam, { car: this.rig.matrixWorld, cut: this.cutTo, shutter: this.still ? 0 : 0.55, exposure: st ? 0.9 : 0.84, glow: 0.05, threshold: 1.7, grain: 0.015, vig: 0.42, fringe: this.view === 'tv' ? 0.012 : 0.006, warm: st ? 0.8 : 0.45 }); this.cutTo = false;
  }
  // figures for the screen
  info() {
    const d = this.me, kmh = d.v * 3.6, q = 0.5 * CAR.rho * d.v * d.v, top = [0, 95, 130, 165, 200, 235, 270, 308, 370]; let gear = 1; while (gear < 8 && kmh > top[gear]) gear++;
    const other = this.other; let gap = null; if (other) gap = (d.lap - other.lap) * other.prof.time + (this.timeAt(other, d.f) - other.t);
    return { kmh, gear, rpm: clamp(12000 * kmh / top[gear], 5200, 12200), lap: d.lap + 1, time: d.t, last: d.last, down: q * d.m.ClA * (d.open && !d.m.p.straight ? 0.62 : 1) / CAR.g, turn: Math.abs(d.v * d.v * this.r.k) / 9.81, brake: d.a < -6 ? clamp(-d.a / 45, 0.1, 1) : 0, gas: d.a > 0.4 || (d.a > -1.5 && Math.abs(this.r.k) < 1 / 380) ? 1 : d.a < -6 ? 0 : 0.45, slow: -d.a / 9.81, open: d.open, gap };
  }
  timeAt(d, f) { const i = Math.floor(f), T = d.prof.t; return lerp(T[i], T[i + 1], f - i); }
}

/* ---------- engine and wind noise, made from scratch ---------- */
export class Sound {
  toggle() { if (!this.c) this.build(); this.on = !this.on; this.on ? this.c.resume() : 0; this.out.gain.setTargetAtTime(this.on ? 0.22 : 0, this.c.currentTime, 0.08); return this.on; }
  build() {
    const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); const f = this.f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5; const sh = c.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.6); } sh.curve = cv; this.eg = c.createGain(); sh.connect(f); f.connect(this.eg); this.eg.connect(this.out);
    this.o = [[1, 'sawtooth', 0.5], [0.5, 'square', 0.3], [1.507, 'sawtooth', 0.16], [0.25, 'triangle', 0.4]].map(([k, t, g]) => { const o = c.createOscillator(), a = c.createGain(); o.type = t; a.gain.value = g; o.connect(a); a.connect(sh); o.start(); return [o, k]; });
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; s.loop = true; const w = c.createBiquadFilter(); w.type = 'bandpass'; w.frequency.value = 900; w.Q.value = 0.4; this.wg = c.createGain(); this.wg.gain.value = 0; s.connect(w); w.connect(this.wg); this.wg.connect(this.out); s.start();
  }
  set(i, live) { if (!this.on) return; const t = this.c.currentTime, hz = i.rpm / 60 * 3 * 0.55; for (const [o, k] of this.o) o.frequency.setTargetAtTime(hz * k, t, 0.03); this.f.frequency.setTargetAtTime(900 + i.gas * 3200 + i.rpm * 0.12, t, 0.05); this.eg.gain.setTargetAtTime(live ? 0.28 + 0.42 * i.gas : 0, t, 0.05); this.wg.gain.setTargetAtTime(live ? (i.kmh / 350) ** 2 * 0.5 : 0, t, 0.1); }
  hush() { if (this.on) this.set({ rpm: 5000, gas: 0, kmh: 0 }, false); }
}
