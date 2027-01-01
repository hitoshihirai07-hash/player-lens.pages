// From the repository root: node tests/test-rotation.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const R = require('../assets/rotation-data');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const context = { window: {}, document: {readyState: 'loading', addEventListener() {}} };
vm.runInNewContext(read('assets/site-data.js'),context);
const D = context.window.PlayerLensData;
const teams = Object.keys(D.TEAM_TO_FULL);
const rows = D.parseCsv(read('data/starter_game_results.csv'));
const games = (input,year=2026) => R.games(input,year,teams,D.shortTeam);
const all = games(rows);
const directory = require('../assets/player-directory').create(
  D.parseCsv(read('data/current_player_master.csv')), 2026, D.shortTeam);
for (const g of all) assert.equal(directory.find(g.team,g.rosterName)?.type,'pitcher',g.id + ' ' + g.pitcher);
assert.equal(teams.length,12);
assert.equal(all.length,1716);
assert.equal(new Set(all.map(g=>g.id)).size,858);
for (const team of teams) {
  const club = all.filter(g=>g.team===team);
  assert.equal(club.length,143,team);
  const rendered = [];
  for (let month=1; month<=12; month++) {
    const weeks = R.weeks(2026,month,club.filter(g=>g.month===month));
    assert.equal(weeks.flat().filter(Boolean).length,new Date(Date.UTC(2026,month,0)).getUTCDate());
    for (const week of weeks) {
      assert.equal(week.length,7);
      week.forEach((cell,col)=>{
        if (!cell) return;
        assert.equal(new Date(Date.UTC(2026,month-1,cell.day)).getUTCDay(),(col+1)%7);
        for (const g of cell.games) {
          assert.ok(g.pitcher && g.stadium && g.player && teams.includes(g.opponent));
          assert.ok(['ホーム','ビジター'].includes(g.venue));
          rendered.push(g.id);
        }
      });
    }
  }
  assert.deepEqual(rendered,club.map(g=>g.id));
}
const sept = R.weeks(2026,9,all.filter(g=>g.team==='巨人' && g.month===9));
assert.deepEqual(sept.map(w=>[w[1].day,w[1].games.map(g=>g.pitcher.replace(/\s/g,''))]),
  [1,8,15,22,29].map(day=>[day,['戸郷翔征']]));
assert.equal(games(rows,2027).length,0);
const sample = {...rows[0], シーズン:'2027', 試合日:'2027/3/26', 公式試合ID:'A', 先発投手名:'確認用'};
const match = games([...rows,sample,sample,{...sample,公式試合ID:'B'},
  ...['中止','ノーゲーム','予定'].map(state=>({...sample,公式試合ID:state,試合状態:state})),
  {...sample,公式試合ID:'C',試合日:'2026-03-26'}, {...sample,公式試合ID:'D',シーズン:'2026'},
  {...sample,公式試合ID:'E',試合日:'2027-02-29'}, {...sample,公式試合ID:'F',先発投手名:''}],2027);
assert.deepEqual(match.map(g=>g.id),['A','B']);
assert.equal(R.weeks(2027,3,match)[3][4].games.length,2);
assert.equal(R.initialMonth(2026,null,all,Date.parse('2026-12-30')),9);
assert.equal(R.initialMonth(2027,null,[],Date.parse('2026-12-30')),3);
assert.equal(R.initialMonth(2026,'12',all),12);
assert.equal(R.initialMonth(2026,null,all,Date.parse('2026-06-30T16:00Z')),7);
console.log('OK 12 teams × 143 games / 144 calendars / 5 Tuesdays / year isolation / missing & duplicate records');

