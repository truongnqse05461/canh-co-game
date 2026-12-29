import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ASSET_REPORT,
  getModel,
  hasImage,
  imageUrl,
  loadAssets,
  fallbackModels,
} from './assets.js';
import { GameAudio } from './audio.js';
import { ParticleSystem } from './fx.js';
import { makePilot, makePlane } from './planes.js';
import { Post } from './post.js';
import { createFpsOverlay } from './fps.js';
import { AutoQuality, QUALITY_LEVELS, pixelRatio, RESOLUTION_STEPS } from './quality.js';
import { ITEMS, ROSTER } from './roster.js';
import { DT } from './racer.js';
import { Sim } from './sim.js';
import { activeSkill, SKILLS } from './skills.js';
import { clamp, lerp, wrapAngle } from './math.js';
import { Track, TRACKS } from './track.js';
import { worldTime, World } from './world.js';
const $ = (selector, root = document) => root.querySelector(selector);
const ui = $('#ui');
const urlParams = new URLSearchParams(location.search);
const vec3 = (x = 0, y = 0, roll = 0) => new THREE.Vector3(x, y, roll);
const settingsStore = {
  get quality() {
    const value = urlParams.get('q') ?? localStorage.ccQ ?? 'auto';
    return value === 'auto' ? value : clamp(+value || 0, 0, 2);
  },
  set quality(value) {
    urlParams.delete('q');
    localStorage.ccQ = value;
  },
};
const autoQuality = new AutoQuality();
const qualityLevel = () =>
  settingsStore.quality === 'auto' ? autoQuality.level : settingsStore.quality;
const resolutionStep = () => (settingsStore.quality === 'auto' ? autoQuality.step : 0);
const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1400);
const environment = new THREE.PMREMGenerator(renderer).fromScene(
  new RoomEnvironment(),
  0.04,
).texture;
scene.environment = environment;
scene.environmentIntensity = 0.3;
const post = new Post(renderer, scene, camera);
const audio = new GameAudio();
const keys = {};
const press = {};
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
let shadowFrame = 0;
function applyQuality() {
  const level = QUALITY_LEVELS[qualityLevel()];
  resize();
  post.quality(level);
  if (world && world.level !== level) world.quality(level);
  renderer.shadowMap.autoUpdate = level.shadowInterval < 2;
  shadowFrame = 0;
}
const game = {
  state: 'load',
  playerIndex: 0,
  trackId: 'garden',
  mode: 'race',
  difficulty: localStorage.ccDiff || 'normal',
};
let world;
let fx;
let sim;
let views = [];
let stage;
let cameraPosition = vec3(0, 20, -20);
let cameraTarget = vec3();
let cameraYaw = 0;
let shake = 0;
let hurt = 0;
let boostView = 0;
let accumulator = 0;
const face = (def, className = '') =>
  `<div class="face ${className}" style="--k:${def.color}${hasImage('face_' + def.id) ? `;background-image:url(${imageUrl('face_' + def.id)})` : ''}">${hasImage('face_' + def.id) ? '' : def.pilot[0]}</div>`;
const formatTime = (t) =>
  `${Math.floor(t / 60)}'${String(Math.floor(t % 60)).padStart(2, '0')}"${String(Math.floor((t * 100) % 100)).padStart(2, '0')}`;
const setScreen = (markup) => {
  ui.innerHTML = markup;
  ui.querySelectorAll('button').forEach((button) =>
    button.addEventListener('pointerenter', () => audio.play('click', 0.25, 1.4)),
  );
};
const onClick = (selector, handler) =>
  ui.querySelectorAll(selector).forEach((button) =>
    button.addEventListener('click', (event) => {
      audio.play('click', 0.7);
      handler(button, event);
    }),
  );
