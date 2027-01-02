// Sonido procedural: efectos y música creados con Web Audio API (sin archivos externos).

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfx = null;
    this.music = null;
    this.noiseBuffer = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('patio-en-guerra-muted') === '1'; } catch { /* sin almacenamiento */ }
    this.musicRunning = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.nextNote = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
        this.sfx = this.ctx.createGain();
        this.sfx.gain.value = 0.8;
        this.sfx.connect(this.master);
        this.music = this.ctx.createGain();
        this.music.gain.value = 0.26;
        this.music.connect(this.master);
        const len = Math.floor(this.ctx.sampleRate * 1.2);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      } catch {
        this.ctx = null;
        return false;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    try { localStorage.setItem('patio-en-guerra-muted', this.muted ? '1' : '0'); } catch { /* nada */ }
    if (this.ctx && this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.025);
    }
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, to = null, delay = 0, dest = null, attack = 0.006 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(dest || this.sfx);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  noise(dur, { gain = 0.18, type = 'bandpass', freq = 1200, to = null, q = 0.9, delay = 0, dest = null } = {}) {
    if (!this.ctx || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (to) filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(dest || this.sfx);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  click() {
    if (!this.ctx || this.muted) return;
    this.tone(620, 0.08, { type: 'triangle', gain: 0.14, to: 880 });
    this.noise(0.035, { gain: 0.05, freq: 2400, q: 0.6 });
  }

  dash() {
    if (!this.ctx || this.muted) return;
    this.noise(0.24, { gain: 0.22, type: 'bandpass', freq: 500, to: 2600, q: 0.8 });
    this.tone(240, 0.18, { type: 'sine', gain: 0.1, to: 520 });
  }

  stomp() {
    if (!this.ctx || this.muted) return;
    this.tone(150, 0.17, { type: 'sine', gain: 0.4, to: 48 });
    this.tone(95, 0.11, { type: 'triangle', gain: 0.2, to: 38 });
    this.noise(0.09, { gain: 0.16, type: 'lowpass', freq: 620, to: 180, q: 0.7 });
  }

  squish(combo = 1) {
    if (!this.ctx || this.muted) return;
    const base = 300 + Math.min(combo, 9) * 26;
    this.noise(0.16, { gain: 0.22, type: 'bandpass', freq: 880 + combo * 40, to: 250, q: 1.3, delay: 0.025 });
    this.tone(base, 0.14, { type: 'sawtooth', gain: 0.11, to: base * 0.36, delay: 0.02 });
    this.tone(base * 2.2, 0.07, { type: 'triangle', gain: 0.09, delay: 0.055, to: base * 0.8 });
  }

  golden() {
    if (!this.ctx || this.muted) return;
    [76, 80, 83, 88].forEach((n, i) => this.tone(midi(n), 0.22, { type: 'triangle', gain: 0.17, delay: i * 0.065 }));
    this.tone(midi(100), 0.3, { type: 'sine', gain: 0.08, delay: 0.25 });
  }

  breach() {
    if (!this.ctx || this.muted) return;
    this.tone(210, 0.2, { type: 'sawtooth', gain: 0.17, to: 140 });
    this.tone(170, 0.24, { type: 'square', gain: 0.1, to: 96, delay: 0.15 });
    this.noise(0.3, { gain: 0.12, type: 'lowpass', freq: 700, to: 200, delay: 0.06 });
  }

  win() {
    if (!this.ctx || this.muted) return;
    const seq = [72, 76, 79, 84, 79, 84, 88, 91];
    seq.forEach((n, i) => {
      this.tone(midi(n), 0.32, { type: 'triangle', gain: 0.2, delay: i * 0.115 });
      this.tone(midi(n - 12), 0.25, { type: 'sine', gain: 0.1, delay: i * 0.115 });
    });
    for (let i = 0; i < 6; i++) {
      this.tone(midi(96 + (i % 2) * 4), 0.25, { type: 'sine', gain: 0.06, delay: 0.95 + i * 0.06 });
    }
  }

  lose() {
    if (!this.ctx || this.muted) return;
    const seq = [64, 60, 57, 52, 48];
    seq.forEach((n, i) => {
      this.tone(midi(n), 0.36, { type: 'sawtooth', gain: 0.11, delay: i * 0.16, to: midi(n - 2) });
      this.tone(midi(n - 12), 0.4, { type: 'sine', gain: 0.15, delay: i * 0.16 });
    });
  }

  tick() {
    if (!this.ctx || this.muted) return;
    this.tone(1020, 0.06, { type: 'square', gain: 0.08 });
  }

  // ---------- Música: ritmo latino sencillo en bucle ----------
  startMusic() {
    if (!this.unlock() || this.musicRunning) return;
    this.musicRunning = true;
    this.musicStep = 0;
    this.nextNote = this.ctx.currentTime + 0.08;
    const tick = () => {
      if (!this.musicRunning || !this.ctx) return;
      if (this.ctx.state === 'suspended') { this.nextNote = this.ctx.currentTime + 0.08; return; }
      const stepDur = 60 / 112 / 4;
      while (this.nextNote < this.ctx.currentTime + 0.14) {
        this.scheduleMusicStep(this.musicStep, this.nextNote, stepDur);
        this.musicStep = (this.musicStep + 1) % 128;
        this.nextNote += stepDur;
      }
    };
    this.musicTimer = setInterval(tick, 55);
    tick();
  }

  stopMusic() {
    this.musicRunning = false;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  scheduleMusicStep(step, time, stepDur) {
    if (this.muted || !this.ctx) return;
    const dest = this.music;
    const delay = Math.max(0, time - this.ctx.currentTime);
    const bar = Math.floor(step / 16) % 8;
    const s = step % 16;
    const roots = [36, 36, 43, 43, 44, 44, 43, 43];
    const root = roots[bar];
    const scale = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3, 7, 10, 12, 15];
    // bajo
    if ([0, 3, 6, 8, 11, 14].includes(s)) {
      const oct = s === 6 || s === 14 ? 7 : 0;
      this.musicNote(midi(root + oct), time, stepDur * 1.7, 'triangle', 0.24, dest);
      this.musicNote(midi(root + oct), time, stepDur * 1.5, 'sine', 0.2, dest);
    }
    // marimba / arpegio
    if (s % 2 === 0) {
      const note = root + 24 + scale[(s / 2 + bar * 3) % 16];
      this.musicNote(midi(note), time, stepDur * 1.6, 'sine', 0.115, dest);
      if (s === 4 || s === 12) this.musicNote(midi(note + 12), time + 0.01, stepDur * 1.2, 'triangle', 0.045, dest);
    }
    // shaker
    if (s % 2 === 1) this.musicNoise(0.035, time, 5600, 0.035, 0.6, dest);
    // palmas
    if (s === 4 || s === 12) {
      this.musicNoise(0.075, time, 1700, 0.11, 1.1, dest);
      this.musicNoise(0.05, time + 0.012, 2600, 0.07, 1.2, dest);
    }
    // golpe suave al inicio de compás
    if (s === 0) this.musicNote(92, time, stepDur * 2.2, 'sine', 0.22, dest, 140);
  }

  musicNote(freq, when, dur, type, gain, dest, to = null) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, when + 0.07);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g).connect(dest);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }

  musicNoise(dur, when, freq, gain, q, dest) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(when, Math.random() * 0.4, dur + 0.03);
  }
}
