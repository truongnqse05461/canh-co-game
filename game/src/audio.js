// Nhạc và SFX: ưu tiên file sinh bằng AI, thiếu thì tổng hợp tạm bằng WebAudio
import { ASSET_REPORT, manifest } from './assets.js';
export class Audio2 {
  constructor() {
    this.vol = { music: +(localStorage.ccMusic ?? 0.5), sfx: +(localStorage.ccSfx ?? 0.8) };
    this.buf = {};
  }
  async start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const c = (this.ctx = new AudioContext());
    this.comp = c.createDynamicsCompressor();
    this.comp.connect(c.destination);
    this.sfx = c.createGain();
    this.mus = c.createGain();
    this.sfx.connect(this.comp);
    this.mus.connect(this.comp);
    this.apply();
    this.ready = Promise.all(
      (manifest.audio || []).map(async (n) => {
        try {
          this.buf[n] = await c.decodeAudioData(
            await (await fetch(`assets/audio/${n}.ogg`)).arrayBuffer(),
          );
          ASSET_REPORT.ai.push('audio:' + n);
        } catch (e) {
          console.warn('âm thanh lỗi', n);
        }
      }),
    );
    await this.ready;
    if (this.want) this.music(this.want, true);
  }
  apply() {
    if (!this.ctx) return;
    this.sfx.gain.value = this.vol.sfx;
    this.mus.gain.value = this.vol.music;
    localStorage.ccMusic = this.vol.music;
    localStorage.ccSfx = this.vol.sfx;
  }
  music(n, force) {
    if (this.want === n && !force && this.cur) return;
    this.want = n;
    if (!this.ctx) return;
    const b = this.buf[n];
    const t = this.ctx.currentTime;
    if (this.cur) {
      const o = this.cur;
      o.g.gain.setTargetAtTime(0, t, 0.3);
      o.s.stop(t + 1.5);
      this.cur = null;
    }
    if (!b) return;
    const s = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    s.buffer = b;
    s.loop = true;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.8);
    s.connect(g).connect(this.mus);
    s.start();
    this.cur = { s, g };
  }
  play(n, v = 1, rate = 1, pan = 0) {
    if (!this.ctx || v < 0.02) return;
    const c = this.ctx;
    const b = this.buf['sfx_' + n];
    const g = c.createGain();
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p).connect(this.sfx);
    if (b) {
      const s = c.createBufferSource();
      s.buffer = b;
      s.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
      g.gain.value = v;
      s.connect(g);
      s.start();
    } else this.synth(n, v, rate, g);
  }
  synth(n, v, rate, out) {
    const c = this.ctx;
    const t = c.currentTime;
    const D = {
      star: [880, 1760, 0.18, 'triangle'],
      box: [440, 990, 0.25, 'square'],
      fire: [700, 260, 0.07, 'square'],
      boost: [160, 620, 0.6, 'sawtooth'],
      hit: [300, 60, 0.4, 'sawtooth'],
      count: [523, 523, 0.22, 'triangle'],
      go: [1046, 1046, 0.6, 'triangle'],
      click: [600, 800, 0.06, 'triangle'],
      pop: [900, 200, 0.12, 'sine'],
      bonk: [180, 70, 0.16, 'triangle'],
      ring: [660, 1320, 0.35, 'triangle'],
      lap: [784, 1174, 0.5, 'triangle'],
      win: [523, 1046, 1, 'triangle'],
      roll: [250, 500, 0.3, 'sine'],
      skill: [200, 1200, 0.9, 'sawtooth'],
    }[n] || [400, 300, 0.1, 'sine'];
    const o = c.createOscillator();
    o.type = D[3];
    o.frequency.setValueAtTime(D[0] * rate, t);
    o.frequency.exponentialRampToValueAtTime(D[1] * rate, t + D[2]);
    out.gain.setValueAtTime(v * 0.22, t);
    out.gain.exponentialRampToValueAtTime(0.001, t + D[2]);
    o.connect(out);
    o.start();
    o.stop(t + D[2]);
  }
  engine(on, sp = 0, boost = 0) {
    if (!this.ctx) return;
    const c = this.ctx;
    if (!this.eng) {
      const g = c.createGain();
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 700;
      g.gain.value = 0;
      const o = [1, 1.5, 2.01].map((m, i) => {
        const x = c.createOscillator();
        x.type = i ? 'triangle' : 'sawtooth';
        const a = c.createGain();
        a.gain.value = [0.35, 0.3, 0.2][i];
        x.connect(a).connect(f);
        x.start();
        return [x, m];
      });
      f.connect(g).connect(this.sfx);
      this.eng = { g, o, f };
    }
    const e = this.eng;
    const t = c.currentTime;
    e.g.gain.setTargetAtTime(on ? 0.085 + boost * 0.05 : 0, t, 0.1);
    const hz = 62 + sp * 1.25 + boost * 26;
    e.o.forEach(([x, m]) => x.frequency.setTargetAtTime(hz * m, t, 0.08));
    e.f.frequency.setTargetAtTime(500 + sp * 12 + boost * 700, t, 0.1);
  }
}
