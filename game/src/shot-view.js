// Hình của đạn, hạt dẻ, lốc gió, mây phấn và vệt lửa.
import * as THREE from 'three';
import { game } from './game-state.js';
import { camera, scene } from './graphics.js';
import { worldTime } from './world/shader-common.js';

const MAX_SHOTS = 60;

const chestnutGeometry = new THREE.IcosahedronGeometry(0.75, 1);
const chestnutMaterial = new THREE.MeshStandardMaterial({ color: '#8a4a20', roughness: 0.4 });
const seedGeometry = new THREE.SphereGeometry(0.2, 8, 6).scale(1, 1, 3);
const seedMaterial = new THREE.MeshBasicMaterial({ color: '#fff1a0' });
const shotMeshes = [];

function ensureShotMeshes() {
  while (shotMeshes.length < MAX_SHOTS) {
    const mesh = new THREE.Mesh(seedGeometry, seedMaterial);
    mesh.visible = false;
    scene.add(mesh);
    shotMeshes.push(mesh);
  }
}

// Cho warmUp: hiện cả hai loại đạn ở nơi không ai thấy để nạp sẵn hình
export function prepareShotMeshes() {
  shotMeshes.forEach((mesh, i) => {
    mesh.geometry = i % 2 ? chestnutGeometry : seedGeometry;
    mesh.material = i % 2 ? chestnutMaterial : seedMaterial;
    mesh.position.set(0, -500, 0);
  });
}

function drawClouds() {
  for (const cloud of game.sim.clouds)
    if (cloud.kind === 'fire') {
      if (
        Math.random() < 0.45 &&
        (cloud.x - camera.position.x) ** 2 + (cloud.z - camera.position.z) ** 2 < 14000
      )
        game.fx.add(
          cloud.x + (Math.random() - 0.5) * 1.6,
          cloud.y - 0.4 + Math.random() * 0.6,
          cloud.z + (Math.random() - 0.5) * 1.6,
          {
            color: ['#ff6a1f', '#ffb02e', '#ffe27a'][(Math.random() * 3) | 0],
            vy: 3.5,
            startSize: 1.9,
            endSize: 0.3,
            life: 0.6,
          },
        );
    } else if (Math.random() < 0.6)
      game.fx.add(
        cloud.x + (Math.random() - 0.5) * 5,
        cloud.y + (Math.random() - 0.5) * 4,
        cloud.z + (Math.random() - 0.5) * 5,
        {
          color: Math.random() < 0.5 ? '#ffe45c' : '#ffcf2e',
          startSize: 1.4,
          endSize: 2.6,
          life: 1.1,
          alpha: 0.85,
        },
      );
}

export function drawShots() {
  ensureShotMeshes();
  shotMeshes.forEach((mesh, i) => {
    const shot = game.sim.shots[i];
    mesh.visible = !!shot && shot.kind !== 'wind';
    if (!shot) return;
    mesh.geometry = shot.kind === 'nut' ? chestnutGeometry : seedGeometry;
    mesh.material = shot.kind === 'nut' ? chestnutMaterial : seedMaterial;
    mesh.position.set(shot.x, shot.y, shot.z);
    mesh.rotation.set(shot.kind === 'nut' ? worldTime.value * 12 : -shot.pitch, shot.yaw, 0, 'YXZ');
    if (shot.kind === 'nut')
      game.fx.add(shot.x, shot.y, shot.z, {
        color: '#ffd9a8',
        startSize: 0.8,
        endSize: 1.6,
        life: 0.5,
      });
    if (shot.kind === 'wind')
      for (let k = 0; k < 3; k++) {
        const angle = worldTime.value * 14 + k * 2.1;
        game.fx.add(
          shot.x + Math.cos(angle) * 1.8,
          shot.y + (k - 1) * 1.1,
          shot.z + Math.sin(angle) * 1.8,
          {
            color: k ? '#c9ffe8' : '#ffffff',
            startSize: 0.9,
            endSize: 1.7,
            life: 0.45,
          },
        );
      }
  });
  drawClouds();
}
