// Hình ảnh riêng của từng tuyệt chiêu.
import { game } from './game-state.js';
import { worldTime } from './world/shader-common.js';

function burstRing(racer, count, speed, options, vx = 0, vz = 0) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * 6.283;
    game.fx.add(racer.x, racer.y, racer.z, {
      ...options,
      vx: Math.cos(angle) * speed + vx,
      vz: Math.sin(angle) * speed + vz,
    });
  }
}

// Một lần, lúc tung chiêu
export function skillStart(racer, vx, vz) {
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
        { color, startSize: 1.4, endSize: 3, life: 0.75, drag: 1.2 },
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
    game.fx.burst(
      racer.x - Math.sin(racer.yaw) * 2,
      racer.y,
      racer.z - Math.cos(racer.yaw) * 2,
      40,
      9,
      {
        color: ['#ff7a1a', '#ffc13c', '#fff0c0'],
        startSize: 2.6,
        endSize: 0.4,
        life: 0.7,
        vx: vx * 0.3,
        vz: vz * 0.3,
      },
    );
}

// Mỗi khung hình khi chiêu còn hiệu lực
export function skillLoop(racer, sin, cos) {
  const id = racer.def.id;
  const time = worldTime.value;
  const jitter = () => Math.random() - 0.5;
  const addAt = (side, forward, up, options) =>
    game.fx.add(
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
    for (const side of [-1, 1])
      addAt(side * 1.9, -0.5, jitter() * 0.4, {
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
      const angle = time * 16 + i * 1.2566;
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
