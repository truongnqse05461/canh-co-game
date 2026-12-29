// Cây cối, hoa, nấm, chậu, đèn lồng. Hoa dựng bằng code để đổi màu và cho ánh sáng xuyên qua.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeMeshes, bakeWithLods, fallbackModels, getModel } from '../assets.js';
import { lerp, rng, smoothstep } from '../math.js';
import { vec3 } from '../three-utils.js';
import { addInstances } from './instances.js';

const TULIP_COLORS = ['#e23330', '#ffb51f', '#f06aa8', '#7a3fd0', '#ff7d3a', '#d43b8a'];
const DAISY_COLORS = ['#ffffff', '#ffd23c', '#ff9fc6', '#a98be8', '#ff9a5c'];

// Cánh hoa, lá mỏng: cho ánh sáng xuyên qua một phần để mặt dưới không bị tối
const makeTranslucent = (material, strength = 0.34) => {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*${strength.toFixed(2)};`,
    );
  };
  return material;
};

const ofType = (track, type) => track.props.filter((prop) => prop.type === type);

function addModels(world) {
  const sinkBy = (items, ratio) =>
    items.map((item) => ({ ...item, y: item.y - item.scale * ratio }));
  for (const [name, ratio] of [
    ['mushroom', 0.03],
    ['pot', 0.02],
    ['can', 0.03],
    ['snail', 0.03],
  ])
    addInstances(
      world,
      bakeWithLods(name, getModel(name, fallbackModels[name])),
      sinkBy(ofType(world.track, name), ratio),
    );
  addInstances(
    world,
    bakeWithLods('bush', getModel('bush', fallbackModels.bush)),
    sinkBy(ofType(world.track, 'bush'), 0.12),
  );
  addInstances(
    world,
    bakeMeshes(getModel('lotus', fallbackModels.lotus, 'center')),
    ofType(world.track, 'lotus').map((item) => ({ ...item, y: -0.9 + item.scale * 0.22 })),
  );
}

function addLanterns(world) {
  const lanterns = ofType(world.track, 'lantern');
  const material = new THREE.MeshStandardMaterial({
    color: '#ff9a3c',
    emissive: '#ff8a2a',
    emissiveIntensity: 2.2,
  });
  addInstances(
    world,
    [[new THREE.SphereGeometry(1, 14, 10).scale(1, 1.15, 1), material]],
    lanterns.map((item, i) => ({
      ...item,
      y: item.y + item.scale,
      scale: 1.15,
      color: ['#ffffff', '#ff8fb0', '#a0ffd8'][i % 3],
    })),
    { shadow: false },
  );
  addInstances(
    world,
    [
      [
        new THREE.CylinderGeometry(0.14, 0.2, 1, 6).translate(0, 0.5, 0),
        new THREE.MeshLambertMaterial({ color: '#4a3626' }),
      ],
    ],
    lanterns.map((item) => ({ ...item, scale: vec3(1, item.scale, 1) })),
  );
}

// Một thân và hai lá, cao 1 đơn vị
function makeStem() {
  const stem = new THREE.CylinderGeometry(0.035, 0.05, 1, 7, 4).translate(0, 0.5, 0);
  const leaf = new THREE.PlaneGeometry(0.16, 0.62, 2, 5).translate(0, 0.31, 0);
  const positions = leaf.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i) / 0.62;
    positions.setX(i, positions.getX(i) * Math.sin(Math.PI * Math.min(1, y * 0.85 + 0.12)));
    positions.setZ(i, y * y * 0.3 + Math.abs(positions.getX(i)) * 0.35);
  }
  leaf.computeVertexNormals();
  const secondLeaf = leaf.clone().rotateY(2.4).translate(0, 0.06, 0);
  return mergeGeometries([stem.toNonIndexed(), leaf.toNonIndexed(), secondLeaf.toNonIndexed()]);
}

function makeTulip() {
  const petal = new THREE.SphereGeometry(1, 12, 10).scale(0.62, 1, 0.3);
  const tulipPetals = [];
  for (let i = 0; i < 6; i++)
    tulipPetals.push(
      petal
        .clone()
        .translate(0, 0.95, 0.42)
        .rotateX(i % 2 ? 0.02 : -0.05)
        .rotateY((i / 6) * 6.283)
        .scale(1, i % 2 ? 1 : 1.07, 1),
    );
  const tulipGeometry = mergeGeometries(tulipPetals);
  const positions = tulipGeometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i) / 2;
    const shade = lerp(0.72, 1.12, smoothstep(0, 1, y));
    colors.set([shade, shade, shade], i * 3);
  }
  tulipGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return tulipGeometry;
}

// Hai lớp cánh, mỗi lớp 13 cánh
function makeDaisy() {
  const daisyPetals = [];
  for (let layer = 0; layer < 2; layer++)
    for (let i = 0; i < 13; i++) {
      const petalGeometry = new THREE.PlaneGeometry(0.42, 1.3, 2, 4).translate(0, 0.85, 0);
      const positions = petalGeometry.attributes.position;
      for (let k = 0; k < positions.count; k++) {
        const y = positions.getY(k) / 1.5;
        positions.setX(k, positions.getX(k) * (0.55 + 0.75 * Math.sin(Math.min(1, y) * 2.4)));
        positions.setZ(k, -0.28 * y * y + Math.abs(positions.getX(k)) * 0.25 + layer * 0.09);
      }
      petalGeometry
        .rotateX(Math.PI / 2 - 0.22 + layer * 0.2)
        .rotateY(((i + layer * 0.5) / 13) * 6.283);
      petalGeometry.computeVertexNormals();
      daisyPetals.push(petalGeometry);
    }
  const daisyGeometry = mergeGeometries(daisyPetals);
  const positions = daisyGeometry.attributes.position;
  const colors = new Float32Array(positions.count * 3).fill(1);
  daisyGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return daisyGeometry;
}

function addStems(world, green) {
  const flowers = [...ofType(world.track, 'tulip'), ...ofType(world.track, 'daisy')];
  addInstances(
    world,
    [[makeStem(), green]],
    flowers.map((item) => ({
      ...item,
      y: item.y - 0.4,
      scale: vec3(item.scale * 0.75, item.scale, item.scale * 0.75),
    })),
  );
}

function addTulips(world, petalMaterial) {
  addInstances(
    world,
    [[makeTulip(), petalMaterial]],
    ofType(world.track, 'tulip').map((item) => ({
      ...item,
      y: item.y + item.scale - 0.55,
      scale: item.scale * 0.125,
      color: TULIP_COLORS[Math.floor(item.variant * 6)],
    })),
  );
}

function addDaisies(world, daisyGeometry, petalMaterial) {
  const daisies = ofType(world.track, 'daisy').map((item) => ({
    ...item,
    tilt: 0.25,
    y: item.y + item.scale - 0.4,
    scale: item.scale * 0.21,
    color: DAISY_COLORS[Math.floor(item.variant * 5)],
  }));
  addInstances(world, [[daisyGeometry, petalMaterial]], daisies);
  addInstances(
    world,
    [
      [
        new THREE.SphereGeometry(0.42, 14, 10).scale(1, 0.5, 1),
        new THREE.MeshStandardMaterial({ color: '#e8a01c', roughness: 0.9 }),
      ],
    ],
    daisies.map((item) => ({ ...item, color: null })),
  );
}

// Hoa cúc nhỏ sát đất, rải dọc đường đua
function addSmallDaisies(world, daisyGeometry, petalMaterial) {
  const { track } = world;
  const random = rng(9);
  const smallDaisies = [];
  for (let i = 0; i < 1500; i++) {
    const sample = track.at(random() * track.sampleCount);
    const offset = (random() - 0.5) * 80;
    const x = sample.x + sample.rightX * offset;
    const z = sample.z + sample.rightZ * offset;
    if (track.pondDist(x, z) < 3 || sample.tunnel > 0.05) continue;
    smallDaisies.push({
      x,
      z,
      y: track.ground(x, z) + 1.5 + random() * 1.2,
      scale: 0.5 + random() * 0.55,
      rot: random() * 6,
      tilt: 0.3,
      color: random() < 0.7 ? '#ffffff' : '#ffc4dc',
    });
  }
  addInstances(world, [[daisyGeometry, petalMaterial]], smallDaisies, { shadow: false });
  addInstances(
    world,
    [
      [
        new THREE.SphereGeometry(0.42, 8, 6).scale(1, 0.5, 1),
        new THREE.MeshLambertMaterial({ color: '#f2b01e' }),
      ],
    ],
    smallDaisies.map((item) => ({ ...item, color: null })),
    { shadow: false },
  );
}

// Lá sen
function addLilyPads(world) {
  const night = world.track.def.night;
  const padShape = new THREE.Shape();
  padShape.moveTo(0, 0);
  for (let i = 0; i <= 40; i++) {
    const angle = 0.22 + (i / 40) * 5.85;
    padShape.lineTo(Math.cos(angle), Math.sin(angle));
  }
  const padGeometry = new THREE.ShapeGeometry(padShape).rotateX(-Math.PI / 2);
  addInstances(
    world,
    [
      [
        padGeometry,
        new THREE.MeshLambertMaterial({ color: night ? '#3f9a72' : '#8fd34a', side: 2 }),
      ],
    ],
    ofType(world.track, 'pad').map((item, i) => ({ ...item, y: -0.74 + (i % 7) * 0.012 })),
    { shadow: false },
  );
}

// Cỏ nến
function addCattails(world, green) {
  const cattailLeaves = [];
  for (let i = 0; i < 4; i++)
    cattailLeaves.push(
      new THREE.PlaneGeometry(0.05, 0.8 + i * 0.07, 1, 3)
        .translate(0, 0.42, 0)
        .rotateX((i - 1.5) * 0.13)
        .rotateY(i * 1.7)
        .toNonIndexed(),
    );
  const cattailGeometry = mergeGeometries([
    new THREE.CylinderGeometry(0.012, 0.018, 1, 6).translate(0, 0.5, 0).toNonIndexed(),
    ...cattailLeaves,
  ]);
  const cattails = ofType(world.track, 'cattail').map((item) => ({
    ...item,
    y: Math.max(item.y, -1.2),
  }));
  addInstances(
    world,
    [
      [cattailGeometry, green],
      [
        new THREE.CapsuleGeometry(0.045, 0.2, 4, 10).translate(0, 0.86, 0),
        new THREE.MeshLambertMaterial({ color: '#8a4b1f' }),
      ],
    ],
    cattails,
  );
}

export function addFlora(world) {
  const night = world.track.def.night;
  const green = makeTranslucent(
    new THREE.MeshLambertMaterial({ color: night ? '#3f8f63' : '#5fae2c', side: 2 }),
    night ? 0.08 : 0.2,
  );
  const petalMaterial = makeTranslucent(
    new THREE.MeshStandardMaterial({ roughness: 0.55, vertexColors: true, side: 2 }),
    night ? 0.16 : 0.42,
  );
  const daisyGeometry = makeDaisy();
  addModels(world);
  if (night) addLanterns(world);
  addStems(world, green);
  addTulips(world, petalMaterial);
  addDaisies(world, daisyGeometry, petalMaterial);
  addSmallDaisies(world, daisyGeometry, petalMaterial);
  addLilyPads(world);
  addCattails(world, green);
}
