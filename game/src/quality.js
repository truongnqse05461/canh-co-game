// Mức đồ họa và bộ tự động. Không dùng Three.js để test được bằng Node.
// resolutionScale: tỉ lệ độ phân giải. maxPixelRatio: tỉ lệ điểm ảnh tối đa của màn hình.
// shadowSize, shadowInterval: cỡ bóng và số khung mới vẽ lại một lần. lod: [gần, xa], 0 là model gốc.
export const QUALITY_LEVELS = [
  {
    name: 'Thấp',
    resolutionScale: 0.66,
    maxPixelRatio: 1,
    msaa: 0,
    fxaa: false,
    bloom: false,
    shadowSize: 1024,
    shadowInterval: 2,
    grass: 0.3,
    lod: [2, 3],
  },
  {
    name: 'Vừa',
    resolutionScale: 1,
    maxPixelRatio: 1,
    msaa: 0,
    fxaa: true,
    bloom: true,
    shadowSize: 2048,
    shadowInterval: 1,
    grass: 0.6,
    lod: [1, 2],
  },
  {
    name: 'Cao',
    resolutionScale: 1,
    maxPixelRatio: 1.5,
    msaa: 4,
    fxaa: false,
    bloom: true,
    shadowSize: 3072,
    shadowInterval: 1,
    grass: 1,
    lod: [1, 2],
  },
];
export const RESOLUTION_STEPS = [1, 0.85, 0.7, 0.55];
export const pixelRatio = (level, step, dpr) =>
  Math.min(dpr, QUALITY_LEVELS[level].maxPixelRatio) *
  QUALITY_LEVELS[level].resolutionScale *
  RESOLUTION_STEPS[step];
const WINDOW_SECONDS = 2;
const LATE_LIMIT = 0.1;
const GOOD_LIMIT = 0.03;
const RAISE_AFTER_SECONDS = 20;
const MAX_FRAME_SECONDS = 0.25;
// Ngoài cuộc đua: hạ mức. Trong cuộc đua: chỉ đổi nấc độ phân giải.
export class AutoQuality {
  constructor(level = 2) {
    this.level = level;
    this.step = 0;
    this.racing = false;
    this.lock = false;
    this.noRaise = false;
    this.framePeriod = 1 / 60;
    this.baseline = null;
    this.settle(1.5);
  }
  settle(t = 0.6) {
    this.wait = t;
    this.t = this.frames = this.late = this.cpu = 0;
    this.good = this.good || 0;
  }
  // Vào chặng mới. Chặng trước phải hạ sâu thì đổi hẳn sang mức thấp hơn, vẽ đủ nét hơn.
  begin() {
    if (!this.racing && this.step >= 2 && this.level > 0) {
      this.level--;
      this.step = 0;
    }
    this.lock = this.noRaise = false;
    this.baseline = null;
    this.good = this.lateStreak = this.trial = 0;
    this.settle(1.5);
  }
  race(on) {
    if (on !== this.racing) {
      this.racing = on;
      this.baseline = null;
      this.good = 0;
      this.settle();
    }
  }
  // dt: giây từ khung trước, cpu: giây CPU của khung. Trả true khi vừa đổi mức hoặc nấc.
  frame(delta, cpu = 0) {
    if (delta > MAX_FRAME_SECONDS) {
      this.settle();
      return false;
    } // chuyển tab, đang tải
    if (delta > 0.002) this.framePeriod = Math.min(this.framePeriod, delta * 1.02);
    if (this.wait > 0) {
      this.wait -= delta;
      return false;
    }
    this.t += delta;
    this.frames++;
    this.cpu += cpu;
    if (delta > 0.0217) this.late++;
    if (this.t < WINDOW_SECONDS) return false;
    const stats = {
      late: this.late / this.frames,
      ms: this.t / this.frames,
      cpu: this.cpu / this.frames,
    };
    this.t = this.frames = this.late = this.cpu = 0;
    return this.judge(stats);
  }
  judge(stats) {
    if (this.lock) return false;
    this.lateStreak = stats.late > LATE_LIMIT / 2 ? (this.lateStreak || 0) + 1 : 0;
    const bad = stats.late > LATE_LIMIT || this.lateStreak >= 3;
    if (bad) this.lateStreak = 0; // trễ nhiều, hoặc trễ vừa kéo dài 6 giây
    // Vừa tăng nấc mà trễ lại: quay về và thôi tăng tới hết chặng
    if (this.trial) {
      this.trial--;
      if (bad) {
        this.trial = 0;
        this.noRaise = true;
        this.good = 0;
        return this.setStep(this.step + 1);
      }
    }
    if (!bad) {
      this.baseline = null;
      this.good = stats.late <= GOOD_LIMIT ? this.good + WINDOW_SECONDS : 0;
      if (this.good >= RAISE_AFTER_SECONDS && !this.noRaise && this.step > 0) {
        this.good = 0;
        this.trial = 3;
        return this.setStep(this.step - 1);
      }
      return false;
    }
    this.good = 0;
    if (!this.racing && this.level > 0) {
      this.level--;
      this.settle(1);
      return true;
    }
    if (!this.baseline) this.baseline = { ...stats, step: this.step, flatCount: 0 };
    // Nghẽn CPU: CPU đã hết giờ, hoặc hạ hai nấc mà không khá hơn. Trả lại độ nét và dừng.
    else if (stats.ms < this.baseline.ms * 0.92 || stats.late < this.baseline.late * 0.75)
      this.baseline = { ...stats, step: this.step, flatCount: 0 };
    else this.baseline.flatCount++;
    if (stats.cpu > 0.0145 || this.baseline.flatCount >= 2) {
      this.lock = true;
      const baselineStep = this.baseline.step;
      this.baseline = null;
      return this.setStep(baselineStep);
    }
    return this.setStep(Math.min(RESOLUTION_STEPS.length - 1, this.step + 1));
  }
  setStep(step) {
    if (step === this.step) return false;
    this.step = step;
    this.settle();
    return true;
  }
}
