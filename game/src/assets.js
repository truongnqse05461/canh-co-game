// Nạp model GLB, ảnh sinh bằng AI. Thiếu file nào thì dùng khối tạm dựng bằng code và ghi vào ASSET_REPORT.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
export const ASSET_REPORT = { ai: [], temp: [] };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const tl = new THREE.TextureLoader();
export const models = {};
export const tex = {};
export const lods = {};
export let manifest = { models: {}, img: [], audio: [] };
export const img = (n) => `assets/img/${n}.webp`;
export const hasImg = (n) => manifest.img.includes(n);
export async function loadAll(onProgress) {
  try {
    manifest = await (await fetch('assets/manifest.json')).json();
  } catch {
    /* chưa có tài nguyên AI */
  }
  const jobs = [];
  const M = Object.entries(manifest.models);
  let done = 0;
  const total = M.length + 1 || 1;
  for (const [n, meta] of M)
    jobs.push(
      loader
        .loadAsync(`assets/models/${n}.glb`)
        .then((g) => {
          models[n] = { scene: g.scene, clips: g.animations, meta };
          ASSET_REPORT.ai.push(n);
          g.scene.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = o.receiveShadow = true;
              o.frustumCulled = !o.isSkinnedMesh;
              const m = o.material;
              m.metalness = 0;
              m.roughness = Math.max(0.55, m.roughness ?? 0.7);
              if (m.map) {
                m.map.anisotropy = 4;
                m.emissiveMap = m.map;
                m.emissive.set('#fff');
                m.emissiveIntensity = 0.22;
              }
            }
          });
        })
        .catch((e) => console.warn('thiếu model', n, e.message))
        .finally(() => onProgress?.(++done / total)),
    );
  for (const n of ['cloud1', 'cloud2', 'cloud3', 'bark', 'petal'])
    if (hasImg(n))
      jobs.push(
        tl.loadAsync(img(n)).then((t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          tex[n] = t;
        }),
      );
  jobs.push(
    fetch('assets/lod.json')
      .then((r) => r.json())
      .then(async (j) => {
        await MeshoptDecoder.ready;
        for (const [n, d] of Object.entries(j))
          lods[n] = {
            v: d.v,
            i: d.i,
            l: d.l.map(([k, s]) => {
              const o = new Uint8Array(k * 2);
              MeshoptDecoder.decodeIndexBuffer(
                o,
                k,
                2,
                Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
              );
              return new Uint16Array(o.buffer);
            }),
          };
      })
      .catch(() => {
        /* chưa chạy build-lod: dùng model gốc */
      }),
  );
  await Promise.all(jobs);
  onProgress?.(1);
}
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.castShadow = o.receiveShadow = true;
  return o;
};
const S = new THREE.SphereGeometry(1, 20, 14);
const C = new THREE.CylinderGeometry(1, 1, 1, 14);
const B = new THREE.BoxGeometry(1, 1, 1);
// ---- Hình dựng bằng code (vừa là phương án tạm, vừa là đạo cụ đơn giản không cần AI) ----
export const proc = {
  plane(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const w = mat('#fff3d6');
    g.add(
      mesh(S, m, 0, 0, 0, 0.55, 0.55, 1.5),
      mesh(B, w, 0, 0.05, 0.25, 3.4, 0.1, 0.8),
      mesh(B, w, 0, 0.1, -1.25, 1.3, 0.08, 0.45),
      mesh(B, m, 0, 0.5, -1.3, 0.08, 0.8, 0.5),
    );
    return g;
  },
  pilot(color) {
    const g = new THREE.Group();
    const m = mat(color);
    g.add(
      mesh(S, m, 0, 0.35, 0, 0.3, 0.35, 0.25),
      mesh(S, m, 0, 0.95, 0, 0.36),
      mesh(S, mat('#222'), 0.14, 1, 0.3, 0.06),
      mesh(S, mat('#222'), -0.14, 1, 0.3, 0.06),
    );
    return g;
  },
  mushroom() {
    const g = new THREE.Group();
    g.add(mesh(C, mat('#f1dfb8'), 0, 0.3, 0, 0.13, 0.62, 0.13));
    const cap = mesh(
      new THREE.SphereGeometry(1, 24, 12, 0, 6.3, 0, 1.6),
      mat('#d8241c'),
      0,
      0.55,
      0,
      0.42,
      0.42,
      0.42,
    );
    g.add(cap);
    return g;
  },
  pot() {
    const g = new THREE.Group();
    const m = mat('#c8602c');
    g.add(
      mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.6, 24), m, 0, 0.3, 0),
      mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.14, 24), m, 0, 0.62, 0),
    );
    for (let i = 0; i < 7; i++) {
      const l = mesh(
        S,
        mat('#2f8f3a'),
        Math.cos(i) * 0.16,
        0.78,
        Math.sin(i) * 0.16,
        0.08,
        0.2,
        0.05,
      );
      l.rotation.set(Math.sin(i) * 0.7, 0, -Math.cos(i) * 0.7);
      g.add(l);
    }
    return g;
  },
  can() {
    const g = new THREE.Group();
    const m = mat('#2f9d93');
    g.add(mesh(C, m, 0, 0.3, 0, 0.3, 0.6, 0.3));
    const s = mesh(C, m, 0.42, 0.4, 0, 0.05, 0.6, 0.05);
    s.rotation.z = -0.8;
    g.add(s);
    const h = mesh(new THREE.TorusGeometry(0.26, 0.03, 8, 24, 3.14), m, 0, 0.6, 0);
    g.add(h);
    return g;
  },
  snail() {
    const g = new THREE.Group();
    g.add(
      mesh(S, mat('#b5793f'), 0, 0.5, 0, 0.42, 0.45, 0.28),
      mesh(S, mat('#8a8f63'), 0.15, 0.1, 0, 0.6, 0.12, 0.2),
    );
    return g;
  },
  bush() {
    const g = new THREE.Group();
    const m = mat('#3f9a35');
    for (const [x, y, z, s] of [
      [0, 0.3, 0, 0.5],
      [0.4, 0.22, 0.1, 0.36],
      [-0.4, 0.24, -0.1, 0.38],
      [0.1, 0.22, 0.4, 0.35],
      [-0.1, 0.24, -0.4, 0.36],
    ])
      g.add(mesh(S, m, x, y, z, s));
    return g;
  },
  gift() {
    const g = new THREE.Group();
    g.add(mesh(B, mat('#f0a83a'), 0, 0.5, 0));
    return g;
  },
  lotus() {
    const g = new THREE.Group();
    const m = mat('#ffb3cc', { side: 2 });
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.28 + k * 0.4;
        const p = new THREE.Group();
        const q = mesh(S, m, 0, 0.3, 0, 0.13, 0.3, 0.04);
        p.add(q);
        p.rotation.set(1.1 - k * 0.4, a, 0, 'YXZ');
        g.add(p);
      }
    g.add(mesh(S, mat('#ffd44a'), 0, 0.15, 0, 0.1));
    return g;
  },
  star() {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.45 : 1;
      const a = (i / 10) * 6.283 + 1.571;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.25,
      bevelSize: 0.12,
      bevelThickness: 0.12,
      bevelSegments: 2,
    });
    g.center();
    return mesh(
      g,
      mat('#ffc927', { emissive: '#ff9a00', emissiveIntensity: 0.55, roughness: 0.4 }),
    );
  },
};
// Chuẩn hóa model về hộp cao 1 (đạo cụ) hoặc dài 1 theo cạnh lớn nhất
export function getModel(name, fallback, fit = 'height') {
  const m = models[name];
  let o;
  if (m) o = m.scene.clone(true);
  else {
    o = fallback();
    if (!ASSET_REPORT.temp.includes(name)) ASSET_REPORT.temp.push(name);
  }
  const g = new THREE.Group();
  g.add(o);
  const b = new THREE.Box3().setFromObject(o);
  const s = b.getSize(new THREE.Vector3());
  const c = b.getCenter(new THREE.Vector3());
  const k = 1 / (fit === 'height' ? s.y : Math.max(s.x, s.y, s.z));
  o.scale.multiplyScalar(k);
  o.position.set(-c.x * k, fit === 'center' ? -c.y * k : -b.min.y * k, -c.z * k);
  if (m?.meta?.yaw) {
    const h = new THREE.Group();
    h.rotation.y = m.meta.yaw;
    h.add(g);
    return h;
  }
  return g;
}
// Gộp model thành các cặp geometry/material để vẽ instanced
export function bake(obj) {
  obj.updateMatrixWorld(true);
  const out = [];
  obj.traverse((o) => {
    if (o.isMesh) {
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      out.push([g, o.material]);
    }
  });
  return out;
}
// Như bake, kèm các bản ít mặt dùng chung đỉnh (lod.json). Model đã sinh lại mà chưa chạy build-lod thì bỏ qua.
export function bakeLod(name, obj) {
  const P = bake(obj);
  const d = lods[name];
  const g = P[0][0];
  if (
    d &&
    P.length === 1 &&
    g.index &&
    g.attributes.position.count === d.v &&
    g.index.count === d.i
  )
    P[0][2] = [
      g,
      ...d.l.map((ix) => {
        const h = new THREE.BufferGeometry();
        for (const k in g.attributes) h.setAttribute(k, g.attributes[k]);
        h.setIndex(new THREE.BufferAttribute(ix, 1));
        return h;
      }),
    ];
  return P;
}
