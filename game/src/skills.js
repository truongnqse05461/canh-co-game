// 8 tuyệt chiêu, mỗi máy bay một mục. Không phụ thuộc đồ họa. Thiết kế: docs/superpowers/specs/2026-12-26-eight-skills-design.md
// t: thời gian (giây), pow: tăng tốc. inv: không trúng đòn. steer: hệ số bẻ lái. ghost: không va chạm máy bay khác.
// hidden: không bị ngắm. keep: trúng đòn không mất chiêu. escape: dùng được khi đang xoay.
// start: chạy một lần lúc bấm. tick: chạy mỗi bước khi chiêu còn. ai(sim, r, straight): máy lái có nên dùng lúc này không.
import { wrapAngle } from './math.js';
import { DT } from './racer.js';
const others = (sim, racer, range) =>
  sim.racers.filter(
    (other) => other !== racer && !other.finished && sim.dist(other, racer) < range,
  );
const ahead = (racer, other) =>
  (other.x - racer.x) * Math.sin(racer.yaw) + (other.z - racer.z) * Math.cos(racer.yaw);
const shove = (racer, other, strength) => {
  const side =
    Math.sign(
      -(other.x - racer.x) * Math.cos(other.yaw) + (other.z - racer.z) * Math.sin(other.yaw),
    ) || 1;
  other.knock += side * strength;
};
export const HOP_HEIGHT = 9;
export const WAVE_RADIUS = 16;
export const SPIKE_RADIUS = 3.6;
export const FIRE_LIFE = 3.5;
export const SKILLS = {
  frog: {
    duration: 2.0,
    power: 23,
    invincible: true,
    ghost: true,
    tick(sim, racer) {
      racer.y +=
        ((HOP_HEIGHT * Math.PI) / this.duration) *
        Math.cos(Math.PI * (1 - racer.skillTime / this.duration)) *
        DT;
    },
    ai: (sim, racer, straight) =>
      straight || others(sim, racer, 25).some((other) => ahead(racer, other) > 0),
  },
  fox: {
    duration: 2.8,
    power: 20,
    start(sim, racer) {
      racer.fireTimer = 0;
    },
    tick(sim, racer) {
      racer.fireTimer -= DT;
      if (racer.fireTimer > 0) return;
      racer.fireTimer = 0.2;
      sim.clouds.push({
        kind: 'fire',
        x: racer.x - Math.sin(racer.yaw) * 3,
        y: racer.y,
        z: racer.z - Math.cos(racer.yaw) * 3,
        t: FIRE_LIFE,
        armTime: FIRE_LIFE,
        by: racer,
      });
    },
    ai: (sim, racer) => others(sim, racer, 40).some((other) => ahead(racer, other) < 0),
  },
  cat: {
    duration: 1.6,
    power: 24,
    steer: 0.45,
    ai: (sim, racer, straight, longStraight) => longStraight,
  },
  rabbit: {
    duration: 2.0,
    power: 18,
    escape: true,
    start(sim, racer) {
      racer.spin = racer.slow = 0;
      racer.speed = Math.max(racer.speed, racer.maxSpeed + this.power);
    },
    ai: (sim, racer, straight) => straight || racer.spin > 0 || racer.slow > 0,
  },
  owl: {
    duration: 4.5,
    power: 9,
    invincible: true,
    hidden: true,
    start(sim, racer) {
      for (const shot of sim.shots)
        if (shot.target === racer) {
          shot.target = null;
          shot.homing = false;
          shot.t = Math.min(shot.t, 1.5);
        }
    },
    ai: (sim, racer, straight) => straight || sim.shots.some((shot) => shot.target === racer),
  },
  hedgehog: {
    duration: 3.0,
    power: 13,
    invincible: true,
    start(sim, racer) {
      racer.skillHits = new Set();
    },
    tick(sim, racer) {
      for (const other of others(sim, racer, SPIKE_RADIUS)) {
        if (racer.skillHits.has(other) || other.invincibleTime > 0) continue;
        racer.skillHits.add(other);
        if (sim.hit(other, racer, 'spike')) shove(racer, other, 22);
      }
    },
    ai: (sim, racer) => others(sim, racer, 16).length > 0,
  },
  duck: {
    duration: 3.2,
    power: 21,
    start(sim, racer) {
      for (const other of others(sim, racer, WAVE_RADIUS))
        if (other.invincibleTime <= 0) {
          shove(racer, other, 26);
          sim.emit('push', { racer: other, by: racer });
        }
      const keep = (shot) => shot.by === racer || sim.dist(shot, racer) > WAVE_RADIUS;
      sim.shots = sim.shots.filter(keep);
      sim.clouds = sim.clouds.filter(keep);
    },
    ai: (sim, racer) => others(sim, racer, WAVE_RADIUS).length > 0,
  },
  panda: {
    duration: 5.5,
    power: 9,
    keep: true,
    ai: (sim, racer, straight, longStraight) => longStraight,
  },
};
export const skillOf = (racer) => SKILLS[racer.def.id];
export const activeSkill = (racer) => (racer.skillTime > 0 ? skillOf(racer) : null);
export const isHidden = (racer) => !!activeSkill(racer)?.hidden;
// Máy lái: đợi đúng lúc, nhưng quá 8 giây thì dùng luôn khi đường thẳng
export function shouldUseSkill(sim, racer, error) {
  racer.skillWait += DT;
  const track = sim.track;
  const straight = Math.abs(error) < 0.1;
  const longStraight =
    straight && Math.abs(wrapAngle(track.at(racer.idx + 60 / track.spacing).yaw - racer.yaw)) < 0.3;
  return (
    sim.random() < 0.03 &&
    (skillOf(racer).ai(sim, racer, straight, longStraight) || (racer.skillWait > 8 && straight))
  );
}
