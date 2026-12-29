// Dữ liệu và hình học đường đua. Thuần toán, không đụng tới renderer, chạy được trong Node.
export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const lerp = (from, to, t) => from + (to - from) * t;
export const smoothstep = (edge0, edge1, value) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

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
      sample.rightX = -sample.forwardZ;
      sample.rightZ = sample.forwardX; // bên phải theo hướng bay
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
    this.buildObjects();
  }
  at(i) {
    return this.samples[((Math.round(i) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
  }
  indexOfU(position) {
    return this.samples.findIndex((sample) => sample.controlPosition >= position);
  }
  // Độ cao mặt đất; ao là vùng lõm xuống
  ground(x, z) {
    let height =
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
  surface(x, z) {
    return Math.max(this.ground(x, z), -0.9);
  } // mặt nước ở y = -0.9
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
  buildObjects() {
    const random = rng(this.def.seed);
    const def = this.def;
    this.props = [];
    this.colliders = [];
    this.boxes = [];
    this.stars = [];
    this.rings = [];
    const put = (type, x, z, scale, extra = {}) => {
      const prop = {
        type,
        x,
        z,
        y: this.surface(x, z),
        scale: scale,
        rot: random() * 6.28,
        variant: random(),
        ...extra,
      };
      this.props.push(prop);
      return prop;
    };
    const addCollider = (prop, radius, height) =>
      this.colliders.push({ x: prop.x, z: prop.z, r: radius, y0: prop.y - 2, y1: prop.y + height });
    const range = ([from, to]) => [
      this.indexOfU(from),
      this.indexOfU(Math.min(to, def.points.length - 0.01)),
    ];
    const side = (i, offset) => {
      const sample = this.at(i);
      return [sample.x + sample.rightX * offset, sample.z + sample.rightZ * offset];
    };
    const free = (x, z, margin) => this.distTo(x, z) > margin && this.pondDist(x, z) > 4;
    // Rừng hoa: thân hoa vừa là cảnh vừa là chướng ngại
    {
      const [first, last] = range(def.flowers);
      for (let i = first; i < last; i += 1.9) {
        const near = random() < 0.3;
        const sign = random() < 0.5 ? -1 : 1;
        const offset = sign * (near ? 5.5 + random() * 9 : 17 + random() * 26);
        const [x, z] = side(i, offset);
        if (
          this.pondDist(x, z) < 6 ||
          (!near && this.distTo(x, z) < 16) ||
          (near && i < first + 26 && def.flowers[0] === 0)
        )
          continue;
        const height = 9 + random() * 11;
        const flower = put(random() < 0.55 ? 'tulip' : 'daisy', x, z, height);
        if (near) addCollider(flower, 0.75, height * 0.8);
      }
    }
    {
      const [first, last] = range(def.mushrooms);
      for (let i = first; i < last; i += 7) {
        const sample = this.at(i);
        const sign = random() < 0.5 ? -1 : 1;
        const offset = sign * ((sample.tunnel > 0.02 ? 16 : 12) + random() * 24);
        const [x, z] = side(i, offset);
        if (!free(x, z, sample.tunnel > 0.02 ? 14 : 11)) continue;
        const size = 7 + random() * 9;
        const mushroom = put('mushroom', x, z, size);
        addCollider(mushroom, size * 0.22, size);
      }
    }
    {
      const [first, last] = range(def.can);
      const middle = (first + last) >> 1;
      let [x, z] = side(middle, 24);
      let prop = put('can', x, z, 17, { rot: this.at(middle).yaw + 1 });
      addCollider(prop, 6.5, 15);
      [x, z] = side(middle - 34, -21);
      prop = put('snail', x, z, 9, { rot: this.at(middle - 34).yaw + 2.4 });
      addCollider(prop, 3.6, 8);
      [x, z] = side(middle + 38, 11);
      prop = put('snail', x, z, 7, { rot: this.at(middle + 38).yaw + 0.6 });
      addCollider(prop, 2.8, 6);
    }
    {
      const [first, last] = range(def.pots);
      for (let i = first, scale = 0; i < last; i += 17, scale++) {
        const [x, z] = side(i, (scale % 2 ? 1 : -1) * (13 + random() * 9));
        if (this.pondDist(x, z) < 8) continue;
        const size = 13 + random() * 6;
        const pot = put('pot', x, z, size);
        addCollider(pot, size * 0.36, size * 0.75);
      }
    }
    // Ao: lá sen, hoa sen, cỏ nến
    const pond = this.pond;
    for (let i = 0; i < 44; i++) {
      const angle = random() * 6.28;
      const radius = Math.sqrt(random()) * pond.r * 0.86;
      const x = pond.x + Math.cos(angle) * radius;
      const z = pond.z + Math.sin(angle) * radius;
      if (this.pondDist(x, z) > -9) continue;
      const size = 5 + random() * 9;
      put('pad', x, z, size);
      if (random() < 0.5) put('lotus', x + size * 0.12, z, 3.5 + random() * 3.5);
    }
    for (let i = 0; i < 130; i++) {
      const angle = random() * 6.28;
      const radius = pond.r * (0.88 + random() * 0.3);
      const x = pond.x + Math.cos(angle) * radius;
      const z = pond.z + Math.sin(angle) * radius;
      const pondDef = this.pondDist(x, z);
      if (pondDef < -7 || pondDef > 5 || this.distTo(x, z) < 8) continue;
      put('cattail', x, z, 9 + random() * 8);
    }
    // Bụi cây trong sân và vành ngoài
    const box = this.box;
    for (let i = 0; i < 420; i++) {
      const x = lerp(box.x0, box.x1, random());
      const z = lerp(box.z0, box.z1, random());
      if (!free(x, z, 34) || random() < 0.45) continue;
      put('bush', x, z, 11 + random() * 11);
    }
    const perimeter = 2 * (box.x1 - box.x0 + box.z1 - box.z0);
    for (let t = 0; t < perimeter; t += 11) {
      let width = box.x1 - box.x0;
      let depth = box.z1 - box.z0;
      let x;
      let z;
      let along = t;
      if (along < width) [x, z] = [box.x0 + along, box.z0];
      else if ((along -= width) < depth) [x, z] = [box.x1, box.z0 + along];
      else if ((along -= depth) < width) [x, z] = [box.x1 - along, box.z1];
      else [x, z] = [box.x0, box.z1 - (along - width)];
      x += (random() - 0.5) * 9;
      z += (random() - 0.5) * 9;
      if (this.distTo(x, z) > 27) put('bush', x, z, 20 + random() * 15);
    }
    if (def.night)
      for (let i = 0; i < SAMPLE_COUNT; i += 22) {
        if (this.at(i).tunnel > 0.02) continue;
        for (const offset of [-15, 15]) {
          const [x, z] = side(i, offset);
          if (this.distTo(x, z) < 12) continue;
          put('lantern', x, z, 8 + random() * 3);
        }
      }
    // Hộp quà, sao, vòng tăng tốc
    const heightAbove = (x, z, height) => this.surface(x, z) + height;
    for (const fraction of [0.13, 0.36, 0.56, 0.78]) {
      const i = fraction * SAMPLE_COUNT;
      const BOX_HEIGHT = 5.5;
      for (const lane of [-7.5, -2.5, 2.5, 7.5]) {
        const offset = lane * (this.at(i).halfWidth < 12 ? 0.55 : 1);
        const [x, z] = side(i, offset);
        this.boxes.push({ x, z, y: heightAbove(x, z, BOX_HEIGHT), t: 0 });
      }
    }
    for (let group = 0; group < 12; group++) {
      const firstIndex = (0.05 + group / 12) * SAMPLE_COUNT;
      const offset = (random() - 0.5) * 16;
      for (let j = 0; j < 5; j++) {
        const sample = this.at(firstIndex + j * 5);
        const [x, z] = side(firstIndex + j * 5, (offset * sample.halfWidth) / 17);
        this.stars.push({ x, z, y: heightAbove(x, z, 4.5 + Math.sin(j * 0.8) * 2.2), t: 0 });
      }
    }
    const tunnelMiddle = (this.indexOfU(def.tunnel[0]) + this.indexOfU(def.tunnel[1])) / 2;
    for (const i of [
      0.09 * SAMPLE_COUNT,
      tunnelMiddle,
      0.47 * SAMPLE_COUNT,
      0.66 * SAMPLE_COUNT,
      0.88 * SAMPLE_COUNT,
    ]) {
      const sample = this.at(i);
      const offset = sample.tunnel > 0.5 ? 0 : (random() - 0.5) * 14;
      const [x, z] = side(i, offset);
      this.rings.push({
        x,
        z,
        y: heightAbove(x, z, sample.tunnel > 0.5 ? 5.5 : 6 + random() * 3),
        yaw: sample.yaw,
        r: 4.2,
      });
    }
  }
}
