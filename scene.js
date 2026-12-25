/* The 3D wind tunnel: car, room, lights, smoke sheet and camera. The wings, floor and body are built from the same outlines the air simulation uses. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { Film, sky } from './film.js?v=7';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;
function table(rows) { return x => { if (x <= rows[0][0]) return rows[0][1]; for (let i = 1; i < rows.length; i++) if (x <= rows[i][0]) { const [a, p] = rows[i - 1], [b, q] = rows[i]; let t = (x - a) / (b - a); t = t * t * (3 - 2 * t) * 0.5 + t * 0.5; return p + (q - p) * t; } return rows[rows.length - 1][1]; }; }

export class Scene {
  constructor(canvas, onLost) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NoToneMapping; this.film = new Film(r); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.localClippingEnabled = true;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); onLost(); });
    this.gl = r.getContext(); this.s = new THREE.Scene(); this.s.background = new THREE.Color('#0c0f12'); this.s.fog = new THREE.Fog('#0c0f12', 9, 24);
    this.cam = new THREE.PerspectiveCamera(28, 2, 0.05, 60);
    this.cut = new THREE.Plane(V(0, 0, -1), 0); this.cutting = true; this.mats = []; this.spin = []; this.t = 0;
    this.materials(); this.room(); this.car(); this.lights(); this.arrows = this.makeArrows();
    sky(this.film, 'workshop.jpg').then(q => { this.s.environment = q.env; this.s.environmentIntensity = 0.13; this.s.environmentRotation.y = 2.1; }).catch(() => {});   // reflections of a real aerodynamics workshop
    this.view = { x: 2.55, y: 0.72, w: 6.6, h: 2.1, yaw: 0.0, pitch: 0.06 }; this.goal = { ...this.view };
  }
  mat(o) { const m = new THREE.MeshPhysicalMaterial({ envMapIntensity: 1, ...o }); return m; }
  // a twin of a material that disappears on the near side when the cutaway is on
  half(m) { if (!this.twins) this.twins = new Map(); if (!this.twins.has(m)) { const t = m.clone(); t.clippingPlanes = this.cutting ? [this.cut] : []; this.twins.set(m, t); this.mats.push(t); } return this.twins.get(m); }
  canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; }
  materials() {
    const twill = (d) => (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const over = (i + j) % 4 < 2; d(g, i * 8, j * 8, over); } };
    const weave = this.canvasTex(128, 128, twill((g, x, y, o) => { const q = o ? g.createLinearGradient(x, 0, x + 8, 0) : g.createLinearGradient(0, y, 0, y + 8); const a = o ? ['#131416', '#26282b', '#131416'] : ['#0b0c0d', '#17191b', '#0b0c0d']; q.addColorStop(0, a[0]); q.addColorStop(0.5, a[1]); q.addColorStop(1, a[2]); g.fillStyle = q; g.fillRect(x, y, 8, 8); }), [1, 1]);
    const weaveN = this.canvasTex(128, 128, twill((g, x, y, o) => { for (let k = 0; k < 8; k++) { const v = 128 + (k - 3.5) * 15; g.fillStyle = o ? `rgb(${v},128,245)` : `rgb(128,${v},245)`; o ? g.fillRect(x + k, y, 1, 8) : g.fillRect(x, y + k, 8, 1); } }), [1, 1]); weaveN.colorSpace = THREE.NoColorSpace;
    const flake = this.canvasTex(256, 256, (g) => { const d = g.createImageData(256, 256); for (let i = 0; i < 65536; i++) { d.data[4 * i] = 128 + (Math.random() - 0.5) * 34; d.data[4 * i + 1] = 128 + (Math.random() - 0.5) * 34; d.data[4 * i + 2] = 250; d.data[4 * i + 3] = 255; } g.putImageData(d, 0, 0); }, [14, 6]); flake.colorSpace = THREE.NoColorSpace; this.flake = flake;
    const tread = this.canvasTex(512, 512, (g) => { g.fillStyle = '#77777a'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 15000; i++) { const v = 95 + Math.random() * 60; g.fillStyle = `rgba(${v},${v},${v + 2},.35)`; g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 14, 1 + Math.random() * 1.6); } g.fillStyle = 'rgba(40,40,42,.5)'; for (const x of [0, 470]) g.fillRect(0, x, 512, 42); }, [6, 1]);
    this.weave = weave; const hatch = this.canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#24282c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a4046'; g.lineWidth = 3; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 32, h); g.lineTo(i * 32 + 64, 0); g.stroke(); } }, [16, 16]);
    this.M = {
      paint: this.mat({ color: '#ffffff', roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }),
      paint2: this.mat({ color: '#f5c400', roughness: 0.34, metalness: 0.14, normalMap: flake, normalScale: new THREE.Vector2(0.22, 0.22), clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide }),
      carbon: this.mat({ color: '#ffffff', map: weave, normalMap: weaveN, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.38, metalness: 0.35, clearcoat: 0.85, clearcoatRoughness: 0.12, side: THREE.DoubleSide }),
      floor: this.mat({ color: '#0d0e10', roughness: 0.8, metalness: 0, envMapIntensity: 0.4, side: THREE.DoubleSide }),
      plain: this.mat({ color: '#16181b', roughness: 0.5, metalness: 0.2, clearcoat: 0.4, side: THREE.DoubleSide }),
      tyre: this.mat({ color: '#2b2b2d', map: tread, bumpMap: tread, bumpScale: 0.4, roughness: 0.82, side: THREE.DoubleSide }), metal: this.mat({ color: '#8d9399', roughness: 0.3, metalness: 1, side: THREE.DoubleSide }),
      black: this.mat({ color: '#08090a', roughness: 0.7, side: THREE.DoubleSide }), glass: this.mat({ color: '#101820', roughness: 0.05, metalness: 0.9, side: THREE.DoubleSide }),
      helmet: this.mat({ color: '#f4f5f6', roughness: 0.25, clearcoat: 1, side: THREE.DoubleSide }),
      light: this.mat({ color: '#300', emissive: '#ff2418', emissiveIntensity: 5, side: THREE.DoubleSide }),
      capBody: new THREE.MeshBasicMaterial({ map: hatch, side: THREE.DoubleSide }), capFloor: new THREE.MeshBasicMaterial({ color: '#0f1113', side: THREE.DoubleSide }),
      capWing: new THREE.MeshBasicMaterial({ color: '#f5c400', side: THREE.DoubleSide }),
    };
  }
  lights() {
    const env = new THREE.Scene(); env.background = new THREE.Color('#15181b');
    const panel = (x, y, z, w, h, c, i, look = V(0, 0, 0)) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(look); env.add(m); };
    for (const x of [-4, 0, 4]) panel(x, 5, 0.6, 2.6, 0.7, '#ffffff', 11); panel(0, 1.6, 6, 11, 0.55, '#dfe9ff', 5); panel(0, 2.5, -6, 12, 0.6, '#fff1dc', 4); panel(-8, 2, 0, 3, 3, '#cfe0ff', 2.5); panel(8, 2, 0, 3, 3, '#ffe2c4', 1.6); panel(0, -4, 0, 20, 20, '#30343a', 1);
    const pm = new THREE.PMREMGenerator(this.r); this.s.environment = pm.fromScene(env, 0.02).texture; this.s.environmentIntensity = 0.75; pm.dispose();
    const key = new THREE.DirectionalLight('#ffffff', 2.1); key.position.set(1, 6, 2.6); key.target.position.set(2.4, 0, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 1024);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 2.4, bottom: -2.4, near: 1, far: 11 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.012; key.shadow.radius = 5; this.s.add(key, key.target); this.key = key;
    const rim = new THREE.DirectionalLight('#bcd4ff', 0.9); rim.position.set(6, 3, -5); this.s.add(rim); this.s.add(new THREE.HemisphereLight('#cfd9e4', '#2a2c2f', 0.35)); for (const x of [-3, 2.5, 8]) { const w = new THREE.PointLight('#e8f0ff', 9, 7, 1.6); w.position.set(x, 2.9, -1.7); this.s.add(w); }
  }
  room() {
    const g = this.roomG = new THREE.Group(); this.s.add(g); const std = o => new THREE.MeshStandardMaterial(o), box = (w, h, d, m, x, y, z) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.receiveShadow = true; g.add(q); return q; };
    const grit = (c, w, h, n, a, b, al) => { for (let i = 0; i < n; i++) { const v = a + Math.random() * (b - a); c.fillStyle = `rgba(${v},${v},${v + 2},${al})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1); } };
    // far wall: insulated steel panels, each a slightly different shade, with bolts and shadow gaps
    const wall = this.canvasTex(2048, 1024, (c, w, h) => { for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { const v = 78 + ((i * 7 + k * 5) % 4) * 4, x = i * 512, y = k * 512, l = c.createLinearGradient(0, y, 0, y + 512); l.addColorStop(0, `rgb(${v + 10},${v + 14},${v + 18})`); l.addColorStop(1, `rgb(${v - 6},${v - 2},${v + 2})`); c.fillStyle = l; c.fillRect(x, y, 512, 512); c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 5; c.strokeRect(x, y, 512, 512); c.strokeStyle = 'rgba(255,255,255,.10)'; c.lineWidth = 2; c.strokeRect(x + 5, y + 5, 502, 502); for (const bx of [28, 256, 484]) for (const by of [28, 256, 484]) { if (bx === 256 && by === 256) continue; c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(x + bx, y + by, 6, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(x + bx - 1.5, y + by - 1.5, 2.5, 0, 7); c.fill(); } } grit(c, w, h, 5000, 60, 120, 0.12); }, [3, 1]);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(26, 4.4), std({ map: wall, roughness: 0.55, metalness: 0.35, color: '#7b838b' })); back.position.set(3, 2.2, -2.6); back.receiveShadow = true; g.add(back);
    // control room behind glass
    const desk = this.canvasTex(1024, 256, (c, w, h) => { const l = c.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#0d1216'); l.addColorStop(1, '#1b2228'); c.fillStyle = l; c.fillRect(0, 0, w, h); for (let i = 0; i < 7; i++) { const x = 40 + i * 140, y = 120 + (i % 2) * 8; c.fillStyle = '#0b2a3a'; c.fillRect(x, y, 104, 58); c.strokeStyle = ['#58c7ff', '#7be08a', '#ffb648'][i % 3]; c.lineWidth = 2; c.beginPath(); for (let k = 0; k <= 24; k++) c.lineTo(x + 6 + k * 3.8, y + 32 + Math.sin(k * 0.7 + i) * 11 + Math.sin(k * 1.9) * 5); c.stroke(); } c.fillStyle = '#07090b'; for (const x of [215, 480, 760]) { c.beginPath(); c.arc(x, 104, 23, 0, 7); c.fill(); c.beginPath(); c.ellipse(x, 172, 46, 50, 0, 0, 7); c.fill(); } c.fillRect(0, 188, w, 68); });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.8), new THREE.MeshBasicMaterial({ map: desk, color: '#a9b2ba' })); win.position.set(1.2, 2.25, -2.57); g.add(win); const frame = std({ color: '#20252a', roughness: 0.4, metalness: 0.7 }); for (const [w, h, x, y] of [[3.76, 0.07, 1.2, 2.68], [3.76, 0.07, 1.2, 1.82], [0.07, 0.93, -0.64, 2.25], [0.07, 0.93, 3.04, 2.25], [0.035, 0.8, 1.2, 2.25]]) box(w, h, 0.06, frame, x, y, -2.55);
    // painted steel deck round the belt
    const deck = this.canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#6f767c'; c.fillRect(0, 0, w, h); grit(c, w, h, 9000, 90, 140, 0.22); c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 4; c.strokeRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2; c.strokeRect(4, 4, w - 8, h - 8); for (const x of [40, 512, 984]) for (const y of [40, 512, 984]) { c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.fillStyle = 'rgba(190,198,204,.5)'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); } }, [15, 6]);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 10.4), std({ map: deck, color: '#3b4146', roughness: 0.5, metalness: 0.2, envMapIntensity: 0.35 })); floor.rotation.x = -Math.PI / 2; floor.position.set(3, -0.012, 2.6); floor.receiveShadow = true; g.add(floor);
    // the rolling road: a tensioned belt with a tracking line along each edge and a joint to show it moving
    this.beltTex = this.canvasTex(2048, 1024, (c, w, h) => { c.fillStyle = '#1d1f21'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { const v = 22 + Math.random() * 40; c.fillStyle = `rgba(${v},${v},${v + 1},.28)`; c.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2); } for (let i = 0; i < 26000; i++) { const v = 20 + Math.random() * 55; c.fillStyle = `rgba(${v},${v},${v + 2},.5)`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1); } c.fillStyle = 'rgba(214,218,214,.55)'; for (const y of [26, h - 34]) c.fillRect(0, y, w, 8); for (const y of [60, h - 78]) for (let x = 0; x < w; x += 256) c.fillRect(x, y, 34, 18); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, 5, h); c.fillStyle = 'rgba(255,255,255,.09)'; c.fillRect(5, 0, 6, h); }, [3, 1]);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 2.5), std({ map: this.beltTex, roughness: 0.42, metalness: 0.25 })); belt.rotation.x = -Math.PI / 2; belt.position.set(2.5, 0, 0); belt.receiveShadow = true; g.add(belt);
    const edge = std({ color: '#a8afb5', roughness: 0.24, metalness: 0.95 }); for (const x of [-1.74, 6.74]) box(0.09, 0.02, 2.5, edge, x, -0.004, 0); for (const z of [-1.3, 1.3]) box(8.7, 0.022, 0.1, edge, 2.5, -0.004, z);
    // suction plate ahead of the belt: takes away the slow air next to the floor
    const holes = this.canvasTex(256, 256, (c, w) => { c.fillStyle = '#9ba2a8'; c.fillRect(0, 0, w, w); c.fillStyle = '#0a0b0c'; for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.beginPath(); c.arc(16 + i * 32 + (k % 2) * 16, 16 + k * 32, 7, 0, 7); c.fill(); } }, [6, 18]); const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.5), std({ map: holes, roughness: 0.35, metalness: 0.8 })); plate.rotation.x = -Math.PI / 2; plate.position.set(-2.24, 0.001, 0); g.add(plate);
    // honeycomb the air comes in through, and the fan far behind the car
    const comb = this.canvasTex(512, 512, (c, w) => { c.fillStyle = '#050607'; c.fillRect(0, 0, w, w); c.strokeStyle = '#7f888f'; c.lineWidth = 3; const r = w / 12 / Math.sqrt(3); for (let j = -1; j < 14; j++) for (let i = -1; i < 14; i++) { const x = (i + (j % 2 ? 0.5 : 0)) * w / 12, y = j * r * 1.5; c.beginPath(); for (let k = 0; k < 7; k++) c.lineTo(x + r * Math.sin(k * Math.PI / 3), y + r * Math.cos(k * Math.PI / 3)); c.stroke(); } }, [5, 4]); const mouth = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.4), std({ map: comb, roughness: 0.4, metalness: 0.6 })); mouth.position.set(-5.2, 2.2, 0); mouth.rotation.y = Math.PI / 2; g.add(mouth);
    const dark = std({ color: '#0a0c0e', roughness: 0.9 }), end = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.4), dark); end.position.set(12.6, 2.2, 0); end.rotation.y = -Math.PI / 2; g.add(end); const fan = this.fan = new THREE.Group(), blade = std({ color: '#7d868d', roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide }); for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.35, 0.42), blade); b.geometry.translate(0, 0.98, 0); b.rotation.set(i * Math.PI * 2 / 9, 0.65, 0, 'XYZ'); fan.add(b); } const hub = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 20), blade); hub.scale.x = 1.5; fan.add(hub); fan.position.set(12.2, 1.85, 0); g.add(fan); const ring = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.09, 14, 64), edge); ring.rotation.y = Math.PI / 2; ring.position.copy(fan.position); g.add(ring);
    // light strips in slim housings
    const lamp = new THREE.MeshBasicMaterial({ color: '#ffffff' }); lamp.color.multiplyScalar(1.9); const tray = std({ color: '#14171a', roughness: 0.6 }); for (let i = -2; i < 7; i++) { box(1.62, 0.07, 0.24, tray, i * 1.8, 3.33, -2.2); const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.13), lamp); m.position.set(i * 1.8, 3.285, -2.2); g.add(m); }
    // smoke rake: a slim strut with nozzles, in line with the slice
    const rake = this.rake = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: '#c3c9ce', roughness: 0.25, metalness: 1 }), bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.05, 16), steel); bar.scale.x = 2.4; bar.position.set(-1.36, 1.02, 0); rake.add(bar);
    for (let k = 0; k < 22; k++) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.1, 10), steel); n.rotation.z = Math.PI / 2; n.position.set(-1.27, 0.035 + k * 0.062 + k * k * 0.0011, 0); rake.add(n); } g.add(rake);
  }
  mesh(geo, mat, parent, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; (parent || this.carG).add(m); return m; }
  // skin a surface over cross-sections: at(x) gives {cy, h, w, z, n, top}
  loft(x0, x1, steps, at, seg = 40) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= steps; i++) {
      const x = lerp(x0, x1, i / steps), s = at(x);
      for (let k = 0; k <= seg; k++) {
        const a = k / seg * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), d = Math.sin(a), up = d > 0, e = 2 / (up ? s.n || 2.4 : s.nb || s.n || 2.4);
        pos.push(x, s.cy + Math.sign(d) * Math.abs(d) ** e * (up ? s.hu : s.hd), (s.z || 0) + Math.sign(c) * Math.abs(c) ** e * s.w); uv.push(i / steps, k / seg);
        if (i < steps && k < seg) { const q = i * (seg + 1) + k; idx.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
      }
    }
    for (const i of [0, steps]) { const s = at(lerp(x0, x1, i / steps)), c = pos.length / 3; pos.push(lerp(x0, x1, i / steps), s.cy, s.z || 0); uv.push(i / steps, 0.5); for (let k = 0; k < seg; k++) { const q = i * (seg + 1) + k; i ? idx.push(q, q + 1, c) : idx.push(q + 1, q, c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // stretch a side-on outline across the car; bend(z) can shift or shrink it towards the tips
  span(poly, z0, z1, n, bend) {
    const pos = [], idx = [], N = poly.length, cx = Math.min(...poly.map(p => p[0]));
    for (let i = 0; i <= n; i++) { const z = lerp(z0, z1, i / n), b = bend ? bend(z) : { s: 1, dx: 0, dy: 0 }; for (const [x, y] of poly) pos.push(cx + (x - cx) * b.s + b.dx, y + b.dy, z); }
    for (let i = 0; i < n; i++) for (let k = 0; k < N; k++) { const a = i * N + k, b = i * N + (k + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 9, pos[i + 2] * 9); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const caps = new THREE.ShapeGeometry(new THREE.Shape(poly.map(p => new THREE.Vector2(...p)))); return { g, caps };
  }
  // like span, but the outline itself changes across the car
  blend(at, z0, z1, n) {
    const pos = [], uv = [], idx = [], N = at(z0).length; for (let i = 0; i <= n; i++) { const z = lerp(z0, z1, i / n); for (const [x, y] of at(z)) { pos.push(x, y, z); uv.push(x * 9, z * 9); } if (i < n) for (let k = 0; k < N; k++) { const a = i * N + k, b = i * N + (k + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  rod(a, b, r, mat, parent, flat = 1) { const d = b.clone().sub(a), m = this.mesh(new THREE.CylinderGeometry(r, r, d.length(), 12), mat, parent); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.scale.x = flat; return m; }
  car() {
    const M = this.M, G = this.carG = new THREE.Group(); this.s.add(G); const A = CarGeo.AXLE;
    const top = table(CarGeo.TOP);
    const up = this.upper = new THREE.Group(); G.add(up);   // sprung parts: move with ride height
    // chassis and nose
    const nw = table([[0.1, 0.07], [0.3, 0.1], [0.9, 0.15], [1.5, 0.2], [2, 0.27], [2.5, 0.3], [2.95, 0.27]]), nb = table([[0.1, 0.385], [0.3, 0.375], [0.6, 0.344], [0.8, 0.308], [1, 0.262], [1.18, 0.212], [1.32, 0.168], [1.42, 0.135], [1.6, 0.1], [3, 0.1]]);
    const nt = x => x < 2.05 ? top(x) : lerp(0.65, 0.7, Math.min(1, (x - 2.05) / 0.5));
    this.noseTex = this.canvasTex(2048, 1024, () => {}); this.coverTex = this.canvasTex(2048, 1024, () => {}); this.podTex = this.canvasTex(2048, 1024, () => {});
    this.livs = []; const liv = t => { const m = this.mat({ map: t, roughness: 0.36, metalness: 0.32, normalMap: this.flake, normalScale: new THREE.Vector2(0.2, 0.2), clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide }); this.livs.push(m); return m; };
    this.mesh(this.loft(0.1, 2.95, 70, x => { const t = nt(x), b = nb(x), r = Math.min(1, Math.sqrt((x - 0.1) / 0.1 + 0.02)); const c = lerp(b, t, 0.45); return { cy: c, hu: (t - c) * r, hd: (c - b) * r, w: nw(x) * r, n: 2.8, nb: 3.4 }; }), liv(this.noseTex), up);
    // engine cover with airbox, narrowing to a fin
    const cw = table([[2.6, 0.12], [2.8, 0.14], [3.1, 0.17], [3.7, 0.15], [4.3, 0.09], [4.7, 0.055]]);
    this.mesh(this.loft(2.62, 4.7, 60, x => { const t = top(x), b = lerp(0.3, 0.27, (x - 2.6) / 2), c = lerp(b, t, 0.25); return { cy: c, hu: t - c, hd: c - b, w: cw(x) * 1.75, n: 1.35, nb: 3 }; }, 48), liv(this.coverTex), up);
    const inlet = this.mesh(new THREE.SphereGeometry(0.075, 24, 16), M.black, up); inlet.scale.set(0.35, 0.85, 1.05); inlet.position.set(2.7, 0.8, 0);
    const cam = this.mesh(new THREE.CapsuleGeometry(0.022, 0.16, 6, 12), M.paint2, up); cam.rotation.x = Math.PI / 2; cam.position.set(2.86, 0.93, 0);
    // sidepods with undercut, tapering to a 'coke bottle' tail
    const podLiv = liv(this.podTex);
    for (const sd of [1, -1]) {
      const pt = table([[1.92, 0.5], [2.05, 0.6], [2.4, 0.615], [3, 0.55], [3.6, 0.4], [4.2, 0.27], [4.45, 0.23]]), pb = table([[1.92, 0.43], [2.05, 0.37], [2.4, 0.26], [3, 0.16], [3.6, 0.14], [4.45, 0.15]]), pz = table([[1.92, 0.46], [2.4, 0.44], [3, 0.4], [3.7, 0.26], [4.45, 0.13]]), pw = table([[1.92, 0.2], [2.05, 0.255], [2.5, 0.275], [3, 0.265], [3.7, 0.19], [4.45, 0.08]]);
      this.mesh(this.loft(1.92, 4.45, 56, x => { const t = pt(x), b = pb(x), c = lerp(b, t, 0.62); return { cy: c, hu: t - c, hd: c - b, w: pw(x), z: sd * pz(x), n: 3.2, nb: 1.9 }; }), podLiv, up);
      const m = this.mesh(new THREE.BoxGeometry(0.02, 0.085, 0.36, 1, 1, 1), M.black, up); m.position.set(1.915, 0.505, sd * 0.47); m.rotation.y = sd * 0.1;
      const mir = this.mesh(new THREE.CapsuleGeometry(0.034, 0.12, 6, 14), M.paint2, up); mir.rotation.x = Math.PI / 2; mir.position.set(1.98, 0.735, sd * 0.47); this.rod(V(2.02, 0.62, sd * 0.27), V(1.99, 0.72, sd * 0.42), 0.007, M.carbon, up, 2.5);
      // turning vanes ahead of the floor
      for (let i = 0; i < 3; i++) { const f = this.mesh(new THREE.BoxGeometry(0.26, 0.1 - i * 0.012, 0.006), M.plain, up); f.position.set(1.64 + i * 0.06, 0.15, sd * (0.34 + i * 0.12)); f.rotation.set(0, -sd * (0.14 + i * 0.06), 0.06); }
    }
    // cockpit, driver, halo
    const pit = this.mesh(new THREE.SphereGeometry(0.2, 32, 16), M.black, up); pit.scale.set(1.75, 0.2, 1); pit.position.set(2.33, 0.68, 0);
    const pad = this.mesh(new THREE.TorusGeometry(0.17, 0.035, 10, 32, Math.PI * 1.25), M.plain, up); pad.rotation.set(Math.PI / 2, 0, -Math.PI * 0.625); pad.position.set(2.42, 0.705, 0);
    const hel = this.helmet = new THREE.Group(); up.add(hel); hel.position.set(2.42, 0.735, 0); const hs = this.mesh(new THREE.SphereGeometry(0.125, 40, 28), M.helmet, hel); hs.scale.set(1.12, 1.02, 0.92);
    const vis = this.mesh(new THREE.SphereGeometry(0.128, 40, 16, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.36, Math.PI * 0.2), M.glass, hel); vis.scale.set(1.12, 1.02, 0.93); vis.rotation.y = Math.PI / 2 * 0;
    const band = this.mesh(new THREE.TorusGeometry(0.121, 0.007, 8, 48), M.paint2, hel); band.rotation.x = Math.PI / 2; band.position.y = 0.055; band.scale.set(1.02, 0.84, 1);
    for (const sd of [1, -1]) { const c = new THREE.CatmullRomCurve3([V(1.98, 0.86, 0), V(2.06, 0.872, sd * 0.13), V(2.25, 0.872, sd * 0.225), V(2.5, 0.86, sd * 0.25), V(2.7, 0.81, sd * 0.235), V(2.82, 0.74, sd * 0.22)]); this.mesh(new THREE.TubeGeometry(c, 48, 0.021, 12), M.carbon, up); }
    this.rod(V(1.97, 0.64, 0), V(1.985, 0.86, 0), 0.016, M.carbon, up, 1); 
    // driver's hands, wheel and shoulders; cooling slots; aerials
    const suit = this.mat({ color: '#e9eaec', roughness: 0.85, side: THREE.DoubleSide }), glove = this.mat({ color: '#1b1d20', roughness: 0.8, side: THREE.DoubleSide }); const sw = this.mesh(new THREE.BoxGeometry(0.03, 0.12, 0.25, 1, 1, 1), M.carbon, up); sw.position.set(2.1, 0.665, 0); sw.rotation.z = -0.45; const lcd = this.mesh(new THREE.PlaneGeometry(0.1, 0.05), new THREE.MeshBasicMaterial({ color: '#5ee0c0' }), up, false); lcd.position.set(2.119, 0.68, 0); lcd.rotation.set(0, Math.PI / 2, 0); 
    for (const sd of [1, -1]) { const h = this.mesh(new THREE.SphereGeometry(0.042, 16, 12), glove, up); h.position.set(2.115, 0.665, sd * 0.125); h.scale.set(0.9, 1.25, 0.8); this.rod(V(2.14, 0.655, sd * 0.13), V(2.36, 0.6, sd * 0.19), 0.036, suit, up); const sh = this.mesh(new THREE.SphereGeometry(0.1, 20, 14), suit, up); sh.position.set(2.42, 0.61, sd * 0.14); sh.scale.set(0.8, 0.7, 1); }
    for (const z of [0.05, -0.05]) this.rod(V(1.62, 0.6, z), V(1.6, 0.68, z), 0.003, M.plain, up); this.rod(V(1.35, 0.585, 0), V(1.35, 0.66, 0), 0.004, M.metal, up); this.rod(V(1.35, 0.66, 0), V(1.3, 0.66, 0), 0.004, M.metal, up);
    for (const sd of [1, -1]) for (let i = 0; i < 6; i++) { const q = this.mesh(new THREE.BoxGeometry(0.055, 0.004, 0.17 - i * 0.012), M.black, up, false); q.position.set(2.75 + i * 0.085, 0.594 - i * 0.0105, sd * (0.43 - i * 0.004)); q.rotation.z = -0.16; }
    // rear crash structure, rain light, exhaust, wing supports
    const rl = this.mesh(new THREE.BoxGeometry(0.02, 0.11, 0.055), M.light, up); rl.position.set(4.79, 0.37, 0); const ex = this.mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.14, 24, 1, true), M.metal, up); ex.rotation.z = Math.PI / 2; ex.position.set(4.72, 0.47, 0);
for (const sd of [1, -1]) { const h = new THREE.Shape([[4.42, 0.44], [4.56, 0.42], [4.7, 0.7], [4.6, 0.71]].map(q => new THREE.Vector2(...q))), m = this.mesh(new THREE.ExtrudeGeometry(h, { depth: 0.012, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), M.carbon, up); m.position.z = sd * 0.075 - 0.006; }
    // suspension
    for (const [x, z, hz, y0, y1, arms] of [[A.front, 0.15, 0.68, 0.4, 0.53, [-0.34, 0.3]], [A.rear, 0.13, 0.62, 0.24, 0.42, [-0.42, 0.22]]]) for (const sd of [1, -1]) for (const [bi, bo] of [[y0, 0.22], [y1, 0.49]]) { for (const dx of arms) this.rod(V(x + dx, bi, sd * z), V(x, bo, sd * hz), 0.011, this.half(M.carbon), G, 2.6); }
    for (const sd of [1, -1]) { this.rod(V(A.front - 0.02, 0.5, sd * 0.16), V(A.front, 0.2, sd * 0.64), 0.01, this.half(M.carbon), G, 2); this.rod(V(A.rear, 0.3, sd * 0.1), V(A.rear, 0.33, sd * 0.66), 0.018, this.half(M.metal), G); }
    this.wheels(); this.winglets(); this.dyn = new THREE.Group(); G.add(this.dyn);
  }
  wheels() {
    const M = this.M, A = CarGeo.AXLE, r = A.r;
    const side = this.sideTex = this.canvasTex(1024, 1024, () => {}), side2 = this.sideBlur = this.canvasTex(512, 512, () => {});
    const spokes = (g, w) => { const k = w / 512; g.save(); g.translate(w / 2, w / 2); g.scale(k, k); g.fillStyle = '#070808'; g.beginPath(); g.arc(0, 0, 256, 0, 7); g.fill(); const d = g.createRadialGradient(0, 0, 60, 0, 0, 200); d.addColorStop(0, '#2c2523'); d.addColorStop(1, '#0f0f10'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 196, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3; for (let i = 0; i < 40; i++) { g.save(); g.rotate(i * Math.PI / 20); g.beginPath(); g.arc(120, 0, 3, 0, 7); g.arc(158, 6, 3, 0, 7); g.stroke(); g.restore(); }
      for (let i = 0; i < 10; i++) { g.save(); g.rotate(i * Math.PI / 5); for (const [o, c0, c1] of [[4, 'rgba(0,0,0,.55)', 'rgba(0,0,0,.55)'], [0, '#6d747b', '#33373c']]) { const q = g.createLinearGradient(-16, 0, 16, 0); q.addColorStop(0, c1); q.addColorStop(0.45, c0); q.addColorStop(0.6, c0); q.addColorStop(1, c1); g.fillStyle = q; g.beginPath(); g.moveTo(-10 + o, -34); g.bezierCurveTo(-7 + o, -120, -9 + o, -170, -24 + o, -236); g.lineTo(24 + o, -236); g.bezierCurveTo(9 + o, -170, 7 + o, -120, 10 + o, -34); g.fill(); } g.restore(); }
      const l = g.createLinearGradient(-200, -240, 200, 240); l.addColorStop(0, '#9aa1a8'); l.addColorStop(0.4, '#3b4046'); l.addColorStop(0.6, '#53595f'); l.addColorStop(1, '#23262a'); g.strokeStyle = l; g.lineWidth = 17; g.beginPath(); g.arc(0, 0, 241, 0, 7); g.stroke(); g.fillStyle = '#4a5056'; g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fill(); g.fillStyle = '#c23b2c'; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(26 * Math.cos(i * Math.PI / 3), 26 * Math.sin(i * Math.PI / 3)); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.restore(); };
    this.whirl = (src, dst) => { const g = dst.image.getContext('2d'), w = dst.image.width, n = 72; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, w); for (let i = 0; i < n; i++) { g.setTransform(1, 0, 0, 1, w / 2, w / 2); g.rotate(i * Math.PI * 2 / n); g.globalAlpha = 1 / (i + 1); g.drawImage(src.image, -w / 2, -w / 2, w, w); } g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0); dst.needsUpdate = true; };
    const rim = this.rimTex = this.canvasTex(1024, 1024, spokes), rim2 = this.rimBlur = this.canvasTex(512, 512, () => {}); this.whirl(rim, rim2);
    const hot = this.canvasTex(256, 256, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); const q = g.createRadialGradient(128, 128, 26, 128, 128, 104); q.addColorStop(0, '#000'); q.addColorStop(0.25, '#5a2608'); q.addColorStop(0.7, '#ff7a22'); q.addColorStop(0.95, '#c43c08'); q.addColorStop(1, '#000'); g.fillStyle = q; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.fill(); });
    const sm = this.half(this.mat({ map: side, roughness: 0.8, side: THREE.DoubleSide })), rm = this.half(this.mat({ map: rim, emissiveMap: hot, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide }));
    this.wheelMats = [sm, rm];
    for (const [x, z, w] of [[A.front, 0.81, 0.28], [A.rear, 0.765, 0.37]]) for (const sd of [1, -1]) {
      const g = new THREE.Group(); g.position.set(x, r, sd * z); this.carG.add(g); const h = w / 2, p = [];
      const prof = [[0.245, -h * 0.86], [0.3, -h], [0.335, -h * 0.97], [0.35, -h * 0.86], [r, -h * 0.6], [r + 0.0005, 0], [r, h * 0.6], [0.35, h * 0.86], [0.335, h * 0.97], [0.3, h], [0.245, h * 0.86]]; for (const q of prof) p.push(new THREE.Vector2(...q));
      const t = this.mesh(new THREE.LatheGeometry(new THREE.SplineCurve(p).getPoints(48), 72), this.half(M.tyre), g); t.rotation.x = Math.PI / 2;
      for (const f of [1, -1]) { const s = this.mesh(new THREE.RingGeometry(0.24, 0.338, 72, 1), sm, g, false); s.position.z = f * (h + 0.0015); if (f < 0) s.rotation.y = Math.PI; const d = this.mesh(new THREE.CircleGeometry(0.243, 48), rm, g, false); d.position.z = f * h * 0.8; if (f < 0) d.rotation.y = Math.PI; }
      const b = this.mesh(new THREE.CylinderGeometry(0.243, 0.243, w * 0.78, 48, 1, true), this.half(M.metal), g, false); b.rotation.x = Math.PI / 2; this.spin.push(g);
    }
  }
  winglets() {
    const M = this.M; this.endF = []; this.endR = [];
    const plate = (pts, z, mat) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const m = this.mesh(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 12 }), mat); m.position.z = z; return m; };
    for (const sd of [1, -1]) {
      plate([[-0.24, 0.05], [0.46, 0.05], [0.5, 0.1], [0.47, 0.27], [0.36, 0.29], [0, 0.21], [-0.22, 0.13]], sd * 0.94 - 0.006, this.half(M.paint2));
      plate([[4.44, 0.62], [5.12, 0.6], [5.2, 0.7], [5.2, 1.03], [5.1, 1.06], [4.6, 0.98], [4.46, 0.86]], sd * 0.49 - 0.006, this.half(M.paint2));
      plate([[4.62, 0.3], [4.95, 0.3], [5.08, 0.62], [4.7, 0.63]], sd * 0.49 - 0.006, this.half(M.carbon));
      const p = new THREE.CatmullRomCurve3([V(0.24, 0.39, sd * 0.07), V(0.1, 0.27, sd * 0.09), V(-0.05, 0.13, sd * 0.1)]); const m = this.mesh(new THREE.TubeGeometry(p, 16, 0.012, 8), this.half(M.carbon)); m.scale.x = 1;
    }
  }
  // rebuild the parts that change with the setup
  shape(p, open) {
    const M = this.M, D = this.dyn; for (const m of [...D.children]) { m.geometry.dispose(); D.remove(m); } this.caps = [];
    const cap = (g, mat, z) => { const m = new THREE.Mesh(g, mat); m.position.z = z; m.userData.slice = z > 0.1 ? 'wing' : 'centre'; m.visible = this.cutting && m.userData.slice === (this.slice || 'centre'); D.add(m); this.caps.push(m); };
    const sweep = z => { const t = Math.max(0, (Math.abs(z) - 0.25) / 0.7); return { s: 1 - 0.12 * t * t, dx: 0.1 * t * t, dy: 0.012 * Math.sin(t * 3.1) }; }, flat = CarGeo.neutral(p);
    for (const w of CarGeo.wings(p, open)) {
      const mat = this.half(w.el === 0 ? M.carbon : w.el === 3 ? M.plain : M.paint2);
      if (w.comp === 1) {   // flat in the middle, working outboard, as the rules ask
        if (w.el === 0) this.mesh(this.blend(z => { const t = Math.min(1, Math.max(0, (Math.abs(z) - 0.12) / 0.14)), k = t * t * (3 - 2 * t), b = sweep(z), x0 = w.poly[0][0]; return w.poly.map(([x, y], i) => [lerp(flat[i][0], x0 + (x - x0) * b.s + b.dx, k), lerp(flat[i][1], y + b.dy, k)]); }, -0.935, 0.935, 44), mat, D);
        else for (const sd of [1, -1]) { const { g } = this.span(w.poly, sd > 0 ? 0.2 : -0.935, sd > 0 ? 0.935 : -0.2, 16, sweep); this.mesh(g, mat, D); for (const z of [0.2]) { const c = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(w.poly.map(q => new THREE.Vector2(...q)))), mat); c.position.z = sd * z; D.add(c); } }
        const b = sweep(CarGeo.WING_Z), x0 = Math.min(...w.poly.map(q => q[0])); cap(new THREE.ShapeGeometry(new THREE.Shape(w.poly.map(([x, y]) => new THREE.Vector2(x0 + (x - x0) * b.s + b.dx, y + b.dy)))), M.capWing, CarGeo.WING_Z + 0.016);
      } else { const { g, caps } = this.span(w.poly, -0.485, 0.485, 2, null); this.mesh(g, mat, D); cap(caps, M.capWing, 0.016); }
    }
    cap(new THREE.ShapeGeometry(new THREE.Shape(flat.map(q => new THREE.Vector2(...q)))), M.capWing, 0.016);
    for (const [poly, mat] of [[CarGeo.body(p), M.capBody], [CarGeo.floor(p), M.capFloor]]) { cap(new THREE.ShapeGeometry(new THREE.Shape(poly.map(q => new THREE.Vector2(...q)))), mat, 0.0135); const c = this.caps[this.caps.length - 1]; c.renderOrder = mat === M.capFloor ? 4 : 3; c.userData.deep = true; c.visible = this.cutting && !!this.deep && this.slice === 'centre'; }
    // floor: width follows the plan shape of a real floor
    const fw = table([[1.42, 0.3], [1.55, 0.52], [2, 0.74], [3.4, 0.74], [3.8, 0.6], [4.05, 0.52], [4.78, 0.52]]), pos = [], idx = [], uv = [], n = 60, F = CarGeo.FLOOR;
    for (let i = 0; i <= n; i++) { const x = lerp(F.x0, F.x1, i / n), y = CarGeo.floorY(p, x), w = fw(x), t = 0.028; for (const [z, yy] of [[-w, y], [w, y], [w, y + t], [-w, y + t]]) { pos.push(x, yy, z); uv.push(x * 6, z * 6); } if (i < n) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; idx.push(a, b, a + 4, b, b + 4, a + 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); this.mesh(g.toNonIndexed(), M.floor, D); D.children[D.children.length - 1].geometry.computeVertexNormals();
    for (const sd of [1, -1]) for (const z of [0.2, 0.505]) { const o = []; for (let i = 0; i <= 12; i++) { const x = lerp(3.95, 4.78, i / 12); o.push([x, CarGeo.floorY(p, x)]); } const lo = [[4.78, 0.09 + p.ride / 1000 * 0.6], [3.95, CarGeo.floorY(p, 3.95) - 0.004]]; const s = this.span([...o, ...lo], sd * z - 0.004, sd * z + 0.004, 1); this.mesh(s.g, this.half(M.carbon), D); }
    this.upper.position.y = CarGeo.heave(p, 0); this.upper.rotation.z = -Math.atan((CarGeo.heave(p, 4) - CarGeo.heave(p, 1)) / -3); this.upperTilt = this.upper.rotation.z;
  }
  // real speed: rims and tyre lettering smear, and the brakes glow
  wheelLook(fast, heat) { const [sm, rm] = this.wheelMats; if (fast !== this.wasFast) { this.wasFast = fast; sm.map = fast ? this.sideBlur : this.sideTex; rm.map = fast ? this.rimBlur : this.rimTex; } rm.emissiveIntensity = heat; }
  // paint is toned down outdoors, where the sun is many times brighter than the tunnel lamps
  daylight(on) { this.sunny = on; const k = on ? 0.55 : 1; for (const m of this.livs) m.color.setScalar(k); if (this.paintC) for (const m of [this.M.paint2, this.half(this.M.paint2)]) m.color.copy(this.paintC).multiplyScalar(k); }
  livery(color, num, name) {
    const c = new THREE.Color(color), dark = '#111316', L = this.M; this.paintC = c; this.daylight(this.sunny); L.capWing.color.copy(c);
    const F = 'Barlow Condensed, Arial Narrow, sans-serif', re = (t, d, k = 2) => { const g = t.image.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); d(g, t.image.width / k, t.image.height / k); t.needsUpdate = true; };
    const seam = (g, pts) => { for (const [o, col] of [[0, 'rgba(0,0,0,.5)'], [1, 'rgba(255,255,255,.22)']]) { g.strokeStyle = col; g.lineWidth = 0.9; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x + o, y + o) : g.moveTo(x + o, y + o)); g.stroke(); } }, bolts = (g, list) => { for (const [x, y] of list) { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(x, y, 1.5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x - 0.4, y - 0.4, 0.7, 0, 7); g.fill(); } };
    const fade = (g, w, h, y0, y1, c0, c1) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0)); }, clear = dark + '00';
    const sides = (g, w, h, list) => { for (const [t, x, y, size, col, max, style = ''] of list) for (const [yy, r] of [[y, Math.PI], [1 - y, 0]]) { g.save(); g.translate(w * x, h * yy); g.rotate(r); g.scale(0.8, 0.8); g.fillStyle = col; g.font = `${style} 700 ${size}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0, max); g.restore(); } };
    // v = 0 underneath, 0.25 left flank, 0.5 top, 0.75 right flank (canvas y runs down)
    re(this.noseTex, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = dark; g.fillRect(0, 0, w, h * 0.15); g.fillRect(0, h * 0.85, w, h * 0.15); fade(g, w, h, h * 0.15, h * 0.25, dark, clear); fade(g, w, h, h * 0.85, h * 0.75, dark, clear); g.fillStyle = '#f4f4f1'; g.beginPath(); g.moveTo(0, h * 0.45); g.bezierCurveTo(w * 0.4, h * 0.43, w * 0.7, h * 0.33, w, h * 0.29); g.lineTo(w, h * 0.71); g.bezierCurveTo(w * 0.7, h * 0.67, w * 0.4, h * 0.57, 0, h * 0.55); g.fill(); g.fillStyle = dark; g.beginPath(); g.moveTo(w * 0.46, h * 0.5); g.bezierCurveTo(w * 0.7, h * 0.46, w * 0.85, h * 0.4, w, h * 0.38); g.lineTo(w, h * 0.62); g.bezierCurveTo(w * 0.85, h * 0.6, w * 0.7, h * 0.54, w * 0.46, h * 0.5); g.fill();
      g.save(); g.translate(w * 0.24, h * 0.5); g.rotate(-Math.PI / 2); g.fillStyle = dark; g.font = `700 64px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(0.9, 1.4); g.fillText(num, 0, 0); g.restore(); sides(g, w, h, [['SMOKE & CO', 0.42, 0.33, 34, '#ffffff', 200], ['GURNEY', 0.68, 0.24, 36, '#ffffff', 200]]); for (const x of [0.13, 0.36, 0.545, 0.8]) seam(g, [[w * x, h * 0.16], [w * x, h * 0.84]]); for (const y of [0.3, 0.7]) seam(g, [[w * 0.55, h * y], [w * 0.8, h * y]]); bolts(g, [0.2, 0.3, 0.4, 0.6, 0.7, 0.8].flatMap(y => [[w * 0.137, h * y], [w * 0.353, h * y], [w * 0.55, h * y], [w * 0.793, h * y]])); });
    re(this.coverTex, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f1'; g.beginPath(); g.moveTo(0, h * 0.41); g.bezierCurveTo(w * 0.3, h * 0.43, w * 0.7, h * 0.475, w, h * 0.48); g.lineTo(w, h * 0.52); g.bezierCurveTo(w * 0.7, h * 0.525, w * 0.3, h * 0.57, 0, h * 0.59); g.fill(); g.fillStyle = dark; g.fillRect(0, 0, w, h * 0.17); g.fillRect(0, h * 0.83, w, h * 0.17); fade(g, w, h, h * 0.17, h * 0.27, dark, clear); fade(g, w, h, h * 0.83, h * 0.73, dark, clear);
      for (const [y, r] of [[0.34, Math.PI], [0.66, 0]]) { g.save(); g.translate(w * 0.42, h * y); g.rotate(r); g.fillStyle = '#f4f4f1'; g.beginPath(); g.ellipse(0, 0, 60, 48, 0, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = dark; g.stroke(); g.fillStyle = dark; g.font = `italic 700 90px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, 0, 0); g.restore(); } sides(g, w, h, [['DOWNFORCE', 0.68, 0.35, 34, '#ffffff', 220]]);
      seam(g, [[w * 0.2, h * 0.18], [w * 0.2, h * 0.4], [w * 0.84, h * 0.46], [w * 0.84, h * 0.2]]); seam(g, [[w * 0.2, h * 0.82], [w * 0.2, h * 0.6], [w * 0.84, h * 0.54], [w * 0.84, h * 0.8]]); bolts(g, [0.23, 0.36, 0.52, 0.66, 0.8].flatMap(x => [[w * x, h * (0.415 + x * 0.05)], [w * x, h * (0.585 - x * 0.05)]])); for (const y of [0.24, 0.76]) for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(0,0,0,.8)'; g.save(); g.translate(w * (0.72 + i * 0.022), h * y); g.transform(1, 0, y < 0.5 ? -0.4 : 0.4, 1, 0, 0); g.fillRect(0, -15, 9, 30); g.restore(); } });
    re(this.podTex, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = dark; g.fillRect(0, 0, w, h * 0.19); g.fillRect(0, h * 0.81, w, h * 0.19); fade(g, w, h, h * 0.19, h * 0.25, dark, clear); fade(g, w, h, h * 0.81, h * 0.75, dark, clear); g.fillStyle = '#f4f4f1'; for (const y of [0.252, 0.73]) g.fillRect(0, h * y, w, h * 0.014); const q = g.createLinearGradient(w * 0.6, 0, w, 0); q.addColorStop(0, clear); q.addColorStop(1, dark); g.fillStyle = q; g.fillRect(w * 0.6, 0, w * 0.4, h); sides(g, w, h, [[name.toUpperCase(), 0.34, 0.345, 92, '#ffffff', 560], ['SLIPSTREAM', 0.64, 0.33, 34, '#ffffff', 220]]); seam(g, [[w * 0.09, h * 0.2], [w * 0.09, h * 0.8]]); seam(g, [[w * 0.56, h * 0.26], [w * 0.56, h * 0.74]]); bolts(g, [0.28, 0.4, 0.5, 0.6, 0.72].flatMap(y => [[w * 0.1, h * y], [w * 0.55, h * y]])); });
    re(this.sideTex, (g, w) => { g.fillStyle = '#1a1a1b'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${i % 2 ? 60 : 8},${i % 2 ? 60 : 8},${i % 2 ? 62 : 8},.35)`; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, w * (0.355 + i * 0.0056), 0, 7); g.stroke(); } g.strokeStyle = '#f2c81c'; g.lineWidth = 15; for (const a of [0.25, Math.PI + 0.25]) { g.beginPath(); g.arc(0, 0, w * 0.445, a, a + 2.1); g.stroke(); } g.fillStyle = '#deded9'; g.font = `700 62px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const o of [-Math.PI / 2, Math.PI / 2]) [...'TUNNEL'].forEach((ch, i) => { g.save(); g.rotate(o + (i - 2.5) * 0.105 + Math.PI / 2); g.fillText(ch, 0, -w * 0.43); g.restore(); }); }, 1); this.whirl(this.sideTex, this.sideBlur);
  }
  // the lit sheet of air on the car's centreline
  sheet(air, smoke) {
    this.air = air; this.smoke = smoke; const wrap = () => { const t = new THREE.Texture(); t.minFilter = t.magFilter = THREE.NearestFilter; return t; }; this.tw = {}; for (const k of ['F0', 'F1', 'F2', 'S0', 'S1', 'S2', 'G0', 'G1', 'G2', 'smoke']) this.tw[k] = wrap(); this.slice = 'centre';
    const m = this.sheetM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { ...Object.fromEntries(['F0', 'F1', 'F2', 'S0', 'S1', 'S2', 'G0', 'G1', 'G2'].map(k => ['u' + k, { value: this.tw[k] }])), uB: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uX: { value: new THREE.Vector2(-1.5, 8.1) }, uTop: { value: 2.8 }, uSmoke: { value: this.tw.smoke }, uWin: { value: new THREE.Vector4(0, 0, 1, 1) }, uRes: { value: 64 }, uMode: { value: 0 }, uTint: { value: new THREE.Color('#ff7a1a') }, uPx: { value: 0.003 }, uExp: { value: 1 } },
      vertexShader: `out vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; precision highp sampler2D; in vec2 vP; out vec4 o; ${AirSim.FIELD} uniform sampler2D uG0,uG1,uG2,uSmoke; uniform vec2 uX; uniform float uTop; uniform vec4 uWin; uniform float uRes,uPx,uExp; uniform int uMode; vec3 unfilm(vec3 c){ vec3 y = clamp(pow(c,vec3(2.2)),0.,.96), b = .59*y-.03, a = 2.43*y-2.51; return (-b-sqrt(max(b*b-4.*a*.14*y,0.)))/(2.*a)/uExp; } uniform vec3 uTint;
      vec3 refAt(int k, ivec2 c){ return k == 0 ? texelFetch(uG0,c,0).xyz : k == 1 ? texelFetch(uG1,c,0).xyz : texelFetch(uG2,c,0).xyz; }
      // density change and velocity, smoothed over nine cells; which = 0: live, 1: average now, 2: average before
      vec3 air(vec2 p, int which){ int k = blockAt(p); vec2 g = cellOf(k,p); ivec2 s = sizeOf(k), c = ivec2(floor(g+.5)); vec2 f = g-vec2(c); vec2 w[3] = vec2[3](.5*(.5-f)*(.5-f), .75-f*f, .5*(.5+f)*(.5+f)); vec3 v = vec3(0); float t = 0.;
        for(int j=0;j<3;j++) for(int i=0;i<3;i++){ ivec2 q = clamp(c+ivec2(i-1,j-1), ivec2(0,1), s-1); float n = w[i].x*w[j].y; if(solidAt(k,q) == 0.){ v += n*(which == 2 ? refAt(k,q) : which == 1 ? flowAt(k,q).xyz : flowAt(k,q).yzw); t += n; } } return t > .02 ? v/t : vec3(9,0,0); }
      vec3 turbo(float x){ x = clamp(x,0.,1.); vec4 a = vec4(1.,x,x*x,x*x*x); vec2 b = a.zw*a.z; return vec3(dot(a,vec4(.13572138,4.6153926,-42.66032258,132.13108234))+dot(b,vec2(-152.94239396,59.28637943)), dot(a,vec4(.09140261,2.19418839,4.84296658,-14.18503333))+dot(b,vec2(4.27729857,2.82956604)), dot(a,vec4(.1066733,12.64194608,-60.58204836,110.36276771))+dot(b,vec2(-89.90310912,27.34824973))); }
      vec2 den(vec2 p){ return texture(uSmoke,(p-uWin.xy)/(uWin.zw-uWin.xy)).xy; }
      void main(){
        vec4 c = vec4(0); float edge = smoothstep(uX.x,uX.x+.3,vP.x)*smoothstep(uX.y-.4,uX.y-1.1,vP.x)*smoothstep(uTop-.18,uTop-.5,vP.y); if(edge <= 0.) discard; float h = 1.5/uB[blockAt(vP)].z;
        if(uMode == 4){ float n = (length(air(vP,1).yz)-length(air(vP,2).yz))/.1, k = clamp((abs(n)-.025)/.3,0.,1.); c = vec4(n<0. ? mix(vec3(.12,.42,1.),vec3(.7,.9,1.),smoothstep(.5,1.,k)) : mix(vec3(1.,.3,.08),vec3(1.,.9,.5),smoothstep(.5,1.,k)), .95*pow(k,.45)); c.a *= edge; }
        else if(uMode > 0){ vec3 a = air(vP,0); if(a.x > 8.) discard;
          if(uMode == 1) c = vec4(turbo(.06+length(a.yz)/.1/1.75*.9), .9);
          else if(uMode == 2){ float cp = a.x/3./.005, k = clamp(abs(cp)/(cp<0.?2.6:1.),0.,1.); vec3 z = vec3(.13,.145,.16); c = vec4(cp<0. ? mix(mix(z,vec3(.08,.3,.86),smoothstep(0.,.45,k)),vec3(.66,.9,1.),smoothstep(.4,1.,k)) : mix(mix(z,vec3(.86,.16,.09),smoothstep(0.,.5,k)),vec3(1.,.86,.46),smoothstep(.5,1.,k)), .62+.3*smoothstep(0.,.25,k)); }
          else { float w = (air(vP+vec2(h,0),0).z-air(vP-vec2(h,0),0).z-air(vP+vec2(0,h),0).y+air(vP-vec2(0,h),0).y)/(2.*h)/.1, k = clamp((abs(w)-1.6)/15.,0.,1.); c = vec4(w<0. ? vec3(.1,.9,.75) : vec3(1.,.25,.6), .92*pow(k,.55)); c.rgb += .5*smoothstep(.7,1.,k); }
          c.a *= edge; }
        vec2 d = den(vP); float k = uMode == 0 ? 1. : 0.;
        vec2 gr = vec2(dot(den(vP+vec2(uPx,0))-den(vP-vec2(uPx,0)),vec2(1)), dot(den(vP+vec2(0,uPx))-den(vP-vec2(0,uPx)),vec2(1)));
        float s = d.x*k, a = 1.-exp(-s*1.25), b = 1.-exp(-d.y*1.7), lit = clamp(.9-.42*gr.y/(.35+length(gr)+s),.5,1.2); 
        vec3 sc = mix(vec3(.80,.86,.92), vec3(1.), clamp(s*.35,0.,1.))*lit; 
        c = vec4(mix(c.rgb, sc, a*edge*.95), 1.-(1.-c.a)*(1.-a*edge*.95)); c = vec4(mix(c.rgb, uTint*lit*1.15, b), 1.-(1.-c.a)*(1.-b));
        if(c.a < .003) discard; o = vec4(unfilm(c.rgb),c.a);
      }` });
    const p = this.sheetMesh = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.8), m); p.geometry.translate(3.3, 1.4, 0); p.position.z = 0.012; p.renderOrder = 5; p.frustumCulled = false; this.s.add(p);
  }
  point(tex, gltex) { this.r.properties.get(tex).__webglTexture = gltex; this.r.properties.get(tex).__webglInit = true; }
  makeArrows() {
    const o = {}; const mk = col => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95, toneMapped: false }), a = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 16), m), b = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 20), m); a.renderOrder = b.renderOrder = 9; g.add(a, b); g.visible = false; this.s.add(g); return g; };
    o[1] = mk('#ffffff'); o[3] = mk('#ffffff'); o[4] = mk('#ffffff'); o.drag = mk('#58c7ff'); return o;
  }
  setArrow(k, x, y, len, dir) { const g = this.arrows[k]; if (!len || Math.abs(len) < 0.05) { g.visible = false; return; } g.visible = true; g.position.set(x, y, (this.sliceZ || 0) + 0.06); const L = Math.abs(len), [a, b] = g.children; a.scale.y = L; a.position.y = L / 2; b.position.y = L + 0.05; g.rotation.z = dir === 'x' ? -Math.PI / 2 : len > 0 ? Math.PI : 0; }
  // which slice the light sheet and the cutaway sit on: 0 = middle of the car, or out through the front wing
  setSlice(name) { this.slice = name; const z = name === 'wing' ? CarGeo.WING_Z : 0; this.sliceZ = z; this.cut.constant = z; this.sheetMesh.position.z = z + 0.012; this.smoke.show(name); for (const g of Object.values(this.arrows)) g.position.z = z + 0.06; this.setCut(this.cutting); }
  // deep: slice the whole car down the middle, to see under the floor
  setDeep(v) { this.deep = v; this.setCut(this.cutting); }
  setCut(v) { this.cutting = v; const deep = v && this.deep && this.slice === 'centre'; this.carG.traverse(m => { const q = m.material; if (!q || this.mats.includes(q) || (this.caps || []).includes(m)) return; if (!!q.clippingPlanes?.length !== deep) { q.clippingPlanes = deep ? [this.cut] : []; q.needsUpdate = true; } }); for (const m of this.mats) { m.clippingPlanes = v ? [this.cut] : []; m.needsUpdate = true; } for (const c of this.caps || []) c.visible = v && c.userData.slice === this.slice && (!c.userData.deep || deep); }
  resize(w, h, dpr) { this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dpr = dpr; this.w = w; this.h = h; }
  look() {
    const v = this.view, g = this.goal; for (const k in v) v[k] += (g[k] - v[k]) * this.ease;
    const f = Math.tan(this.cam.fov * Math.PI / 360), d = Math.max(v.h / 2 / f, v.w / 2 / f / this.cam.aspect), t = V(v.x, v.y, this.sliceZ || 0);
    this.cam.position.set(v.x + d * Math.sin(v.yaw) * Math.cos(v.pitch), v.y + d * Math.sin(v.pitch), (this.sliceZ || 0) + d * Math.cos(v.yaw) * Math.cos(v.pitch)); if (this.cam.position.y < 0.06) this.cam.position.y = 0.06; this.cam.lookAt(t); this.cam.updateMatrixWorld(); for (const m of [this.M.capBody, this.M.capFloor]) m.depthFunc = this.cam.position.z > 0.1 ? THREE.AlwaysDepth : THREE.LessEqualDepth;   // the cut face hides everything behind it
    const behind = this.cam.position.z < -2.4; if (behind !== this.behind) { this.behind = behind; for (const m of this.roomG.children) if (m.position.z < -2) m.visible = !behind; }
  }
  // which part of the sheet is on screen
  visible() {
    let a = [1e9, 1e9, -1e9, -1e9]; const q = new THREE.Vector3(), o = this.cam.position; let bad = false;
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) { q.set(x, y, 0.5).unproject(this.cam).sub(o); const t = ((this.sliceZ || 0) - o.z) / q.z; if (!(t > 0) || t > 1e3) { bad = true; continue; } const X = o.x + q.x * t, Y = o.y + q.y * t; a = [Math.min(a[0], X), Math.min(a[1], Y), Math.max(a[2], X), Math.max(a[3], Y)]; }
    if (bad) a = [-1.5, 0, 7.9, 2.7]; return [Math.max(-1.5, a[0] - 0.03), Math.max(0, a[1] - 0.03), Math.min(8, a[2] + 0.03), Math.min(2.75, a[3] + 0.03)];
  }
  project(x, y) { const q = V(x, y, this.sliceZ || 0).project(this.cam); return [(q.x + 1) / 2 * this.w, (1 - q.y) / 2 * this.h]; }
  pick(px, py) { const q = V(px / this.w * 2 - 1, 1 - py / this.h * 2, 0.5).unproject(this.cam).sub(this.cam.position), t = ((this.sliceZ || 0) - this.cam.position.z) / q.z; return { x: this.cam.position.x + q.x * t, y: this.cam.position.y + q.y * t }; }
  render(mode, dist, roll, maxTex) {
    this.look(); this.r.resetState();
    for (const g of this.spin) g.rotation.z -= dist / CarGeo.AXLE.r; if (roll) this.beltTex.offset.x -= dist / (8.4 / 3); this.fan.rotation.x += dist * 0.9;
    const win = this.visible(), pw = this.w * this.dpr, scale = Math.min(1, maxTex / pw), asp = (win[3] - win[1]) / (win[2] - win[0]), tw = Math.max(64, Math.round(Math.min(maxTex, pw * scale) / 16) * 16), th = Math.max(32, Math.min(maxTex, Math.round(tw * asp / 16) * 16));
    this.smoke.size(tw, th); this.smoke.draw(win, 0.02);
    this.r.resetState(); const u = this.sheetM.uniforms; const S = this.air.slices[this.slice], change = mode === 4; for (let k = 0; k < 3; k++) { const b = S.blocks[k] || S.blocks[0]; this.point(this.tw['F' + k], change ? b.avg : b.state[b.cur].t[2]); this.point(this.tw['S' + k], b.solid); this.point(this.tw['G' + k], b.ref); u.uB.value[k].set(b.x0, b.y0, S.blocks[k] ? b.res : 0, 0); } this.point(this.tw.smoke, this.smoke.tex); u.uX.value.set(-1.5, S.end); u.uTop.value = GRID[this.slice].h;
    u.uWin.value.set(...win); u.uRes.value = this.air.res; u.uMode.value = mode; u.uPx.value = 3.5 * (win[2] - win[0]) / tw;
    const ex = 0.8; u.uExp.value = ex; this.film.render(this.s, this.cam, { exposure: ex, glow: 0.055, threshold: 1.6, grain: 0.018, vig: 0.5, fringe: 0.004, ao: mode > 0 ? 0.6 : 0.95, aoRad: 0.32 });
  }
}
