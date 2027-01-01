// Official game dates are civil dates in Japan. Build once for the entire selected season.
(function(root) {
  "use strict";
  const codes = {巨人:"g",阪神:"t",DeNA:"db",広島:"c",ヤクルト:"s",中日:"d",
    オリックス:"b",ソフトバンク:"h",ロッテ:"m",楽天:"e",西武:"l",日本ハム:"f"};
  const clean = value => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[・\s]/g,"");
  const canonical = id => String(id || "").toLowerCase().replaceAll("_","-");
  const dayOf = (year,m,d) => Date.UTC(year,m-1,d)/86400000;
  const pad = n => String(n).padStart(2,"0");
  const gameKey = g => [g.level,g.team,canonical(g.id)].join("|");
  const append = (map,key,value) => {
    if (!map.has(key)) map.set(key,[]);
    map.get(key).push(value);
  };
  function matchingGame(g,year) {
    const home = g.venue==="ホーム";
    const a = codes[home ? g.team : g.opponent], b = codes[home ? g.opponent : g.team];
    const date = year+pad(g.month)+pad(g.day);
    return a && b && a!==b && (home || g.venue==="ビジター") &&
      canonical(g.id).startsWith(date+"-"+a+"-"+b+"-") &&
      /^\d{8}-[a-z]+-[a-z]+-\d+$/.test(canonical(g.id));
  }

  // A name from the daily log is valid only within that season and club.
  // Use the roster to disambiguate initials and link both sides of a documented transfer.
  function identities(year, roster, records, shortTeam) {
    const names = new Map(), ids = new Map(), transfers = [];
    const key = (team,name) => team+"|"+clean(name);
    function register(k,id) {
      if (!id) return;
      if (!ids.has(k)) ids.set(k,new Set());
      ids.get(k).add(String(id));
    }
    for (const r of roster) {
      if (r.年度 && +r.年度!==year) continue;
      const team = shortTeam(r.球団名 || r.チーム), name = r.投手 || r.選手名;
      if (!name || !codes[team]) continue;
      const k = key(team,name);
      append(names,k,r);
      register(k,r.選手ID || r.ID);
      const trade = String(r.備考 || "").match(/(\d+)\/(\d+)\s*([^、\s]+?)へ移籍/);
      if (trade) transfers.push({from:k,to:key(shortTeam(trade[3]),name),team,
        day:dayOf(year,+trade[1],+trade[2]),stamp:trade[1]+"/"+trade[2]});
    }
    for (const g of records) {
      register(key(g.team,g.rosterName),g.player);
      register(key(g.team,g.pitcher),g.player);
    }
    const moves = new Map();
    for (const t of transfers) {
      const dest = names.get(t.to);
      if (dest?.length!==1 || names.get(t.from)?.length!==1 ||
          !String(dest[0].備考).includes(t.stamp+" "+t.team+"より移籍")) continue;
      const candidates = new Set([...(ids.get(t.from)||[]),...(ids.get(t.to)||[])]);
      if (candidates.size!==1) continue;
      const [id] = candidates;
      register(t.from,id);
      register(t.to,id);
      moves.set(id,t);
    }
    function resolve(team,raw,id) {
      if (id) return String(id);
      const name = clean(raw);
      if (!name) return null;
      let k = key(team,name);
      if (!names.has(k) && !ids.has(k) && /^[a-z]\./.test(name)) {
        const alias = key(team,name.slice(2));
        if (names.get(alias)?.length===1) k=alias;
      }
      const hits = ids.get(k);
      if (names.get(k)?.length>1 || hits?.size>1) return null;
      if (hits?.size===1) return [...hits][0];
      // A unique roster member who never started has no starter ID to link to.
      return names.has(k) ? k : null;
    }
    return {resolve,moves};
  }

  function interval(target, history, gaps, isStart, unavailable) {
    if (!target.player || unavailable) return {text:"履歴不足"};
    let previous = null;
    for (const e of history) {
      if (e.serial>target.serial || e.key===target.key) continue;
      if (e.serial===target.serial) {
        if (!e.order || !target.order || e.order===target.order) return {text:"要確認"};
        if (e.order>target.order) continue;
      }
      if (!previous || e.serial>previous.serial ||
          (e.serial===previous.serial && e.order>previous.order)) previous=e;
    }
    if (gaps.some(g=>g.key!==target.key && g.serial<=target.serial &&
        (!previous || g.serial>previous.serial || (g.serial===previous.serial && g.key!==previous.key))))
      return {text:"履歴不足"};
    if (!previous) return {text:isStart ? "今季初先発" : "今季初登板"};
    const n = target.serial-previous.serial-1;
    const text = n<0 ? "同日登板" : n>=10 ? "中10日以上" : "中"+n+"日";
    return {text, previous};
  }

  function build({year, records, daily, farm, roster, shortTeam, allFarm=false, missingMajor=false, missingFarm=false, forecasts=[], incomplete=[]}) {
    // Include pitchers used only in relief when resolving first-team names to NPB IDs.
    const reliefIds = allFarm ? farm.filter(r=>r.役割==="救援" && r.投手ID)
      .map(r=>({team:shortTeam(r.球団),rosterName:r.投手名,pitcher:r.投手名,player:r.投手ID})) : [];
    const {resolve,moves} = identities(year,roster,[...records,...forecasts,...reliefIds],shortTeam);
    const games = new Map(), byPlayer = new Map(), gaps = [], results = new Map();
    const stats = {matched:0, missing:0, unresolved:0, relief:0};
    for (const g of records) {
      const key=gameKey(g);
      if (games.has(key)) continue;
      const event={key,team:g.team,level:g.level,month:g.month,day:g.day,role:"先発",
        serial:dayOf(year,g.month,g.day),player:g.player || resolve(g.team,g.pitcher),order:g.order};
      games.set(key,{g,event,rows:new Map(),bad:false});
      if (event.player) append(byPlayer,event.player,event);
    }
    function collect(row, second) {
      if ((row.シーズン && +row.シーズン!==year) || (row.年度 && +row.年度!==year) ||
          (row.試合状態 && !/^(試合)?終了$/.test(row.試合状態) && !(second && row.試合状態==="コールド"))) return;
      if (second && row.軍!=="2軍") return;
      const level=second?"2軍":"1軍", team=shortTeam(row.球団);
      const id=second ? row.公式試合ID : row.試合ID;
      const entry=games.get(gameKey({id,team,level}));
      if (!entry) return; // No completed starter record, including no-games.
      const {g,event,rows}=entry;
      const date=String(row.試合日).replaceAll("/","-");
      if (date!==year+"-"+pad(g.month)+"-"+pad(g.day) ||
          (second ? row["ホーム／ビジター"] : row["ホーム/ビジター"])!==g.venue ||
          (!second && (!matchingGame(g,year) || shortTeam(row.対戦球団)!==g.opponent))) {
        entry.bad=true;
        return;
      }
      const role=second ? row.役割 : row.登板区分;
      const player=resolve(team,second ? row.投手名 : row.投手フルネーム,(second && row.historyId) || row.投手ID || row.選手ID);
      const ordered=!second || allFarm;
      const slot=!ordered ? player : +row.登板順;
      if (!player || (role!=="先発" && role!=="救援") ||
          (ordered && (!Number.isInteger(slot) || slot<1 || (slot===1)!==(role==="先発"))) ||
          (role==="先発" && player!==event.player)) {
        entry.bad=true;
        if (!player) stats.unresolved++;
        return;
      }
      const prior=rows.get(slot);
      if (prior && (prior.player!==player || prior.role!==role)) entry.bad=true;
      rows.set(slot,{...event,player,role,order:row.試合順 ? +row.試合順 : event.order});
    }
    daily.forEach(r=>collect(r,false));
    farm.forEach(r=>collect(r,true));
    for (const {event,rows,bad} of games.values()) {
      const list=[...rows.values()], major=event.level==="1軍";
      const complete=!bad && list.filter(r=>r.role==="先発").length===1 &&
        ((!major && !allFarm) || Math.max(...rows.keys())===rows.size) &&
        new Set(list.map(r=>r.player)).size===list.length;
      if (major) stats[complete?"matched":"missing"]++;
      if (!complete) {
        gaps.push(event);
        continue;
      }
      for (const e of list) {
        if (e.role==="先発") event.order=e.order;
        else {
          append(byPlayer,e.player,e);
          stats.relief++;
        }
      }
    }
    // Only actual appearances enter byPlayer. Forecasts are query dates, never evidence.
    for (const g of incomplete) gaps.push({...g,key:gameKey(g),serial:dayOf(year,g.month,g.day)});
    for (const g of forecasts) {
      const key=gameKey(g);
      if (!games.has(key)) games.set(key,{g,event:{...g,key,serial:dayOf(year,g.month,g.day)}});
    }
    // A starter may move clubs. A missing log matters only during that club's tenure.
    for (const {g,event} of games.values()) {
      const both=allFarm || g.team==="巨人";
      const farmOnly=g.team==="ハヤテ" || g.team==="オイシックス";
      const move=moves.get(event.player);
      const history=(byPlayer.get(event.player)||[]).filter(e=>both || e.level==="1軍");
      const missing=gaps.filter(e=> (both || e.level==="1軍") &&
        e.team===(move && e.serial<move.day ? move.team : g.team));
      const starts=history.filter(e=>e.level===g.level && e.role==="先発");
      const unknown=missing.filter(e=>!e.player && e.level===g.level);
      results.set(g,{
        last:interval(event,history,missing,false,(!farmOnly && missingMajor) || (both && missingFarm)),
        start:interval(event,starts,unknown,true,false)
      });
    }
    return {results,stats};
  }

  const api={build,interval,identities};
  if (typeof module==="object" && module.exports) module.exports=api;
  else root.PlayerLensHistory=api;
})(globalThis);
