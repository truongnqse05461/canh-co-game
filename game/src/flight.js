// Cách một máy bay di chuyển trong một bước: lái, lượn gắt, tốc độ, hành lang bay, va cảnh, đếm vòng.
import { clamp, lerp, wrapAngle } from './math.js';
import { DT } from './racer.js';
import { activeSkill } from './skills.js';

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

function runActions(sim, racer, controls) {
  for (const field of TIMER_FIELDS)
    if (racer[field] > 0) racer[field] = Math.max(0, racer[field] - DT);
  if (controls.fire) sim.fire(racer);
  if (controls.item) sim.useItem(racer);
  if (controls.skill) sim.useSkill(racer);
  if (controls.roll && racer.barrel <= 0 && racer.spin <= 0 && !racer.rollLock) {
    racer.barrel = 0.62;
    racer.barrelDir = controls.steer < 0 ? -1 : 1;
    racer.rollLock = 1.3;
    sim.emit('roll', { racer });
  }
  racer.rollLock = Math.max(0, (racer.rollLock || 0) - DT);
}

function updateDrift(sim, racer, wantDrift) {
  if (wantDrift) {
    racer.drifting = true;
    const before = racer.drift;
    racer.drift = Math.min(1, racer.drift + DT * 0.75);
    if (before < 0.45 && racer.drift >= 0.45) sim.emit('charge', { racer });
  } else if (racer.drifting) {
    racer.drifting = false;
    if (racer.drift > 0.45) {
      sim.addBoost(racer, 0.5 + racer.drift * 0.8, 9 + racer.drift * 5);
      sim.emit('driftboost', { racer });
    }
    racer.drift = 0;
  }
}

// control: khi đang xoay chỉ còn điều khiển được một phần
function updateHeading(racer, steer, pitch, control) {
  racer.steer = lerp(racer.steer || 0, steer, 1 - Math.exp(-9 * DT)); // cần lái có quán tính nhẹ
  racer.yaw -= racer.steer * (racer.drifting ? racer.driftTurn : racer.turn) * DT;
  racer.velocityYaw +=
    wrapAngle(racer.yaw - racer.velocityYaw) * (1 - Math.exp(-(racer.drifting ? 3.2 : 9) * DT));
  racer.pitch = lerp(racer.pitch, clamp(pitch, -1, 1) * 0.52 * control, 1 - Math.exp(-5 * DT));
}

function updateSpeed(sim, racer, skill, isBraking) {
  let targetSpeed =
    racer.maxSpeed *
    (1 + 0.008 * Math.min(10, racer.stars)) *
    (racer.isPlayer && !sim.autopilot ? 1 : racer.pace || 1);
  const push = Math.max(racer.boost > 0 ? racer.boostPower : 0, skill ? skill.power : 0);
  targetSpeed += push;
  if (racer.slow > 0) targetSpeed *= 0.62;
  if (racer.spin > 0) targetSpeed *= 0.35;
  if (racer.drifting) targetSpeed *= 0.965;
  if (isBraking) targetSpeed *= 0.55;
  if (racer.finished) targetSpeed *= 0.7;
  racer.speed = lerp(
    racer.speed,
    targetSpeed,
    1 - Math.exp(-(targetSpeed < racer.speed ? 2.2 : push > 0 ? 3.6 : racer.acceleration) * DT),
  );
}

function move(racer) {
  const cosPitch = Math.cos(racer.pitch);
  racer.x += Math.sin(racer.velocityYaw) * cosPitch * racer.speed * DT;
  racer.z += Math.cos(racer.velocityYaw) * cosPitch * racer.speed * DT;
  racer.y += Math.sin(racer.pitch) * racer.speed * DT;
  if (racer.barrel > 0) {
    const shift = racer.barrelDir * 15 * DT;
    racer.x -= Math.cos(racer.yaw) * shift;
    racer.z += Math.sin(racer.yaw) * shift;
  }
  if (Math.abs(racer.knock) > 0.05) {
    racer.x -= Math.cos(racer.yaw) * racer.knock * DT;
    racer.z += Math.sin(racer.yaw) * racer.knock * DT;
    racer.knock *= Math.exp(-5 * DT);
  }
}

// Hành lang bay: ép mềm về đường đua, không có tường cứng
function keepInCorridor(track, racer) {
  racer.idx = track.nearest(racer.x, racer.z, racer.idx);
  const sample = track.samples[racer.idx];
  racer.lateralOffset = (racer.x - sample.x) * sample.rightX + (racer.z - sample.z) * sample.rightZ;
  const over = Math.abs(racer.lateralOffset) - sample.halfWidth;
  racer.off = over > 0;
  if (over > 0) {
    const side = Math.sign(racer.lateralOffset);
    const pull = sample.tunnel > 0.3 ? 1 : 1 - Math.exp(-4.5 * DT);
    racer.x -= sample.rightX * side * over * pull;
    racer.z -= sample.rightZ * side * over * pull;
    racer.yaw += wrapAngle(sample.yaw - racer.yaw) * (1 - Math.exp(-2.6 * DT));
    if (sample.tunnel < 0.3) racer.speed *= 1 - 0.25 * DT;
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
}

function hitScenery(sim, racer) {
  for (const collider of sim.track.colliders) {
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
      const into = -(Math.sin(racer.velocityYaw) * normalX + Math.cos(racer.velocityYaw) * normalZ);
      if (into > 0.2 && racer.stuck <= 0) {
        racer.speed *= 1 - 0.5 * into;
        racer.stuck = 0.35;
        sim.emit('bonk', { racer });
      }
      const side = Math.sign(Math.cos(racer.yaw) * normalX - Math.sin(racer.yaw) * normalZ) || 1;
      racer.yaw += side * 1.8 * DT;
      racer.velocityYaw = racer.yaw;
    }
  }
}

function updateLap(sim, racer, oldIndex) {
  const track = sim.track;
  const indexDelta = racer.idx - oldIndex;
  if (indexDelta < -track.sampleCount / 2) {
    racer.lap++;
    if (racer.lap > 0 && !racer.finished) {
      if (racer.lap >= sim.laps) {
        racer.finished = sim.time;
        sim.emit('finish', { racer });
      } else sim.emit('lap', { racer });
    }
  } else if (indexDelta > track.sampleCount / 2) racer.lap--;
  racer.progress = (racer.lap + racer.idx / track.sampleCount) * track.length;
}

export function flyStep(sim, racer, controls) {
  racer.input = controls;
  runActions(sim, racer, controls);
  const control = racer.spin > 0 ? 0.15 : 1;
  const skill = activeSkill(racer);
  const steer = clamp(controls.steer, -1, 1) * control * (skill?.steer || 1);
  skill?.tick?.(sim, racer);
  updateDrift(sim, racer, controls.drift && Math.abs(steer) > 0.25 && racer.spin <= 0);
  updateHeading(racer, steer, controls.pitch, control);
  updateSpeed(sim, racer, skill, controls.brake);
  move(racer);
  const oldIndex = racer.idx;
  keepInCorridor(sim.track, racer);
  hitScenery(sim, racer);
  updateLap(sim, racer, oldIndex);
  racer.skill = Math.min(1, racer.skill + DT * (racer.drifting ? 0.06 : 0.016));
  racer.roll = lerp(racer.roll, racer.steer * (racer.drifting ? 1.25 : 0.8), 1 - Math.exp(-7 * DT));
}
