// Chơi thử như người thật: bấm chuột qua các màn, lái bằng phím mũi tên, về đích, xem kết quả.
// Dùng: node pipeline/choi-thu.mjs [url] [thư mục ảnh] [chế độ race|time|tour] [số vòng]
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const { chromium } = createRequire(new URL('../game/package.json', import.meta.url))(
  'playwright-core',
);
const [url = 'http://127.0.0.1:5199/', out = 'work/play', mode = 'race', laps = '1'] =
  process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-angle=d3d11',
      '--ignore-gpu-blocklist',
      '--mute-audio',
      '--autoplay-policy=no-user-gesture-required',
    ],
  }),
  p = await b.newPage({ viewport: { width: 1280, height: 750 } });
const err = [];
p.on('console', (m) => m.type() === 'error' && err.push(m.text().slice(0, 300)));
p.on('pageerror', (e) => err.push('LỖI ' + e.message));
const shot = (n) => p.screenshot({ path: `${out}/${mode}-${n}.jpg`, type: 'jpeg', quality: 88 }),
  st = () => p.evaluate(() => __g.G.state);
await p.goto(`${url}?laps=${laps}`);
await p.waitForFunction('window.__g', null, { timeout: 60000 });
await p.waitForTimeout(400);
await shot('0-bia');
await p.keyboard.press('Enter');
await p.waitForTimeout(1500);
await shot('1-menu');
await p.click(`[data-m=${mode}]`);
await p.waitForTimeout(700);
await shot('2-chon-may-bay');
await p.click('.pick button:nth-child(2)');
await p.waitForTimeout(900);
await shot('3-chon-cao');
if (mode !== 'tour') {
  await p.click('#ok');
  await p.waitForTimeout(400);
  await shot('4-duong-dua');
}
await p.click('#ok');
await p.waitForTimeout(700);
await shot('5-gioi-thieu');
await p.keyboard.press('Space');
await p.waitForTimeout(600);
const stages = mode === 'tour' ? 2 : 1,
  kq = [],
  phim = new Set();
for (let ch = 1; ch <= stages; ch++) {
  if (ch > 1) {
    await p.click('.res .pri');
    await p.waitForTimeout(900);
    await shot('8-chang-2');
    await p.keyboard.press('Space');
    await p.waitForTimeout(600);
  }
  // Lái bằng phím: đọc hướng tới điểm phía trước giống mắt người chơi rồi nhấn phím tương ứng
  const held = {},
    hold = async (k, v) => {
      if (!!held[k] !== v) {
        held[k] = v;
        await p.keyboard[v ? 'down' : 'up'](k);
      }
    };
  let n = 0;
  const t0 = Date.now(),
    seen = {};
  while ((await st()) === 'race' && Date.now() - t0 < 150000) {
    const s = await p.evaluate(() => {
      const s = __g.sim,
        r = s.player,
        T = __g.world.track,
        q = T.at(r.idx + 20),
        e = Math.atan2(q.x - r.x, q.z - r.z) - r.yaw,
        g = T.surface(r.x, r.z);
      return {
        e: Math.atan2(Math.sin(e), Math.cos(e)),
        h: r.y - g,
        it: !!r.item,
        sk: r.skill,
        t: s.time,
        tgt: !!s.target(r, 60),
        rank: r.rank,
        fin: r.finished,
        u: r.idx / T.N,
      };
    });
    await hold('ArrowLeft', s.e > 0.07);
    await hold('ArrowRight', s.e < -0.07);
    await hold('Space', Math.abs(s.e) > 0.22);
    await hold('ArrowUp', s.h < 3.5);
    await hold('ArrowDown', s.h > 8);
    await hold('KeyF', s.tgt);
    if (s.it && n % 12 === 0) {
      await p.keyboard.press('KeyE');
      seen.E = 1;
    }
    if (s.sk >= 1) {
      await p.keyboard.press('KeyQ');
      seen.Q = 1;
    }
    if (n % 90 === 60) {
      await p.keyboard.press('ShiftLeft');
      seen.Shift = 1;
    }
    const k = Math.floor(s.t / 7);
    if (!seen['s' + k]) {
      seen['s' + k] = 1;
      await shot(`6-dua-c${ch}-${String(k).padStart(2, '0')}`);
    }
    n++;
    await p.waitForTimeout(40);
  }
  for (const k in held) if (held[k]) await p.keyboard.up(k);
  await p.waitForTimeout(1200);
  await shot('7-ket-qua-c' + ch);
  Object.keys(seen)
    .filter((k) => k[0] !== 's')
    .forEach((k) => phim.add(k));
  kq.push(
    await p.evaluate(() => ({
      duong: __g.G.track,
      hang: __g.sim.player.rank,
      giay: +__g.sim.player.finished.toFixed(2),
    })),
  );
}
console.log(
  JSON.stringify({
    mode,
    trang_thai: await st(),
    ket_qua: kq,
    fps: await p.evaluate(() => Math.round(__g.stat.n / __g.stat.t)),
    khung_cham_nhat_ms: await p.evaluate(() => Math.round(__g.stat.worst * 1000)),
    phim: [...phim],
    loi: err,
  }),
);
await b.close();
