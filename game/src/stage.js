// Sân khấu gốc cây ở màn chọn máy bay.
import * as THREE from 'three';
import { fallbackModels, getModel } from './assets.js';
import { audio } from './audio.js';
import { game } from './game-state.js';
import { scene } from './graphics.js';
import { makePilot, makePlane } from './planes.js';
import { ROSTER } from './roster.js';

export function clearStage() {
  if (game.stage) {
    scene.remove(game.stage.group);
    game.stage = null;
  }
}

// Mặt cắt gốc cây với các vòng năm
function makeRingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#efcf96';
  ctx.fillRect(0, 0, 512, 512);
  for (let radius = 250, i = 0; radius > 8; radius -= 17 + (i % 3) * 5, i++) {
    ctx.strokeStyle = i ? '#d3a662' : '#8a5a30';
    ctx.lineWidth = i ? 5 : 22;
    ctx.beginPath();
    ctx.arc(256 + Math.sin(i) * 3, 256, radius, 0, 7);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Tìm chỗ trống bên đường đua, trước mặt không bị che
function findStageSpot(track) {
  const isFree = (sample) =>
    sample.tunnel < 0.01 &&
    track.colliders.every(
      (collider) => Math.hypot(collider.x - sample.x, collider.z - sample.z) > 15 + collider.r,
    );
  const firstIndex =
    [...Array(200).keys()].find((i) => isFree(track.at(i + 20)) && isFree(track.at(i + 8))) ?? 60;
  return track.at(firstIndex + 20);
}

function addMushroom(group, size, x, z) {
  const mushroom = getModel('mushroom', fallbackModels.mushroom);
  mushroom.scale.setScalar(size);
  mushroom.position.set(x, -0.3, z);
  group.add(mushroom);
}

export function buildStage() {
  clearStage();
  const track = game.world.track;
  const spot = findStageSpot(track);
  const group = new THREE.Group();
  const y = track.surface(spot.x, spot.z);
  group.position.set(spot.x, y, spot.z);
  // Quay sân khấu để mặt trời ở phía sau camera
  group.rotation.y = 1.75;
  scene.add(group);
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 4.4, 48), [
    new THREE.MeshStandardMaterial({ color: '#7a4a28', roughness: 1 }),
    new THREE.MeshStandardMaterial({ map: makeRingTexture(), roughness: 0.85 }),
    new THREE.MeshStandardMaterial(),
  ]);
  stump.position.set(0, 1.4, 0);
  stump.castShadow = stump.receiveShadow = true;
  group.add(stump);
  addMushroom(group, 9.5, 7.4, 5.5);
  addMushroom(group, 6, -10.5, 6);
  game.stage = { group };
}

export function setStagePlane(i) {
  if (game.stage.plane) {
    game.stage.group.remove(game.stage.plane.obj, game.stage.pilot.obj);
  }
  const def = ROSTER[i];
  const plane = makePlane(def, false);
  const pilot = makePilot(def, 'Idle');
  plane.obj.position.set(1.6, 7.6, 0);
  plane.obj.scale.setScalar(1.4);
  plane.body.rotation.x = 0.3;
  pilot.obj.position.set(-3.1, 3.6, -1);
  pilot.obj.scale.setScalar(4.2);
  pilot.obj.rotation.y = Math.PI + 0.25;
  game.stage.group.add(plane.obj, pilot.obj);
  Object.assign(game.stage, { plane, pilot, time: 0 });
  pilot.play?.('Wave', true);
  audio.play('pop', 0.5);
}

export function updateStage(dt) {
  const { stage } = game;
  if (!stage) return;
  stage.time += dt;
  stage.plane.obj.rotation.y = 0.9 + stage.time * 0.55 + Math.PI;
  stage.plane.obj.position.y = 7.7 + Math.sin(stage.time * 1.6) * 0.18;
  stage.pilot.mixer?.update(dt);
  if (stage.pilot.mixer && stage.time > 2.6 && !stage.idle) {
    stage.pilot.play('Idle');
    stage.idle = true;
  }
  if (stage.time < 0.1) stage.idle = false;
}
