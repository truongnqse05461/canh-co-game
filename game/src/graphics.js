// Bộ vẽ, cảnh, camera và việc áp mức đồ họa.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { $ } from './dom.js';
import { game } from './game-state.js';
import { Post } from './post.js';
import { pixelRatio, QUALITY_LEVELS } from './quality.js';
import { qualityLevel, resolutionStep } from './settings.js';

export const renderer = new THREE.WebGLRenderer({
  canvas: $('#c'),
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1400);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(
  new RoomEnvironment(),
  0.04,
).texture;
scene.environmentIntensity = 0.3;
export const post = new Post(renderer, scene, camera);

let shadowFrame = 0;

function resize() {
  const width = innerWidth;
  const height = innerHeight;
  const ratio = pixelRatio(qualityLevel(), resolutionStep(), devicePixelRatio);
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);
  post.size(width, height, ratio);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Áp mức đồ họa đang chọn, có tác dụng ngay
export function applyQuality() {
  const level = QUALITY_LEVELS[qualityLevel()];
  resize();
  post.quality(level);
  if (game.world && game.world.level !== level) game.world.quality(level);
  renderer.shadowMap.autoUpdate = level.shadowInterval < 2;
  shadowFrame = 0;
}

// Vẽ lại bóng ngay ở khung kế tiếp
export function resetShadowTimer() {
  shadowFrame = 0;
}

// Ở mức thấp, bóng chỉ vẽ lại sau vài khung hình
export function scheduleShadow() {
  const interval = QUALITY_LEVELS[qualityLevel()].shadowInterval;
  if (interval > 1) renderer.shadowMap.needsUpdate = shadowFrame++ % interval === 0;
}
