import test from 'node:test';
import assert from 'node:assert/strict';
import { AutoQuality, QUALITY_LEVELS, pixelRatio, RESOLUTION_STEPS } from '../src/quality.js';
// Máy giả: thời gian GPU tỉ lệ với số điểm ảnh, màn hình giữ nhịp hz
const PIXEL_SHARE = [0.35, 0.65, 1];
const cost = (auto, gpu, cpu) =>
  Math.max(cpu, gpu * PIXEL_SHARE[auto.level] * RESOLUTION_STEPS[auto.step] ** 2);
function run(auto, seconds, gpu, { cpu = 0.004, hz = 60 } = {}) {
  let t = 0;
  let debt = 0;
  let changes = 0;
  const seen = [auto.step];
  while (t < seconds) {
    const frameCost = cost(auto, gpu, cpu) + debt;
    const k = Math.max(1, Math.ceil(frameCost * hz - 1e-6));
    const delta = k / hz;
    debt = 0;
    if (auto.frame(delta, cpu)) {
      changes++;
      seen.push(auto.step);
    }
    t += delta;
  }
  return { changes, seen };
}
const racing = (level = 2) => {
  const auto = new AutoQuality(level);
  auto.begin();
  auto.race(true);
  return auto;
};
test('máy khỏe giữ mức Cao, đủ nét, ở mọi nhịp màn hình', () => {
  for (const hz of [50, 60, 75, 120, 144]) {
    const auto = new AutoQuality();
    run(auto, 20, 0.006, { hz });
    auto.begin();
    auto.race(true);
    run(auto, 90, 0.006, { hz });
    assert.deepEqual([auto.level, auto.step], [2, 0], 'hz ' + hz);
  }
});
test('ở màn hình chính thì hạ mức, trong đua chỉ hạ độ phân giải', () => {
  const menu = new AutoQuality();
  run(menu, 8, 0.024);
  assert.equal(menu.level, 1);
  assert.equal(menu.step, 0);
  const race = racing();
  run(race, 12, 0.024);
  assert.equal(race.level, 2);
  assert.ok(race.step > 0);
});
test('hạ xong thì đạt 60 FPS và không dao động', () => {
  const auto = racing();
  const { seen } = run(auto, 150, 0.021);
  assert.ok(cost(auto, 0.021, 0.004) <= 1 / 60, 'còn trễ ở nấc ' + auto.step);
  assert.ok(seen.length <= 5, 'đổi quá nhiều: ' + seen);
});
test('máy khỏe lại thì tăng nét trở lại', () => {
  const auto = racing();
  run(auto, 8, 0.021);
  assert.ok(auto.step > 0);
  run(auto, 90, 0.008);
  assert.equal(auto.step, 0);
});
test('tăng mà trễ lại thì giữ nấc thấp tới hết chặng', () => {
  const auto = racing();
  run(auto, 60, 0.021);
  assert.ok(auto.noRaise);
  const { changes } = run(auto, 120, 0.021);
  assert.equal(changes, 0);
  auto.begin();
  assert.equal(auto.noRaise, false);
});
test('nghẽn CPU thì dừng và trả lại độ nét', () => {
  for (const cpu of [0.03, 0.02]) {
    const auto = racing();
    run(auto, 40, 0.008, { cpu });
    assert.equal(auto.step, 0);
    assert.ok(auto.lock);
  }
});
test('hạ nấc không khá hơn, dù không đo thấy CPU bận, cũng dừng', () => {
  const auto = racing();
  let t = 0;
  while (t < 30) {
    auto.frame(1 / 30, 0.003);
    t += 1 / 30;
  }
  assert.equal(auto.step, 0);
  assert.ok(auto.lock);
});
test('chuyển tab hoặc khựng một lần không làm đổi gì', () => {
  const auto = racing();
  run(auto, 5, 0.006);
  auto.frame(30);
  auto.frame(0.4);
  run(auto, 5, 0.006);
  auto.frame(0.12);
  run(auto, 5, 0.006);
  assert.deepEqual([auto.level, auto.step], [2, 0]);
});
test('chặng trước phải hạ sâu thì chặng sau đổi mức', () => {
  const auto = racing();
  run(auto, 20, 0.032);
  assert.ok(auto.step >= 2);
  auto.race(false);
  auto.begin();
  assert.deepEqual([auto.level, auto.step], [1, 0]);
});
test('trễ 7% kéo dài cũng hạ nấc, trễ 7% thoáng qua thì không', () => {
  const go = (auto, seconds) => {
    let t = 0;
    let i = 0;
    while (t < seconds) {
      const delta = ++i % 14 ? 1 / 60 : 1 / 30;
      auto.frame(delta, 0.004);
      t += delta;
    }
  };
  const auto = racing();
  go(auto, 5);
  run(auto, 10, 0.006);
  assert.equal(auto.step, 0);
  go(auto, 9);
  assert.equal(auto.step, 1);
});
test('mỗi mức nhẹ hơn mức trên, màn hình nét cao không làm Thấp và Vừa nặng thêm', () => {
  for (let i = 0; i < 2; i++) {
    const lower = QUALITY_LEVELS[i];
    const higher = QUALITY_LEVELS[i + 1];
    assert.ok(
      lower.shadowSize < higher.shadowSize &&
        lower.grass < higher.grass &&
        lower.msaa <= higher.msaa,
    );
    assert.equal(pixelRatio(i, 0, 1), pixelRatio(i, 0, 2));
  }
  assert.equal(pixelRatio(2, 0, 2), 1.5);
});
