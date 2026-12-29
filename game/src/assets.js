// Nạp model GLB, ảnh sinh bằng AI. Thiếu file nào thì dùng khối tạm dựng bằng code và ghi vào ASSET_REPORT.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
export const ASSET_REPORT = { ai: [], temp: [] };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const textureLoader = new THREE.TextureLoader();
export const models = {};
export const textures = {};
export const lods = {};
export let manifest = { models: {}, img: [], audio: [] };
export const imageUrl = (name) => `assets/img/${name}.webp`;
export const hasImage = (name) => manifest.img.includes(name);
export async function loadAssets(onProgress) {
  try {
    manifest = await (await fetch('assets/manifest.json')).json();
  } catch {
    /* chưa có tài nguyên AI */
  }
  const jobs = [];
  const entries = Object.entries(manifest.models);
  let done = 0;
  const total = entries.length + 1 || 1;
  for (const [name, meta] of entries)
    jobs.push(
      loader
        .loadAsync(`assets/models/${name}.glb`)
        .then((gltf) => {
          models[name] = { scene: gltf.scene, clips: gltf.animations, meta };
          ASSET_REPORT.ai.push(name);
          gltf.scene.traverse((mesh) => {
            if (mesh.isMesh) {
              mesh.castShadow = mesh.receiveShadow = true;
              mesh.frustumCulled = !mesh.isSkinnedMesh;
              const material = mesh.material;
              material.metalness = 0;
              material.roughness = Math.max(0.55, material.roughness ?? 0.7);
              if (material.map) {
                material.map.anisotropy = 4;
                material.emissiveMap = material.map;
                material.emissive.set('#fff');
                material.emissiveIntensity = 0.22;
              }
            }
          });
        })
        .catch((error) => console.warn('thiếu model', name, error.message))
        .finally(() => onProgress?.(++done / total)),
    );
  for (const name of ['cloud1', 'cloud2', 'cloud3', 'bark', 'petal'])
    if (hasImage(name))
      jobs.push(
        textureLoader.loadAsync(imageUrl(name)).then((texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          textures[name] = texture;
        }),
      );
  jobs.push(
    fetch('assets/lod.json')
      .then((response) => response.json())
      .then(async (j) => {
        await MeshoptDecoder.ready;
        for (const [name, entry] of Object.entries(j))
          lods[name] = {
            vertexCount: entry.vertexCount,
            indexCount: entry.indexCount,
            levels: entry.levels.map(([count, encoded]) => {
              const bytes = new Uint8Array(count * 2);
              MeshoptDecoder.decodeIndexBuffer(
                bytes,
                count,
                2,
                Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)),
              );
              return new Uint16Array(bytes.buffer);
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
const makeMaterial = (color, options = {}) =>
  new THREE.MeshStandardMaterial({ color: color, roughness: 0.75, ...options });
const makeMesh = (geometry, material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};
const SPHERE = new THREE.SphereGeometry(1, 20, 14);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 14);
const BOX = new THREE.BoxGeometry(1, 1, 1);
// ---- Hình dựng bằng code (vừa là phương án tạm, vừa là đạo cụ đơn giản không cần AI) ----
export const fallbackModels = {
  plane(color) {
    const group = new THREE.Group();
    const main = makeMaterial(color);
    const wing = makeMaterial('#fff3d6');
    group.add(
      makeMesh(SPHERE, main, 0, 0, 0, 0.55, 0.55, 1.5),
      makeMesh(BOX, wing, 0, 0.05, 0.25, 3.4, 0.1, 0.8),
      makeMesh(BOX, wing, 0, 0.1, -1.25, 1.3, 0.08, 0.45),
      makeMesh(BOX, main, 0, 0.5, -1.3, 0.08, 0.8, 0.5),
    );
    return group;
  },
  pilot(color) {
    const group = new THREE.Group();
    const main = makeMaterial(color);
    group.add(
      makeMesh(SPHERE, main, 0, 0.35, 0, 0.3, 0.35, 0.25),
      makeMesh(SPHERE, main, 0, 0.95, 0, 0.36),
      makeMesh(SPHERE, makeMaterial('#222'), 0.14, 1, 0.3, 0.06),
      makeMesh(SPHERE, makeMaterial('#222'), -0.14, 1, 0.3, 0.06),
    );
    return group;
  },
  mushroom() {
    const group = new THREE.Group();
    group.add(makeMesh(CYLINDER, makeMaterial('#f1dfb8'), 0, 0.3, 0, 0.13, 0.62, 0.13));
    const cap = makeMesh(
      new THREE.SphereGeometry(1, 24, 12, 0, 6.3, 0, 1.6),
      makeMaterial('#d8241c'),
      0,
      0.55,
      0,
      0.42,
      0.42,
      0.42,
    );
    group.add(cap);
    return group;
  },
  pot() {
    const group = new THREE.Group();
    const clay = makeMaterial('#c8602c');
    group.add(
      makeMesh(new THREE.CylinderGeometry(0.34, 0.24, 0.6, 24), clay, 0, 0.3, 0),
      makeMesh(new THREE.CylinderGeometry(0.39, 0.39, 0.14, 24), clay, 0, 0.62, 0),
    );
    for (let i = 0; i < 7; i++) {
      const leaf = makeMesh(
        SPHERE,
        makeMaterial('#2f8f3a'),
        Math.cos(i) * 0.16,
        0.78,
        Math.sin(i) * 0.16,
        0.08,
        0.2,
        0.05,
      );
      leaf.rotation.set(Math.sin(i) * 0.7, 0, -Math.cos(i) * 0.7);
      group.add(leaf);
    }
    return group;
  },
  can() {
    const group = new THREE.Group();
    const enamel = makeMaterial('#2f9d93');
    group.add(makeMesh(CYLINDER, enamel, 0, 0.3, 0, 0.3, 0.6, 0.3));
    const spout = makeMesh(CYLINDER, enamel, 0.42, 0.4, 0, 0.05, 0.6, 0.05);
    spout.rotation.z = -0.8;
    group.add(spout);
    const handle = makeMesh(new THREE.TorusGeometry(0.26, 0.03, 8, 24, 3.14), enamel, 0, 0.6, 0);
    group.add(handle);
    return group;
  },
  snail() {
    const group = new THREE.Group();
    group.add(
      makeMesh(SPHERE, makeMaterial('#b5793f'), 0, 0.5, 0, 0.42, 0.45, 0.28),
      makeMesh(SPHERE, makeMaterial('#8a8f63'), 0.15, 0.1, 0, 0.6, 0.12, 0.2),
    );
    return group;
  },
  bush() {
    const group = new THREE.Group();
    const leaves = makeMaterial('#3f9a35');
    for (const [x, y, z, size] of [
      [0, 0.3, 0, 0.5],
      [0.4, 0.22, 0.1, 0.36],
      [-0.4, 0.24, -0.1, 0.38],
      [0.1, 0.22, 0.4, 0.35],
      [-0.1, 0.24, -0.4, 0.36],
    ])
      group.add(makeMesh(SPHERE, leaves, x, y, z, size));
    return group;
  },
  gift() {
    const group = new THREE.Group();
    group.add(makeMesh(BOX, makeMaterial('#f0a83a'), 0, 0.5, 0));
    return group;
  },
  lotus() {
    const group = new THREE.Group();
    const petal = makeMaterial('#ffb3cc', { side: 2 });
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * 6.28 + k * 0.4;
        const holder = new THREE.Group();
        const blade = makeMesh(SPHERE, petal, 0, 0.3, 0, 0.13, 0.3, 0.04);
        holder.add(blade);
        holder.rotation.set(1.1 - k * 0.4, angle, 0, 'YXZ');
        group.add(holder);
      }
    group.add(makeMesh(SPHERE, makeMaterial('#ffd44a'), 0, 0.15, 0, 0.1));
    return group;
  },
  star() {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 ? 0.45 : 1;
      const angle = (i / 10) * 6.283 + 1.571;
      shape[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.25,
      bevelSize: 0.12,
      bevelThickness: 0.12,
      bevelSegments: 2,
    });
    geometry.center();
    return makeMesh(
      geometry,
      makeMaterial('#ffc927', { emissive: '#ff9a00', emissiveIntensity: 0.55, roughness: 0.4 }),
    );
  },
};
// Chuẩn hóa model về hộp cao 1 (đạo cụ) hoặc dài 1 theo cạnh lớn nhất
export function getModel(name, fallback, fit = 'height') {
  const model = models[name];
  let mesh;
  if (model) mesh = model.scene.clone(true);
  else {
    mesh = fallback();
    if (!ASSET_REPORT.temp.includes(name)) ASSET_REPORT.temp.push(name);
  }
  const group = new THREE.Group();
  group.add(mesh);
  const bounds = new THREE.Box3().setFromObject(mesh);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 1 / (fit === 'height' ? size.y : Math.max(size.x, size.y, size.z));
  mesh.scale.multiplyScalar(scale);
  mesh.position.set(
    -center.x * scale,
    fit === 'center' ? -center.y * scale : -bounds.min.y * scale,
    -center.z * scale,
  );
  if (model?.meta?.yaw) {
    const turned = new THREE.Group();
    turned.rotation.y = model.meta.yaw;
    turned.add(group);
    return turned;
  }
  return group;
}
// Gộp model thành các cặp geometry/material để vẽ instanced
export function bakeMeshes(obj) {
  obj.updateMatrixWorld(true);
  const pairs = [];
  obj.traverse((mesh) => {
    if (mesh.isMesh) {
      const geometry = mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrixWorld);
      pairs.push([geometry, mesh.material]);
    }
  });
  return pairs;
}
// Như bake, kèm các bản ít mặt dùng chung đỉnh (lod.json). Model đã sinh lại mà chưa chạy build-lod thì bỏ qua.
export function bakeWithLods(name, obj) {
  const pairs = bakeMeshes(obj);
  const lod = lods[name];
  const base = pairs[0][0];
  if (
    lod &&
    pairs.length === 1 &&
    base.index &&
    base.attributes.position.count === lod.vertexCount &&
    base.index.count === lod.indexCount
  )
    pairs[0][2] = [
      base,
      ...lod.levels.map((ix) => {
        const geometry = new THREE.BufferGeometry();
        for (const attribute in base.attributes)
          geometry.setAttribute(attribute, base.attributes[attribute]);
        geometry.setIndex(new THREE.BufferAttribute(ix, 1));
        return geometry;
      }),
    ];
  return pairs;
}
