// Forecast history is evidence for comparison only. It never adds a pitching appearance.
(function(root) {
  'use strict';
  const node=typeof module==='object' && module.exports;
  const S=node?require('./rotation-schedule'):root.PlayerLensSchedule;
  const H=node?require('./rotation-history'):root.PlayerLensHistory;
  const nameKey=n=>String(n||'').normalize('NFKC').replace(/[・\s]/g,'').toLowerCase();
  const validId=id=>/^\d{8}$/.test(id);
  const review=reason=>({status:'要確認',reason});
  const archive='保存済み予告';

  function snapshots(row,year) {
    if (year===2026 && row.確認状態===archive && row.軍==='1軍') {
      // The old sheet logged its last edit, not when the pitcher was announced.
      return row.予告先発 ? [{stamp:'',name:row.予告先発,id:row.投手ID,archived:true}] : [];
    }
    let versions=[];
    if (row.予告履歴) {
      try { versions=JSON.parse(row.予告履歴); } catch { return [{invalid:true}]; }
      if(!Array.isArray(versions)) return [{invalid:true}];
    } else if(!/試合中|終了/.test(row.試合状態)) {
      versions=[[row.取得日時,row.確認状態,row.投手ID,row.予告先発,row.出典URL,row.開始時刻]];
    }
    const out=[];
    for(const event of versions) {
      if(!Array.isArray(event)) continue;
      const [stamp,state,id,name,url,clock]=event;
      if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+09:00$/.test(stamp) || !Number.isFinite(Date.parse(stamp))) continue;
      const date=row.試合日.replaceAll('/','-');
      const age=(Date.parse(date)-Date.parse(stamp.slice(0,10)))/86400000;
      const start=clock || row.開始時刻;
      if(![0,1].includes(age) || (start && stamp.slice(0,16)>=date+'T'+start.padStart(5,'0'))) continue;
      if(state==='要確認') out.push({stamp,invalid:true});
      else if(state==='予告先発' && name && S.sourceOK(url,row.軍))
        out.push({stamp,name,id,url});
    }
    return out;
  }

  function compare({year,played,rows,roster,shortTeam}) {
    const {resolve}=H.identities(year,roster,played,shortTeam);
    const groups=new Map(), byGame=new Map();
    const card=(level,id)=>level+'|'+S.normalize(id);
    for(const g of played) {
      const k=card(g.level,g.id);
      if(!groups.has(k)) groups.set(k,{games:[],versions:new Map()});
      groups.get(k).games.push(g);
    }
    for(const row of rows) {
      if(+row.シーズン!==year || !row.公式試合ID || !row.試合日) continue;
      const group=groups.get(card(row.軍,row.公式試合ID));
      if(!group) continue;
      if(S.stopped(row.試合状態)) {group.stopped=true; continue;}
      const versions=snapshots(row,year);
      if(!versions.length) continue;
      const team=shortTeam(row.球団), home=shortTeam(row.ホーム球団), away=shortTeam(row.ビジター球団);
      const date=row.試合日.replaceAll('/','-');
      if(!S.validId(S.normalize(row.公式試合ID),date,home,away,row.軍) ||
         ![home,away].includes(team) || group.games.some(g=>
           S.dateOf(year,g)!==date || !['ホーム','ビジター'].includes(g.venue) ||
           (g.venue==='ホーム'?g.team:g.opponent)!==home ||
           (g.venue==='ホーム'?g.opponent:g.team)!==away)) {
        group.problem='試合日またはホーム・ビジターが一致しません';
        continue;
      }
      if(!group.versions.has(team)) group.versions.set(team,[]);
      group.versions.get(team).push(...versions);
    }
    for(const {games,versions,problem,stopped} of groups.values()) {
      if(stopped) continue;
      const picks=new Map();
      let issue=problem;
      for(const g of games) {
        const list=versions.get(g.team);
        if(!list?.length) continue;
        list.sort((a,b)=>(a.stamp||'').localeCompare(b.stamp||''));
        const latest=list.at(-1);
        if(latest.invalid || list.some(e=>e.stamp===latest.stamp &&
            (e.invalid || (e.id && latest.id ? e.id!==latest.id : nameKey(e.name)!==nameKey(latest.name))))) {
          issue='予告の所属または記録を確認中です';
          continue;
        }
        const id=latest.id || resolve(g.team,latest.name);
        const other=games.find(x=>x.team!==g.team);
        const opposite=other && (latest.id ? latest.id===other.player :
          !validId(id) && nameKey(latest.name)===nameKey(other.pitcher));
        const past=list.filter(e=>!e.invalid && e.stamp<latest.stamp);
        const revisions=[];
        for(const e of past) {
          const before=e.id || resolve(g.team,e.name);
          if(validId(before) && revisions.at(-1)?.id!==before) revisions.push({...e,id:before});
        }
        if(revisions.at(-1)?.id===id) revisions.pop();
        picks.set(g,{...latest,id,opposite,revisions});
      }
      if(games.length===2 && games.every(g=>picks.get(g)?.opposite))
        issue='両軍の予告が逆に記録されています';
      else if([...picks.values()].some(p=>p.opposite))
        issue='相手球団の先発が予告欄に記録されています';
      if(issue) {
        for(const g of games) if(versions.has(g.team) || problem) byGame.set(g,review(issue));
        continue;
      }
      for(const [g,pick] of picks) {
        const actual=g.player || resolve(g.team,g.rosterName);
        const byName=resolve(g.team,pick.name);
        if(!validId(pick.id) || !validId(actual) || (validId(byName) && byName!==pick.id)) {
          byGame.set(g,review('投手を一意に特定できません'));
          continue;
        }
        byGame.set(g,{...pick,status:actual===pick.id?'一致':'変更',actual:g.pitcher});
      }
    }
    return byGame;
  }
  if(node) module.exports={compare};
  else root.PlayerLensComparison={compare};
})(globalThis);