// ---------- Nhập liệu ----------
addEventListener('keydown', (event) => {
  if (
    ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code) &&
    game.state === 'race'
  )
    event.preventDefault();
  if (!event.repeat) press[event.code] = true;
  keys[event.code] = true;
  if (event.code === 'Escape' && game.state === 'race') pause();
  if (game.state === 'title') showMenu();
});
addEventListener('keyup', (event) => (keys[event.code] = false));
addEventListener('blur', () => {
  for (const code in keys) keys[code] = false;
  if (game.state === 'race' && !urlParams.has('auto')) pause(true);
});
function readInput() {
  const keyboard = keys;
  const gamepad = navigator.getGamepads?.()[0];
  const axis = (index, deadZone = 0.15) => {
    const value = gamepad?.axes[index] || 0;
    return Math.abs(value) > deadZone ? value : 0;
  };
  const isPressed = (i) => gamepad?.buttons[i]?.pressed;
  const previous = readInput.previous || {};
  const now = { roll: isPressed(5), item: isPressed(2), skill: isPressed(3) };
  const justPressed = (name) => now[name] && !previous[name];
  readInput.previous = now;
  const controls = {
    steer: clamp(
      (keyboard.ArrowRight || keyboard.KeyD ? 1 : 0) -
        (keyboard.ArrowLeft || keyboard.KeyA ? 1 : 0) +
        axis(0),
      -1,
      1,
    ),
    pitch: clamp(
      (keyboard.ArrowUp || keyboard.KeyW ? 1 : 0) -
        (keyboard.ArrowDown || keyboard.KeyS ? 1 : 0) -
        axis(1),
      -1,
      1,
    ),
    drift: keyboard.Space || isPressed(0) || isPressed(7) > 0.5,
    fire: keyboard.KeyF || isPressed(1),
    brake: keyboard.KeyX,
    item: press.KeyE || justPressed('item'),
    skill: press.KeyQ || justPressed('skill'),
    roll: press.ShiftLeft || press.ShiftRight || justPressed('roll'),
  };
  for (const code in press) press[code] = false;
  return controls;
}
// ---------- Màn hình ----------
function loadWorld(id) {
  if (world?.track.def.id === id && fx) return;
  world?.dispose();
  fx?.dispose();
  views.forEach((view) => scene.remove(view.obj));
  views = [];
  world = new World(scene, new Track(TRACKS[id]), QUALITY_LEVELS[qualityLevel()]);
  shadowFrame = 0;
  fx = new ParticleSystem(scene);
  scene.environmentIntensity = TRACKS[id].night ? 0.2 : 0.22;
  post.bloom.strength = TRACKS[id].night ? 0.55 : 0.13;
}
function startSim(options) {
  views.forEach((view) => scene.remove(view.obj));
  fx.trails.forEach((trail) => scene.remove(trail.mesh));
  fx.trails = [];
  sim = new Sim(world.track, options);
  views = sim.racers.map((racer) => {
    const view = makePlane(racer.def);
    view.racer = racer;
    view.obj.rotation.order = 'YXZ';
    view.trails = [-1, 1].map(() =>
      fx.trail(racer.isPlayer ? racer.def.color : '#ffffff', racer.isPlayer ? 0.1 : 0.07),
    );
    scene.add(view.obj);
    if (racer.def.id === 'owl') makeFade(view);
    return view;
  });
  accumulator = 0;
}
// Vẽ thử một khung mọi thứ, cả đồ đang ẩn hoặc ngoài tầm nhìn, vào ảnh nháp: nạp sẵn hình và shader để không khựng lúc chúng xuất hiện
function warmUp() {
  const saved = [];
  drawShots();
  shotMeshes.forEach((mesh, i) => {
    mesh.geometry = i % 2 ? chestnutGeometry : seedGeometry;
    mesh.material = i % 2 ? chestnutMaterial : seedMaterial;
    mesh.position.set(0, -500, 0);
  });
  scene.traverse((object) => {
    saved.push([object, object.visible, object.frustumCulled]);
    if (!object.isLight) {
      object.visible = true;
      object.frustumCulled = false;
    }
  });
  const player = sim.player;
  camera.position.set(player.x, player.y + 6, player.z);
  camera.updateMatrixWorld();
  world.update(0, camera, null, sim);
  for (const faded of [true, false]) {
    views.forEach((view) => view.fade?.(faded));
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(post.composer.renderTarget1);
    renderer.render(scene, camera);
  }
  renderer.setRenderTarget(null);
  for (const [object, visible, culled] of saved) {
    object.visible = visible;
    object.frustumCulled = culled;
  }
}
// Màn Đêm: đổi sang bộ vật liệu mờ (warmUp vẽ thử trước cả hai bộ)
function makeFade(view) {
  const swaps = [];
  view.body.traverse((mesh) => {
    if (mesh.isMesh && mesh !== view.prop) {
      const faded = mesh.material.clone();
      faded.transparent = true;
      faded.opacity = 0.35;
      swaps.push([mesh, mesh.material, faded]);
    }
  });
  let isFaded = false;
  view.fade = (x) => {
    if (x !== isFaded) {
      isFaded = x;
      for (const [mesh, solid, faded] of swaps) mesh.material = x ? faded : solid;
    }
  };
}
function startDemo() {
  loadWorld(game.trackId);
  startSim({ player: Math.floor(Math.random() * 8), autopilot: true, laps: 99 });
  sim.count = 0.01;
}
function showTitle() {
  game.state = 'title';
  setScreen(
    `<div class="cover" ${hasImage('title') ? `style="background-image:url(${imageUrl('title')})"` : ''}><div><div class="logo out">Cánh <b>Cỏ</b></div><p class="out">Nhấn phím bất kỳ để bắt đầu</p></div></div>`,
  );
  $('.cover').onclick = showMenu;
}
function clearStage() {
  if (stage) {
    scene.remove(stage.group);
    stage = null;
  }
}
function showMenu() {
  audio.start();
  audio.music('menu');
  clearStage();
  game.state = 'menu';
  game.trackId = 'garden';
  if (!sim || !sim.autopilot || world?.track.def.id !== 'garden' || sim.laps !== 99) startDemo();
  const image = (name) => (hasImage(name) ? `<img src="${imageUrl(name)}" alt="">` : '');
  setScreen(
    `<div class="menu"><div class="logo out">Cánh <b>Cỏ</b></div><div class="sub out">Bé bằng ngọn cỏ, bay khắp khu vườn</div><div class="tr"><button id="how">Cách chơi</button><button id="set">Cài đặt</button></div><div class="modes"><button class="mode" data-m="race" style="background:#ff9f6e">Đua một chặng<small>Tám máy bay, ba vòng, đủ trò bảo bối</small>${image('face_frog') && image('item_honey')}</button><button class="mode" data-m="time" style="background:#86c5ff">Tính giờ<small>Một mình với đồng hồ, phá kỷ lục cũ</small>${image('item_wind')}</button><button class="mode" data-m="tour" style="background:#ffd35c">Giải Vườn Nhà<small>Hai chặng ngày và đêm, cộng điểm</small>${image('item_star')}</button></div></div>`,
  );
  onClick('.mode', (button) => {
    game.mode = button.dataset.m;
    game.tour = null;
    showPlaneSelect();
  });
  onClick('#how', showHelp);
  onClick('#set', showSettings);
}
const openDialog = (markup) => {
  const dialog = document.createElement('div');
  dialog.className = 'dim';
  dialog.innerHTML = `<div class="card">${markup}</div>`;
  ui.append(dialog);
  dialog.querySelectorAll('[data-x]').forEach(
    (button) =>
      (button.onclick = () => {
        audio.play('click');
        dialog.remove();
      }),
  );
  return dialog;
};
const KEYS_HELP = `<div class="keys"><span><kbd>←</kbd> <kbd>→</kbd></span><span>Bẻ lái (hoặc A, D)</span><span><kbd>↑</kbd> <kbd>↓</kbd></span><span>Bay lên, bay xuống (hoặc W, S)</span><kbd>Space</kbd><span>Giữ khi bẻ lái để lượn gắt, thả ra để vọt lên</span><kbd>F</kbd><span>Bắn hạt, trúng nhiều lần sẽ làm đối thủ xoay vòng</span><kbd>E</kbd><span>Dùng bảo bối nhặt từ hộp quà</span><kbd>Q</kbd><span>Tuyệt chiêu khi vòng tím đầy</span><kbd>Shift</kbd><span>Lộn vòng né đòn</span><kbd>Esc</kbd><span>Tạm dừng</span></div>`;
const showHelp = () =>
  openDialog(
    `<h2>Cách chơi</h2>${KEYS_HELP}<div class="btns"><button data-x>Đã hiểu</button></div>`,
  );
