// Biến sự kiện của mô phỏng thành hạt, âm thanh và chữ trên màn hình.
import { audio } from './audio.js';
import { game } from './game-state.js';
import { camera } from './graphics.js';
import { feed, note, say, showBanner } from './hud.js';
import { clamp } from './math.js';
import { ITEMS } from './roster.js';
import { skillStart } from './skill-effects.js';

function burstAt(point, count, speed, options) {
  game.fx.burst(point.x, point.y, point.z, count, speed, options);
}

// Mỗi loại sự kiện một hàm. isMe: chuyện của người chơi. near: đủ gần để thấy hạt.
const HANDLERS = {
  count({ event }) {
    showBanner(event.number);
    audio.play('count');
  },

  go() {
    if (game.state !== 'menu') {
      showBanner('BAY!', '#fff');
      audio.play('go');
    }
  },

  star({ event, racer, near, volume }) {
    if (near)
      burstAt(event.pickup, 9, 7, {
        color: ['#ffd84a', '#fff3a8'],
        shape: 1,
        startSize: 1.3,
        endSize: 0.2,
        life: 0.6,
      });
    audio.play('star', volume * 0.55, 1 + racer.stars * 0.05);
  },

  box({ event, near, volume }) {
    if (near)
      burstAt(event.pickup, 22, 13, {
        color: ['#ff7a5c', '#ffd23c', '#5cc8ff', '#7be07b', '#ffffff'],
        shape: 2,
        startSize: 0.75,
        endSize: 0.4,
        gravity: 10,
        life: 1,
      });
    audio.play('box', volume * 0.8);
  },

  ring({ racer, isMe, near, volume, vx, vz }) {
    for (let i = 0; i < 26 && near; i++) {
      const angle = (i / 26) * 6.283;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      game.fx.add(racer.x, racer.y, racer.z, {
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
  },

  driftboost({ racer, near, volume, vx, vz }) {
    if (near)
      burstAt(racer, 14, 6, {
        color: ['#ff9d2e', '#ffe27a'],
        shape: 1,
        startSize: 2,
        endSize: 0.3,
        life: 0.5,
        vx: vx * 0.4,
        vz: vz * 0.4,
      });
    audio.play('boost', volume * 0.7, 1.2);
  },

  charge({ isMe }) {
    if (!isMe) return;
    audio.play('pop', 0.4, 1.5);
  },

  hit({ event, racer, isMe, live, near, distance, volume, vx, vz, player }) {
    if (near) {
      burstAt(racer, 22, 11, {
        color: ['#ffffff', '#f3ead8'],
        startSize: 1.4,
        endSize: 3.6,
        life: 0.8,
        drag: 3,
        vx: vx * 0.3,
        vz: vz * 0.3,
      });
      burstAt(racer, 14, 16, {
        color: ['#ffd23c', '#ff6b4a'],
        shape: 1,
        startSize: 2.4,
        endSize: 0.2,
        life: 0.6,
      });
    }
    audio.play('hit', volume);
    if (isMe) {
      game.shake = 1;
      game.hurt = 1;
      note('Trúng đòn rồi!');
    } else if (event.by === player && live) note('Bắn trúng ' + racer.def.pilot + '!');
    if (live && event.by && event.by !== racer) {
      feed(
        `${event.by === player ? 'Bạn' : event.by.def.pilot} hạ ${racer === player ? 'bạn' : racer.def.pilot}`,
      );
      if (event.by !== player && distance < 60) say(event.by);
    }
  },

  burn({ event, racer, isMe, live, near, volume, vx, vz, player }) {
    if (near)
      burstAt(racer, 18, 8, {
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
  },

  push({ racer, isMe, near, vx, vz }) {
    if (near)
      burstAt(racer, 10, 9, {
        color: '#dff6ff',
        startSize: 0.8,
        endSize: 2,
        life: 0.5,
        vx,
        vz,
      });
    if (isMe) {
      game.shake = Math.max(game.shake, 0.6);
      note('Bị sóng đẩy!');
    }
  },

  ping({ racer, isMe, near, volume, vx, vz }) {
    if (near)
      burstAt(racer, 4, 6, {
        color: '#fff2a0',
        shape: 1,
        startSize: 1.2,
        endSize: 0.1,
        life: 0.3,
        vx,
        vz,
      });
    audio.play('bonk', volume * 0.35, 1.8);
    if (isMe) game.shake = Math.max(game.shake, 0.2);
  },

  boom({ event, near }) {
    if (!near) return;
    burstAt(event.shot, event.shot.kind === 'seed' ? 3 : 18, event.shot.kind === 'seed' ? 4 : 12, {
      color: ['#ffd9a0', '#ffffff'],
      startSize: 0.5,
      endSize: event.shot.kind === 'seed' ? 0.9 : 2.8,
      life: 0.5,
    });
  },

  dirt({ event, near }) {
    if (!near) return;
    game.fx.burst(event.shot.x, event.shot.y + 0.4, event.shot.z, 5, 5, {
      color: ['#8a5a30', '#6fae3a'],
      startSize: 0.5,
      endSize: 0.8,
      gravity: 9,
      life: 0.5,
      vy: 4,
    });
  },

  fire({ volume }) {
    audio.play('fire', volume * 0.35);
  },

  bonk({ racer, isMe, near, volume }) {
    if (near)
      burstAt(racer, 12, 8, {
        color: ['#9fdc4a', '#ffffff', '#ffd23c'],
        shape: 2,
        startSize: 0.6,
        endSize: 0.5,
        gravity: 9,
        life: 0.8,
      });
    audio.play('bonk', volume);
    if (isMe) {
      game.shake = Math.max(game.shake, 0.6);
      note('Ối, vướng rồi!');
    }
  },

  bump({ event, isMe, volume, player }) {
    audio.play('bonk', volume * 0.5, 1.3);
    if (isMe || event.other === player) game.shake = Math.max(game.shake, 0.25);
  },

  use({ event, racer, isMe, live, volume }) {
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
  },

  skill({ racer, isMe, live, near, volume, vx, vz }) {
    if (near)
      burstAt(racer, 34, 15, {
        color: [racer.def.color, '#ffffff'],
        shape: 1,
        startSize: 3,
        endSize: 0.3,
        life: 0.9,
        vx: vx * 0.6,
        vz: vz * 0.6,
      });
    if (near) skillStart(racer, vx, vz);
    audio.play('skill', volume);
    if (isMe) showBanner(racer.def.skill + '!', racer.def.color);
    else if (live) feed(`${racer.def.pilot} tung ${racer.def.skill}`);
  },

  pop({ racer, isMe, near, volume }) {
    if (near)
      burstAt(racer, 20, 10, {
        color: ['#bff0ff', '#ffd6f4'],
        shape: 3,
        startSize: 0.5,
        endSize: 1.5,
        life: 0.6,
      });
    audio.play('pop', volume);
    if (isMe) note('Khiên vỡ rồi!');
  },

  sneeze({ racer, isMe, near, volume }) {
    if (near)
      burstAt(racer, 26, 9, {
        color: ['#ffe45c', '#ffd02e', '#fff3b0'],
        startSize: 1.2,
        endSize: 3,
        life: 1,
        drag: 2.5,
      });
    audio.play('hit', volume * 0.6, 1.4);
    if (isMe) note('Hắt xì! Phấn hoa!');
  },

  roll({ volume }) {
    audio.play('roll', volume * 0.6);
  },

  lap({ racer, isMe }) {
    if (!isMe) return;

    audio.play('lap');
    showBanner(racer.lap === game.sim.laps - 1 ? 'Vòng cuối!' : 'Vòng ' + (racer.lap + 1), '#fff');
  },

  finish({ racer, isMe, vx, vz }) {
    if (!isMe) return;

    audio.play('win');
    showBanner(game.sim.racers.length > 1 ? 'Hạng ' + racer.rank : 'Về đích!');
    game.finishElapsed = 1e-3;
    racer.pilotCheer = true;
    for (let i = 0; i < 90; i++)
      game.fx.add(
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
  },
};

function describeEvent(event) {
  const live = game.state === 'race';
  const player = game.sim.player;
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
  return { event, racer, isMe, live, near, distance, volume, vx, vz, player };
}

export function handleRaceEvents() {
  for (const event of game.sim.drain()) HANDLERS[event.type]?.(describeEvent(event));
}
