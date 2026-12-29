// Dữ liệu và hình học đường đua. Thuần toán, không đụng tới renderer, chạy được trong Node.
import { lerp, smoothstep } from './math.js';
import { buildObjects } from './track-objects.js';

export const TRACKS = {
  garden: {
    id: 'garden',
    name: 'Vườn Sớm Mai',
    desc: 'Luồn rừng hoa, chui gốc cây rỗng rồi lướt sát mặt ao sen.',
    night: false,
    seed: 7,
    scale: 1.35,
    points: [
      [0, -60],
      [0, 40],
      [10, 130],
      [70, 185],
      [150, 170],
      [165, 95],
      [112, 40],
      [122, -40],
      [190, -90],
      [172, -180],
      [80, -205],
      [8, -160],
    ],
    pond: { x: 178, z: -132, r: 62 },
    tunnel: [3, 4],
    flowers: [0, 2.2],
    mushrooms: [2.4, 5.2],
    can: [5.3, 7.2],
    pots: [9.5, 11],
  },
  night: {
    id: 'night',
    name: 'Vườn Đom Đóm',
    desc: 'Đêm xuống, đèn lồng dẫn đường qua khu vườn đầy đom đóm.',
    night: true,
    seed: 21,
    scale: 1.35,
    points: [
      [0, -80],
      [-6, 30],
      [30, 120],
      [115, 150],
      [180, 95],
      [150, 20],
      [70, 10],
      [58, -65],
      [130, -95],
      [200, -140],
      [150, -215],
      [40, -190],
    ],
    pond: { x: 128, z: 82, r: 50 },
    tunnel: [8, 9],
    flowers: [9.4, 11.6],
    mushrooms: [5.6, 8],
    can: [0.4, 1.8],
    pots: [2, 3],
  },
};

const SAMPLE_COUNT = 900;
export class Track {
  constructor(def) {
    this.def = def;
    this.sampleCount = SAMPLE_COUNT;
    const scale = def.scale;
    const controlPoints = def.points.map((point) => [point[0] * scale, point[1] * scale]);
    const count = controlPoints.length;
    const catmullRom = (p0, p1, p2, p3, t) =>
      0.5 *
      (2 * p1 +
        (p2 - p0) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
        (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
    const raw = [];
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 200; j++) {
        const t = j / 200;
        const control = (offset) => controlPoints[(i + offset + count) % count];
        raw.push([
          catmullRom(control(-1)[0], control(0)[0], control(1)[0], control(2)[0], t),
          catmullRom(control(-1)[1], control(0)[1], control(1)[1], control(2)[1], t),
          i + t,
        ]);
      }
    let length = 0;
    const lengths = [0];
    for (let i = 1; i <= raw.length; i++) {
      const from = raw[i - 1];
      const to = raw[i % raw.length];
      length += Math.hypot(from[0] - to[0], from[1] - to[1]);
      lengths.push(length);
    }
    this.length = length;
    this.spacing = length / SAMPLE_COUNT;
    this.samples = [];
    for (let i = 0, j = 0; i < SAMPLE_COUNT; i++) {
      const distance = i * this.spacing;
      while (lengths[j + 1] < distance) j++;
      const fraction = (distance - lengths[j]) / (lengths[j + 1] - lengths[j]);
      const from = raw[j];
      const to = raw[(j + 1) % raw.length];
      this.samples.push({
        x: lerp(from[0], to[0], fraction),
        z: lerp(from[1], to[1], fraction),
        controlPosition: from[2],
      });
    }
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const prev = this.samples[(i + SAMPLE_COUNT - 1) % SAMPLE_COUNT];
      const next = this.samples[(i + 1) % SAMPLE_COUNT];
      const sample = this.samples[i];
      const span = Math.hypot(next.x - prev.x, next.z - prev.z);
      sample.forwardX = (next.x - prev.x) / span;
      sample.forwardZ = (next.z - prev.z) / span;
      sample.yaw = Math.atan2(sample.forwardX, sample.forwardZ);
      // Bên phải theo hướng bay
      sample.rightX = -sample.forwardZ;
      sample.rightZ = sample.forwardX;
      const [tunnelStart, tunnelEnd] = def.tunnel;
      const ease = 0.16;
      sample.tunnel =
        smoothstep(tunnelStart - ease, tunnelStart + 0.05, sample.controlPosition) *
        (1 - smoothstep(tunnelEnd - 0.05, tunnelEnd + ease, sample.controlPosition));
      sample.halfWidth = lerp(17, 6.2, sample.tunnel);
    }
    const pondDef = def.pond;
    this.pond = { x: pondDef.x * scale, z: pondDef.z * scale, r: pondDef.r * scale };
    const xs = this.samples.map((sample) => sample.x);
    const zs = this.samples.map((sample) => sample.z);
    const margin = 62;
    this.box = {
      x0: Math.min(...xs) - margin,
      x1: Math.max(...xs) + margin,
      z0: Math.min(...zs) - margin,
      z1: Math.max(...zs) + margin,
    };
    buildObjects(this);
  }
  at(i) {
    return this.samples[((Math.round(i) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
  }
  indexOfU(position) {
    return this.samples.findIndex((sample) => sample.controlPosition >= position);
  }
  // Độ cao mặt đất; ao là vùng lõm xuống
  ground(x, z) {
    const height =
      Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.018) * 2.2 + Math.sin(x * 0.05 + z * 0.037) * 0.7;
    const pondDistance = this.pondDist(x, z);
    return lerp(-3.2, height + 0.6, smoothstep(-12, 10, pondDistance));
  }
  pondDist(x, z) {
    const pond = this.pond;
    const angle = Math.atan2(z - pond.z, x - pond.x);
    return (
      Math.hypot(x - pond.x, z - pond.z) -
      pond.r * (1 + 0.09 * Math.sin(angle * 3 + 1) + 0.05 * Math.sin(angle * 5))
    );
  }
  // Mặt nước ở y = -0.9
  surface(x, z) {
    return Math.max(this.ground(x, z), -0.9);
  }
  nearest(x, z, hint = -1, range = 24) {
    let bestIndex = 0;
    let bestDistance = 1e9;
    const first = hint < 0 ? 0 : hint - range;
    const last = hint < 0 ? SAMPLE_COUNT - 1 : hint + range;
    for (let i = first; i <= last; i++) {
      const sample = this.samples[(i + SAMPLE_COUNT) % SAMPLE_COUNT];
      const distance = (sample.x - x) ** 2 + (sample.z - z) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = (i + SAMPLE_COUNT) % SAMPLE_COUNT;
      }
    }
    return bestIndex;
  }
  distTo(x, z) {
    const sample = this.samples[this.nearest(x, z)];
    return Math.hypot(sample.x - x, sample.z - z);
  }
}
