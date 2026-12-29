// Mô phỏng cuộc đua: bay, va chạm, vật phẩm, AI. Không phụ thuộc đồ họa. Bước cố định 1/60 giây.
import { clamp, lerp, rng, wrapAngle } from './track.js';
import { ROSTER, ITEMS } from './roster.js';
import { activeSkill, shouldUseSkill, isHidden, skillOf } from './skills.js';
export const DT = 1 / 60;
// Các đồng hồ đếm ngược của máy bay, mỗi bước trừ một lần
const TIMER_FIELDS = [
  'skillTime',
  'boost',
  'spin',
  'invincibleTime',
  'shield',
  'barrel',
  'slow',
  'fireCooldown',
  'stuck',
];
const DIFFICULTY_PACE = { easy: 0.9, normal: 0.975, hard: 1.03 };

export class Racer {
  constructor(def, slot, track, isPlayer) {
    Object.assign(this, {
      def,
      slot,
      isPlayer,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      velocityYaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      lap: 0,
      stars: 0,
      item: null,
      itemCount: 0,
      skill: 0,
      skillTime: 0,
      skillWait: 0,
      drift: 0,
      drifting: false,
      boost: 0,
      boostPower: 0,
      spin: 0,
      invincibleTime: 0,
      shield: 0,
      barrel: 0,
      barrelDir: 1,
      slow: 0,
      hp: 6,
      fireCooldown: 0,
      heat: 0,
      finished: 0,
      rank: slot + 1,
      lane: 0,
      laneTimer: 0,
      itemTimer: 0,
      input: { steer: 0, pitch: 0 },
      lateralOffset: 0,
      knock: 0,
      stuck: 0,
    });
    const [speedStat, accelerationStat, turnStat, driftStat, weightStat] = def.stats;
    this.maxSpeed = 43.5 + speedStat * 0.75;
    this.acceleration = 0.75 + accelerationStat * 0.13;
    this.turn = 1.22 + turnStat * 0.07;
    this.driftTurn = 1.55 + driftStat * 0.06;
    this.mass = 0.7 + weightStat * 0.15;
    const row = slot >> 1;
    const i = track.sampleCount - 6 - row * 5;
    const start = track.at(i);
    const sideOffset = (slot % 2 ? 1 : -1) * (3.5 + (row % 2) * 3);
    this.x = start.x + start.rightX * sideOffset;
    this.z = start.z + start.rightZ * sideOffset;
    this.y = track.surface(this.x, this.z) + 5;
    this.yaw = this.velocityYaw = start.yaw;
    this.idx = i;
    this.lap = -1;
    this.progress = -(track.sampleCount - i) * track.spacing;
  }
}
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
        racer.isPlayer && !this.autopilot && !racer.finished ? input : this.ai(racer);
      this.fly(racer, controls);
    }
    this.bump();
    this.pickups();
    this.stepShots();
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
    if (racer.item) return;
    const progress = racer.rank / this.racers.length;
    const x = this.random();
    racer.item =
      forced ||
      (this.mode === 'time'
        ? 'honey'
        : progress > 0.6
          ? x < 0.4
            ? 'honey'
            : x < 0.7
              ? 'chestnut'
              : x < 0.9
                ? 'wind'
                : 'bubble'
          : x < 0.2
            ? 'honey'
            : x < 0.5
              ? 'chestnut'
              : x < 0.75
                ? 'bubble'
                : 'pollen');
    racer.itemCount = ITEMS[racer.item].count || 1;
    racer.itemTimer = 1.5 + this.random() * 4;
    this.emit('item', { racer });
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
    if (!racer.item || racer.spin > 0) return;
    const progress = racer.item;
    this.emit('use', { racer, item: progress });
    if (progress === 'honey') this.addBoost(racer, 1.9, 17);
    if (progress === 'bubble') racer.shield = 7;
    if (progress === 'chestnut')
      this.shots.push({
        kind: 'nut',
        x: racer.x,
        y: racer.y,
        z: racer.z,
        yaw: racer.yaw,
        pitch: racer.pitch,
        speed: 88,
        t: 2.6,
        by: racer,
        target: this.target(racer),
      });
    if (progress === 'pollen')
      this.clouds.push({
        x: racer.x - Math.sin(racer.yaw) * 6,
        y: racer.y,
        z: racer.z - Math.cos(racer.yaw) * 6,
        t: 9,
        armTime: 0.7,
        by: racer,
      });
    if (progress === 'wind') {
      const t = this.order?.find(
        (other) =>
          other !== racer && !other.finished && !isHidden(other) && other.progress > racer.progress,
      );
      if (t)
        this.shots.push({
          kind: 'wind',
          x: racer.x,
          y: racer.y + 2,
          z: racer.z,
          yaw: racer.yaw,
          pitch: 0,
          speed: 105,
          t: 9,
          by: racer,
          target: t,
          homing: true,
          idx: racer.idx,
        });
      else this.addBoost(racer, 1, 10);
    }
    if (--racer.itemCount <= 0) racer.item = null;
    racer.itemTimer = 0.7;
  }
  // Chiêu có đồng hồ riêng (sk), không cộng dồn thời gian với boost của vật phẩm
  useSkill(racer) {
    const progress = skillOf(racer);
    if (racer.skill < 1 || (racer.spin > 0 && !progress.escape)) return;
    racer.skill = racer.skillWait = 0;
    racer.skillTime = progress.duration;
    if (progress.invincible)
      racer.invincibleTime = Math.max(racer.invincibleTime, progress.duration);
    progress.start?.(this, racer);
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
  fly(racer, controls) {
    const track = this.track;
    const dt = DT;
    racer.input = controls;
    for (const field of TIMER_FIELDS)
      if (racer[field] > 0) racer[field] = Math.max(0, racer[field] - dt);
    if (controls.fire) this.fire(racer);
    if (controls.item) this.useItem(racer);
    if (controls.skill) this.useSkill(racer);
    if (controls.roll && racer.barrel <= 0 && racer.spin <= 0 && !racer.rollLock) {
      racer.barrel = 0.62;
      racer.barrelDir = controls.steer < 0 ? -1 : 1;
      racer.rollLock = 1.3;
      this.emit('roll', { racer });
    }
    racer.rollLock = Math.max(0, (racer.rollLock || 0) - dt);
    const control = racer.spin > 0 ? 0.15 : 1;
    const skill = activeSkill(racer);
    let steer = clamp(controls.steer, -1, 1) * control * (skill?.steer || 1);
    skill?.tick?.(this, racer);
    const wantDrift = controls.drift && Math.abs(steer) > 0.25 && racer.spin <= 0;
    if (wantDrift) {
      racer.drifting = true;
      const before = racer.drift;
      racer.drift = Math.min(1, racer.drift + dt * 0.75);
      if (before < 0.45 && racer.drift >= 0.45) this.emit('charge', { racer });
    } else if (racer.drifting) {
      racer.drifting = false;
      if (racer.drift > 0.45) {
        this.addBoost(racer, 0.5 + racer.drift * 0.8, 9 + racer.drift * 5);
        this.emit('driftboost', { racer });
      }
      racer.drift = 0;
    }
    racer.steer = lerp(racer.steer || 0, steer, 1 - Math.exp(-9 * dt)); // cần lái có quán tính nhẹ
    racer.yaw -= racer.steer * (racer.drifting ? racer.driftTurn : racer.turn) * dt;
    racer.velocityYaw +=
      wrapAngle(racer.yaw - racer.velocityYaw) * (1 - Math.exp(-(racer.drifting ? 3.2 : 9) * dt));
    racer.pitch = lerp(
      racer.pitch,
      clamp(controls.pitch, -1, 1) * 0.52 * control,
      1 - Math.exp(-5 * dt),
    );
    let targetSpeed =
      racer.maxSpeed *
      (1 + 0.008 * Math.min(10, racer.stars)) *
      (racer.isPlayer && !this.autopilot ? 1 : racer.pace || 1);
    const push = Math.max(racer.boost > 0 ? racer.boostPower : 0, skill ? skill.power : 0);
    targetSpeed += push;
    if (racer.slow > 0) targetSpeed *= 0.62;
    if (racer.spin > 0) targetSpeed *= 0.35;
    if (racer.drifting) targetSpeed *= 0.965;
    if (controls.brake) targetSpeed *= 0.55;
    if (racer.finished) targetSpeed *= 0.7;
    racer.speed = lerp(
      racer.speed,
      targetSpeed,
      1 - Math.exp(-(targetSpeed < racer.speed ? 2.2 : push > 0 ? 3.6 : racer.acceleration) * dt),
    );
    const cosPitch = Math.cos(racer.pitch);
    racer.x += Math.sin(racer.velocityYaw) * cosPitch * racer.speed * dt;
    racer.z += Math.cos(racer.velocityYaw) * cosPitch * racer.speed * dt;
    racer.y += Math.sin(racer.pitch) * racer.speed * dt;
    if (racer.barrel > 0) {
      const progress = racer.barrelDir * 15 * dt;
      racer.x -= Math.cos(racer.yaw) * progress;
      racer.z += Math.sin(racer.yaw) * progress;
    }
    if (Math.abs(racer.knock) > 0.05) {
      racer.x -= Math.cos(racer.yaw) * racer.knock * dt;
      racer.z += Math.sin(racer.yaw) * racer.knock * dt;
      racer.knock *= Math.exp(-5 * dt);
    }
    // Hành lang bay: ép mềm về đường đua, không có tường cứng
    const oldIndex = racer.idx;
    racer.idx = track.nearest(racer.x, racer.z, racer.idx);
    const sample = track.samples[racer.idx];
    racer.lateralOffset =
      (racer.x - sample.x) * sample.rightX + (racer.z - sample.z) * sample.rightZ;
    const over = Math.abs(racer.lateralOffset) - sample.halfWidth;
    racer.off = over > 0;
    if (over > 0) {
      const side = Math.sign(racer.lateralOffset);
      const progress = sample.tunnel > 0.3 ? 1 : 1 - Math.exp(-4.5 * dt);
      racer.x -= sample.rightX * side * over * progress;
      racer.z -= sample.rightZ * side * over * progress;
      racer.yaw += wrapAngle(sample.yaw - racer.yaw) * (1 - Math.exp(-2.6 * dt));
      if (sample.tunnel < 0.3) racer.speed *= 1 - 0.25 * dt;
    }
    const groundY = track.surface(racer.x, racer.z);
    const minY = groundY + 1.7;
    const maxY = groundY + lerp(17, 9.4, sample.tunnel);
    if (racer.y < minY) {
      racer.y = minY;
      if (racer.pitch < 0) racer.pitch *= 0.8;
      racer.skim = 1;
    } else racer.skim = Math.max(0, 1 - (racer.y - minY) / 1.5);
    if (racer.y > maxY) {
      racer.y = lerp(racer.y, maxY, 0.2);
      if (racer.pitch > 0) racer.pitch *= 0.85;
    }
    for (const collider of track.colliders) {
      const dx = racer.x - collider.x;
      const dz = racer.z - collider.z;
      const reach = collider.r + 0.9;
      if (
        dx > reach ||
        dx < -reach ||
        dz > reach ||
        dz < -reach ||
        racer.y > collider.y1 ||
        racer.y < collider.y0
      )
        continue;
      const distance = Math.hypot(dx, dz);
      if (distance < reach) {
        const normalX = dx / (distance || 1);
        const normalZ = dz / (distance || 1);
        racer.x = collider.x + normalX * reach;
        racer.z = collider.z + normalZ * reach;
        const into = -(
          Math.sin(racer.velocityYaw) * normalX +
          Math.cos(racer.velocityYaw) * normalZ
        );
        if (into > 0.2 && racer.stuck <= 0) {
          racer.speed *= 1 - 0.5 * into;
          racer.stuck = 0.35;
          this.emit('bonk', { racer });
        }
        const side = Math.sign(Math.cos(racer.yaw) * normalX - Math.sin(racer.yaw) * normalZ) || 1;
        racer.yaw += side * 1.8 * dt;
        racer.velocityYaw = racer.yaw;
      }
    }
    const indexDelta = racer.idx - oldIndex;
    if (indexDelta < -track.sampleCount / 2) {
      racer.lap++;
      if (racer.lap > 0 && !racer.finished) {
        if (racer.lap >= this.laps) {
          racer.finished = this.time;
          this.emit('finish', { racer });
        } else this.emit('lap', { racer });
      }
    } else if (indexDelta > track.sampleCount / 2) racer.lap--;
    racer.progress = (racer.lap + racer.idx / track.sampleCount) * track.length;
    racer.skill = Math.min(1, racer.skill + dt * (racer.drifting ? 0.06 : 0.016));
    racer.roll = lerp(
      racer.roll,
      racer.steer * (racer.drifting ? 1.25 : 0.8),
      1 - Math.exp(-7 * dt),
    );
  }
  ai(racer) {
    const track = this.track;
    const random = this.random;
    const look = 15 + racer.speed * 0.34;
    const i = Math.round(racer.idx + look / track.spacing);
    const ahead = track.at(i);
    racer.laneTimer -= DT;
    if (racer.laneTimer <= 0) {
      racer.laneTimer = 1.5 + random() * 2.5;
      racer.lane = (random() - 0.5) * 1.3;
      racer.cruiseHeight = 3.5 + random() * 4.5;
    }
    let lane = racer.lane * ahead.halfWidth * 0.75;
    for (const collider of track.colliders) {
      const dx = collider.x - ahead.x;
      const dz = collider.z - ahead.z;
      if (dx * dx + dz * dz > 900) continue;
      const colliderOffset = dx * ahead.rightX + dz * ahead.rightZ;
      if (Math.abs(colliderOffset - lane) < collider.r + 2.6)
        lane = colliderOffset + Math.sign(lane - colliderOffset || 1) * (collider.r + 2.8);
    }
    lane = clamp(lane, -ahead.halfWidth + 1.2, ahead.halfWidth - 1.2);
    const targetX = ahead.x + ahead.rightX * lane;
    const targetZ = ahead.z + ahead.rightZ * lane;
    const error = wrapAngle(Math.atan2(targetX - racer.x, targetZ - racer.z) - racer.yaw);
    const steer = clamp(-error * 3, -1, 1);
    const targetY =
      track.surface(racer.x + Math.sin(racer.yaw) * 12, racer.z + Math.cos(racer.yaw) * 12) +
      lerp(racer.cruiseHeight || 5, 5, ahead.tunnel);
    const leader = this.player;
    // Cân bằng cuộc đua: AI dẫn quá xa thì chậm lại, tụt xa thì nhanh lên
    const gap = racer === leader ? 0 : leader.progress - racer.progress;
    racer.pace =
      (racer === leader ? 1 : this.diff) * (1 + clamp(gap / 900, -0.07, 0.1)) +
      (racer.slot % 4) * 0.004;
    const decision = {
      steer,
      pitch: clamp((targetY - racer.y) * 0.22, -1, 1),
      drift: Math.abs(error) > (racer.drifting ? 0.1 : 0.2),
    };
    if (racer.finished) return decision;
    if (racer.item) {
      racer.itemTimer -= DT;
      if (racer.itemTimer <= 0 && !(racer.item === 'chestnut' && !this.target(racer, 90)))
        decision.item = true;
    }
    if (racer.skill >= 1 && shouldUseSkill(this, racer, error)) decision.skill = true;
    if (random() < 0.006 && this.target(racer, 45)) racer.burst = 0.5;
    if (racer.burst > 0) {
      racer.burst -= DT;
      decision.fire = random() < 0.6;
    }
    return decision;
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
    for (const box of this.boxes) {
      if (box.t > 0) {
        box.t -= DT;
        continue;
      }
      for (const racer of this.racers)
        if ((racer.x - box.x) ** 2 + (racer.z - box.z) ** 2 + (racer.y - box.y) ** 2 * 0.5 < 9) {
          box.t = 4;
          this.emit('box', { racer, pickup: box });
          this.give(racer);
          break;
        }
    }
    for (const star of this.stars) {
      if (star.t > 0) {
        star.t -= DT;
        continue;
      }
      for (const racer of this.racers)
        if ((racer.x - star.x) ** 2 + (racer.z - star.z) ** 2 + (racer.y - star.y) ** 2 * 0.6 < 7) {
          star.t = 8;
          racer.stars = Math.min(10, racer.stars + 1);
          racer.skill = Math.min(1, racer.skill + 0.035);
          this.emit('star', { racer, pickup: star });
          break;
        }
    }
    this.track.rings.forEach((ring, progress) => {
      for (const racer of this.racers) {
        const dx = racer.x - ring.x;
        const dz = racer.z - ring.z;
        const forwardDistance = dx * Math.sin(ring.yaw) + dz * Math.cos(ring.yaw);
        const sideDistance = -dx * Math.cos(ring.yaw) + dz * Math.sin(ring.yaw);
        if (
          Math.abs(forwardDistance) < 1.3 &&
          Math.hypot(sideDistance, racer.y - ring.y) < ring.r &&
          !(racer.ringTime > this.time)
        ) {
          racer.ringTime = this.time + 1;
          this.addBoost(racer, 1.1, 14);
          this.emit('ring', { racer, index: progress });
        }
      }
    });
    this.clouds = this.clouds.filter((cloud) => {
      cloud.t -= DT;
      cloud.armTime -= DT;
      for (const racer of this.racers)
        if (
          !(racer === cloud.by && cloud.armTime > 0) &&
          (racer.x - cloud.x) ** 2 + (racer.z - cloud.z) ** 2 + (racer.y - cloud.y) ** 2 <
            (cloud.kind === 'fire' ? 9 : 22)
        ) {
          if (racer.invincibleTime <= 0) {
            if (racer.shield > 0) {
              racer.shield = 0;
              this.emit('pop', { racer });
            } else if (cloud.kind === 'fire') {
              racer.slow = Math.max(racer.slow, 1);
              this.emit('burn', { racer, by: cloud.by });
            } else {
              racer.slow = 1.6;
              this.emit('sneeze', { racer, by: cloud.by });
            }
          }
          return false;
        }
      return cloud.t > 0;
    });
  }
  stepShots() {
    this.shots = this.shots.filter((shot) => {
      shot.t -= DT;
      if (shot.t <= 0) return false;
      const t = shot.target;
      if (t) {
        let aimX = t.x;
        let aimZ = t.z;
        let aimY = t.y;
        if (shot.homing && this.dist(shot, t) > 40) {
          shot.idx = this.track.nearest(shot.x, shot.z, shot.idx);
          const ahead = this.track.at(shot.idx + 14);
          aimX = ahead.x;
          aimZ = ahead.z;
          aimY = this.track.surface(ahead.x, ahead.z) + 6;
        }
        const progress = shot.kind === 'seed' ? 1.6 : 5;
        const dx = aimX - shot.x;
        const dz = aimZ - shot.z;
        shot.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - shot.yaw), -progress * DT, progress * DT);
        shot.pitch = lerp(shot.pitch, Math.atan2(aimY - shot.y, Math.hypot(dx, dz)), 0.12);
      }
      const cosPitch = Math.cos(shot.pitch);
      shot.x += Math.sin(shot.yaw) * cosPitch * shot.speed * DT;
      shot.z += Math.cos(shot.yaw) * cosPitch * shot.speed * DT;
      shot.y += Math.sin(shot.pitch) * shot.speed * DT;
      if (shot.y < this.track.surface(shot.x, shot.z)) {
        if (shot.homing) shot.y = this.track.surface(shot.x, shot.z) + 1;
        else {
          this.emit('dirt', { shot });
          return false;
        }
      }
      for (const racer of this.racers)
        if (racer !== shot.by && this.dist(shot, racer) < (shot.kind === 'seed' ? 2.2 : 2.9)) {
          this.hit(racer, shot.by, shot.kind, shot.kind !== 'seed');
          this.emit('boom', { shot });
          return false;
        }
      return true;
    });
  }
  dist(from, to) {
    return Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z);
  }
}
