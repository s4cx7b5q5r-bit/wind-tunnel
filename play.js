/* Daft mode: put silly things in the wind tunnel, poke them, tip them over and blow them away. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), T = DAFT.THINGS, IDS = Object.keys(T), AT = DAFT.STAND;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- silly noises, made from scratch ---------- */
export class Noises {
  constructor() { this.on = true; }
  wake() { if (!this.c) { const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = 0.32; this.out.connect(c.destination); const b = this.b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (this.c.state !== 'running') this.c.resume(); return this.c; }
  rest(v) { if (this.c) v ? this.c.suspend() : this.c.resume(); if (v) try { speechSynthesis.cancel(); } catch { /* no speech here */ } }
  // a note that slides between pitches: f = [[time, hertz], ...]
  tone(f, { type = 'sine', v = 0.5, at = 0, wob = 0, rate = 12, low = 0 } = {}) { const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), end = f[f.length - 1][0]; o.type = type; f.forEach(([s, h], i) => i ? o.frequency.exponentialRampToValueAtTime(Math.max(20, h), t + s) : o.frequency.setValueAtTime(h, t)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v, t + end * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + end); let l; if (wob) { l = c.createOscillator(); const a = c.createGain(); l.frequency.value = rate; a.gain.value = wob; l.connect(a); a.connect(o.frequency); l.start(t); l.stop(t + end); } if (low) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = low; o.connect(q); q.connect(g); } else o.connect(g); g.connect(this.out); o.start(t); o.stop(t + end + 0.05); }
  hiss(len, f0, f1, { v = 0.5, at = 0, q = 1.2, type = 'bandpass' } = {}) { const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.b; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(b); b.connect(g); g.connect(this.out); s.start(t); s.stop(t + len + 0.05); }
  play(k) {
    if (!this.on) return; try { this.wake(); const r = 0.93 + Math.random() * 0.14, n = (...a) => this.tone(...a), h = (...a) => this.hiss(...a); ({
      quack: () => { for (const a of [0, 0.2]) n([[0, 520 * r], [0.05, 640 * r], [0.16, 330 * r]], { type: 'sawtooth', v: 0.5, at: a, low: 1500 }); },
      whistle: () => { h(0.9, 3200, 5200, { v: 0.25 }); n([[0, 900 * r], [0.35, 2100 * r], [0.95, 2350 * r]], { v: 0.3, wob: 40, rate: 18 }); },
      slide: () => { n([[0, 300 * r], [0.28, 1300 * r]], { v: 0.4 }); n([[0, 1300 * r], [0.4, 220 * r]], { v: 0.4, at: 0.3 }); },
      splat: () => { h(0.32, 1800, 200, { v: 0.9, type: 'lowpass' }); n([[0, 210 * r], [0.18, 60]], { v: 0.6 }); n([[0, 700 * r], [0.07, 1100 * r]], { v: 0.18, at: 0.2 }); },
      jingle: () => { [1568, 2093, 1760, 2637, 2093].forEach((f, i) => n([[0, f * r], [0.35, f * r]], { type: 'triangle', v: 0.22, at: i * 0.085 })); },
      burp: () => n([[0, 95 * r], [0.12, 135 * r], [0.75, 58 * r]], { type: 'sawtooth', v: 0.75, wob: 26, rate: 27, low: 700 }),
      squelch: () => { for (const a of [0, 0.17]) h(0.15, 350 * r, 1500, { v: 0.8, at: a, q: 6 }); n([[0, 130], [0.12, 240 * r]], { v: 0.35, at: 0.16 }); },
      parp: () => n([[0, 120 * r], [0.1, 98 * r], [0.38, 84 * r], [0.5, 150 * r]], { type: 'square', v: 0.42, wob: 22, rate: 34, low: 620 }),
      blub: () => { for (let i = 0; i < 6; i++) n([[0, (260 + i * 60) * r], [0.09, (520 + i * 110) * r]], { v: 0.35, at: i * 0.1 }); },
      flap: () => { for (let i = 0; i < 5; i++) h(0.07, 500, 1400, { v: 0.6, at: i * 0.075 }); n([[0, 180], [0.13, 760 * r]], { v: 0.4, at: 0.36 }); },
      boing: () => n([[0, 150 * r], [0.09, 430 * r], [0.5, 190 * r]], { v: 0.55, wob: 60, rate: 13 }),
      pop: () => n([[0, 380 * r], [0.07, 980 * r]], { v: 0.4 }),
      away: () => { h(0.9, 500, 3200, { v: 0.6 }); n([[0, 520 * r], [0.95, 2600 * r]], { v: 0.28 }); },
      crash: () => { h(0.5, 2600, 180, { v: 0.9, type: 'lowpass' }); for (let i = 0; i < 4; i++) n([[0, (420 + Math.random() * 1500)], [0.16, 300]], { type: 'triangle', v: 0.25, at: 0.05 + i * 0.09 }); },
      land: () => n([[0, 1500 * r], [0.55, 260 * r]], { v: 0.25 }),
      ping: () => { n([[0, 1175 * r], [0.12, 1175 * r]], { type: 'triangle', v: 0.35 }); n([[0, 1760 * r], [0.35, 1760 * r]], { type: 'triangle', v: 0.35, at: 0.1 }); },
      fanfare: () => { [[523, 0], [523, 0.14], [523, 0.28], [698, 0.42], [880, 0.66], [784, 0.86], [1047, 1.06]].forEach(([f, a], i) => { n([[0, f], [i === 6 ? 0.9 : 0.2, f]], { type: 'square', v: 0.2, at: a, low: 2600 }); n([[0, f / 2], [i === 6 ? 0.9 : 0.2, f / 2]], { type: 'triangle', v: 0.3, at: a }); }); },
    }[k] || (() => {}))(); } catch { /* no audio here */ }
  }
  gust(p) {   // the wind while the button is held
    if (!this.on) p = 0; try { if (p > 0) this.wake(); if (!this.c) return; if (!this.w) { const c = this.c, s = c.createBufferSource(), b = this.wb = c.createBiquadFilter(), g = this.w = c.createGain(); s.buffer = this.b; s.loop = true; b.type = 'bandpass'; b.Q.value = 1.4; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(this.out); s.start(); } const t = this.c.currentTime; this.w.gain.setTargetAtTime(p * 1.3, t, 0.06); this.wb.frequency.setTargetAtTime(260 + p * p * 1500, t, 0.06); } catch { /* no audio here */ }
  }
  say(t, pitch = 1.3) { if (!this.on) return; try { const u = new SpeechSynthesisUtterance(t), v = speechSynthesis.getVoices().find(q => /en[-_]GB/i.test(q.lang)); if (v) u.voice = v; u.lang = 'en-GB'; u.pitch = pitch; u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* no speech here */ } }
}

