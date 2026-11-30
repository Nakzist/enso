'use strict';
// ============================================================
//  Prosedürel ses: koto (Karplus-Strong), taiko, shakuhachi, kesik
//  Hiç ses dosyası yok — her şey WebAudio ile sentezleniyor.
// ============================================================
const SFX = {
  ctx: null, master: null, sfx: null, music: null, mFilter: null, noiseBuf: null,
  muted: false, kotoCache: {}, started: false,
  // müzik durumu
  intensity: 0.2, targetIntensity: 0.2, nextT: 0, step: 0, bpm: 88,
  melIdx: 7, droneNodes: null, lastPlay: {},

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch (e) { return; }
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.85; this.master.connect(comp);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.mFilter = c.createBiquadFilter(); this.mFilter.type = 'lowpass'; this.mFilter.frequency.value = 16000; this.mFilter.Q.value = 0.7;
    this.mFilter.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.42; this.music.connect(this.mFilter);
    // reverb benzeri: basit geri beslemeli gecikme
    const dl = c.createDelay(1); dl.delayTime.value = 0.27;
    const fb = c.createGain(); fb.gain.value = 0.33;
    const dlf = c.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2400;
    this.music.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(this.mFilter);
    this.verbSend = c.createGain(); this.verbSend.gain.value = 0.25; this.verbSend.connect(dl);
    this.sfx.connect(this.verbSend);
    // gürültü tamponu
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nextT = c.currentTime + 0.1;
    this.startDrone();
    this.started = true;
  },
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
  },
  ok() { return this.ctx && this.ctx.state === 'running'; },
  throttle(name, ms) {
    const now = performance.now();
    if (this.lastPlay[name] && now - this.lastPlay[name] < ms) return false;
    this.lastPlay[name] = now; return true;
  },

  // ---------- temel yapı taşları ----------
  tone(freq, dur, o = {}) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + dur);
    const g = c.createGain(); const v = o.vol == null ? 0.3 : o.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(o.dest || this.sfx);
    osc.start(t); osc.stop(t + dur + 0.05);
  },
  noise(dur, o = {}) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + (o.delay || 0);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f0 || 1000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    const g = c.createGain(); const v = o.vol == null ? 0.3 : o.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(o.dest || this.sfx);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  },
  kotoBuf(freq) {
    const key = Math.round(freq);
    if (this.kotoCache[key]) return this.kotoCache[key];
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * 2.2);
    const buf = c.createBuffer(1, len, sr); const d = buf.getChannelData(0);
    const N = Math.max(2, Math.floor(sr / freq));
    for (let i = 0; i < N; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / N * 0.5);
    for (let i = N; i < len; i++) d[i] = 0.4985 * (d[i - N] + d[i - N - 1 < 0 ? 0 : i - N - 1]) + (i < N * 3 ? 0 : 0);
    // pluck parlaklığı için ilk transient
    for (let i = 0; i < Math.min(len, 200); i++) d[i] *= 1.2;
    this.kotoCache[key] = buf; return buf;
  },
  koto(freq, vol = 0.25, delay = 0, dest) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = this.kotoBuf(freq);
    const g = c.createGain(); g.gain.value = vol;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3800;
    src.connect(f); f.connect(g); g.connect(dest || this.music);
    src.start(t);
  },
  kotoAt(freq, vol, t, dest) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.kotoBuf(freq);
    const g = c.createGain(); g.gain.value = vol;
    src.connect(g); g.connect(dest || this.music); src.start(t);
  },
  taikoAt(t, vol = 0.6, pitch = 1) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120 * pitch, t); o.frequency.exponentialRampToValueAtTime(42 * pitch, t + 0.35);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.6);
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g2 = c.createGain(); g2.gain.setValueAtTime(vol * 0.35, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    s.connect(f); f.connect(g2); g2.connect(this.music); s.start(t, Math.random()); s.stop(t + 0.15);
  },
  rimAt(t, vol = 0.12) {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random()); s.stop(t + 0.06);
  },
  fluteAt(freq, t, dur, vol = 0.09) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(freq * 0.97, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.18);
    const lfo = c.createOscillator(); lfo.frequency.value = 5.2;
    const lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(freq * 0.012, t + dur * 0.6);
    lfo.connect(lg); lg.connect(o.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.25);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.music);
    // nefes
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq * 2; f.Q.value = 6;
    const g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.1);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.8);
    s.connect(f); f.connect(g2); g2.connect(this.music);
    o.start(t); lfo.start(t); s.start(t, Math.random()); o.stop(t + dur + .1); lfo.stop(t + dur + .1); s.stop(t + dur);
  },
  startDrone() {
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = 0.0; g.connect(this.music);
    const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 73.42;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 110.0;
    const o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 146.83;
    const g3 = c.createGain(); g3.gain.value = 0.25;
    o1.connect(g); o2.connect(g); o3.connect(g3); g3.connect(g);
    o1.start(); o2.start(); o3.start();
    this.droneNodes = { g };
  },

  // ---------- müzik ----------
  // In (Miyako-bushi) dizisi, D üzerinde
  scale: [146.83, 155.56, 196.0, 220.0, 233.08, 293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25, 783.99, 880.0],
  setMood(i) { this.targetIntensity = i; },
  setMuffle(a) {
    if (!this.ctx) return;
    const f = lerp(16000, 520, a);
    this.mFilter.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.06);
  },
  updateMusic(dt) {
    if (!this.ok()) return;
    this.intensity = damp(this.intensity, this.targetIntensity, 1.5, dt);
    const c = this.ctx; const I = this.intensity;
    if (this.droneNodes) this.droneNodes.g.gain.setTargetAtTime(0.05 + 0.04 * Math.min(1, I), c.currentTime, 0.5);
    if (this.nextT < c.currentTime - 0.2) this.nextT = c.currentTime + 0.05;
    const eighth = 60 / this.bpm / 2;
    while (this.nextT < c.currentTime + 0.12) {
      const t = this.nextT, s = this.step % 16;
      // melodi: rastgele yürüyüş
      const pMel = 0.12 + 0.35 * Math.min(1, I);
      if (Math.random() < pMel || s === 0) {
        this.melIdx = clamp(this.melIdx + pick([-2, -1, -1, 1, 1, 2, 0, 3, -3]), 2, this.scale.length - 1);
        this.kotoAt(this.scale[this.melIdx], 0.16 + 0.06 * Math.random(), t);
        if (Math.random() < 0.18) this.kotoAt(this.scale[Math.max(0, this.melIdx - 5)], 0.1, t + eighth * 0.5);
      }
      if (s === 0 && Math.random() < 0.7) this.kotoAt(this.scale[pick([0, 2, 3])], 0.18, t);
      // taiko
      if (I > 0.55) {
        const pat = I > 1.05 ? [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1] : [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0];
        if (pat[s]) this.taikoAt(t, (s % 8 === 0 ? 0.55 : 0.32) * Math.min(1, (I - 0.5) * 2), s % 8 === 0 ? 1 : 1.25);
        if (I > 0.8 && (s % 4 === 2)) this.rimAt(t, 0.06);
      }
      // shakuhachi ifadeleri sakin anlarda
      if (I < 0.5 && s === 0 && Math.random() < 0.35) {
        this.fluteAt(this.scale[pick([5, 7, 8, 9, 10])], t, eighth * rand(6, 10), 0.07);
      }
      this.step++; this.nextT += eighth;
    }
  },

  // ---------- efektler ----------
  slice() { if (!this.throttle('slice', 25)) return; this.noise(0.16, { f0: 7000, f1: 1400, q: 1.2, vol: 0.32 }); this.tone(2600, 0.09, { type: 'triangle', to: 1700, vol: 0.05 }); },
  kill(n = 0) {
    if (!this.throttle('kill', 30)) return;
    this.tone(150, 0.28, { to: 48, vol: 0.5 });
    this.noise(0.22, { filter: 'lowpass', f0: 1800, f1: 250, vol: 0.32 });
    this.koto(this.scale[clamp(5 + n, 5, 13)], 0.22, 0, this.sfx);
  },
  enso() {
    this.tone(95, 1.0, { to: 36, vol: 0.85 });
    this.noise(0.5, { filter: 'lowpass', f0: 2500, f1: 120, vol: 0.4 });
    [196, 196 * 2.76, 196 * 5.4, 196 * 8.93].forEach((f, i) => this.tone(f, 2.6 - i * 0.4, { vol: 0.1 / (i + 1), attack: 0.01 }));
  },
  clang() {
    [1250, 1873, 2631, 3412].forEach((f, i) => this.tone(f, 0.5 - i * 0.08, { type: 'triangle', vol: 0.07 }));
    this.noise(0.1, { filter: 'highpass', f0: 3000, vol: 0.25 });
  },
  hurt() { this.tone(220, 0.35, { type: 'sawtooth', to: 55, vol: 0.28 }); this.noise(0.35, { filter: 'lowpass', f0: 1500, f1: 100, vol: 0.4 }); },
  drawStart() { this.noise(0.4, { filter: 'lowpass', f0: 200, f1: 1800, vol: 0.14, attack: 0.08 }); },
  dash() { this.noise(0.22, { f0: 900, f1: 4500, q: 0.8, vol: 0.28, attack: 0.01 }); },
  dodge() { this.noise(0.14, { f0: 600, f1: 2500, q: 0.8, vol: 0.16 }); },
  arrow() { if (!this.throttle('arrow', 40)) return; this.tone(900, 0.07, { type: 'triangle', to: 420, vol: 0.09 }); this.noise(0.06, { filter: 'highpass', f0: 4000, vol: 0.08 }); },
  shoot() { if (!this.throttle('shoot', 50)) return; this.tone(520, 0.12, { to: 280, vol: 0.07 }); },
  explode() { this.tone(130, 0.7, { to: 30, vol: 0.7 }); this.noise(0.6, { filter: 'lowpass', f0: 3500, f1: 150, vol: 0.55 }); },
  spawn() { if (!this.throttle('spawn', 60)) return; this.noise(0.45, { filter: 'lowpass', f0: 180, f1: 700, vol: 0.09, attack: 0.15 }); },
  warn() { if (!this.throttle('warn', 60)) return; this.tone(1500, 0.06, { vol: 0.04 }); },
  swing() { if (!this.throttle('swing', 40)) return; this.noise(0.12, { f0: 2000, f1: 600, q: 1, vol: 0.12 }); },
  cut() { if (!this.throttle('cut', 30)) return; this.tone(3200, 0.05, { type: 'triangle', vol: 0.04 }); },
  stamp() { this.tone(70, 0.2, { vol: 0.6 }); this.noise(0.12, { filter: 'lowpass', f0: 600, vol: 0.4 }); },
  ui() { this.koto(this.scale[pick([7, 8, 9])], 0.18, 0, this.sfx); },
  hover() { if (!this.throttle('hover', 40)) return; this.tone(2200, 0.03, { vol: 0.02 }); },
  pick() { this.koto(this.scale[7], 0.2, 0, this.sfx); this.koto(this.scale[9], 0.18, 0.08, this.sfx); this.koto(this.scale[12], 0.16, 0.16, this.sfx); },
  gong() { [110, 110 * 2.76, 110 * 5.4].forEach((f, i) => this.tone(f, 3.5 - i, { vol: 0.14 / (i + 1), attack: 0.02 })); this.tone(55, 2, { vol: 0.3 }); },
  heal() { [5, 7, 9, 12].forEach((k, i) => this.koto(this.scale[k], 0.16, i * 0.07, this.sfx)); },
  bossHit() { this.tone(90, 0.4, { to: 40, vol: 0.6 }); this.noise(0.3, { filter: 'lowpass', f0: 2500, f1: 200, vol: 0.4 }); this.clangSoft(); },
  clangSoft() { [880, 1320].forEach(f => this.tone(f, 0.6, { type: 'triangle', vol: 0.04 })); },
  absorb() { this.noise(0.4, { filter: 'lowpass', f0: 400, f1: 120, vol: 0.3 }); this.tone(60, 0.3, { vol: 0.3 }); },
};
