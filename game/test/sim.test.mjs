import test from 'node:test';
import assert from 'node:assert/strict';
import { Track, TRACKS } from '../src/track.js';
import { Sim, DT } from '../src/sim.js';
for (const id of Object.keys(TRACKS))
  for (const difficulty of ['easy', 'hard'])
    test(`8 máy bay hoàn thành 3 vòng: ${id}/${difficulty}`, () => {
      const T = new Track(TRACKS[id]);
      const s = new Sim(T, { autopilot: true, difficulty, seed: 5 });
      const ev = {};
      let maxLat = 0;
      for (let i = 0; i < 60 * 240 && s.racers.some((r) => !r.finished); i++) {
        s.step({});
        s.drain().forEach((e) => (ev[e.type] = (ev[e.type] || 0) + 1));
        for (const r of s.racers) {
          maxLat = Math.max(maxLat, Math.abs(r.lat) - T.s[r.idx].hw);
          assert.ok(Number.isFinite(r.x + r.y + r.z + r.speed));
        }
      }
      const t = s.racers.map((r) => +r.finished.toFixed(1));
      console.log(
        id,
        difficulty,
        'dài',
        T.length | 0,
        'về đích',
        t.join(' '),
        JSON.stringify(ev),
        'lệch tối đa',
        maxLat.toFixed(1),
      );
      assert.ok(t.every((x) => x > 60 && x < 160));
      for (const k of ['box', 'star', 'ring', 'use', 'driftboost', 'hit']) assert.ok(ev[k] > 0, k);
    });
test('không bấm gì vẫn không kẹt hoặc bay khỏi bản đồ', () => {
  const T = new Track(TRACKS.garden);
  const s = new Sim(T, { mode: 'time' });
  for (let i = 0; i < 60 * 90; i++) s.step({ steer: 0, pitch: 0 });
  assert.ok(Math.abs(s.player.lat) < 45);
  console.log('thả tay 90 giây: vòng', s.player.lap);
});
test('bay ngược không được tính vòng', () => {
  const T = new Track(TRACKS.garden);
  const s = new Sim(T, { mode: 'time' });
  s.started = true;
  const r = s.player;
  r.idx = 5;
  r.lap = 0;
  const p = T.at(5);
  r.x = p.x;
  r.z = p.z;
  r.yaw = r.vyaw = p.yaw + Math.PI;
  for (let i = 0; i < 60; i++) s.step({ steer: 0, pitch: 0 });
  assert.equal(r.lap, -1);
});
test('khiên chặn một đòn, lộn vòng né đòn', () => {
  const T = new Track(TRACKS.garden);
  const s = new Sim(T, {});
  const r = s.player;
  r.shield = 5;
  assert.equal(s.hit(r, null, 'nut'), false);
  assert.equal(r.spin, 0);
  r.inv = 0;
  r.barrel = 0.3;
  assert.equal(s.hit(r, null, 'nut'), false);
  r.barrel = 0;
  assert.equal(s.hit(r, null, 'nut'), true);
});
