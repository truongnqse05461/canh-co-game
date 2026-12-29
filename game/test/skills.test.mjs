import test from 'node:test';
import assert from 'node:assert/strict';
import { Track, TRACKS } from '../src/track.js';
import { DT, Sim } from '../src/sim.js';
import { ROSTER } from '../src/roster.js';
import { SKILLS, hidden } from '../src/skills.js';
const T = new Track(TRACKS.garden);
const ID = Object.fromEntries(ROSTER.map((r, i) => [r.id, i]));
// Một chặng đã xuất phát: người chơi ở giữa đường, 7 máy khác dời đi xa để không quấy test
function setup(id, o = {}) {
  const s = new Sim(T, { player: ID[id], ...o });
  s.started = true;
  s.boxes = [];
  s.stars = [];
  const r = s.player;
  put(r, 40);
  s.racers.filter((x) => x !== r).forEach((x, i) => put(x, 400 + i * 30));
  r.skill = 1;
  return { s, r, o: s.racers.find((x) => x !== r) };
}
function put(r, i, side = 0, y = 6) {
  const p = T.at(i);
  r.idx = i;
  r.lap = 0;
  r.x = p.x + p.rx * side;
  r.z = p.z + p.rz * side;
  r.y = T.surface(r.x, r.z) + y;
  r.yaw = r.vyaw = p.yaw;
  r.speed = 45;
  r.inv = 0;
}
const near = (o, r, d) => {
  Object.assign(o, {
    x: r.x - Math.cos(r.yaw) * d,
    z: r.z + Math.sin(r.yaw) * d,
    y: r.y,
    yaw: r.yaw,
    vyaw: r.yaw,
    idx: r.idx,
    inv: 0,
  });
};
const types = (s) => s.drain().map((e) => e.type);
const run = (s, n, inp = {}) => {
  for (let i = 0; i < n; i++) s.step({ steer: 0, pitch: 0, ...inp });
};
test('mỗi máy bay có một chiêu, bấm là chạy và trừ vòng tím', () => {
  for (const d of ROSTER) {
    const { s, r } = setup(d.id);
    s.useSkill(r);
    assert.equal(r.sk, SKILLS[d.id].t);
    assert.equal(r.skill, 0);
    s.useSkill(r);
    assert.deepEqual(
      types(s).filter((x) => x === 'skill'),
      ['skill'],
    );
  }
});
test('đang xoay chỉ Cà Rốt dùng được chiêu, và thoát luôn', () => {
  for (const d of ROSTER) {
    const { s, r } = setup(d.id);
    r.spin = 0.8;
    r.slow = 1;
    r.speed = 10;
    s.useSkill(r);
    if (d.id === 'rabbit') {
      assert.equal(r.spin + r.slow, 0);
      assert.ok(r.speed > r.vmax + 15);
    } else {
      assert.equal(r.sk, 0);
      assert.equal(r.skill, 1);
    }
  }
});
test('chỉ Ếch, Cú, Nhím miễn đòn khi dùng chiêu', () => {
  for (const d of ROSTER) {
    const { s, r } = setup(d.id);
    s.useSkill(r);
    assert.equal(s.hit(r, null, 'nut'), !['frog', 'owl', 'hedgehog'].includes(d.id), d.id);
  }
});
test('Nhảy Cóc: bay cao lên rồi về, không va máy bay khác', () => {
  const { s, r, o } = setup('frog');
  const h = () => r.y - T.surface(r.x, r.z);
  const h0 = h();
  s.useSkill(r);
  let top = 0;
  for (let i = 0; i < SKILLS.frog.t * 60; i++) {
    run(s, 1);
    top = Math.max(top, h());
  }
  assert.ok(top > h0 + 5, `cao ${top}`);
  assert.ok(h() < top - 4);
  r.skill = 1;
  s.useSkill(r);
  near(o, r, 1);
  const x = r.x;
  const z = r.z;
  s.bump();
  assert.equal(r.x, x);
  assert.equal(r.z, z);
  r.sk = 0;
  s.bump();
  assert.notEqual(r.x, x);
});
test('Đuôi Lửa: để lại lửa, đối thủ chạm bị chậm, mình thì không, khiên chặn được', () => {
  const { s, r, o } = setup('fox');
  s.useSkill(r);
  run(s, 60);
  const n = s.clouds.length;
  assert.ok(n >= 4 && n <= 7, `${n} đốm`);
  const c = s.clouds[0];
  Object.assign(r, { x: c.x, y: c.y, z: c.z });
  s.pickups();
  assert.equal(r.slow, 0);
  r.x += 500;
  Object.assign(o, { x: c.x, y: c.y, z: c.z, inv: 0, shield: 5 });
  s.drain();
  s.pickups();
  assert.equal(o.slow, 0);
  assert.equal(o.shield, 0);
  const c2 = s.clouds.at(-1);
  Object.assign(o, { x: c2.x, y: c2.y, z: c2.z });
  s.pickups();
  assert.equal(o.slow, 1);
  assert.ok(types(s).includes('burn'));
  run(s, 60 * 6);
  assert.equal(s.clouds.length, 0);
});
test('Vượt Vũ Môn: nhanh nhất nhưng bẻ lái kém', () => {
  assert.equal(Math.max(...Object.values(SKILLS).map((k) => k.pow)), SKILLS.cat.pow);
  const turn = (on) => {
    const { s, r } = setup('cat');
    if (on) s.useSkill(r);
    const y = r.yaw;
    run(s, 30, { steer: 1 });
    return Math.abs(r.yaw - y);
  };
  assert.ok(turn(true) < turn(false) * 0.6);
});
test('Màn Đêm: không bị ngắm, đạn đang đuổi mất dấu, hết chiêu thì ngắm lại được', () => {
  const { s, r, o } = setup('owl');
  put(o, 34);
  assert.equal(s.target(o), r);
  const shot = {
    kind: 'wind',
    x: o.x,
    y: o.y,
    z: o.z,
    yaw: o.yaw,
    pitch: 0,
    v: 105,
    t: 9,
    by: o,
    tgt: r,
    home: true,
    idx: 34,
  };
  s.shots.push(shot);
  s.useSkill(r);
  assert.ok(hidden(r));
  assert.equal(shot.tgt, null);
  assert.ok(shot.t <= 1.5);
  assert.equal(s.target(o), null);
  r.sk = 0;
  assert.equal(s.target(o), r);
});
test('Cuộn Gai: chạm là văng, mỗi người một lần, khiên và lộn vòng cản được', () => {
  const { s, r, o } = setup('hedgehog');
  const k = SKILLS.hedgehog;
  s.useSkill(r);
  near(o, r, 2);
  k.tick(s, r);
  assert.ok(o.spin > 0);
  assert.ok(o.knock > 10);
  o.spin = o.inv = 0;
  k.tick(s, r);
  assert.equal(o.spin, 0);
  for (const f of ['shield', 'barrel']) {
    r.skill = 1;
    s.useSkill(r);
    near(o, r, 2);
    o[f] = 0.5;
    k.tick(s, r);
    assert.equal(o.spin, 0, f);
    o.shield = o.barrel = o.inv = 0;
    k.tick(s, r);
    assert.equal(o.spin, 0, f);
  }
});
test('Sóng Đẩy: đẩy ra xa về đúng phía, xóa đạn và phấn hoa của người khác', () => {
  for (const side of [-4, 4]) {
    const { s, r, o } = setup('duck');
    near(o, r, side);
    const p = { kind: 'nut', x: r.x + 5, y: r.y, z: r.z, by: o, t: 2 };
    const mine = { ...p, by: r };
    const far = { ...p, x: r.x + 60 };
    s.shots = [p, mine, far];
    s.clouds = [{ ...p }, { ...mine }];
    s.useSkill(r);
    assert.ok(o.knock * side > 0);
    assert.deepEqual(s.shots, [mine, far]);
    assert.equal(s.clouds.length, 1);
  }
});
test('Rừng Trúc: trúng đòn vẫn giữ chiêu, chiêu khác thì mất', () => {
  for (const id of ['panda', 'fox', 'cat', 'rabbit', 'duck']) {
    const { s, r } = setup(id);
    s.useSkill(r);
    s.hit(r, null, 'nut');
    assert.equal(r.sk > 0, id === 'panda', id);
    assert.ok(r.spin > 0);
  }
});
test('chiêu không kéo dài Mật Ong: hết 1,9 giây thì về sức của Rừng Trúc', () => {
  const { s, r } = setup('panda', { mode: 'time' });
  r.item = 'honey';
  r.itemN = 1;
  s.useItem(r);
  s.useSkill(r);
  assert.equal(r.boost, 1.9);
  run(s, 60 * 5);
  assert.equal(r.boost, 0);
  assert.ok(r.sk > 0);
  assert.ok(r.speed < r.vmax + SKILLS.panda.pow + 1.5, `tốc độ ${r.speed}`);
});
test('cùng hạt giống cho kết quả giống hệt', () => {
  const go = () => {
    const s = new Sim(T, { autopilot: true, seed: 9 });
    for (let i = 0; i < 60 * 45; i++) s.step({});
    return s.racers.map((r) => [r.x, r.z, r.speed, r.skill]);
  };
  assert.deepEqual(go(), go());
});
