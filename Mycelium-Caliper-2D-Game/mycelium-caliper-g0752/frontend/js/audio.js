/* Tiny WebAudio sound engine - every sound is synthesised, no audio files needed. */
const Sfx = {
  ctx: null,
  master: null,
  muted: false,
  _ambient: false,

  init() {
    try { this.muted = localStorage.getItem('mycelium_muted') === '1'; } catch (e) { /* ignore */ }
  },

  _ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  },

  toggleMute() {
    this.muted = !this.muted;
    try { localStorage.setItem('mycelium_muted', this.muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  },

  _tone(freq, dur, { type = 'sine', vol = 0.25, slide = 0, delay = 0 } = {}) {
    if (!this._ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },

  _noise(dur, vol = 0.3, delay = 0) {
    if (!this._ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.value = vol;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t0);
  },

  play(name) {
    if (this.muted && name !== 'click') return;
    switch (name) {
      case 'move': this._tone(170, 0.06, { type: 'triangle', vol: 0.16, slide: -40 }); break;
      case 'bump': this._tone(90, 0.09, { type: 'square', vol: 0.12 }); break;
      case 'jaw': this._tone(1000, 0.035, { type: 'square', vol: 0.07 }); break;
      case 'click': this._tone(700, 0.04, { type: 'triangle', vol: 0.1 }); break;
      case 'grip_ok': this._tone(440, 0.09, { vol: 0.2 }); this._tone(560, 0.12, { vol: 0.2, delay: 0.08 }); break;
      case 'grip_exact':
        [660, 880, 1320, 1760].forEach((f, i) => this._tone(f, 0.22, { vol: 0.18, delay: i * 0.07 }));
        break;
      case 'slip': this._tone(260, 0.22, { type: 'sawtooth', vol: 0.14, slide: -150 }); break;
      case 'sorted': this._tone(523, 0.12, { vol: 0.2 }); this._tone(784, 0.2, { vol: 0.2, delay: 0.1 }); break;
      case 'reject': this._tone(120, 0.28, { type: 'square', vol: 0.18, slide: -40 }); break;
      case 'spore': this._noise(0.35, 0.5); this._tone(80, 0.3, { type: 'sine', vol: 0.35, slide: -40 }); break;
      case 'calibrate': this._tone(900, 0.08, { vol: 0.16 }); this._tone(1350, 0.14, { vol: 0.16, delay: 0.07 }); break;
      case 'win':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this._tone(f, 0.3, { vol: 0.2, delay: i * 0.11 }));
        break;
      case 'lose':
        [392, 330, 262, 196].forEach((f, i) => this._tone(f, 0.34, { type: 'triangle', vol: 0.22, delay: i * 0.16 }));
        break;
      default: break;
    }
  },

  /** Quiet cave drone. Needs a user gesture first (browser autoplay policy). */
  ambient() {
    if (this._ambient || !this._ensure()) return;
    this._ambient = true;
    const mk = (f, v) => {
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = f; g.gain.value = v;
      o.connect(g); g.connect(this.master); o.start();
      return g;
    };
    mk(55, 0.05); mk(55.6, 0.05); mk(82.4, 0.025);
    const lfo = this.ctx.createOscillator(); const lg = this.ctx.createGain();
    lfo.frequency.value = 0.12; lg.gain.value = 0.02;
    const pad = mk(110, 0.03);
    lfo.connect(lg); lg.connect(pad.gain); lfo.start();
  },
};
Sfx.init();
