// Đo game khi đang đua: FPS, số tam giác, lượt vẽ, GPU, VRAM ở vài độ phân giải. Chạy lúc GPU không bận việc khác.
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
const { chromium } = createRequire(new URL('../game/package.json', import.meta.url))(
    'playwright-core',
  ),
  url = process.argv[2] || 'http://127.0.0.1:5199/';
const smi = () =>
    execFileSync(
      'nvidia-smi',
      ['--query-gpu=utilization.gpu,memory.used,power.draw', '--format=csv,noheader,nounits'],
      { windowsHide: true },
    )
      .toString()
      .split(',')
      .map(Number),
  tb = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length),
  w = (t) => new Promise((r) => setTimeout(r, t));
const nen = [];
for (let i = 0; i < 6; i++) {
  nen.push(smi());
  await w(400);
}
console.log(JSON.stringify({ truoc_khi_mo: { gpu: tb(nen.map((x) => x[0])), vram: nen[0][1] } }));
for (const [W, H, vs] of [
  [1280, 720, 1],
  [1920, 1080, 1],
  [1920, 1080, 0],
]) {
  const b = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: [
        '--use-angle=d3d11',
        '--ignore-gpu-blocklist',
        '--mute-audio',
        ...(vs ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit']),
      ],
    }),
    p = await b.newPage({ viewport: { width: W, height: H } });
  await p.goto(url + '?go=garden&skip&auto&p=0&q=2');
  await p.waitForFunction('window.__g', null, { timeout: 60000 });
  await w(6000);
  await p.evaluate(() => {
    const R = __g.R,
      i = R.info;
    i.autoReset = false;
    const o = (window.__d = {
      f: 0,
      t: 0,
      c: 0,
      m: 0,
      b: performance.now(),
      l: performance.now(),
      g: [],
    });
    const k = (n) => {
      o.f++;
      o.t += i.render.triangles;
      o.c += i.render.calls;
      o.m = Math.max(o.m, i.render.triangles);
      i.reset();
      o.g.push(n - o.l);
      o.l = n;
      requestAnimationFrame(k);
    };
    i.reset();
    requestAnimationFrame(k);
  });
  const s = [];
  for (let i = 0; i < 24; i++) {
    s.push(smi());
    await w(400);
  }
  const r = await p.evaluate(() => {
    const o = __d,
      g = o.g.slice(2).sort((a, b) => a - b);
    return {
      fps: Math.round((o.f / (performance.now() - o.b)) * 1000),
      khung_p99_ms: Math.round(g[Math.floor(g.length * 0.99)]),
      tam_giac_tb: Math.round(o.t / o.f),
      tam_giac_max: o.m,
      luot_ve: Math.round(o.c / o.f),
      ti_le_diem_anh: __g.R.getPixelRatio(),
      geo: __g.R.info.memory,
    };
  });
  console.log(
    JSON.stringify({
      do_phan_giai: `${W}x${H}`,
      vsync: !!vs,
      ...r,
      gpu_tb: tb(s.map((x) => x[0])),
      gpu_dinh: Math.max(...s.map((x) => x[0])),
      vram_mb: Math.max(...s.map((x) => x[1])),
      watt: tb(s.map((x) => x[2])),
    }),
  );
  await b.close();
}
