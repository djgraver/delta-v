'use strict';
// ---------- synthesized retro audio ----------
const AU = {
  ctx: null, master: null, sfx: null, mus: null, eng: null, engGain: null, engFilt: null,
  vol: { sfx: 0.6, music: 0.35 }, musicOn: true, step: 0, nextT: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const c = this.ctx = new C();
      this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = this.vol.sfx; this.sfx.connect(this.master);
      this.mus = c.createGain(); this.mus.gain.value = this.vol.music; this.mus.connect(this.master);
      // engine: looped noise through a filter
      const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
      const src = c.createBufferSource(); src.buffer = b; src.loop = true;
      this.engFilt = c.createBiquadFilter(); this.engFilt.type = 'lowpass'; this.engFilt.frequency.value = 300;
      this.engGain = c.createGain(); this.engGain.gain.value = 0;
      src.connect(this.engFilt); this.engFilt.connect(this.engGain); this.engGain.connect(this.sfx); src.start();
      this.nextT = c.currentTime + 0.1;
    } catch (e) { this.ctx = null; }
  },
  setVol() { if (!this.ctx) return; this.sfx.gain.value = this.vol.sfx; this.mus.gain.value = this.musicOn ? this.vol.music : 0; },
  engine(level, mode, pulsePhase) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    let g = level * 0.35, f = 300;
    if (mode === 'jet') f = 500 + level * 900;
    if (mode === 'pulse') { f = 220; g *= pulsePhase > 0.6 ? 1.6 : 0.25; }
    if (mode === 'space') { f = 160 + level * 120; g *= 0.7; }
    this.engGain.gain.setTargetAtTime(g, t, 0.03);
    this.engFilt.frequency.setTargetAtTime(f, t, 0.05);
  },
  tone(freq, dur, type, vol, slide, dest) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol, freq) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 1200, t); f.frequency.exponentialRampToValueAtTime(60, t + dur);
    g.gain.setValueAtTime(vol || 0.4, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur);
  },
  play(name) {
    switch (name) {
      case 'laser': this.tone(880, 0.09, 'square', 0.06, 220); break;
      case 'burst': this.tone(500, 0.05, 'sawtooth', 0.05, 180); break;
      case 'rail': this.tone(1800, 0.25, 'sawtooth', 0.08, 90); this.noise(0.15, 0.1, 3000); break;
      case 'elaser': this.tone(600, 0.08, 'square', 0.035, 160); break;
      case 'hit': this.noise(0.08, 0.15, 2500); break;
      case 'shield': this.tone(300, 0.1, 'triangle', 0.08, 600); break;
      case 'boom': this.noise(0.9, 0.5, 900); this.tone(90, 0.6, 'sine', 0.3, 30); break;
      case 'missile': this.noise(0.4, 0.15, 1800); this.tone(200, 0.3, 'sawtooth', 0.05, 600); break;
      case 'click': this.tone(1200, 0.03, 'square', 0.04); break;
      case 'blip': this.tone(660 + Math.random() * 120, 0.025, 'square', 0.02); break;
      case 'dock': [440, 554, 659, 880].forEach((f, i) => setTimeout(() => this.tone(f, 0.15, 'triangle', 0.1), i * 90)); break;
      case 'alert': this.tone(880, 0.15, 'square', 0.08); setTimeout(() => this.tone(660, 0.15, 'square', 0.08), 170); break;
      case 'warp': this.tone(80, 2.0, 'sawtooth', 0.15, 2000); this.noise(2.0, 0.2, 4000); break;
      case 'coin': this.tone(988, 0.06, 'square', 0.06); setTimeout(() => this.tone(1319, 0.12, 'square', 0.06), 60); break;
      case 'crash': this.noise(0.5, 0.5, 600); break;
      case 'stage': this.tone(330, 0.08, 'square', 0.06); setTimeout(() => this.tone(495, 0.1, 'square', 0.06), 80); break;
    }
  },
  // tiny generative chiptune: minor arpeggios + bass
  music(dt, mood) {
    if (!this.ctx || !this.musicOn) return;
    const c = this.ctx;
    const scale = mood === 'combat' ? [0, 1, 3, 5, 7, 8, 10] : [0, 2, 3, 5, 7, 8, 10];
    const prog = mood === 'combat' ? [0, 0, 5, 6] : [0, 5, 3, 4];
    const bpm = mood === 'combat' ? 150 : 84, sl = 60 / bpm / 2;
    while (this.nextT < c.currentTime + 0.2) {
      const s = this.step++, bar = Math.floor(s / 16) % 4, root = 45 + scale[prog[bar] % 7];
      const t = this.nextT;
      const mk = (midi, dur, type, vol) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = type; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + dur + 0.02);
      };
      if (s % 4 === 0) mk(root - 12, sl * 3.5, 'triangle', 0.22);
      const arp = [0, 3, 7, 12, 7, 3, 0, 10][s % 8];
      if (mood === 'combat' || s % 2 === 0) mk(root + 12 + arp, sl * 0.9, 'square', 0.035);
      if (s % 32 === 28 && Math.random() < 0.6) mk(root + 24 + scale[Math.floor(Math.random() * 7)], sl * 4, 'triangle', 0.05);
      this.nextT += sl;
    }
  }
};
