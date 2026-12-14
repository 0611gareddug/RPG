// 코드로 합성하는 효과음 + 잔잔한 앰비언트 배경 음악 (외부 파일 없음)
class Audio {
  constructor() { this.ctx = null; this.music = 0.5; this.sfxVol = 0.7; this.last = {}; this.mode = null; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = (this.ctx = new C());
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.sfxVol; this.sfxBus.connect(comp);
    this.musBus = ctx.createGain(); this.musBus.gain.value = this.music * 0.5; this.musBus.connect(comp);
    // 리버브 (간단한 피드백 딜레이 2개)
    this.verb = ctx.createGain(); this.verb.gain.value = 0.35;
    for (const [t, fb] of [[0.23, 0.45], [0.37, 0.4]]) { const d = ctx.createDelay(1); d.delayTime.value = t; const g = ctx.createGain(); g.gain.value = fb; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; this.verb.connect(d); d.connect(lp); lp.connect(g); g.connect(d); lp.connect(comp); }
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    if (this.mode) this.playMusic(this.mode, true);
  }
  setVol(music, sfx) { this.music = music; this.sfxVol = sfx; if (this.ctx) { this.musBus.gain.value = music * 0.5; this.sfxBus.gain.value = sfx; } }

  tone(f, dur, type = 'square', vol = 0.2, slide = 0, delay = 0, verb = 0.2) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxBus); if (verb) { const v = c.createGain(); v.gain.value = verb; g.connect(v); v.connect(this.verb); }
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.2, f = 2000, q = 1, type = 'bandpass', slide = 1, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const bf = c.createBiquadFilter(); bf.type = type; bf.frequency.setValueAtTime(f, t); bf.Q.value = q;
    if (slide !== 1) bf.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bf); bf.connect(g); g.connect(this.sfxBus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  sfx(name) {
    if (!this.ctx || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    if (this.last[name] && now - this.last[name] < 0.045) return; // 같은 소리 겹침 방지
    this.last[name] = now;
    const r = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case 'hit': this.noise(0.08, 0.35, r(1800, 2600), 0.8); this.tone(r(140, 180), 0.07, 'square', 0.12, 0.5); break;
      case 'crit': this.noise(0.12, 0.45, 3200, 0.7); this.tone(880, 0.12, 'square', 0.12, 0.5); this.tone(220, 0.15, 'sawtooth', 0.15, 0.4); break;
      case 'kill': this.noise(0.25, 0.4, 900, 0.6, 'lowpass', 0.3); this.tone(r(300, 360), 0.18, 'square', 0.12, 0.3); break;
      case 'slash': this.noise(0.09, 0.25, r(3500, 4500), 1.5, 'bandpass', 0.4); break;
      case 'slashBig': this.noise(0.16, 0.35, 3000, 1.2, 'bandpass', 0.3); this.tone(200, 0.12, 'sawtooth', 0.1, 0.5); break;
      case 'eslash': this.noise(0.14, 0.25, 1500, 1, 'bandpass', 0.4); break;
      case 'bolt': this.tone(r(600, 700), 0.12, 'sine', 0.12, 2.2); this.tone(1200, 0.06, 'square', 0.04, 1.5); break;
      case 'bow': this.tone(180, 0.08, 'triangle', 0.2, 2.5); this.noise(0.1, 0.2, 5000, 2); break;
      case 'cast': this.tone(r(500, 560), 0.18, 'triangle', 0.12, 1.6); this.tone(r(750, 840), 0.18, 'sine', 0.08, 1.6, 0.04); break;
      case 'curse': this.tone(300, 0.4, 'sawtooth', 0.08, 0.5); break;
      case 'spike': this.noise(0.15, 0.3, 700, 1, 'lowpass', 0.4); this.tone(90, 0.12, 'square', 0.15, 0.5); break;
      case 'boom': this.noise(0.55, 0.6, 600, 0.5, 'lowpass', 0.15); this.tone(70, 0.4, 'sine', 0.4, 0.4); break;
      case 'pop': this.noise(0.15, 0.3, 1200, 0.8, 'lowpass', 0.3); break;
      case 'spear': this.tone(1400, 0.12, 'sine', 0.08, 0.4); this.noise(0.08, 0.15, 3000, 2); break;
      case 'exec': this.tone(1600, 0.3, 'sine', 0.15, 0.25); this.noise(0.3, 0.35, 2500, 0.6, 'bandpass', 0.2); break;
      case 'root': this.tone(120, 0.4, 'triangle', 0.18, 0.7); this.noise(0.3, 0.15, 500, 1); break;
      case 'lim': this.tone(800, 0.8, 'sine', 0.12, 0.25); this.tone(400, 0.8, 'sine', 0.1, 0.25); break;
      case 'charge': this.tone(200, 0.8, 'sawtooth', 0.06, 4); break;
      case 'wave': this.noise(0.5, 0.45, 1500, 0.4, 'bandpass', 0.2); this.tone(110, 0.5, 'sawtooth', 0.2, 0.3); break;
      case 'equation': for (let i = 0; i < 6; i++) this.tone(400 + i * 100, 0.1, 'square', 0.05, 1, i * 0.1); break;
      case 'holy': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.6, 'sine', 0.08, 1, i * 0.06, 0.5)); break;
      case 'ult': this.tone(110, 0.6, 'sawtooth', 0.2, 2); this.noise(0.6, 0.3, 800, 0.5, 'bandpass', 4); break;
      case 'dash': this.noise(0.14, 0.2, 1200, 0.8, 'bandpass', 2.5); break;
      case 'hurt': this.tone(160, 0.18, 'square', 0.22, 0.4); this.noise(0.15, 0.3, 900, 0.8); break;
      case 'down': this.tone(300, 0.9, 'triangle', 0.2, 0.2); break;
      case 'split': this.tone(900, 0.06, 'square', 0.06, 0.7); break;
      case 'beam': this.tone(220, 0.35, 'sawtooth', 0.18, 1.2); this.noise(0.35, 0.25, 2000, 0.5); break;
      case 'eshoot': this.tone(r(380, 420), 0.07, 'square', 0.05, 0.6); break;
      case 'boss': this.tone(55, 1.4, 'sawtooth', 0.25, 0.7); this.tone(82, 1.4, 'sawtooth', 0.15, 0.7); this.noise(1.2, 0.2, 300, 0.5, 'lowpass'); break;
      case 'roar': this.tone(70, 0.9, 'sawtooth', 0.3, 0.6); this.noise(0.8, 0.35, 500, 0.5, 'lowpass', 0.5); break;
      case 'bossDead': this.noise(1.6, 0.6, 400, 0.4, 'lowpass', 0.1); [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, 0.9, 'triangle', 0.1, 1, 0.4 + i * 0.12, 0.6)); break;
      case 'sym': this.tone(660, 0.15, 'square', 0.08, 1); this.tone(990, 0.15, 'square', 0.06, 1, 0.08); break;
      case 'dig': this.noise(0.2, 0.2, 400, 0.8, 'lowpass'); break;
      case 'howl': this.tone(240, 0.6, 'sawtooth', 0.08, 1.6); break;
      case 'freeze': this.tone(1800, 0.25, 'sine', 0.06, 0.6); this.noise(0.2, 0.12, 6000, 2); break;
      case 'coin': this.tone(r(1300, 1500), 0.07, 'square', 0.05, 1.3); break;
      case 'shard': this.tone(1046, 0.15, 'sine', 0.1, 1); this.tone(1568, 0.2, 'sine', 0.08, 1, 0.06); break;
      case 'pickup': this.tone(660, 0.1, 'square', 0.08, 1); this.tone(990, 0.12, 'square', 0.08, 1, 0.07); break;
      case 'potion': this.tone(400, 0.25, 'sine', 0.12, 2); break;
      case 'heal': [392, 523, 659].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.08, 1, i * 0.05)); break;
      case 'portal': this.tone(300, 0.9, 'sine', 0.1, 3); this.tone(450, 0.9, 'sine', 0.06, 3, 0.1); break;
      case 'clear': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, 'square', 0.06, 1, i * 0.09)); break;
      case 'anvil': this.tone(1200, 0.4, 'triangle', 0.15, 0.98); this.noise(0.12, 0.4, 4000, 1); break;
      case 'spore': this.noise(0.5, 0.15, 800, 0.5, 'lowpass'); break;
      case 'ui': this.tone(700, 0.05, 'square', 0.05, 1); break;
      case 'uiOk': this.tone(700, 0.06, 'square', 0.06, 1); this.tone(1050, 0.08, 'square', 0.06, 1, 0.05); break;
      case 'nomana': this.tone(200, 0.1, 'square', 0.06, 0.8); break;
      case 'text': this.tone(r(500, 560), 0.025, 'square', 0.025, 1, 0, 0); break;
    }
  }

  // ---------- 배경 음악 (절차적 앰비언트) ----------
  playMusic(mode, force) {
    if (this.mode === mode && !force) return;
    this.mode = mode;
    if (!this.ctx) return;
    clearTimeout(this.mTimer);
    if (this.mNodes) for (const n of this.mNodes) { try { n.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.8); n.o.stop(this.ctx.currentTime + 3); } catch (e) {} }
    this.mNodes = [];
    this.step = 0;
    const scales = {
      hub: [0, 4, 7, 11, 14], 1: [0, 2, 3, 7, 10], 2: [0, 3, 5, 7, 10], 3: [0, 2, 5, 7, 9], 4: [0, 1, 5, 7, 8], 5: [0, 2, 4, 7, 11], boss: [0, 1, 3, 6, 7], title: [0, 4, 7, 9, 14],
    };
    const roots = { hub: 50, 1: 45, 2: 47, 3: 52, 4: 44, 5: 48, boss: 40, title: 48 };
    this.scale = scales[mode] || scales[1]; this.root = roots[mode] || 45;
    this.isBoss = mode === 'boss';
    // 드론 패드
    const mk = (midi, type, vol, detune) => {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = type; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12); o.detune.value = detune;
      f.type = 'lowpass'; f.frequency.value = this.isBoss ? 900 : 600; f.Q.value = 2;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07 + Math.random() * 0.05; lg.gain.value = 250; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      g.gain.value = 0; g.gain.setTargetAtTime(vol, c.currentTime, 2);
      o.connect(f); f.connect(g); g.connect(this.musBus); const v = c.createGain(); v.gain.value = 0.4; g.connect(v); v.connect(this.verb);
      o.start(); this.mNodes.push({ o, g }, { o: lfo, g: lg });
    };
    mk(this.root - 12, 'sawtooth', 0.05, -6); mk(this.root - 12, 'sawtooth', 0.05, 7); mk(this.root + 7 - 12, 'triangle', 0.06, 0);
    this.tick();
  }
  tick() {
    if (!this.ctx || !this.mode) return;
    const bpm = this.isBoss ? 132 : 72, dt = 60 / bpm / 2;
    const s = this.step++;
    const sc = this.scale, R = this.root;
    const note = (deg, oct) => R + sc[((deg % sc.length) + sc.length) % sc.length] + 12 * (oct + Math.floor(deg / sc.length));
    const fq = (m) => 440 * Math.pow(2, (m - 69) / 12);
    if (this.music > 0) {
      if (this.isBoss) {
        if (s % 2 === 0) this.mTone(fq(note(0, -1)), dt * 0.9, 'sawtooth', 0.11, 400);
        if (s % 8 === 3 || s % 8 === 6) this.mTone(fq(note(s % 16 < 8 ? 2 : 3, -1)), dt * 0.9, 'sawtooth', 0.1, 500);
        if (s % 4 === 0) this.mKick(); if (s % 4 === 2) this.mHat(0.08);
        if (s % 16 === 0) { const d = (Math.random() * 5) | 0; [0, 2, 4].forEach((k, i) => this.mTone(fq(note(d + k, 1)), dt * 3, 'square', 0.025, 1800, i * dt)); }
      } else {
        if (s % 4 === 0 && Math.random() < 0.7) this.mTone(fq(note(((Math.random() * 7) | 0), 1)), dt * 6, 'sine', 0.06, 2000);
        if (s % 16 === 0) this.mTone(fq(note(0, 0)), dt * 14, 'triangle', 0.05, 900);
        if (s % 16 === 8) this.mTone(fq(note(Math.random() < 0.5 ? 4 : 3, 0)), dt * 12, 'triangle', 0.04, 900);
        if (Math.random() < 0.06) this.mTone(fq(note(((Math.random() * 5) | 0) + 5, 1)), dt * 2, 'sine', 0.03, 3000); // 물방울 같은 소리
      }
    }
    this.mTimer = setTimeout(() => this.tick(), dt * 1000);
  }
  mTone(f, dur, type, vol, cut, delay = 0) {
    const c = this.ctx, t = c.currentTime + 0.02 + delay;
    const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = type; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(this.musBus); const v = c.createGain(); v.gain.value = 0.6; g.connect(v); v.connect(this.verb);
    o.start(t); o.stop(t + dur + 0.05);
  }
  mKick() { const c = this.ctx, t = c.currentTime + 0.02, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g); g.connect(this.musBus); o.start(t); o.stop(t + 0.25); }
  mHat(v) { const c = this.ctx, t = c.currentTime + 0.02, s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s.connect(f); f.connect(g); g.connect(this.musBus); s.start(t); s.stop(t + 0.06); }
}
export const audio = new Audio();
