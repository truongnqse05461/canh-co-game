// Thử các màn phụ: cách chơi, cài đặt, tạm dừng, đua lại, thoát, màn hình nhỏ. Dùng: node pipeline/thu-giao-dien.mjs [url] [thư mục ảnh]
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const { chromium } = createRequire(new URL('../game/package.json', import.meta.url))(
  'playwright-core',
);
const [url = 'http://127.0.0.1:5199/', out = 'work/ui'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'],
  }),
  p = await b.newPage({ viewport: { width: 1280, height: 750 } }),
  err = [],
  kq = {};
p.on('console', (m) => m.type() === 'error' && err.push(m.text().slice(0, 200)));
p.on('pageerror', (e) => err.push('LỖI ' + e.message));
const shot = (n) => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 }),
  st = () => p.evaluate(() => __g.G.state),
  w = (t) => p.waitForTimeout(t),
  t = () => p.evaluate(() => __g.sim.time);
await p.goto(url);
await p.waitForFunction('window.__g', null, { timeout: 60000 });
await p.keyboard.press('Enter');
await w(800);
await p.click('#how');
await w(300);
await shot('cach-choi');
await p.click('[data-x]');
await p.click('#set');
await w(200);
await p.fill('#vm', '0.25');
await shot('cai-dat');
await p.click('[data-x]');
kq.am_luong_luu = await p.evaluate(() => localStorage.ccMusic);
await p.click('[data-m=race]');
await w(500);
await p.click('#ok');
await w(500);
await p.click('[data-t=night]');
await p.click('#ok').catch(() => {});
await w(600);
await p.keyboard.press('Space');
await w(6000);
kq.dang_dua = await st();
await p.keyboard.press('Escape');
await w(300);
kq.tam_dung = await st();
const t0 = await t();
await w(800);
kq.dung_yen = (await t()) === t0;
await shot('tam-dung');
await p.click('#r');
await w(600);
kq.bay_tiep = (await t()) > t0;
await p.keyboard.press('Escape');
await w(200);
await p.click('#a');
await w(700);
kq.dua_lai = (await t()) < t0;
await p.keyboard.press('Space');
await w(500);
await p.setViewportSize({ width: 900, height: 560 });
await w(2500);
await shot('man-nho');
await p.keyboard.press('Escape');
await w(200);
await p.click('.dim .btns button:last-child');
await w(500);
kq.thoat_ra = await st();
await shot('thoat');
console.log(JSON.stringify({ ...kq, loi: err }));
await b.close();
