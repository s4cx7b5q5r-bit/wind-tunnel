/* Photographic look: real-sky lighting, plus the camera itself (motion blur, lens glow, film response, vignette and grain). */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

// Let the sun's shadow combine two maps: a sharp one that follows the car and a wide one for the scenery.
{ const c = THREE.ShaderChunk, a = 'directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;'; if (c.lights_fragment_begin.includes(a)) c.lights_fragment_begin = c.lights_fragment_begin.replace(a, a + `
		#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
		directLight.color *= receiveShadow ? getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.0;
		#endif`); }

const VS = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }';
export class Film {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.w = this.h = 0; this.frame = 0; this.first = true; this.pv = new THREE.Matrix4(); this.car0 = new THREE.Matrix4(); this.blurOn = true;
    const m = (fs, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: 'precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;\n' + fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false });
    const V2 = () => new THREE.Vector2(), M4 = () => new THREE.Matrix4();
    this.sky = m('uniform sampler2D t; uniform float squash; void main(){ vec2 q = vUv; if(q.y > .5){ float e = (q.y-.5)*2.; q.y = .5+.5*e*(squash-(squash-1.)*e); } vec3 v = texture(t,q).rgb; o = vec4(min(mix(1.5*pow(v/.8,vec3(2.2)), 1.5*exp((v-.8)/.2*log(40./1.5)), step(.8,v)), 40.),1.); }', { t: null, squash: 1 });
    this.blur = m(`uniform sampler2D t,d; uniform mat4 inv,prev,carInv,carPrev; uniform vec2 px; uniform float amount,seed,near,far; 
      float lin(float z){ return near*far/(far-z*(far-near)); }
      void main(){ float z = texture(d,vUv).r; vec4 w = inv*vec4(vec3(vUv,z)*2.-1.,1.); w /= w.w; vec4 q = carInv*w; bool car = abs(q.x)<2.95 && abs(q.z)<1.02 && q.y>.035 && q.y<1.2; if(car) w = carPrev*q;
        vec4 c = prev*w; vec2 v = (vUv-(c.xy/c.w*.5+.5))*amount; if(c.w <= 0.) v = vec2(0); float l = length(v/px), cap = .05/px.x; if(l > cap) v *= cap/l; if(l < 1.){ o = texture(t,vUv); return; }
        float me = lin(z), n = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+seed)); vec3 s = vec3(0); float t0 = 0.;
        for(int i=0;i<11;i++){ vec2 u = vUv+v*((float(i)+n)/11.-.5); float k = car ? 1. : (lin(texture(d,u).r) < me*.55-.3 ? .04 : 1.); s += min(texture(t,u).rgb,vec3(24))*k; t0 += k; } o = vec4(s/t0,1.); }`, { t: null, d: null, inv: M4(), prev: M4(), carInv: M4(), carPrev: M4(), px: V2(), amount: 0.6, seed: 0, near: 0.1, far: 100 });
    this.down = m(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 g(vec2 u){ vec3 c = min(texture(t,u).rgb,vec3(30)); if(first > 0.){ float l = max(c.r,max(c.g,c.b)); c *= smoothstep(first*.8,first*2.2,l); c /= 1.+l*.06; } return c; } void main(){ vec3 s = g(vUv)*.25; for(int i=0;i<4;i++){ vec2 e = vec2(i&1,i>>1)*2.-1.; s += g(vUv+e*px)*.125 + g(vUv+vec2(e.x,0.)*px*2.*float(i<2)+vec2(0.,e.x)*px*2.*float(i>1))*.0625; } o = vec4(s,1.); }`, { t: null, px: V2(), first: 0 });
    this.up = m('uniform sampler2D t,a; uniform vec2 px; void main(){ vec3 s = texture(t,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 e = vec2(i&1,i>>1)*2.-1.; s += texture(t,vUv+e*px).rgb + 2.*texture(t,vUv+(i<2 ? vec2(e.x,0.) : vec2(0.,e.x))*px).rgb; } o = vec4(texture(a,vUv).rgb+s/16.*.85,1.); }', { t: null, a: null, px: V2() });
    this.out = m(`uniform sampler2D t,b; uniform vec2 px; uniform float exposure,glow,seed,grain,vig,fringe,warm; 
      vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 e = vUv-.5; float r2 = dot(e,e); vec3 c = texture(t,vUv).rgb; if(fringe > 0.){ c.r = texture(t,vUv-e*r2*fringe).r; c.b = texture(t,vUv+e*r2*fringe).b; }
        vec3 n = texture(t,vUv+vec2(px.x,0.)).rgb+texture(t,vUv-vec2(px.x,0.)).rgb+texture(t,vUv+vec2(0.,px.y)).rgb+texture(t,vUv-vec2(0.,px.y)).rgb; if(fringe > 0.) c = max(c+clamp((c-n*.25)*.2,-.08,.08),0.);
        c += texture(b,vUv).rgb*glow; c *= exposure*(1.-vig*smoothstep(.08,.75,r2*1.6)); c *= mix(vec3(1.),vec3(1.045,1.,.94),warm); c = film(c); float l = dot(c,vec3(.2126,.7152,.0722)); c = mix(vec3(l),c,1.+.06*warm); c = mix(12.92*c, 1.055*pow(max(c,0.),vec3(1./2.4))-.055, step(.0031308,c));
        float g = fract(sin(dot(gl_FragCoord.xy+seed*vec2(17.3,9.7),vec2(12.9898,78.233)))*43758.5453)-.5; o = vec4(c+g*(grain+.004),1.); }`, { t: null, b: null, px: V2(), exposure: 1, glow: 0.05, seed: 0, grain: 0.02, vig: 0.35, fringe: 0, warm: 0 });
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
  target(w, h, o = {}) { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o }); return t; }
  size(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.main?.depthTexture?.dispose(); for (const t of [this.main, this.mid, ...(this.mips || []), ...(this.ups || [])]) t?.dispose();
    this.main = this.target(w, h, { depthBuffer: true, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.mid = this.target(w, h); this.mips = []; this.ups = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(this.target(a, b)); this.ups.push(this.target(a, b)); } this.first = true;
  }
  // decode one of the photographed skies into a real high-brightness picture
  hdr(tex, squash = 1) { this.sky.uniforms.squash.value = squash;   // squash lowers a photo's horizon so nearby trees look further away
    const { width: w, height: h } = tex.image, t = this.target(w, h); t.texture.mapping = THREE.EquirectangularReflectionMapping; t.texture.wrapS = THREE.RepeatWrapping; this.sky.uniforms.t.value = tex; this.r.resetState(); this.pass(this.sky, t); this.r.setRenderTarget(null); tex.dispose(); return t.texture; }
  render(scene, cam, o = {}) {
    const r = this.r, dpr = r.getPixelRatio(), s = r.getSize(new THREE.Vector2()); this.size(s.x * dpr, s.y * dpr); this.frame = (this.frame + 1) % 997; const u = (m, v) => { for (const k in v) m.uniforms[k].value = v[k]; };
    r.setRenderTarget(this.main); r.render(scene, cam); let src = this.main.texture; const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), px = new THREE.Vector2(1 / this.w, 1 / this.h);
    if (o.car) { if (this.blurOn && !this.first && !o.cut) { u(this.blur, { t: src, d: this.main.depthTexture, inv: vp.clone().invert(), prev: this.pv.clone(), carInv: o.car.clone().invert(), carPrev: this.car0.clone(), px, amount: o.shutter ?? 0.6, seed: this.frame * 0.618 % 1, near: cam.near, far: cam.far }); this.pass(this.blur, this.mid); src = this.mid.texture; } this.car0.copy(o.car); }
    this.pv.copy(vp); this.first = false; let from = src, fw = this.w, fh = this.h;
    for (let i = 0; i < 6; i++) { u(this.down, { t: from, px: new THREE.Vector2(1 / fw, 1 / fh), first: i ? 0 : o.threshold ?? 1.2 }); this.pass(this.down, this.mips[i]); from = this.mips[i].texture; fw = this.mips[i].width; fh = this.mips[i].height; }
    for (let i = 4; i >= 0; i--) { u(this.up, { t: i === 4 ? this.mips[5].texture : this.ups[i + 1].texture, a: this.mips[i].texture, px: new THREE.Vector2(1 / this.mips[i + 1].width, 1 / this.mips[i + 1].height) }); this.pass(this.up, this.ups[i]); }
    u(this.out, { t: src, b: this.ups[0].texture, px, exposure: o.exposure ?? 1, glow: o.glow ?? 0.05, seed: this.frame, grain: o.grain ?? 0.02, vig: o.vig ?? 0.35, fringe: o.fringe ?? 0, warm: o.warm ?? 0 }); this.pass(this.out, null);
  }
}

/* ---------- photo textures, loaded once ---------- */
const cache = {}; const loader = new THREE.TextureLoader();
export function photo(name, { color = false, repeat = true, aniso = 8 } = {}) {
  return cache[name] || (cache[name] = loader.loadAsync(new URL('img/' + name, document.baseURI).href).then(t => { t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; }));
}
export async function photos(list) { const o = {}; await Promise.all(Object.entries(list).map(async ([k, [n, q]]) => { o[k] = await photo(n, q); })); return o; }
const skies = {};
export async function sky(film, name, squash) { if (!skies[name]) { const t = await photo(name, { repeat: false }); t.flipY = true; const bg = film.hdr(t, squash), pm = new THREE.PMREMGenerator(film.r), env = pm.fromEquirectangular(bg).texture; pm.dispose(); film.r.setRenderTarget(null); skies[name] = { bg, env }; } return skies[name]; }
// break up tiling: mix in the same picture at a much larger scale
export function vary(m, big = 0.11, amount = 0.6, extra = '') { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n{ vec3 b_ = texture2D(map, vMapUv*${big.toFixed(4)}).rgb, c_ = texture2D(map, vMapUv*${(big * 0.21).toFixed(5)}+.37).rgb; float l_ = dot(b_+c_,vec3(.3333)), a_ = dot(textureLod(map,vec2(.5),20.).rgb,vec3(.6667)); diffuseColor.rgb *= mix(1., clamp(l_/a_,.45,1.7), ${amount.toFixed(3)}); ${extra} }`); }; m.customProgramCacheKey = () => 'v' + big + amount + extra; return m; }
