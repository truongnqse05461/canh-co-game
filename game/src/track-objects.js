// Rải cảnh vật và đồ nhặt dọc đường đua. Cùng hạt giống thì ra cùng một khu vườn,
// nên thứ tự gọi random() ở đây không được đổi.
import { lerp, rng } from './math.js';

function createPlacer(track) {
  const { def } = track;
  const random = rng(def.seed);
  const put = (type, x, z, scale, extra = {}) => {
    const prop = {
      type,
      x,
      z,
      y: track.surface(x, z),
      scale,
      rot: random() * 6.28,
      variant: random(),
      ...extra,
    };
    track.props.push(prop);
    return prop;
  };
  const addCollider = (prop, radius, height) =>
    track.colliders.push({ x: prop.x, z: prop.z, r: radius, y0: prop.y - 2, y1: prop.y + height });
  const range = ([from, to]) => [
    track.indexOfU(from),
    track.indexOfU(Math.min(to, def.points.length - 0.01)),
  ];
  const side = (i, offset) => {
    const sample = track.at(i);
    return [sample.x + sample.rightX * offset, sample.z + sample.rightZ * offset];
  };
  const free = (x, z, margin) => track.distTo(x, z) > margin && track.pondDist(x, z) > 4;
  return { track, def, random, put, addCollider, range, side, free };
}

// Rừng hoa: thân hoa vừa là cảnh vừa là chướng ngại
function addFlowers({ track, def, random, put, addCollider, range, side }) {
  const [first, last] = range(def.flowers);
  for (let i = first; i < last; i += 1.9) {
    const near = random() < 0.3;
    const sign = random() < 0.5 ? -1 : 1;
    const offset = sign * (near ? 5.5 + random() * 9 : 17 + random() * 26);
    const [x, z] = side(i, offset);
    if (
      track.pondDist(x, z) < 6 ||
      (!near && track.distTo(x, z) < 16) ||
      (near && i < first + 26 && def.flowers[0] === 0)
    )
      continue;
    const height = 9 + random() * 11;
    const flower = put(random() < 0.55 ? 'tulip' : 'daisy', x, z, height);
    if (near) addCollider(flower, 0.75, height * 0.8);
  }
}

function addMushrooms({ track, def, random, put, addCollider, range, side, free }) {
  const [first, last] = range(def.mushrooms);
  for (let i = first; i < last; i += 7) {
    const sample = track.at(i);
    const sign = random() < 0.5 ? -1 : 1;
    const offset = sign * ((sample.tunnel > 0.02 ? 16 : 12) + random() * 24);
    const [x, z] = side(i, offset);
    if (!free(x, z, sample.tunnel > 0.02 ? 14 : 11)) continue;
    const size = 7 + random() * 9;
    const mushroom = put('mushroom', x, z, size);
    addCollider(mushroom, size * 0.22, size);
  }
}

function addCanAndSnails({ track, def, put, addCollider, range, side }) {
  const [first, last] = range(def.can);
  const middle = (first + last) >> 1;
  let [x, z] = side(middle, 24);
  let prop = put('can', x, z, 17, { rot: track.at(middle).yaw + 1 });
  addCollider(prop, 6.5, 15);
  [x, z] = side(middle - 34, -21);
  prop = put('snail', x, z, 9, { rot: track.at(middle - 34).yaw + 2.4 });
  addCollider(prop, 3.6, 8);
  [x, z] = side(middle + 38, 11);
  prop = put('snail', x, z, 7, { rot: track.at(middle + 38).yaw + 0.6 });
  addCollider(prop, 2.8, 6);
}

function addPots({ track, def, random, put, addCollider, range, side }) {
  const [first, last] = range(def.pots);
  for (let i = first, potIndex = 0; i < last; i += 17, potIndex++) {
    const [x, z] = side(i, (potIndex % 2 ? 1 : -1) * (13 + random() * 9));
    if (track.pondDist(x, z) < 8) continue;
    const size = 13 + random() * 6;
    const pot = put('pot', x, z, size);
    addCollider(pot, size * 0.36, size * 0.75);
  }
}

