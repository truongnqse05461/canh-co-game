// Nhạc và SFX: ưu tiên file sinh bằng AI, thiếu thì tổng hợp tạm bằng WebAudio
import { ASSET_REPORT, manifest } from './assets.js';
export class GameAudio {
  constructor() {
    this.volume = { music: +(localStorage.ccMusic ?? 0.5), sfx: +(localStorage.ccSfx ?? 0.8) };
    this.buffers = {};
  }
  async start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.connect(ctx.destination);
    this.sfxGain = ctx.createGain();
    this.musicGain = ctx.createGain();
    this.sfxGain.connect(this.compressor);
    this.musicGain.connect(this.compressor);
    this.apply();
    this.ready = Promise.all(
      (manifest.audio || []).map(async (name) => {
        try {
          this.buffers[name] = await ctx.decodeAudioData(
            await (await fetch(`assets/audio/${name}.ogg`)).arrayBuffer(),
          );
          ASSET_REPORT.ai.push('audio:' + name);
        } catch {
          console.warn('âm thanh lỗi', name);
        }
      }),
    );
    await this.ready;
    if (this.wanted) this.music(this.wanted, true);
  }
  apply() {
    if (!this.ctx) return;
    this.sfxGain.gain.value = this.volume.sfx;
    this.musicGain.gain.value = this.volume.music;
    localStorage.ccMusic = this.volume.music;
    localStorage.ccSfx = this.volume.sfx;
  }
  music(name, force) {
    if (this.wanted === name && !force && this.current) return;
    this.wanted = name;
    if (!this.ctx) return;
    const buffer = this.buffers[name];
    const t = this.ctx.currentTime;
    if (this.current) {
      const old = this.current;
      old.gain.gain.setTargetAtTime(0, t, 0.3);
      old.source.stop(t + 1.5);
      this.current = null;
    }
    if (!buffer) return;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + 0.8);
    source.connect(gain).connect(this.musicGain);
    source.start();
    this.current = { source, gain };
  }
  play(name, volume = 1, rate = 1, pan = 0) {
    if (!this.ctx || volume < 0.02) return;
    const ctx = this.ctx;
    const buffer = this.buffers['sfx_' + name];
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    gain.connect(panner).connect(this.sfxGain);
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
      gain.gain.value = volume;
      source.connect(gain);
      source.start();
    } else this.synth(name, volume, rate, gain);
  }
  synth(name, volume, rate, out) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const tone = {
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
    }[name] || [400, 300, 0.1, 'sine'];
    const oscillator = ctx.createOscillator();
    oscillator.type = tone[3];
    oscillator.frequency.setValueAtTime(tone[0] * rate, t);
    oscillator.frequency.exponentialRampToValueAtTime(tone[1] * rate, t + tone[2]);
    out.gain.setValueAtTime(volume * 0.22, t);
    out.gain.exponentialRampToValueAtTime(0.001, t + tone[2]);
    oscillator.connect(out);
    oscillator.start();
    oscillator.stop(t + tone[2]);
  }
  engine(on, speed = 0, boost = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (!this.engineNodes) {
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      gain.gain.value = 0;
      const oscillators = [1, 1.5, 2.01].map((ratio, i) => {
        const oscillator = ctx.createOscillator();
        oscillator.type = i ? 'triangle' : 'sawtooth';
        const mix = ctx.createGain();
        mix.gain.value = [0.35, 0.3, 0.2][i];
        oscillator.connect(mix).connect(filter);
        oscillator.start();
        return [oscillator, ratio];
      });
      filter.connect(gain).connect(this.sfxGain);
      this.engineNodes = { gain, oscillators, filter };
    }
    const engine = this.engineNodes;
    const t = ctx.currentTime;
    engine.gain.gain.setTargetAtTime(on ? 0.085 + boost * 0.05 : 0, t, 0.1);
    const frequency = 62 + speed * 1.25 + boost * 26;
    engine.oscillators.forEach(([oscillator, ratio]) =>
      oscillator.frequency.setTargetAtTime(frequency * ratio, t, 0.08),
    );
    engine.filter.frequency.setTargetAtTime(500 + speed * 12 + boost * 700, t, 0.1);
  }
}

export const audio = new GameAudio();
