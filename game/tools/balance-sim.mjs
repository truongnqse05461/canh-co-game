// Đo cân bằng 8 máy bay: tỉ lệ thắng, hạng, số lần dùng chiêu, quãng đường một chiêu lợi thêm.
// Dùng: node game/tools/balance-sim.mjs [hạt đầu]
// 12 hạt x 2 đường x 8 máy bay chính = 192 chặng, chia 6 tiến trình.
import { fork } from 'child_process';
import { fileURLToPath } from 'url';
import { ROSTER } from '../src/roster.js';
import { Sim } from '../src/sim.js';
import { Track, TRACKS } from '../src/track.js';

const WORKER_COUNT = 6;
const SEEDS_PER_WORKER = 2;
const MAX_RACE_SECONDS = 260;
// Các thời điểm tung chiêu để đo quãng đường lợi thêm, giây
const SKILL_TIMES = [12, 25, 40, 55];
const SKILL_WINDOW = 10;

const tracks = Object.values(TRACKS).map((def) => new Track(def));
const raceCount = WORKER_COUNT * SEEDS_PER_WORKER * tracks.length * ROSTER.length;
const createTotals = () => ROSTER.map(() => ({ wins: 0, rankSum: 0, skills: 0, hits: 0 }));

function runRace(track, player, seed, totals) {
  const totalOf = (racer) => totals[ROSTER.indexOf(racer.def)];
  const sim = new Sim(track, { player, seed, autopilot: true });
  while (sim.time < MAX_RACE_SECONDS && !sim.racers.every((racer) => racer.finished)) {
    sim.step({});
    for (const event of sim.drain()) {
      if (event.type === 'skill') totalOf(event.racer).skills++;
      if (event.type === 'hit') totalOf(event.racer).hits++;
    }
  }
  for (const racer of sim.racers) {
    totalOf(racer).wins += racer.rank === 1;
    totalOf(racer).rankSum += racer.rank;
  }
}

function runWorker(seeds) {
  const totals = createTotals();
  for (const seed of seeds)
    for (const track of tracks)
      for (let player = 0; player < ROSTER.length; player++) runRace(track, player, seed, totals);
  process.send(totals, () => process.exit());
}

function startWorker(seeds, totals) {
  return new Promise((resolve, reject) => {
    const worker = fork(fileURLToPath(import.meta.url));
    worker.send(seeds);
    worker.on('message', (partial) =>
      partial.forEach((entry, i) => {
        for (const key in entry) totals[i][key] += entry[key];
      }),
    );
    worker.on('exit', (code) =>
      code ? reject(new Error('Tiến trình con lỗi ' + code)) : resolve(),
    );
  });
}

// Bay một mình tới giây startTime, có hoặc không tung chiêu, đo quãng đường sau SKILL_WINDOW giây
function measureProgress(track, player, startTime, withSkill) {
  const sim = new Sim(track, { mode: 'time', autopilot: true, player });
  const racer = sim.player;
  const useSkill = sim.useSkill;
  sim.useItem = sim.useSkill = () => {};
  while (sim.time < startTime) sim.step({});
  if (withSkill) {
    racer.skill = 1;
    racer.spin = 0;
    useSkill.call(sim, racer);
  }
  while (sim.time < startTime + SKILL_WINDOW) sim.step({});
  return racer.progress;
}

function measureSkillGain(player) {
  const gains = tracks.flatMap((track) =>
    SKILL_TIMES.map(
      (time) =>
        measureProgress(track, player, time, true) - measureProgress(track, player, time, false),
    ),
  );
  return gains.reduce((sum, gain) => sum + gain, 0) / gains.length;
}

async function main() {
  const firstSeed = +(process.argv[2] || 1);
  const totals = createTotals();
  const workers = [...Array(WORKER_COUNT).keys()].map((i) => {
    const seeds = [...Array(SEEDS_PER_WORKER).keys()].map(
      (j) => firstSeed + i * SEEDS_PER_WORKER + j,
    );
    return startWorker(seeds, totals);
  });
  const skillGains = ROSTER.map((_, player) => measureSkillGain(player));
  await Promise.all(workers);
  ROSTER.forEach((def, i) => {
    const { wins, rankSum, skills, hits } = totals[i];
    console.log(
      def.id.padEnd(9),
      `thắng ${((wins / raceCount) * 100).toFixed(1).padStart(5)}%`,
      `hạng TB ${(rankSum / raceCount).toFixed(2)}`,
      `chiêu ${(skills / raceCount).toFixed(1)}`,
      `trúng đòn ${(hits / raceCount).toFixed(1)}`,
      `lợi ${skillGains[i].toFixed(0)}m`,
    );
  });
}

if (process.send) process.on('message', runWorker);
else await main();
