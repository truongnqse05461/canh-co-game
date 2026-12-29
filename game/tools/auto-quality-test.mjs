// Thử chế độ đồ họa Tự động và nút đổi mức trong game thật. "Card yếu" được giả bằng cách vẽ mỗi khung nhiều lần.
// Dùng: node game/tools/auto-quality-test.mjs [url] [khoe|yeu|dua|nut|cpu]
import { createRequire } from 'module';
const { chromium } = createRequire(new URL('../package.json', import.meta.url))(
  'playwright-core',
);
const [url = 'http://127.0.0.1:5199/', kieu = 'yeu'] = process.argv.slice(2),
  w = (t) => new Promise((r) => setTimeout(r, t));
const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'],
  }),
  p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 }),
  err = [];
p.on('pageerror', (e) => err.push(e.message));
p.on('console', (m) => m.type() === 'error' && err.push(m.text().slice(0, 200)));
await p.goto(url + '?fps&laps=3&auto');
await p.waitForFunction('window.__g', null, { timeout: 60000 });
const xem = async (n) =>
  console.log(
    kieu.padEnd(5),
    n.padEnd(22),
    await p.evaluate(
      () => document.querySelector('#fps')?.textContent.split('\n').join(' | ') || '',
    ),
  );
const nang = (n) =>
    p.evaluate((n) => {
      const c = __g.post.c,
        f = (window.__f ||= c.render.bind(c));
      c.render = (d) => {
        for (let i = 0; i < n; i++) f(d);
      };
    }, n),
  cpu = (ms) =>
    p.evaluate((ms) => {
      const c = __g.post.c,
        f = (window.__f ||= c.render.bind(c));
      c.render = (d) => {
        const t = performance.now();
        f(d);
        while (performance.now() - t < ms);
      };
    }, ms);
if (kieu === 'nut') {
  await p.keyboard.press('Enter');
  await w(500);
  await p.click('#set');
  for (const n of ['0', '1', '2', 'auto']) {
    await p.click(`[data-q="${n}"]`);
    await w(1300);
    await xem('bấm ' + n);
    if (n === '0') await p.screenshot({ path: 'work/tam/anh/caidat.png' });
  }
  await p.click('[data-q="0"]');
  await p.reload();
  await p.waitForFunction('window.__g', null, { timeout: 60000 });
  await w(1300);
  await xem('mở lại vẫn là Thấp');
} else {
  if (kieu === 'yeu') await nang(7);
  if (kieu === 'cpu') await cpu(24);
  await w(1500);
  await xem('màn hình chính');
  await w(kieu === 'dua' ? 0 : 5500);
  await xem('trước khi đua');
  await p.evaluate(() => __g.go('garden'));
  await w(3000);
  await p.evaluate(() => {
    __g.press.Space = true;
  });
  if (kieu === 'dua') {
    await w(1000);
    await nang(6);
  }
  for (let i = 1; i < 6; i++) {
    await w(3000);
    await xem(`đua ${i * 3} giây`);
  }
  if (kieu === 'dua') {
    await nang(1);
    await w(26000);
    await xem('khỏe lại 26 giây');
  }
}
console.log(kieu, 'lỗi:', JSON.stringify(err));
await b.close();
