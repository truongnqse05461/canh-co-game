// 8 tuyệt chiêu, mỗi máy bay một mục. Không phụ thuộc đồ họa. Thiết kế: docs/superpowers/specs/2026-12-26-tam-tuyet-chieu-design.md
// t: thời gian (giây), pow: tăng tốc. inv: không trúng đòn. steer: hệ số bẻ lái. ghost: không va chạm máy bay khác.
// hidden: không bị ngắm. keep: trúng đòn không mất chiêu. escape: dùng được khi đang xoay.
// start: chạy một lần lúc bấm. tick: chạy mỗi bước khi chiêu còn. ai(sim, r, straight): máy lái có nên dùng lúc này không.
import { DT } from './sim.js';
import { wrapAngle } from './track.js';
const others = (sim, r, range) =>
  sim.racers.filter((o) => o !== r && !o.finished && sim.dist(o, r) < range);
const ahead = (r, o) => (o.x - r.x) * Math.sin(r.yaw) + (o.z - r.z) * Math.cos(r.yaw);
const shove = (r, o, k) => {
  const s = Math.sign(-(o.x - r.x) * Math.cos(o.yaw) + (o.z - r.z) * Math.sin(o.yaw)) || 1;
  o.knock += s * k;
};
export const HOP = 9;
export const WAVE = 16;
export const SPIKE = 3.6;
export const FIRE_LIFE = 3.5;
export const SKILLS = {
  frog: {
    t: 2.0,
    pow: 23,
    inv: true,
    ghost: true,
    tick(sim, r) {
      r.y += ((HOP * Math.PI) / this.t) * Math.cos(Math.PI * (1 - r.sk / this.t)) * DT;
    },
    ai: (sim, r, straight) => straight || others(sim, r, 25).some((o) => ahead(r, o) > 0),
  },
  fox: {
    t: 2.8,
    pow: 20,
    start(sim, r) {
      r.fireT = 0;
    },
    tick(sim, r) {
      r.fireT -= DT;
      if (r.fireT > 0) return;
      r.fireT = 0.2;
      sim.clouds.push({
        kind: 'fire',
        x: r.x - Math.sin(r.yaw) * 3,
        y: r.y,
        z: r.z - Math.cos(r.yaw) * 3,
        t: FIRE_LIFE,
        arm: FIRE_LIFE,
        by: r,
      });
    },
    ai: (sim, r) => others(sim, r, 40).some((o) => ahead(r, o) < 0),
  },
  cat: { t: 1.6, pow: 24, steer: 0.45, ai: (sim, r, straight, far) => far },
  rabbit: {
    t: 2.0,
    pow: 18,
    escape: true,
    start(sim, r) {
      r.spin = r.slow = 0;
      r.speed = Math.max(r.speed, r.vmax + this.pow);
    },
    ai: (sim, r, straight) => straight || r.spin > 0 || r.slow > 0,
  },
  owl: {
    t: 4.5,
    pow: 9,
    inv: true,
    hidden: true,
    start(sim, r) {
      for (const s of sim.shots)
        if (s.tgt === r) {
          s.tgt = null;
          s.home = false;
          s.t = Math.min(s.t, 1.5);
        }
    },
    ai: (sim, r, straight) => straight || sim.shots.some((s) => s.tgt === r),
  },
  hedgehog: {
    t: 3.0,
    pow: 13,
    inv: true,
    start(sim, r) {
      r.skHit = new Set();
    },
    tick(sim, r) {
      for (const o of others(sim, r, SPIKE)) {
        if (r.skHit.has(o) || o.inv > 0) continue;
        r.skHit.add(o);
        if (sim.hit(o, r, 'spike')) shove(r, o, 22);
      }
    },
    ai: (sim, r) => others(sim, r, 16).length > 0,
  },
  duck: {
    t: 3.2,
    pow: 21,
    start(sim, r) {
      for (const o of others(sim, r, WAVE))
        if (o.inv <= 0) {
          shove(r, o, 26);
          sim.emit('push', { r: o, by: r });
        }
      const keep = (s) => s.by === r || sim.dist(s, r) > WAVE;
      sim.shots = sim.shots.filter(keep);
      sim.clouds = sim.clouds.filter(keep);
    },
    ai: (sim, r) => others(sim, r, WAVE).length > 0,
  },
  panda: { t: 5.5, pow: 9, keep: true, ai: (sim, r, straight, far) => far },
};
export const skillOf = (r) => SKILLS[r.def.id];
export const active = (r) => (r.sk > 0 ? skillOf(r) : null);
export const hidden = (r) => !!active(r)?.hidden;
// Máy lái: đợi đúng lúc, nhưng quá 8 giây thì dùng luôn khi đường thẳng
export function aiSkill(sim, r, err) {
  r.skWait += DT;
  const T = sim.track;
  const straight = Math.abs(err) < 0.1;
  const far = straight && Math.abs(wrapAngle(T.at(r.idx + 60 / T.ds).yaw - r.yaw)) < 0.3;
  return sim.R() < 0.03 && (skillOf(r).ai(sim, r, straight, far) || (r.skWait > 8 && straight));
}
