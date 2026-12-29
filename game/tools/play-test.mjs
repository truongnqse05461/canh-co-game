// Chơi thử như người thật: bấm chuột qua các màn, lái bằng phím mũi tên, về đích, xem kết quả.
// Dùng: node game/tools/play-test.mjs [url] [thư mục ảnh] [chế độ race|time|tour] [số vòng]
import { mkdirSync } from 'fs';
import { DEFAULT_URL, launchBrowser, openPage, sleep, waitForGame } from './browser.mjs';

const [url = DEFAULT_URL, outputDir = 'work/play', mode = 'race', laps = '1'] =
  process.argv.slice(2);
const MAX_RACE_MS = 150000;

mkdirSync(outputDir, { recursive: true });
const browser = await launchBrowser(['--autoplay-policy=no-user-gesture-required']);
const { page, errors } = await openPage(browser, { viewport: { width: 1280, height: 750 } });

const takeShot = (name) =>
  page.screenshot({ path: `${outputDir}/${mode}-${name}.jpg`, type: 'jpeg', quality: 88 });
const readState = () => page.evaluate(() => __g.game.state);

async function openRace() {
  await page.goto(`${url}?laps=${laps}`);
  await waitForGame(page);
  await sleep(400);
  await takeShot('0-title');
  await page.keyboard.press('Enter');
  await sleep(1500);
  await takeShot('1-menu');
  await page.click(`[data-m=${mode}]`);
  await sleep(700);
  await takeShot('2-plane-select');
  await page.click('.pick button:nth-child(2)');
  await sleep(900);
  await takeShot('3-second-plane');
  if (mode !== 'tour') {
    await page.click('#ok');
    await sleep(400);
    await takeShot('4-track-select');
  }
  await page.click('#ok');
  await sleep(700);
  await takeShot('5-intro');
  await skipIntro();
}

async function skipIntro() {
  await page.keyboard.press('Space');
  await sleep(600);
}

// Những gì người chơi nhìn thấy: hướng tới đoạn đường phía trước, độ cao, bảo bối, mục tiêu
const observe = () =>
  page.evaluate(() => {
    const { sim } = __g;
    const { track } = __g.world;
    const { player } = sim;
    const ahead = track.at(player.idx + 20);
    const turn = Math.atan2(ahead.x - player.x, ahead.z - player.z) - player.yaw;
    return {
      turn: Math.atan2(Math.sin(turn), Math.cos(turn)),
      height: player.y - track.surface(player.x, player.z),
      hasItem: !!player.item,
      skill: player.skill,
      time: sim.time,
      hasTarget: !!sim.target(player, 60),
    };
  });

// Lái tới khi về đích, trả về các phím đặc biệt đã bấm
async function drive(stage) {
  const heldKeys = new Set();
  const usedKeys = new Set();
  const shotTimes = new Set();
  const hold = async (key, isDown) => {
    if (heldKeys.has(key) === isDown) return;
    if (isDown) heldKeys.add(key);
    else heldKeys.delete(key);
    await page.keyboard[isDown ? 'down' : 'up'](key);
  };
  const tap = async (key) => {
    await page.keyboard.press(key);
    usedKeys.add(key);
  };
  const startTime = Date.now();
  for (let i = 0; (await readState()) === 'race' && Date.now() - startTime < MAX_RACE_MS; i++) {
    const view = await observe();
    await hold('ArrowLeft', view.turn > 0.07);
    await hold('ArrowRight', view.turn < -0.07);
    await hold('Space', Math.abs(view.turn) > 0.22);
    await hold('ArrowUp', view.height < 3.5);
    await hold('ArrowDown', view.height > 8);
    await hold('KeyF', view.hasTarget);
    if (view.hasItem && i % 12 === 0) await tap('KeyE');
    if (view.skill >= 1) await tap('KeyQ');
    if (i % 90 === 60) await tap('ShiftLeft');
    const shotIndex = Math.floor(view.time / 7);
    if (!shotTimes.has(shotIndex)) {
      shotTimes.add(shotIndex);
      await takeShot(`6-race-${stage}-${String(shotIndex).padStart(2, '0')}`);
    }
    await sleep(40);
  }
  for (const key of heldKeys) await page.keyboard.up(key);
  return usedKeys;
}

await openRace();
const results = [];
const usedKeys = new Set();
const stageCount = mode === 'tour' ? 2 : 1;
for (let stage = 1; stage <= stageCount; stage++) {
  if (stage > 1) {
    await page.click('.res .pri');
    await sleep(900);
    await takeShot('8-next-stage');
    await skipIntro();
  }
  for (const key of await drive(stage)) usedKeys.add(key);
  await sleep(1200);
  await takeShot(`7-result-${stage}`);
  results.push(
    await page.evaluate(() => ({
      đường: __g.game.trackId,
      hạng: __g.sim.player.rank,
      giây: +__g.sim.player.finished.toFixed(2),
    })),
  );
}
const stats = await page.evaluate(() => __g.stats);
console.log(
  JSON.stringify({
    'chế độ': mode,
    'màn cuối': await readState(),
    'kết quả': results,
    FPS: Math.round(stats.frames / stats.seconds),
    'khung chậm nhất (ms)': Math.round(stats.worst * 1000),
    'phím đã dùng': [...usedKeys],
    lỗi: errors,
  }),
);
await browser.close();
