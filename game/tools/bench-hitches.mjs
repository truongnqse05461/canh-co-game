// Tìm khung khựng từ lúc xuất phát tới hết một vòng, mỗi lần một trình duyệt mới mở.
// Bấm Space sau 0,7 giây ở màn giới thiệu: trường hợp khó nhất, game có rất ít thời gian chuẩn bị.
// Kèm thời gian JS của game trong khung đó và tải của cả máy (CPU, GPU) quanh lúc đó, để phân biệt do game hay do máy bận.
// Dùng: node game/tools/bench-hitches.mjs [url] [số lần] [ngưỡng ms] [giây tối đa] [garden|night|cả hai]
import { createRequire } from 'module';
import os from 'os';
import { execFile } from 'child_process';
const { chromium } = createRequire(new URL('../package.json', import.meta.url))(
  'playwright-core',
);
const [url = 'http://127.0.0.1:5199/?q=2', lan = '3', nguong = '34', toi = '90', duong = ''] =
  process.argv.slice(2);
let xau = 0;
// Mẫu tải máy mỗi 0,5 giây
const tai = [];
let c0 = os.cpus();
const nhip = setInterval(() => {
  const c = os.cpus();
  let r = 0,
    a = 0;
  c.forEach((x, i) => {
    for (const k in x.times) {
      const d = x.times[k] - c0[i].times[k];
      a += d;
      if (k !== 'idle') r += d;
    }
  });
  c0 = c;
  const m = { t: Date.now(), cpu: Math.round((r / a) * 100) };
  tai.push(m);
  execFile(
    'nvidia-smi',
    ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'],
    { windowsHide: true },
    (e, o) => {
      m.gpu = e ? '?' : +o;
    },
  );
}, 500);
for (let k = 0; k < +lan; k++)
  for (const tr of ['garden', 'night'].filter((x) => !duong || x === duong)) {
    const b = await chromium.launch({
        channel: 'chrome',
        headless: true,
        args: [
          '--use-angle=d3d11',
          '--ignore-gpu-blocklist',
          '--mute-audio',
          '--disable-gpu-shader-disk-cache',
        ],
      }),
      p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    p.on('pageerror', (e) => console.log('LỖI', e.message));
    const u = new URL(url);
    u.searchParams.set('go', tr);
    u.searchParams.set('auto', '');
    u.searchParams.set('laps', '1');
    u.searchParams.set('p', String((k * 3 + (tr === 'night' ? 1 : 0)) % 8));
    await p.goto(u.href);
    await p.waitForFunction('window.__g?.sim', null, { timeout: 60000 });
    await p.evaluate(() => {
      const L = (window.__L = []),
        S = __g.sim,
        f = S.emit,
        N = (window.__N = { n: 0, t: 0 });
      let ev = [],
        l = performance.now(),
        pr = 0,
        tx = 0,
        ge = 0;
      S.emit = function (t, o) {
        ev.push(t);
        return f.call(this, t, o);
      };
      let js = 0;
      const c = __g.post.c,
        ve = c.render.bind(c);
      c.render = (d) => {
        const a = performance.now();
        ve(d);
        js = performance.now() - a;
      };
      const vong = (t) => {
        const i = __g.R.info,
          d = t - l;
        l = t;
        if (__g.G.state === 'race') {
          N.n++;
          N.t += d;
          if (d > 30)
            L.push([
              S.time,
              d,
              i.programs.length - pr,
              i.memory.textures - tx,
              i.memory.geometries - ge,
              [...new Set(ev)].join(','),
              js,
              Date.now(),
            ]);
        }
        pr = i.programs.length;
        tx = i.memory.textures;
        ge = i.memory.geometries;
        ev = [];
        requestAnimationFrame(vong);
      };
      requestAnimationFrame(vong);
    });
    await p.waitForFunction('__g.G.t > 0.7');
    await p.keyboard.press('Space');
    await p.waitForFunction(
      (m) => __g.G.state === 'result' || __g.G.done || __g.sim.time > m,
      +toi,
      { timeout: 200000 },
    );
    const { L, N } = await p.evaluate('({L:__L,N:__N})');
    await b.close();
    const H = L.filter((x) => x[1] > +nguong),
      max = Math.max(0, ...L.map((x) => x[1]));
    if (max > 50) xau++;
    console.log(
      `lần ${k + 1} ${tr.padEnd(6)} ${Math.round((N.n / N.t) * 1000)} FPS  chậm nhất ${Math.round(max)} ms  số khung > 50 ms: ${L.filter((x) => x[1] > 50).length}`,
    );
    H.forEach((x) =>
      console.log(
        `    giây ${x[0].toFixed(2)}: ${Math.round(x[1])} ms  shader+${x[2]} ảnh+${x[3]} lưới+${x[4]}  ${x[5]}  | lệnh vẽ ${x[6].toFixed(1)} ms, máy lúc đó: ${tai
          .filter((m) => Math.abs(m.t - x[7]) < 700)
          .map((m) => `CPU ${m.cpu}% GPU ${m.gpu}%`)
          .join(', ')}`,
      ),
    );
    const tb = (k) => Math.round(tai.reduce((a, m) => a + (+m[k] || 0), 0) / tai.length);
    console.log(`    tải trung bình của máy: CPU ${tb('cpu')}% GPU ${tb('gpu')}%`);
    tai.length = 0;
  }
clearInterval(nhip);
console.log(xau ? `CÒN KHỰNG ở ${xau} lần` : 'ĐẠT: không khung nào quá 50 ms');
