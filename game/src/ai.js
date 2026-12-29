// Máy lái: chọn làn, né vật cản, bám nhịp cuộc đua, dùng bảo bối và tuyệt chiêu.
import { clamp, lerp, wrapAngle } from './math.js';
import { DT } from './racer.js';
import { shouldUseSkill } from './skills.js';

export function decideControls(sim, racer) {
  const track = sim.track;
  const random = sim.random;
  const look = 15 + racer.speed * 0.34;
  const ahead = track.at(Math.round(racer.idx + look / track.spacing));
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
  const leader = sim.player;
  // Cân bằng cuộc đua: AI dẫn quá xa thì chậm lại, tụt xa thì nhanh lên
  const gap = racer === leader ? 0 : leader.progress - racer.progress;
  racer.pace =
    (racer === leader ? 1 : sim.diff) * (1 + clamp(gap / 900, -0.07, 0.1)) +
    (racer.slot % 4) * 0.004;
  const decision = {
    steer,
    pitch: clamp((targetY - racer.y) * 0.22, -1, 1),
    drift: Math.abs(error) > (racer.drifting ? 0.1 : 0.2),
  };
  if (racer.finished) return decision;
  if (racer.item) {
    racer.itemTimer -= DT;
    if (racer.itemTimer <= 0 && !(racer.item === 'chestnut' && !sim.target(racer, 90)))
      decision.item = true;
  }
  if (racer.skill >= 1 && shouldUseSkill(sim, racer, error)) decision.skill = true;
  if (random() < 0.006 && sim.target(racer, 45)) racer.burst = 0.5;
  if (racer.burst > 0) {
    racer.burst -= DT;
    decision.fire = random() < 0.6;
  }
  return decision;
}
