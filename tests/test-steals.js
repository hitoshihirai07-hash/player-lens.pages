const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = file => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
const context = vm.createContext({
  window: {},
  document: { readyState: "loading", addEventListener() {} },
  fetch: async file => ({ ok: true, text: () => read(file) }),
});
for (const file of ["assets/site-data.js", "assets/steals-data.js"]) {
  vm.runInContext(read(file), context, { filename: file });
}

async function test() {
  const { PlayerLensData: D, PlayerLensSteals: S } = context.window;
  const players = await S.load(2026);
  const batters = D.parseCsv(read("data/2026stats_batter.csv"));
  const successes = new Map(batters.map(row => [D.playerKey(row), Number(row.盗塁)]));
  const runners = new Map(players.filter(row => row.attempts).map(row => [D.playerKey(row), row]));
  for (const [key, row] of runners) assert.equal(row.success, successes.get(key), key);
  for (const [key, value] of successes) assert.equal(runners.get(key)?.success ?? 0, value, key);

  const total = S.total(players);
  assert.equal(total.success, 814);
  assert.equal(total.failure, 342);
  assert.equal(total.attempts, 1156);
  assert.equal(S.format(total, "rate"), ".704");
  assert.equal(S.format(S.total([]), "rate"), "—");
  const rank = key => S.rank(players, key, S.defaultMinimum(key));
  assert.equal(rank("success").length, 192);
  assert.equal(rank("attempts")[0].attempts, 48);
  assert.equal(rank("failure")[0].failure, 12);
  const rates = rank("rate");
  assert.equal(rates.length, 41);
  assert.deepEqual(Array.from(rates.slice(0, 3), r => r.position), [1, 1, 3]);
  console.log("PASS: season steals, batter matches, totals, rankings and ties");
}
test().catch(error => { console.error(error); process.exitCode = 1; });
