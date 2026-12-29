// Đo thời gian GPU và CPU mỗi khung, so nhiều bản hoặc nhiều mức với bản đầu tiên. Chạy lúc GPU rảnh.
// Dùng: node game/tools/bench-frame-cost.mjs [--dpr=1.5] [--track=garden|night] nhãn=url nhãn=url ...
// url có thể kèm tham số, ví dụ Thấp=http://127.0.0.1:5199/?q=0
import { average, launchBrowser, NO_VSYNC_ARGS, openPage, raceUrl } from './browser.mjs';

// Các giây trong cuộc đua được dừng hình để đo
const SCENE_TIMES = [6, 22, 40];
const FRAMES_PER_SCENE = 120;

const args = process.argv.slice(2);
const readOption = (name, fallback) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) || fallback;
const pixelRatio = +readOption('dpr', 1.5);
const track = readOption('track', 'garden');
const targets = args
  .filter((arg) => !arg.startsWith('--'))
  .map((arg) => {
    const separator = arg.indexOf('=');
    return { label: arg.slice(0, separator), url: arg.slice(separator + 1) };
  });
if (!targets.length) {
  console.error('Thiếu bản cần đo, ví dụ: Cao=http://127.0.0.1:5199/?q=2');
  process.exit(1);
}

// Cố định thời gian và số ngẫu nhiên để mọi bản đua y như nhau
function fixRandomness() {
  Date.now = () => 1234567;
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Bọc lệnh vẽ bằng đồng hồ GPU, thêm hàm __measureScene vào trang
function installTimer() {
  const gl = __g.renderer.getContext();
  const { TIME_ELAPSED_EXT } = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const { composer } = __g.post;
  const render = composer.render.bind(composer);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let isRecording = false;
  let queries = [];
  let cpuTimes = [];

  composer.render = (dt) => {
    if (!isRecording) return render(dt);
    const query = gl.createQuery();
    const startTime = performance.now();
    gl.beginQuery(TIME_ELAPSED_EXT, query);
    render(dt);
    gl.endQuery(TIME_ELAPSED_EXT);
    cpuTimes.push(performance.now() - startTime);
    queries.push(query);
  };

  // Bỏ 10% nhỏ nhất và 10% lớn nhất rồi lấy trung bình
  const trimmedMean = (values, count) => {
    const kept = [...values]
      .sort((left, right) => left - right)
      .slice(Math.floor(count * 0.1), Math.ceil(count * 0.9));
    return kept.reduce((sum, value) => sum + value, 0) / kept.length;
  };

  const readQuery = async (query) => {
    for (let i = 0; i < 200 && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE); i++)
      await wait(2);
    return gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
  };

  // Tua mô phỏng tới đúng giây rồi dừng hình, để mọi bản vẽ gần như cùng một cảnh
  window.__measureScene = async (time, count) => {
    const { sim, game } = __g;
    const { info } = __g.renderer;
    game.state = 'pause';
    while (sim.time < time) sim.step({ steer: 0, pitch: 0 });
    sim.drain();
    game.state = 'race';
    await wait(800);
    game.state = 'pause';
    await wait(200);
    queries = [];
    cpuTimes = [];
    info.autoReset = false;
    info.reset();
    isRecording = true;
    while (queries.length < count) await new Promise(requestAnimationFrame);
    isRecording = false;
    const triangles = info.render.triangles / count;
    const calls = info.render.calls / count;
    info.autoReset = true;
    const gpuTimes = [];
    for (const query of queries) gpuTimes.push(await readQuery(query));
    return {
      gpu: trimmedMean(
        gpuTimes.filter((value) => value > 0),
        count,
      ),
      cpu: trimmedMean(cpuTimes, count),
      triangles,
      calls,
    };
  };
}

async function measureTarget(browser, url) {
  const { page, errors } = await openPage(browser, {
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: pixelRatio,
  });
  await page.addInitScript(fixRandomness);
  await page.goto(raceUrl(url, { go: track, skip: '', p: 0 }));
  await page.waitForFunction('window.__g?.sim?.time > 0.5', null, { timeout: 60000 });
  await page.evaluate(installTimer);
  const scenes = [];
  for (const time of SCENE_TIMES)
    scenes.push(
      await page.evaluate(
        ([at, count]) => window.__measureScene(at, count),
        [time, FRAMES_PER_SCENE],
      ),
    );
  const size = await page.evaluate(() => {
    const { width, height } = __g.renderer.domElement;
    return `${width}×${height}`;
  });
  await page.close();
  errors.forEach((error) => console.log(error));
  return { scenes, size };
}

const browser = await launchBrowser(NO_VSYNC_ARGS);
console.log(`1920×1080, tỉ lệ điểm ảnh ${pixelRatio}, đường ${track}`);
let baseline;
for (const { label, url } of targets) {
  const { scenes, size } = await measureTarget(browser, url);
  const mean = (key) => average(scenes.map((scene) => scene[key]));
  const gpu = mean('gpu');
  const cpu = mean('cpu');
  baseline ??= { gpu, cpu };
  console.log(
    [
      label.padEnd(14) + size.padEnd(10),
      `GPU ${gpu.toFixed(2)} ms (${Math.round((gpu / baseline.gpu) * 100)}%)`,
      `CPU ${cpu.toFixed(2)} ms (${Math.round((cpu / baseline.cpu) * 100)}%)`,
      `${(mean('triangles') / 1e6).toFixed(2)}M tam giác`,
      `${Math.round(mean('calls'))} lượt vẽ`,
      `từng chỗ ${scenes.map((scene) => scene.gpu.toFixed(2)).join(' / ')}`,
    ].join('  '),
  );
}
await browser.close();
