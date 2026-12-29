// Mặt đất, và ảnh dữ liệu độ cao mà mặt đất với cỏ cùng dùng.
import * as THREE from 'three';
import { clamp, smoothstep } from '../math.js';
import { toColor } from '../three-utils.js';
import { NOISE } from './shader-common.js';

// Khoảng cách từ mỗi ô tới đường đua: quét theo đường thay vì tìm điểm gần nhất cho từng ô
function measureRoadDistance(track, bounds, size) {
  const roadDistance = new Float32Array(size * size).fill(99);
  for (const sample of track.samples) {
    const centerX = ((sample.x - bounds.x0) / bounds.w) * size;
    const centerZ = ((sample.z - bounds.z0) / bounds.h) * size;
    const radius = Math.ceil((26 / bounds.w) * size);
    for (let j = -radius; j <= radius; j++)
      for (let i = -radius; i <= radius; i++) {
        const x = Math.round(centerX + i);
        const z = Math.round(centerZ + j);
        if (x < 0 || z < 0 || x >= size || z >= size) continue;
        const worldX = bounds.x0 + (x / size) * bounds.w;
        const worldZ = bounds.z0 + (z / size) * bounds.h;
        const distance = Math.hypot(worldX - sample.x, worldZ - sample.z);
        if (distance < roadDistance[z * size + x]) roadDistance[z * size + x] = distance;
      }
  }
  return roadDistance;
}

// Kênh: độ cao, mật độ cỏ, độ lộ đất, độ xa đường đua
export function buildHeightMap(world) {
  const track = world.track;
  const box = track.box;
  const size = 512;
  const data = new Float32Array(size * size * 4);
  const padding = 30;
  world.bounds = {
    x0: box.x0 - padding,
    z0: box.z0 - padding,
    w: box.x1 - box.x0 + 2 * padding,
    h: box.z1 - box.z0 + 2 * padding,
  };
  const bounds = world.bounds;
  const roadDistance = measureRoadDistance(track, bounds, size);
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const k = z * size + x;
      const worldX = bounds.x0 + (x / size) * bounds.w;
      const worldZ = bounds.z0 + (z / size) * bounds.h;
      const pondDistance = track.pondDist(worldX, worldZ);
      const noise =
        Math.sin(worldX * 0.09) * Math.cos(worldZ * 0.11 + 1) +
        Math.sin(worldX * 0.031 + worldZ * 0.043);
      const soil = clamp(
        smoothstep(0.75, 1.35, noise) * smoothstep(30, 4, roadDistance[k]) +
          (1 - smoothstep(0, 5, pondDistance)) * 0.8,
        0,
        1,
      );
      data[k * 4] = track.ground(worldX, worldZ);
      data[k * 4 + 1] = smoothstep(-1, 3, pondDistance) * (1 - soil * 0.93);
      data[k * 4 + 2] = soil;
      data[k * 4 + 3] = smoothstep(4, 20, roadDistance[k]);
    }
  const texture = (world.heightTexture = new THREE.DataTexture(
    data,
    size,
    size,
    THREE.RGBAFormat,
    THREE.FloatType,
  ));
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
}

function patchGround(world, material) {
  const palette = world.palette;
  const bounds = world.bounds;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      hm: { value: world.heightTexture },
      hb: { value: new THREE.Vector4(bounds.x0, bounds.z0, bounds.w, bounds.h) },
      g0: { value: toColor(palette.grassDark) },
      g1: { value: toColor(palette.grassLight) },
      so: { value: toColor(palette.soil) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 wP;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nwP=(modelMatrix*vec4(transformed,1.)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 wP;uniform sampler2D hm;uniform vec4 hb;uniform vec3 g0,g1,so;${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `vec4 q=texture2D(hm,(wP.xz-hb.xy)/hb.zw);float n=vn(wP.xz*.12)*.6+vn(wP.xz*.6)*.4;diffuseColor.rgb=mix(mix(g0,g1,.25+.35*n),so*(.75+.5*n),q.b);`,
      );
  };
}

export function addTerrain(world) {
  const track = world.track;
  const bounds = world.bounds;
  const geometry = new THREE.PlaneGeometry(bounds.w, bounds.h, 220, 220).rotateX(-Math.PI / 2);
  geometry.translate(bounds.x0 + bounds.w / 2, 0, bounds.z0 + bounds.h / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++)
    positions.setY(i, track.ground(positions.getX(i), positions.getZ(i)));
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ color: '#fff' });
  patchGround(world, material);
  const mesh = world.add(new THREE.Mesh(geometry, material));
  mesh.receiveShadow = true;
}
