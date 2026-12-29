import test from 'node:test';
import assert from 'node:assert/strict';
import { Track, TRACKS } from '../src/track.js';
import { Sim } from '../src/sim.js';
import { ROSTER } from '../src/roster.js';
import { SKILLS, isHidden } from '../src/skills.js';
const track = new Track(TRACKS.garden);
const INDEX_OF = Object.fromEntries(ROSTER.map((racer, i) => [racer.id, i]));
// Một chặng đã xuất phát: người chơi ở giữa đường, 7 máy khác dời đi xa để không quấy test
function setup(id, options = {}) {
  const sim = new Sim(track, { player: INDEX_OF[id], ...options });
  sim.started = true;
  sim.boxes = [];
  sim.stars = [];
  const racer = sim.player;
  put(racer, 40);
  sim.racers.filter((x) => x !== racer).forEach((x, i) => put(x, 400 + i * 30));
  racer.skill = 1;
  return { sim, racer, other: sim.racers.find((x) => x !== racer) };
}
function put(racer, i, side = 0, y = 6) {
  const sample = track.at(i);
  racer.idx = i;
  racer.lap = 0;
  racer.x = sample.x + sample.rightX * side;
  racer.z = sample.z + sample.rightZ * side;
  racer.y = track.surface(racer.x, racer.z) + y;
  racer.yaw = racer.velocityYaw = sample.yaw;
  racer.speed = 45;
  racer.invincibleTime = 0;
}
const near = (other, racer, side) => {
  Object.assign(other, {
    x: racer.x - Math.cos(racer.yaw) * side,
    z: racer.z + Math.sin(racer.yaw) * side,
    y: racer.y,
    yaw: racer.yaw,
    velocityYaw: racer.yaw,
    idx: racer.idx,
    invincibleTime: 0,
  });
};
const types = (sim) => sim.drain().map((event) => event.type);
const run = (sim, count, controls = {}) => {
  for (let i = 0; i < count; i++) sim.step({ steer: 0, pitch: 0, ...controls });
};
test('mỗi máy bay có một chiêu, bấm là chạy và trừ vòng tím', () => {
  for (const def of ROSTER) {
    const { sim, racer } = setup(def.id);
    sim.useSkill(racer);
    assert.equal(racer.skillTime, SKILLS[def.id].duration);
    assert.equal(racer.skill, 0);
    sim.useSkill(racer);
    assert.deepEqual(
      types(sim).filter((x) => x === 'skill'),
      ['skill'],
    );
  }
});
test('đang xoay chỉ Cà Rốt dùng được chiêu, và thoát luôn', () => {
  for (const def of ROSTER) {
    const { sim, racer } = setup(def.id);
    racer.spin = 0.8;
    racer.slow = 1;
    racer.speed = 10;
    sim.useSkill(racer);
    if (def.id === 'rabbit') {
      assert.equal(racer.spin + racer.slow, 0);
      assert.ok(racer.speed > racer.maxSpeed + 15);
    } else {
      assert.equal(racer.skillTime, 0);
      assert.equal(racer.skill, 1);
    }
  }
});
test('chỉ Ếch, Cú, Nhím miễn đòn khi dùng chiêu', () => {
  for (const def of ROSTER) {
    const { sim, racer } = setup(def.id);
    sim.useSkill(racer);
    assert.equal(
      sim.hit(racer, null, 'nut'),
      !['frog', 'owl', 'hedgehog'].includes(def.id),
      def.id,
    );
  }
});
test('Nhảy Cóc: bay cao lên rồi về, không va máy bay khác', () => {
  const { sim, racer, other } = setup('frog');
  const height = () => racer.y - track.surface(racer.x, racer.z);
  const startHeight = height();
  sim.useSkill(racer);
  let top = 0;
  for (let i = 0; i < SKILLS.frog.duration * 60; i++) {
    run(sim, 1);
    top = Math.max(top, height());
  }
  assert.ok(top > startHeight + 5, `cao ${top}`);
  assert.ok(height() < top - 4);
  racer.skill = 1;
  sim.useSkill(racer);
  near(other, racer, 1);
  const x = racer.x;
  const z = racer.z;
  sim.bump();
  assert.equal(racer.x, x);
  assert.equal(racer.z, z);
  racer.skillTime = 0;
  sim.bump();
  assert.notEqual(racer.x, x);
});
test('Đuôi Lửa: để lại lửa, đối thủ chạm bị chậm, mình thì không, khiên chặn được', () => {
  const { sim, racer, other } = setup('fox');
  sim.useSkill(racer);
  run(sim, 60);
  const count = sim.clouds.length;
  assert.ok(count >= 4 && count <= 7, `${count} đốm`);
  const cloud = sim.clouds[0];
  Object.assign(racer, { x: cloud.x, y: cloud.y, z: cloud.z });
  sim.pickups();
  assert.equal(racer.slow, 0);
  racer.x += 500;
  Object.assign(other, { x: cloud.x, y: cloud.y, z: cloud.z, invincibleTime: 0, shield: 5 });
  sim.drain();
  sim.pickups();
  assert.equal(other.slow, 0);
  assert.equal(other.shield, 0);
  const lastCloud = sim.clouds.at(-1);
  Object.assign(other, { x: lastCloud.x, y: lastCloud.y, z: lastCloud.z });
  sim.pickups();
  assert.equal(other.slow, 1);
  assert.ok(types(sim).includes('burn'));
  run(sim, 60 * 6);
  assert.equal(sim.clouds.length, 0);
});
test('Vượt Vũ Môn: nhanh nhất nhưng bẻ lái kém', () => {
  assert.equal(Math.max(...Object.values(SKILLS).map((k) => k.power)), SKILLS.cat.power);
  const turn = (on) => {
    const { sim, racer } = setup('cat');
    if (on) sim.useSkill(racer);
    const y = racer.yaw;
    run(sim, 30, { steer: 1 });
    return Math.abs(racer.yaw - y);
  };
  assert.ok(turn(true) < turn(false) * 0.6);
});
test('Màn Đêm: không bị ngắm, đạn đang đuổi mất dấu, hết chiêu thì ngắm lại được', () => {
  const { sim, racer, other } = setup('owl');
  put(other, 34);
  assert.equal(sim.target(other), racer);
  const shot = {
    kind: 'wind',
    x: other.x,
    y: other.y,
    z: other.z,
    yaw: other.yaw,
    pitch: 0,
    v: 105,
    t: 9,
    by: other,
    target: racer,
    homing: true,
    idx: 34,
  };
  sim.shots.push(shot);
  sim.useSkill(racer);
  assert.ok(isHidden(racer));
  assert.equal(shot.target, null);
  assert.ok(shot.t <= 1.5);
  assert.equal(sim.target(other), null);
  racer.skillTime = 0;
  assert.equal(sim.target(other), racer);
});
test('Cuộn Gai: chạm là văng, mỗi người một lần, khiên và lộn vòng cản được', () => {
  const { sim, racer, other } = setup('hedgehog');
  const k = SKILLS.hedgehog;
  sim.useSkill(racer);
  near(other, racer, 2);
  k.tick(sim, racer);
  assert.ok(other.spin > 0);
  assert.ok(other.knock > 10);
  other.spin = other.invincibleTime = 0;
  k.tick(sim, racer);
  assert.equal(other.spin, 0);
  for (const field of ['shield', 'barrel']) {
    racer.skill = 1;
    sim.useSkill(racer);
    near(other, racer, 2);
    other[field] = 0.5;
    k.tick(sim, racer);
    assert.equal(other.spin, 0, field);
    other.shield = other.barrel = other.invincibleTime = 0;
    k.tick(sim, racer);
    assert.equal(other.spin, 0, field);
  }
});
test('Sóng Đẩy: đẩy ra xa về đúng phía, xóa đạn và phấn hoa của người khác', () => {
  for (const side of [-4, 4]) {
    const { sim, racer, other } = setup('duck');
    near(other, racer, side);
    const nut = { kind: 'nut', x: racer.x + 5, y: racer.y, z: racer.z, by: other, t: 2 };
    const mine = { ...nut, by: racer };
    const far = { ...nut, x: racer.x + 60 };
    sim.shots = [nut, mine, far];
    sim.clouds = [{ ...nut }, { ...mine }];
    sim.useSkill(racer);
    assert.ok(other.knock * side > 0);
    assert.deepEqual(sim.shots, [mine, far]);
    assert.equal(sim.clouds.length, 1);
  }
});
test('Rừng Trúc: trúng đòn vẫn giữ chiêu, chiêu khác thì mất', () => {
  for (const id of ['panda', 'fox', 'cat', 'rabbit', 'duck']) {
    const { sim, racer } = setup(id);
    sim.useSkill(racer);
    sim.hit(racer, null, 'nut');
    assert.equal(racer.skillTime > 0, id === 'panda', id);
    assert.ok(racer.spin > 0);
  }
});
test('chiêu không kéo dài Mật Ong: hết 1,9 giây thì về sức của Rừng Trúc', () => {
  const { sim, racer } = setup('panda', { mode: 'time' });
  racer.item = 'honey';
  racer.itemCount = 1;
  sim.useItem(racer);
  sim.useSkill(racer);
  assert.equal(racer.boost, 1.9);
  run(sim, 60 * 5);
  assert.equal(racer.boost, 0);
  assert.ok(racer.skillTime > 0);
  assert.ok(racer.speed < racer.maxSpeed + SKILLS.panda.power + 1.5, `tốc độ ${racer.speed}`);
});
test('cùng hạt giống cho kết quả giống hệt', () => {
  const go = () => {
    const sim = new Sim(track, { autopilot: true, seed: 9 });
    for (let i = 0; i < 60 * 45; i++) sim.step({});
    return sim.racers.map((racer) => [racer.x, racer.z, racer.speed, racer.skill]);
  };
  assert.deepEqual(go(), go());
});
