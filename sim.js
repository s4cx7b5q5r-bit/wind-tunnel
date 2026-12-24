/* Airflow solver on the graphics chip: D2Q9 lattice Boltzmann, large-eddy turbulence model, slip walls for high-speed air. */
const AIR = { U: 0.1, Re: 40000, Cs: 0.2, slip: 0.92, roadGrip: 0.05 };

class AirSim {
  constructor(gl) {
    this.gl = gl;
    const full = gl.getExtension('EXT_color_buffer_float'), half = full || gl.getExtension('EXT_color_buffer_half_float');
    if (!half) throw new Error('no-float');
    this.vao = gl.createVertexArray();
    this.fbo = gl.createFramebuffer();
    this.fmt = full && this.renderable(gl.RGBA32F, gl.FLOAT) ? gl.RGBA32F : gl.RGBA16F;
    if (this.fmt === gl.RGBA16F && !this.renderable(gl.RGBA16F, gl.HALF_FLOAT)) throw new Error('no-float');
    this.progStep = this.program(AirSim.VS, AirSim.STEP);
    this.progInit = this.program(AirSim.VS, AirSim.INIT);
    this.progForce = this.program(AirSim.VS, AirSim.FORCE);
    this.roll = 1; this.wake = 0; this.t = 0; this.samples = [];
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
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  // set the grid detail (cells per metre) and fill it from the stored starting airflow
  setup(res, start) {
    const gl = this.gl, { nx, ny } = gridSize(res);
    this.dispose();
    Object.assign(this, { res, nx, ny });
    this.state = [0, 1].map(() => {
      const t = [0, 1, 2].map(() => this.tex(nx, ny, this.fmt, null)), f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0));
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
      return { t, f };
    });
    this.cur = 0;
    this.aux = this.tex(nx, ny, gl.RGBA32F, this.makeAux()); this.auxFor = false;
    this.solidTex = this.tex(nx, ny, gl.RGBA8, new Uint8Array(4 * nx * ny));
    this.startTex = this.tex(start.nx, start.ny, gl.RGBA32F, start.data);
    this.listTex = null;
    this.LW = 64; this.LH = 96;
    this.forceTex = this.tex(this.LW, this.LH, this.fmt, null);
    this.forceFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.forceFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.forceTex, 0);
    this.reset();
  }
  dispose() {
    const gl = this.gl;
    if (!this.state) return;
    for (const s of this.state) { s.t.forEach(t => gl.deleteTexture(t)); gl.deleteFramebuffer(s.f); }
    for (const t of [this.aux, this.solidTex, this.startTex, this.listTex, this.forceTex]) if (t) gl.deleteTexture(t);
    gl.deleteFramebuffer(this.forceFbo);
    for (const s of this.samples) { gl.deleteSync(s.sync); gl.deleteBuffer(s.buf); }
    this.samples = [];
  }
  // Stand-ins for what a flat slice can't show. x: pressure leaking off sideways. y > 0: air wrapping round the engine cover;
  // y < 0: edge swirls steering air up the diffuser. z: relaxation time. w: turbulence and friction factor under the floor.
  // daft things sit alone in the middle of the tunnel: swap the car's helpers for a little plain side relief
  alone(v) { if (this.auxFor === v) return; this.auxFor = v; this.gl.deleteTexture(this.aux); this.aux = this.tex(this.nx, this.ny, this.gl.RGBA32F, v ? this.plainAux() : this.makeAux()); }
  plainAux() {
    const { res, nx, ny } = this, a = this.makeAux(), c01 = v => Math.max(0, Math.min(1, v));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = 4 * (j * nx + i), x = GRID.X0 + (i + 0.5) / res, y = (j - 0.5) / res; a[q] = 3 / res * c01((x - 0.6) / 0.5) * c01((4.6 - x) / 0.6) * c01((2.3 - y) / 0.5); a[q + 1] = 0; a[q + 3] = 1; }
    return a;
  }
  makeAux() {
    const { res, nx, ny } = this, a = new Float32Array(4 * nx * ny), c01 = v => Math.max(0, Math.min(1, v)), U = AIR.U;
    const tau0 = 3 * U * 5 * res / AIR.Re + 0.5;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = 4 * (j * nx + i), x = GRID.X0 + (i + 0.5) / res, y = (j - 0.5) / res;
      const under = c01((x - 1.3) / 0.2) * c01((4.9 - x) / 0.2) * (y < 0.09 + 0.25 * Math.max(0, x - 3.8) ? 1 : 0), half = 1 - 0.5 * under;
      const k = c01((x + 0.5) / 0.5) * c01((5.6 - x) / 0.6) * c01((1.35 - y) / 0.4), bx = (x - 0.75) / 0.65, by = (y - 0.18) / 0.2;
      a[q] = Math.min(0.5, k / res * (1 + 15 * Math.exp(-(bx ** 4) - by * by)) * half);
      a[q + 1] = 1.5 * U / res * c01((x - 2.75) / 0.4) * c01((4.75 - x) / 0.4) * c01((y - 0.38) / 0.12) * c01((1.05 - y) / 0.25);
      if (x > 3.7 && x < 5 && y < 0.42) {
        const v = y / (0.075 + 0.215 * Math.max(0, x - 3.9));
        if (v < 1.15) a[q + 1] = -25 * U / res * c01((x - 3.7) / 0.25) * c01((5 - x) / 0.2);
      }
      const z = Math.max(0, (i - 0.86 * nx) / (0.14 * nx));
      const inlet = Math.max(0, (-0.95 - x) / 0.55);   // calm the entrance so it doesn't ring
      a[q + 2] = tau0 + (0.9 - tau0) * z * z + 0.5 * inlet * inlet; a[q + 3] = half;
    }
    return a;
  }
  setShape(parts) {
    const { nx, ny, res, gl } = this, S = rasterise(parts, res), out = new Uint8Array(4 * nx * ny), list = [];
    const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1], EY = [0, 0, 1, 0, -1, 1, 1, -1, -1], seen = new Uint8Array(nx * ny);
    for (let c = 0; c < nx * ny; c++) out[4 * c] = S[c];
    for (let i = 1; i < nx - 1; i++) out[4 * (nx + i) + 3] = 1;
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = S[j * nx + i]; if (!s || s === 10) continue;
      for (let k = 1; k < 9; k++) {
        const q = (j + EY[k]) * nx + i + EX[k];
        if (S[q] || seen[q]) continue;
        seen[q] = 1;
        const x = q % nx, y = (q - x) / nx; let gx = 0, gy = 0, cn = 0; const comps = new Set();
        for (let m = 1; m < 9; m++) { const v = S[q - EX[m] - EY[m] * nx]; if (v && v !== 10) { cn++; comps.add(v); } }
        for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (a * a + b * b <= 10 && y + b > 0) { const v = S[q + b * nx + a]; if (v && v !== 10) { gx -= a; gy -= b; } }
        const h = Math.hypot(gx, gy), cf = cn > 4 ? 0 : Math.max(0, Math.min(1, (h - 8) / 10));
        out[4 * q + 1] = Math.round(127.5 + 127.5 * (h ? gx / h : 0)); out[4 * q + 2] = Math.round(127.5 + 127.5 * (h ? gy / h : 0)); out[4 * q + 3] = 1 + Math.round(comps.has(5) ? 0 : cf * 254);   // rough surfaces on the daft things
        for (const v of comps) list.push(x, y, v, 0);
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.solidTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RGBA, gl.UNSIGNED_BYTE, out);
    const cap = this.LW * this.LH, L = new Float32Array(4 * cap); L.set(list.slice(0, 4 * cap));
    if (this.listTex) gl.deleteTexture(this.listTex);
    this.listTex = this.tex(this.LW, this.LH, gl.RGBA32F, L); this.list = L; this.count = Math.min(cap, list.length / 4); this.S = S;
  }
  bind(prog, texs) {
    const gl = this.gl;
    gl.useProgram(prog.p);
    texs.forEach(([name, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(prog.u[name], i); });
  }
  begin() {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    for (const k of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(k);
    gl.colorMask(true, true, true, true);
  }
  reset(plain) {
    const gl = this.gl; if (plain && !this.evenTex) this.evenTex = this.tex(2, 2, gl.RGBA32F, new Float32Array([AIR.U, 0, 0, 0, AIR.U, 0, 0, 0, AIR.U, 0, 0, 0, AIR.U, 0, 0, 0])); this.begin();
    this.bind(this.progInit, [['uStart', plain ? this.evenTex : this.startTex], ['uSolid', this.solidTex]]);
    gl.uniform2f(this.progInit.u.uSize, this.nx, this.ny);
    gl.viewport(0, 0, this.nx, this.ny);
    for (const s of this.state) { gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.t = 0;
  }
  common(u) {
    const gl = this.gl;
    gl.uniform2i(u.uN, this.nx, this.ny); gl.uniform1f(u.uRoll, this.roll);
  }
  step(n) {
    const gl = this.gl, { p, u } = this.progStep; this.begin(); gl.useProgram(p); this.common(u);
    gl.uniform1f(u.uRes, this.res); gl.uniform1f(u.uWake, this.wake);
    ['uA', 'uB', 'uC', 'uSolid', 'uAux'].forEach((k, i) => gl.uniform1i(u[k], i));
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.solidTex);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.aux);
    gl.viewport(0, 0, this.nx, this.ny);
    for (let i = 0; i < n; i++) {
      const s = this.state[this.cur].t;
      for (let k = 0; k < 3; k++) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, s[k]); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.state[1 - this.cur].f);
      gl.uniform1f(u.uTime, this.t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.cur = 1 - this.cur; this.t++;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  get flow() { return this.state[this.cur].t[2]; }   // (f8, density change, u, v)
  // measure the push on every surface cell; the answer arrives a frame or two later
  requestForces(steps) {
    const gl = this.gl, s = this.state[this.cur].t; if (this.samples.length > 4) return;
    this.begin(); this.bind(this.progForce, [['uA', s[0]], ['uB', s[1]], ['uC', s[2]], ['uSolid', this.solidTex], ['uList', this.listTex], ['uAux', this.aux]]);
    this.common(this.progForce.u);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.forceFbo); gl.viewport(0, 0, this.LW, this.LH); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const rows = Math.max(1, Math.ceil(this.count / this.LW)), buf = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, rows * this.LW * 16, gl.STREAM_READ);
    gl.readPixels(0, 0, this.LW, rows, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    this.samples.push({ buf, sync, rows, list: this.list, count: this.count, steps, age: 0 });
  }
  // returns coefficients per metre of width: down[c], drag[c], and moment of the downforce about x = 0
  collectForces() {
    const gl = this.gl, out = [];
    while (this.samples.length) {
      const s = this.samples[0], st = gl.clientWaitSync(s.sync, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
      if (st === gl.TIMEOUT_EXPIRED && ++s.age < 4) break;   // some browsers never report 'ready', so read it anyway after a few frames
      this.samples.shift(); gl.deleteSync(s.sync);
      const d = new Float32Array(s.rows * this.LW * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, s.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(s.buf);
      const q = 0.5 * AIR.U * AIR.U * this.res, r = { down: [0, 0, 0, 0, 0, 0], drag: [0, 0, 0, 0, 0, 0], moment: 0, steps: s.steps };
      let ok = true;
      for (let i = 0; i < s.count; i++) {
        const c = s.list[4 * i + 2], fx = d[4 * i] / q, fy = d[4 * i + 1] / q;
        if (!isFinite(fx + fy)) { ok = false; break; }
        r.down[c] -= fy; r.drag[c] += fx; if (c === 3) r.moment -= fy * (GRID.X0 + s.list[4 * i] / this.res);
      }
      if (ok) out.push(r); else this.broken = true;
    }
    return out;
  }
}
AirSim.VS = `void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;
AirSim.LIB = `
uniform sampler2D uA,uB,uC,uSolid,uAux; uniform ivec2 uN; uniform float uRoll;
const float U = ${AIR.U.toFixed(4)}, SLIP = ${AIR.slip.toFixed(4)}, GRIP = ${AIR.roadGrip.toFixed(4)};
const ivec2 E[9] = ivec2[9](ivec2(0,0),ivec2(1,0),ivec2(0,1),ivec2(-1,0),ivec2(0,-1),ivec2(1,1),ivec2(-1,1),ivec2(-1,-1),ivec2(1,-1));
const float W[9] = float[9](4./9.,1./9.,1./9.,1./9.,1./9.,1./36.,1./36.,1./36.,1./36.);
const int OP[9] = int[9](0,3,4,1,2,7,8,5,6); const int MI[9] = int[9](0,1,4,3,2,8,7,6,5);
float pop(int k, ivec2 p){ if(k<4) return texelFetch(uA,p,0)[k]; if(k<8) return texelFetch(uB,p,0)[k-4]; return texelFetch(uC,p,0).x; }
float comp(ivec2 p){ return floor(texelFetch(uSolid,p,0).r*255.+.5); }
vec2 wallSpeed(vec4 s, vec2 u, float half_){
  float cf = max(0., s.a*255.-1.)/254.; vec2 n = s.gb*2.-1.; n = dot(n,n) > .25 ? normalize(n) : vec2(0);
  float q = length(u)/U; return (1.-(1.-SLIP)*half_)*cf*(1.-.2*clamp((q-1.9)/.6,0.,1.))*(u-dot(u,n)*n);
}`;
AirSim.INIT = `
uniform sampler2D uStart,uSolid; uniform vec2 uSize;
layout(location=0) out vec4 A; layout(location=1) out vec4 B; layout(location=2) out vec4 C;
vec3 get(vec2 uv){ vec2 s = vec2(textureSize(uStart,0)), p = clamp(uv*s-.5, vec2(0), s-1.001); ivec2 i = ivec2(p); vec2 f = fract(p);
  return mix(mix(texelFetch(uStart,i,0),texelFetch(uStart,i+ivec2(1,0),0),f.x), mix(texelFetch(uStart,i+ivec2(0,1),0),texelFetch(uStart,i+ivec2(1,1),0),f.x), f.y).xyz; }
float q(float w, float ex, float ey, vec3 s){ float e = ex*s.x+ey*s.y; return w*(s.z+(1.+s.z)*(3.*e+4.5*e*e-1.5*dot(s.xy,s.xy))); }
void main(){
  vec3 s = get(gl_FragCoord.xy/uSize); if(texelFetch(uSolid,ivec2(gl_FragCoord.xy),0).r > 0.) s = vec3(0);
  float a=1./9., b=1./36.;
  A = vec4(q(4./9.,0.,0.,s),q(a,1.,0.,s),q(a,0.,1.,s),q(a,-1.,0.,s)); B = vec4(q(a,0.,-1.,s),q(b,1.,1.,s),q(b,-1.,1.,s),q(b,-1.,-1.,s)); C = vec4(q(b,1.,-1.,s),s.z,s.xy);
}`;
AirSim.STEP = AirSim.LIB + `
uniform float uRes,uWake,uTime;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void put(float d, vec2 u, float xx, float yy, float xy){
  float r = 1.+d, ud = 1.5*dot(u,u), sp = 2./3.*(xx+yy), nx = .5*(2./3.*xx-yy/3.), ny = .5*(2./3.*yy-xx/3.), nd = .125*sp, n2 = .25*xy;
  float w1 = 1./9., w5 = 1./36.; vec2 d1 = 3.*u, d2 = 4.5*u*u; float s = u.x+u.y, m = u.y-u.x;
  oA = vec4(4./9.*(d-r*ud)-sp, w1*(d+r*(d1.x+d2.x-ud))+nx, w1*(d+r*(d1.y+d2.y-ud))+ny, w1*(d+r*(d2.x-d1.x-ud))+nx);
  oB = vec4(w1*(d+r*(d2.y-d1.y-ud))+ny, w5*(d+r*(3.*s+4.5*s*s-ud))+nd+n2, w5*(d+r*(3.*m+4.5*m*m-ud))+nd-n2, w5*(d+r*(4.5*s*s-3.*s-ud))+nd+n2);
  oC = vec4(w5*(d+r*(4.5*m*m-3.*m-ud))+nd-n2, d, u);
}
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 so = texelFetch(uSolid,p,0);
  if(so.r > 0.){ oA = oB = oC = vec4(0); return; }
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
  if(au.y > 0.) u += au.y*(vec2(U,-.15*U)-u);
  else if(au.y < 0.){ vec2 w = vec2(-1.5+(float(p.x)+.5)/uRes, (float(p.y)-.5)/uRes);
    u.y -= au.y*(.215*min(1.,w.y/(.075+.215*max(0.,w.x-3.9)))*clamp((w.x-3.8)/.2,0.,1.)*u.x-u.y); }
  float s2 = dot(u,u); if(s2 > .0784) u *= .28/sqrt(s2);
  put(d, u, om*xx, om*yy, om*xy);
}`;
AirSim.FORCE = AirSim.LIB + `
uniform sampler2D uList; out vec4 o;
void main(){
  vec4 c = texelFetch(uList,ivec2(gl_FragCoord.xy),0); if(c.z < .5){ o = vec4(0); return; }
  ivec2 p = ivec2(c.xy); if(c.z > 4.5){ vec2 P = vec2(0); float d = texelFetch(uC,p,0).y/3.; for(int k=1;k<5;k++) if(comp(p-E[k]) == c.z) P -= vec2(E[k])*d; o = vec4(P,0,1); return; }   // lumpy shapes: add up the pressure on each face
  vec2 us = wallSpeed(texelFetch(uSolid,p,0), texelFetch(uC,p,0).zw, texelFetch(uAux,p,0).w), F = vec2(0);
  for(int k=1;k<9;k++) if(comp(p-E[k]) == c.z) F -= vec2(E[k])*(2.*pop(OP[k],p)+6.*W[k]*dot(vec2(E[k]),us));
  o = vec4(F,0,1);
}`;
