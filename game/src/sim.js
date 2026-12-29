// Mô phỏng cuộc đua: gom các phần bay, máy lái, bảo bối. Không phụ thuộc đồ họa. Bước cố định 1/60 giây.
import { decideControls } from './ai.js';
import { flyStep } from './flight.js';
import { giveItem, updatePickups, updateShots, useItem } from './items.js';
import { rng } from './math.js';
import { DT, Racer } from './racer.js';
import { ROSTER } from './roster.js';
import { activeSkill, isHidden, skillOf } from './skills.js';

const DIFFICULTY_PACE = { easy: 0.9, normal: 0.975, hard: 1.03 };

export class Sim {
  constructor(
    track,
    {
      player = 0,
      mode = 'race',
      laps = 3,
      difficulty = 'normal',
      seed = 1,
      autopilot = false,
    } = {},
  ) {
    Object.assign(this, {
      track,
      mode,
      laps,
      time: 0,
      count: 3.6,
      started: false,
      events: [],
      shots: [],
      clouds: [],
      autopilot,
      over: false,
    });
    this.random = rng(seed);
    this.diff = DIFFICULTY_PACE[difficulty];
    const others = ROSTER.map((_, i) => i).filter((i) => i !== player);
    const order = mode === 'time' ? [player] : [...others.slice(0, 5), player, ...others.slice(5)];
    this.racers = order.map((id, slot) => new Racer(ROSTER[id], slot, track, id === player));
    this.player = this.racers.find((racer) => racer.isPlayer);
    this.boxes = track.boxes.map((item) => ({ ...item }));
    this.stars = track.stars.map((item) => ({ ...item }));
  }
  emit(type, details) {
    this.events.push({ type, ...details });
  }
  drain() {
    const events = this.events;
    this.events = [];
    return events;
  }
  step(input) {
    if (!this.started) {
      const before = Math.ceil(this.count);
      this.count -= DT;
      const after = Math.ceil(this.count);
      if (before !== after && after > 0 && after < 4) this.emit('count', { number: after });
      if (this.count <= 0) {
        this.started = true;
        this.emit('go', {});
      }
      return;
    }
    this.time += DT;
    for (const racer of this.racers) {
      const controls =
        racer.isPlayer && !this.autopilot && !racer.finished ? input : decideControls(this, racer);
      flyStep(this, racer, controls);
    }
    this.bump();
    this.pickups();
    updateShots(this);
    const order = [...this.racers].sort(
      (left, right) =>
        (left.finished || 1e9) - (right.finished || 1e9) || right.progress - left.progress,
    );
    order.forEach((racer, i) => {
      if (!racer.finished) racer.rank = i + 1;
    });
    this.order = order;
  }
  give(racer, forced) {
    giveItem(this, racer, forced);
  }
  addBoost(racer, duration, power) {
    racer.boost = Math.max(racer.boost, duration);
    racer.boostPower = Math.max(racer.boost > 0 ? racer.boostPower : 0, power);
  }
  hit(racer, by, kind, strong = true) {
    if (racer.invincibleTime > 0 || racer.barrel > 0 || racer.finished) return false;
    if (racer.shield > 0) {
      racer.shield = 0;
      racer.invincibleTime = 0.6;
      this.emit('pop', { racer });
      return false;
    }
    if (!strong) {
      racer.hp -= 1;
      racer.speed *= 0.95;
      this.emit('ping', { racer });
      if (racer.hp > 0) return true;
    }
    racer.hp = 6;
    racer.spin = 1.0;
    racer.invincibleTime = 2.4;
    racer.boost = 0;
    if (!activeSkill(racer)?.keep) racer.skillTime = 0;
    racer.stars = Math.max(0, racer.stars - 2);
    this.emit('hit', { racer, by, kind });
    if (by && by !== racer) by.skill = Math.min(1, by.skill + 0.15);
    return true;
  }
  target(racer, range = 120) {
    let best = null;
    let bestScore = 1e9;
    const facingX = Math.sin(racer.yaw);
    const facingZ = Math.cos(racer.yaw);
    for (const other of this.racers) {
      if (other === racer || other.finished || isHidden(other)) continue;
      const dx = other.x - racer.x;
      const dz = other.z - racer.z;
      const distance = Math.hypot(dx, dz);
      const alignment = (dx * facingX + dz * facingZ) / (distance || 1);
      if (distance > range || alignment < 0.86) continue;
      const score = distance * (2 - alignment);
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }
    return best;
  }
  useItem(racer) {
    useItem(this, racer);
  }
  // Chiêu có đồng hồ riêng (skillTime), không cộng dồn thời gian với boost của vật phẩm
  useSkill(racer) {
    const skill = skillOf(racer);
    if (racer.skill < 1 || (racer.spin > 0 && !skill.escape)) return;
    racer.skill = racer.skillWait = 0;
    racer.skillTime = skill.duration;
    if (skill.invincible) racer.invincibleTime = Math.max(racer.invincibleTime, skill.duration);
    skill.start?.(this, racer);
    this.emit('skill', { racer });
  }
  fire(racer) {
    if (racer.fireCooldown > 0 || racer.spin > 0) return;
    racer.fireCooldown = 0.13;
    const sin = Math.sin(racer.yaw);
    const cos = Math.cos(racer.yaw);
    const muzzleOffset = (racer.gun = -(racer.gun || 1)) * 1.1;
    this.shots.push({
      kind: 'seed',
      x: racer.x - cos * muzzleOffset + sin * 2,
      y: racer.y,
      z: racer.z + sin * muzzleOffset + cos * 2,
      yaw: racer.yaw,
      pitch: racer.pitch,
      speed: 135,
      t: 0.8,
      by: racer,
      target: this.target(racer, 75),
    });
    this.emit('fire', { racer });
  }

  bump() {
    const racers = this.racers;
    for (let i = 0; i < racers.length; i++)
      for (let j = i + 1; j < racers.length; j++) {
        const first = racers[i];
        const second = racers[j];
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const dz = second.z - first.z;
        const distance = Math.hypot(dx, dy, dz);
        if (
          distance > 2.7 ||
          distance < 1e-4 ||
          activeSkill(first)?.ghost ||
          activeSkill(second)?.ghost
        )
          continue;
        const overlap = (2.7 - distance) / distance;
        const massRatio = first.mass / (first.mass + second.mass);
        first.x -= dx * overlap * (1 - massRatio);
        first.z -= dz * overlap * (1 - massRatio);
        second.x += dx * overlap * massRatio;
        second.z += dz * overlap * massRatio;
        const side = Math.sign(dx * -Math.cos(first.yaw) + dz * Math.sin(first.yaw)) || 1;
        first.knock -= side * 5 * (1 - massRatio);
        second.knock += side * 5 * massRatio;
        if ((first.bumpTime || 0) < this.time) {
          first.bumpTime = this.time + 0.4;
          this.emit('bump', { racer: first, other: second });
        }
      }
  }
  pickups() {
    updatePickups(this);
  }

  dist(from, to) {
    return Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z);
  }
}
