import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ASSET_REPORT, getModel, hasImg, img, loadAll, manifest, proc } from './assets.js';
import { Audio2 } from './audio.js';
import { FX } from './fx.js';
import { makePilot, makePlane } from './planes.js';
import { Post } from './post.js';
import { fpsBox } from './fps.js';
import { Auto, LEVELS, pixelRatio, STEPS } from './quality.js';
import { ITEMS, ROSTER } from './roster.js';
import { DT, Sim } from './sim.js';
import { active, SKILLS } from './skills.js';
import { clamp, lerp, Track, TRACKS, wrapAngle } from './track.js';
import { uTime, World } from './world.js';
const $ = (s, r = document) => r.querySelector(s);
const ui = $('#ui');
const P = new URLSearchParams(location.search);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const store = {
  get q() {
    const v = P.get('q') ?? localStorage.ccQ ?? 'auto';
    return v === 'auto' ? v : clamp(+v || 0, 0, 2);
  },
  set q(v) {
    P.delete('q');
    localStorage.ccQ = v;
  },
};
const auto = new Auto();
const qLevel = () => (store.q === 'auto' ? auto.level : store.q);
const qStep = () => (store.q === 'auto' ? auto.step : 0);
const R = new THREE.WebGLRenderer({ canvas: $('#c'), powerPreference: 'high-performance' });
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFShadowMap;
R.toneMapping = THREE.NeutralToneMapping;
R.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(62, 1, 0.3, 1400);
const env = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = env;
scene.environmentIntensity = 0.3;
const post = new Post(R, scene, cam);
const audio = new Audio2();
const keys = {};
const press = {};
function resize() {
  const w = innerWidth;
  const h = innerHeight;
  const pr = pixelRatio(qLevel(), qStep(), devicePixelRatio);
  R.setPixelRatio(pr);
  R.setSize(w, h, false);
  post.size(w, h, pr);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
// Áp mức đồ họa đang chọn, có tác dụng ngay
let shN = 0;
function applyQ() {
  const L = LEVELS[qLevel()];
  resize();
  post.quality(L);
  if (world && world.L !== L) world.quality(L);
  R.shadowMap.autoUpdate = L.every < 2;
  shN = 0;
}
const G = {
  state: 'load',
  player: 0,
  track: 'garden',
  mode: 'race',
  diff: localStorage.ccDiff || 'normal',
};
let world;
let fx;
let sim;
let views = [];
let show;
let camP = V(0, 20, -20);
let camL = V();
let camYaw = 0;
let shake = 0;
let hurt = 0;
let boostV = 0;
let acc = 0;
const face = (d, cls = '') =>
  `<div class="face ${cls}" style="--k:${d.color}${hasImg('face_' + d.id) ? `;background-image:url(${img('face_' + d.id)})` : ''}">${hasImg('face_' + d.id) ? '' : d.pilot[0]}</div>`;
const fmt = (t) =>
  `${Math.floor(t / 60)}'${String(Math.floor(t % 60)).padStart(2, '0')}"${String(Math.floor((t * 100) % 100)).padStart(2, '0')}`;
const html = (s) => {
  ui.innerHTML = s;
  ui.querySelectorAll('button').forEach((b) =>
    b.addEventListener('pointerenter', () => audio.play('click', 0.25, 1.4)),
  );
};
const on = (s, f) =>
  ui.querySelectorAll(s).forEach((b) =>
    b.addEventListener('click', (e) => {
      audio.play('click', 0.7);
      f(b, e);
    }),
  );
// ---------- Nhập liệu ----------
addEventListener('keydown', (e) => {
  if (
    ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) &&
    G.state === 'race'
  )
    e.preventDefault();
  if (!e.repeat) press[e.code] = true;
  keys[e.code] = true;
  if (e.code === 'Escape' && G.state === 'race') pause();
  if (G.state === 'title') toMenu();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  if (G.state === 'race' && !P.has('auto')) pause(true);
});
function readInput() {
  const k = keys;
  const g = navigator.getGamepads?.()[0];
  const ax = (a, d = 0.15) => {
    const v = g?.axes[a] || 0;
    return Math.abs(v) > d ? v : 0;
  };
  const b = (i) => g?.buttons[i]?.pressed;
  const was = readInput.w || {};
  const now = { roll: b(5), item: b(2), skill: b(3) };
  const edge = (n) => now[n] && !was[n];
  readInput.w = now;
  const inp = {
    steer: clamp((k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0) + ax(0), -1, 1),
    pitch: clamp((k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0) - ax(1), -1, 1),
    drift: k.Space || b(0) || b(7) > 0.5,
    fire: k.KeyF || b(1),
    brake: k.KeyX,
    item: press.KeyE || edge('item'),
    skill: press.KeyQ || edge('skill'),
    roll: press.ShiftLeft || press.ShiftRight || edge('roll'),
  };
  for (const c in press) press[c] = false;
  return inp;
}
// ---------- Màn hình ----------
function loadWorld(id) {
  if (world?.track.def.id === id && fx) return;
  world?.dispose();
  fx?.dispose();
  views.forEach((v) => scene.remove(v.obj));
  views = [];
  world = new World(scene, new Track(TRACKS[id]), LEVELS[qLevel()]);
  shN = 0;
  fx = new FX(scene);
  scene.environmentIntensity = TRACKS[id].night ? 0.2 : 0.22;
  post.bloom.strength = TRACKS[id].night ? 0.55 : 0.13;
}
function startSim(o) {
  views.forEach((v) => scene.remove(v.obj));
  fx.trails.forEach((t) => scene.remove(t.mesh));
  fx.trails = [];
  sim = new Sim(world.track, o);
  views = sim.racers.map((r) => {
    const v = makePlane(r.def);
    v.r = r;
    v.obj.rotation.order = 'YXZ';
    v.tr = [-1, 1].map(() =>
      fx.trail(r.isPlayer ? r.def.color : '#ffffff', r.isPlayer ? 0.1 : 0.07),
    );
    scene.add(v.obj);
    if (r.def.id === 'owl') makeFade(v);
    return v;
  });
  acc = 0;
}
// Vẽ thử một khung mọi thứ, cả đồ đang ẩn hoặc ngoài tầm nhìn, vào ảnh nháp: nạp sẵn hình và shader để không khựng lúc chúng xuất hiện
function warmUp() {
  const L = [];
  drawShots(0);
  shotM.forEach((m, i) => {
    m.geometry = i % 2 ? nutG : seedG;
    m.material = i % 2 ? nutM : seedM;
    m.position.set(0, -500, 0);
  });
  scene.traverse((o) => {
    L.push([o, o.visible, o.frustumCulled]);
    if (!o.isLight) {
      o.visible = true;
      o.frustumCulled = false;
    }
  });
  const p = sim.player;
  cam.position.set(p.x, p.y + 6, p.z);
  cam.updateMatrixWorld();
  world.update(0, cam, null, sim);
  for (const f of [true, false]) {
    views.forEach((v) => v.fade?.(f));
    R.shadowMap.needsUpdate = true;
    R.setRenderTarget(post.c.renderTarget1);
    R.render(scene, cam);
  }
  R.setRenderTarget(null);
  for (const [o, v, c] of L) {
    o.visible = v;
    o.frustumCulled = c;
  }
}
// Màn Đêm: đổi sang bộ vật liệu mờ (warmUp vẽ thử trước cả hai bộ)
function makeFade(v) {
  const L = [];
  v.body.traverse((o) => {
    if (o.isMesh && o !== v.prop) {
      const m = o.material.clone();
      m.transparent = true;
      m.opacity = 0.35;
      L.push([o, o.material, m]);
    }
  });
  let on = false;
  v.fade = (x) => {
    if (x !== on) {
      on = x;
      for (const [o, a, b] of L) o.material = x ? b : a;
    }
  };
}
function demo() {
  loadWorld(G.track);
  startSim({ player: Math.floor(Math.random() * 8), autopilot: true, laps: 99 });
  sim.count = 0.01;
}
function toTitle() {
  G.state = 'title';
  html(
    `<div class="cover" ${hasImg('title') ? `style="background-image:url(${img('title')})"` : ''}><div><div class="logo out">Cánh <b>Cỏ</b></div><p class="out">Nhấn phím bất kỳ để bắt đầu</p></div></div>`,
  );
  $('.cover').onclick = toMenu;
}
function clearShow() {
  if (show) {
    scene.remove(show.g);
    show = null;
  }
}
function toMenu() {
  audio.start();
  audio.music('menu');
  clearShow();
  G.state = 'menu';
  G.track = 'garden';
  if (!sim || !sim.autopilot || world?.track.def.id !== 'garden' || sim.laps !== 99) demo();
  const im = (n) => (hasImg(n) ? `<img src="${img(n)}" alt="">` : '');
  html(
    `<div class="menu"><div class="logo out">Cánh <b>Cỏ</b></div><div class="sub out">Bé bằng ngọn cỏ, bay khắp khu vườn</div><div class="tr"><button id="how">Cách chơi</button><button id="set">Cài đặt</button></div><div class="modes"><button class="mode" data-m="race" style="background:#ff9f6e">Đua một chặng<small>Tám máy bay, ba vòng, đủ trò bảo bối</small>${im('face_frog') && im('item_honey')}</button><button class="mode" data-m="time" style="background:#86c5ff">Tính giờ<small>Một mình với đồng hồ, phá kỷ lục cũ</small>${im('item_wind')}</button><button class="mode" data-m="tour" style="background:#ffd35c">Giải Vườn Nhà<small>Hai chặng ngày và đêm, cộng điểm</small>${im('item_star')}</button></div></div>`,
  );
  on('.mode', (b) => {
    G.mode = b.dataset.m;
    G.tour = null;
    toPick();
  });
  on('#how', howTo);
  on('#set', settings);
}
const modal = (s) => {
  const d = document.createElement('div');
  d.className = 'dim';
  d.innerHTML = `<div class="card">${s}</div>`;
  ui.append(d);
  d.querySelectorAll('[data-x]').forEach(
    (b) =>
      (b.onclick = () => {
        audio.play('click');
        d.remove();
      }),
  );
  return d;
};
const KEYS = `<div class="keys"><span><kbd>←</kbd> <kbd>→</kbd></span><span>Bẻ lái (hoặc A, D)</span><span><kbd>↑</kbd> <kbd>↓</kbd></span><span>Bay lên, bay xuống (hoặc W, S)</span><kbd>Space</kbd><span>Giữ khi bẻ lái để lượn gắt, thả ra để vọt lên</span><kbd>F</kbd><span>Bắn hạt, trúng nhiều lần sẽ làm đối thủ xoay vòng</span><kbd>E</kbd><span>Dùng bảo bối nhặt từ hộp quà</span><kbd>Q</kbd><span>Tuyệt chiêu khi vòng tím đầy</span><kbd>Shift</kbd><span>Lộn vòng né đòn</span><kbd>Esc</kbd><span>Tạm dừng</span></div>`;
const howTo = () =>
  modal(`<h2>Cách chơi</h2>${KEYS}<div class="btns"><button data-x>Đã hiểu</button></div>`);
