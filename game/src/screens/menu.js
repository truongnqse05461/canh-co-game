// Màn bìa và màn hình chính.
import { hasImage, imageUrl } from '../assets.js';
import { audio } from '../audio.js';
import { $, onClick, setScreen } from '../dom.js';
import { game } from '../game-state.js';
import { startDemo } from '../race.js';
import { clearStage } from '../stage.js';
import { showHelp, showSettings } from './dialogs.js';
import { openScreen } from './navigation.js';

export function showTitle() {
  game.state = 'title';
  setScreen(
    `<div class="cover" ${hasImage('title') ? `style="background-image:url(${imageUrl('title')})"` : ''}><div><div class="logo out">Cánh <b>Cỏ</b></div><p class="out">Nhấn phím bất kỳ để bắt đầu</p></div></div>`,
  );
  $('.cover').onclick = showMenu;
}

export function showMenu() {
  audio.start();
  audio.music('menu');
  clearStage();
  game.state = 'menu';
  game.trackId = 'garden';
  if (
    !game.sim ||
    !game.sim.autopilot ||
    game.world?.track.def.id !== 'garden' ||
    game.sim.laps !== 99
  )
    startDemo();
  const image = (name) => (hasImage(name) ? `<img src="${imageUrl(name)}" alt="">` : '');
  setScreen(
    `<div class="menu"><div class="logo out">Cánh <b>Cỏ</b></div><div class="sub out">Bé bằng ngọn cỏ, bay khắp khu vườn</div><div class="tr"><button id="how">Cách chơi</button><button id="set">Cài đặt</button></div><div class="modes"><button class="mode" data-m="race" style="background:#ff9f6e">Đua một chặng<small>Tám máy bay, ba vòng, đủ trò bảo bối</small>${image('face_frog') && image('item_honey')}</button><button class="mode" data-m="time" style="background:#86c5ff">Tính giờ<small>Một mình với đồng hồ, phá kỷ lục cũ</small>${image('item_wind')}</button><button class="mode" data-m="tour" style="background:#ffd35c">Giải Vườn Nhà<small>Hai chặng ngày và đêm, cộng điểm</small>${image('item_star')}</button></div></div>`,
  );
  onClick('.mode', (button) => {
    game.mode = button.dataset.m;
    game.tour = null;
    openScreen('planeSelect');
  });
  onClick('#how', showHelp);
  onClick('#set', showSettings);
}
