// Vẽ nhiều bản sao của một hình. Chia theo ô để camera chỉ vẽ phần nhìn thấy.
import * as THREE from 'three';
import { toColor, vec3 } from '../three-utils.js';

export const CELL_SIZE = 110;

// pairs: [hình, vật liệu, các bản ít mặt hơn?]. list: { x, y, z, scale, rot, tilt?, color? }
export function addInstances(world, pairs, list, { shadow = true } = {}) {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const cells = {};
  for (const item of list) {
    const key = `${Math.floor(item.x / CELL_SIZE)},${Math.floor(item.z / CELL_SIZE)}`;
    (cells[key] ||= []).push(item);
  }
  for (const items of Object.values(cells))
    for (const [geometry, material, lod] of pairs) {
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      items.forEach((item, i) => {
        euler.set(item.tilt || 0, item.rot, 0, 'YXZ');
        matrix.compose(
          vec3(item.x, item.y, item.z),
          quaternion.setFromEuler(euler),
          typeof item.scale === 'number' ? vec3(item.scale, item.scale, item.scale) : item.scale,
        );
        mesh.setMatrixAt(i, matrix);
        if (item.color) mesh.setColorAt(i, toColor(item.color));
      });
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      world.add(mesh);
      if (lod)
        world.lodCells.push({
          mesh,
          lod,
          x: Math.floor(items[0].x / CELL_SIZE) * CELL_SIZE + CELL_SIZE / 2,
          z: Math.floor(items[0].z / CELL_SIZE) * CELL_SIZE + CELL_SIZE / 2,
          current: -1,
          far: false,
        });
    }
}
