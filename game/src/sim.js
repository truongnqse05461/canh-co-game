// Mô phỏng cuộc đua: bay, va chạm, vật phẩm, AI. Không phụ thuộc đồ họa. Bước cố định 1/60 giây.
import { clamp, lerp, rng, wrapAngle } from './track.js';
import { ROSTER, ITEMS } from './roster.js';
import { active, aiSkill, hidden, skillOf } from './skills.js';
export const DT = 1 / 60;
const DIFF = { easy: 0.9, normal: 0.975, hard: 1.03 };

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
      vyaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      lap: 0,
      stars: 0,
      item: null,
      itemN: 0,
      skill: 0,
      sk: 0,
      skWait: 0,
      drift: 0,
      drifting: false,
      boost: 0,
      boostPow: 0,
      spin: 0,
      inv: 0,
      shield: 0,
      barrel: 0,
      barrelDir: 1,
      slow: 0,
      hp: 6,
      fireCd: 0,
      heat: 0,
      finished: 0,
      rank: slot + 1,
      lane: 0,
      laneT: 0,
      itemT: 0,
      input: { steer: 0, pitch: 0 },
      lat: 0,
      knock: 0,
      stuck: 0,
    });
    const [v, a, h, d, w] = def.stats;
    this.vmax = 43.5 + v * 0.75;
    this.acc = 0.75 + a * 0.13;
    this.turn = 1.22 + h * 0.07;
    this.dturn = 1.55 + d * 0.06;
    this.mass = 0.7 + w * 0.15;
    const row = slot >> 1;
    const i = track.N - 6 - row * 5;
    const p = track.at(i);
    const o = (slot % 2 ? 1 : -1) * (3.5 + (row % 2) * 3);
    this.x = p.x + p.rx * o;
    this.z = p.z + p.rz * o;
    this.y = track.surface(this.x, this.z) + 5;
    this.yaw = this.vyaw = p.yaw;
    this.idx = i;
    this.lap = -1;
    this.progress = -(track.N - i) * track.ds;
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
    this.R = rng(seed);
    this.diff = DIFF[difficulty];
    const others = ROSTER.map((_, i) => i).filter((i) => i !== player);
    const order = mode === 'time' ? [player] : [...others.slice(0, 5), player, ...others.slice(5)];
    this.racers = order.map((id, s) => new Racer(ROSTER[id], s, track, id === player));
    this.player = this.racers.find((r) => r.isPlayer);
    this.boxes = track.boxes.map((b) => ({ ...b }));
    this.stars = track.stars.map((b) => ({ ...b }));
  }
  emit(type, o) {
    this.events.push({ type, ...o });
  }
  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }
  step(input) {
    if (!this.started) {
      const a = Math.ceil(this.count);
      this.count -= DT;
      const b = Math.ceil(this.count);
      if (a !== b && b > 0 && b < 4) this.emit('count', { n: b });
      if (this.count <= 0) {
        this.started = true;
        this.emit('go', {});
      }
      return;
    }
    this.time += DT;
    for (const r of this.racers) {
      const inp = r.isPlayer && !this.autopilot && !r.finished ? input : this.ai(r);
      this.fly(r, inp);
    }
    this.bump();
    this.pickups();
    this.stepShots();
    const order = [...this.racers].sort(
      (a, b) => (a.finished || 1e9) - (b.finished || 1e9) || b.progress - a.progress,
    );
    order.forEach((r, i) => {
      if (!r.finished) r.rank = i + 1;
    });
    this.order = order;
  }
  give(r, forced) {
    if (r.item) return;
    const k = r.rank / this.racers.length;
    const x = this.R();
    r.item =
      forced ||
      (this.mode === 'time'
        ? 'honey'
        : k > 0.6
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
    r.itemN = ITEMS[r.item].count || 1;
    r.itemT = 1.5 + this.R() * 4;
    this.emit('item', { r });
  }
  addBoost(r, t, p) {
    r.boost = Math.max(r.boost, t);
    r.boostPow = Math.max(r.boost > 0 ? r.boostPow : 0, p);
  }
  hit(r, by, kind, strong = true) {
    if (r.inv > 0 || r.barrel > 0 || r.finished) return false;
    if (r.shield > 0) {
      r.shield = 0;
      r.inv = 0.6;
      this.emit('pop', { r });
      return false;
    }
    if (!strong) {
      r.hp -= 1;
      r.speed *= 0.95;
      this.emit('ping', { r });
      if (r.hp > 0) return true;
    }
    r.hp = 6;
    r.spin = 1.0;
    r.inv = 2.4;
    r.boost = 0;
    if (!active(r)?.keep) r.sk = 0;
    r.stars = Math.max(0, r.stars - 2);
    this.emit('hit', { r, by, kind });
    if (by && by !== r) by.skill = Math.min(1, by.skill + 0.15);
    return true;
  }
  target(r, range = 120) {
    let best = null;
    let bs = 1e9;
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    for (const o of this.racers) {
      if (o === r || o.finished || hidden(o)) continue;
      const dx = o.x - r.x;
      const dz = o.z - r.z;
      const d = Math.hypot(dx, dz);
      const c = (dx * fx + dz * fz) / (d || 1);
      if (d > range || c < 0.86) continue;
      const s = d * (2 - c);
      if (s < bs) {
        bs = s;
        best = o;
      }
    }
    return best;
  }
  useItem(r) {
    if (!r.item || r.spin > 0) return;
    const k = r.item;
    this.emit('use', { r, item: k });
    if (k === 'honey') this.addBoost(r, 1.9, 17);
    if (k === 'bubble') r.shield = 7;
    if (k === 'chestnut')
      this.shots.push({
        kind: 'nut',
        x: r.x,
        y: r.y,
        z: r.z,
        yaw: r.yaw,
        pitch: r.pitch,
        v: 88,
        t: 2.6,
        by: r,
        tgt: this.target(r),
      });
    if (k === 'pollen')
      this.clouds.push({
        x: r.x - Math.sin(r.yaw) * 6,
        y: r.y,
        z: r.z - Math.cos(r.yaw) * 6,
        t: 9,
        arm: 0.7,
        by: r,
      });
    if (k === 'wind') {
      const t = this.order?.find(
        (o) => o !== r && !o.finished && !hidden(o) && o.progress > r.progress,
      );
      if (t)
        this.shots.push({
          kind: 'wind',
          x: r.x,
          y: r.y + 2,
          z: r.z,
          yaw: r.yaw,
          pitch: 0,
          v: 105,
          t: 9,
          by: r,
          tgt: t,
          home: true,
          idx: r.idx,
        });
      else this.addBoost(r, 1, 10);
    }
    if (--r.itemN <= 0) r.item = null;
    r.itemT = 0.7;
  }
  // Chiêu có đồng hồ riêng (sk), không cộng dồn thời gian với boost của vật phẩm
  useSkill(r) {
    const k = skillOf(r);
    if (r.skill < 1 || (r.spin > 0 && !k.escape)) return;
    r.skill = r.skWait = 0;
    r.sk = k.t;
    if (k.inv) r.inv = Math.max(r.inv, k.t);
    k.start?.(this, r);
    this.emit('skill', { r });
  }
  fire(r) {
    if (r.fireCd > 0 || r.spin > 0) return;
    r.fireCd = 0.13;
    const s = Math.sin(r.yaw);
    const c = Math.cos(r.yaw);
    const o = (r.gun = -(r.gun || 1)) * 1.1;
    this.shots.push({
      kind: 'seed',
      x: r.x - c * o + s * 2,
      y: r.y,
      z: r.z + s * o + c * 2,
      yaw: r.yaw,
      pitch: r.pitch,
      v: 135,
      t: 0.8,
      by: r,
      tgt: this.target(r, 75),
    });
    this.emit('fire', { r });
  }
  fly(r, inp) {
    const T = this.track;
    const dt = DT;
    r.input = inp;
    for (const k of ['sk', 'boost', 'spin', 'inv', 'shield', 'barrel', 'slow', 'fireCd', 'stuck'])
      if (r[k] > 0) r[k] = Math.max(0, r[k] - dt);
    if (inp.fire) this.fire(r);
    if (inp.item) this.useItem(r);
    if (inp.skill) this.useSkill(r);
    if (inp.roll && r.barrel <= 0 && r.spin <= 0 && !r.rollLock) {
      r.barrel = 0.62;
      r.barrelDir = inp.steer < 0 ? -1 : 1;
      r.rollLock = 1.3;
      this.emit('roll', { r });
    }
    r.rollLock = Math.max(0, (r.rollLock || 0) - dt);
    const ctl = r.spin > 0 ? 0.15 : 1;
    const sk = active(r);
    let steer = clamp(inp.steer, -1, 1) * ctl * (sk?.steer || 1);
    sk?.tick?.(this, r);
    const wantDrift = inp.drift && Math.abs(steer) > 0.25 && r.spin <= 0;
    if (wantDrift) {
      r.drifting = true;
      const b = r.drift;
      r.drift = Math.min(1, r.drift + dt * 0.75);
      if (b < 0.45 && r.drift >= 0.45) this.emit('charge', { r });
    } else if (r.drifting) {
      r.drifting = false;
      if (r.drift > 0.45) {
        this.addBoost(r, 0.5 + r.drift * 0.8, 9 + r.drift * 5);
        this.emit('driftboost', { r });
      }
      r.drift = 0;
    }
    r.steer = lerp(r.steer || 0, steer, 1 - Math.exp(-9 * dt)); // cần lái có quán tính nhẹ
    r.yaw -= r.steer * (r.drifting ? r.dturn : r.turn) * dt;
    r.vyaw += wrapAngle(r.yaw - r.vyaw) * (1 - Math.exp(-(r.drifting ? 3.2 : 9) * dt));
    r.pitch = lerp(r.pitch, clamp(inp.pitch, -1, 1) * 0.52 * ctl, 1 - Math.exp(-5 * dt));
    let vm =
      r.vmax *
      (1 + 0.008 * Math.min(10, r.stars)) *
      (r.isPlayer && !this.autopilot ? 1 : r.pace || 1);
    const push = Math.max(r.boost > 0 ? r.boostPow : 0, sk ? sk.pow : 0);
    vm += push;
    if (r.slow > 0) vm *= 0.62;
    if (r.spin > 0) vm *= 0.35;
    if (r.drifting) vm *= 0.965;
    if (inp.brake) vm *= 0.55;
    if (r.finished) vm *= 0.7;
    r.speed = lerp(r.speed, vm, 1 - Math.exp(-(vm < r.speed ? 2.2 : push > 0 ? 3.6 : r.acc) * dt));
    const cp = Math.cos(r.pitch);
    r.x += Math.sin(r.vyaw) * cp * r.speed * dt;
    r.z += Math.cos(r.vyaw) * cp * r.speed * dt;
    r.y += Math.sin(r.pitch) * r.speed * dt;
    if (r.barrel > 0) {
      const k = r.barrelDir * 15 * dt;
      r.x -= Math.cos(r.yaw) * k;
      r.z += Math.sin(r.yaw) * k;
    }
    if (Math.abs(r.knock) > 0.05) {
      r.x -= Math.cos(r.yaw) * r.knock * dt;
      r.z += Math.sin(r.yaw) * r.knock * dt;
      r.knock *= Math.exp(-5 * dt);
    }
    // Hành lang bay: ép mềm về đường đua, không có tường cứng
    const old = r.idx;
    r.idx = T.nearest(r.x, r.z, r.idx);
    const q = T.s[r.idx];
    r.lat = (r.x - q.x) * q.rx + (r.z - q.z) * q.rz;
    const over = Math.abs(r.lat) - q.hw;
    r.off = over > 0;
    if (over > 0) {
      const s = Math.sign(r.lat);
      const k = q.tun > 0.3 ? 1 : 1 - Math.exp(-4.5 * dt);
      r.x -= q.rx * s * over * k;
      r.z -= q.rz * s * over * k;
      r.yaw += wrapAngle(q.yaw - r.yaw) * (1 - Math.exp(-2.6 * dt));
      if (q.tun < 0.3) r.speed *= 1 - 0.25 * dt;
    }
    const g = T.surface(r.x, r.z);
    const lo = g + 1.7;
    const hi = g + lerp(17, 9.4, q.tun);
    if (r.y < lo) {
      r.y = lo;
      if (r.pitch < 0) r.pitch *= 0.8;
      r.skim = 1;
    } else r.skim = Math.max(0, 1 - (r.y - lo) / 1.5);
    if (r.y > hi) {
      r.y = lerp(r.y, hi, 0.2);
      if (r.pitch > 0) r.pitch *= 0.85;
    }
    for (const c of T.colliders) {
      const dx = r.x - c.x;
      const dz = r.z - c.z;
      const m = c.r + 0.9;
      if (dx > m || dx < -m || dz > m || dz < -m || r.y > c.y1 || r.y < c.y0) continue;
      const d = Math.hypot(dx, dz);
      if (d < m) {
        const nx = dx / (d || 1);
        const nz = dz / (d || 1);
        r.x = c.x + nx * m;
        r.z = c.z + nz * m;
        const into = -(Math.sin(r.vyaw) * nx + Math.cos(r.vyaw) * nz);
        if (into > 0.2 && r.stuck <= 0) {
          r.speed *= 1 - 0.5 * into;
          r.stuck = 0.35;
          this.emit('bonk', { r });
        }
        const side = Math.sign(Math.cos(r.yaw) * nx - Math.sin(r.yaw) * nz) || 1;
        r.yaw += side * 1.8 * dt;
        r.vyaw = r.yaw;
      }
    }
    const dI = r.idx - old;
    if (dI < -T.N / 2) {
      r.lap++;
      if (r.lap > 0 && !r.finished) {
        if (r.lap >= this.laps) {
          r.finished = this.time;
          this.emit('finish', { r });
        } else this.emit('lap', { r });
      }
    } else if (dI > T.N / 2) r.lap--;
    r.progress = (r.lap + r.idx / T.N) * T.length;
    r.skill = Math.min(1, r.skill + dt * (r.drifting ? 0.06 : 0.016));
    r.roll = lerp(r.roll, r.steer * (r.drifting ? 1.25 : 0.8), 1 - Math.exp(-7 * dt));
  }
  ai(r) {
    const T = this.track;
    const R = this.R;
    const look = 15 + r.speed * 0.34;
    const i = Math.round(r.idx + look / T.ds);
    const q = T.at(i);
    r.laneT -= DT;
    if (r.laneT <= 0) {
      r.laneT = 1.5 + R() * 2.5;
      r.lane = (R() - 0.5) * 1.3;
      r.alt = 3.5 + R() * 4.5;
    }
    let lane = r.lane * q.hw * 0.75;
    for (const c of T.colliders) {
      const dx = c.x - q.x;
      const dz = c.z - q.z;
      if (dx * dx + dz * dz > 900) continue;
      const la = dx * q.rx + dz * q.rz;
      if (Math.abs(la - lane) < c.r + 2.6) lane = la + Math.sign(lane - la || 1) * (c.r + 2.8);
    }
    lane = clamp(lane, -q.hw + 1.2, q.hw - 1.2);
    const tx = q.x + q.rx * lane;
    const tz = q.z + q.rz * lane;
    const err = wrapAngle(Math.atan2(tx - r.x, tz - r.z) - r.yaw);
    const steer = clamp(-err * 3, -1, 1);
    const ty =
      T.surface(r.x + Math.sin(r.yaw) * 12, r.z + Math.cos(r.yaw) * 12) +
      lerp(r.alt || 5, 5, q.tun);
    const me = this.player;
    // Cân bằng cuộc đua: AI dẫn quá xa thì chậm lại, tụt xa thì nhanh lên
    const gap = r === me ? 0 : me.progress - r.progress;
    r.pace = (r === me ? 1 : this.diff) * (1 + clamp(gap / 900, -0.07, 0.1)) + (r.slot % 4) * 0.004;
    const out = {
      steer,
      pitch: clamp((ty - r.y) * 0.22, -1, 1),
      drift: Math.abs(err) > (r.drifting ? 0.1 : 0.2),
    };
    if (r.finished) return out;
    if (r.item) {
      r.itemT -= DT;
      if (r.itemT <= 0 && !(r.item === 'chestnut' && !this.target(r, 90))) out.item = true;
    }
    if (r.skill >= 1 && aiSkill(this, r, err)) out.skill = true;
    if (R() < 0.006 && this.target(r, 45)) r.burst = 0.5;
    if (r.burst > 0) {
      r.burst -= DT;
      out.fire = R() < 0.6;
    }
    return out;
  }
  bump() {
    const A = this.racers;
    for (let i = 0; i < A.length; i++)
      for (let j = i + 1; j < A.length; j++) {
        const a = A[i];
        const b = A[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > 2.7 || d < 1e-4 || active(a)?.ghost || active(b)?.ghost) continue;
        const p = (2.7 - d) / d;
        const m = a.mass / (a.mass + b.mass);
        a.x -= dx * p * (1 - m);
        a.z -= dz * p * (1 - m);
        b.x += dx * p * m;
        b.z += dz * p * m;
        const s = Math.sign(dx * -Math.cos(a.yaw) + dz * Math.sin(a.yaw)) || 1;
        a.knock -= s * 5 * (1 - m);
        b.knock += s * 5 * m;
        if ((a.bumpT || 0) < this.time) {
          a.bumpT = this.time + 0.4;
          this.emit('bump', { r: a, o: b });
        }
      }
  }
  pickups() {
    for (const b of this.boxes) {
      if (b.t > 0) {
        b.t -= DT;
        continue;
      }
      for (const r of this.racers)
        if ((r.x - b.x) ** 2 + (r.z - b.z) ** 2 + (r.y - b.y) ** 2 * 0.5 < 9) {
          b.t = 4;
          this.emit('box', { r, b });
          this.give(r);
          break;
        }
    }
    for (const b of this.stars) {
      if (b.t > 0) {
        b.t -= DT;
        continue;
      }
      for (const r of this.racers)
        if ((r.x - b.x) ** 2 + (r.z - b.z) ** 2 + (r.y - b.y) ** 2 * 0.6 < 7) {
          b.t = 8;
          r.stars = Math.min(10, r.stars + 1);
          r.skill = Math.min(1, r.skill + 0.035);
          this.emit('star', { r, b });
          break;
        }
    }
    this.track.rings.forEach((g, k) => {
      for (const r of this.racers) {
        const dx = r.x - g.x;
        const dz = r.z - g.z;
        const f = dx * Math.sin(g.yaw) + dz * Math.cos(g.yaw);
        const l = -dx * Math.cos(g.yaw) + dz * Math.sin(g.yaw);
        if (Math.abs(f) < 1.3 && Math.hypot(l, r.y - g.y) < g.r && !(r.ringT > this.time)) {
          r.ringT = this.time + 1;
          this.addBoost(r, 1.1, 14);
          this.emit('ring', { r, k });
        }
      }
    });
    this.clouds = this.clouds.filter((c) => {
      c.t -= DT;
      c.arm -= DT;
      for (const r of this.racers)
        if (
          !(r === c.by && c.arm > 0) &&
          (r.x - c.x) ** 2 + (r.z - c.z) ** 2 + (r.y - c.y) ** 2 < (c.kind === 'fire' ? 9 : 22)
        ) {
          if (r.inv <= 0) {
            if (r.shield > 0) {
              r.shield = 0;
              this.emit('pop', { r });
            } else if (c.kind === 'fire') {
              r.slow = Math.max(r.slow, 1);
              this.emit('burn', { r, by: c.by });
            } else {
              r.slow = 1.6;
              this.emit('sneeze', { r, by: c.by });
            }
          }
          return false;
        }
      return c.t > 0;
    });
  }
  stepShots() {
    this.shots = this.shots.filter((s) => {
      s.t -= DT;
      if (s.t <= 0) return false;
      const t = s.tgt;
      if (t) {
        let ax = t.x;
        let az = t.z;
        let ay = t.y;
        if (s.home && this.dist(s, t) > 40) {
          s.idx = this.track.nearest(s.x, s.z, s.idx);
          const q = this.track.at(s.idx + 14);
          ax = q.x;
          az = q.z;
          ay = this.track.surface(q.x, q.z) + 6;
        }
        const k = s.kind === 'seed' ? 1.6 : 5;
        const dx = ax - s.x;
        const dz = az - s.z;
        s.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - s.yaw), -k * DT, k * DT);
        s.pitch = lerp(s.pitch, Math.atan2(ay - s.y, Math.hypot(dx, dz)), 0.12);
      }
      const c = Math.cos(s.pitch);
      s.x += Math.sin(s.yaw) * c * s.v * DT;
      s.z += Math.cos(s.yaw) * c * s.v * DT;
      s.y += Math.sin(s.pitch) * s.v * DT;
      if (s.y < this.track.surface(s.x, s.z)) {
        if (s.home) s.y = this.track.surface(s.x, s.z) + 1;
        else {
          this.emit('dirt', { s });
          return false;
        }
      }
      for (const r of this.racers)
        if (r !== s.by && this.dist(s, r) < (s.kind === 'seed' ? 2.2 : 2.9)) {
          this.hit(r, s.by, s.kind, s.kind !== 'seed');
          this.emit('boom', { s });
          return false;
        }
      return true;
    });
  }
  dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }
}