const settings = () => {
  const d = modal(
    `<h2>Cài đặt</h2><div class="keys"><span>Nhạc</span><input type="range" min="0" max="1" step=".05" value="${audio.vol.music}" id="vm" aria-label="Âm lượng nhạc"><span>Hiệu ứng</span><input type="range" min="0" max="1" step=".05" value="${audio.vol.sfx}" id="vs" aria-label="Âm lượng hiệu ứng"><span>Đồ họa</span><div class="btns" style="margin:0">${[['auto', 'Tự động'], ...LEVELS.map((l, i) => [i, l.name])].map(([i, n]) => `<button data-q="${i}">${n}</button>`).join('')}</div></div><div class="btns"><button data-x>Xong</button></div>`,
  );
  d.querySelector('#vm').oninput = (e) => {
    audio.vol.music = +e.target.value;
    audio.apply();
  };
  d.querySelector('#vs').oninput = (e) => {
    audio.vol.sfx = +e.target.value;
    audio.apply();
  };
  const B = [...d.querySelectorAll('[data-q]')];
  const tick = () =>
    B.forEach((b) => {
      const x = b.dataset.q === String(store.q);
      b.setAttribute('aria-pressed', x);
      b.style.cssText = x ? 'background:#1fae86;color:#fff' : '';
    });
  tick();
  B.forEach(
    (b) =>
      (b.onclick = () => {
        audio.play('click');
        store.q = b.dataset.q;
        if (store.q === 'auto') auto.begin();
        applyQ();
        tick();
      }),
  );
};
function toPick() {
  G.state = 'pick';
  views.forEach((v) => (v.obj.visible = false));
  buildShow();
  const d = ROSTER[G.player];
  html(
    `<div class="ttl out">Chọn máy bay</div><div class="card stat"></div><div class="pick">${ROSTER.map((r, i) => `<button data-i="${i}">${face(r)}${r.plane}</button>`).join('')}</div><button class="bl" id="bk">Quay lại</button><button class="brt pri" id="ok">Chọn chiếc này</button>`,
  );
  const sel = (i) => {
    G.player = i;
    const r = ROSTER[i];
    ui.querySelectorAll('.pick button').forEach((b, k) => b.classList.toggle('on', k === i));
    $('.stat').innerHTML =
      `<div class="hd">${face(r)}<div><h2>${r.plane}</h2><small>${r.pilot} · ${r.trait}</small></div></div>${['Tốc độ', 'Tăng tốc', 'Bẻ lái', 'Lượn gắt', 'Sức nặng'].map((n, k) => `<div class="row"><span>${n}</span>${[1, 2, 3, 4, 5].map((v) => `<i class="${v <= r.stats[k] ? 'on' : ''}"></i>`).join('')}</div>`).join('')}<div class="skill"><b>${r.skill}</b><br>${r.skillDesc}</div>`;
    setShow(i);
  };
  on('.pick button', (b) => sel(+b.dataset.i));
  on('#bk', () => {
    views.forEach((v) => (v.obj.visible = true));
    toMenu();
  });
  on('#ok', () => (G.mode === 'tour' ? go('garden') : toTrack()));
  sel(G.player);
}
function buildShow() {
  clearShow();
  const T = world.track;
  const free = (q) =>
    q.tun < 0.01 && T.colliders.every((c) => Math.hypot(c.x - q.x, c.z - q.z) > 15 + c.r);
  const i0 = [...Array(200).keys()].find((i) => free(T.at(i + 20)) && free(T.at(i + 8))) ?? 60;
  const a = T.at(i0 + 20);
  const g = new THREE.Group();
  const y = T.surface(a.x, a.z);
  g.position.set(a.x, y, a.z);
  g.rotation.y = 1.75;
  scene.add(g); /* quay sân khấu để mặt trời ở phía sau camera */
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = '#efcf96';
  c.fillRect(0, 0, 512, 512);
  for (let r = 250, i = 0; r > 8; r -= 17 + (i % 3) * 5, i++) {
    c.strokeStyle = i ? '#d3a662' : '#8a5a30';
    c.lineWidth = i ? 5 : 22;
    c.beginPath();
    c.arc(256 + Math.sin(i) * 3, 256, r, 0, 7);
    c.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const st = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 4.4, 48), [
    new THREE.MeshStandardMaterial({ color: '#7a4a28', roughness: 1 }),
    new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }),
    new THREE.MeshStandardMaterial(),
  ]);
  st.position.set(0, 1.4, 0);
  st.castShadow = st.receiveShadow = true;
  g.add(st);
  const m = getModel('mushroom', proc.mushroom);
  m.scale.setScalar(9.5);
  m.position.set(7.4, -0.3, 5.5);
  g.add(m);
  const m2 = getModel('mushroom', proc.mushroom);
  m2.scale.setScalar(6);
  m2.position.set(-10.5, -0.3, 6);
  g.add(m2);
  show = { g, y };
}
function setShow(i) {
  if (show.pl) {
    show.g.remove(show.pl.obj, show.pi.obj);
  }
  const d = ROSTER[i];
  const pl = makePlane(d, false);
  const pi = makePilot(d, 'Idle');
  pl.obj.position.set(1.6, 7.6, 0);
  pl.obj.scale.setScalar(1.4);
  pl.body.rotation.x = 0.3;
  pi.obj.position.set(-3.1, 3.6, -1);
  pi.obj.scale.setScalar(4.2);
  pi.obj.rotation.y = Math.PI + 0.25;
  show.g.add(pl.obj, pi.obj);
  Object.assign(show, { pl, pi, t: 0 });
  pi.play?.('Wave', true);
  audio.play('pop', 0.5);
}
function toTrack() {
  G.state = 'track';
  const rec = (id) => localStorage['ccBest_' + id];
  html(
    `<div class="ttl out">Chọn đường đua</div><div class="tracks">${Object.values(TRACKS)
      .map(
        (t) =>
          `<button class="card tcard" data-t="${t.id}">${hasImg('track_' + t.id) ? `<img src="${img('track_' + t.id)}" alt="">` : `<div class="ph" style="background:${t.night ? 'linear-gradient(#1b1f63,#3f8f7a)' : 'linear-gradient(#6cc0ff,#a5dd4a)'}"></div>`}<h3>${t.name}</h3><p>${t.desc}</p><p><b>${rec(t.id) ? 'Kỷ lục: ' + fmt(+rec(t.id)) : 'Chưa có kỷ lục'}</b></p></button>`,
      )
      .join('')}</div><div class="seg">${[
      ['easy', 'Dạo chơi'],
      ['normal', 'Đua thật'],
      ['hard', 'Cao thủ'],
    ]
      .map(([k, n]) => `<button data-d="${k}">${n}</button>`)
      .join(
        '',
      )}</div><button class="bl" id="bk">Quay lại</button><button class="brt pri" id="ok">Cất cánh</button>`,
  );
  const upd = () => {
    ui.querySelectorAll('.tcard').forEach((b) => b.classList.toggle('on', b.dataset.t === G.pickT));
    ui.querySelectorAll('.seg button').forEach((b) =>
      b.classList.toggle('on', b.dataset.d === G.diff),
    );
  };
  G.pickT ||= 'garden';
  on('.tcard', (b) => {
    G.pickT = b.dataset.t;
    upd();
  });
  on('.seg button', (b) => {
    G.diff = localStorage.ccDiff = b.dataset.d;
    upd();
  });
  on('#bk', toPick);
  on('#ok', () => go(G.pickT));
  upd();
}
function go(id) {
  clearShow();
  auto.race(false);
  auto.begin();
  applyQ();
  for (const c in press) press[c] = false;
  G.track = id;
  loadWorld(id);
  startSim({
    player: G.player,
    mode: G.mode === 'time' ? 'time' : 'race',
    difficulty: G.diff,
    laps: +(P.get('laps') || 3),
    autopilot: P.has('auto'),
    seed: +P.get('seed') || Date.now() & 65535,
  });
  warmUp();
  G.state = 'intro';
  G.t = 0;
  G.done = 0;
  audio.music('race');
  const t = TRACKS[id];
  html(
    `<div class="intro out"><u>${G.mode === 'tour' ? 'Chặng ' + (id === 'garden' ? 1 : 2) : G.mode === 'time' ? 'Tính giờ' : 'Đua một chặng'}</u>${t.name}<small>${t.desc}<br>Nhấn Space để bỏ qua</small></div>`,
  );
  warmHud();
}
const hudHtml = () => {
  const d = sim.player.def;
  return `<div class="hud"><div class="slot"><div class="it"></div><div class="sk">${face(d)}<kbd>Q</kbd></div><div class="iname out"></div></div><div class="say"></div><div class="ord">${sim.racers.map((r) => face(r.def, r.isPlayer ? 'me' : '')).join('')}</div><div class="lap out"></div><div class="feed"></div><div class="rank"><div class="n out"></div><div class="i out"></div></div><canvas class="map" width="360" height="360"></canvas><div class="gauge"><i><b></b></i><i><b></b></i></div><div class="card tip">Giữ Space khi bẻ lái để lượn gắt · F bắn · E bảo bối · Q tuyệt chiêu · Shift lộn vòng</div><div class="note out"></div><div class="aim"></div><div class="ret"></div></div>`;
};
// Vẽ sẵn bảng thông tin gần như trong suốt ở màn giới thiệu: chữ viền dày vẽ lần đầu làm Chrome khựng khoảng 70 ms
function warmHud() {
  const o = document.createElement('div');
  const t = '0123456789';
  o.style.cssText = 'inset:0;opacity:.01';
  o.setAttribute('aria-hidden', 'true');
  o.innerHTML = hudHtml();
  ui.append(o);
  const f = (s, h, c) => {
    const e = $(s, o);
    e.innerHTML = h;
    if (c) e.className += ' ' + c;
  };
  f('.rank .n', '4<small>/8</small>', 'r1');
  f('.rank .i', `★ ${t}<br>km/h`);
  f('.lap', `VÒNG <b>${t}</b>/3<br>${fmt(0)}`);
  f('.iname', 'Hạt Dẻ Ba Nhịp');
  f(
    '.it',
    `${hasImg('item_chestnut') ? `<img src="${img('item_chestnut')}" alt="">` : ''}<em class="out">×3</em><kbd>E</kbd>`,
    'has',
  );
  f('.feed', '<div>Bạn dùng Mật Ong</div>');
  f('.note', 'Vòng gió!', 'on');
  f('.say', `${face(ROSTER[0])}<div><small>Bạn</small>Coi chừng!</div>`, 'on');
  o.insertAdjacentHTML(
    'beforeend',
    `<div class="big out" style="position:absolute">BAY! ${t}</div>`,
  );
}
function hud() {
  G.state = 'race';
  html(hudHtml());
  H = {
    it: $('.it'),
    sk: $('.sk'),
    nm: $('.iname'),
    say: $('.say'),
    ord: [...ui.querySelectorAll('.ord .face')],
    lap: $('.lap'),
    feed: $('.feed'),
    n: $('.rank .n'),
    i: $('.rank .i'),
    map: $('.map').getContext('2d'),
    g: [...ui.querySelectorAll('.gauge b')],
    tip: $('.tip'),
    note: $('.note'),
    aim: $('.aim'),
    ret: $('.ret'),
    last: {},
  };
  const T = world.track;
  const b = T.box;
  const s = 320 / Math.max(b.x1 - b.x0 - 70, b.z1 - b.z0 - 70);
  const cx = (b.x0 + b.x1) / 2;
  const cz = (b.z0 + b.z1) / 2;
  H.xy = (x, z) => [180 - (x - cx) * s, 180 - (z - cz) * s];
}
let H;
const say = (r) => {
  const el = H?.say;
  if (!el || G.sayT > uTime.value) return;
  G.sayT = uTime.value + 6;
  el.innerHTML = `${face(r.def)}<div><small>${r.def.pilot}</small>${r.def.lines[(Math.random() * 2) | 0]}</div>`;
  el.classList.add('on');
  setTimeout(() => el.classList.remove('on'), 2600);
};
const feed = (t) => {
  if (!H) return;
  const d = document.createElement('div');
  d.textContent = t;
  H.feed.append(d);
  if (H.feed.children.length > 4) H.feed.firstChild.remove();
  setTimeout(() => d.remove(), 3400);
};
const note = (t) => {
  if (!H) return;
  H.note.textContent = t;
  H.note.classList.add('on');
  clearTimeout(note.t);
  note.t = setTimeout(() => H.note.classList.remove('on'), 1100);
};
const big = (t, c = '') => {
  const d = document.createElement('div');
  d.className = 'big out a';
  d.style.color = c;
  d.textContent = t;
  if (String(t).length > 5) d.style.fontSize = '7.5rem';
  ui.append(d);
  setTimeout(() => d.remove(), 900);
};
function drawHud(dt) {
  const p = sim.player;
  const L = H.last;
  const set = (k, v, f) => {
    if (L[k] !== v) {
      L[k] = v;
      f(v);
    }
  };
  const n = sim.racers.length;
  set('rk', p.rank, (v) => {
    H.n.innerHTML = n > 1 ? `${v}<small>/${n}</small>` : '';
    H.n.className = 'n out r' + v;
  });
  set(
    'inf',
    `${p.stars}|${Math.round((p.speed * 4.6) / 2)}`,
    () => (H.i.innerHTML = `★ ${p.stars}<br>${Math.round(p.speed * 4.6)} km/h`),
  );
  set(
    'lap',
    `${Math.min(sim.laps, Math.max(1, p.lap + 1))}|${fmt(sim.time)}`,
    () =>
      (H.lap.innerHTML = `VÒNG <b>${Math.min(sim.laps, Math.max(1, p.lap + 1))}</b>/${sim.laps}<br>${fmt(p.finished || sim.time)}`),
  );
  set('it', p.item + p.itemN, () => {
    const i = ITEMS[p.item];
    H.it.className = 'it' + (i ? ' has' : '');
    H.it.innerHTML = i
      ? (hasImg('item_' + p.item)
          ? `<img src="${img('item_' + p.item)}" alt="">`
          : `<div class="face" style="--k:${i.color}">${i.name[0]}</div>`) +
        (p.itemN > 1 ? `<em class="out">×${p.itemN}</em>` : '') +
        '<kbd>E</kbd>'
      : '';
    H.nm.textContent = i?.name || '';
  });
  H.sk.style.setProperty('--p', p.skill * 100);
  H.sk.classList.toggle('full', p.skill >= 1);
  H.g[0].style.width = p.drift * 100 + '%';
  H.g[1].style.width = clamp(Math.max(p.boost / 2, p.sk / SKILLS[p.def.id].t), 0, 1) * 100 + '%';
  H.tip.style.opacity = sim.time < 14 ? 1 : 0;
  H.tip.style.background = '';
  sim.racers.forEach((r, i) => (H.ord[i].style.top = (r.rank - 1) * 3.5 + 'rem'));
  const c = H.map;
  const T = world.track;
  c.clearRect(0, 0, 360, 360);
  c.lineJoin = 'round';
  for (const [w, k] of [
    [20, '#2b1d14'],
    [11, '#fff'],
  ]) {
    c.lineWidth = w;
    c.strokeStyle = k;
    c.beginPath();
    for (let i = 0; i < T.N; i += 9) c.lineTo(...H.xy(T.s[i].x, T.s[i].z));
    c.closePath();
    c.stroke();
  }
  for (const r of [...sim.racers].sort((a, b) => a.isPlayer - b.isPlayer)) {
    const [x, y] = H.xy(r.x, r.z);
    c.fillStyle = r.def.color;
    c.strokeStyle = r.isPlayer ? '#fff' : '#2b1d14';
    c.lineWidth = r.isPlayer ? 5 : 3;
    c.beginPath();
    c.arc(x, y, r.isPlayer ? 13 : 8, 0, 7);
    c.fill();
    c.stroke();
  }
  const at = (el, x, y, z) => {
    const v = V(x, y, z).project(cam);
    const ok = v.z < 1 && Math.abs(v.x) < 1;
    el.style.display = ok ? '' : 'none';
    if (ok) {
      el.style.left = (v.x + 1) * 50 + '%';
      el.style.top = (1 - v.y) * 50 + '%';
    }
  };
  const cp = Math.cos(p.pitch);
  at(
    H.aim,
    p.x + Math.sin(p.yaw) * 45 * cp,
    p.y + Math.sin(p.pitch) * 45,
    p.z + Math.cos(p.yaw) * 45 * cp,
  );
  const t = sim.target(p, 95);
  t && !p.finished ? at(H.ret, t.x, t.y, t.z) : (H.ret.style.display = 'none');
}
function pause(auto) {
  if ($('.dim')) {
    if (!auto) {
      $('.dim').remove();
      G.state = 'race';
    }
    return;
  }
  G.state = 'pause';
  audio.engine(false);
  const d = modal(
    `<h2>Tạm dừng</h2>${KEYS}<div class="btns"><button class="pri" id="r">Bay tiếp</button><button id="a">Đua lại</button><button id="m">Về màn hình chính</button></div>`,
  );
  d.querySelector('#r').onclick = () => {
    d.remove();
    G.state = 'race';
  };
  d.querySelector('#a').onclick = () => go(G.track);
  d.querySelector('#m').onclick = toMenu;
}
function results() {
  G.state = 'result';
  audio.engine(false);
  audio.music('menu');
  const p = sim.player;
  const PT = [15, 12, 10, 8, 6, 4, 2, 1];
  const O = [...sim.racers].sort(
    (a, b) => (a.finished || 1e6 - a.progress) - (b.finished || 1e6 - b.progress),
  );
  const t0 = O[0].finished;
  const key = 'ccBest_' + G.track;
  const rec =
    p.finished && (!localStorage[key] || p.finished < +localStorage[key]) && sim.laps === 3;
  if (rec) localStorage[key] = p.finished;
  let last = false;
  if (G.mode === 'tour') {
    G.tour ||= {};
    O.forEach((r, i) => (G.tour[r.def.id] = (G.tour[r.def.id] || 0) + PT[i]));
    last = G.track === 'night';
  }
  const list = last ? [...O].sort((a, b) => G.tour[b.def.id] - G.tour[a.def.id]) : O;
  const rk = list.indexOf(p) + 1;
  const solo = O.length === 1;
  html(
    `<div class="res"><div class="h out">${solo ? fmt(p.finished) : last ? 'Chung cuộc: hạng ' + rk : 'Hạng ' + rk}<small>${rec ? 'Kỷ lục mới!' : solo ? 'Kỷ lục: ' + fmt(+localStorage[key] || p.finished) : rk === 1 ? 'Vô địch khu vườn!' : rk < 4 ? 'Lên bục rồi!' : 'Lần sau sẽ nhanh hơn!'}</small></div><ol>${solo ? '' : list.map((r, i) => `<li class="${r === p ? 'me' : ''}" style="animation-delay:${i * 0.06}s"><span>${i + 1}</span>${face(r.def)}<span>${r === p ? 'Bạn' : r.def.pilot}<small>${r.def.plane}</small></span><span>${G.mode === 'tour' ? G.tour[r.def.id] + ' điểm' : !r.finished ? 'Đang bay' : r === O[0] ? fmt(r.finished) : '+' + (r.finished - t0).toFixed(2)}</span></li>`).join('')}</ol><button class="bl" id="m">Màn hình chính</button><button class="brt pri" id="n">${G.mode === 'tour' && !last ? 'Chặng tiếp theo' : 'Đua lại'}</button></div>`,
  );
  on('#m', toMenu);
  on('#n', () => {
    if (G.mode === 'tour') {
      if (last) G.tour = null;
      go(last ? 'garden' : 'night');
    } else go(G.track);
  });
}
// ---------- Sự kiện từ mô phỏng ----------
function events() {
  const live = G.state === 'race';
  const p = sim.player;
  for (const e of sim.drain()) {
    const r = e.r;
    const me = r === p && live;
    const s = e.s || e.b || r;
    const d = s ? Math.hypot(s.x - cam.position.x, s.z - cam.position.z) : 0;
    const vol = me ? 1 : live ? clamp(1 - d / 70, 0, 0.6) : 0;
    const vx = r ? Math.sin(r.yaw) * r.speed : 0;
    const vz = r ? Math.cos(r.yaw) * r.speed : 0;
    const near = d < 130;
    if (e.type === 'count') {
      big(e.n);
      audio.play('count');
    }
    if (e.type === 'go') {
      if (G.state !== 'menu') {
        big('BAY!', '#fff');
        audio.play('go');
      }
    }
    if (e.type === 'star') {
      near &&
        fx.burst(e.b.x, e.b.y, e.b.z, 9, 7, {
          color: ['#ffd84a', '#fff3a8'],
          k: 1,
          s0: 1.3,
          s1: 0.2,
          life: 0.6,
        });
      audio.play('star', vol * 0.55, 1 + r.stars * 0.05);
    }
    if (e.type === 'box') {
      near &&
        fx.burst(e.b.x, e.b.y, e.b.z, 22, 13, {
          color: ['#ff7a5c', '#ffd23c', '#5cc8ff', '#7be07b', '#ffffff'],
          k: 2,
          s0: 0.75,
          s1: 0.4,
          g: 10,
          life: 1,
        });
      audio.play('box', vol * 0.8);
    }
    if (e.type === 'ring') {
      for (let i = 0; i < 26 && near; i++) {
        const a = (i / 26) * 6.283;
        const c = Math.cos(a);
        const n = Math.sin(a);
        fx.add(r.x, r.y, r.z, {
          color: i % 2 ? '#8fe6ff' : '#ffffff',
          k: 1,
          vx: -Math.cos(r.yaw) * c * 13 + vx * 0.8,
          vy: n * 13,
          vz: Math.sin(r.yaw) * c * 13 + vz * 0.8,
          s0: 1.5,
          s1: 0.2,
          life: 0.7,
        });
      }
      audio.play('ring', vol);
      if (me) note('Vòng gió!');
    }
    if (e.type === 'driftboost') {
      near &&
        fx.burst(r.x, r.y, r.z, 14, 6, {
          color: ['#ff9d2e', '#ffe27a'],
          k: 1,
          s0: 2,
          s1: 0.3,
          life: 0.5,
          vx: vx * 0.4,
          vz: vz * 0.4,
        });
      audio.play('boost', vol * 0.7, 1.2);
    }
    if (e.type === 'charge' && me) audio.play('pop', 0.4, 1.5);
    if (e.type === 'hit') {
      near &&
        (fx.burst(r.x, r.y, r.z, 22, 11, {
          color: ['#ffffff', '#f3ead8'],
          s0: 1.4,
          s1: 3.6,
          life: 0.8,
          drag: 3,
          vx: vx * 0.3,
          vz: vz * 0.3,
        }),
        fx.burst(r.x, r.y, r.z, 14, 16, {
          color: ['#ffd23c', '#ff6b4a'],
          k: 1,
          s0: 2.4,
          s1: 0.2,
          life: 0.6,
        }));
      audio.play('hit', vol);
      if (me) {
        shake = 1;
        hurt = 1;
        note('Trúng đòn rồi!');
      } else if (e.by === p && live) note('Bắn trúng ' + r.def.pilot + '!');
      if (live && e.by && e.by !== r) {
        feed(`${e.by === p ? 'Bạn' : e.by.def.pilot} hạ ${r === p ? 'bạn' : r.def.pilot}`);
        if (e.by !== p && d < 60) say(e.by);
      }
    }
    if (e.type === 'burn') {
      near &&
        fx.burst(r.x, r.y, r.z, 18, 8, {
          color: ['#ff6a1f', '#ffd23c', '#5a4a44'],
          s0: 1.3,
          s1: 2.4,
          life: 0.7,
          drag: 2.5,
          vx: vx * 0.4,
          vz: vz * 0.4,
        });
      audio.play('hit', vol * 0.6, 1.3);
      if (me) note('Bỏng đuôi rồi!');
      else if (e.by === p && live) note(r.def.pilot + ' dính lửa!');
    }
    if (e.type === 'push') {
      near &&
        fx.burst(r.x, r.y, r.z, 10, 9, { color: '#dff6ff', s0: 0.8, s1: 2, life: 0.5, vx, vz });
      if (me) {
        shake = Math.max(shake, 0.6);
        note('Bị sóng đẩy!');
      }
    }
    if (e.type === 'ping') {
      near &&
        fx.burst(r.x, r.y, r.z, 4, 6, {
          color: '#fff2a0',
          k: 1,
          s0: 1.2,
          s1: 0.1,
          life: 0.3,
          vx,
          vz,
        });
      audio.play('bonk', vol * 0.35, 1.8);
      if (me) shake = Math.max(shake, 0.2);
    }
    if (e.type === 'boom' && near)
      fx.burst(e.s.x, e.s.y, e.s.z, e.s.kind === 'seed' ? 3 : 18, e.s.kind === 'seed' ? 4 : 12, {
        color: ['#ffd9a0', '#ffffff'],
        s0: 0.5,
        s1: e.s.kind === 'seed' ? 0.9 : 2.8,
        life: 0.5,
      });
    if (e.type === 'dirt' && near)
      fx.burst(e.s.x, e.s.y + 0.4, e.s.z, 5, 5, {
        color: ['#8a5a30', '#6fae3a'],
        s0: 0.5,
        s1: 0.8,
        g: 9,
        life: 0.5,
        vy: 4,
      });
    if (e.type === 'fire') audio.play('fire', vol * 0.35);
    if (e.type === 'bonk') {
      near &&
        fx.burst(r.x, r.y, r.z, 12, 8, {
          color: ['#9fdc4a', '#ffffff', '#ffd23c'],
          k: 2,
          s0: 0.6,
          s1: 0.5,
          g: 9,
          life: 0.8,
        });
      audio.play('bonk', vol);
      if (me) {
        shake = Math.max(shake, 0.6);
        note('Ối, vướng rồi!');
      }
    }
    if (e.type === 'bump') {
      audio.play('bonk', vol * 0.5, 1.3);
      if (me || e.o === p) shake = Math.max(shake, 0.25);
    }
    if (e.type === 'use') {
      if (live && e.item !== 'bubble')
        feed(`${me ? 'Bạn' : r.def.pilot} dùng ${ITEMS[e.item].name}`);
      audio.play(
        e.item === 'honey' || e.item === 'wind' ? 'boost' : e.item === 'bubble' ? 'pop' : 'fire',
        vol,
        0.8,
      );
    }
    if (e.type === 'skill') {
      near &&
        fx.burst(r.x, r.y, r.z, 34, 15, {
          color: [r.def.color, '#ffffff'],
          k: 1,
          s0: 3,
          s1: 0.3,
          life: 0.9,
          vx: vx * 0.6,
          vz: vz * 0.6,
        });
      near && skillStart(r, vx, vz);
      audio.play('skill', vol);
      if (me) big(r.def.skill + '!', r.def.color);
      else if (live) feed(`${r.def.pilot} tung ${r.def.skill}`);
    }
    if (e.type === 'pop') {
      near &&
        fx.burst(r.x, r.y, r.z, 20, 10, {
          color: ['#bff0ff', '#ffd6f4'],
          k: 3,
          s0: 0.5,
          s1: 1.5,
          life: 0.6,
        });
      audio.play('pop', vol);
      if (me) note('Khiên vỡ rồi!');
    }
    if (e.type === 'sneeze') {
      near &&
        fx.burst(r.x, r.y, r.z, 26, 9, {
          color: ['#ffe45c', '#ffd02e', '#fff3b0'],
          s0: 1.2,
          s1: 3,
          life: 1,
          drag: 2.5,
        });
      audio.play('hit', vol * 0.6, 1.4);
      if (me) note('Hắt xì! Phấn hoa!');
    }
    if (e.type === 'roll') audio.play('roll', vol * 0.6);
    if (e.type === 'lap' && me) {
      audio.play('lap');
      big(r.lap === sim.laps - 1 ? 'Vòng cuối!' : 'Vòng ' + (r.lap + 1), '#fff');
    }
    if (e.type === 'finish' && me) {
      audio.play('win');
      big(sim.racers.length > 1 ? 'Hạng ' + r.rank : 'Về đích!');
      G.done = 1e-3;
      r.pilotCheer = true;
      for (let i = 0; i < 90; i++)
        fx.add(
          r.x + (Math.random() - 0.5) * 30,
          r.y + 10 + Math.random() * 12,
          r.z + (Math.random() - 0.5) * 30 + vz * 0.5,
          {
            color: ['#ff5c5c', '#ffd23c', '#5cc8ff', '#7be07b', '#c58bff'][i % 5],
            k: 2,
            s0: 0.8,
            s1: 0.8,
            g: 3,
            life: 4,
            vx: vx * 0.5,
            vz: vz * 0.5,
          },
        );
    }
  }
}
// ---------- Hình ảnh tuyệt chiêu ----------
const ringFx = (r, n, sp, o, vx = 0, vz = 0) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283;
    fx.add(r.x, r.y, r.z, { ...o, vx: Math.cos(a) * sp + vx, vz: Math.sin(a) * sp + vz });
  }
};
function skillStart(r, vx, vz) {
  const id = r.def.id;
  if (id === 'frog')
    ringFx(r, 30, 14, { color: '#bff3ff', s0: 0.8, s1: 2, life: 0.7, drag: 2 }, vx * 0.5, vz * 0.5);
  if (id === 'duck')
    for (const [sp, c] of [
      [34, '#ffffff'],
      [24, '#9fe0ff'],
    ])
      ringFx(r, 44, sp, { color: c, s0: 1.4, s1: 3, life: 0.75, drag: 1.2 }, vx, vz);
  if (id === 'panda')
    ringFx(
      r,
      26,
      9,
      { color: '#7fd14a', k: 2, s0: 1, s1: 0.8, life: 0.8, vy: 3, g: 4 },
      vx * 0.8,
      vz * 0.8,
    );
  if (id === 'rabbit')
    fx.burst(r.x - Math.sin(r.yaw) * 2, r.y, r.z - Math.cos(r.yaw) * 2, 40, 9, {
      color: ['#ff7a1a', '#ffc13c', '#fff0c0'],
      s0: 2.6,
      s1: 0.4,
      life: 0.7,
      vx: vx * 0.3,
      vz: vz * 0.3,
    });
}
function skillLoop(r, s, c) {
  const id = r.def.id;
  const t = uTime.value;
  const q = () => Math.random() - 0.5;
  const at = (sx, f, dy, o) =>
    fx.add(r.x + c * sx + s * f, r.y + dy, r.z - s * sx + c * f, {
      vx: s * r.speed * 0.6,
      vz: c * r.speed * 0.6,
      ...o,
    });
  if (id === 'cat')
    for (const k of [-1, 1])
      at(k * 1.9, -0.5, q() * 0.4, {
        color: Math.random() < 0.5 ? '#ffd23c' : '#ff5a3c',
        vy: 2 + Math.random() * 3,
        g: 10,
        s0: 1,
        s1: 0.3,
        life: 0.5,
      });
  if (id === 'owl' && Math.random() < 0.7)
    at(q() * 4.5, q() * 4, q() * 3, {
      color: Math.random() < 0.6 ? '#b79bff' : '#fff3b0',
      k: 1,
      vx: s * r.speed * 0.9,
      vz: c * r.speed * 0.9,
      s0: 1.3,
      s1: 0.2,
      life: 0.6,
    });
  if (id === 'hedgehog')
    for (let i = 0; i < 5; i++) {
      const a = t * 16 + i * 1.2566;
      at(Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7, {
        color: i % 2 ? '#ffd08a' : '#c9753a',
        k: 1,
        vx: s * r.speed,
        vz: c * r.speed,
        s0: 1.9,
        s1: 0.5,
        life: 0.14,
      });
    }
  if (id === 'panda')
    for (let i = 0; i < 2; i++)
      at(q() * 5, 1 + q() * 3, q() * 3, {
        color: Math.random() < 0.5 ? '#7fd14a' : '#3f9f4a',
        k: 2,
        vx: s * r.speed * 0.8 + q() * 4,
        vz: c * r.speed * 0.8 + q() * 4,
        g: 2,
        s0: 0.7,
        s1: 0.6,
        life: 0.8,
      });
}
// ---------- Khung hình ----------
const nutG = new THREE.IcosahedronGeometry(0.75, 1);
const nutM = new THREE.MeshStandardMaterial({ color: '#8a4a20', roughness: 0.4 });
const seedG = new THREE.SphereGeometry(0.2, 8, 6).scale(1, 1, 3);
const seedM = new THREE.MeshBasicMaterial({ color: '#fff1a0' });
const shotM = [];
function drawShots(dt) {
  while (shotM.length < 60) {
    const m = new THREE.Mesh(seedG, seedM);
    m.visible = false;
    scene.add(m);
    shotM.push(m);
  }
  shotM.forEach((m, i) => {
    const s = sim.shots[i];
    m.visible = !!s && s.kind !== 'wind';
    if (!s) return;
    m.geometry = s.kind === 'nut' ? nutG : seedG;
    m.material = s.kind === 'nut' ? nutM : seedM;
    m.position.set(s.x, s.y, s.z);
    m.rotation.set(s.kind === 'nut' ? uTime.value * 12 : -s.pitch, s.yaw, 0, 'YXZ');
    if (s.kind === 'nut') fx.add(s.x, s.y, s.z, { color: '#ffd9a8', s0: 0.8, s1: 1.6, life: 0.5 });
    if (s.kind === 'wind')
      for (let k = 0; k < 3; k++) {
        const a = uTime.value * 14 + k * 2.1;
        fx.add(s.x + Math.cos(a) * 1.8, s.y + (k - 1) * 1.1, s.z + Math.sin(a) * 1.8, {
          color: k ? '#c9ffe8' : '#ffffff',
          s0: 0.9,
          s1: 1.7,
          life: 0.45,
        });
      }
  });
  for (const c of sim.clouds)
    if (c.kind === 'fire') {
      if (Math.random() < 0.45 && (c.x - cam.position.x) ** 2 + (c.z - cam.position.z) ** 2 < 14000)
        fx.add(
          c.x + (Math.random() - 0.5) * 1.6,
          c.y - 0.4 + Math.random() * 0.6,
          c.z + (Math.random() - 0.5) * 1.6,
          {
            color: ['#ff6a1f', '#ffb02e', '#ffe27a'][(Math.random() * 3) | 0],
            vy: 3.5,
            s0: 1.9,
            s1: 0.3,
            life: 0.6,
          },
        );
    } else if (Math.random() < 0.6)
      fx.add(
        c.x + (Math.random() - 0.5) * 5,
        c.y + (Math.random() - 0.5) * 4,
        c.z + (Math.random() - 0.5) * 5,
        {
          color: Math.random() < 0.5 ? '#ffe45c' : '#ffcf2e',
          s0: 1.4,
          s1: 2.6,
          life: 1.1,
          a: 0.85,
        },
      );
}
function drawViews(dt, al) {
  const t = uTime.value;
  for (const v of views) {
    const r = v.r;
    const o = v.obj;
    const sk = active(r);
    const push = r.boost > 0 || sk;
    v.fade?.(!!sk);
    o.position.set(r.x, r.y + Math.sin(t * 3 + r.slot) * 0.07, r.z);
    o.rotation.set(
      -r.pitch * 0.9 - (sk?.ghost ? Math.cos(Math.PI * (1 - r.sk / sk.t)) * 0.6 : 0),
      r.yaw + (r.drifting ? -r.steer * 0.28 : 0),
      0,
    );
    let z = r.roll;
    if (r.barrel > 0) z += r.barrelDir * (1 - r.barrel / 0.62) * 6.283;
    if (r.spin > 0) {
      z += (1 - r.spin) * 12.56;
    }
    v.body.rotation.z = z;
    v.body.rotation.y = r.spin > 0 ? (1 - r.spin) * 6.283 : 0;
    v.bub.visible = r.shield > 0;
    v.bub.material.uniforms.t.value = t;
    v.pilot?.mixer?.update(dt);
    if (v.pilot && !v.pilot.mixer) v.pilot.obj.rotation.z = -r.steer * 0.2;
    if (v.pilot?.mixer) v.pilot.obj.rotation.z = -(r.steer || 0) * 0.16;
    const s = Math.sin(r.yaw);
    const c = Math.cos(r.yaw);
    const cr = Math.cos(z);
    const sr = Math.sin(z);
    const fast = clamp((r.speed - 38) / 20, 0, 1);
    const near = o.position.distanceToSquared(cam.position) < 16000;
    [-1, 1].forEach((k, i) =>
      fx.pushTrail(
        v.tr[i],
        r.x + c * k * 1.75 * cr - s * 0.6,
        r.y + sr * k * 1.75,
        r.z - s * k * 1.75 * cr - c * 0.6,
        near ? (r.drifting || push ? 0.85 : 0.22 * fast) : 0,
        r.drifting || push ? 2.3 : 1,
      ),
    );
    if (!near) continue;
    const bx = r.x - s * 2;
    const bz = r.z - c * 2;
    if (sk) skillLoop(r, s, c);
    if (push && !sk?.hidden)
      for (let k = 0; k < 2; k++)
        fx.add(
          bx + (Math.random() - 0.5) * 0.5,
          r.y + (Math.random() - 0.5) * 0.5,
          bz + (Math.random() - 0.5) * 0.5,
          {
            color: ['#ff8a1f', '#ffd23c', '#fff6c8'][(Math.random() * 3) | 0],
            vx: s * r.speed * 0.55,
            vz: c * r.speed * 0.55,
            s0: 1.1,
            s1: 0.2,
            life: 0.35,
          },
        );
    if (r.drifting && Math.random() < 0.6)
      fx.add(bx, r.y, bz, {
        color: r.drift > 0.45 ? '#ffb03a' : '#bfe8ff',
        k: 1,
        vx: s * r.speed * 0.4,
        vz: c * r.speed * 0.4,
        vy: Math.random() * 3,
        s0: 1.4,
        s1: 0.2,
        life: 0.4,
      });
    if (r.slow > 0 && Math.random() < 0.4)
      fx.add(r.x, r.y + 0.5, r.z, { color: '#ffe45c', s0: 0.6, s1: 1.4, life: 0.6 });
    if (r.skim > 0.35 && Math.random() < 0.5) {
      const w = world.track.pondDist(r.x, r.z) < -2;
      fx.add(
        bx + c * (Math.random() - 0.5) * 2.4,
        r.y - 1.3,
        bz - s * (Math.random() - 0.5) * 2.4,
        w
          ? {
              color: '#effdff',
              vy: 5 + Math.random() * 3,
              vx: s * r.speed * 0.3,
              vz: c * r.speed * 0.3,
              g: 14,
              s0: 0.5,
              s1: 1.1,
              life: 0.6,
            }
          : {
              color: Math.random() < 0.3 ? '#ffffff' : '#b6ea4a',
              k: 2,
              vy: 3 + Math.random() * 4,
              vx: s * r.speed * 0.5,
              vz: c * r.speed * 0.5,
              g: 9,
              s0: 0.45,
              s1: 0.45,
              life: 0.7,
            },
      );
    }
  }
}
function camera(dt) {
  const p = sim?.player;
  const T = world.track;
  let fov = 62;
  if (G.state === 'race' || G.state === 'result' || G.state === 'pause') {
    if (G.done) {
      const a = 2.6 + uTime.value * 0.25;
      const s = V(p.x + Math.sin(p.yaw + a) * 9, p.y + 2.8, p.z + Math.cos(p.yaw + a) * 9);
      s.y = Math.max(s.y, T.surface(s.x, s.z) + 2);
      camP.lerp(s, 1 - Math.exp(-5 * dt));
      camL.lerp(V(p.x, p.y + 0.4, p.z), 1 - Math.exp(-12 * dt));
    } else {
      camYaw += wrapAngle(p.vyaw - camYaw) * (1 - Math.exp(-6.5 * dt));
      const s = Math.sin(camYaw);
      const c = Math.cos(camYaw);
      const d = 8.4 + boostV * 1.5;
      const tp = V(p.x - s * d, p.y + 2.7 - p.pitch * 1.6, p.z - c * d);
      if (T.at(p.idx).tun > 0.3) tp.y = Math.min(tp.y, T.surface(p.x, p.z) + 11.5);
      tp.y = Math.max(tp.y, T.surface(tp.x, tp.z) + 2.7);
      camP.x = tp.x;
      camP.z = tp.z;
      camP.y = lerp(camP.y, tp.y, 1 - Math.exp(-9 * dt));
      camL.set(
        p.x + s * 13,
        lerp(camL.y, p.y + 1.7 + p.pitch * 6, 1 - Math.exp(-9 * dt)),
        p.z + c * 13,
      );
      fov = 64 + boostV * 17;
    }
  } else if (G.state === 'intro') {
    const segs = [
      [0.1, 9, 12, 1],
      [0.6, -16, 8, 1],
      [0.985, 6, 7, 1],
    ];
    const k = Math.min(2, (G.t / 2.2) | 0);
    const u = G.t / 2.2 - k;
    const g = segs[k];
    const i = g[0] * T.N + u * 14;
    const q = T.at(i);
    const w = T.at(i + 26);
    camP.set(
      q.x + q.rx * g[1] * (1 - u * 0.4),
      T.surface(q.x, q.z) + g[2] - u * 2,
      q.z + q.rz * g[1] * (1 - u * 0.4),
    );
    camL.set(w.x, T.surface(w.x, w.z) + 5, w.z);
    fov = 58;
  } else if (G.state === 'menu' || G.state === 'title' || G.state === 'load') {
    const f = sim?.racers[((uTime.value / 9) | 0) % 8];
    if (f) {
      const k = (uTime.value / 9) | 0;
      const a = [2.7, 0.5, 3.9, 5.6][k % 4];
      const s = V(
        f.x + Math.sin(f.yaw + a) * 10,
        f.y + 2 + (k % 3),
        f.z + Math.cos(f.yaw + a) * 10,
      );
      s.y = Math.max(s.y, T.surface(s.x, s.z) + 2.6);
      if (camera.k !== k) {
        camP.copy(s);
        camera.k = k;
      }
      camP.lerp(s, 1 - Math.exp(-6 * dt));
      camL.set(f.x, f.y + 0.5, f.z);
      fov = 55;
    }
  } else if (show) {
    const w = (x, y, z) => show.g.localToWorld(V(x, y, z));
    show.g.updateMatrixWorld();
    camP.copy(w(0.8, 8.2, -15.5));
    camL.copy(w(0.9, 5.6, 0));
    fov = 46;
  }
  shake = Math.max(0, shake - dt * 2.2);
  const h = shake * shake * 0.9;
  cam.position.set(
    camP.x + (Math.random() - 0.5) * h,
    camP.y + (Math.random() - 0.5) * h,
    camP.z + (Math.random() - 0.5) * h,
  );
  cam.up.set(0, 1, 0);
  cam.lookAt(camL);
  if (G.state === 'race' && !G.done) cam.rotateZ(-(p.steer || 0) * 0.07);
  cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-7 * dt));
  cam.updateProjectionMatrix();
}
let prev = performance.now();
let fps = 60;
let cpu = 0;
const box =
  P.has('fps') &&
  fpsBox(
    R,
    () =>
      `${LEVELS[qLevel()].name}${store.q === 'auto' ? ' (tự động, nét ' + Math.round(STEPS[qStep()] * 100) + '%' + (auto.lock ? ', nghẽn CPU' : '') + ')' : ''}`,
  );
