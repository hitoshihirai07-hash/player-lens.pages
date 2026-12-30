// node tests/test-player-directory.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../assets/farm-data');
const P = require('../assets/player-directory');
const read = name => F.parseCsv(fs.readFileSync(path.join(__dirname, '../data', name + '.csv'), 'utf8'));
const master = read('current_player_master');
const directory = P.create(master, 2026, F.normalizeTeam);
const clubs = new Set(directory.people.map(p => p.チーム));
assert.equal(clubs.size, 12);
for (const p of directory.people) assert.equal(directory.find(p.チーム, p.選手名), p);
let firstCount = 0, farmCount = 0;
for (const type of ['pitcher','batter']) {
  for (const r of read('2026stats_' + type)) {
    const p = directory.find(r.チーム, r.選手名);
    assert.ok(p && directory.match(p, r), r.チーム + r.選手名);
    firstCount++;
  }
  for (const r of read('farm/farm_' + type + '_stats_2026')) {
    const p = directory.find(r.球団, r.選手);
    if (!clubs.has(F.normalizeTeam(r.球団))) {
      assert.equal(p, null);
      continue;
    }
    assert.ok(p && directory.match(p, r), r.球団 + r.選手);
    farmCount++;
  }
}
const m = directory.find('巨人','三塚　琉生');
assert.equal(directory.search('三塚琉生')[0], m);
assert.equal(directory.find('阪神', m.選手名), null);
assert.equal(directory.find('', '若林楽人'), null);
assert.ok(!directory.match(m, {球団:'巨人', 選手:m.選手名, 年度:'2027'}));
const duplicate = P.create([master[0], master[0]], 2026, F.normalizeTeam);
assert.equal(duplicate.find('巨人', master[0].投手), null);
const future = P.create([{...master[0], 年度:2026}, {...master[1], 年度:2027, 選手ID:'x'}], 2027, F.normalizeTeam);
assert.equal(future.people.length, 1);
assert.ok(!future.match(future.people[0], {...future.people[0], 選手ID:'y'}));

global.window = { PlayerLensData:{escapeHtml:String}, PlayerLensFarm:F, PlayerLensSeason:{year:2026} };
require('../assets/player-season');
const stats = window.PlayerSeasonStats;
const rows = read('farm/farm_batter_stats_2026');
const batting = p => stats.farmState({rows}, directory, p, true);
const first = stats.firstState(read('2026stats_batter'), directory, m, true);
assert.match(first.message, /一軍出場記録/);
const second = batting(m);
assert.equal(second.row.打席, '256');
assert.equal(second.row.OPS, .717);
assert.equal(second.date, '2026-09-27');
assert.equal(second.score.toFixed(1), '33.9');
assert.equal(batting(directory.find('巨人','若林楽人')).row.打席, '83');
assert.equal(batting(directory.find('西武','若林楽人')).row.打席, '24');
assert.match(batting(directory.find('巨人','田上優弥')).message, /二軍出場記録/);
assert.match(stats.farmState({rows:[]}, directory, m, true).message, /集計待ち/);
assert.match(stats.farmState({rows:[...rows,...rows]}, directory, m, true).message, /照合中/);
assert.doesNotMatch(stats.summary(first,{message:'未取得'},true), /<table|スコア/);
const pitcher = directory.find('巨人','松浦慶斗');
const pitching = stats.farmState({rows:read('farm/farm_pitcher_stats_2026')}, directory, pitcher, false);
const html = stats.summary({}, pitching, false);
assert.match(html, /45⅓/);
assert.match(html, /二軍最終登板日/);
assert.match(html, /2026\/09\/27/);
assert.match(stats.summary({}, {row:{試合:'1',打席:'0',打率:''}}, true), /打席.+>0</);
console.log('OK', directory.people.length, 'roster entries,', firstCount, 'first-team rows,', farmCount, 'farm rows');
