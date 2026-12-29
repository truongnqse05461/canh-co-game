// Các bảng nổi: cách chơi, cài đặt, tạm dừng.
import { audio } from '../audio.js';
import { $, openDialog } from '../dom.js';
import { game } from '../game-state.js';
import { applyQuality } from '../graphics.js';
import { QUALITY_LEVELS } from '../quality.js';
import { startRace } from '../race.js';
import { autoQuality, settingsStore } from '../settings.js';
import { openScreen } from './navigation.js';

const KEYS_HELP = `<div class="keys"><span><kbd>←</kbd> <kbd>→</kbd></span><span>Bẻ lái (hoặc A, D)</span><span><kbd>↑</kbd> <kbd>↓</kbd></span><span>Bay lên, bay xuống (hoặc W, S)</span><kbd>Space</kbd><span>Giữ khi bẻ lái để lượn gắt, thả ra để vọt lên</span><kbd>F</kbd><span>Bắn hạt, trúng nhiều lần sẽ làm đối thủ xoay vòng</span><kbd>E</kbd><span>Dùng bảo bối nhặt từ hộp quà</span><kbd>Q</kbd><span>Tuyệt chiêu khi vòng tím đầy</span><kbd>Shift</kbd><span>Lộn vòng né đòn</span><kbd>Esc</kbd><span>Tạm dừng</span></div>`;

export function showHelp() {
  openDialog(
    `<h2>Cách chơi</h2>${KEYS_HELP}<div class="btns"><button data-x>Đã hiểu</button></div>`,
  );
}

export function showSettings() {
  const dialog = openDialog(
    `<h2>Cài đặt</h2><div class="keys"><span>Nhạc</span><input type="range" min="0" max="1" step=".05" value="${audio.volume.music}" id="vm" aria-label="Âm lượng nhạc"><span>Hiệu ứng</span><input type="range" min="0" max="1" step=".05" value="${audio.volume.sfx}" id="vs" aria-label="Âm lượng hiệu ứng"><span>Đồ họa</span><div class="btns" style="margin:0">${[['auto', 'Tự động'], ...QUALITY_LEVELS.map((level, i) => [i, level.name])].map(([i, name]) => `<button data-q="${i}">${name}</button>`).join('')}</div></div><div class="btns"><button data-x>Xong</button></div>`,
  );
  dialog.querySelector('#vm').oninput = (event) => {
    audio.volume.music = +event.target.value;
    audio.apply();
  };
  dialog.querySelector('#vs').oninput = (event) => {
    audio.volume.sfx = +event.target.value;
    audio.apply();
  };
  const buttons = [...dialog.querySelectorAll('[data-q]')];
  const refresh = () =>
    buttons.forEach((button) => {
      const selected = button.dataset.q === String(settingsStore.quality);
      button.setAttribute('aria-pressed', selected);
      button.style.cssText = selected ? 'background:#1fae86;color:#fff' : '';
    });
  refresh();
  buttons.forEach(
    (button) =>
      (button.onclick = () => {
        audio.play('click');
        settingsStore.quality = button.dataset.q;
        if (settingsStore.quality === 'auto') autoQuality.begin();
        applyQuality();
        refresh();
      }),
  );
}

// automatic: do mất cửa sổ, không phải do người chơi nhấn Esc
export function pause(automatic) {
  if ($('.dim')) {
    if (!automatic) {
      $('.dim').remove();
      game.state = 'race';
    }
    return;
  }
  game.state = 'pause';
  audio.engine(false);
  const dialog = openDialog(
    `<h2>Tạm dừng</h2>${KEYS_HELP}<div class="btns"><button class="pri" id="r">Bay tiếp</button><button id="a">Đua lại</button><button id="m">Về màn hình chính</button></div>`,
  );
  dialog.querySelector('#r').onclick = () => {
    dialog.remove();
    game.state = 'race';
  };
  dialog.querySelector('#a').onclick = () => startRace(game.trackId);
  dialog.querySelector('#m').onclick = () => openScreen('menu');
}