const showSettings = () => {
  const dialog = openDialog(
    `<h2>Cài đặt</h2><div class="keys"><span>Nhạc</span><input type="range" min="0" max="1" step=".05" value="${audio.volume.music}" id="vm" aria-label="Âm lượng nhạc"><span>Hiệu ứng</span><input type="range" min="0" max="1" step=".05" value="${audio.volume.sfx}" id="vs" aria-label="Âm lượng hiệu ứng"><span>Đồ họa</span><div class="btns" style="margin:0">${[['auto', 'Tự động'], ...QUALITY_LEVELS.map((level, i) => [i, level.name])].map(([i, name]) => `<button data-q="${i}">${name}</button>`).join('')}</div></div><div class="btns"><button data-x>Xong</button></div>`,
  );
  dialog.querySelector('#vm').oninput = (event) => {
    audio.volume.music = +event.target.value;
    audio.apply();
  };
  dialog.querySelector('#vs').oninput = (event) => {
    audio.volume.sfx = +event.target.value;
    audio.apply();
  };
  const buttons = [...dialog.querySelectorAll('[data-q]')];
  const refresh = () =>
    buttons.forEach((button) => {
      const selected = button.dataset.q === String(settingsStore.quality);
      button.setAttribute('aria-pressed', selected);
      button.style.cssText = selected ? 'background:#1fae86;color:#fff' : '';
    });
  refresh();
  buttons.forEach(
    (button) =>
      (button.onclick = () => {
        audio.play('click');
        settingsStore.quality = button.dataset.q;
        if (settingsStore.quality === 'auto') autoQuality.begin();
        applyQuality();
        refresh();
      }),
  );
};
function showPlaneSelect() {
  game.state = 'pick';
  views.forEach((view) => (view.obj.visible = false));
  buildStage();
  setScreen(
    `<div class="ttl out">Chọn máy bay</div><div class="card stat"></div><div class="pick">${ROSTER.map((def, i) => `<button data-i="${i}">${face(def)}${def.plane}</button>`).join('')}</div><button class="bl" id="bk">Quay lại</button><button class="brt pri" id="ok">Chọn chiếc này</button>`,
  );
  const select = (i) => {
    game.playerIndex = i;
    const def = ROSTER[i];
    ui.querySelectorAll('.pick button').forEach((button, index) =>
      button.classList.toggle('on', index === i),
    );
    $('.stat').innerHTML =
      `<div class="hd">${face(def)}<div><h2>${def.plane}</h2><small>${def.pilot} · ${def.trait}</small></div></div>${['Tốc độ', 'Tăng tốc', 'Bẻ lái', 'Lượn gắt', 'Sức nặng'].map((label, statIndex) => `<div class="row"><span>${label}</span>${[1, 2, 3, 4, 5].map((level) => `<i class="${level <= def.stats[statIndex] ? 'on' : ''}"></i>`).join('')}</div>`).join('')}<div class="skill"><b>${def.skill}</b><br>${def.skillDesc}</div>`;
    setStagePlane(i);
  };
  onClick('.pick button', (button) => select(+button.dataset.i));
  onClick('#bk', () => {
    views.forEach((view) => (view.obj.visible = true));
    showMenu();
  });
  onClick('#ok', () => (game.mode === 'tour' ? startRace('garden') : showTrackSelect()));
  select(game.playerIndex);
}
function buildStage() {
  clearStage();
  const track = world.track;
  const isFree = (sample) =>
    sample.tunnel < 0.01 &&
    track.colliders.every(
      (collider) => Math.hypot(collider.x - sample.x, collider.z - sample.z) > 15 + collider.r,
    );
  const firstIndex =
    [...Array(200).keys()].find((i) => isFree(track.at(i + 20)) && isFree(track.at(i + 8))) ?? 60;
  const spot = track.at(firstIndex + 20);
  const group = new THREE.Group();
  const y = track.surface(spot.x, spot.z);
  group.position.set(spot.x, y, spot.z);
  group.rotation.y = 1.75;
  scene.add(group); /* quay sân khấu để mặt trời ở phía sau camera */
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
  const state = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 4.4, 48), [
    new THREE.MeshStandardMaterial({ color: '#7a4a28', roughness: 1 }),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 }),
    new THREE.MeshStandardMaterial(),
  ]);
  state.position.set(0, 1.4, 0);
  state.castShadow = state.receiveShadow = true;
  group.add(state);
  const bigMushroom = getModel('mushroom', fallbackModels.mushroom);
  bigMushroom.scale.setScalar(9.5);
  bigMushroom.position.set(7.4, -0.3, 5.5);
  group.add(bigMushroom);
  const smallMushroom = getModel('mushroom', fallbackModels.mushroom);
  smallMushroom.scale.setScalar(6);
  smallMushroom.position.set(-10.5, -0.3, 6);
  group.add(smallMushroom);
  stage = { group };
}
function setStagePlane(i) {
  if (stage.plane) {
    stage.group.remove(stage.plane.obj, stage.pilot.obj);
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
  stage.group.add(plane.obj, pilot.obj);
  Object.assign(stage, { plane, pilot, time: 0 });
  pilot.play?.('Wave', true);
  audio.play('pop', 0.5);
}
function showTrackSelect() {
  game.state = 'track';
  const isRecord = (id) => localStorage['ccBest_' + id];
  setScreen(
    `<div class="ttl out">Chọn đường đua</div><div class="tracks">${Object.values(TRACKS)
      .map(
        (track) =>
          `<button class="card tcard" data-t="${track.id}">${hasImage('track_' + track.id) ? `<img src="${imageUrl('track_' + track.id)}" alt="">` : `<div class="ph" style="background:${track.night ? 'linear-gradient(#1b1f63,#3f8f7a)' : 'linear-gradient(#6cc0ff,#a5dd4a)'}"></div>`}<h3>${track.name}</h3><p>${track.desc}</p><p><b>${isRecord(track.id) ? 'Kỷ lục: ' + formatTime(+isRecord(track.id)) : 'Chưa có kỷ lục'}</b></p></button>`,
      )
      .join('')}</div><div class="seg">${[
      ['easy', 'Dạo chơi'],
      ['normal', 'Đua thật'],
      ['hard', 'Cao thủ'],
    ]
      .map(([key, name]) => `<button data-d="${key}">${name}</button>`)
      .join(
        '',
      )}</div><button class="bl" id="bk">Quay lại</button><button class="brt pri" id="ok">Cất cánh</button>`,
  );
  const refresh = () => {
    ui.querySelectorAll('.tcard').forEach((button) =>
      button.classList.toggle('on', button.dataset.t === game.pickedTrack),
    );
    ui.querySelectorAll('.seg button').forEach((button) =>
      button.classList.toggle('on', button.dataset.d === game.difficulty),
    );
  };
  game.pickedTrack ||= 'garden';
  onClick('.tcard', (button) => {
    game.pickedTrack = button.dataset.t;
    refresh();
  });
  onClick('.seg button', (button) => {
    game.difficulty = localStorage.ccDiff = button.dataset.d;
    refresh();
  });
  onClick('#bk', showPlaneSelect);
  onClick('#ok', () => startRace(game.pickedTrack));
  refresh();
}
function startRace(id) {
  clearStage();
  autoQuality.race(false);
  autoQuality.begin();
  applyQuality();
  for (const code in press) press[code] = false;
  game.trackId = id;
  loadWorld(id);
  startSim({
    player: game.playerIndex,
    mode: game.mode === 'time' ? 'time' : 'race',
    difficulty: game.difficulty,
    laps: +(urlParams.get('laps') || 3),
    autopilot: urlParams.has('auto'),
    seed: +urlParams.get('seed') || Date.now() & 65535,
  });
  warmUp();
  game.state = 'intro';
  game.introTime = 0;
  game.finishElapsed = 0;
  audio.music('race');
  const track = TRACKS[id];
  setScreen(
    `<div class="intro out"><u>${game.mode === 'tour' ? 'Chặng ' + (id === 'garden' ? 1 : 2) : game.mode === 'time' ? 'Tính giờ' : 'Đua một chặng'}</u>${track.name}<small>${track.desc}<br>Nhấn Space để bỏ qua</small></div>`,
  );
  warmHud();
}
const hudHtml = () => {
  const def = sim.player.def;
  return `<div class="hud"><div class="slot"><div class="it"></div><div class="sk">${face(def)}<kbd>Q</kbd></div><div class="iname out"></div></div><div class="say"></div><div class="ord">${sim.racers.map((racer) => face(racer.def, racer.isPlayer ? 'me' : '')).join('')}</div><div class="lap out"></div><div class="feed"></div><div class="rank"><div class="n out"></div><div class="i out"></div></div><canvas class="map" width="360" height="360"></canvas><div class="gauge"><i><b></b></i><i><b></b></i></div><div class="card tip">Giữ Space khi bẻ lái để lượn gắt · F bắn · E bảo bối · Q tuyệt chiêu · Shift lộn vòng</div><div class="note out"></div><div class="aim"></div><div class="ret"></div></div>`;
};
// Vẽ sẵn bảng thông tin gần như trong suốt ở màn giới thiệu: chữ viền dày vẽ lần đầu làm Chrome khựng khoảng 70 ms
function warmHud() {
  const holder = document.createElement('div');
  const digits = '0123456789';
  holder.style.cssText = 'inset:0;opacity:.01';
  holder.setAttribute('aria-hidden', 'true');
  holder.innerHTML = hudHtml();
  ui.append(holder);
  const fill = (selector, markup, className) => {
    const element = $(selector, holder);
    element.innerHTML = markup;
    if (className) element.className += ' ' + className;
  };
  fill('.rank .n', '4<small>/8</small>', 'r1');
  fill('.rank .i', `★ ${digits}<br>km/h`);
  fill('.lap', `VÒNG <b>${digits}</b>/3<br>${formatTime(0)}`);
  fill('.iname', 'Hạt Dẻ Ba Nhịp');
  fill(
    '.it',
    `${hasImage('item_chestnut') ? `<img src="${imageUrl('item_chestnut')}" alt="">` : ''}<em class="out">×3</em><kbd>E</kbd>`,
    'has',
  );
  fill('.feed', '<div>Bạn dùng Mật Ong</div>');
  fill('.note', 'Vòng gió!', 'on');
  fill('.say', `${face(ROSTER[0])}<div><small>Bạn</small>Coi chừng!</div>`, 'on');
  holder.insertAdjacentHTML(
    'beforeend',
    `<div class="big out" style="position:absolute">BAY! ${digits}</div>`,
  );
}
function startHud() {
  game.state = 'race';
  setScreen(hudHtml());
  hudElements = {
    item: $('.it'),
    skill: $('.sk'),
    itemName: $('.iname'),
    say: $('.say'),
    order: [...ui.querySelectorAll('.ord .face')],
    lap: $('.lap'),
    feed: $('.feed'),
    rank: $('.rank .n'),
    info: $('.rank .i'),
    map: $('.map').getContext('2d'),
    gauges: [...ui.querySelectorAll('.gauge b')],
    tip: $('.tip'),
    note: $('.note'),
    aim: $('.aim'),
    reticle: $('.ret'),
    last: {},
  };
  const track = world.track;
  const box = track.box;
  const scale = 320 / Math.max(box.x1 - box.x0 - 70, box.z1 - box.z0 - 70);
  const centerX = (box.x0 + box.x1) / 2;
  const centerZ = (box.z0 + box.z1) / 2;
  hudElements.toMap = (x, roll) => [180 - (x - centerX) * scale, 180 - (roll - centerZ) * scale];
}
let hudElements;
const say = (racer) => {
  const bubble = hudElements?.say;
  if (!bubble || game.nextSayTime > worldTime.value) return;
  game.nextSayTime = worldTime.value + 6;
  bubble.innerHTML = `${face(racer.def)}<div><small>${racer.def.pilot}</small>${racer.def.lines[(Math.random() * 2) | 0]}</div>`;
  bubble.classList.add('on');
  setTimeout(() => bubble.classList.remove('on'), 2600);
};
const feed = (text) => {
  if (!hudElements) return;
  const line = document.createElement('div');
  line.textContent = text;
  hudElements.feed.append(line);
  if (hudElements.feed.children.length > 4) hudElements.feed.firstChild.remove();
  setTimeout(() => line.remove(), 3400);
};
const note = (text) => {
  if (!hudElements) return;
  hudElements.note.textContent = text;
  hudElements.note.classList.add('on');
  clearTimeout(note.timer);
  note.timer = setTimeout(() => hudElements.note.classList.remove('on'), 1100);
};
const showBanner = (text, color = '') => {
  const banner = document.createElement('div');
  banner.className = 'big out a';
  banner.style.color = color;
  banner.textContent = text;
  if (String(text).length > 5) banner.style.fontSize = '7.5rem';
  ui.append(banner);
  setTimeout(() => banner.remove(), 900);
};
function updateHud() {
  const player = sim.player;
  const last = hudElements.last;
  const update = (key, value, apply) => {
    if (last[key] !== value) {
      last[key] = value;
      apply(value);
    }
  };
  const racerCount = sim.racers.length;
  update('rk', player.rank, (rank) => {
    hudElements.rank.innerHTML = racerCount > 1 ? `${rank}<small>/${racerCount}</small>` : '';
    hudElements.rank.className = 'n out r' + rank;
  });
  update(
    'inf',
    `${player.stars}|${Math.round((player.speed * 4.6) / 2)}`,
    () =>
      (hudElements.info.innerHTML = `★ ${player.stars}<br>${Math.round(player.speed * 4.6)} km/h`),
  );
  update(
    'lap',
    `${Math.min(sim.laps, Math.max(1, player.lap + 1))}|${formatTime(sim.time)}`,
    () =>
      (hudElements.lap.innerHTML = `VÒNG <b>${Math.min(sim.laps, Math.max(1, player.lap + 1))}</b>/${sim.laps}<br>${formatTime(player.finished || sim.time)}`),
  );
  update('it', player.item + player.itemCount, () => {
    const item = ITEMS[player.item];
    hudElements.item.className = 'it' + (item ? ' has' : '');
    hudElements.item.innerHTML = item
      ? (hasImage('item_' + player.item)
          ? `<img src="${imageUrl('item_' + player.item)}" alt="">`
          : `<div class="face" style="--k:${item.color}">${item.name[0]}</div>`) +
        (player.itemCount > 1 ? `<em class="out">×${player.itemCount}</em>` : '') +
        '<kbd>E</kbd>'
      : '';
    hudElements.itemName.textContent = item?.name || '';
  });
  hudElements.skill.style.setProperty('--p', player.skill * 100);
  hudElements.skill.classList.toggle('full', player.skill >= 1);
  hudElements.gauges[0].style.width = player.drift * 100 + '%';
  hudElements.gauges[1].style.width =
    clamp(Math.max(player.boost / 2, player.skillTime / SKILLS[player.def.id].duration), 0, 1) *
      100 +
    '%';
  hudElements.tip.style.opacity = sim.time < 14 ? 1 : 0;
  hudElements.tip.style.background = '';
  sim.racers.forEach(
    (racer, i) => (hudElements.order[i].style.top = (racer.rank - 1) * 3.5 + 'rem'),
  );
  const map = hudElements.map;
  const track = world.track;
  map.clearRect(0, 0, 360, 360);
  map.lineJoin = 'round';
  for (const [lineWidth, color] of [
    [20, '#2b1d14'],
    [11, '#fff'],
  ]) {
    map.lineWidth = lineWidth;
    map.strokeStyle = color;
    map.beginPath();
    for (let i = 0; i < track.sampleCount; i += 9)
      map.lineTo(...hudElements.toMap(track.samples[i].x, track.samples[i].z));
    map.closePath();
    map.stroke();
  }
  for (const racer of [...sim.racers].sort((left, right) => left.isPlayer - right.isPlayer)) {
    const [x, y] = hudElements.toMap(racer.x, racer.z);
    map.fillStyle = racer.def.color;
    map.strokeStyle = racer.isPlayer ? '#fff' : '#2b1d14';
    map.lineWidth = racer.isPlayer ? 5 : 3;
    map.beginPath();
    map.arc(x, y, racer.isPlayer ? 13 : 8, 0, 7);
    map.fill();
    map.stroke();
  }
  const placeAt = (element, x, y, roll) => {
    const projected = vec3(x, y, roll).project(camera);
    const visible = projected.z < 1 && Math.abs(projected.x) < 1;
    element.style.display = visible ? '' : 'none';
    if (visible) {
      element.style.left = (projected.x + 1) * 50 + '%';
      element.style.top = (1 - projected.y) * 50 + '%';
    }
  };
  const cosPitch = Math.cos(player.pitch);
  placeAt(
    hudElements.aim,
    player.x + Math.sin(player.yaw) * 45 * cosPitch,
    player.y + Math.sin(player.pitch) * 45,
    player.z + Math.cos(player.yaw) * 45 * cosPitch,
  );
  const target = sim.target(player, 95);
  target && !player.finished
    ? placeAt(hudElements.reticle, target.x, target.y, target.z)
    : (hudElements.reticle.style.display = 'none');
}
function pause(automatic) {
  if ($('.dim')) {
    if (!automatic) {
      $('.dim').remove();
      game.state = 'race';
    }
    return;
  }
  game.state = 'pause';
  audio.engine(false);
  const dialog = openDialog(
    `<h2>Tạm dừng</h2>${KEYS_HELP}<div class="btns"><button class="pri" id="r">Bay tiếp</button><button id="a">Đua lại</button><button id="m">Về màn hình chính</button></div>`,
  );
  dialog.querySelector('#r').onclick = () => {
    dialog.remove();
    game.state = 'race';
  };
  dialog.querySelector('#a').onclick = () => startRace(game.trackId);
  dialog.querySelector('#m').onclick = showMenu;
}
function results() {
  game.state = 'result';
  audio.engine(false);
  audio.music('menu');
  const player = sim.player;
  const TOUR_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
  const standings = [...sim.racers].sort(
    (left, right) =>
      (left.finished || 1e6 - left.progress) - (right.finished || 1e6 - right.progress),
  );
  const firstTime = standings[0].finished;
  const recordKey = 'ccBest_' + game.trackId;
  const isRecord =
    player.finished &&
    (!localStorage[recordKey] || player.finished < +localStorage[recordKey]) &&
    sim.laps === 3;
  if (isRecord) localStorage[recordKey] = player.finished;
  let last = false;
  if (game.mode === 'tour') {
    game.tour ||= {};
    standings.forEach(
      (racer, i) => (game.tour[racer.def.id] = (game.tour[racer.def.id] || 0) + TOUR_POINTS[i]),
    );
    last = game.trackId === 'night';
  }
  const finalStandings = last
    ? [...standings].sort((left, right) => game.tour[right.def.id] - game.tour[left.def.id])
    : standings;
  const playerRank = finalStandings.indexOf(player) + 1;
  const solo = standings.length === 1;
  setScreen(
    `<div class="res"><div class="h out">${solo ? formatTime(player.finished) : last ? 'Chung cuộc: hạng ' + playerRank : 'Hạng ' + playerRank}<small>${isRecord ? 'Kỷ lục mới!' : solo ? 'Kỷ lục: ' + formatTime(+localStorage[recordKey] || player.finished) : playerRank === 1 ? 'Vô địch khu vườn!' : playerRank < 4 ? 'Lên bục rồi!' : 'Lần sau sẽ nhanh hơn!'}</small></div><ol>${solo ? '' : finalStandings.map((racer, i) => `<li class="${racer === player ? 'me' : ''}" style="animation-delay:${i * 0.06}s"><span>${i + 1}</span>${face(racer.def)}<span>${racer === player ? 'Bạn' : racer.def.pilot}<small>${racer.def.plane}</small></span><span>${game.mode === 'tour' ? game.tour[racer.def.id] + ' điểm' : !racer.finished ? 'Đang bay' : racer === standings[0] ? formatTime(racer.finished) : '+' + (racer.finished - firstTime).toFixed(2)}</span></li>`).join('')}</ol><button class="bl" id="m">Màn hình chính</button><button class="brt pri" id="n">${game.mode === 'tour' && !last ? 'Chặng tiếp theo' : 'Đua lại'}</button></div>`,
  );
  onClick('#m', showMenu);
  onClick('#n', () => {
    if (game.mode === 'tour') {
      if (last) game.tour = null;
      startRace(last ? 'garden' : 'night');
    } else startRace(game.trackId);
  });
}
// ---------- Sự kiện từ mô phỏng ----------
function handleRaceEvents() {
  const live = game.state === 'race';
  const player = sim.player;
  for (const event of sim.drain()) {
    const racer = event.racer;
    const isMe = racer === player && live;
    const source = event.shot || event.pickup || racer;
    const distance = source
      ? Math.hypot(source.x - camera.position.x, source.z - camera.position.z)
      : 0;
    const volume = isMe ? 1 : live ? clamp(1 - distance / 70, 0, 0.6) : 0;
    const vx = racer ? Math.sin(racer.yaw) * racer.speed : 0;
    const vz = racer ? Math.cos(racer.yaw) * racer.speed : 0;
    const near = distance < 130;
    if (event.type === 'count') {
      showBanner(event.number);
      audio.play('count');
    }
    if (event.type === 'go') {
      if (game.state !== 'menu') {
        showBanner('BAY!', '#fff');
        audio.play('go');
      }
    }
    if (event.type === 'star') {
      near &&
        fx.burst(event.pickup.x, event.pickup.y, event.pickup.z, 9, 7, {
          color: ['#ffd84a', '#fff3a8'],
          shape: 1,
          startSize: 1.3,
          endSize: 0.2,
          life: 0.6,
        });
      audio.play('star', volume * 0.55, 1 + racer.stars * 0.05);
    }
    if (event.type === 'box') {
      near &&
        fx.burst(event.pickup.x, event.pickup.y, event.pickup.z, 22, 13, {
          color: ['#ff7a5c', '#ffd23c', '#5cc8ff', '#7be07b', '#ffffff'],
          shape: 2,
          startSize: 0.75,
          endSize: 0.4,
          gravity: 10,
          life: 1,
        });
      audio.play('box', volume * 0.8);
    }
    if (event.type === 'ring') {
      for (let i = 0; i < 26 && near; i++) {
        const angle = (i / 26) * 6.283;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        fx.add(racer.x, racer.y, racer.z, {
          color: i % 2 ? '#8fe6ff' : '#ffffff',
          shape: 1,
          vx: -Math.cos(racer.yaw) * cos * 13 + vx * 0.8,
          vy: sin * 13,
          vz: Math.sin(racer.yaw) * cos * 13 + vz * 0.8,
          startSize: 1.5,
          endSize: 0.2,
          life: 0.7,
        });
      }
      audio.play('ring', volume);
      if (isMe) note('Vòng gió!');
    }
    if (event.type === 'driftboost') {
      near &&
        fx.burst(racer.x, racer.y, racer.z, 14, 6, {
          color: ['#ff9d2e', '#ffe27a'],
          shape: 1,
          startSize: 2,
          endSize: 0.3,
          life: 0.5,
          vx: vx * 0.4,
          vz: vz * 0.4,
        });
      audio.play('boost', volume * 0.7, 1.2);
    }
    if (event.type === 'charge' && isMe) audio.play('pop', 0.4, 1.5);
    if (event.type === 'hit') {
      near &&
        (fx.burst(racer.x, racer.y, racer.z, 22, 11, {
          color: ['#ffffff', '#f3ead8'],
          startSize: 1.4,
          endSize: 3.6,
          life: 0.8,
          drag: 3,
          vx: vx * 0.3,
          vz: vz * 0.3,
        }),
        fx.burst(racer.x, racer.y, racer.z, 14, 16, {
          color: ['#ffd23c', '#ff6b4a'],
          shape: 1,
          startSize: 2.4,
          endSize: 0.2,
          life: 0.6,
        }));
      audio.play('hit', volume);
      if (isMe) {
        shake = 1;
        hurt = 1;
        note('Trúng đòn rồi!');
      } else if (event.by === player && live) note('Bắn trúng ' + racer.def.pilot + '!');
      if (live && event.by && event.by !== racer) {
        feed(
          `${event.by === player ? 'Bạn' : event.by.def.pilot} hạ ${racer === player ? 'bạn' : racer.def.pilot}`,
        );
        if (event.by !== player && distance < 60) say(event.by);
      }
    }
    if (event.type === 'burn') {
      near &&
        fx.burst(racer.x, racer.y, racer.z, 18, 8, {
          color: ['#ff6a1f', '#ffd23c', '#5a4a44'],
          startSize: 1.3,
          endSize: 2.4,
          life: 0.7,
          drag: 2.5,
          vx: vx * 0.4,
          vz: vz * 0.4,
        });
      audio.play('hit', volume * 0.6, 1.3);
      if (isMe) note('Bỏng đuôi rồi!');
      else if (event.by === player && live) note(racer.def.pilot + ' dính lửa!');
    }
    if (event.type === 'push') {
      near &&
        fx.burst(racer.x, racer.y, racer.z, 10, 9, {
          color: '#dff6ff',
          startSize: 0.8,
          endSize: 2,
          life: 0.5,
          vx,
          vz,
        });
      if (isMe) {
        shake = Math.max(shake, 0.6);
        note('Bị sóng đẩy!');
      }
    }
    if (event.type === 'ping') {
      near &&
        fx.burst(racer.x, racer.y, racer.z, 4, 6, {
          color: '#fff2a0',
          shape: 1,
          startSize: 1.2,
          endSize: 0.1,
          life: 0.3,
          vx,
          vz,
        });
      audio.play('bonk', volume * 0.35, 1.8);
      if (isMe) shake = Math.max(shake, 0.2);
    }
    if (event.type === 'boom' && near)
      fx.burst(
        event.shot.x,
        event.shot.y,
        event.shot.z,
        event.shot.kind === 'seed' ? 3 : 18,
        event.shot.kind === 'seed' ? 4 : 12,
        {
          color: ['#ffd9a0', '#ffffff'],
          startSize: 0.5,
          endSize: event.shot.kind === 'seed' ? 0.9 : 2.8,
          life: 0.5,
        },
      );
    if (event.type === 'dirt' && near)
      fx.burst(event.shot.x, event.shot.y + 0.4, event.shot.z, 5, 5, {
        color: ['#8a5a30', '#6fae3a'],
        startSize: 0.5,
        endSize: 0.8,
        gravity: 9,
        life: 0.5,
        vy: 4,
      });
    if (event.type === 'fire') audio.play('fire', volume * 0.35);
    if (event.type === 'bonk') {
      near &&
        fx.burst(racer.x, racer.y, racer.z, 12, 8, {
          color: ['#9fdc4a', '#ffffff', '#ffd23c'],
          shape: 2,
          startSize: 0.6,
          endSize: 0.5,
          gravity: 9,
          life: 0.8,
        });
      audio.play('bonk', volume);
      if (isMe) {
        shake = Math.max(shake, 0.6);
        note('Ối, vướng rồi!');
      }
    }
    if (event.type === 'bump') {
      audio.play('bonk', volume * 0.5, 1.3);
      if (isMe || event.other === player) shake = Math.max(shake, 0.25);
    }
    if (event.type === 'use') {
      if (live && event.item !== 'bubble')
        feed(`${isMe ? 'Bạn' : racer.def.pilot} dùng ${ITEMS[event.item].name}`);
      audio.play(
        event.item === 'honey' || event.item === 'wind'
          ? 'boost'
          : event.item === 'bubble'
            ? 'pop'
            : 'fire',
        volume,
        0.8,
      );
    }
    if (event.type === 'skill') {
      near &&
        fx.burst(racer.x, racer.y, racer.z, 34, 15, {
          color: [racer.def.color, '#ffffff'],
          shape: 1,
          startSize: 3,
          endSize: 0.3,
          life: 0.9,
          vx: vx * 0.6,
          vz: vz * 0.6,
        });
      near && skillStart(racer, vx, vz);
      audio.play('skill', volume);
      if (isMe) showBanner(racer.def.skill + '!', racer.def.color);
      else if (live) feed(`${racer.def.pilot} tung ${racer.def.skill}`);
    }
    if (event.type === 'pop') {
      near &&
        fx.burst(racer.x, racer.y, racer.z, 20, 10, {
          color: ['#bff0ff', '#ffd6f4'],
          shape: 3,
          startSize: 0.5,
          endSize: 1.5,
          life: 0.6,
        });
      audio.play('pop', volume);
      if (isMe) note('Khiên vỡ rồi!');
    }
    if (event.type === 'sneeze') {
      near &&
        fx.burst(racer.x, racer.y, racer.z, 26, 9, {
          color: ['#ffe45c', '#ffd02e', '#fff3b0'],
          startSize: 1.2,
          endSize: 3,
          life: 1,
          drag: 2.5,
        });
      audio.play('hit', volume * 0.6, 1.4);
      if (isMe) note('Hắt xì! Phấn hoa!');
    }
    if (event.type === 'roll') audio.play('roll', volume * 0.6);
    if (event.type === 'lap' && isMe) {
      audio.play('lap');
      showBanner(racer.lap === sim.laps - 1 ? 'Vòng cuối!' : 'Vòng ' + (racer.lap + 1), '#fff');
    }
    if (event.type === 'finish' && isMe) {
      audio.play('win');
      showBanner(sim.racers.length > 1 ? 'Hạng ' + racer.rank : 'Về đích!');
      game.finishElapsed = 1e-3;
      racer.pilotCheer = true;
      for (let i = 0; i < 90; i++)
        fx.add(
          racer.x + (Math.random() - 0.5) * 30,
          racer.y + 10 + Math.random() * 12,
          racer.z + (Math.random() - 0.5) * 30 + vz * 0.5,
          {
            color: ['#ff5c5c', '#ffd23c', '#5cc8ff', '#7be07b', '#c58bff'][i % 5],
            shape: 2,
            startSize: 0.8,
            endSize: 0.8,
            gravity: 3,
            life: 4,
            vx: vx * 0.5,
            vz: vz * 0.5,
          },
        );
    }
  }
}
// ---------- Hình ảnh tuyệt chiêu ----------
const burstRing = (racer, count, speed, options, vx = 0, vz = 0) => {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * 6.283;
    fx.add(racer.x, racer.y, racer.z, {
      ...options,
      vx: Math.cos(angle) * speed + vx,
      vz: Math.sin(angle) * speed + vz,
    });
  }
};
function skillStart(racer, vx, vz) {
  const id = racer.def.id;
  if (id === 'frog')
    burstRing(
      racer,
      30,
      14,
      { color: '#bff3ff', startSize: 0.8, endSize: 2, life: 0.7, drag: 2 },
      vx * 0.5,
      vz * 0.5,
    );
  if (id === 'duck')
    for (const [speed, color] of [
      [34, '#ffffff'],
      [24, '#9fe0ff'],
    ])
      burstRing(
        racer,
        44,
        speed,
        { color: color, startSize: 1.4, endSize: 3, life: 0.75, drag: 1.2 },
        vx,
        vz,
      );
  if (id === 'panda')
    burstRing(
      racer,
      26,
      9,
      { color: '#7fd14a', shape: 2, startSize: 1, endSize: 0.8, life: 0.8, vy: 3, gravity: 4 },
      vx * 0.8,
      vz * 0.8,
    );
  if (id === 'rabbit')
    fx.burst(racer.x - Math.sin(racer.yaw) * 2, racer.y, racer.z - Math.cos(racer.yaw) * 2, 40, 9, {
      color: ['#ff7a1a', '#ffc13c', '#fff0c0'],
      startSize: 2.6,
      endSize: 0.4,
      life: 0.7,
      vx: vx * 0.3,
      vz: vz * 0.3,
    });
}
function skillLoop(racer, sin, cos) {
  const id = racer.def.id;
  const t = worldTime.value;
  const jitter = () => Math.random() - 0.5;
  const addAt = (side, forward, up, options) =>
    fx.add(
      racer.x + cos * side + sin * forward,
      racer.y + up,
      racer.z - sin * side + cos * forward,
      {
        vx: sin * racer.speed * 0.6,
        vz: cos * racer.speed * 0.6,
        ...options,
      },
    );
  if (id === 'cat')
    for (const k of [-1, 1])
      addAt(k * 1.9, -0.5, jitter() * 0.4, {
        color: Math.random() < 0.5 ? '#ffd23c' : '#ff5a3c',
        vy: 2 + Math.random() * 3,
        gravity: 10,
        startSize: 1,
        endSize: 0.3,
        life: 0.5,
      });
  if (id === 'owl' && Math.random() < 0.7)
    addAt(jitter() * 4.5, jitter() * 4, jitter() * 3, {
      color: Math.random() < 0.6 ? '#b79bff' : '#fff3b0',
      shape: 1,
      vx: sin * racer.speed * 0.9,
      vz: cos * racer.speed * 0.9,
      startSize: 1.3,
      endSize: 0.2,
      life: 0.6,
    });
  if (id === 'hedgehog')
    for (let i = 0; i < 5; i++) {
      const angle = t * 16 + i * 1.2566;
      addAt(Math.cos(angle) * 2.7, 0, Math.sin(angle) * 2.7, {
        color: i % 2 ? '#ffd08a' : '#c9753a',
        shape: 1,
        vx: sin * racer.speed,
        vz: cos * racer.speed,
        startSize: 1.9,
        endSize: 0.5,
        life: 0.14,
      });
    }
  if (id === 'panda')
    for (let i = 0; i < 2; i++)
      addAt(jitter() * 5, 1 + jitter() * 3, jitter() * 3, {
        color: Math.random() < 0.5 ? '#7fd14a' : '#3f9f4a',
        shape: 2,
        vx: sin * racer.speed * 0.8 + jitter() * 4,
        vz: cos * racer.speed * 0.8 + jitter() * 4,
        gravity: 2,
        startSize: 0.7,
        endSize: 0.6,
        life: 0.8,
      });
}
// ---------- Khung hình ----------
const chestnutGeometry = new THREE.IcosahedronGeometry(0.75, 1);
const chestnutMaterial = new THREE.MeshStandardMaterial({ color: '#8a4a20', roughness: 0.4 });
const seedGeometry = new THREE.SphereGeometry(0.2, 8, 6).scale(1, 1, 3);
const seedMaterial = new THREE.MeshBasicMaterial({ color: '#fff1a0' });
const shotMeshes = [];
function drawShots() {
  while (shotMeshes.length < 60) {
    const mesh = new THREE.Mesh(seedGeometry, seedMaterial);
    mesh.visible = false;
    scene.add(mesh);
    shotMeshes.push(mesh);
  }
  shotMeshes.forEach((mesh, i) => {
    const shot = sim.shots[i];
    mesh.visible = !!shot && shot.kind !== 'wind';
    if (!shot) return;
    mesh.geometry = shot.kind === 'nut' ? chestnutGeometry : seedGeometry;
    mesh.material = shot.kind === 'nut' ? chestnutMaterial : seedMaterial;
    mesh.position.set(shot.x, shot.y, shot.z);
    mesh.rotation.set(shot.kind === 'nut' ? worldTime.value * 12 : -shot.pitch, shot.yaw, 0, 'YXZ');
    if (shot.kind === 'nut')
      fx.add(shot.x, shot.y, shot.z, { color: '#ffd9a8', startSize: 0.8, endSize: 1.6, life: 0.5 });
    if (shot.kind === 'wind')
      for (let k = 0; k < 3; k++) {
        const angle = worldTime.value * 14 + k * 2.1;
        fx.add(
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
  for (const cloud of sim.clouds)
    if (cloud.kind === 'fire') {
      if (
        Math.random() < 0.45 &&
        (cloud.x - camera.position.x) ** 2 + (cloud.z - camera.position.z) ** 2 < 14000
      )
        fx.add(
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
      fx.add(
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
function drawViews(dt) {
  const time = worldTime.value;
  for (const view of views) {
    const racer = view.racer;
    const object = view.obj;
    const skill = activeSkill(racer);
    const push = racer.boost > 0 || skill;
    view.fade?.(!!skill);
    object.position.set(racer.x, racer.y + Math.sin(time * 3 + racer.slot) * 0.07, racer.z);
    object.rotation.set(
      -racer.pitch * 0.9 -
        (skill?.ghost ? Math.cos(Math.PI * (1 - racer.skillTime / skill.duration)) * 0.6 : 0),
      racer.yaw + (racer.drifting ? -racer.steer * 0.28 : 0),
      0,
    );
    let roll = racer.roll;
    if (racer.barrel > 0) roll += racer.barrelDir * (1 - racer.barrel / 0.62) * 6.283;
    if (racer.spin > 0) {
      roll += (1 - racer.spin) * 12.56;
    }
    view.body.rotation.z = roll;
    view.body.rotation.y = racer.spin > 0 ? (1 - racer.spin) * 6.283 : 0;
    view.bubble.visible = racer.shield > 0;
    view.bubble.material.uniforms.t.value = time;
    view.pilot?.mixer?.update(dt);
    if (view.pilot && !view.pilot.mixer) view.pilot.obj.rotation.z = -racer.steer * 0.2;
    if (view.pilot?.mixer) view.pilot.obj.rotation.z = -(racer.steer || 0) * 0.16;
    const sin = Math.sin(racer.yaw);
    const cos = Math.cos(racer.yaw);
    const cosRoll = Math.cos(roll);
    const sinRoll = Math.sin(roll);
    const fast = clamp((racer.speed - 38) / 20, 0, 1);
    const near = object.position.distanceToSquared(camera.position) < 16000;
    [-1, 1].forEach((side, i) =>
      fx.pushTrail(
        view.trails[i],
        racer.x + cos * side * 1.75 * cosRoll - sin * 0.6,
        racer.y + sinRoll * side * 1.75,
        racer.z - sin * side * 1.75 * cosRoll - cos * 0.6,
        near ? (racer.drifting || push ? 0.85 : 0.22 * fast) : 0,
        racer.drifting || push ? 2.3 : 1,
      ),
    );
    if (!near) continue;
    const tailX = racer.x - sin * 2;
    const tailZ = racer.z - cos * 2;
    if (skill) skillLoop(racer, sin, cos);
    if (push && !skill?.hidden)
      for (let k = 0; k < 2; k++)
        fx.add(
          tailX + (Math.random() - 0.5) * 0.5,
          racer.y + (Math.random() - 0.5) * 0.5,
          tailZ + (Math.random() - 0.5) * 0.5,
          {
            color: ['#ff8a1f', '#ffd23c', '#fff6c8'][(Math.random() * 3) | 0],
            vx: sin * racer.speed * 0.55,
            vz: cos * racer.speed * 0.55,
            startSize: 1.1,
            endSize: 0.2,
            life: 0.35,
          },
        );
    if (racer.drifting && Math.random() < 0.6)
      fx.add(tailX, racer.y, tailZ, {
        color: racer.drift > 0.45 ? '#ffb03a' : '#bfe8ff',
        shape: 1,
        vx: sin * racer.speed * 0.4,
        vz: cos * racer.speed * 0.4,
        vy: Math.random() * 3,
        startSize: 1.4,
        endSize: 0.2,
        life: 0.4,
      });
    if (racer.slow > 0 && Math.random() < 0.4)
      fx.add(racer.x, racer.y + 0.5, racer.z, {
        color: '#ffe45c',
        startSize: 0.6,
        endSize: 1.4,
        life: 0.6,
      });
    if (racer.skim > 0.35 && Math.random() < 0.5) {
      const overWater = world.track.pondDist(racer.x, racer.z) < -2;
      fx.add(
        tailX + cos * (Math.random() - 0.5) * 2.4,
        racer.y - 1.3,
        tailZ - sin * (Math.random() - 0.5) * 2.4,
        overWater
          ? {
              color: '#effdff',
              vy: 5 + Math.random() * 3,
              vx: sin * racer.speed * 0.3,
              vz: cos * racer.speed * 0.3,
              gravity: 14,
              startSize: 0.5,
              endSize: 1.1,
              life: 0.6,
            }
          : {
              color: Math.random() < 0.3 ? '#ffffff' : '#b6ea4a',
              shape: 2,
              vy: 3 + Math.random() * 4,
              vx: sin * racer.speed * 0.5,
              vz: cos * racer.speed * 0.5,
              gravity: 9,
              startSize: 0.45,
              endSize: 0.45,
              life: 0.7,
            },
      );
    }
  }
}
function updateCamera(dt) {
  const player = sim?.player;
  const track = world.track;
  let fov = 62;
  if (game.state === 'race' || game.state === 'result' || game.state === 'pause') {
    if (game.finishElapsed) {
      const angle = 2.6 + worldTime.value * 0.25;
      const position = vec3(
        player.x + Math.sin(player.yaw + angle) * 9,
        player.y + 2.8,
        player.z + Math.cos(player.yaw + angle) * 9,
      );
      position.y = Math.max(position.y, track.surface(position.x, position.z) + 2);
      cameraPosition.lerp(position, 1 - Math.exp(-5 * dt));
      cameraTarget.lerp(vec3(player.x, player.y + 0.4, player.z), 1 - Math.exp(-12 * dt));
    } else {
      cameraYaw += wrapAngle(player.velocityYaw - cameraYaw) * (1 - Math.exp(-6.5 * dt));
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const distance = 8.4 + boostView * 1.5;
      const chasePoint = vec3(
        player.x - sin * distance,
        player.y + 2.7 - player.pitch * 1.6,
        player.z - cos * distance,
      );
      if (track.at(player.idx).tunnel > 0.3)
        chasePoint.y = Math.min(chasePoint.y, track.surface(player.x, player.z) + 11.5);
      chasePoint.y = Math.max(chasePoint.y, track.surface(chasePoint.x, chasePoint.z) + 2.7);
      cameraPosition.x = chasePoint.x;
      cameraPosition.z = chasePoint.z;
      cameraPosition.y = lerp(cameraPosition.y, chasePoint.y, 1 - Math.exp(-9 * dt));
      cameraTarget.set(
        player.x + sin * 13,
        lerp(cameraTarget.y, player.y + 1.7 + player.pitch * 6, 1 - Math.exp(-9 * dt)),
        player.z + cos * 13,
      );
      fov = 64 + boostView * 17;
    }
  } else if (game.state === 'intro') {
    const shots = [
      [0.1, 9, 12, 1],
      [0.6, -16, 8, 1],
      [0.985, 6, 7, 1],
    ];
    const shotIndex = Math.min(2, (game.introTime / 2.2) | 0);
    const progress = game.introTime / 2.2 - shotIndex;
    const shot = shots[shotIndex];
    const i = shot[0] * track.sampleCount + progress * 14;
    const sample = track.at(i);
    const ahead = track.at(i + 26);
    cameraPosition.set(
      sample.x + sample.rightX * shot[1] * (1 - progress * 0.4),
      track.surface(sample.x, sample.z) + shot[2] - progress * 2,
      sample.z + sample.rightZ * shot[1] * (1 - progress * 0.4),
    );
    cameraTarget.set(ahead.x, track.surface(ahead.x, ahead.z) + 5, ahead.z);
    fov = 58;
  } else if (game.state === 'menu' || game.state === 'title' || game.state === 'load') {
    const racer = sim?.racers[((worldTime.value / 9) | 0) % 8];
    if (racer) {
      const slot = (worldTime.value / 9) | 0;
      const angle = [2.7, 0.5, 3.9, 5.6][slot % 4];
      const position = vec3(
        racer.x + Math.sin(racer.yaw + angle) * 10,
        racer.y + 2 + (slot % 3),
        racer.z + Math.cos(racer.yaw + angle) * 10,
      );
      position.y = Math.max(position.y, track.surface(position.x, position.z) + 2.6);
      if (updateCamera.slot !== slot) {
        cameraPosition.copy(position);
        updateCamera.slot = slot;
      }
      cameraPosition.lerp(position, 1 - Math.exp(-6 * dt));
      cameraTarget.set(racer.x, racer.y + 0.5, racer.z);
      fov = 55;
    }
  } else if (stage) {
    const toWorld = (x, y, roll) => stage.group.localToWorld(vec3(x, y, roll));
    stage.group.updateMatrixWorld();
    cameraPosition.copy(toWorld(0.8, 8.2, -15.5));
    cameraTarget.copy(toWorld(0.9, 5.6, 0));
    fov = 46;
  }
  shake = Math.max(0, shake - dt * 2.2);
  const jitter = shake * shake * 0.9;
  camera.position.set(
    cameraPosition.x + (Math.random() - 0.5) * jitter,
    cameraPosition.y + (Math.random() - 0.5) * jitter,
    cameraPosition.z + (Math.random() - 0.5) * jitter,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(cameraTarget);
  if (game.state === 'race' && !game.finishElapsed) camera.rotateZ(-(player.steer || 0) * 0.07);
  camera.fov = lerp(camera.fov, fov, 1 - Math.exp(-7 * dt));
  camera.updateProjectionMatrix();
}
let previousTime = performance.now();
let fps = 60;
let cpu = 0;
const fpsOverlay =
  urlParams.has('fps') &&
  createFpsOverlay(
    renderer,
    () =>
      `${QUALITY_LEVELS[qualityLevel()].name}${settingsStore.quality === 'auto' ? ' (tự động, nét ' + Math.round(RESOLUTION_STEPS[resolutionStep()] * 100) + '%' + (autoQuality.lock ? ', nghẽn CPU' : '') + ')' : ''}`,
  );
const stats = { frames: 0, seconds: 0, worst: 0 };
function frame(now) {
  const startTime = performance.now();
  const raw = (now - previousTime) / 1000;
  const delta = Math.min(0.1, raw);
  previousTime = now;
  fpsOverlay && fpsOverlay(raw, cpu);
  if (settingsStore.quality === 'auto') {
    if (game.state === 'pause') autoQuality.settle();
    else {
      autoQuality.race(game.state === 'race');
      if (autoQuality.frame(raw, cpu)) applyQuality();
    }
  }
  const dt = delta;
  stats.frames++;
  stats.seconds += delta;
  stats.worst = Math.max(stats.worst, delta);
  fps = lerp(fps, 1 / Math.max(delta, 1e-3), 0.05);
  if (world) {
    const state = game.state;
    const run = ['menu', 'title', 'race', 'result'].includes(state);
    if (state === 'intro') {
      game.introTime += dt;
      if (game.introTime > 6.5 || press.Space || press.Enter) {
        startHud();
        cameraYaw = sim.player.yaw;
        const player = sim.player;
        cameraPosition.set(
          player.x - Math.sin(cameraYaw) * 9,
          player.y + 3,
          player.z - Math.cos(cameraYaw) * 9,
        );
        cameraTarget.y = player.y + 1.7;
      }
      for (const code in press) press[code] = false;
    }
    if (sim && run) {
      accumulator += dt;
      while (accumulator >= DT) {
        accumulator -= DT;
        sim.step(state === 'race' ? readInput() : { steer: 0, pitch: 0 });
      }
      handleRaceEvents();
    }
    if (sim && state !== 'pause') {
      drawViews(dt);
      drawShots();
    }
    if (stage) {
      stage.time += dt;
      stage.plane.obj.rotation.y = 0.9 + stage.time * 0.55 + Math.PI;
      stage.plane.obj.position.y = 7.7 + Math.sin(stage.time * 1.6) * 0.18;
      stage.pilot.mixer?.update(dt);
      if (stage.pilot.mixer && stage.time > 2.6 && !stage.idle) {
        stage.pilot.play('Idle');
        stage.idle = 1;
      }
      if (stage.time < 0.1) stage.idle = 0;
    }
    const player = sim?.player;
    if (state === 'race') {
      boostView = lerp(
        boostView,
        player.boost > 0 || player.skillTime > 0 ? 1 : 0,
        1 - Math.exp(-6 * dt),
      );
      audio.engine(!game.finishElapsed, player.speed, boostView);
      updateHud();
      if (game.finishElapsed) {
        game.finishElapsed += dt;
        if (game.finishElapsed > 4) results();
      }
    } else boostView = lerp(boostView, 0, 0.1);
    hurt = Math.max(0, hurt - dt * 0.9);
    updateCamera(dt);
    if (state !== 'pause') {
      world.update(dt, camera, player ? vec3(player.x, player.y, player.z) : null, sim);
      fx.update(dt, innerHeight * renderer.getPixelRatio() * 0.42);
    }
    post.screenPass.uniforms.b.value = state === 'race' ? boostView : 0;
    post.screenPass.uniforms.t.value = worldTime.value;
    post.screenPass.uniforms.hurt.value = hurt * 0.8;
    world.moteUniforms.k.value = Math.min(1, renderer.getPixelRatio());
    const interval = QUALITY_LEVELS[qualityLevel()].shadowInterval;
    if (interval > 1) renderer.shadowMap.needsUpdate = shadowFrame++ % interval === 0;
    post.composer.render(dt);
  }
  cpu = (performance.now() - startTime) / 1000;
  requestAnimationFrame(frame);
}
(async () => {
  setScreen(
    `<div class="cover" style="background-image:url(assets/img/title.webp)"><div><div class="logo out">Cánh <b>Cỏ</b></div><div class="bar"><i></i></div></div></div>`,
  );
  await loadAssets((progress) => ($('.bar i').style.width = progress * 90 + '%'));
  await document.fonts.load('800 20px "Baloo 2"');
  applyQuality();
  loadWorld('garden');
  startDemo();
  showTitle();
  requestAnimationFrame(frame);
  window.__g = {
    game,
    get sim() {
      return sim;
    },
    get world() {
      return world;
    },
    audio,
    camera,
    renderer,
    post,
    stats,
    autoQuality,
    applyQuality,
    ASSET_REPORT,
    startRace,
    showMenu,
    showPlaneSelect,
    results,
    keys,
    press,
    fps: () => fps,
    frame: () => post.composer.render(0.016),
  };
  if (urlParams.has('go')) {
    game.playerIndex = +(urlParams.get('p') || 0);
    game.mode = urlParams.get('mode') || 'race';
    startRace(urlParams.get('go'));
    if (urlParams.has('skip')) game.introTime = 9;
  }
})();
