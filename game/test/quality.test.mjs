import test from 'node:test';
import assert from 'node:assert/strict';
import { Auto, LEVELS, pixelRatio, STEPS } from '../src/quality.js';
// Máy giả: thời gian GPU tỉ lệ với số điểm ảnh, màn hình giữ nhịp hz
const PX = [0.35, 0.65, 1];
const cost = (a, gpu, cpu) => Math.max(cpu, gpu * PX[a.level] * STEPS[a.step] ** 2);
function run(a, sec, gpu, { cpu = 0.004, hz = 60 } = {}) {
  let t = 0;
  let debt = 0;
  let changes = 0;
  let seen = [a.step];
  while (t < sec) {
    const c = cost(a, gpu, cpu) + debt;
    const k = Math.max(1, Math.ceil(c * hz - 1e-6));
    const dt = k / hz;
    debt = 0;
    if (a.frame(dt, cpu)) {
      changes++;
      seen.push(a.step);
    }
    t += dt;
  }
  return { changes, seen };
}
const racing = (level = 2) => {
  const a = new Auto(level);
  a.begin();
  a.race(true);
  return a;
};
test('máy khỏe giữ mức Cao, đủ nét, ở mọi nhịp màn hình', () => {
  for (const hz of [50, 60, 75, 120, 144]) {
    const a = new Auto();
    run(a, 20, 0.006, { hz });
    a.begin();
    a.race(true);
    run(a, 90, 0.006, { hz });
    assert.deepEqual([a.level, a.step], [2, 0], 'hz ' + hz);
  }
});
test('ở màn hình chính thì hạ mức, trong đua chỉ hạ độ phân giải', () => {
  const m = new Auto();
  run(m, 8, 0.024);
  assert.equal(m.level, 1);
  assert.equal(m.step, 0);
  const r = racing();
  run(r, 12, 0.024);
  assert.equal(r.level, 2);
  assert.ok(r.step > 0);
});
test('hạ xong thì đạt 60 FPS và không dao động', () => {
  const a = racing();
  const { seen } = run(a, 150, 0.021);
  assert.ok(cost(a, 0.021, 0.004) <= 1 / 60, 'còn trễ ở nấc ' + a.step);
  assert.ok(seen.length <= 5, 'đổi quá nhiều: ' + seen);
});
test('máy khỏe lại thì tăng nét trở lại', () => {
  const a = racing();
  run(a, 8, 0.021);
  assert.ok(a.step > 0);
  run(a, 90, 0.008);
  assert.equal(a.step, 0);
});
test('tăng mà trễ lại thì giữ nấc thấp tới hết chặng', () => {
  const a = racing();
  run(a, 60, 0.021);
  assert.ok(a.noUp);
  const { changes } = run(a, 120, 0.021);
  assert.equal(changes, 0);
  a.begin();
  assert.equal(a.noUp, false);
});
test('nghẽn CPU thì dừng và trả lại độ nét', () => {
  for (const cpu of [0.03, 0.02]) {
    const a = racing();
    run(a, 40, 0.008, { cpu });
    assert.equal(a.step, 0);
    assert.ok(a.lock);
  }
});
test('hạ nấc không khá hơn, dù không đo thấy CPU bận, cũng dừng', () => {
  const a = racing();
  let t = 0;
  while (t < 30) {
    a.frame(1 / 30, 0.003);
    t += 1 / 30;
  }
  assert.equal(a.step, 0);
  assert.ok(a.lock);
});
test('chuyển tab hoặc khựng một lần không làm đổi gì', () => {
  const a = racing();
  run(a, 5, 0.006);
  a.frame(30);
  a.frame(0.4);
  run(a, 5, 0.006);
  a.frame(0.12);
  run(a, 5, 0.006);
  assert.deepEqual([a.level, a.step], [2, 0]);
});
test('chặng trước phải hạ sâu thì chặng sau đổi mức', () => {
  const a = racing();
  run(a, 20, 0.032);
  assert.ok(a.step >= 2);
  a.race(false);
  a.begin();
  assert.deepEqual([a.level, a.step], [1, 0]);
});
test('trễ 7% kéo dài cũng hạ nấc, trễ 7% thoáng qua thì không', () => {
  const go = (a, sec) => {
    let t = 0;
    let i = 0;
    while (t < sec) {
      const dt = ++i % 14 ? 1 / 60 : 1 / 30;
      a.frame(dt, 0.004);
      t += dt;
    }
  };
  const a = racing();
  go(a, 5);
  run(a, 10, 0.006);
  assert.equal(a.step, 0);
  go(a, 9);
  assert.equal(a.step, 1);
});
test('mỗi mức nhẹ hơn mức trên, màn hình nét cao không làm Thấp và Vừa nặng thêm', () => {
  for (let i = 0; i < 2; i++) {
    const a = LEVELS[i];
    const b = LEVELS[i + 1];
    assert.ok(a.sh < b.sh && a.grass < b.grass && a.msaa <= b.msaa);
    assert.equal(pixelRatio(i, 0, 1), pixelRatio(i, 0, 2));
  }
  assert.equal(pixelRatio(2, 0, 2), 1.5);
});
