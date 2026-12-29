// Dựng một cuộc đua: nạp cảnh, tạo máy bay, vào màn giới thiệu.
import { audio } from './audio.js';
import { setScreen } from './dom.js';
import { ParticleSystem } from './fx.js';
import { game, urlParams } from './game-state.js';
import { applyQuality, post, resetShadowTimer, scene } from './graphics.js';
import { warmHud } from './hud.js';
import { clearPresses } from './input.js';
import { QUALITY_LEVELS } from './quality.js';
import { createView } from './race-view.js';
import { autoQuality, qualityLevel } from './settings.js';
import { DT } from './racer.js';
import { Sim } from './sim.js';
import { clearStage } from './stage.js';
import { Track, TRACKS } from './track.js';
import { warmUp } from './warm-up.js';
import { World } from './world/index.js';

// Thời gian mô phỏng còn dư, giây
let accumulator = 0;

export function loadWorld(id) {
  if (game.world?.track.def.id === id && game.fx) return;
  game.world?.dispose();
  game.fx?.dispose();
  game.views.forEach((view) => scene.remove(view.obj));
  game.views = [];
  game.world = new World(scene, new Track(TRACKS[id]), QUALITY_LEVELS[qualityLevel()]);
  resetShadowTimer();
  game.fx = new ParticleSystem(scene);
  scene.environmentIntensity = TRACKS[id].night ? 0.2 : 0.22;
  post.bloom.strength = TRACKS[id].night ? 0.55 : 0.13;
}

function startSim(options) {
  const { fx } = game;
  game.views.forEach((view) => scene.remove(view.obj));
  fx.trails.forEach((trail) => scene.remove(trail.mesh));
  fx.trails = [];
  game.sim = new Sim(game.world.track, options);
  game.views = game.sim.racers.map(createView);
  accumulator = 0;
}

// Chạy mô phỏng theo bước cố định cho đủ dt giây. getControls được gọi trước mỗi bước.
export function advanceSim(dt, getControls) {
  accumulator += dt;
  while (accumulator >= DT) {
    accumulator -= DT;
    game.sim.step(getControls());
  }
}

// Cảnh tự bay phía sau màn hình chính
export function startDemo() {
  loadWorld(game.trackId);
  startSim({ player: Math.floor(Math.random() * 8), autopilot: true, laps: 99 });
  game.sim.count = 0.01;
}

const introTitle = (id) => {
  if (game.mode === 'tour') return 'Chặng ' + (id === 'garden' ? 1 : 2);
  return game.mode === 'time' ? 'Tính giờ' : 'Đua một chặng';
};

export function startRace(id) {
  clearStage();
  autoQuality.race(false);
  autoQuality.begin();
  applyQuality();
  clearPresses();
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
    `<div class="intro out"><u>${introTitle(id)}</u>${track.name}<small>${track.desc}<br>Nhấn Space để bỏ qua</small></div>`,
  );
  warmHud();
}