const farmRows = D.parseCsv(read('data/farm_pitching_games.csv'));
const farm = (input,year=2026)=>R.farmGames(input,year,teams,D.shortTeam);
const second = farm(farmRows);
const combinedGiants = [...all.filter(g=>g.team==="巨人"), ...second];
assert.equal(R.initialMonth(2026,null,combinedGiants,Date.parse("2027-01-01")),9);
assert.equal(farmRows.length,532);
assert.equal(new Set(farmRows.map(r=>r.公式試合ID+'/'+r.投手ID)).size,532);
assert.equal(new Set(farmRows.map(r=>r.投手ID)).size,40);
assert.equal(farmRows.filter(r=>r.役割==='救援').length,408);
assert.equal(second.length,124);
assert.equal(farm(farmRows,2027).length,0);
const known = new Map(all.filter(g=>g.team==='巨人').map(g=>[g.rosterName,g.player]));
for (const r of farmRows) {
  assert.equal(directory.find('巨人',r.投手名)?.type,'pitcher');
  if(known.has(r.投手名)) assert.equal(known.get(r.投手名),r.投手ID);
  assert.match(r.投手ID,/^\d{8}$/);
  assert.ok(second.some(g=>g.id===r.公式試合ID));
}
for (const g of second) {
  assert.equal(g.level,'2軍');
  assert.equal(g.team,'巨人');
  assert.ok(g.stadium.length>1 && g.opponent!=='相手未取得');
  const starters = farmRows.filter(r=>r.公式試合ID===g.id && r.役割==='先発');
  assert.equal(starters.length,1);
  assert.equal(starters[0].投手ID,g.player);
  assert.equal(starters[0].投手名,g.pitcher);
  assert.equal(starters[0].試合日,new Date(Date.UTC(2026,g.month-1,g.day)).toISOString().slice(0,10));
}
const tanaka = second.find(g=>g.id==='2026/0912/g-v-19');
assert.equal(tanaka.pitcher,'田中 将大');
assert.equal(tanaka.player,all.find(g=>g.team==='巨人' && g.month===9 && g.day===19).player);
assert.equal(tanaka.opponent,'ハヤテ');
assert.equal(second[0].opponent,'オイシックス');
const first = farmRows[0];
assert.equal(farm([first,first]).length,1);
assert.throws(()=>farm([first,{...first,投手ID:'99999999'}]),/重複/);
for(const bad of [{軍:'1軍'},{役割:'救援'},{試合状態:'中止'},{球団:'阪神'},{投手ID:''},
  {シーズン:'2027'},{試合日:'2026-03-15'},{公式試合ID:'2026/0314/t-s-01'}])
  assert.equal(farm([{...first,...bad}]).length,0);
console.log('OK Giants farm 124 games / 532 appearances / 40 pitchers / player directory / season & level separation');

const H = require('../assets/rotation-history');
const daily = D.parseCsv(read('data/pitcher_daily_results.csv'));
const roster = D.parseCsv(read('data/current_player_master.csv'));
const records = all.concat(second);
const input = {year:2026,records,daily,farm:farmRows,roster,shortTeam:D.shortTeam};
const {results,stats} = H.build(input);
assert.deepEqual(stats,{matched:1716,missing:0,unresolved:0,relief:5867});
assert.equal(results.size,1840);
for (const [game,rest] of results) {
  assert.notEqual(rest.last.text,'履歴不足',game.id+' '+game.pitcher);
  assert.notEqual(rest.start.text,'履歴不足',game.id+' '+game.pitcher);
}
const findStart=(pitcher,m,d)=>all.find(g=>g.pitcher===pitcher && g.month===m && g.day===d);
const examples=[
  ['田中 将大',9,19,'中6日',9,12,'2軍','先発',9,5],
  ['西舘 勇陽',9,2,'中4日',8,28,'1軍','救援',8,13],
  ['則本 昂大',7,9,'中7日',7,1,'2軍','救援',6,9],
  ['田中 将大',8,29,'中10日以上',8,18,'2軍','先発',6,11]
];
for (const [name,m,d,expected,pm,pd,level,role,sm,sd] of examples) {
  const {last,start}=results.get(findStart(name,m,d));
  assert.deepEqual([last.text,last.previous.month,last.previous.day,last.previous.level,last.previous.role],
    [expected,pm,pd,level,role]);
  assert.deepEqual([start.text,start.previous.month,start.previous.day],['中10日以上',sm,sd]);
}
const trade=results.get(findStart('尾形 崇斗',5,31));
assert.equal(trade.last.previous.team,'ソフトバンク');
assert.equal(trade.last.previous.day,8);
assert.equal(trade.start.text,'今季初先発');
// The old export stopped midway through April 3 and omitted opening week.
const april3=findStart('竹丸 和幸',4,3);
const restored=results.get(april3);
assert.equal(restored.last.text,'中6日');
assert.equal(restored.start.text,'中6日');
assert.equal(restored.last.previous.month,3);
assert.equal(restored.last.previous.day,27);
const aprilFarm=results.get(second.find(g=>g.month===4 && g.day===3 && g.pitcher==='山田 龍聖'));
assert.equal(aprilFarm.last.text,'中8日');
assert.equal(aprilFarm.last.previous.role,'救援');
assert.equal(aprilFarm.start.text,'中10日以上');
const truncated=H.build({...input,daily:daily.filter(r=>r.試合日!=='2026-04-01')});
const missing=truncated.results.get(april3);
assert.equal(missing.last.text,'履歴不足');
assert.notEqual(missing.start.text,'履歴不足');
assert.equal(results.get(second[0]).last.text,'今季初登板');
const repeated=H.build({...input,daily:[...daily,...daily].reverse(),farm:[...farmRows,...farmRows].reverse()});
assert.deepEqual(repeated.results,results);
const noGameRemoved=H.build({...input,daily:daily.filter(r=>r.試合ID!=='20260426_H-M_05')});
assert.deepEqual(noGameRemoved.results,results);
const noFarm=H.build({...input,records:all,farm:[],missingFarm:true}).results.get(findStart('田中 将大',9,19));
assert.equal(noFarm.last.text,'履歴不足');
assert.equal(noFarm.start.text,'中10日以上');
const target={player:'1',key:'A',serial:17,order:2};
const checkRest=(e,gaps=[])=>H.interval(target,[target,{...target,key:'B',...e}],gaps,false,false).text;
assert.equal(checkRest({serial:16}),'中0日');
assert.equal(checkRest({serial:7}),'中9日');
assert.equal(checkRest({serial:6}),'中10日以上');
assert.equal(checkRest({order:1}),'同日登板');
assert.equal(checkRest({order:undefined}),'要確認');
assert.equal(checkRest({order:3}),'今季初登板');
assert.equal(checkRest({serial:15},[{key:'G',serial:16}]),'履歴不足');
assert.equal(checkRest({serial:15},[{key:'G',serial:14}]),'中1日');
const relief=daily.find(r=>r.試合日==='2026-08-28' && r.投手フルネーム==='西舘 勇陽');
const override=patch=>H.build({...input,daily:daily.map(r=>r===relief?{...r,...patch}:r)}).results.get(findStart('西舘 勇陽',9,2));
assert.equal(override({'投球回(アウト)':'0'}).last.text,'中4日');
assert.equal(override({投手フルネーム:'未確認'}).last.text,'履歴不足');
assert.equal(override({対戦球団:'中日'}).last.text,'履歴不足');
assert.equal(override({試合日:'2027-08-28'}).last.text,'履歴不足');
assert.equal(override({投手フルネーム:'表記違い',投手ID:'31635159'}).last.text,'中4日');
assert.ok([...results.values()].every(r=>!r.last.previous || r.last.previous.key.indexOf('20260426-h-m-05')===-1));
console.log('OK 1,840 starts / 4 reference cases / relief incl. 0 outs / incomplete logs / transfers / same day / no-game');

