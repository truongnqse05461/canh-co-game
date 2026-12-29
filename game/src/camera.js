// Camera cho từng màn: bám theo máy bay, lượn quanh khi về đích, bay giới thiệu, sân khấu.
import { game } from './game-state.js';
import { camera } from './graphics.js';
import { vec3 } from './three-utils.js';
import { lerp, wrapAngle } from './math.js';
import { worldTime } from './world/shader-common.js';

const DEFAULT_FOV = 62;
const cameraPosition = vec3(0, 20, -20);
const cameraTarget = vec3();
let cameraYaw = 0;
let menuSlot = -1;

// Đặt camera ngay sau lưng người chơi lúc bắt đầu đếm ngược
export function placeBehindPlayer() {
  const player = game.sim.player;
  cameraYaw = player.yaw;
  cameraPosition.set(
    player.x - Math.sin(cameraYaw) * 9,
    player.y + 3,
    player.z - Math.cos(cameraYaw) * 9,
  );
  cameraTarget.y = player.y + 1.7;
}

// Các hàm dưới đặt cameraPosition, cameraTarget và trả về góc nhìn (fov)
function orbitFinish(player, track, dt) {
  const angle = 2.6 + worldTime.value * 0.25;
  const position = vec3(
    player.x + Math.sin(player.yaw + angle) * 9,
    player.y + 2.8,
    player.z + Math.cos(player.yaw + angle) * 9,
  );
  position.y = Math.max(position.y, track.surface(position.x, position.z) + 2);
  cameraPosition.lerp(position, 1 - Math.exp(-5 * dt));
  cameraTarget.lerp(vec3(player.x, player.y + 0.4, player.z), 1 - Math.exp(-12 * dt));
  return DEFAULT_FOV;
}

function chasePlayer(player, track, dt) {
  cameraYaw += wrapAngle(player.velocityYaw - cameraYaw) * (1 - Math.exp(-6.5 * dt));
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  const distance = 8.4 + game.boostView * 1.5;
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
  return 64 + game.boostView * 17;
}

function flyIntro(track) {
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
  return 58;
}

// Mỗi 9 giây chuyển sang một máy bay khác
function followDemo(track, dt) {
  const slot = (worldTime.value / 9) | 0;
  const racer = game.sim?.racers[slot % 8];
  if (!racer) return DEFAULT_FOV;
  const angle = [2.7, 0.5, 3.9, 5.6][slot % 4];
  const position = vec3(
    racer.x + Math.sin(racer.yaw + angle) * 10,
    racer.y + 2 + (slot % 3),
    racer.z + Math.cos(racer.yaw + angle) * 10,
  );
  position.y = Math.max(position.y, track.surface(position.x, position.z) + 2.6);
  if (menuSlot !== slot) {
    cameraPosition.copy(position);
    menuSlot = slot;
  }
  cameraPosition.lerp(position, 1 - Math.exp(-6 * dt));
  cameraTarget.set(racer.x, racer.y + 0.5, racer.z);
  return 55;
}

function frameStage() {
  const toWorld = (x, y, z) => game.stage.group.localToWorld(vec3(x, y, z));
  game.stage.group.updateMatrixWorld();
  cameraPosition.copy(toWorld(0.8, 8.2, -15.5));
  cameraTarget.copy(toWorld(0.9, 5.6, 0));
  return 46;
}

function aimCamera(player, track, dt) {
  const { state } = game;
  if (['race', 'result', 'pause'].includes(state))
    return game.finishElapsed ? orbitFinish(player, track, dt) : chasePlayer(player, track, dt);
  if (state === 'intro') return flyIntro(track);
  if (['menu', 'title', 'load'].includes(state)) return followDemo(track, dt);
  return game.stage ? frameStage() : DEFAULT_FOV;
}

export function updateCamera(dt) {
  const player = game.sim?.player;
  const fov = aimCamera(player, game.world.track, dt);
  game.shake = Math.max(0, game.shake - dt * 2.2);
  const jitter = game.shake * game.shake * 0.9;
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
