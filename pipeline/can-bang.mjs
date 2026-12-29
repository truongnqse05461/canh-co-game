// Đo cân bằng 8 máy bay: tỉ lệ thắng, hạng, số lần dùng chiêu, quãng đường một chiêu lợi thêm.
// Dùng: node pipeline/can-bang.mjs [hạt đầu]. 12 hạt x 2 đường x 8 xe chính = 192 chặng, chia 6 tiến trình.
import { fork } from 'child_process';
import { fileURLToPath } from 'url';
import { Track, TRACKS } from '../game/src/track.js';
import { Sim } from '../game/src/sim.js';
import { ROSTER } from '../game/src/roster.js';
const TR = () => Object.fromEntries(Object.keys(TRACKS).map((k) => [k, new Track(TRACKS[k])]));
if (process.send)
  process.on('message', (seeds) => {
    const T = TR(),
      S = ROSTER.map(() => [0, 0, 0, 0]);
    for (const seed of seeds)
      for (const tr in T)
        for (let pl = 0; pl < 8; pl++) {
          const s = new Sim(T[tr], { player: pl, seed, autopilot: true });
          while (s.time < 260 && !s.racers.every((r) => r.finished)) {
            s.step({});
            for (const e of s.drain()) {
              if (e.type === 'skill') S[ROSTER.indexOf(e.r.def)][2]++;
              if (e.type === 'hit') S[ROSTER.indexOf(e.r.def)][3]++;
            }
          }
          for (const r of s.racers) {
            const o = S[ROSTER.indexOf(r.def)];
            o[0] += r.rank === 1;
            o[1] += r.rank;
          }
        }
    process.send(S, () => process.exit());
  });
else {
  const T = TR(),
    a = +(process.argv[2] || 1),
    tot = ROSTER.map(() => [0, 0, 0, 0]);
  const gain = ROSTER.map((d, pl) => {
    let g = [];
    for (const tr in T)
      for (const at of [12, 25, 40, 55]) {
        const run = (u) => {
          const s = new Sim(T[tr], { mode: 'time', autopilot: true, player: pl }),
            r = s.player,
            f = s.useSkill;
          s.useItem = s.useSkill = () => {};
          while (s.time < at) s.step({});
          if (u) {
            r.skill = 1;
            r.spin = 0;
            f.call(s, r);
          }
          while (s.time < at + 10) s.step({});
          return r.progress;
        };
        g.push(run(1) - run(0));
      }
    return g.reduce((x, y) => x + y) / g.length;
  });
  await Promise.all(
    [...Array(6)].map(
      (_, k) =>
        new Promise((ok) => {
          const p = fork(fileURLToPath(import.meta.url));
          p.send([a + k * 2, a + k * 2 + 1]);
          p.on('message', (S) => S.forEach((o, i) => o.forEach((v, j) => (tot[i][j] += v))));
          p.on('exit', ok);
        }),
    ),
  );
  ROSTER.forEach((d, i) => {
    const o = tot[i];
    console.log(
      d.id.padEnd(9),
      'thắng',
      (o[0] / 1.92).toFixed(1).padStart(5) + '%',
      'hạng TB',
      (o[1] / 192).toFixed(2),
      'chiêu',
      (o[2] / 192).toFixed(1),
      'trúng đòn',
      (o[3] / 192).toFixed(1),
      'lợi',
      gain[i].toFixed(0) + 'm',
    );
  });
}
