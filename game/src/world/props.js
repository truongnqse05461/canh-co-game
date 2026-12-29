// Hàng rào, cổng xuất phát, hộp quà, sao và vòng gió.
import * as THREE from 'three';
import { fallbackModels, getModel, models } from '../assets.js';
import { lerp, rng } from '../math.js';
import { vec3 } from '../three-utils.js';
import { addInstances } from './instances.js';
import { worldTime } from './shader-common.js';

const GATE_HALF_SPAN = 19;
const GATE_HEIGHT = 17;
const FLAG_COLORS = ['#ef4b3e', '#ffc531', '#36b37e', '#3f8efc', '#b569e0'];

export function addFence(world) {
  const box = world.track.box;
  const track = world.track;
  const plankShape = new THREE.Shape();
  plankShape.moveTo(-0.46, 0);
  plankShape.lineTo(-0.46, 0.86);
  plankShape.lineTo(0, 1);
  plankShape.lineTo(0.46, 0.86);
  plankShape.lineTo(0.46, 0);
  const geometry = new THREE.ExtrudeGeometry(plankShape, { depth: 0.08, bevelEnabled: false });
  const planks = [];
  const random = rng(4);
  const PLANK_WIDTH = 9.5;
  const margin = 22;
  const line = (x0, z0, x1, z1) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const count = Math.floor(length / PLANK_WIDTH);
    for (let i = 0; i < count; i++) {
      const fraction = (i + 0.5) / count;
      const x = lerp(x0, x1, fraction);
      const z = lerp(z0, z1, fraction);
      const height = 47 + random() * 5;
      planks.push({
        x,
        z,
        y: track.ground(x, z) - 3,
        rot: Math.atan2(-(z1 - z0), x1 - x0),
        scale: vec3(PLANK_WIDTH, height, PLANK_WIDTH),
        color: ['#c79a63', '#bb8c55', '#d2a672'][i % 3],
      });
    }
  };
  line(box.x0 - margin, box.z0 - margin, box.x1 + margin, box.z0 - margin);
  line(box.x1 + margin, box.z0 - margin, box.x1 + margin, box.z1 + margin);
  line(box.x1 + margin, box.z1 + margin, box.x0 - margin, box.z1 + margin);
  line(box.x0 - margin, box.z1 + margin, box.x0 - margin, box.z0 - margin);
  addInstances(world, [[geometry, new THREE.MeshLambertMaterial({ color: '#fff' })]], planks, {
    shadow: false,
  });
}

// Sọc đỏ trắng của cột cổng
function makeStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 64, 256);
  ctx.fillStyle = '#ef4b3e';
  for (let i = -1; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 32);
    ctx.lineTo(64, i * 32 + 32);
    ctx.lineTo(64, i * 32 + 48);
    ctx.lineTo(0, i * 32 + 16);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Ô cờ xanh trắng của băng ngang
function makeCheckerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#16382a' : '#fff';
      ctx.fillRect(i * 16, j * 16, 16, 16);
    }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addGateFlags(gate) {
  const flagShape = new THREE.Shape();
  flagShape.moveTo(-0.7, 0);
  flagShape.lineTo(0.7, 0);
  flagShape.lineTo(0, -1.7);
  const flagGeometry = new THREE.ShapeGeometry(flagShape);
  for (let i = 0; i < 24; i++) {
    const fraction = i / 23;
    const flag = new THREE.Mesh(
      flagGeometry,
      new THREE.MeshLambertMaterial({ color: FLAG_COLORS[i % 5], side: 2 }),
    );
    flag.position.set(
      lerp(-GATE_HALF_SPAN, GATE_HALF_SPAN, fraction),
      GATE_HEIGHT - 3.4 - Math.sin(fraction * Math.PI) * 2.6,
      0.3,
    );
    gate.add(flag);
  }
}

export function addGate(world) {
  const track = world.track;
  const start = track.samples[0];
  const y = track.surface(start.x, start.z);
  const gate = world.add(new THREE.Group());
  gate.position.set(start.x, y, start.z);
  gate.rotation.y = start.yaw;
  const texture = makeStripeTexture();
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.9, GATE_HEIGHT + 4, 16),
      new THREE.MeshStandardMaterial({ map: texture }),
    );
    post.position.set(side * GATE_HALF_SPAN, GATE_HEIGHT / 2 - 2, 0);
    post.castShadow = true;
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 18, 12),
      new THREE.MeshStandardMaterial({ color: '#ffc531', roughness: 0.4 }),
    );
    ball.position.set(side * GATE_HALF_SPAN, GATE_HEIGHT + 1, 0);
    gate.add(post, ball);
  }
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(GATE_HALF_SPAN * 2, 3.4, 0.4),
    new THREE.MeshStandardMaterial({ map: makeCheckerTexture() }),
  );
  banner.position.y = GATE_HEIGHT - 1.4;
  banner.castShadow = true;
  gate.add(banner);
  addGateFlags(gate);
}

export function addPickups(world) {
  const track = world.track;
  world.boxMeshes = track.boxes.map(() => {
    const gift = getModel('gift', fallbackModels.gift, 'center');
    gift.scale.setScalar(models.gift ? 2.7 : 2.2);
    return world.add(gift);
  });
  world.starMeshes = track.stars.map(() => {
    const star = fallbackModels.star();
    star.scale.setScalar(0.85);
    return world.add(star);
  });
  world.ringMeshes = track.rings.map((ring, i) => {
    const group = world.add(new THREE.Group());
    const color = i % 2 ? '#ff9a3c' : '#4fd2ff';
    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(ring.r, 0.42, 12, 48),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.92,
      }),
    );
    group.add(outer);
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(ring.r * 0.86, 0.14, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0.75 }),
    );
    group.add(inner);
    group.position.set(ring.x, ring.y, ring.z);
    group.rotation.y = ring.yaw;
    return group;
  });
}

// Hộp quà và sao ẩn đi một lúc sau khi có người nhặt
export function updatePickupMeshes(world, sim) {
  const time = worldTime.value;
  if (sim && !world.hideItems) {
    sim.boxes.forEach((box, i) => {
      const mesh = world.boxMeshes[i];
      mesh.visible = box.t <= 0;
      mesh.position.set(box.x, box.y + Math.sin(time * 2 + i) * 0.3, box.z);
      mesh.rotation.y = time * 1.1 + i;
    });
    sim.stars.forEach((star, i) => {
      const mesh = world.starMeshes[i];
      mesh.visible = star.t <= 0;
      mesh.position.set(star.x, star.y, star.z);
      mesh.rotation.y = time * 2.4 + i * 0.4;
    });
  }
  world.ringMeshes.forEach((ring, i) => {
    ring.rotation.z = time * 0.8 * (i % 2 ? 1 : -1);
  });
}
