import test from 'node:test';
import assert from 'node:assert/strict';
import { Track, TRACKS } from '../src/track.js';
import { Sim } from '../src/sim.js';
for (const id of Object.keys(TRACKS))
  for (const difficulty of ['easy', 'hard'])
    test(`8 máy bay hoàn thành 3 vòng: ${id}/${difficulty}`, () => {
      const track = new Track(TRACKS[id]);
      const sim = new Sim(track, { autopilot: true, difficulty, seed: 5 });
      const counts = {};
      let maxLat = 0;
      for (let i = 0; i < 60 * 240 && sim.racers.some((racer) => !racer.finished); i++) {
        sim.step({});
        sim.drain().forEach((event) => (counts[event.type] = (counts[event.type] || 0) + 1));
        for (const racer of sim.racers) {
          maxLat = Math.max(
            maxLat,
            Math.abs(racer.lateralOffset) - track.samples[racer.idx].halfWidth,
          );
          assert.ok(Number.isFinite(racer.x + racer.y + racer.z + racer.speed));
        }
      }
      const t = sim.racers.map((racer) => +racer.finished.toFixed(1));
      console.log(
        id,
        difficulty,
        'dài',
        track.length | 0,
        'về đích',
        t.join(' '),
        JSON.stringify(counts),
        'lệch tối đa',
        maxLat.toFixed(1),
      );
      assert.ok(t.every((x) => x > 60 && x < 160));
      for (const k of ['box', 'star', 'ring', 'use', 'driftboost', 'hit'])
        assert.ok(counts[k] > 0, k);
    });
test('không bấm gì vẫn không kẹt hoặc bay khỏi bản đồ', () => {
  const track = new Track(TRACKS.garden);
  const sim = new Sim(track, { mode: 'time' });
  for (let i = 0; i < 60 * 90; i++) sim.step({ steer: 0, pitch: 0 });
  assert.ok(Math.abs(sim.player.lateralOffset) < 45);
  console.log('thả tay 90 giây: vòng', sim.player.lap);
});
test('bay ngược không được tính vòng', () => {
  const track = new Track(TRACKS.garden);
  const sim = new Sim(track, { mode: 'time' });
  sim.started = true;
  const racer = sim.player;
  racer.idx = 5;
  racer.lap = 0;
  const sample = track.at(5);
  racer.x = sample.x;
  racer.z = sample.z;
  racer.yaw = racer.velocityYaw = sample.yaw + Math.PI;
  for (let i = 0; i < 60; i++) sim.step({ steer: 0, pitch: 0 });
  assert.equal(racer.lap, -1);
});
test('khiên chặn một đòn, lộn vòng né đòn', () => {
  const track = new Track(TRACKS.garden);
  const sim = new Sim(track, {});
  const racer = sim.player;
  racer.shield = 5;
  assert.equal(sim.hit(racer, null, 'nut'), false);
  assert.equal(racer.spin, 0);
  racer.invincibleTime = 0;
  racer.barrel = 0.3;
  assert.equal(sim.hit(racer, null, 'nut'), false);
  racer.barrel = 0;
  assert.equal(sim.hit(racer, null, 'nut'), true);
});
