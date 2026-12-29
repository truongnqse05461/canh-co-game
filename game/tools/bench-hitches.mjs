// Tìm khung khựng từ lúc xuất phát tới hết một vòng, mỗi lần một trình duyệt mới mở.
// Bấm Space sau 0,7 giây ở màn giới thiệu: trường hợp khó nhất, game có rất ít thời gian chuẩn bị.
// Kèm thời gian JS của game trong khung đó và tải của cả máy (CPU, GPU) quanh lúc đó,
// để phân biệt do game hay do máy bận.
// Dùng: node game/tools/bench-hitches.mjs [url] [số lần] [ngưỡng ms] [giây tối đa] [garden|night]
import { execFile } from 'child_process';
import os from 'os';
import { average, DEFAULT_URL, launchBrowser, openPage, raceUrl } from './browser.mjs';

const [
  url = DEFAULT_URL + '?q=2',
  runCount = '3',
  thresholdMs = '34',
  maxSeconds = '90',
  onlyTrack = '',
] = process.argv.slice(2);
// Trên mức này người chơi thấy rõ là khựng
const HITCH_MS = 50;
const LOAD_SAMPLE_MS = 500;
const LOAD_WINDOW_MS = 700;

const loadSamples = [];
let previousCpus = os.cpus();

function sampleLoad() {
  const cpus = os.cpus();
  let busy = 0;
  let total = 0;
  cpus.forEach(({ times }, i) => {
    for (const kind in times) {
      const elapsed = times[kind] - previousCpus[i].times[kind];
      total += elapsed;
      if (kind !== 'idle') busy += elapsed;
    }
  });
  previousCpus = cpus;
  const sample = { time: Date.now(), cpu: Math.round((busy / total) * 100), gpu: '?' };
  loadSamples.push(sample);
  execFile(
    'nvidia-smi',
    ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'],
    { windowsHide: true },
    (error, output) => {
      if (!error) sample.gpu = +output;
    },
  );
}

// Chạy trong trang: ghi mọi khung dài hơn 30 ms cùng những gì vừa được nạp và sự kiện vừa xảy ra
function installRecorder() {
  const { sim, game } = __g;
  const { composer } = __g.post;
  const { info } = __g.renderer;
  const recorder = { slowFrames: [], frameCount: 0, totalMs: 0 };
  window.__recorder = recorder;

  let events = [];
  const emit = sim.emit;
  sim.emit = function recordEvent(type, data) {
    events.push(type);
    return emit.call(this, type, data);
  };

  let renderMs = 0;
  const render = composer.render.bind(composer);
  composer.render = (dt) => {
    const startTime = performance.now();
    render(dt);
    renderMs = performance.now() - startTime;
  };

  const readCounts = () => ({
    programs: info.programs.length,
    textures: info.memory.textures,
    geometries: info.memory.geometries,
  });
  let counts = { programs: 0, textures: 0, geometries: 0 };
  let previousTime = performance.now();
  const recordFrame = (time) => {
    const frameMs = time - previousTime;
    const current = readCounts();
    previousTime = time;
    if (game.state === 'race') {
      recorder.frameCount++;
      recorder.totalMs += frameMs;
      if (frameMs > 30)
        recorder.slowFrames.push({
          simTime: sim.time,
          frameMs,
          programs: current.programs - counts.programs,
          textures: current.textures - counts.textures,
          geometries: current.geometries - counts.geometries,
          events: [...new Set(events)].join(','),
          renderMs,
          wallTime: Date.now(),
        });
    }
    counts = current;
    events = [];
    requestAnimationFrame(recordFrame);
  };
  requestAnimationFrame(recordFrame);
}

async function recordRace(track, plane) {
  const browser = await launchBrowser(['--disable-gpu-shader-disk-cache']);
  const { page, errors } = await openPage(browser, { viewport: { width: 1280, height: 720 } });
  await page.goto(raceUrl(url, { go: track, laps: 1, p: plane }));
  await page.waitForFunction('window.__g?.sim', null, { timeout: 60000 });
  await page.evaluate(installRecorder);
  await page.waitForFunction('__g.game.introTime > 0.7');
  await page.keyboard.press('Space');
  await page.waitForFunction(
    (limit) => __g.game.state === 'result' || __g.game.finishElapsed || __g.sim.time > limit,
    +maxSeconds,
    { timeout: 200000 },
  );
  const recorder = await page.evaluate(() => window.__recorder);
  await browser.close();
  errors.forEach((error) => console.log(error));
  return recorder;
}

function describeFrame(frame) {
  const load = loadSamples
    .filter((sample) => Math.abs(sample.time - frame.wallTime) < LOAD_WINDOW_MS)
    .map((sample) => `CPU ${sample.cpu}% GPU ${sample.gpu}%`)
    .join(', ');
  return [
    `    giây ${frame.simTime.toFixed(2)}: ${Math.round(frame.frameMs)} ms`,
    `shader+${frame.programs} ảnh+${frame.textures} lưới+${frame.geometries}`,
    `${frame.events}  | lệnh vẽ ${frame.renderMs.toFixed(1)} ms, máy lúc đó: ${load}`,
  ].join('  ');
}

const averageLoad = (key) =>
  Math.round(
    average(loadSamples.map((sample) => (Number.isFinite(sample[key]) ? sample[key] : 0))),
  );

let badRunCount = 0;
const loadTimer = setInterval(sampleLoad, LOAD_SAMPLE_MS);
for (let run = 0; run < +runCount; run++)
  for (const track of ['garden', 'night'].filter((name) => !onlyTrack || name === onlyTrack)) {
    const plane = (run * 3 + (track === 'night' ? 1 : 0)) % 8;
    const { slowFrames, frameCount, totalMs } = await recordRace(track, plane);
    const worstMs = Math.max(0, ...slowFrames.map((frame) => frame.frameMs));
    const hitchCount = slowFrames.filter((frame) => frame.frameMs > HITCH_MS).length;
    if (hitchCount) badRunCount++;
    console.log(
      `lần ${run + 1} ${track.padEnd(6)} ${Math.round((frameCount / totalMs) * 1000)} FPS  chậm nhất ${Math.round(worstMs)} ms  số khung > ${HITCH_MS} ms: ${hitchCount}`,
    );
    slowFrames
      .filter((frame) => frame.frameMs > +thresholdMs)
      .forEach((frame) => console.log(describeFrame(frame)));
    console.log(
      `    tải trung bình của máy: CPU ${averageLoad('cpu')}% GPU ${averageLoad('gpu')}%`,
    );
    loadSamples.length = 0;
  }
clearInterval(loadTimer);
console.log(
  badRunCount ? `CÒN KHỰNG ở ${badRunCount} lần` : `ĐẠT: không khung nào quá ${HITCH_MS} ms`,
);