/* ---------- the tunnel with something daft in it ---------- */
export class Daft {
  constructor(S, store, noises, hooks) {
    Object.assign(this, { S, store, n: noises, hooks, on: false, id: 'duck', models: {}, seen: store.get('f1tunnel-daft', {}) || {}, taps: {}, lines: {} }); for (const k in this.seen) if (!T[k] || typeof this.seen[k] !== 'number') delete this.seen[k];
    const g = this.g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: '#aeb5bb', roughness: 0.3, metalness: 0.9 }); this.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, AT.y - 0.1, 20), steel); this.pole.position.set(AT.x, AT.y / 2 - 0.05, 0); const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.03, 40), steel); foot.position.set(AT.x, 0.015, 0); for (const q of [this.pole, foot]) q.castShadow = q.receiveShadow = true; g.add(this.pole, foot); g.visible = false; S.s.add(g);
    $('dShelf').innerHTML = IDS.map(k => `<button data-k="${k}" aria-label="${T[k].name}"><span>${T[k].icon}</span><i></i></button>`).join('');
    $('dShelf').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.pick(b.dataset.k); });
    const blow = $('dBlow'), down = e => { e.preventDefault(); try { blow.setPointerCapture(e.pointerId); } catch { /* fine without */ } if (this.state === 'sit') { this.blowing = true; this.n.gust(0.1); blow.classList.add('held'); } }, up = () => { if (!this.blowing) return; this.blowing = false; this.n.gust(0); blow.classList.remove('held'); if (this.state === 'sit' && this.gust > 0.12) { this.n.play('boing'); this.squash(-0.2); if (T[this.id].solids.some(q => q.k)) this.popTop(); } };
    blow.addEventListener('pointerdown', down); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) blow.addEventListener(k, up); blow.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); if (this.state === 'sit') { this.blowing = true; blow.classList.add('held'); } } }); blow.addEventListener('keyup', up); blow.addEventListener('contextmenu', e => e.preventDefault());
    $('dTurn').onclick = () => { if (this.state !== 'sit') return; this.want += Math.PI / 4; this.n.play('pop'); };
    $('dRide').onclick = () => { this.n.play('ping'); const id = this.id; this.close(); hooks.ride(id); }; $('dBack').onclick = () => this.close();
    $('dSound').onclick = () => { this.n.on = !this.n.on; store.set('f1tunnel-quiet', !this.n.on); if (!this.n.on) this.n.rest(true); this.n.play('pop'); this.sync(); }; this.n.on = store.get('f1tunnel-quiet', false) !== true;
  }
  model(id) { return this.models[id] || (this.models[id] = this.S.daftModel(id, false)); }
  open(id = this.id) { this.on = true; document.body.classList.add('daft'); $('daft').hidden = false; this.g.visible = true; this.S.carG.visible = false; this.hooks.opened(); this.pick(id, true); scrollTo(0, 0); }
  close() { if (!this.on) return; this.blowing = false; this.n.gust(0); this.on = false; document.body.classList.remove('daft'); $('daft').hidden = true; this.g.visible = false; this.S.carG.visible = true; this.stopParade(); this.hooks.closed(); }
  pick(id, quiet) {
    if (this.parade) return; if (this.m) this.g.remove(this.m); this.id = id; const m = this.m = this.model(id); this.g.add(m); m.userData.top.position.set(0, 0, 0); m.userData.top.rotation.set(0, 0, 0);
    Object.assign(this, { state: 'sit', x: AT.x, y: AT.y, vx: 0, vy: 0, a: 0, want: 0, spin: 0, spun: 0, gust: 0, sq: 0, sv: 0, hop: 0, hv: 0, top: null, told: false }); this.squash(0.25); if (!quiet) { this.n.play('pop'); } this.bubble(''); this.hooks.shape(); this.sync(); this.pose();
  }
  squash(v) { this.sv += v * 22; }
  bubble(t) { const b = $('dSay'); b.textContent = t; b.classList.toggle('show', !!t); clearTimeout(this.bt); if (t) this.bt = setTimeout(() => b.classList.remove('show'), 3600); }
  speak(id) { const L = T[id].say, i = this.lines[id] = ((this.lines[id] ?? -1) + 1) % L.length; this.bubble(L[i]); this.n.say(L[i], { duck: 1.7, fish: 1.8, dino: 0.7, poo: 0.8, snowman: 1, teapot: 1.5 }[id] || 1.3); }
  popTop() { if (this.top || !T[this.id].solids.some(q => q.k)) return false; this.top = { x: 0, y: 0, vx: 0.8, vy: 3.4, r: 0, t: 0 }; return true; }
  // a poke: every tap does something, and the big gag comes round every third one
  poke() {
    if (this.state !== 'sit') return; const c = this.taps[this.id] = (this.taps[this.id] || 0) + 1, t = T[this.id]; this.n.play(t.noise); this.squash(0.32);
    if (c % 3 === 1) this.speak(this.id); else if (c % 3 === 2) { if (!this.popTop()) this.hv = 3.2; } else { t.gag === 'flip' ? (this.spin = Math.PI * 2) : t.gag === 'top' ? (this.popTop(), this.hv = 2.6) : (this.hv = 4.2, this.spin = Math.PI * 2); setTimeout(() => this.on && this.n.play('boing'), 320); if (this.id === 'poo') this.flies(); }
  }
  flies() { if (calm) return; for (let i = 0; i < 5; i++) this.sprite('🪰', 30 + Math.random() * 40, 28 + Math.random() * 20, 'buzz', 2400); }
  sprite(t, x, y, cls, life, css = '') { const e = document.createElement('span'); e.className = 'bit ' + cls; e.textContent = t; e.style.cssText = `left:${x}%;top:${y}%;--d:${(Math.random() * 2 - 1).toFixed(2)};--e:${Math.random().toFixed(2)};${css}`; $('stage').append(e); setTimeout(() => e.remove(), life); }
  confetti(n = 44) { if (calm) return; const c = ['#f5c400', '#e8442e', '#1f6fe0', '#17a673', '#ef5da8', '#fff']; for (let i = 0; i < n; i++) this.sprite('', Math.random() * 100, -4, 'conf', 3200, `background:${c[i % 6]};animation-delay:${(Math.random() * 0.7).toFixed(2)}s`); }
  turnBy(d) { if (this.state === 'sit') { this.a += d; this.want = this.a; this.hooks.shape(); } }
  parts() { return this.state === 'sit' ? DAFT.parts(this.id, { x: AT.x, y: AT.y, s: AT.s, a: this.a }) : []; }
  frame(dt) {
    if (this.parade) return this.march(dt);
    const was = this.a; this.sv += (-190 * this.sq - 9 * this.sv) * dt; this.sq = clamp(this.sq + this.sv * dt, -0.45, 0.45);
    if (this.state === 'sit') {
      if (Math.abs(this.want - this.a) > 0.002) this.a += (this.want - this.a) * Math.min(1, dt * 11); else this.a = this.want;
      if (this.spin > 0) { const d = Math.min(this.spin, dt * 11); this.spin -= d; this.spun = this.spin > 0 ? this.spun + d : 0; }
      this.hv -= 12 * dt; this.hop = Math.max(0, this.hop + this.hv * dt); if (this.hop === 0 && this.hv < -1) { this.squash(0.12); this.hv = 0; }
      this.gust = clamp(this.gust + (this.blowing ? dt / 1.5 : -dt * 3), 0, 1); if (this.blowing) this.n.gust(0.15 + 0.85 * this.gust);
      if (this.gust >= 1) { this.state = 'away'; this.blowing = false; this.n.gust(0); $('dBlow').classList.remove('held'); this.n.play('away'); this.vx = 5; this.vy = 2.4; this.t = 0; this.bubble(['Wheeee!', 'Waaaah!', 'Byeeee!'][Math.random() * 3 | 0]); this.n.say('Wheeee!', 1.6); this.hooks.shape(); }
    } else if (this.state === 'away') { this.t += dt; this.x += this.vx * dt; this.y += this.vy * dt; this.vx += 7 * dt; this.vy -= 1.6 * dt; this.spun += 9 * dt; if (this.t > 1.15 && !this.crashed) { this.crashed = true; this.n.play('crash'); } if (this.t > 2) { this.state = 'back'; this.crashed = false; this.x = AT.x; this.y = 5; this.vy = 0; this.spun = 0; this.n.play('land'); } }
    else if (this.state === 'back') { this.y = Math.max(AT.y, this.y - 4.6 * dt); this.spun = Math.sin(this.y * 3) * 0.35; if (this.y === AT.y) { this.state = 'sit'; this.spun = 0; this.gust = 0; this.squash(0.45); this.n.play('boing'); this.speak(this.id); this.hooks.shape(); } }
    if (this.top) { const p = this.top; p.t += dt; p.vy -= 7.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += 9 * dt; if (p.y < 0 && p.t > 0.3) { this.top = null; this.squash(0.18); this.n.play('pop'); } }
    this.pose(); if (Math.abs(this.a - was) > 0.0005) this.hooks.shape();
  }
  pose() {
    const m = this.m, g = this.gust, s = AT.s, w = g * g; if (!m) return; m.scale.set(s * (1 + this.sq * 0.7 + w * 0.12), s * (1 - this.sq - w * 0.1), s * (1 + this.sq * 0.7)); m.position.set(this.x + w * 0.34 + (Math.random() - 0.5) * w * 0.07, this.y + this.hop + (Math.random() - 0.5) * w * 0.05, 0); m.rotation.set(0, 0, this.a + this.spun - w * 0.45);
    const top = m.userData.top, p = this.top; top.position.set(p ? p.x : w * 0.05, p ? p.y : w * 0.12, 0); top.rotation.z = p ? p.r : -w * 0.3;
  }
  // drag is the pushed-back force on the slice, compared with the rear wing of the car
  result(drag, wing) {
    if (this.told || this.state !== 'sit' || Math.abs(this.a % (2 * Math.PI)) > 0.05) { this.mark(drag); return; } this.told = true; const first = !(this.id in this.seen); this.seen[this.id] = +drag.toFixed(3); this.store.set('f1tunnel-daft', this.seen); this.mark(drag); this.sync(); this.n.play('ping');
    const L = this.order(), r = L.indexOf(this.id), times = drag / wing; if (first || !this.saidOnce) { this.saidOnce = true; }
    this.bubble(L.length > 1 && r === 0 ? `Slipperiest so far! ${times.toFixed(1)} times the drag of the car's rear wing.` : L.length > 1 && r === L.length - 1 ? `Whoa, worst so far! ${times.toFixed(1)} times the drag of the car's rear wing.` : `${times.toFixed(1)} times the drag of the car's rear wing.`);
    if (first && L.length === IDS.length) setTimeout(() => this.on && this.startParade(), 1800); this.hooks.tested(L.length);
  }
  order() { return Object.keys(this.seen).sort((a, b) => this.seen[a] - this.seen[b]); }
  mark(drag) { $('dMark').style.left = clamp(96 - (drag - 0.15) / 1.6 * 92, 4, 96) + '%'; }
  sync() { const L = this.order(); for (const b of $('dShelf').children) { const k = b.dataset.k, r = L.indexOf(k); b.setAttribute('aria-pressed', String(k === this.id)); b.lastChild.textContent = r < 0 ? '' : ['🥇', '🥈', '🥉'][r] || r + 1; } $('dMark').textContent = T[this.id].icon; $('dSound').textContent = this.n.on ? '🔊' : '🔇'; $('dSound').setAttribute('aria-label', this.n.on ? 'Sound is on' : 'Sound is off'); }
  // everything tested: the whole gang flies past, slipperiest first
  startParade() { this.g.remove(this.m); this.parade = this.order().map((k, i) => { const m = this.model(k); m.userData.top.position.set(0, 0, 0); m.userData.top.rotation.set(0, 0, 0); this.g.add(m); return { m, i }; }); this.pt = 0; this.n.play('fanfare'); this.confetti(); this.bubble(`All ten tested! The ${T[this.order()[0]].name} wins.`); this.n.say(`The ${T[this.order()[0]].name} wins!`); this.hooks.shape(); }
  march(dt) { this.pt += dt; for (const { m, i } of this.parade) { m.scale.setScalar(0.62); m.position.set(7.4 - this.pt * 2.5 + i * 1.05, 1.0 + Math.abs(Math.sin(this.pt * 5 + i)) * 0.42, 0); m.rotation.set(0, 0, Math.sin(this.pt * 5 + i) * 0.25); } if (this.pt > 8) { this.stopParade(); this.pick(this.id, true); this.told = true; } }
  stopParade() { if (!this.parade) return; for (const { m } of this.parade) this.g.remove(m); this.parade = null; }
}
