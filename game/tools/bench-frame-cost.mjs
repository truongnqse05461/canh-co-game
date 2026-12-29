// Đo thời gian GPU và CPU mỗi khung, so nhiều bản hoặc nhiều mức với bản đầu tiên. Chạy lúc GPU rảnh.
// Dùng: node game/tools/bench-frame-cost.mjs [--dpr=1.5] nhãn=url nhãn=url ...   (url có thể kèm tham số, ví dụ http://127.0.0.1:5199/?q=0)
import { createRequire } from 'module';
const { chromium } = createRequire(new URL('../package.json', import.meta.url))(
  'playwright-core',
);
const a = process.argv.slice(2),
  dpr = +(a.find((x) => x.startsWith('--dpr='))?.slice(6) || 1.5),
  track = a.find((x) => x.startsWith('--duong='))?.slice(8) || 'garden',
  L = a
    .filter((x) => !x.startsWith('--'))
    .map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]);
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--use-angle=d3d11',
    '--ignore-gpu-blocklist',
    '--mute-audio',
    '--disable-gpu-vsync',
    '--disable-frame-rate-limit',
  ],
});
let g0, c0;
console.log(`1920×1080, tỉ lệ điểm ảnh ${dpr}, đường ${track}`);
for (const [ten, url] of L) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
  p.on('pageerror', (e) => console.log('LỖI', e.message));
  await p.addInitScript(() => {
    Date.now = () => 1234567;
    let s = 1;
    Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  });
  const u = new URL(url);
  u.searchParams.set('go', track);
  for (const k of ['skip', 'auto']) u.searchParams.set(k, '');
  u.searchParams.set('p', '0');
  await p.goto(u.href);
  await p.waitForFunction('window.__g?.sim?.time > 0.5', null, { timeout: 60000 });
  await p.evaluate(() => {
    const gl = __g.R.getContext(),
      x = gl.getExtension('EXT_disjoint_timer_query_webgl2'),
      f = __g.post.c.render.bind(__g.post.c),
      T = (window.__T = { on: 0, q: [], c: [] });
    __g.post.c.render = (d) => {
      if (!T.on) return f(d);
      const q = gl.createQuery(),
        t = performance.now();
      gl.beginQuery(x.TIME_ELAPSED_EXT, q);
      f(d);
      gl.endQuery(x.TIME_ELAPSED_EXT);
      T.c.push(performance.now() - t);
      T.q.push(q);
    };
    // Tua mô phỏng tới đúng giây rồi dừng hình, để mọi bản vẽ gần như cùng một cảnh
    window.__do = async (at, n) => {
      const S = __g.sim,
        w = (t) => new Promise((r) => setTimeout(r, t));
      __g.G.state = 'pause';
      while (S.time < at) S.step({ steer: 0, pitch: 0 });
      S.drain();
      __g.G.state = 'race';
      await w(800);
      __g.G.state = 'pause';
      await w(200);
      T.q = [];
      T.c = [];
      const i = __g.R.info;
      i.autoReset = false;
      i.reset();
      T.on = 1;
      while (T.q.length < n) await new Promise(requestAnimationFrame);
      T.on = 0;
      const tri = i.render.triangles / n,
        call = i.render.calls / n;
      i.autoReset = true;
      for (const q of T.q) {
        let k = 0;
        while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && k++ < 200) await w(2);
      }
      const g = T.q.map((q) => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).filter((v) => v > 0),
        tb = (v) => {
          v.sort((x, y) => x - y);
          v = v.slice((n * 0.1) | 0, Math.ceil(n * 0.9));
          return v.reduce((x, y) => x + y, 0) / v.length;
        };
      return [tb(g), tb(T.c), tri / 1e6, call];
    };
  });
  const r = [];
  for (const t of [6, 22, 40]) r.push(await p.evaluate((t) => __do(t, 120), t));
  const kt = await p.evaluate('__g.R.domElement.width+"×"+__g.R.domElement.height');
  await p.close();
  const m = (i) => r.reduce((x, y) => x + y[i], 0) / r.length,
    G = m(0),
    C = m(1);
  g0 ??= G;
  c0 ??= C;
  console.log(
    `${ten.padEnd(14)} ${kt.padEnd(10)} GPU ${G.toFixed(2)} ms (${Math.round((G / g0) * 100)}%)  CPU ${C.toFixed(2)} ms (${Math.round((C / c0) * 100)}%)  ${m(2).toFixed(2)}M tam giác  ${Math.round(m(3))} lượt vẽ  từng chỗ ${r.map((x) => x[0].toFixed(2)).join(' / ')}`,
  );
}
await b.close();
