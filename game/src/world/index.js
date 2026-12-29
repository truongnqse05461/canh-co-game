// Cảnh vật của một đường đua: ánh sáng, đất, cỏ, nước, cây, đạo cụ. Mỗi phần nằm ở một file riêng.
import * as THREE from 'three';
import { toColor, vec3 } from '../three-utils.js';
import { addFlora } from './flora.js';
import { addGrass } from './grass.js';
import { CELL_SIZE } from './instances.js';
import { addMotes } from './motes.js';
import { PALETTES } from './palettes.js';
import { addFence, addGate, addPickups, updatePickupMeshes } from './props.js';
import { worldTime } from './shader-common.js';
import { addSky } from './sky.js';
import { addTerrain, buildHeightMap } from './terrain.js';
import { addTunnel } from './tunnel.js';
import { addWater } from './water.js';

export class World {
  constructor(scene, track, quality) {
    this.scene = scene;
    this.track = track;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.level = quality;
    this.lodCells = [];
    const palette = (this.palette = PALETTES[track.def.night ? 'night' : 'day']);
    scene.fog = new THREE.Fog(palette.fog, 70, palette.far * 1.25);
    scene.background = toColor(palette.horizon);
    this.addLights(palette);
    buildHeightMap(this);
    addSky(this);
    addTerrain(this);
    addGrass(this);
    addWater(this);
    addTunnel(this);
    addFlora(this);
    addFence(this);
    addGate(this);
    addPickups(this);
    addMotes(this);
    this.quality(quality);
  }
  addLights(palette) {
    this.sun = new THREE.DirectionalLight(palette.sun, palette.sunIntensity);
    this.sunDir = vec3(-0.55, 0.72, 0.42).normalize();
    const sun = this.sun;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.level.shadowSize);
    Object.assign(sun.shadow.camera, {
      left: -75,
      right: 75,
      top: 75,
      bottom: -75,
      near: 1,
      far: 320,
    });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.12;
    sun.shadow.radius = 3;
    this.root.add(sun, sun.target);
    this.root.add(
      new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, palette.hemiIntensity),
    );
  }

  // Đổi mức đồ họa ngay lúc đang chạy: cỏ, bóng đổ, số mặt của bụi cây và đạo cụ
  quality(level) {
    this.level = level;
    for (const patch of this.grassSets)
      patch.geometry.instanceCount = Math.round(patch.fullCount * level.grass);
    const shadow = this.sun.shadow;
    if (shadow.mapSize.x !== level.shadowSize) {
      shadow.mapSize.setScalar(level.shadowSize);
      shadow.map?.dispose();
      shadow.map = null;
    }
    for (const cell of this.lodCells) cell.current = -1;
  }

  add(object) {
    this.root.add(object);
    return object;
  }

  // Mỗi ô chọn bản gần hoặc xa theo khoảng cách từ camera tới mép ô, có khoảng đệm để không nhấp nháy
  pickLod(position) {
    for (const cell of this.lodCells) {
      const distance = Math.hypot(
        Math.max(0, Math.abs(position.x - cell.x) - CELL_SIZE / 2),
        Math.max(0, Math.abs(position.z - cell.z) - CELL_SIZE / 2),
      );
      cell.far = distance > (cell.far ? 55 : 70);
      const lodIndex = Math.min(cell.lod.length - 1, this.level.lod[+cell.far]);
      if (lodIndex !== cell.current) {
        cell.current = lodIndex;
        cell.mesh.geometry = cell.lod[lodIndex];
      }
    }
  }

  update(delta, camera, focus, sim) {
    worldTime.value += delta;
    this.skyMesh.position.copy(camera.position);
    this.moteUniforms.ct.value.copy(camera.position);
    this.clouds.rotation.y += delta * 0.0008;
    const forward = vec3(0, 0, 0);
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    this.grassSets.forEach((patch, i) => {
      patch.center.value.copy(camera.position).addScaledVector(forward, i ? 95 : 30);
      if (focus) patch.focus.value.copy(focus);
    });
    const target = camera.position.clone().addScaledVector(forward, 45);
    const texelSize = 150 / Math.min(2048, this.level.shadowSize);
    target.x = Math.round(target.x / texelSize) * texelSize;
    target.z = Math.round(target.z / texelSize) * texelSize;
    target.y = 0;
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).addScaledVector(this.sunDir, 160);
    this.pickLod(camera.position);
    updatePickupMeshes(this, sim);
  }

  dispose() {
    this.root.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
    });
    this.scene.remove(this.root);
  }
}
