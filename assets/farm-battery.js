// Farm data is separate from the three first-team tables. Never append the Giants-only archive.
(function(root) {
  'use strict';
  const divisions = {
    東地区:['日本ハム','楽天','ロッテ','ヤクルト','オイシックス'],
    中地区:['DeNA','巨人','西武','中日','ハヤテ'],
    西地区:['ソフトバンク','オリックス','阪神','広島']
  };
  const teams=Object.values(divisions).flat();
  const independent=t=>t==='オイシックス'||t==='ハヤテ';
  const codes=['f','e','m','s','a','db','g','l','d','v','h','b','t','c'];
  const code=t=>codes[teams.indexOf(t)];
  const key=r=>r.公式試合ID+'|'+r.球団;
  const nameKey=s=>String(s||'').normalize('NFKC').replace(/[\s・]/g,'').toLowerCase();
  function check(ok) { if(!ok) throw new Error('ファームの記録が不足または不整合'); }
  function identity(team,name,id) {
    check(name && (independent(team) ? id==='' : /^\d{8}$/.test(id)));
    return id || team+'|'+nameKey(name);
  }
  function starters(rows,year) {
    const sides=new Map(),list=[];
    check(rows.length && (year!==2026 || rows.length===1676));
    for(const r of rows) {
      const team=r.球団, opponent=r.相手球団, venue=r['ホーム／ビジター'], id=r.公式試合ID;
      const date=r.試合日, home=venue==='ホーム', pair=home?[team,opponent]:[opponent,team];
      check(+r.シーズン===year && r.軍==='2軍' && ['終了','コールド'].includes(r.試合状態) &&
        (home||venue==='ビジター') && code(team) && code(opponent) && team!==opponent &&
        date.startsWith(year+'-') && new Date(date).toISOString().slice(0,10)===date &&
        /^\d{4}\/\d{4}\/[a-z]+-[a-z]+-\d+$/.test(id) && id.startsWith(year+'/'+date.slice(5).replace('-','')+'/'+pair.map(code).join('-')+'-') &&
        !sides.has(key(r)) && r.球場 &&
        /^\d+$/.test(r.自チーム得点) && /^\d+$/.test(r.相手得点) &&
        r.チーム結果===(+r.自チーム得点>+r.相手得点?'勝':+r.自チーム得点<+r.相手得点?'敗':'分'));
      const player=identity(team,r.先発投手名,r.先発投手ID);
      identity(team,r.先発捕手名,r.先発捕手ID);
      sides.set(key(r),r);
      list.push({team,opponent,id,venue,level:'2軍',player,pitcher:r.先発投手名,rosterName:r.先発投手名,
        catcher:r.先発捕手名,month:+date.slice(5,7),day:+date.slice(8),stadium:r.球場.replace(/\s/g,'')});
    }
    for(const r of rows) {
      const b=sides.get(r.公式試合ID+'|'+r.相手球団);
      check(b && b.相手球団===r.球団 && b.試合状態===r.試合状態 && b.自チーム得点===r.相手得点);
    }
    return {sides,list,games:rows};
  }
  function appearances(rows,source,year) {
    check(rows.length && (year!==2026 || rows.length===7219));
    const slots=new Map();
    const logs=rows.map(r=>{
      const k=key(r), g=source.sides.get(k), n=+r.登板順;
      check(g && ['シーズン','試合日','相手球団','軍','試合状態','ホーム／ビジター'].every(f=>g[f]===r[f]) &&
        Number.isInteger(n) && n>0 && r.役割===(n===1?'先発':'救援') &&
        (n!==1 || (g.先発投手ID===r.投手ID && g.先発投手名===r.投手名)));
      const pid=identity(r.球団,r.投手名,r.投手ID);
      if(!slots.has(k)) slots.set(k,new Map());
      const seen=slots.get(k);
      check(!seen.has(n) && ![...seen.values()].includes(pid));
      seen.set(n,pid);
      // Internal key only. The two farm-only clubs have no NPB ID in the CSV.
      return {...r,historyId:pid};
    });
    check(slots.size===source.sides.size);
    for(const group of slots.values()) check(Math.max(...group.keys())===group.size);
    return logs;
  }
  async function load(year,withLog=true) {
    const read=async stem=>{
      const res=await fetch('./data/farm/farm_'+stem+'_'+year+'.csv',{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!res.ok) throw new Error('未取得');
      const body=await res.text();
      check(!/^\s*</.test(body));
      return root.PlayerLensData.parseCsv(body);
    };
    const [games,log]=await Promise.all([read('starter_games').catch(()=>[]),
      withLog?read('pitching_games').catch(()=>[]):[]]);
    let source;
    try {source=starters(games,year);}
    catch {return {failed:true,list:[],games:[],rows:[],missingLog:true};}
    try {source.rows=withLog?appearances(log,source,year):[];}
    catch {source.rows=[];source.missingLog=true;}
    return source;
  }
  function summarize(games) {
    const pitchers=new Map(),batteries=new Map();
    for(const g of games) {
      const p=g.球団+'|'+g.先発投手名, b=p+'|'+g.先発捕手名;
      for(const [map,k] of [[pitchers,p],[batteries,b]]) {
        if(!map.has(k)) map.set(k,{球団:g.球団,先発投手名:g.先発投手名,先発捕手名:map===batteries?g.先発捕手名:'',
          先発回数:0,チーム勝:0,チーム敗:0,チーム分:0,初回:g.試合日,最新登板日:g.試合日,partners:new Set()});
        const r=map.get(k);
        r.先発数=++r.先発回数;
        r['チーム'+g.チーム結果]++;
        r.partners.add(g.先発捕手名);
        if(g.試合日<r.初回) r.初回=g.試合日;
        if(g.試合日>r.最新登板日) r.最新登板日=g.試合日;
      }
    }
    return {pitchers:[...pitchers.values()],batteries:[...batteries.values()],games};
  }
  const api={teams,divisions,independent,starters,appearances,load,summarize,nameKey};
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.FarmBattery=api;
})(globalThis);