const S = require('../assets/rotation-schedule');
const seed = D.parseCsv(read('data/2027/rotation_schedule.csv'));
const scheduleArgs = {year:2027,seed,updates:[],actual:[],shortTeam:D.shortTeam,now:Date.parse('2027-01-01T00:00:00+09:00')};
const fixtures=S.build(scheduleArgs);
assert.equal(fixtures.calendar.length,1710);
assert.equal(fixtures.forecasts.length,0);
for(const team of teams) {
  const games=fixtures.calendar.filter(g=>g.team===team);
  assert.equal(games.length,team==='巨人'?140:['広島','DeNA','ヤクルト'].includes(team)?142:143);
  assert.equal(new Set(games.map(g=>[g.month,g.day].join('/'))).size,games.length);
  assert.ok(games.every(g=>g.state==='予定' && !g.pitcher && !g.player && !g.id));
}
assert.ok(fixtures.known('1軍',3,29));
assert.ok(!S.build({...scheduleArgs,seed:seed.slice(1)}).known('1軍',3,26));
assert.equal(S.build({...scheduleArgs,year:2026}).calendar.length,0);
const forecastRow={シーズン:'2027',試合日:'2027-04-02',軍:'1軍',公式試合ID:'20270402-g-t-01',
  ホーム球団:'巨人',ビジター球団:'阪神',球団:'巨人',試合状態:'試合開始前',確認状態:'予告先発',
  投手ID:'00000001',予告先発:'検証 甲',出典URL:'https://npb.jp/announcement/starter/',取得日時:'2027-04-01T17:30:00+09:00'};
const corrected={...forecastRow,投手ID:'00000002',予告先発:'検証 乙',取得日時:'2027-04-02T10:05:00+09:00'};
const correctedList=S.build({...scheduleArgs,updates:[corrected,forecastRow]});
assert.equal(correctedList.forecasts.length,1);
assert.equal(correctedList.forecasts[0].player,corrected.投手ID);
assert.equal(correctedList.played.length,0);
const cancelled=S.build({...scheduleArgs,updates:[forecastRow,{...corrected,試合状態:'ノーゲーム'}]});
assert.equal(cancelled.forecasts.length,0);
assert.equal(cancelled.calendar.filter(g=>g.state==='ノーゲーム'&&!g.player).length,2);
const farmExample={...forecastRow,軍:'2軍',公式試合ID:'2027/0402/g-t-01'};
assert.equal(S.build({...scheduleArgs,updates:[farmExample]}).forecasts.length,0);
assert.equal(S.build({...scheduleArgs,updates:[{...farmExample,出典URL:'https://www.giants.jp/'}]}).forecasts.length,1);
console.log('OK schedule 855 games / 12 clubs / missing & empty dates / forecast correction / cancellation / source gating');

