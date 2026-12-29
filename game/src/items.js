// Bảo bối: nhận, dùng, đạn bay, mây phấn và lửa, sao, hộp quà, vòng gió.
import { clamp, lerp, wrapAngle } from './math.js';
import { DT } from './racer.js';
import { ITEMS } from './roster.js';
import { isHidden } from './skills.js';

// Máy bay ở nửa sau dễ nhận món giúp đuổi kịp
export function giveItem(sim, racer, forced) {
  if (racer.item) return;
  const rankShare = racer.rank / sim.racers.length;
  const roll = sim.random();
  racer.item =
    forced ||
    (sim.mode === 'time'
      ? 'honey'
      : rankShare > 0.6
        ? roll < 0.4
          ? 'honey'
          : roll < 0.7
            ? 'chestnut'
            : roll < 0.9
              ? 'wind'
              : 'bubble'
        : roll < 0.2
          ? 'honey'
          : roll < 0.5
            ? 'chestnut'
            : roll < 0.75
              ? 'bubble'
              : 'pollen');
  racer.itemCount = ITEMS[racer.item].count || 1;
  racer.itemTimer = 1.5 + sim.random() * 4;
  sim.emit('item', { racer });
}

export function useItem(sim, racer) {
  if (!racer.item || racer.spin > 0) return;
  const item = racer.item;
  sim.emit('use', { racer, item });
  if (item === 'honey') sim.addBoost(racer, 1.9, 17);
  if (item === 'bubble') racer.shield = 7;
  if (item === 'chestnut')
    sim.shots.push({
      kind: 'nut',
      x: racer.x,
      y: racer.y,
      z: racer.z,
      yaw: racer.yaw,
      pitch: racer.pitch,
      speed: 88,
      t: 2.6,
      by: racer,
      target: sim.target(racer),
    });
  if (item === 'pollen')
    sim.clouds.push({
      x: racer.x - Math.sin(racer.yaw) * 6,
      y: racer.y,
      z: racer.z - Math.cos(racer.yaw) * 6,
      t: 9,
      armTime: 0.7,
      by: racer,
    });
  if (item === 'wind') {
    const target = sim.order?.find(
      (other) =>
        other !== racer && !other.finished && !isHidden(other) && other.progress > racer.progress,
    );
    if (target)
      sim.shots.push({
        kind: 'wind',
        x: racer.x,
        y: racer.y + 2,
        z: racer.z,
        yaw: racer.yaw,
        pitch: 0,
        speed: 105,
        t: 9,
        by: racer,
        target,
        homing: true,
        idx: racer.idx,
      });
    else sim.addBoost(racer, 1, 10);
  }
  if (--racer.itemCount <= 0) racer.item = null;
  racer.itemTimer = 0.7;
}

function updateBoxes(sim) {
  for (const box of sim.boxes) {
    if (box.t > 0) {
      box.t -= DT;
      continue;
    }
    for (const racer of sim.racers)
      if ((racer.x - box.x) ** 2 + (racer.z - box.z) ** 2 + (racer.y - box.y) ** 2 * 0.5 < 9) {
        box.t = 4;
        sim.emit('box', { racer, pickup: box });
        sim.give(racer);
        break;
      }
  }
}

function updateStars(sim) {
  for (const star of sim.stars) {
    if (star.t > 0) {
      star.t -= DT;
      continue;
    }
    for (const racer of sim.racers)
      if ((racer.x - star.x) ** 2 + (racer.z - star.z) ** 2 + (racer.y - star.y) ** 2 * 0.6 < 7) {
        star.t = 8;
        racer.stars = Math.min(10, racer.stars + 1);
        racer.skill = Math.min(1, racer.skill + 0.035);
        sim.emit('star', { racer, pickup: star });
        break;
      }
  }
}

function updateRings(sim) {
  sim.track.rings.forEach((ring, index) => {
    for (const racer of sim.racers) {
      const dx = racer.x - ring.x;
      const dz = racer.z - ring.z;
      const forwardDistance = dx * Math.sin(ring.yaw) + dz * Math.cos(ring.yaw);
      const sideDistance = -dx * Math.cos(ring.yaw) + dz * Math.sin(ring.yaw);
      if (
        Math.abs(forwardDistance) < 1.3 &&
        Math.hypot(sideDistance, racer.y - ring.y) < ring.r &&
        !(racer.ringTime > sim.time)
      ) {
        racer.ringTime = sim.time + 1;
        sim.addBoost(racer, 1.1, 14);
        sim.emit('ring', { racer, index });
      }
    }
  });
}

// Mây phấn hoa và vệt lửa: ai chạm vào thì chậm lại
function updateClouds(sim) {
  sim.clouds = sim.clouds.filter((cloud) => {
    cloud.t -= DT;
    cloud.armTime -= DT;
    for (const racer of sim.racers)
      if (
        !(racer === cloud.by && cloud.armTime > 0) &&
        (racer.x - cloud.x) ** 2 + (racer.z - cloud.z) ** 2 + (racer.y - cloud.y) ** 2 <
          (cloud.kind === 'fire' ? 9 : 22)
      ) {
        if (racer.invincibleTime <= 0) {
          if (racer.shield > 0) {
            racer.shield = 0;
            sim.emit('pop', { racer });
          } else if (cloud.kind === 'fire') {
            racer.slow = Math.max(racer.slow, 1);
            sim.emit('burn', { racer, by: cloud.by });
          } else {
            racer.slow = 1.6;
            sim.emit('sneeze', { racer, by: cloud.by });
          }
        }
        return false;
      }
    return cloud.t > 0;
  });
}

export function updatePickups(sim) {
  updateBoxes(sim);
  updateStars(sim);
  updateRings(sim);
  updateClouds(sim);
}

export function updateShots(sim) {
  sim.shots = sim.shots.filter((shot) => {
    shot.t -= DT;
    if (shot.t <= 0) return false;
    const target = shot.target;
    if (target) {
      let aimX = target.x;
      let aimZ = target.z;
      let aimY = target.y;
      if (shot.homing && sim.dist(shot, target) > 40) {
        shot.idx = sim.track.nearest(shot.x, shot.z, shot.idx);
        const ahead = sim.track.at(shot.idx + 14);
        aimX = ahead.x;
        aimZ = ahead.z;
        aimY = sim.track.surface(ahead.x, ahead.z) + 6;
      }
      const turnRate = shot.kind === 'seed' ? 1.6 : 5;
      const dx = aimX - shot.x;
      const dz = aimZ - shot.z;
      shot.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - shot.yaw), -turnRate * DT, turnRate * DT);
      shot.pitch = lerp(shot.pitch, Math.atan2(aimY - shot.y, Math.hypot(dx, dz)), 0.12);
    }
    const cosPitch = Math.cos(shot.pitch);
    shot.x += Math.sin(shot.yaw) * cosPitch * shot.speed * DT;
    shot.z += Math.cos(shot.yaw) * cosPitch * shot.speed * DT;
    shot.y += Math.sin(shot.pitch) * shot.speed * DT;
    if (shot.y < sim.track.surface(shot.x, shot.z)) {
      if (shot.homing) shot.y = sim.track.surface(shot.x, shot.z) + 1;
      else {
        sim.emit('dirt', { shot });
        return false;
      }
    }
    for (const racer of sim.racers)
      if (racer !== shot.by && sim.dist(shot, racer) < (shot.kind === 'seed' ? 2.2 : 2.9)) {
        sim.hit(racer, shot.by, shot.kind, shot.kind !== 'seed');
        sim.emit('boom', { shot });
        return false;
      }
    return true;
  });
}
