// Dữ liệu và hình học đường đua. Thuần toán, không đụng tới renderer, chạy được trong Node.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const TRACKS = {
  garden: {
    id: 'garden',
    name: 'Vườn Sớm Mai',
    desc: 'Luồn rừng hoa, chui gốc cây rỗng rồi lướt sát mặt ao sen.',
    night: false,
    seed: 7,
    scale: 1.35,
    pts: [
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
    mush: [2.4, 5.2],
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
    pts: [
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
    mush: [5.6, 8],
    can: [0.4, 1.8],
    pots: [2, 3],
  },
};

const N = 900;
export class Track {
  constructor(def) {
    this.def = def;
    this.N = N;
    const k = def.scale;
    const P = def.pts.map((p) => [p[0] * k, p[1] * k]);
    const n = P.length;
    const cr = (a, b, c, d, t) =>
      0.5 *
      (2 * b +
        (c - a) * t +
        (2 * a - 5 * b + 4 * c - d) * t * t +
        (3 * b - a - 3 * c + d) * t * t * t);
    const raw = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 200; j++) {
        const t = j / 200;
        const q = (o) => P[(i + o + n) % n];
        raw.push([
          cr(q(-1)[0], q(0)[0], q(1)[0], q(2)[0], t),
          cr(q(-1)[1], q(0)[1], q(1)[1], q(2)[1], t),
          i + t,
        ]);
      }
    let L = 0;
    const acc = [0];
    for (let i = 1; i <= raw.length; i++) {
      const a = raw[i - 1];
      const b = raw[i % raw.length];
      L += Math.hypot(a[0] - b[0], a[1] - b[1]);
      acc.push(L);
    }
    this.length = L;
    this.ds = L / N;
    this.s = [];
    for (let i = 0, j = 0; i < N; i++) {
      const d = i * this.ds;
      while (acc[j + 1] < d) j++;
      const f = (d - acc[j]) / (acc[j + 1] - acc[j]);
      const a = raw[j];
      const b = raw[(j + 1) % raw.length];
      this.s.push({ x: lerp(a[0], b[0], f), z: lerp(a[1], b[1], f), u: a[2] });
    }
    for (let i = 0; i < N; i++) {
      const a = this.s[(i + N - 1) % N];
      const b = this.s[(i + 1) % N];
      const q = this.s[i];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      q.tx = (b.x - a.x) / l;
      q.tz = (b.z - a.z) / l;
      q.yaw = Math.atan2(q.tx, q.tz);
      q.rx = -q.tz;
      q.rz = q.tx; // bên phải theo hướng bay
      const [t0, t1] = def.tunnel;
      const e = 0.16;
      q.tun = smooth(t0 - e, t0 + 0.05, q.u) * (1 - smooth(t1 - 0.05, t1 + e, q.u));
      q.hw = lerp(17, 6.2, q.tun);
    }
    const pd = def.pond;
    this.pond = { x: pd.x * k, z: pd.z * k, r: pd.r * k };
    const xs = this.s.map((p) => p.x);
    const zs = this.s.map((p) => p.z);
    const m = 62;
    this.box = {
      x0: Math.min(...xs) - m,
      x1: Math.max(...xs) + m,
      z0: Math.min(...zs) - m,
      z1: Math.max(...zs) + m,
    };
    this.buildObjects();
  }
  at(i) {
    return this.s[((Math.round(i) % N) + N) % N];
  }
  idxOfU(u) {
    return this.s.findIndex((p) => p.u >= u);
  }
  // Độ cao mặt đất; ao là vùng lõm xuống
  ground(x, z) {
    let h =
      Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.018) * 2.2 + Math.sin(x * 0.05 + z * 0.037) * 0.7;
    const d = this.pondDist(x, z);
    return lerp(-3.2, h + 0.6, smooth(-12, 10, d));
  }
  pondDist(x, z) {
    const p = this.pond;
    const a = Math.atan2(z - p.z, x - p.x);
    return (
      Math.hypot(x - p.x, z - p.z) - p.r * (1 + 0.09 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5))
    );
  }
  surface(x, z) {
    return Math.max(this.ground(x, z), -0.9);
  } // mặt nước ở y = -0.9
  nearest(x, z, hint = -1, win = 24) {
    let bi = 0;
    let bd = 1e9;
    const lo = hint < 0 ? 0 : hint - win;
    const hi = hint < 0 ? N - 1 : hint + win;
    for (let i = lo; i <= hi; i++) {
      const p = this.s[(i + N) % N];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) {
        bd = d;
        bi = (i + N) % N;
      }
    }
    return bi;
  }
  distTo(x, z) {
    const p = this.s[this.nearest(x, z)];
    return Math.hypot(p.x - x, p.z - z);
  }
  buildObjects() {
    const R = rng(this.def.seed);
    const d = this.def;
    this.props = [];
    this.colliders = [];
    this.boxes = [];
    this.stars = [];
    this.rings = [];
    const put = (type, x, z, scale, o = {}) => {
      const p = { type, x, z, y: this.surface(x, z), s: scale, rot: R() * 6.28, v: R(), ...o };
      this.props.push(p);
      return p;
    };
    const col = (p, r, h) => this.colliders.push({ x: p.x, z: p.z, r, y0: p.y - 2, y1: p.y + h });
    const range = ([a, b]) => [this.idxOfU(a), this.idxOfU(Math.min(b, d.pts.length - 0.01))];
    const side = (i, off) => {
      const p = this.at(i);
      return [p.x + p.rx * off, p.z + p.rz * off];
    };
    const free = (x, z, m) => this.distTo(x, z) > m && this.pondDist(x, z) > 4;
    // Rừng hoa: thân hoa vừa là cảnh vừa là chướng ngại
    {
      const [a, b] = range(d.flowers);
      for (let i = a; i < b; i += 1.9) {
        const near = R() < 0.3;
        const sgn = R() < 0.5 ? -1 : 1;
        const off = sgn * (near ? 5.5 + R() * 9 : 17 + R() * 26);
        const [x, z] = side(i, off);
        if (
          this.pondDist(x, z) < 6 ||
          (!near && this.distTo(x, z) < 16) ||
          (near && i < a + 26 && d.flowers[0] === 0)
        )
          continue;
        const h = 9 + R() * 11;
        const p = put(R() < 0.55 ? 'tulip' : 'daisy', x, z, h);
        if (near) col(p, 0.75, h * 0.8);
      }
    }
    {
      const [a, b] = range(d.mush);
      for (let i = a; i < b; i += 7) {
        const q = this.at(i);
        const sgn = R() < 0.5 ? -1 : 1;
        const off = sgn * ((q.tun > 0.02 ? 16 : 12) + R() * 24);
        const [x, z] = side(i, off);
        if (!free(x, z, q.tun > 0.02 ? 14 : 11)) continue;
        const s = 7 + R() * 9;
        const p = put('mushroom', x, z, s);
        col(p, s * 0.22, s);
      }
    }
    {
      const [a, b] = range(d.can);
      const m = (a + b) >> 1;
      let [x, z] = side(m, 24);
      let p = put('can', x, z, 17, { rot: this.at(m).yaw + 1 });
      col(p, 6.5, 15);
      [x, z] = side(m - 34, -21);
      p = put('snail', x, z, 9, { rot: this.at(m - 34).yaw + 2.4 });
      col(p, 3.6, 8);
      [x, z] = side(m + 38, 11);
      p = put('snail', x, z, 7, { rot: this.at(m + 38).yaw + 0.6 });
      col(p, 2.8, 6);
    }
    {
      const [a, b] = range(d.pots);
      for (let i = a, k = 0; i < b; i += 17, k++) {
        const [x, z] = side(i, (k % 2 ? 1 : -1) * (13 + R() * 9));
        if (this.pondDist(x, z) < 8) continue;
        const s = 13 + R() * 6;
        const p = put('pot', x, z, s);
        col(p, s * 0.36, s * 0.75);
      }
    }
    // Ao: lá sen, hoa sen, cỏ nến
    const P = this.pond;
    for (let i = 0; i < 44; i++) {
      const a = R() * 6.28;
      const r = Math.sqrt(R()) * P.r * 0.86;
      const x = P.x + Math.cos(a) * r;
      const z = P.z + Math.sin(a) * r;
      if (this.pondDist(x, z) > -9) continue;
      const s = 5 + R() * 9;
      put('pad', x, z, s);
      if (R() < 0.5) put('lotus', x + s * 0.12, z, 3.5 + R() * 3.5);
    }
    for (let i = 0; i < 130; i++) {
      const a = R() * 6.28;
      const r = P.r * (0.88 + R() * 0.3);
      const x = P.x + Math.cos(a) * r;
      const z = P.z + Math.sin(a) * r;
      const pd = this.pondDist(x, z);
      if (pd < -7 || pd > 5 || this.distTo(x, z) < 8) continue;
      put('cattail', x, z, 9 + R() * 8);
    }
    // Bụi cây trong sân và vành ngoài
    const B = this.box;
    for (let i = 0; i < 420; i++) {
      const x = lerp(B.x0, B.x1, R());
      const z = lerp(B.z0, B.z1, R());
      if (!free(x, z, 34) || R() < 0.45) continue;
      put('bush', x, z, 11 + R() * 11);
    }
    const per = 2 * (B.x1 - B.x0 + B.z1 - B.z0);
    for (let t = 0; t < per; t += 11) {
      let w = B.x1 - B.x0;
      let h = B.z1 - B.z0;
      let x;
      let z;
      let u = t;
      if (u < w) [x, z] = [B.x0 + u, B.z0];
      else if ((u -= w) < h) [x, z] = [B.x1, B.z0 + u];
      else if ((u -= h) < w) [x, z] = [B.x1 - u, B.z1];
      else [x, z] = [B.x0, B.z1 - (u - w)];
      x += (R() - 0.5) * 9;
      z += (R() - 0.5) * 9;
      if (this.distTo(x, z) > 27) put('bush', x, z, 20 + R() * 15);
    }
    if (d.night)
      for (let i = 0; i < N; i += 22) {
        if (this.at(i).tun > 0.02) continue;
        for (const o of [-15, 15]) {
          const [x, z] = side(i, o);
          if (this.distTo(x, z) < 12) continue;
          put('lantern', x, z, 8 + R() * 3);
        }
      }
    // Hộp quà, sao, vòng tăng tốc
    const alt = (x, z, h) => this.surface(x, z) + h;
    for (const f of [0.13, 0.36, 0.56, 0.78]) {
      const i = f * N;
      const H = 5.5;
      for (const o of [-7.5, -2.5, 2.5, 7.5]) {
        const oo = o * (this.at(i).hw < 12 ? 0.55 : 1);
        const [x, z] = side(i, oo);
        this.boxes.push({ x, z, y: alt(x, z, H), t: 0 });
      }
    }
    for (let c = 0; c < 12; c++) {
      const i0 = (0.05 + c / 12) * N;
      const o = (R() - 0.5) * 16;
      for (let j = 0; j < 5; j++) {
        const q = this.at(i0 + j * 5);
        const [x, z] = side(i0 + j * 5, (o * q.hw) / 17);
        this.stars.push({ x, z, y: alt(x, z, 4.5 + Math.sin(j * 0.8) * 2.2), t: 0 });
      }
    }
    const tm = (this.idxOfU(d.tunnel[0]) + this.idxOfU(d.tunnel[1])) / 2;
    for (const i of [0.09 * N, tm, 0.47 * N, 0.66 * N, 0.88 * N]) {
      const q = this.at(i);
      const o = q.tun > 0.5 ? 0 : (R() - 0.5) * 14;
      const [x, z] = side(i, o);
      this.rings.push({ x, z, y: alt(x, z, q.tun > 0.5 ? 5.5 : 6 + R() * 3), yaw: q.yaw, r: 4.2 });
    }
  }
}
