// Trạng thái của một máy bay trong cuộc đua. Không phụ thuộc đồ họa.

// Bước mô phỏng cố định, giây
export const DT = 1 / 60;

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
    // Xếp hàng xuất phát hai máy bay một hàng, so le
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
