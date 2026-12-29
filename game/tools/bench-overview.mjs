// Đo game khi đang đua: FPS, số tam giác, lượt vẽ, GPU, VRAM ở vài độ phân giải.
// Chạy lúc GPU không bận việc khác. Dùng: node game/tools/bench-overview.mjs [url]
import { execFileSync } from 'child_process';
import {
  average,
  DEFAULT_URL,
  launchBrowser,
  NO_VSYNC_ARGS,
  openPage,
  raceUrl,
  sleep,
  waitForGame,
} from './browser.mjs';

const url = process.argv[2] || DEFAULT_URL;
const SAMPLE_MS = 400;
const CONFIGS = [
  { width: 1280, height: 720, vsync: true },
  { width: 1920, height: 1080, vsync: true },
  { width: 1920, height: 1080, vsync: false },
];

function readGpu() {
  const output = execFileSync(
    'nvidia-smi',
    ['--query-gpu=utilization.gpu,memory.used,power.draw', '--format=csv,noheader,nounits'],
    { windowsHide: true },
  );
  const [load, memory, power] = output.toString().split(',').map(Number);
  return { load, memory, power };
}

async function sampleGpu(count) {
  const samples = [];
  for (let i = 0; i < count; i++) {
    samples.push(readGpu());
    await sleep(SAMPLE_MS);
  }
  return samples;
}

const averageOf = (samples, key) => Math.round(average(samples.map((sample) => sample[key])));
const maxOf = (samples, key) => Math.max(...samples.map((sample) => sample[key]));

// Đếm trong trang: mỗi khung cộng số tam giác, lượt vẽ, độ dài khung
const startCounting = (page) =>
  page.evaluate(() => {
    const { info } = __g.renderer;
    const now = performance.now();
    const counter = { triangles: 0, calls: 0, maxTriangles: 0, start: now, last: now, frames: [] };
    window.__counter = counter;
    const countFrame = (time) => {
      counter.triangles += info.render.triangles;
      counter.calls += info.render.calls;
      counter.maxTriangles = Math.max(counter.maxTriangles, info.render.triangles);
      counter.frames.push(time - counter.last);
      counter.last = time;
      info.reset();
      requestAnimationFrame(countFrame);
    };
    info.autoReset = false;
    info.reset();
    requestAnimationFrame(countFrame);
  });

const readCounter = (page) =>
  page.evaluate(() => {
    const { triangles, calls, maxTriangles, start, frames } = window.__counter;
    const sorted = frames.slice(2).sort((left, right) => left - right);
    return {
      FPS: Math.round((frames.length / (performance.now() - start)) * 1000),
      'khung p99 (ms)': Math.round(sorted[Math.floor(sorted.length * 0.99)]),
      'tam giác TB': Math.round(triangles / frames.length),
      'tam giác tối đa': maxTriangles,
      'lượt vẽ': Math.round(calls / frames.length),
      'tỉ lệ điểm ảnh': __g.renderer.getPixelRatio(),
      lưới: __g.renderer.info.memory.geometries,
      ảnh: __g.renderer.info.memory.textures,
    };
  });

async function measure({ width, height, vsync }) {
  const browser = await launchBrowser(vsync ? [] : NO_VSYNC_ARGS);
  const { page, errors } = await openPage(browser, { viewport: { width, height } });
  await page.goto(raceUrl(url, { go: 'garden', skip: '', p: 0, q: 2 }));
  await waitForGame(page);
  await sleep(6000);
  await startCounting(page);
  const samples = await sampleGpu(24);
  const counts = await readCounter(page);
  await browser.close();
  return {
    'độ phân giải': `${width}x${height}`,
    vsync,
    ...counts,
    'GPU TB (%)': averageOf(samples, 'load'),
    'GPU đỉnh (%)': maxOf(samples, 'load'),
    'VRAM (MB)': maxOf(samples, 'memory'),
    'điện (W)': averageOf(samples, 'power'),
    lỗi: errors,
  };
}

const idle = await sampleGpu(6);
console.log(
  JSON.stringify({ 'trước khi mở': { GPU: averageOf(idle, 'load'), VRAM: idle[0].memory } }),
);
for (const config of CONFIGS) console.log(JSON.stringify(await measure(config)));
