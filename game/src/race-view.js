// Hình của các máy bay đang đua: tư thế, vệt gió đầu cánh, lửa đẩy, bụi khi lượn sát đất.
import { game } from './game-state.js';
import { camera, scene } from './graphics.js';
import { clamp } from './math.js';
import { makePlane } from './planes.js';
import { skillLoop } from './skill-effects.js';
import { activeSkill } from './skills.js';
import { worldTime } from './world/shader-common.js';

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
  view.fade = (value) => {
    if (value !== isFaded) {
      isFaded = value;
      for (const [mesh, solid, faded] of swaps) mesh.material = value ? faded : solid;
    }
  };
}

export function createView(racer) {
  const view = makePlane(racer.def);
  view.racer = racer;
  view.obj.rotation.order = 'YXZ';
  view.trails = [-1, 1].map(() =>
    game.fx.trail(racer.isPlayer ? racer.def.color : '#ffffff', racer.isPlayer ? 0.1 : 0.07),
  );
  scene.add(view.obj);
  if (racer.def.id === 'owl') makeFade(view);
  return view;
}

// Đặt vị trí và góc nghiêng, trả về góc lăn đang vẽ
function poseView(view, skill, dt) {
  const time = worldTime.value;
  const racer = view.racer;
  const object = view.obj;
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
  return roll;
}

function drawTrails(view, roll, near, isPushed) {
  const racer = view.racer;
  const sin = Math.sin(racer.yaw);
  const cos = Math.cos(racer.yaw);
  const cosRoll = Math.cos(roll);
  const sinRoll = Math.sin(roll);
  const fast = clamp((racer.speed - 38) / 20, 0, 1);
  [-1, 1].forEach((side, i) =>
    game.fx.pushTrail(
      view.trails[i],
      racer.x + cos * side * 1.75 * cosRoll - sin * 0.6,
      racer.y + sinRoll * side * 1.75,
      racer.z - sin * side * 1.75 * cosRoll - cos * 0.6,
      near ? (racer.drifting || isPushed ? 0.85 : 0.22 * fast) : 0,
      racer.drifting || isPushed ? 2.3 : 1,
    ),
  );
}

// tail: điểm ngay sau đuôi máy bay
function drawBoostFlame(racer, tail) {
  for (let k = 0; k < 2; k++)
    game.fx.add(
      tail.x + (Math.random() - 0.5) * 0.5,
      racer.y + (Math.random() - 0.5) * 0.5,
      tail.z + (Math.random() - 0.5) * 0.5,
      {
        color: ['#ff8a1f', '#ffd23c', '#fff6c8'][(Math.random() * 3) | 0],
        vx: tail.sin * racer.speed * 0.55,
        vz: tail.cos * racer.speed * 0.55,
        startSize: 1.1,
        endSize: 0.2,
        life: 0.35,
      },
    );
}

function drawDriftSparks(racer, tail) {
  if (racer.drifting && Math.random() < 0.6)
    game.fx.add(tail.x, racer.y, tail.z, {
      color: racer.drift > 0.45 ? '#ffb03a' : '#bfe8ff',
      shape: 1,
      vx: tail.sin * racer.speed * 0.4,
      vz: tail.cos * racer.speed * 0.4,
      vy: Math.random() * 3,
      startSize: 1.4,
      endSize: 0.2,
      life: 0.4,
    });
}

function drawPollenDrip(racer) {
  if (racer.slow > 0 && Math.random() < 0.4)
    game.fx.add(racer.x, racer.y + 0.5, racer.z, {
      color: '#ffe45c',
      startSize: 0.6,
      endSize: 1.4,
      life: 0.6,
    });
}

// Bay sát mặt đất thì cỏ bay, sát mặt nước thì tóe nước
function drawSkim(racer, tail) {
  if (racer.skim > 0.35 && Math.random() < 0.5) {
    const overWater = game.world.track.pondDist(racer.x, racer.z) < -2;
    game.fx.add(
      tail.x + tail.cos * (Math.random() - 0.5) * 2.4,
      racer.y - 1.3,
      tail.z - tail.sin * (Math.random() - 0.5) * 2.4,
      overWater
        ? {
            color: '#effdff',
            vy: 5 + Math.random() * 3,
            vx: tail.sin * racer.speed * 0.3,
            vz: tail.cos * racer.speed * 0.3,
            gravity: 14,
            startSize: 0.5,
            endSize: 1.1,
            life: 0.6,
          }
        : {
            color: Math.random() < 0.3 ? '#ffffff' : '#b6ea4a',
            shape: 2,
            vy: 3 + Math.random() * 4,
            vx: tail.sin * racer.speed * 0.5,
            vz: tail.cos * racer.speed * 0.5,
            gravity: 9,
            startSize: 0.45,
            endSize: 0.45,
            life: 0.7,
          },
    );
  }
}

export function drawViews(dt) {
  for (const view of game.views) {
    const racer = view.racer;
    const skill = activeSkill(racer);
    const isPushed = racer.boost > 0 || skill;
    const roll = poseView(view, skill, dt);
    const near = view.obj.position.distanceToSquared(camera.position) < 16000;
    drawTrails(view, roll, near, isPushed);
    if (!near) continue;
    const sin = Math.sin(racer.yaw);
    const cos = Math.cos(racer.yaw);
    const tail = { x: racer.x - sin * 2, z: racer.z - cos * 2, sin, cos };
    if (skill) skillLoop(racer, sin, cos);
    if (isPushed && !skill?.hidden) drawBoostFlame(racer, tail);
    drawDriftSparks(racer, tail);
    drawPollenDrip(racer);
    drawSkim(racer, tail);
  }
}
