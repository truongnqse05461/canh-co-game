// Thử các màn phụ: cách chơi, cài đặt, tạm dừng, đua lại, thoát, màn hình nhỏ.
// Dùng: node game/tools/ui-test.mjs [url] [thư mục ảnh]
import { mkdirSync } from 'fs';
import { DEFAULT_URL, launchBrowser, openPage, sleep, waitForGame } from './browser.mjs';

const [url = DEFAULT_URL, outputDir = 'work/ui'] = process.argv.slice(2);

mkdirSync(outputDir, { recursive: true });
const browser = await launchBrowser();
const { page, errors } = await openPage(browser, { viewport: { width: 1280, height: 750 } });
const report = {};

const takeShot = (name) =>
  page.screenshot({ path: `${outputDir}/${name}.jpg`, type: 'jpeg', quality: 88 });
const readState = () => page.evaluate(() => __g.game.state);
const readTime = () => page.evaluate(() => __g.sim.time);

await page.goto(url);
await waitForGame(page);
await page.keyboard.press('Enter');
await sleep(800);

await page.click('#how');
await sleep(300);
await takeShot('help');
await page.click('[data-x]');
await page.click('#set');
await sleep(200);
await page.fill('#vm', '0.25');
await takeShot('settings');
await page.click('[data-x]');
report['âm lượng đã lưu'] = await page.evaluate(() => localStorage.ccMusic);

await page.click('[data-m=race]');
await sleep(500);
await page.click('#ok');
await sleep(500);
await page.click('[data-t=night]');
await page.click('#ok');
await sleep(600);
await page.keyboard.press('Space');
await sleep(6000);
report['đang đua'] = await readState();

await page.keyboard.press('Escape');
await sleep(300);
report['tạm dừng'] = await readState();
const pausedTime = await readTime();
await sleep(800);
report['đứng yên khi tạm dừng'] = (await readTime()) === pausedTime;
await takeShot('pause');
await page.click('#r');
await sleep(600);
report['bay tiếp'] = (await readTime()) > pausedTime;

await page.keyboard.press('Escape');
await sleep(200);
await page.click('#a');
await sleep(700);
report['đua lại'] = (await readTime()) < pausedTime;
await page.keyboard.press('Space');
await sleep(500);
await page.setViewportSize({ width: 900, height: 560 });
await sleep(2500);
await takeShot('small-window');

await page.keyboard.press('Escape');
await sleep(200);
await page.click('.dim .btns button:last-child');
await sleep(500);
report['thoát ra'] = await readState();
await takeShot('exit');

console.log(JSON.stringify({ ...report, lỗi: errors }));
await browser.close();