// Lá sen, hoa sen, cỏ nến
function addPondPlants({ track, random, put }) {
  const pond = track.pond;
  for (let i = 0; i < 44; i++) {
    const angle = random() * 6.28;
    const radius = Math.sqrt(random()) * pond.r * 0.86;
    const x = pond.x + Math.cos(angle) * radius;
    const z = pond.z + Math.sin(angle) * radius;
    if (track.pondDist(x, z) > -9) continue;
    const size = 5 + random() * 9;
    put('pad', x, z, size);
    if (random() < 0.5) put('lotus', x + size * 0.12, z, 3.5 + random() * 3.5);
  }
  for (let i = 0; i < 130; i++) {
    const angle = random() * 6.28;
    const radius = pond.r * (0.88 + random() * 0.3);
    const x = pond.x + Math.cos(angle) * radius;
    const z = pond.z + Math.sin(angle) * radius;
    const pondDistance = track.pondDist(x, z);
    if (pondDistance < -7 || pondDistance > 5 || track.distTo(x, z) < 8) continue;
    put('cattail', x, z, 9 + random() * 8);
  }
}

function addBushes({ track, random, put, free }) {
  const { box } = track;
  for (let i = 0; i < 420; i++) {
    const x = lerp(box.x0, box.x1, random());
    const z = lerp(box.z0, box.z1, random());
    if (!free(x, z, 34) || random() < 0.45) continue;
    put('bush', x, z, 11 + random() * 11);
  }
}

// Vành bụi cây quanh khu vườn
function addBorderBushes({ track, random, put }) {
  const { box } = track;
  const perimeter = 2 * (box.x1 - box.x0 + box.z1 - box.z0);
  for (let t = 0; t < perimeter; t += 11) {
    const width = box.x1 - box.x0;
    const depth = box.z1 - box.z0;
    let x;
    let z;
    let along = t;
    if (along < width) [x, z] = [box.x0 + along, box.z0];
    else if ((along -= width) < depth) [x, z] = [box.x1, box.z0 + along];
    else if ((along -= depth) < width) [x, z] = [box.x1 - along, box.z1];
    else [x, z] = [box.x0, box.z1 - (along - width)];
    x += (random() - 0.5) * 9;
    z += (random() - 0.5) * 9;
    if (track.distTo(x, z) > 27) put('bush', x, z, 20 + random() * 15);
  }
}

function addLanterns({ track, random, put, side }) {
  for (let i = 0; i < track.sampleCount; i += 22) {
    if (track.at(i).tunnel > 0.02) continue;
    for (const offset of [-15, 15]) {
      const [x, z] = side(i, offset);
      if (track.distTo(x, z) < 12) continue;
      put('lantern', x, z, 8 + random() * 3);
    }
  }
}

function addBoxes({ track, side }) {
  for (const fraction of [0.13, 0.36, 0.56, 0.78]) {
    const i = fraction * track.sampleCount;
    const BOX_HEIGHT = 5.5;
    for (const lane of [-7.5, -2.5, 2.5, 7.5]) {
      const offset = lane * (track.at(i).halfWidth < 12 ? 0.55 : 1);
      const [x, z] = side(i, offset);
      track.boxes.push({ x, z, y: track.surface(x, z) + BOX_HEIGHT, t: 0 });
    }
  }
}

function addStars({ track, random, side }) {
  for (let group = 0; group < 12; group++) {
    const firstIndex = (0.05 + group / 12) * track.sampleCount;
    const offset = (random() - 0.5) * 16;
    for (let j = 0; j < 5; j++) {
      const sample = track.at(firstIndex + j * 5);
      const [x, z] = side(firstIndex + j * 5, (offset * sample.halfWidth) / 17);
      track.stars.push({ x, z, y: track.surface(x, z) + (4.5 + Math.sin(j * 0.8) * 2.2), t: 0 });
    }
  }
}

function addRings({ track, def, random, side }) {
  const tunnelMiddle = (track.indexOfU(def.tunnel[0]) + track.indexOfU(def.tunnel[1])) / 2;
  for (const i of [
    0.09 * track.sampleCount,
    tunnelMiddle,
    0.47 * track.sampleCount,
    0.66 * track.sampleCount,
    0.88 * track.sampleCount,
  ]) {
    const sample = track.at(i);
    const offset = sample.tunnel > 0.5 ? 0 : (random() - 0.5) * 14;
    const [x, z] = side(i, offset);
    track.rings.push({
      x,
      z,
      y: track.surface(x, z) + (sample.tunnel > 0.5 ? 5.5 : 6 + random() * 3),
      yaw: sample.yaw,
      r: 4.2,
    });
  }
}

export function buildObjects(track) {
  track.props = [];
  track.colliders = [];
  track.boxes = [];
  track.stars = [];
  track.rings = [];
  const placer = createPlacer(track);
  addFlowers(placer);
  addMushrooms(placer);
  addCanAndSnails(placer);
  addPots(placer);
  addPondPlants(placer);
  addBushes(placer);
  addBorderBushes(placer);
  if (track.def.night) addLanterns(placer);
  addBoxes(placer);
  addStars(placer);
  addRings(placer);
}