const C=require('../assets/rotation-comparison');
const archive=D.parseCsv(read('data/rotation_forecasts.csv'));
const archiveInput={year:2026,played:records,rows:archive,shortTeam:D.shortTeam,roster};
const comparisons=C.compare(archiveInput);
assert.equal(archive.length,766);
assert.equal([...comparisons.values()].filter(t=>t.status==='一致').length,760);
assert.equal([...comparisons.values()].filter(t=>t.status==='変更').length,2);
assert.equal([...comparisons.values()].filter(t=>t.status==='要確認').length,4);
assert.equal(all.filter(g=>!comparisons.has(g)).length,950);
assert.ok(second.every(g=>!comparisons.has(g)));
assert.deepEqual(C.compare({...archiveInput,rows:[...archive,...archive].reverse()}),comparisons);
for(const [name,d,announced] of [['豆田 泰志',14,'髙橋 光成'],['佐藤 爽',23,'武内 夏暉']]) {
  const cmp=comparisons.get(findStart(name,8,d));
  assert.equal(cmp.status,'変更');
  assert.equal(cmp.name,announced);
  assert.equal(cmp.stamp,'');
}
for(const g of all.filter(g=>['20260725-s-c-16','20260725-d-db-16'].includes(g.id))) {
  const cmp=comparisons.get(g);
  assert.equal(cmp.status,'要確認');
  assert.match(cmp.reason,/両軍/);
}
assert.equal(comparisons.get(findStart('スチュワート・ジュニア',8,13)).status,'一致');
assert.equal(comparisons.get(findStart('ハワード',8,14)).status,'一致');
const playedGame={...correctedList.forecasts[0],state:undefined,player:'00000002',pitcher:'検証 乙'};
const version=r=>[r.取得日時,r.確認状態,r.投手ID,r.予告先発,r.出典URL,'18:00'];
const ended={...corrected,試合状態:'試合終了',確認状態:'対象外',取得日時:'2027-04-02T23:05:00+09:00',
  投手ID:'',予告先発:'',出典URL:'',予告履歴:JSON.stringify([version(forecastRow),version(corrected)])};
function judge(rows,target=playedGame) {
  return C.compare({year:2027,played:[target],rows,roster:[],shortTeam:D.shortTeam}).get(target);
}
const revision=judge([ended]);
assert.equal(revision.status,'一致');
assert.equal(revision.revisions[0].name,'検証 甲');
assert.equal(revision.name,'検証 乙');
assert.equal(revision.stamp,corrected.取得日時);
assert.equal(judge([ended],{...playedGame,player:'00000004',pitcher:'検証 丁',rosterName:'検証 丁'}).status,'変更');
assert.equal(judge([{...ended,予告履歴:'[]'}]),undefined);
assert.equal(judge([{...ended,試合状態:'ノーゲーム'}]),undefined);
assert.equal(judge([{...ended,シーズン:'2026'}]),undefined);
assert.equal(judge([{...ended,公式試合ID:'20270402-g-t-02'}]),undefined);
assert.equal(judge([{...ended,公式試合ID:'20270402_G-T_01'}]).status,'一致');
assert.equal(judge([{...ended,ホーム球団:'阪神',ビジター球団:'巨人'}]).status,'要確認');
assert.equal(judge([{...ended,試合日:'2027-04-03'}]).status,'要確認');
assert.equal(judge([{...ended,予告履歴:'invalid'}]).status,'要確認');
const late={...forecastRow,取得日時:'2027-04-02T18:01:01+09:00'};
assert.equal(judge([{...ended,予告履歴:JSON.stringify([version(corrected),version(late)])}]).status,'一致');
assert.equal(judge([{...ended,予告履歴:JSON.stringify([version(late)])}]),undefined);
assert.equal(judge([{...corrected,出典URL:'https://example.com/'}]),undefined);
assert.equal(judge([{...corrected,投手ID:'',予告先発:'不明'}]).status,'要確認');
assert.equal(judge([{...corrected,予告先発:'別表記'}]).status,'一致');
assert.equal(judge([corrected,{...corrected,投手ID:'11111111'}]).status,'要確認');
console.log('OK 760 matches / 2 changes / 4 mismatched club rows / 950 unavailable / revisions and time cutoffs');
