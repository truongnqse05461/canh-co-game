// Màn kết quả, lưu kỷ lục và cộng điểm giải.
import { audio } from '../audio.js';
import { face, formatTime, onClick, setScreen } from '../dom.js';
import { game } from '../game-state.js';
import { startRace } from '../race.js';
import { openScreen } from './navigation.js';

// Điểm giải theo thứ hạng
const TOUR_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
const RECORD_LAPS = 3;

const recordKey = () => 'ccBest_' + game.trackId;

// Chỉ tính kỷ lục khi đua đủ số vòng chuẩn
function saveRecord(player) {
  const best = localStorage[recordKey()];
  const isRecord =
    player.finished && (!best || player.finished < +best) && game.sim.laps === RECORD_LAPS;
  if (isRecord) localStorage[recordKey()] = player.finished;
  return isRecord;
}

function addTourPoints(standings) {
  game.tour ||= {};
  standings.forEach((racer, i) => {
    const id = racer.def.id;
    game.tour[id] = (game.tour[id] || 0) + TOUR_POINTS[i];
  });
}

function cheer(rank) {
  if (rank === 1) return 'Vô địch khu vườn!';
  return rank < 4 ? 'Lên bục rồi!' : 'Lần sau sẽ nhanh hơn!';
}

export function showResults() {
  game.state = 'result';
  audio.engine(false);
  audio.music('menu');
  const player = game.sim.player;
  const standings = [...game.sim.racers].sort(
    (left, right) =>
      (left.finished || 1e6 - left.progress) - (right.finished || 1e6 - right.progress),
  );
  const isRecord = saveRecord(player);
  const isTourEnd = game.mode === 'tour' && game.trackId === 'night';
  if (game.mode === 'tour') addTourPoints(standings);
  const finalStandings = isTourEnd
    ? [...standings].sort((left, right) => game.tour[right.def.id] - game.tour[left.def.id])
    : standings;
  const playerRank = finalStandings.indexOf(player) + 1;
  const solo = standings.length === 1;
  let title = 'Hạng ' + playerRank;
  if (solo) title = formatTime(player.finished);
  else if (isTourEnd) title = 'Chung cuộc: hạng ' + playerRank;
  const subtitle = isRecord
    ? 'Kỷ lục mới!'
    : solo
      ? 'Kỷ lục: ' + formatTime(+localStorage[recordKey()] || player.finished)
      : cheer(playerRank);
  const raceValue = (racer) => {
    if (game.mode === 'tour') return game.tour[racer.def.id] + ' điểm';
    if (!racer.finished) return 'Đang bay';
    if (racer === standings[0]) return formatTime(racer.finished);
    return '+' + (racer.finished - standings[0].finished).toFixed(2);
  };
  const standingRow = (racer, i) =>
    `<li class="${racer === player ? 'me' : ''}" style="animation-delay:${i * 0.06}s"><span>${i + 1}</span>${face(racer.def)}<span>${racer === player ? 'Bạn' : racer.def.pilot}<small>${racer.def.plane}</small></span><span>${raceValue(racer)}</span></li>`;
  setScreen(
    `<div class="res"><div class="h out">${title}<small>${subtitle}</small></div><ol>${solo ? '' : finalStandings.map(standingRow).join('')}</ol><button class="bl" id="m">Màn hình chính</button><button class="brt pri" id="n">${game.mode === 'tour' && !isTourEnd ? 'Chặng tiếp theo' : 'Đua lại'}</button></div>`,
  );
  onClick('#m', () => openScreen('menu'));
  onClick('#n', () => {
    if (game.mode === 'tour') {
      if (isTourEnd) game.tour = null;
      startRace(isTourEnd ? 'garden' : 'night');
    } else startRace(game.trackId);
  });
}
