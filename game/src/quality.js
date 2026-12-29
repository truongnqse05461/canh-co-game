// Mức đồ họa và bộ tự động. Không dùng Three.js để test được bằng Node.
// px: tỉ lệ độ phân giải, cap: tỉ lệ điểm ảnh tối đa của màn hình, sh/every: cỡ bóng và số khung mới vẽ lại một lần, lod: [gần, xa], 0 là model gốc
export const LEVELS = [
  {
    name: 'Thấp',
    px: 0.66,
    cap: 1,
    msaa: 0,
    fxaa: false,
    bloom: false,
    sh: 1024,
    every: 2,
    grass: 0.3,
    lod: [2, 3],
  },
  {
    name: 'Vừa',
    px: 1,
    cap: 1,
    msaa: 0,
    fxaa: true,
    bloom: true,
    sh: 2048,
    every: 1,
    grass: 0.6,
    lod: [1, 2],
  },
  {
    name: 'Cao',
    px: 1,
    cap: 1.5,
    msaa: 4,
    fxaa: false,
    bloom: true,
    sh: 3072,
    every: 1,
    grass: 1,
    lod: [1, 2],
  },
];
export const STEPS = [1, 0.85, 0.7, 0.55];
export const pixelRatio = (level, step, dpr) =>
  Math.min(dpr, LEVELS[level].cap) * LEVELS[level].px * STEPS[step];
const WIN = 2;
const LATE = 0.1;
const GOOD = 0.03;
const UP = 20;
const SKIP = 0.25;
// Ngoài cuộc đua: hạ mức. Trong cuộc đua: chỉ đổi nấc độ phân giải.
export class Auto {
  constructor(level = 2) {
    this.level = level;
    this.step = 0;
    this.racing = false;
    this.lock = false;
    this.noUp = false;
    this.hz = 1 / 60;
    this.base = null;
    this.settle(1.5);
  }
  settle(t = 0.6) {
    this.wait = t;
    this.t = this.n = this.late = this.cpu = 0;
    this.good = this.good || 0;
  }
  // Vào chặng mới. Chặng trước phải hạ sâu thì đổi hẳn sang mức thấp hơn, vẽ đủ nét hơn.
  begin() {
    if (!this.racing && this.step >= 2 && this.level > 0) {
      this.level--;
      this.step = 0;
    }
    this.lock = this.noUp = false;
    this.base = null;
    this.good = this.meh = this.trial = 0;
    this.settle(1.5);
  }
  race(on) {
    if (on !== this.racing) {
      this.racing = on;
      this.base = null;
      this.good = 0;
      this.settle();
    }
  }
  // dt: giây từ khung trước, cpu: giây CPU của khung. Trả true khi vừa đổi mức hoặc nấc.
  frame(dt, cpu = 0) {
    if (dt > SKIP) {
      this.settle();
      return false;
    } // chuyển tab, đang tải
    if (dt > 0.002) this.hz = Math.min(this.hz, dt * 1.02);
    if (this.wait > 0) {
      this.wait -= dt;
      return false;
    }
    this.t += dt;
    this.n++;
    this.cpu += cpu;
    if (dt > 0.0217) this.late++;
    if (this.t < WIN) return false;
    const w = { late: this.late / this.n, ms: this.t / this.n, cpu: this.cpu / this.n };
    this.t = this.n = this.late = this.cpu = 0;
    return this.judge(w);
  }
  judge(w) {
    if (this.lock) return false;
    this.meh = w.late > LATE / 2 ? (this.meh || 0) + 1 : 0;
    const bad = w.late > LATE || this.meh >= 3;
    if (bad) this.meh = 0; // trễ nhiều, hoặc trễ vừa kéo dài 6 giây
    // Vừa tăng nấc mà trễ lại: quay về và thôi tăng tới hết chặng
    if (this.trial) {
      this.trial--;
      if (bad) {
        this.trial = 0;
        this.noUp = true;
        this.good = 0;
        return this.set(this.step + 1);
      }
    }
    if (!bad) {
      this.base = null;
      this.good = w.late <= GOOD ? this.good + WIN : 0;
      if (this.good >= UP && !this.noUp && this.step > 0) {
        this.good = 0;
        this.trial = 3;
        return this.set(this.step - 1);
      }
      return false;
    }
    this.good = 0;
    if (!this.racing && this.level > 0) {
      this.level--;
      this.settle(1);
      return true;
    }
    if (!this.base) this.base = { ...w, step: this.step, k: 0 };
    // Nghẽn CPU: CPU đã hết giờ, hoặc hạ hai nấc mà không khá hơn. Trả lại độ nét và dừng.
    else if (w.ms < this.base.ms * 0.92 || w.late < this.base.late * 0.75)
      this.base = { ...w, step: this.step, k: 0 };
    else this.base.k++;
    if (w.cpu > 0.0145 || this.base.k >= 2) {
      this.lock = true;
      const s = this.base.step;
      this.base = null;
      return this.set(s);
    }
    return this.set(Math.min(STEPS.length - 1, this.step + 1));
  }
  set(s) {
    if (s === this.step) return false;
    this.step = s;
    this.settle();
    return true;
  }
}
