// Khúc gỗ rỗng mà đường đua chui qua.
import * as THREE from 'three';
import { textures } from '../assets.js';
import { lerp } from '../math.js';

const SEGMENTS = 30;
const RADIAL_SEGMENTS = 28;
// Tâm ống cao hơn mặt đất
const CENTER_HEIGHT = 5.4;

// Ống uốn theo đường đua, mặt hơi gợn như vỏ cây
function makeTube(track, firstIndex, lastIndex, radius, inner) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const sample = track.at(lerp(firstIndex, lastIndex, i / SEGMENTS));
    const y = track.surface(sample.x, sample.z) + CENTER_HEIGHT;
    for (let j = 0; j <= RADIAL_SEGMENTS; j++) {
      const angle = (j / RADIAL_SEGMENTS) * 6.2832;
      const wavyRadius =
        radius *
        (1 +
          0.035 * Math.sin(angle * 5 + i * 0.35) +
          (inner ? 0.02 : 0.05) * Math.sin(angle * 11 + i * 0.8));
      positions.push(
        sample.x + sample.rightX * Math.cos(angle) * wavyRadius,
        y + Math.sin(angle) * wavyRadius,
        sample.z + sample.rightZ * Math.cos(angle) * wavyRadius,
      );
      uvs.push((j / RADIAL_SEGMENTS) * (inner ? 3 : 4), (i / SEGMENTS) * 4);
    }
  }
  for (let i = 0; i < SEGMENTS; i++)
    for (let j = 0; j < RADIAL_SEGMENTS; j++) {
      const current = i * (RADIAL_SEGMENTS + 1) + j;
      const next = current + RADIAL_SEGMENTS + 1;
      if (inner) indices.push(current, current + 1, next, next, current + 1, next + 1);
      else indices.push(current, next, current + 1, next, next + 1, current + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addTubes(world, firstIndex, lastIndex) {
  const { track } = world;
  const bark = textures.bark;
  if (bark) bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  const outerMaterial = new THREE.MeshStandardMaterial({
    map: bark || null,
    color: bark ? '#ffffff' : '#6b3d20',
    roughness: 0.95,
    side: 2,
  });
  const innerMaterial = new THREE.MeshStandardMaterial({
    map: bark || null,
    color: bark ? '#a08070' : '#3d2413',
    roughness: 1,
    side: 2,
    emissive: '#2a1408',
    emissiveIntensity: 0.5,
  });
  const outer = world.add(
    new THREE.Mesh(makeTube(track, firstIndex, lastIndex, 11, false), outerMaterial),
  );
  const inner = world.add(
    new THREE.Mesh(makeTube(track, firstIndex, lastIndex, 9.2, true), innerMaterial),
  );
  outer.castShadow = true;
  outer.receiveShadow = inner.receiveShadow = true;
}

// Vòng năm ở hai đầu khúc gỗ
function makeRingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e8c48c';
  ctx.fillRect(0, 0, 256, 256);
  for (let radius = 126; radius > 90; radius -= 6) {
    ctx.strokeStyle = '#b98a50';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 128, radius, 0, 7);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addEndCaps(world, firstIndex, lastIndex) {
  const { track } = world;
  const texture = makeRingTexture();
  for (const [i, side] of [
    [firstIndex, -1],
    [lastIndex, 1],
  ]) {
    const sample = track.at(i);
    const cap = world.add(
      new THREE.Mesh(
        new THREE.RingGeometry(9, 11.4, 40),
        new THREE.MeshStandardMaterial({ map: texture, side: 2, roughness: 0.9 }),
      ),
    );
    cap.position.set(
      sample.x + sample.forwardX * side * 0.1,
      track.surface(sample.x, sample.z) + CENTER_HEIGHT,
      sample.z + sample.forwardZ * side * 0.1,
    );
    cap.rotation.y = sample.yaw + (side < 0 ? Math.PI : 0);
  }
}

export function addTunnel(world) {
  const track = world.track;
  const firstIndex = track.samples.findIndex((sample) => sample.tunnel > 0.5);
  let lastIndex = firstIndex;
  while (track.at(lastIndex).tunnel > 0.5) lastIndex++;
  addTubes(world, firstIndex, lastIndex);
  addEndCaps(world, firstIndex, lastIndex);
  for (let k = 1; k < 4; k++) {
    const sample = track.at(lerp(firstIndex, lastIndex, k / 4));
    const light = world.add(new THREE.PointLight('#ffb45a', 90, 26, 1.8));
    light.position.set(sample.x, track.surface(sample.x, sample.z) + 11, sample.z);
  }
}