const stat = { n: 0, t: 0, worst: 0 };
function frame(now) {
  const c0 = performance.now();
  const raw = (now - prev) / 1000;
  const real = Math.min(0.1, raw);
  prev = now;
  box && box(raw, cpu);
  if (store.q === 'auto') {
    if (G.state === 'pause') auto.settle();
    else {
      auto.race(G.state === 'race');
      if (auto.frame(raw, cpu)) applyQ();
    }
  }
  const dt = real;
  stat.n++;
  stat.t += real;
  stat.worst = Math.max(stat.worst, real);
  fps = lerp(fps, 1 / Math.max(real, 1e-3), 0.05);
  if (world) {
    const st = G.state;
    const run = ['menu', 'title', 'race', 'result'].includes(st);
    if (st === 'intro') {
      G.t += dt;
      if (G.t > 6.5 || press.Space || press.Enter) {
        hud();
        camYaw = sim.player.yaw;
        const p = sim.player;
        camP.set(p.x - Math.sin(camYaw) * 9, p.y + 3, p.z - Math.cos(camYaw) * 9);
        camL.y = p.y + 1.7;
      }
      for (const c in press) press[c] = false;
    }
    if (sim && run) {
      acc += dt;
      while (acc >= DT) {
        acc -= DT;
        sim.step(st === 'race' ? readInput() : { steer: 0, pitch: 0 });
      }
      events();
    }
    if (sim && st !== 'pause') {
      drawViews(dt);
      drawShots(dt);
    }
    if (show) {
      show.t += dt;
      show.pl.obj.rotation.y = 0.9 + show.t * 0.55 + Math.PI;
      show.pl.obj.position.y = 7.7 + Math.sin(show.t * 1.6) * 0.18;
      show.pi.mixer?.update(dt);
      if (show.pi.mixer && show.t > 2.6 && !show.idle) {
        show.pi.play('Idle');
        show.idle = 1;
      }
      if (show.t < 0.1) show.idle = 0;
    }
    const p = sim?.player;
    if (st === 'race') {
      boostV = lerp(boostV, p.boost > 0 || p.sk > 0 ? 1 : 0, 1 - Math.exp(-6 * dt));
      audio.engine(!G.done, p.speed, boostV);
      drawHud(dt);
      if (G.done) {
        G.done += dt;
        if (G.done > 4) results();
      }
    } else boostV = lerp(boostV, 0, 0.1);
    hurt = Math.max(0, hurt - dt * 0.9);
    camera(dt);
    if (st !== 'pause') {
      world.update(dt, cam, p ? V(p.x, p.y, p.z) : null, sim);
      fx.update(dt, innerHeight * R.getPixelRatio() * 0.42);
    }
    post.fx.uniforms.b.value = st === 'race' ? boostV : 0;
    post.fx.uniforms.t.value = uTime.value;
    post.fx.uniforms.hurt.value = hurt * 0.8;
    world.moteU.k.value = Math.min(1, R.getPixelRatio());
    const ev = LEVELS[qLevel()].every;
    if (ev > 1) R.shadowMap.needsUpdate = shN++ % ev === 0;
    post.c.render(dt);
  }
  cpu = (performance.now() - c0) / 1000;
  requestAnimationFrame(frame);
}
(async () => {
  html(
    `<div class="cover" style="background-image:url(assets/img/title.webp)"><div><div class="logo out">Cánh <b>Cỏ</b></div><div class="bar"><i></i></div></div></div>`,
  );
  await loadAll((v) => ($('.bar i').style.width = v * 90 + '%'));
  await document.fonts.load('800 20px "Baloo 2"');
  applyQ();
  loadWorld('garden');
  demo();
  toTitle();
  requestAnimationFrame(frame);
  window.__g = {
    G,
    get sim() {
      return sim;
    },
    get world() {
      return world;
    },
    audio,
    cam,
    R,
    post,
    stat,
    auto,
    applyQ,
    ASSET_REPORT,
    go,
    toMenu,
    toPick,
    results,
    keys,
    press,
    fps: () => fps,
    frame: () => post.c.render(0.016),
  };
  if (P.has('go')) {
    G.player = +(P.get('p') || 0);
    G.mode = P.get('mode') || 'race';
    go(P.get('go'));
    if (P.has('skip')) G.t = 9;
  }
})();
