/* Airflow solver on the graphics chip: D2Q9 lattice Boltzmann, large-eddy turbulence model, slip walls for high-speed air.
   Two slices of the car run side by side. Each has a coarse grid for the whole tunnel, with blocks three times finer set into it around the wings and floor. A fine block takes three small steps for each coarse one: it reads its rim from the coarse grid, and its answer replaces the coarse one inside. */
const AIR = { U: 0.1, Re: 40000, Cs: 0.2, slip: 0.92, roadGrip: 0.05, tauMin: 0.52, bins: 120, bin0: -0.6, binW: 0.05 };

class AirSim {
  constructor(gl) {
    this.gl = gl;
    const full = gl.getExtension('EXT_color_buffer_float'), half = full || gl.getExtension('EXT_color_buffer_half_float');
    if (!half) throw new Error('no-float');
    this.vao = gl.createVertexArray();
    this.fbo = gl.createFramebuffer();
    this.fmt = full && this.renderable(gl.RGBA32F, gl.FLOAT) ? gl.RGBA32F : gl.RGBA16F;
    if (this.fmt === gl.RGBA16F && !this.renderable(gl.RGBA16F, gl.HALF_FLOAT)) throw new Error('no-float');
    this.progStep = this.program(AirSim.VS, AirSim.STEP); this.progFine = this.program(AirSim.VS, '#define FINE\n' + AirSim.STEP);
    this.progBack = this.program(AirSim.VS, AirSim.BACK); this.progInit = this.program(AirSim.VS, AirSim.INIT); this.progForce = this.program(AirSim.VS, AirSim.FORCE); this.progCopy = this.program(AirSim.VS, AirSim.COPY);
    this.roll = 1; this.wake = 0; this.samples = []; this.slices = {}; this.hasRef = false;
  }
  renderable(fmt) {
    const gl = this.gl, t = this.tex(4, 4, fmt, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteTexture(t);
    return ok;
  }
  tex(w, h, fmt, data, filter) {
    const gl = this.gl, t = gl.createTexture();
    const spec = { [gl.RGBA32F]: [gl.RGBA, gl.FLOAT], [gl.RGBA16F]: [gl.RGBA, gl.HALF_FLOAT], [gl.RGBA8]: [gl.RGBA, gl.UNSIGNED_BYTE] }[fmt];
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, spec[0], spec[1], data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter || gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n' + src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); for (let k = 1; k < gl.getActiveUniform(p, i).size; k++) u[`${name}[${k}]`] = gl.getUniformLocation(p, `${name}[${k}]`); }
    return { p, u };
  }
  target(tex) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); tex.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); if (tex.length > 1) gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; }
  // set the grid detail (coarse cells per metre) and fill it from the stored starting airflow
  setup(res, start) {
    const gl = this.gl; this.dispose(); this.res = res; this.cells = 0; this.hasRef = false;
    for (const name of ['centre', 'wing']) {
      const blocks = gridLayout(name, res).map(b => {
        const { nx, ny } = b, B = { ...b, cur: 0 }; this.cells += nx * ny;
        B.state = [0, 1].map(() => { const t = [0, 1, 2].map(() => this.tex(nx, ny, this.fmt, null)); return { t, f: this.target(t) }; });
        B.aux = this.tex(nx, ny, gl.RGBA32F, this.makeAux(b)); B.solid = this.tex(nx, ny, gl.RGBA8, new Uint8Array(4 * nx * ny));
        B.avg = this.tex(nx, ny, gl.RGBA16F, null, gl.NEAREST); B.avgF = this.target([B.avg]); B.ref = this.tex(nx, ny, gl.RGBA16F, null, gl.NEAREST); B.refF = this.target([B.ref]);
        return B;
      });
      const q = start[name]; this.slices[name] = { name, blocks, t: 0, start: this.tex(q.nx, q.ny, gl.RGBA32F, q.data), end: GRID[name].x1 };
    }
    this.LW = 128; this.LH = 96; this.rows = 32;   // surface cells: 32 rows for each block that carries a wing or the floor
    this.listTex = null; this.forceTex = this.tex(this.LW, this.LH, this.fmt, null); this.forceFbo = this.target([this.forceTex]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.reset();
  }
  dispose() {
    const gl = this.gl;
    for (const S of Object.values(this.slices)) { gl.deleteTexture(S.start); for (const b of S.blocks) { for (const s of b.state) { s.t.forEach(t => gl.deleteTexture(t)); gl.deleteFramebuffer(s.f); } for (const t of [b.aux, b.solid, b.avg, b.ref]) gl.deleteTexture(t); gl.deleteFramebuffer(b.avgF); gl.deleteFramebuffer(b.refF); } }
    this.slices = {}; for (const t of [this.listTex, this.forceTex]) if (t) gl.deleteTexture(t); if (this.forceFbo) gl.deleteFramebuffer(this.forceFbo);
    for (const s of this.samples) { gl.deleteSync(s.sync); gl.deleteBuffer(s.buf); } this.samples = [];
  }
  // Stand-ins for what a flat slice can't show. x: pressure leaking off sideways. y > 0: air wrapping round the engine cover;
  // y < 0: edge swirls steering air up the diffuser. z: relaxation time. w: turbulence and friction factor under the floor.
  makeAux(b) {
    const { res, nx, ny, x0, y0 } = b, whole = b.ci + b.cj === 0 && res === this.res, a = new Float32Array(4 * nx * ny), c01 = v => Math.max(0, Math.min(1, v)), U = AIR.U;
    const tau0 = Math.max(AIR.tauMin, 3 * U * 5 * res / AIR.Re + 0.5);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = 4 * (j * nx + i), x = x0 + (i + 0.5) / res, y = y0 + (j - 0.5) / res;
      const under = c01((x - 1.3) / 0.2) * c01((4.9 - x) / 0.2) * (y < 0.09 + 0.25 * Math.max(0, x - 3.8) ? 1 : 0), half = 1 - 0.5 * under;
      const k = c01((x + 0.5) / 0.5) * c01((5.6 - x) / 0.6) * c01((1.35 - y) / 0.4), bx = (x - 0.75) / 0.65, by = (y - 0.18) / 0.2;
      a[q] = Math.min(0.5, k / res * (1 + 15 * Math.exp(-(bx ** 4) - by * by)) * half);
      a[q + 1] = 1.5 * U / res * c01((x - 2.75) / 0.4) * c01((4.75 - x) / 0.4) * c01((y - 0.38) / 0.12) * c01((1.05 - y) / 0.25);
      if (x > 3.7 && x < 5 && y < 0.42 && y / (0.075 + 0.215 * Math.max(0, x - 3.9)) < 1.15) a[q + 1] = -25 * U / res * c01((x - 3.7) / 0.25) * c01((5 - x) / 0.2);
      const close = c01((x - 5.15) / 0.6) * c01((1.5 - y) / 0.4); if (close > 0) a[q + 1] = 0.3 * U / res * close;   // air closing in from both sides behind the car, which ends the wake
      const z = whole ? Math.max(0, (i - 0.86 * nx) / (0.14 * nx)) : 0, inlet = whole ? Math.max(0, (-0.95 - x) / 0.55) : 0;   // calm the ends so they don't ring
      a[q + 2] = tau0 + (0.9 - tau0) * z * z + 0.5 * inlet * inlet; a[q + 3] = half;
    }
    return a;
  }
  // parts = { centre: [...], wing: [...] }, outlines from geo.js
  setShape(parts) {
    const gl = this.gl, EX = [0, 1, 0, -1, 0, 1, -1, -1, 1], EY = [0, 0, 1, 0, -1, 1, 1, -1, -1], L = new Float32Array(4 * this.LW * this.LH); this.groups = [];
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [name, S] of Object.entries(this.slices)) S.blocks.forEach((b, level) => {
      const { nx, ny } = b, Q = rasterise(parts[name], b), out = new Uint8Array(4 * nx * ny), list = [], ground = b.y0 <= 0, seen = new Uint8Array(nx * ny);
      for (let c = 0; c < nx * ny; c++) out[4 * c] = Q[c];
      if (ground) for (let i = 1; i < nx - 1; i++) out[4 * (nx + i) + 3] = 1;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const s = Q[j * nx + i]; if (!s || s === 10) continue;
        for (let k = 1; k < 9; k++) {
          const x = i + EX[k], y = j + EY[k], q = y * nx + x; if (x < 1 || y < 1 || x > nx - 2 || y > ny - 2 || Q[q] || seen[q]) continue; seen[q] = 1;
          let gx = 0, gy = 0, cn = 0; const comps = new Set();
          for (let m = 1; m < 9; m++) { const v = Q[q - EX[m] - EY[m] * nx]; if (v && v !== 10) { cn++; comps.add(v); } }
          for (let v = -3; v <= 3; v++) for (let a = -3; a <= 3; a++) if (a * a + v * v <= 10 && y + v > 0 && y + v < ny && x + a >= 0 && x + a < nx) { const w = Q[q + v * nx + a]; if (w && w !== 10) { gx -= a; gy -= v; } }
          const h = Math.hypot(gx, gy), cf = cn > 4 ? 0 : Math.max(0, Math.min(1, (h - 8) / 10));
          // surface direction and friction. 128 is exactly zero, so a level wall stays level: being out by half a step makes it leak air
          out[4 * q + 1] = Math.round(128 + 127 * (h ? gx / h : 0)); out[4 * q + 2] = Math.round(128 + 127 * (h ? gy / h : 0)); out[4 * q + 3] = 1 + Math.round(cf * 254);
          if (level) for (const v of comps) if (v === (name === 'wing' ? 1 : level === 1 ? 3 : 4)) list.push(x, y, v, 0);
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, b.solid); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RGBA, gl.UNSIGNED_BYTE, out); b.Q = Q;
      if (level) { const row = this.groups.length * this.rows, n = Math.min(list.length / 4, this.LW * this.rows); L.set(list.slice(0, 4 * n), 4 * row * this.LW); this.groups.push({ b, row, n, comp: name === 'wing' ? 1 : level === 1 ? 3 : 4 }); }
    });
    if (this.listTex) gl.deleteTexture(this.listTex); this.listTex = this.tex(this.LW, this.LH, gl.RGBA32F, L); this.list = L;
  }
  bind(prog, texs) { const gl = this.gl; gl.useProgram(prog.p); texs.forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(prog.u[name], i); }); }
  begin() { const gl = this.gl; gl.bindVertexArray(this.vao); for (const k of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(k); gl.colorMask(true, true, true, true); }
  reset() {
    const gl = this.gl; this.begin();
    for (const S of Object.values(this.slices)) { const g = S.blocks[0], W = g.nx / g.res, H = (g.ny - 1) / g.res; S.t = 0;
      for (const b of S.blocks) { this.bind(this.progInit, [['uStart', S.start], ['uSolid', b.solid]]); const u = this.progInit.u; gl.uniform4f(u.uMap, 1 / b.res / W, 1 / b.res / H, (b.x0 - g.x0) / W, (b.y0 - 1 / b.res) / H); gl.viewport(0, 0, b.nx, b.ny); for (const s of b.state) { gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.drawArrays(gl.TRIANGLES, 0, 3); } } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  draw(b) { const gl = this.gl; gl.viewport(0, 0, b.nx, b.ny); gl.bindFramebuffer(gl.FRAMEBUFFER, b.state[1 - b.cur].f); gl.drawArrays(gl.TRIANGLES, 0, 3); b.cur = 1 - b.cur; }
  step(n) {
    const gl = this.gl, R = GRID.R; this.begin();
    const grid = (P, b) => { const u = P.u, s = b.state[b.cur].t; [s[0], s[1], s[2], b.solid, b.aux].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.uniform2i(u.uN, b.nx, b.ny); gl.uniform1f(u.uRes, b.res); gl.uniform2f(u.uOrg, b.x0, b.y0); gl.uniform1f(u.uRoll, this.roll); };
    for (const P of [this.progStep, this.progFine]) { gl.useProgram(P.p); ['uA', 'uB', 'uC', 'uSolid', 'uAux', 'pA', 'pB', 'pC', 'qA', 'qB', 'qC', 'pSolid'].forEach((k, i) => { if (P.u[k]) gl.uniform1i(P.u[k], i); }); }
    gl.useProgram(this.progBack.p); ['uA', 'uB', 'uC', 'uSolid', 'pSolid'].forEach((k, i) => gl.uniform1i(this.progBack.u[k], i));
    for (const S of Object.values(this.slices)) for (let i = 0; i < n; i++) {
      const [g, ...fine] = S.blocks, P = this.progStep, F = this.progFine, K = this.progBack;
      const w = S.t % 1e6 * AIR.U / this.res * 2 * Math.PI, wob = 1 + 1.2 * (Math.sin(w / 1.1) + 0.8 * Math.sin(w / 0.47 + 1.3) + 0.6 * Math.sin(w / 0.21 + 0.4));   // unsteady air off the engine cover: without it, slow patches stick to the rear wing far longer than they would in real air
      gl.useProgram(P.p); grid(P, g); gl.uniform1f(P.u.uWob, wob); gl.uniform1f(P.u.uWake, this.wake); gl.uniform1f(P.u.uTime, S.t); this.draw(g); S.t++;
      gl.useProgram(F.p); gl.uniform1f(F.u.uWob, wob); const old = g.state[1 - g.cur].t, now = g.state[g.cur].t; [...old, ...now, g.solid].forEach((t, k) => { gl.activeTexture(gl.TEXTURE5 + k); gl.bindTexture(gl.TEXTURE_2D, t); });
      for (const b of fine) { gl.uniform2i(F.u.uAt, b.ci, b.cj); for (let k = 0; k < R; k++) { grid(F, b); gl.uniform1f(F.u.uMix, (k + 1) / R); this.draw(b); } }
      gl.useProgram(K.p); gl.enable(gl.SCISSOR_TEST); gl.viewport(0, 0, g.nx, g.ny); gl.bindFramebuffer(gl.FRAMEBUFFER, g.state[g.cur].f); for (let k = 5; k < 12; k++) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, null); }
      for (const b of fine) { const s = b.state[b.cur].t; [s[0], s[1], s[2], b.solid, g.solid].forEach((t, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.uniform2i(K.u.uAt, b.ci, b.cj); const w = b.nx / R, h = (b.ny - 1) / R, lo = b.y0 <= 0 ? 0 : 2; gl.scissor(b.ci + 2, b.cj + 1 + lo, w - 4, h - 2 - lo); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.disable(gl.SCISSOR_TEST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // running average of the flow, for steady pictures and before-and-after comparisons. k: share of the new sample
  average(k) {
    const gl = this.gl; this.begin(); gl.useProgram(this.progCopy.p); if (k < 1) { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendColor(0, 0, 0, k); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
    for (const S of Object.values(this.slices)) for (const b of S.blocks) { this.bind(this.progCopy, [['uT', b.state[b.cur].t[2]]]); gl.uniform1i(this.progCopy.u.uShift, 1); gl.viewport(0, 0, b.nx, b.ny); gl.bindFramebuffer(gl.FRAMEBUFFER, b.avgF); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // keep the present average as the 'before' picture
  keep() { const gl = this.gl; this.begin(); for (const S of Object.values(this.slices)) for (const b of S.blocks) { this.bind(this.progCopy, [['uT', b.avg]]); gl.uniform1i(this.progCopy.u.uShift, 0); gl.viewport(0, 0, b.nx, b.ny); gl.bindFramebuffer(gl.FRAMEBUFFER, b.refF); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.hasRef = true; }
  // tell a shader using AirSim.FIELD where to find the blocks of a slice; kind: 'flow', 'avg' or 'ref'
  field(u, slice, kind, first) { const gl = this.gl, B = this.slices[slice].blocks; for (let k = 0; k < 3; k++) { const b = B[k] || B[0]; gl.uniform4f((k ? u[`uB[${k}]`] : u.uB) || null, b.x0, b.y0, k && !B[k] ? 0 : b.res, 0); } return B; }
  // measure the push on every cell along the wings and floor; the answer arrives a frame or two later
  requestForces(steps) {
    const gl = this.gl; if (this.samples.length > 4 || !this.groups) return; const P = this.progForce; this.begin();
    for (const g of this.groups) { const b = g.b, s = b.state[b.cur].t; this.bind(P, [['uA', s[0]], ['uB', s[1]], ['uC', s[2]], ['uSolid', b.solid], ['uList', this.listTex], ['uAux', b.aux]]); gl.uniform2i(P.u.uN, b.nx, b.ny); gl.uniform1f(P.u.uRoll, this.roll); gl.bindFramebuffer(gl.FRAMEBUFFER, this.forceFbo); gl.viewport(0, g.row, this.LW, this.rows); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    const buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, this.LH * this.LW * 16, gl.STREAM_READ); gl.readPixels(0, 0, this.LW, this.LH, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    this.samples.push({ buf, sync, list: this.list, groups: this.groups, steps, age: 0 });
  }
  // coefficients per metre of width: down[c], drag[c]; x[c] = where that downforce acts; along = downforce per metre of car length
  collectForces() {
    const gl = this.gl, out = [];
    while (this.samples.length) {
      const s = this.samples[0], st = gl.clientWaitSync(s.sync, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
      if (st === gl.TIMEOUT_EXPIRED && ++s.age < 4) break;   // some browsers never report 'ready', so read it anyway after a few frames
      this.samples.shift(); gl.deleteSync(s.sync); const d = new Float32Array(this.LH * this.LW * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, s.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(s.buf);
      const r = { down: [0, 0, 0, 0, 0], drag: [0, 0, 0, 0, 0], mom: [0, 0, 0, 0, 0], along: { 1: new Float32Array(AIR.bins), 3: new Float32Array(AIR.bins), 4: new Float32Array(AIR.bins) }, steps: s.steps }; let ok = true;
      for (const g of s.groups) { const q = 0.5 * AIR.U * AIR.U * g.b.res; for (let i = 0; i < g.n; i++) { const o = 4 * (g.row * this.LW + i), fx = d[o] / q, fy = -d[o + 1] / q; if (!isFinite(fx + fy)) { ok = false; break; } const x = g.b.x0 + (s.list[o] + 0.5) / g.b.res; r.down[g.comp] += fy; r.drag[g.comp] += fx; r.mom[g.comp] += fy * x; const k = Math.floor((x - AIR.bin0) / AIR.binW); if (k >= 0 && k < AIR.bins) r.along[g.comp][k] += fy / AIR.binW; } }
      if (ok) out.push(r); else this.broken = true;
    }
    return out;
  }
}
AirSim.VS = `void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;
AirSim.COPY = `uniform sampler2D uT; uniform int uShift; out vec4 o; void main(){ vec4 v = texelFetch(uT,ivec2(gl_FragCoord.xy),0); o = uShift == 1 ? vec4(v.yzw,1) : v; }`;
AirSim.LIB = `
uniform sampler2D uA,uB,uC,uSolid,uAux; uniform ivec2 uN; uniform float uRoll,uWob;
const float U = ${AIR.U.toFixed(4)}, SLIP = ${AIR.slip.toFixed(4)}, GRIP = ${AIR.roadGrip.toFixed(4)};
const ivec2 E[9] = ivec2[9](ivec2(0,0),ivec2(1,0),ivec2(0,1),ivec2(-1,0),ivec2(0,-1),ivec2(1,1),ivec2(-1,1),ivec2(-1,-1),ivec2(1,-1));
const float W[9] = float[9](4./9.,1./9.,1./9.,1./9.,1./9.,1./36.,1./36.,1./36.,1./36.);
const int OP[9] = int[9](0,3,4,1,2,7,8,5,6); const int MI[9] = int[9](0,1,4,3,2,8,7,6,5);
float pop(int k, ivec2 p){ if(k<4) return texelFetch(uA,p,0)[k]; if(k<8) return texelFetch(uB,p,0)[k-4]; return texelFetch(uC,p,0).x; }
float comp(ivec2 p){ return floor(texelFetch(uSolid,p,0).r*255.+.5); }
vec2 wallSpeed(vec4 s, vec2 u, float half_){
  float cf = max(0., s.a*255.-1.)/254.; vec2 n = (s.gb*255.-128.)/127.; n = dot(n,n) > .25 ? normalize(n) : vec2(0);
  float q = length(u)/U; return (1.-(1.-SLIP)*half_)*cf*(1.-.2*clamp((q-1.9)/.6,0.,1.))*(u-dot(u,n)*n);
}`;
AirSim.OUT = `
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void put(float d, vec2 u, float xx, float yy, float xy){
  float r = 1.+d, ud = 1.5*dot(u,u), sp = 2./3.*(xx+yy), nx = .5*(2./3.*xx-yy/3.), ny = .5*(2./3.*yy-xx/3.), nd = .125*sp, n2 = .25*xy;
  float w1 = 1./9., w5 = 1./36.; vec2 d1 = 3.*u, d2 = 4.5*u*u; float s = u.x+u.y, m = u.y-u.x;
  oA = vec4(4./9.*(d-r*ud)-sp, w1*(d+r*(d1.x+d2.x-ud))+nx, w1*(d+r*(d1.y+d2.y-ud))+ny, w1*(d+r*(d2.x-d1.x-ud))+nx);
  oB = vec4(w1*(d+r*(d2.y-d1.y-ud))+ny, w5*(d+r*(3.*s+4.5*s*s-ud))+nd+n2, w5*(d+r*(3.*m+4.5*m*m-ud))+nd-n2, w5*(d+r*(4.5*s*s-3.*s-ud))+nd+n2);
  oC = vec4(w5*(d+r*(4.5*m*m-3.*m-ud))+nd-n2, d, u);
}
// density change, velocity and leftover stress of one cell
void moments(vec4 a, vec4 b, vec4 c, out vec3 m, out vec3 s){ float d = c.y, r = 1.+d, g = b.y+b.z+b.w+c.x; vec2 u = c.zw; m = vec3(d,u); s = vec3(a.y+a.w+g-d/3.-r*u.x*u.x, a.z+b.x+g-d/3.-r*u.y*u.y, b.y+b.w-b.z-c.x-r*u.x*u.y); }`;
AirSim.INIT = `
uniform sampler2D uStart,uSolid; uniform vec4 uMap;
layout(location=0) out vec4 A; layout(location=1) out vec4 B; layout(location=2) out vec4 C;
vec3 get(vec2 uv){ vec2 s = vec2(textureSize(uStart,0)), p = clamp(uv*s-.5, vec2(0), s-1.001); ivec2 i = ivec2(p); vec2 f = fract(p);
  return mix(mix(texelFetch(uStart,i,0),texelFetch(uStart,i+ivec2(1,0),0),f.x), mix(texelFetch(uStart,i+ivec2(0,1),0),texelFetch(uStart,i+ivec2(1,1),0),f.x), f.y).xyz; }
float q(float w, float ex, float ey, vec3 s){ float e = ex*s.x+ey*s.y; return w*(s.z+(1.+s.z)*(3.*e+4.5*e*e-1.5*dot(s.xy,s.xy))); }
void main(){
  vec3 s = get(gl_FragCoord.xy*uMap.xy+uMap.zw); if(texelFetch(uSolid,ivec2(gl_FragCoord.xy),0).r > 0.) s = vec3(0);
  float a=1./9., b=1./36.;
  A = vec4(q(4./9.,0.,0.,s),q(a,1.,0.,s),q(a,0.,1.,s),q(a,-1.,0.,s)); B = vec4(q(a,0.,-1.,s),q(b,1.,1.,s),q(b,-1.,1.,s),q(b,-1.,-1.,s)); C = vec4(q(b,1.,-1.,s),s.z,s.xy);
}`;
AirSim.STEP = AirSim.LIB + AirSim.OUT + `
uniform float uRes,uWake,uTime; uniform vec2 uOrg;
#ifdef FINE
uniform sampler2D pA,pB,pC,qA,qB,qC,pSolid; uniform ivec2 uAt; uniform float uMix;
// the rim of a fine block: blend the coarse grid's last two states in time and space
void rim(ivec2 p){
  vec2 x = vec2(uAt)+(vec2(p)+vec2(.5,-.5))/${GRID.R}.+vec2(-.5,.5); ivec2 i = ivec2(floor(x)); vec2 f = x-vec2(i); vec3 m = vec3(0), s = vec3(0); float t = 0.;
  for(int b=0;b<2;b++) for(int a=0;a<2;a++){ ivec2 c = i+ivec2(a,b); if(texelFetch(pSolid,c,0).r > 0.) continue; float k = (a==1?f.x:1.-f.x)*(b==1?f.y:1.-f.y); vec3 m0,s0,m1,s1;
    moments(texelFetch(pA,c,0),texelFetch(pB,c,0),texelFetch(pC,c,0),m0,s0); moments(texelFetch(qA,c,0),texelFetch(qB,c,0),texelFetch(qC,c,0),m1,s1); m += k*mix(m0,m1,uMix); s += k*mix(s0,s1,uMix); t += k; }
  if(t > 1e-4){ m /= t; s /= t*${GRID.R}.; } put(m.x, m.yz, s.x, s.y, s.z);
}
#endif
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 so = texelFetch(uSolid,p,0);
  if(so.r > 0.){ oA = oB = oC = vec4(0); return; }
#ifdef FINE
  if(p.x == 0 || p.y == 0 || p.x == uN.x-1 || p.y == uN.y-1){ rim(p); return; }
#else
  if(p.x == 0){
    vec2 u = vec2(U,0);
    if(uWake > 0.){ float ph = uTime*6.2831853/(8.4*uRes), d = ((float(p.y)-.5)/uRes-(.55+.12*sin(ph)))/.45, g = exp(-d*d); u = U*vec2(1.-uWake*g, .2*uWake*g*cos(ph*1.7)); }
    put(0., u, 0.,0.,0.); return;
  }
  if(p.x == uN.x-1 || p.y == uN.y-1){
    ivec2 q = p.x == uN.x-1 ? p-ivec2(1,0) : p-ivec2(0,1); if(p.x == uN.x-1 && p.y == uN.y-1) q = p-ivec2(1,1);
    vec4 a = texelFetch(uA,q,0), b = texelFetch(uB,q,0), c = texelFetch(uC,q,0); float d = c.y; put(d, c.zw, 0.,0.,0.);
    vec4 ea = oA, eb = oB; float ec = oC.x; put(0., c.zw, 0.,0.,0.);
    oA += a-ea; oB += b-eb; oC.x += c.x-ec; return;
  }
#endif
  float f[9]; vec4 au = texelFetch(uAux,p,0);
  if(so.a == 0.){
    f[0] = texelFetch(uA,p,0).x; f[1] = texelFetch(uA,p-ivec2(1,0),0).y; f[2] = texelFetch(uA,p-ivec2(0,1),0).z; f[3] = texelFetch(uA,p+ivec2(1,0),0).w;
    f[4] = texelFetch(uB,p+ivec2(0,1),0).x; f[5] = texelFetch(uB,p-ivec2(1,1),0).y; f[6] = texelFetch(uB,p+ivec2(1,-1),0).z; f[7] = texelFetch(uB,p+ivec2(1,1),0).w;
    f[8] = texelFetch(uC,p+ivec2(-1,1),0).x;
  } else {
    vec2 us = wallSpeed(so, texelFetch(uC,p,0).zw, au.w); float ms = 0.;
    for(int k=0;k<9;k++){
      ivec2 s = p-E[k]; float m = comp(s);
      if(m == 0.) f[k] = pop(k,s);
      else { float fo = pop(OP[k],p);
        if(m == 10.) f[k] = uRoll > .5 ? GRIP*(fo+6.*W[k]*float(E[k].x)*U)+(1.-GRIP)*pop(MI[k],p-ivec2(E[k].x,0)) : fo;
        else { float z = 6.*W[k]*dot(vec2(E[k]),us); f[k] = fo+z; ms += z; } }
    }
    f[0] -= ms;
  }
  float d = f[0]+f[1]+f[2]+f[3]+f[4]+f[5]+f[6]+f[7]+f[8], r = 1.+d;
  vec2 u = vec2(f[1]+f[5]+f[8]-f[3]-f[6]-f[7], f[2]+f[5]+f[6]-f[4]-f[7]-f[8])/r;
  float dg = f[5]+f[6]+f[7]+f[8], xx = f[1]+f[3]+dg-d/3.-r*u.x*u.x, yy = f[2]+f[4]+dg-d/3.-r*u.y*u.y, xy = f[5]+f[7]-f[6]-f[8]-r*u.x*u.y;
  float Q = sqrt(xx*xx+yy*yy+2.*xy*xy), ta = .5*(au.z+sqrt(au.z*au.z+${(18 * Math.SQRT2 * AIR.Cs * AIR.Cs).toFixed(6)}*au.w*au.w*Q/r))+2.*max(0.,dot(u,u)-.05), om = 1.-1./ta;
  d = clamp(d-au.x*d, -.2, .15); 
  if(au.y > 0.) u += au.y*(vec2(U,uOrg.x+(float(p.x)+.5)/uRes > 5.15 ? 0. : -.15*uWob*U)-u);
  else if(au.y < 0.){ vec2 w = uOrg+(vec2(p)+vec2(.5,-.5))/uRes;
    u.y -= au.y*(.215*min(1.,w.y/(.075+.215*max(0.,w.x-3.9)))*clamp((w.x-3.8)/.2,0.,1.)*u.x-u.y); }
  float s2 = dot(u,u); if(s2 > .0784) u *= .28/sqrt(s2);
  put(d, u, om*xx, om*yy, om*xy);
}`;
// the fine answer goes back onto the coarse grid
AirSim.BACK = AirSim.OUT + `
uniform sampler2D uA,uB,uC,uSolid,pSolid; uniform ivec2 uAt;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); if(texelFetch(pSolid,p,0).r > 0.) discard; ivec2 o = ivec2((p.x-uAt.x)*${GRID.R}, (p.y-uAt.y-1)*${GRID.R}+1); vec3 m = vec3(0), s = vec3(0); float n = 0.;
  for(int b=0;b<${GRID.R};b++) for(int a=0;a<${GRID.R};a++){ ivec2 c = o+ivec2(a,b); if(texelFetch(uSolid,c,0).r > 0.) continue; vec3 m0,s0; moments(texelFetch(uA,c,0),texelFetch(uB,c,0),texelFetch(uC,c,0),m0,s0); m += m0; s += s0; n += 1.; }
  if(n < .5) discard; m /= n; s *= ${GRID.R}./n; put(m.x, m.yz, s.x, s.y, s.z); }`;
AirSim.FORCE = AirSim.LIB + `
uniform sampler2D uList; out vec4 o;
void main(){
  vec4 c = texelFetch(uList,ivec2(gl_FragCoord.xy),0); if(c.z < .5){ o = vec4(0); return; }
  ivec2 p = ivec2(c.xy); vec2 us = wallSpeed(texelFetch(uSolid,p,0), texelFetch(uC,p,0).zw, texelFetch(uAux,p,0).w), F = vec2(0);
  for(int k=1;k<9;k++) if(comp(p-E[k]) == c.z) F -= vec2(E[k])*(2.*pop(OP[k],p)+6.*W[k]*dot(vec2(E[k]),us));
  o = vec4(F,0,1);
}`;
// for anything that draws the air: finds the finest block at a point (metres) and reads (x, density change, velocity) from it
AirSim.FIELD = `
uniform sampler2D uF0,uF1,uF2,uS0,uS1,uS2; uniform vec4 uB[3];
vec4 flowAt(int k, ivec2 c){ return k == 0 ? texelFetch(uF0,c,0) : k == 1 ? texelFetch(uF1,c,0) : texelFetch(uF2,c,0); }
float solidAt(int k, ivec2 c){ return k == 0 ? texelFetch(uS0,c,0).r : k == 1 ? texelFetch(uS1,c,0).r : texelFetch(uS2,c,0).r; }
ivec2 sizeOf(int k){ return k == 0 ? textureSize(uF0,0) : k == 1 ? textureSize(uF1,0) : textureSize(uF2,0); }
vec2 cellOf(int k, vec2 p){ return (p-uB[k].xy)*uB[k].z+vec2(-.5,.5); }
int blockAt(vec2 p){ for(int k=2;k>0;k--) if(uB[k].z > 0.){ vec2 g = cellOf(k,p), s = vec2(sizeOf(k)); if(g.x > 3. && g.x < s.x-4. && g.y < s.y-4. && (g.y > 3. || uB[k].y <= 0.)) return k; } return 0; }`;
if (typeof module !== 'undefined') module.exports = { AIR };
