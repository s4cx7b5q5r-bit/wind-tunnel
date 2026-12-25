/* Smoke: a few hundred thousand tiny particles carried by the simulated air, drawn into a soft density picture. */
class Smoke {
  constructor(air, size) {
    this.air = air; const gl = this.gl = air.gl;
    [this.W, this.H] = size; this.n = this.W * this.H;
    this.move = air.program(AirSim.VS, Smoke.MOVE);
    this.dots = air.program(Smoke.DOTS_VS, Smoke.DOTS_FS);
    const d = new Float32Array(4 * this.n);
    for (let i = 0; i < this.n; i++) { d[4 * i] = -1.3 + Math.random() * 8.2; d[4 * i + 1] = -1; d[4 * i + 2] = 99; d[4 * i + 3] = Math.random(); }
    this.pos = [0, 1].map(() => { const t = air.tex(this.W, this.H, gl.RGBA32F, d), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; });
    this.slice = 'centre'; this.cur = 0; this.clock = 0; this.wand = null; this.frame = 0; this.w = this.h = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  size(w, h) {
    if (w === this.w && h === this.h) return;
    const gl = this.gl; if (this.tex) { gl.deleteTexture(this.tex); gl.deleteFramebuffer(this.fbo); }
    this.w = w; this.h = h; this.tex = this.air.tex(w, h, gl.RGBA16F, null, gl.LINEAR); this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // carry the particles along by a number of solver steps
  advance(steps, fill) {
    const gl = this.gl, a = this.air, { p, u } = this.move; a.begin();
    const sub = Math.max(1, Math.ceil(steps * AIR.U * 1.6 / 1.5));
    const S = a.slices[this.slice], B = S.blocks, pick = k => B[k] || B[0];
    a.bind(this.move, [...[0, 1, 2].map(k => ['uF' + k, pick(k).state[pick(k).cur].t[2]]), ...[0, 1, 2].map(k => ['uS' + k, pick(k).solid]), ['uPos', this.pos[0].t]]); a.field(u, this.slice); gl.uniform1f(u.uEnd, S.end - 0.2);
    gl.uniform1f(u.uRes, a.res); gl.uniform1f(u.uDt, steps / sub); gl.uniform1f(u.uFill, fill ? 1 : 0); const ds = steps / sub * AIR.U / a.res / Smoke.CYCLE;
    gl.uniform3f(u.uWand, this.wand ? this.wand.x : 0, this.wand ? this.wand.y : 0, this.wand ? 1 : 0);
    gl.viewport(0, 0, this.W, this.H); gl.activeTexture(gl.TEXTURE6);
    for (let i = 0; i < sub; i++) {
      gl.uniform2f(u.uClock, this.clock, this.clock = (this.clock + ds) % 1);
      gl.uniform1f(u.uSeed, (this.frame++ % 1000) * 0.618034);
      gl.bindTexture(gl.TEXTURE_2D, this.pos[this.cur].t); gl.bindFramebuffer(gl.FRAMEBUFFER, this.pos[1 - this.cur].f);
      gl.drawArrays(gl.TRIANGLES, 0, 3); this.cur = 1 - this.cur;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // look at another slice: refill the lines and let the present flow shape them
  show(slice) { if (this.slice === slice) return; this.slice = slice; this.advance(300, true); for (let i = 0; i < 26; i++) this.advance(Math.round(3 * this.air.res)); }
  // win = [x0, y0, x1, y1] in metres
  draw(win, dot) {
    const gl = this.gl, a = this.air, { u } = this.dots; a.begin();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    a.bind(this.dots, [['uPos', this.pos[this.cur].t]]);
    gl.uniform4f(u.uWin, ...win); gl.uniform1i(u.uW, this.W); gl.uniform1f(u.uPx, this.w / (win[2] - win[0])); gl.uniform1f(u.uDot, dot); gl.uniform1f(u.uGain, 196608 / this.n);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, this.n); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
Smoke.LINES = 22; Smoke.CYCLE = 12;   // each particle is released once every 12 m of airflow, so the lines stay even
Smoke.MOVE = `
${AirSim.FIELD}
uniform sampler2D uPos; uniform float uRes,uDt,uSeed,uFill,uEnd; uniform vec3 uWand; uniform vec2 uClock; out vec4 o;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 vel(vec2 p){ int k = blockAt(p); vec2 s = vec2(sizeOf(k)), g = clamp(cellOf(k,p), vec2(0), s-1.001); ivec2 i = ivec2(g); vec2 f = g-vec2(i);
  return mix(mix(flowAt(k,i).zw,flowAt(k,i+ivec2(1,0)).zw,f.x),mix(flowAt(k,i+ivec2(0,1)).zw,flowAt(k,i+ivec2(1,1)).zw,f.x),f.y); }
void main(){
  ivec2 id = ivec2(gl_FragCoord.xy); int n = id.y*textureSize(uPos,0).x+id.x; vec4 p = texelFetch(uPos,id,0);
  float r1 = h(vec2(id)+uSeed*17.), r2 = h(vec2(id.yx)*1.7+uSeed*31.), r3 = h(vec2(id)*2.3+uSeed*7.); bool mine = n%12 == 0;
  vec2 g = p.xy; int bk = blockAt(g); ivec2 c = clamp(ivec2(floor(cellOf(bk,g)+.5)), ivec2(0), sizeOf(bk)-1);
  bool dead = p.x > uEnd || p.y < .003 || p.y > 2.7 || p.x < -2. || solidAt(bk,c) > 0.;
  int m = n/12*11+n%12-1; float lane = fract(float(m/${Smoke.LINES})*.61803399+float(m%${Smoke.LINES})*.37), c0 = fract(uClock.x+lane), c1 = fract(uClock.y+lane);
  if(mine){ if(dead){ if(uWand.z > .5) o = vec4(uWand.xy+(vec2(r1,r2)-.5)*.035, 0., 1.+r3); else o = vec4(-9.,-9.,99.,2.); return; } }
  else if(c1 < c0 || uFill > .5){ float k = float(m%${Smoke.LINES}), y = .035+k*.062+k*k*.0011, a = 6.2831853*fract(r2*7.13+float(n%997)*.7548777), q = sqrt(fract(r3*5.77+float(n%991)*.5698403))*.0028; o = vec4(-1.22+c1*${Smoke.CYCLE.toFixed(1)}, y+q*sin(a), 0., .3+.7*r3); return; }
  else if(dead){ o = vec4(-9.,-9.,99.,.5); return; }
  vec2 v = vel(g), v2 = vel(g+v*uDt*.5/uRes); vec2 e = vec2(1./uRes,0);
  float shear = length(vel(g+e.yx)-vel(g-e.yx))+length(vel(g+e)-vel(g-e)), slow = clamp(1.-length(v)/${AIR.U.toFixed(3)},0.,1.);
  float jit = (.00006+.018*shear+.0012*slow*slow)*sqrt(uDt/8.)*3.; float a = 6.2831853*r1;
  p.xy += (v2*uDt/uRes) + jit*vec2(cos(a),sin(a))*sqrt(-2.*log(max(r2,1e-3)))*.35; p.z += uDt*${AIR.U.toFixed(3)}/uRes;
  o = p;
}`;
Smoke.DOTS_VS = `
uniform sampler2D uPos; uniform vec4 uWin; uniform int uW; uniform float uPx,uDot,uGain; out vec2 vK;
void main(){ vec4 p = texelFetch(uPos,ivec2(gl_VertexID%uW,gl_VertexID/uW),0); bool w = p.w >= 1.;
  float s = uPx*uDot*(1.+.35*min(p.z,8.))*(w ? 1.5 : 1.); s = clamp(s,2.6,60.);
  gl_PointSize = s; vK = (w ? vec2(0,1) : vec2(p.w,0))*(uPx*uPx*.000009*uGain)/(s*s)*(p.z < 14. ? exp(-p.z*.13) : 0.);
  vec2 q = (p.xy-uWin.xy)/(uWin.zw-uWin.xy)*2.-1.; gl_Position = vec4(q,0.,1.); if(p.x < -5.) gl_Position = vec4(3,3,3,1); }`;
Smoke.DOTS_FS = `in vec2 vK; out vec4 o; void main(){ vec2 d = gl_PointCoord*2.-1.; float r = 1.-dot(d,d); if(r <= 0.) discard; o = vec4(vK*r*r*60.,0,0); }`;
