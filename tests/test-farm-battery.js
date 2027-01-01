// From root: node tests/test-farm-battery.js
'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const context={window:{},document:{readyState:'loading',addEventListener(){}}};
vm.runInNewContext(fs.readFileSync('assets/site-data.js','utf8'),context);
const D=context.window.PlayerLensData, F=require('../assets/farm-battery');
const H=require('../assets/rotation-history'), R=require('../assets/rotation-data');
const read=name=>D.parseCsv(fs.readFileSync('data/'+name+'.csv','utf8'));
const b=read('farm/farm_starter_games_2026'), p=read('farm/farm_pitching_games_2026');
const source=F.starters(b,2026), logs=F.appearances(p,source,2026);
const summary=F.summarize(b);
assert.equal(new Set(b.map(r=>r.公式試合ID)).size,838);
assert.equal(b.filter(r=>r.試合状態==='コールド').length,32);
assert.equal(summary.batteries.length,793);
assert.equal(summary.batteries.reduce((s,r)=>s+r.先発回数,0),1676);
assert.equal(logs.filter(r=>r.役割==='救援').length,5543);
assert.equal(logs.filter(r=>r.投手ID.startsWith('0')).length,583);
const previous=read('farm_pitching_games');
const legacy=rows=>rows.map(r=>[r.公式試合ID,r.試合日,r.投手ID,r.投手名,r.役割].join('|')).sort();
assert.deepEqual([...legacy(p.filter(r=>r.球団==='巨人'))],[...legacy(previous)]);
const totals=[[111,543],[117,492],[114,446],[112,497],[119,556],[122,574],[124,532],
  [121,501],[123,579],[122,526],[125,385],[119,519],[126,530],[121,539]];
F.teams.forEach((t,i)=>assert.deepEqual([b.filter(r=>r.球団===t).length,p.filter(r=>r.球団===t).length],totals[i],t));
const roster=read('current_player_master'), directory=require('../assets/player-directory').create(roster,2026,D.shortTeam);
const ids=new Map(), k=(t,n)=>t+'|'+F.nameKey(n);
function register(team,name,id,type) {
  if(F.independent(team)) return assert.equal(id,'');
  const player=directory.find(team,name);
  assert.equal(player?.type,type,team+name);
  const key=k(team,player.選手名);
  if(ids.has(key)) assert.equal(ids.get(key),id);
  ids.set(key,id);
}
for(const r of b) register(r.球団,r.先発捕手名,r.先発捕手ID,'batter');
for(const r of p) register(r.球団,r.投手名,r.投手ID,'pitcher');
assert.throws(()=>F.starters(b,2027));
assert.throws(()=>F.starters(b.slice(1),2026));
assert.throws(()=>F.starters([b[1],...b.slice(1)],2026));
assert.throws(()=>F.appearances(p.slice(1),source,2026));
assert.throws(()=>F.appearances([p[1],...p.slice(1)],source,2026));
const first=R.games(read('starter_game_results'),2026,Object.keys(D.TEAM_TO_FULL),D.shortTeam);
const daily=read('pitcher_daily_results'),records=first.concat(source.list);
const input={records,year:2026,daily,roster,shortTeam:D.shortTeam,farm:logs,allFarm:true};
const {results,stats}=H.build(input);
assert.equal(results.size,3392);
assert.deepEqual(stats,{matched:1716,missing:0,unresolved:0,relief:11002});
const archive=H.build({...input,records:first.concat(R.farmGames(previous,2026,F.teams,D.shortTeam)),farm:previous,allFarm:false});
for(const g of first.filter(g=>g.team==='巨人'))assert.deepEqual(results.get(g),archive.results.get(g));
// Reconstruct a separate chronological timeline from the raw daily logs.
const events=new Map();
function add(id,date,level,role,team) {
  if(!events.has(id)) events.set(id,[]);
  events.get(id).push({date,level,role,team});
}
for(const g of first) register(g.team,g.rosterName,g.player,'pitcher');
const played=new Set(first.map(g=>g.id.toLowerCase().replaceAll('_','-')+'|'+g.team));
for(const r of daily) {
  const team=D.shortTeam(r.球団);
  if(!played.has(r.試合ID.toLowerCase().replaceAll('_','-')+'|'+team))continue;
  const name=F.nameKey(r.投手フルネーム);
  const id=ids.get(k(team,name)) || ids.get(k(team,name.replace(/^[a-z]\./,'')));
  if(id) add(id,r.試合日.replaceAll('/','-'),'1軍',r.登板区分,team);
}
for(const r of p) add(r.投手ID||k(r.球団,r.投手名),r.試合日,'2軍',r.役割,r.球団);
for(const arr of events.values()) arr.sort((a,b)=>a.date.localeCompare(b.date));
const cross=[0,0,0,0];
for(const [g,rest] of results) {
  const date=new Date(Date.UTC(2026,g.month-1,g.day)).toISOString().slice(0,10);
  const earlier=events.get(g.player).filter(e=>e.date<date);
  for(const start of [false,true]) {
    const prev=earlier.filter(e=>!start||e.level===g.level&&e.role==='先発').at(-1);
    const interval=start?rest.start:rest.last;
    const gap=prev?(Date.parse(date)-Date.parse(prev.date))/86400000-1:null;
    const expected=prev?(gap>=10?'中10日以上':'中'+gap+'日'):(start?'今季初先発':'今季初登板');
    assert.equal(interval.text,expected,[g.id,g.pitcher,g.team,start].join(' '));
    if(!prev)continue;
    const e=interval.previous;
    assert.deepEqual([e.level,e.role,e.serial,e.team],[prev.level,prev.role,Date.parse(prev.date)/86400000,prev.team]);
    if(!start && prev.level!==g.level)cross[(g.level==='1軍'?0:2)+(prev.role==='救援'?1:0)]++;
  }
}
assert.deepEqual(cross,[203,28,130,42]);
const damaged=H.build({...input,farm:[],missingFarm:true});
for(const [g,r] of damaged.results) {
  assert.equal(r.last.text,'履歴不足');
  assert.equal(r.start.text,results.get(g).start.text);
}
console.log('OK farm 838 / 1676 / 793 / 7219, Giants 532, both intervals for 3392 starts, cross-level',cross);
