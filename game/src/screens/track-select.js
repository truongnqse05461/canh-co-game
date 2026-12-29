// Màn chọn đường đua và độ khó.
import { hasImage, imageUrl } from '../assets.js';
import { formatTime, onClick, setScreen, ui } from '../dom.js';
import { game } from '../game-state.js';
import { startRace } from '../race.js';
import { TRACKS } from '../track.js';
import { openScreen } from './navigation.js';

function trackCard(track) {
  const best = localStorage['ccBest_' + track.id];
  return `<button class="card tcard" data-t="${track.id}">${hasImage('track_' + track.id) ? `<img src="${imageUrl('track_' + track.id)}" alt="">` : `<div class="ph" style="background:${track.night ? 'linear-gradient(#1b1f63,#3f8f7a)' : 'linear-gradient(#6cc0ff,#a5dd4a)'}"></div>`}<h3>${track.name}</h3><p>${track.desc}</p><p><b>${best ? 'Kỷ lục: ' + formatTime(+best) : 'Chưa có kỷ lục'}</b></p></button>`;
}

export function showTrackSelect() {
  game.state = 'track';
  setScreen(
    `<div class="ttl out">Chọn đường đua</div><div class="tracks">${Object.values(TRACKS)
      .map(trackCard)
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
  onClick('#bk', () => openScreen('planeSelect'));
  onClick('#ok', () => startRace(game.pickedTrack));
  refresh();
}
