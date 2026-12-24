/* The 3D wind tunnel: car, room, lights, smoke sheet and camera. The wings, floor and body are built from the same outlines the air simulation uses. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { Film, sky } from './film.js?v=6';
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
    this.weave = weave;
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
    const g = this.roomG = new THREE.Group(); this.s.add(g);
    const wall = this.canvasTex(1024, 512, (c, w, h) => { const l = c.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#3a4046'); l.addColorStop(0.7, '#596068'); l.addColorStop(1, '#43494f'); c.fillStyle = l; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2; for (let x = 0; x <= w; x += 256) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } c.beginPath(); c.moveTo(0, h * 0.5); c.lineTo(w, h * 0.5); c.stroke(); c.fillStyle = 'rgba(0,0,0,.4)'; for (let x = 0; x < w; x += 256) for (const y of [16, h * 0.5 - 14, h * 0.5 + 14, h - 16]) for (const d of [14, 128, 242]) { c.beginPath(); c.arc(x + d, y, 3, 0, 7); c.fill(); } }, [5, 1]);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 4.4), new THREE.MeshStandardMaterial({ map: wall, roughness: 0.8, metalness: 0.25, color: '#6d747c' })); back.position.set(3, 2.2, -2.6); back.receiveShadow = true; g.add(back);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), new THREE.MeshStandardMaterial({ color: '#33383d', roughness: 0.55, metalness: 0.2 })); floor.rotation.x = -Math.PI / 2; floor.position.set(3, -0.012, 3.3); floor.receiveShadow = true; g.add(floor);
    this.beltTex = this.canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#222427'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = 24 + Math.random() * 34; c.fillStyle = `rgba(${v},${v},${v + 2},.8)`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 1 + Math.random()); } c.fillStyle = 'rgba(235,235,230,.5)'; for (const y of [22, h - 30]) for (let x = 0; x < w; x += 256) c.fillRect(x, y, 120, 8); c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(0, 0, 8, h); }, [3, 1]);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 2.5), new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.62, metalness: 0.05 })); belt.rotation.x = -Math.PI / 2; belt.position.set(2.5, 0, 0); belt.receiveShadow = true; g.add(belt);
    const edge = new THREE.MeshStandardMaterial({ color: '#9aa1a7', roughness: 0.3, metalness: 0.9 });
    for (const x of [-1.72, 6.72]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 2.5), edge); m.position.set(x, 0, 0); g.add(m); }
    const lamp = new THREE.MeshBasicMaterial({ color: '#ffffff' }); lamp.color.multiplyScalar(1.6); for (let i = -2; i < 6; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.14), lamp); m.position.set(i * 2, 3.3, -2.3); g.add(m); }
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
  rod(a, b, r, mat, parent, flat = 1) { const d = b.clone().sub(a), m = this.mesh(new THREE.CylinderGeometry(r, r, d.length(), 12), mat, parent); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.scale.x = flat; return m; }
  car() {
    const M = this.M, G = this.carG = new THREE.Group(); this.s.add(G); const A = CarGeo.AXLE;
    const top = table(CarGeo.TOP);
    const up = this.upper = new THREE.Group(); G.add(up);   // sprung parts: move with ride height
    // chassis and nose
    const nw = table([[0.1, 0.07], [0.3, 0.1], [0.9, 0.15], [1.5, 0.2], [2, 0.27], [2.5, 0.3], [2.95, 0.27]]), nb = table([[0.1, 0.385], [0.3, 0.375], [0.95, 0.35], [1.24, 0.3], [1.42, 0.17], [1.6, 0.1], [3, 0.1]]);
    const nt = x => x < 2.05 ? top(x) : lerp(0.65, 0.7, Math.min(1, (x - 2.05) / 0.5));
    this.noseTex = this.canvasTex(2048, 1024, () => {}); this.coverTex = this.canvasTex(2048, 1024, () => {}); this.podTex = this.canvasTex(2048, 1024, () => {});
    const liv = t => this.mat({ map: t, roughness: 0.36, metalness: 0.32, normalMap: this.flake, normalScale: new THREE.Vector2(0.2, 0.2), clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide });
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
    const cap = (g, mat, z) => { const m = new THREE.Mesh(g, mat); m.position.z = z; m.visible = this.cutting; D.add(m); this.caps.push(m); };
    for (const w of CarGeo.wings(p, open)) {
      const f = w.comp === 1, half = f ? 0.935 : 0.485, { g, caps } = this.span(w.poly, -half, half, f ? 24 : 2, f ? z => { const t = Math.max(0, (Math.abs(z) - 0.25) / 0.7); return { s: 1 - 0.12 * t * t, dx: 0.1 * t * t, dy: 0.012 * Math.sin(t * 3.1) }; } : null);
      this.mesh(g, this.half(w.el === 0 ? M.carbon : w.el === 3 ? M.plain : M.paint2), D); cap(caps, M.capWing, 0.016);
    }
    // floor: width follows the plan shape of a real floor
    const fw = table([[1.42, 0.3], [1.55, 0.52], [2, 0.74], [3.4, 0.74], [3.8, 0.6], [4.05, 0.52], [4.78, 0.52]]), pos = [], idx = [], uv = [], n = 60, F = CarGeo.FLOOR;
    for (let i = 0; i <= n; i++) { const x = lerp(F.x0, F.x1, i / n), y = CarGeo.floorY(p, x), w = fw(x), t = 0.028; for (const [z, yy] of [[-w, y], [w, y], [w, y + t], [-w, y + t]]) { pos.push(x, yy, z); uv.push(x * 6, z * 6); } if (i < n) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; idx.push(a, b, a + 4, b, b + 4, a + 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); this.mesh(g.toNonIndexed(), M.floor, D); D.children[D.children.length - 1].geometry.computeVertexNormals();
    for (const sd of [1, -1]) for (const z of [0.2, 0.505]) { const o = []; for (let i = 0; i <= 12; i++) { const x = lerp(3.95, 4.78, i / 12); o.push([x, CarGeo.floorY(p, x)]); } const lo = [[4.78, 0.09 + p.ride / 1000 * 0.6], [3.95, CarGeo.floorY(p, 3.95) - 0.004]]; const s = this.span([...o, ...lo], sd * z - 0.004, sd * z + 0.004, 1); this.mesh(s.g, this.half(M.carbon), D); }
    this.upper.position.y = p.ride / 1000 - 0.045; this.passenger(p.hat);
  }
  /* ---------- daft things: the 3D twin of the outlines in daft.js ---------- */
  daftModel(id, cutaway) {
    const G = new THREE.Group(), top = G.userData.top = new THREE.Group(), T = DAFT.THINGS[id], mats = {}; G.add(top); const half = m => cutaway ? this.half(m) : m;
    const mat = (c, o = {}) => mats[c + JSON.stringify(Object.keys(o))] || (mats[c + JSON.stringify(Object.keys(o))] = half(this.mat({ color: c, roughness: 0.38, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide, ...o })));
    const put = (g, m, q, x = 0, y = 0, z = 0) => { const e = this.mesh(g, m, q.k ? top : G); e.position.set(x, y, z); return e; }, pts = (list, z = 0) => DAFT.curve(list).map(p => V(p[0], p[1], (p[2] || 0) + z));
    for (const q of T.solids) {
      if (q.ball) { const [x, y, z, a, b, c, col] = q.ball, e = put(new THREE.SphereGeometry(1, 40, 28), mat(col), q, x, y, z); e.scale.set(a, b, c); }
      else if (q.tube) { const c = DAFT.curve(q.tube[0].map((p, i) => [...p, q.tube[1][i]])), pos = [], idx = [], n = 20; c.forEach(([x, y, rad], i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2; pos.push(x + nx * Math.cos(t) * rad, y + ny * Math.cos(t) * rad, Math.sin(t) * rad); if (i < c.length - 1) { const d = i * n + k, e = i * n + (k + 1) % n; idx.push(d, e, d + n, e, e + n, d + n); } } });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); put(g, mat(q.tube[2]), q, 0, 0, q.z || 0); for (const e of [c[0], c[c.length - 1]]) put(new THREE.SphereGeometry(e[2], 18, 14), mat(q.tube[2]), q, e[0], e[1], q.z || 0); }
      else if (q.spin) { const e = put(new THREE.LatheGeometry(DAFT.profile(q).map(p => new THREE.Vector2(...p)), 56), q.waffle ? mat('#ffffff', { map: this.waffle || (this.waffle = this.canvasTex(256, 256, g => { g.fillStyle = q.c; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#a86c2c'; g.lineWidth = 7; for (let i = -256; i < 512; i += 43) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 256); g.moveTo(i + 128, 0); g.lineTo(i, 256); g.stroke(); } }, [3, 1])), clearcoat: 0 }) : mat(q.c), q); e.rotation.y = 0.3; }
      else if (q.turn) { const c = q.thick ? DAFT.curve(q.turn, 5) : DAFT.profile(q), shell = (cc, a, b, col) => { const g = new THREE.LatheGeometry(cc.map(([x, rad]) => new THREE.Vector2(Math.max(0, rad), -x)), Math.max(3, Math.round(56 * (b - a))), a * Math.PI * 2, (b - a) * Math.PI * 2); g.rotateZ(Math.PI / 2); const e = put(g, mat(col), q); e.scale.z = q.flat || 1; }; if (q.c2) for (let i = 0; i < 8; i++) shell(c, i / 8, (i + 1) / 8, i % 2 ? q.c : q.c2); else shell(c, 0, 1, q.c); }
      else if (q.slab) { const b = q.round || 0.012, g = new THREE.ExtrudeGeometry(new THREE.Shape(q.slab[0].map(p => new THREE.Vector2(...p))), { depth: q.slab[1] - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 4 }); put(g, mat(q.slab[2]), q, 0, 0, -q.slab[1] / 2 + b); }
      else if (q.line) put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts(q.line)), 24, q.r, 8), mat(q.c), q);
    }
    return G;
  }
  // seat a passenger on the engine cover
  passenger(id) {
    if (this.hatId === (id || '')) return; this.hatId = id || ''; if (this.hat) this.upper.remove(this.hat); this.hat = null; if (!id || !DAFT.THINGS[id]) return;
    const all = this.hats || (this.hats = {}); if (!all[id]) { const g = all[id] = new THREE.Group(), m = this.daftModel(id, true), at = DAFT.ride(id); m.position.set(at.x, at.y, 0); m.scale.setScalar(at.s); g.add(m); const caps = g.userData.caps = []; for (const q of DAFT.THINGS[id].solids) { const col = q.c2 || q.c || (q.ball ? q.ball[6] : (q.tube || q.slab || [])[2]); for (const p of DAFT.outlinesOf(q)) { const e = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(at.x + x * at.s, at.y + y * at.s)))), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.55), side: THREE.DoubleSide })); e.position.z = 0.015; caps.push(e); g.add(e); } } }
    this.hat = all[id]; for (const e of this.hat.userData.caps) e.visible = this.cutting; this.upper.add(this.hat);
  }
  // real speed: rims and tyre lettering smear, and the brakes glow
  wheelLook(fast, heat) { const [sm, rm] = this.wheelMats; if (fast !== this.wasFast) { this.wasFast = fast; sm.map = fast ? this.sideBlur : this.sideTex; rm.map = fast ? this.rimBlur : this.rimTex; } rm.emissiveIntensity = heat; }
  livery(color, num, name) {
    const c = new THREE.Color(color), dark = '#111316', L = this.M; L.paint2.color.copy(c); this.half(L.paint2).color.copy(c); L.capWing.color.copy(c);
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
    this.air = air; this.smoke = smoke; const wrap = () => { const t = new THREE.Texture(); t.minFilter = t.magFilter = THREE.NearestFilter; return t; }; this.tw = { flow: wrap(), solid: wrap(), smoke: wrap() };
    const m = this.sheetM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uFlow: { value: this.tw.flow }, uSolid: { value: this.tw.solid }, uSmoke: { value: this.tw.smoke }, uWin: { value: new THREE.Vector4(0, 0, 1, 1) }, uRes: { value: 64 }, uMode: { value: 0 }, uTint: { value: new THREE.Color('#ff7a1a') }, uPx: { value: 0.003 }, uExp: { value: 1 } },
      vertexShader: `out vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; precision highp sampler2D; in vec2 vP; out vec4 o; uniform sampler2D uFlow,uSolid,uSmoke; uniform vec4 uWin; uniform float uRes,uPx,uExp; uniform int uMode; vec3 unfilm(vec3 c){ vec3 y = clamp(pow(c,vec3(2.2)),0.,.96), b = .59*y-.03, a = 2.43*y-2.51; return (-b-sqrt(max(b*b-4.*a*.14*y,0.)))/(2.*a)/uExp; } uniform vec3 uTint;
      vec3 air(vec2 g){ ivec2 s = textureSize(uFlow,0), c = ivec2(floor(g+.5)); vec2 f = g-vec2(c); vec2 w[3] = vec2[3](.5*(.5-f)*(.5-f), .75-f*f, .5*(.5+f)*(.5+f)); vec3 v = vec3(0); float t = 0.;
        for(int j=0;j<3;j++) for(int i=0;i<3;i++){ ivec2 q = clamp(c+ivec2(i-1,j-1), ivec2(0,1), s-1); float k = w[i].x*w[j].y; if(texelFetch(uSolid,q,0).r == 0.){ v += k*texelFetch(uFlow,q,0).yzw; t += k; } } return t > .02 ? v/t : vec3(0); }
      vec3 turbo(float x){ x = clamp(x,0.,1.); vec4 a = vec4(1.,x,x*x,x*x*x); vec2 b = a.zw*a.z; return vec3(dot(a,vec4(.13572138,4.6153926,-42.66032258,132.13108234))+dot(b,vec2(-152.94239396,59.28637943)), dot(a,vec4(.09140261,2.19418839,4.84296658,-14.18503333))+dot(b,vec2(4.27729857,2.82956604)), dot(a,vec4(.1066733,12.64194608,-60.58204836,110.36276771))+dot(b,vec2(-89.90310912,27.34824973))); }
      vec2 den(vec2 p){ return texture(uSmoke,(p-uWin.xy)/(uWin.zw-uWin.xy)).xy; }
      void main(){
        vec2 g = vec2((vP.x+1.5)*uRes-.5, vP.y*uRes+.5); vec4 c = vec4(0); float edge = smoothstep(-1.5,-1.2,vP.x)*smoothstep(7.6,6.9,vP.x)*smoothstep(2.62,2.3,vP.y);
        if(uMode > 0){ vec3 a = air(g); 
          if(uMode == 1) c = vec4(turbo(.06+length(a.yz)/.1/1.75*.9), .82);
          else if(uMode == 2){ float cp = a.x/3./.005, k = clamp(abs(cp)/(cp<0.?1.7:1.),0.,1.); c = vec4(cp<0. ? mix(vec3(.1,.3,1.),vec3(.6,.85,1.),smoothstep(.55,1.,k)) : mix(vec3(1.,.16,.08),vec3(1.,.85,.45),smoothstep(.6,1.,k)), .9*pow(k,.6)); }
          else { float w = (air(g+vec2(1.5,0)).z-air(g-vec2(1.5,0)).z-air(g+vec2(0,1.5)).y+air(g-vec2(0,1.5)).y)/3.*uRes/.1, k = clamp((abs(w)-1.6)/15.,0.,1.); c = vec4(w<0. ? vec3(.1,.9,.75) : vec3(1.,.25,.6), .92*pow(k,.55)); c.rgb += .5*smoothstep(.7,1.,k); }
          c.a *= edge; }
        vec2 d = den(vP); float k = uMode == 0 ? 1. : .0;
        vec2 gr = vec2(dot(den(vP+vec2(uPx,0))-den(vP-vec2(uPx,0)),vec2(1)), dot(den(vP+vec2(0,uPx))-den(vP-vec2(0,uPx)),vec2(1)));
        float s = d.x*k, a = 1.-exp(-s*1.25), b = 1.-exp(-d.y*1.7), lit = clamp(.9-.42*gr.y/(.35+length(gr)+s),.5,1.2); 
        vec3 sc = mix(vec3(.80,.86,.92), vec3(1.), clamp(s*.35,0.,1.))*lit; 
        c = vec4(mix(c.rgb, sc, a*edge*.95), 1.-(1.-c.a)*(1.-a*edge*.95)); c = vec4(mix(c.rgb, uTint*lit*1.15, b), 1.-(1.-c.a)*(1.-b));
        if(c.a < .003) discard; o = vec4(unfilm(c.rgb),c.a);
      }` });
    const p = this.sheetMesh = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.8), m); p.geometry.translate(-1.5 + 4.8, 1.4, 0); p.position.z = 0.012; p.renderOrder = 5; p.frustumCulled = false; this.s.add(p);
  }
  point(tex, gltex) { this.r.properties.get(tex).__webglTexture = gltex; this.r.properties.get(tex).__webglInit = true; }
  makeArrows() {
    const o = {}; const mk = col => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95, toneMapped: false }), a = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 16), m), b = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 20), m); a.renderOrder = b.renderOrder = 9; g.add(a, b); g.visible = false; this.s.add(g); return g; };
    o[1] = mk('#ffffff'); o[3] = mk('#ffffff'); o[4] = mk('#ffffff'); o.drag = mk('#58c7ff'); return o;
  }
  setArrow(k, x, y, len, dir) { const g = this.arrows[k]; if (!len || Math.abs(len) < 0.05) { g.visible = false; return; } g.visible = true; g.position.set(x, y, 0.06); const L = Math.abs(len), [a, b] = g.children; a.scale.y = L; a.position.y = L / 2; b.position.y = L + 0.05; g.rotation.z = dir === 'x' ? -Math.PI / 2 : len > 0 ? Math.PI : 0; }
  setCut(v) { this.cutting = v; for (const m of this.mats) { m.clippingPlanes = v ? [this.cut] : []; m.needsUpdate = true; } for (const c of [...this.caps || [], ...this.hat ? this.hat.userData.caps : []]) c.visible = v; }
  resize(w, h, dpr) { this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dpr = dpr; this.w = w; this.h = h; }
  look() {
    const v = this.view, g = this.goal; for (const k in v) v[k] += (g[k] - v[k]) * this.ease;
    const f = Math.tan(this.cam.fov * Math.PI / 360), d = Math.max(v.h / 2 / f, v.w / 2 / f / this.cam.aspect), t = V(v.x, v.y, 0);
    this.cam.position.set(v.x + d * Math.sin(v.yaw) * Math.cos(v.pitch), v.y + d * Math.sin(v.pitch), d * Math.cos(v.yaw) * Math.cos(v.pitch)); if (this.cam.position.y < 0.06) this.cam.position.y = 0.06; this.cam.lookAt(t); this.cam.updateMatrixWorld();
    this.roomG.children[0].visible = this.cam.position.z > -2.5;
  }
  // which part of the sheet is on screen
  visible() {
    let a = [1e9, 1e9, -1e9, -1e9]; const q = new THREE.Vector3(), o = this.cam.position; let bad = false;
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) { q.set(x, y, 0.5).unproject(this.cam).sub(o); const t = -o.z / q.z; if (!(t > 0) || t > 1e3) { bad = true; continue; } const X = o.x + q.x * t, Y = o.y + q.y * t; a = [Math.min(a[0], X), Math.min(a[1], Y), Math.max(a[2], X), Math.max(a[3], Y)]; }
    if (bad) a = [-1.5, 0, 7.9, 2.7]; return [Math.max(-1.5, a[0] - 0.03), Math.max(0, a[1] - 0.03), Math.min(8, a[2] + 0.03), Math.min(2.75, a[3] + 0.03)];
  }
  project(x, y) { const q = V(x, y, 0).project(this.cam); return [(q.x + 1) / 2 * this.w, (1 - q.y) / 2 * this.h]; }
  pick(px, py) { const q = V(px / this.w * 2 - 1, 1 - py / this.h * 2, 0.5).unproject(this.cam).sub(this.cam.position), t = -this.cam.position.z / q.z; return { x: this.cam.position.x + q.x * t, y: this.cam.position.y + q.y * t }; }
  render(mode, dist, roll, maxTex) {
    this.look(); this.r.resetState();
    for (const g of this.spin) g.rotation.z -= dist / CarGeo.AXLE.r; if (roll) this.beltTex.offset.x -= dist / (8.4 / 3);
    const win = this.visible(), pw = this.w * this.dpr, scale = Math.min(1, maxTex / pw), asp = (win[3] - win[1]) / (win[2] - win[0]), tw = Math.max(64, Math.round(Math.min(maxTex, pw * scale) / 16) * 16), th = Math.max(32, Math.min(maxTex, Math.round(tw * asp / 16) * 16));
    this.smoke.size(tw, th); this.smoke.draw(win, 0.02);
    this.r.resetState(); const u = this.sheetM.uniforms; this.point(this.tw.flow, this.air.flow); this.point(this.tw.solid, this.air.solidTex); this.point(this.tw.smoke, this.smoke.tex);
    u.uWin.value.set(...win); u.uRes.value = this.air.res; u.uMode.value = mode; u.uPx.value = 3.5 * (win[2] - win[0]) / tw;
    const ex = 0.8; u.uExp.value = ex; this.film.render(this.s, this.cam, { exposure: ex, glow: 0.055, threshold: 1.6, grain: 0.018, vig: 0.5, fringe: 0.004 });
  }
}
