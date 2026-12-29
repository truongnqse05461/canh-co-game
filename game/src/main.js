// Điểm vào: khởi động, nối các màn hình và chạy vòng lặp khung hình.
import './style.css';
import { ASSET_REPORT, loadAssets } from './assets.js';
import { audio } from './audio.js';
import { placeBehindPlayer, updateCamera } from './camera.js';
import { $, setScreen } from './dom.js';
import { createFpsOverlay } from './fps.js';
import { game, urlParams } from './game-state.js';
import { applyQuality, camera, post, renderer, scheduleShadow } from './graphics.js';
import { startHud, updateHud } from './hud.js';
import { clearPresses, keys, listenKeyboard, press, readInput } from './input.js';
import { lerp } from './math.js';
import { QUALITY_LEVELS, RESOLUTION_STEPS } from './quality.js';
import { handleRaceEvents } from './race-events.js';
import { drawViews } from './race-view.js';
import { advanceSim, loadWorld, startDemo, startRace } from './race.js';
import { pause } from './screens/dialogs.js';
import { showMenu, showTitle } from './screens/menu.js';
import { registerScreens } from './screens/navigation.js';
import { showPlaneSelect } from './screens/plane-select.js';
import { showResults } from './screens/results.js';
import { showTrackSelect } from './screens/track-select.js';
import { autoQuality, qualityLevel, resolutionStep, settingsStore } from './settings.js';
import { drawShots } from './shot-view.js';
import { updateStage } from './stage.js';
import { vec3 } from './three-utils.js';
import { worldTime } from './world/shader-common.js';

const INTRO_SECONDS = 6.5;
// Về đích xong, chờ rồi mới hiện kết quả
const FINISH_SECONDS = 4;
// Các màn có mô phỏng chạy
const RUNNING_STATES = ['menu', 'title', 'race', 'result'];
const NO_INPUT = { steer: 0, pitch: 0 };

const stats = { frames: 0, seconds: 0, worst: 0 };
let previousTime = performance.now();
let fps = 60;
// Thời gian CPU của khung trước, giây
let cpu = 0;

registerScreens({
  menu: showMenu,
  planeSelect: showPlaneSelect,
  trackSelect: showTrackSelect,
});

listenKeyboard({
  onKey(code) {
    if (code === 'Escape' && game.state === 'race') pause();
    if (game.state === 'title') showMenu();
  },
  onBlur() {
    if (game.state === 'race' && !urlParams.has('auto')) pause(true);
  },
});

function describeQuality() {
  const name = QUALITY_LEVELS[qualityLevel()].name;
  if (settingsStore.quality !== 'auto') return name;
  const sharpness = Math.round(RESOLUTION_STEPS[resolutionStep()] * 100);
  return `${name} (tự động, nét ${sharpness}%${autoQuality.lock ? ', nghẽn CPU' : ''})`;
}

const fpsOverlay = urlParams.has('fps') ? createFpsOverlay(renderer, describeQuality) : null;

function updateAutoQuality(seconds) {
  if (settingsStore.quality !== 'auto') return;
  if (game.state === 'pause') {
    autoQuality.settle();
    return;
  }
  autoQuality.race(game.state === 'race');
  if (autoQuality.frame(seconds, cpu)) applyQuality();
}

function updateIntro(dt) {
  game.introTime += dt;
  if (game.introTime > INTRO_SECONDS || press.Space || press.Enter) {
    startHud();
    placeBehindPlayer();
  }
  clearPresses();
}

function updateRace(dt) {
  const player = game.sim.player;
  const isBoosted = player.boost > 0 || player.skillTime > 0;
  game.boostView = lerp(game.boostView, isBoosted ? 1 : 0, 1 - Math.exp(-6 * dt));
  audio.engine(!game.finishElapsed, player.speed, game.boostView);
  updateHud();
  if (game.finishElapsed) {
    game.finishElapsed += dt;
    if (game.finishElapsed > FINISH_SECONDS) showResults();
  }
}

function render(state, dt) {
  const { screenPass, composer } = post;
  screenPass.uniforms.b.value = state === 'race' ? game.boostView : 0;
  screenPass.uniforms.t.value = worldTime.value;
  screenPass.uniforms.hurt.value = game.hurt * 0.8;
  game.world.moteUniforms.k.value = Math.min(1, renderer.getPixelRatio());
  scheduleShadow();
  composer.render(dt);
}

function updateGame(dt) {
  // Giữ trạng thái lúc đầu khung, kể cả khi giữa chừng chuyển màn
  const { state, sim } = game;
  if (state === 'intro') updateIntro(dt);
  if (sim && RUNNING_STATES.includes(state)) {
    advanceSim(dt, () => (state === 'race' ? readInput() : NO_INPUT));
    handleRaceEvents();
  }
  if (sim && state !== 'pause') {
    drawViews(dt);
    drawShots();
  }
  updateStage(dt);
  if (state === 'race') updateRace(dt);
  else game.boostView = lerp(game.boostView, 0, 0.1);
  game.hurt = Math.max(0, game.hurt - dt * 0.9);
  updateCamera(dt);
  if (state !== 'pause') {
    const player = sim?.player;
    const focus = player ? vec3(player.x, player.y, player.z) : null;
    game.world.update(dt, camera, focus, sim);
    game.fx.update(dt, innerHeight * renderer.getPixelRatio() * 0.42);
  }
  render(state, dt);
}

function frame(now) {
  const startTime = performance.now();
  const raw = (now - previousTime) / 1000;
  const dt = Math.min(0.1, raw);
  previousTime = now;
  fpsOverlay?.(raw, cpu);
  updateAutoQuality(raw);
  stats.frames++;
  stats.seconds += dt;
  stats.worst = Math.max(stats.worst, dt);
  fps = lerp(fps, 1 / Math.max(dt, 1e-3), 0.05);
  if (game.world) updateGame(dt);
  cpu = (performance.now() - startTime) / 1000;
  requestAnimationFrame(frame);
}

// Cửa cho các script trong game/tools đọc trạng thái và điều khiển game
function exposeForTools() {
  window.__g = {
    game,
    get sim() {
      return game.sim;
    },
    get world() {
      return game.world;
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
    results: showResults,
    keys,
    press,
    fps: () => fps,
    frame: () => post.composer.render(0.016),
  };
}

// ?go=garden vào thẳng cuộc đua, dùng khi thử nghiệm
function startFromUrl() {
  if (!urlParams.has('go')) return;
  game.playerIndex = +(urlParams.get('p') || 0);
  game.mode = urlParams.get('mode') || 'race';
  startRace(urlParams.get('go'));
  if (urlParams.has('skip')) game.introTime = 9;
}

async function boot() {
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
  exposeForTools();
  startFromUrl();
}

boot();
