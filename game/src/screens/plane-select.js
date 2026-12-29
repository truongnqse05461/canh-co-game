// Màn chọn máy bay.
import { $, face, onClick, setScreen, ui } from '../dom.js';
import { game } from '../game-state.js';
import { startRace } from '../race.js';
import { ROSTER } from '../roster.js';
import { buildStage, setStagePlane } from '../stage.js';
import { openScreen } from './navigation.js';

const planeCard = (def) =>
  `<div class="hd">${face(def)}<div><h2>${def.plane}</h2><small>${def.pilot} · ${def.trait}</small></div></div>${['Tốc độ', 'Tăng tốc', 'Bẻ lái', 'Lượn gắt', 'Sức nặng'].map((label, statIndex) => `<div class="row"><span>${label}</span>${[1, 2, 3, 4, 5].map((level) => `<i class="${level <= def.stats[statIndex] ? 'on' : ''}"></i>`).join('')}</div>`).join('')}<div class="skill"><b>${def.skill}</b><br>${def.skillDesc}</div>`;

export function showPlaneSelect() {
  game.state = 'pick';
  game.views.forEach((view) => (view.obj.visible = false));
  buildStage();
  setScreen(
    `<div class="ttl out">Chọn máy bay</div><div class="card stat"></div><div class="pick">${ROSTER.map((def, i) => `<button data-i="${i}">${face(def)}${def.plane}</button>`).join('')}</div><button class="bl" id="bk">Quay lại</button><button class="brt pri" id="ok">Chọn chiếc này</button>`,
  );
  const select = (i) => {
    game.playerIndex = i;
    const def = ROSTER[i];
    ui.querySelectorAll('.pick button').forEach((button, index) =>
      button.classList.toggle('on', index === i),
    );
    $('.stat').innerHTML = planeCard(def);
    setStagePlane(i);
  };
  onClick('.pick button', (button) => select(+button.dataset.i));
  onClick('#bk', () => {
    game.views.forEach((view) => (view.obj.visible = true));
    openScreen('menu');
  });
  onClick('#ok', () => (game.mode === 'tour' ? startRace('garden') : openScreen('trackSelect')));
  select(game.playerIndex);
}
