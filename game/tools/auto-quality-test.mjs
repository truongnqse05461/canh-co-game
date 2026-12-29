// Thử chế độ đồ họa Tự động và nút đổi mức trong game thật.
// "Card yếu" được giả bằng cách vẽ mỗi khung nhiều lần, "CPU yếu" bằng vòng lặp chờ.
// Dùng: node game/tools/auto-quality-test.mjs [url] [healthy|weak|race|buttons|cpu]
//   healthy: máy khỏe, weak: card yếu từ đầu, race: card yếu dần lúc đang đua rồi khỏe lại,
//   buttons: bấm các nút trong Cài đặt, cpu: nghẽn CPU
import { mkdirSync } from 'fs';
import { DEFAULT_URL, launchBrowser, openPage, sleep, waitForGame } from './browser.mjs';

const SCENARIOS = ['healthy', 'weak', 'race', 'buttons', 'cpu'];
const OUTPUT_DIR = 'work/ui';
const [url = DEFAULT_URL, scenario = 'weak'] = process.argv.slice(2);
if (!SCENARIOS.includes(scenario)) {
  console.error('Kiểu thử phải là một trong: ' + SCENARIOS.join(', '));
  process.exit(1);
}

const browser = await launchBrowser();
const { page, errors } = await openPage(browser, {
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1.5,
});

async function printOverlay(moment) {
  const text = await page.evaluate(() => document.querySelector('#fps')?.textContent || '');
  console.log(scenario.padEnd(8), moment.padEnd(22), text.split('\n').join(' | '));
}

// Vẽ mỗi khung repeat lần và giữ CPU ít nhất busyMs
const slowDown = ({ repeat = 1, busyMs = 0 }) =>
  page.evaluate(
    ([count, minMs]) => {
      const { composer } = __g.post;
      window.__render ||= composer.render.bind(composer);
      composer.render = (dt) => {
        const startTime = performance.now();
        for (let i = 0; i < count; i++) window.__render(dt);
        while (performance.now() - startTime < minMs);
      };
    },
    [repeat, busyMs],
  );

async function testButtons() {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  await page.keyboard.press('Enter');
  await sleep(500);
  await page.click('#set');
  for (const level of ['0', '1', '2', 'auto']) {
    await page.click(`[data-q="${level}"]`);
    await sleep(1300);
    await printOverlay('bấm ' + level);
    if (level === '0') await page.screenshot({ path: `${OUTPUT_DIR}/quality-low.png` });
  }
  await page.click('[data-q="0"]');
  await page.reload();
  await waitForGame(page);
  await sleep(1300);
  await printOverlay('mở lại vẫn là Thấp');
}

async function testRace() {
  if (scenario === 'weak') await slowDown({ repeat: 7 });
  if (scenario === 'cpu') await slowDown({ busyMs: 24 });
  await sleep(1500);
  await printOverlay('màn hình chính');
  if (scenario !== 'race') await sleep(5500);
  await printOverlay('trước khi đua');
  await page.evaluate(() => __g.startRace('garden'));
  await sleep(3000);
  await page.evaluate(() => {
    __g.press.Space = true;
  });
  if (scenario === 'race') {
    await sleep(1000);
    await slowDown({ repeat: 6 });
  }
  for (let i = 1; i < 6; i++) {
    await sleep(3000);
    await printOverlay(`đua ${i * 3} giây`);
  }
  if (scenario === 'race') {
    await slowDown({ repeat: 1 });
    await sleep(26000);
    await printOverlay('khỏe lại 26 giây');
  }
}

await page.goto(url + '?fps&laps=3&auto');
await waitForGame(page);
await (scenario === 'buttons' ? testButtons() : testRace());
console.log(scenario, 'lỗi:', JSON.stringify(errors));
await browser.close();
