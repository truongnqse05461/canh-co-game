// Bảng thông tin khi đua: thứ hạng, bảo bối, thanh lực, bản đồ nhỏ, lời thoại, chữ lớn giữa màn hình.
import { hasImage, imageUrl } from './assets.js';
import { $, face, formatTime, setScreen, ui } from './dom.js';
import { game } from './game-state.js';
import { camera } from './graphics.js';
import { vec3 } from './three-utils.js';
import { clamp } from './math.js';
import { ITEMS, ROSTER } from './roster.js';
import { SKILLS } from './skills.js';
import { worldTime } from './world/shader-common.js';

let hudElements;
let noteTimer;

const hudHtml = () => {
  const def = game.sim.player.def;
  return `<div class="hud"><div class="slot"><div class="it"></div><div class="sk">${face(def)}<kbd>Q</kbd></div><div class="iname out"></div></div><div class="say"></div><div class="ord">${game.sim.racers.map((racer) => face(racer.def, racer.isPlayer ? 'me' : '')).join('')}</div><div class="lap out"></div><div class="feed"></div><div class="rank"><div class="n out"></div><div class="i out"></div></div><canvas class="map" width="360" height="360"></canvas><div class="gauge"><i><b></b></i><i><b></b></i></div><div class="card tip">Giữ Space khi bẻ lái để lượn gắt · F bắn · E bảo bối · Q tuyệt chiêu · Shift lộn vòng</div><div class="note out"></div><div class="aim"></div><div class="ret"></div></div>`;
};

// Vẽ sẵn bảng thông tin gần như trong suốt ở màn giới thiệu: chữ viền dày vẽ lần đầu làm Chrome khựng khoảng 70 ms
export function warmHud() {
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

export function startHud() {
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
  const track = game.world.track;
  const box = track.box;
  const scale = 320 / Math.max(box.x1 - box.x0 - 70, box.z1 - box.z0 - 70);
  const centerX = (box.x0 + box.x1) / 2;
  const centerZ = (box.z0 + box.z1) / 2;
  hudElements.toMap = (x, z) => [180 - (x - centerX) * scale, 180 - (z - centerZ) * scale];
}

export function say(racer) {
  const bubble = hudElements?.say;
  if (!bubble || game.nextSayTime > worldTime.value) return;
  game.nextSayTime = worldTime.value + 6;
  bubble.innerHTML = `${face(racer.def)}<div><small>${racer.def.pilot}</small>${racer.def.lines[(Math.random() * 2) | 0]}</div>`;
  bubble.classList.add('on');
  setTimeout(() => bubble.classList.remove('on'), 2600);
}

export function feed(text) {
  if (!hudElements) return;
  const line = document.createElement('div');
  line.textContent = text;
  hudElements.feed.append(line);
  if (hudElements.feed.children.length > 4) hudElements.feed.firstChild.remove();
  setTimeout(() => line.remove(), 3400);
}

export function note(text) {
  if (!hudElements) return;
  hudElements.note.textContent = text;
  hudElements.note.classList.add('on');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => hudElements.note.classList.remove('on'), 1100);
}

export function showBanner(text, color = '') {
  const banner = document.createElement('div');
  banner.className = 'big out a';
  banner.style.color = color;
  banner.textContent = text;
  if (String(text).length > 5) banner.style.fontSize = '7.5rem';
  ui.append(banner);
  setTimeout(() => banner.remove(), 900);
}

// Chỉ sửa HTML khi giá trị đổi
function update(key, value, apply) {
  const { last } = hudElements;
  if (last[key] === value) return;
  last[key] = value;
  apply(value);
}

function showItem(player) {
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
}

function updateText(sim) {
  const player = sim.player;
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
  update('it', player.item + player.itemCount, () => showItem(player));
}

function updateGauges(sim) {
  const player = sim.player;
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
}

function drawMinimap(sim, track) {
  const map = hudElements.map;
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
}

// Đặt một phần tử HTML đúng chỗ của điểm (x, y, z) trên màn hình
function placeAt(element, x, y, z) {
  const projected = vec3(x, y, z).project(camera);
  const visible = projected.z < 1 && Math.abs(projected.x) < 1;
  element.style.display = visible ? '' : 'none';
  if (visible) {
    element.style.left = (projected.x + 1) * 50 + '%';
    element.style.top = (1 - projected.y) * 50 + '%';
  }
}

function placeMarkers(sim) {
  const player = sim.player;
  const cosPitch = Math.cos(player.pitch);
  placeAt(
    hudElements.aim,
    player.x + Math.sin(player.yaw) * 45 * cosPitch,
    player.y + Math.sin(player.pitch) * 45,
    player.z + Math.cos(player.yaw) * 45 * cosPitch,
  );
  const target = sim.target(player, 95);
  if (target && !player.finished) placeAt(hudElements.reticle, target.x, target.y, target.z);
  else hudElements.reticle.style.display = 'none';
}

export function updateHud() {
  const { sim, world } = game;
  updateText(sim);
  updateGauges(sim);
  drawMinimap(sim, world.track);
  placeMarkers(sim);
}
