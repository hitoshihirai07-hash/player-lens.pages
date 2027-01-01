// The published fixture list has no official game IDs until the score pages exist.
// Join by date + level + both teams only when unambiguous. Never invent an official ID.
(function(root) {
  "use strict";
  const pad=n=>String(n).padStart(2,"0");
  const dateOf=(year,g)=>year+"-"+pad(g.month)+"-"+pad(g.day);
  const fixture=g=>[g.level,g.month,g.day,g.venue==="ホーム"?g.team:g.opponent,
    g.venue==="ホーム"?g.opponent:g.team].join("|");
  const key=g=>[fixture(g),g.team].join("|");
  const stopped=s=>/中止|延期|ノーゲーム/.test(s);
  const normalize=s=>String(s||"").toLowerCase().replaceAll("_","-");
  const sourceOK=(url,level)=>level==="1軍" ? /^https:\/\/npb\.jp\/announcement\/starter\/(?:index\.html)?$/.test(url) :
    /^https:\/\/(?:www\.)?giants\.jp\//.test(url);
  const codes={巨人:"g",阪神:"t",DeNA:"db",広島:"c",ヤクルト:"s",中日:"d",
    オリックス:"b",ソフトバンク:"h",ロッテ:"m",楽天:"e",西武:"l",日本ハム:"f"};
  function validId(id,date,home,away,level) {
    if(level==="2軍") return id.startsWith(date.replace(/-/,"/").replace("-","")+"/") &&
      /\/(?:g-[a-z]+|[a-z]+-g)-\d+$/.test(id);
    return id.startsWith(date.replaceAll("-","")+"-"+codes[home]+"-"+codes[away]+"-") &&
      /^\d{8}-[a-z]+-[a-z]+-\d+$/.test(id);
  }
  function parseDate(value,year) {
    const date=String(value).replaceAll("/","-");
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || +date.slice(0,4)!==year) return null;
    const month=+date.slice(5,7),day=+date.slice(8);
    if(!month || month>12 || !day || day>new Date(Date.UTC(year,month,0)).getUTCDate()) return null;
    return {date,month,day};
  }
  function build({year,seed,updates,actual,shortTeam,now=Date.now(),failed=false}) {
    const base=new Map(), coverage=new Map(), latest=new Map(), cancelled=new Set();
    const today=new Date(now+9*3600000).toISOString().slice(0,10);
    const tomorrow=new Date(now+33*3600000).toISOString().slice(0,10);
    const parts=r=>{
      const d=parseDate(r.試合日,year),level=r.軍;
      if(!d || +r.シーズン!==year || !["1軍","2軍"].includes(level)) return null;
      const home=shortTeam(r.ホーム球団),away=shortTeam(r.ビジター球団);
      return {...d,level,home,away};
    };
    function sides(p,r) {
      const {level,month,day,home,away}=p;
      if (!home || !away || home===away || (level==="1軍" && (!codes[home] || !codes[away]))) return [];
      return [home,away].filter(team=>level==="1軍" || team==="巨人").map(team=>({
        level,month,day,team,opponent:team===home?away:home,venue:team===home?"ホーム":"ビジター",
        stadium:String(r.球場||"").replace(/\s/g,""),time:/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(r.開始時刻)?r.開始時刻:"",
        scheduleSource:/^https:\/\/npb\.jp\//.test(r.情報元URL)?r.情報元URL:"",
        id:"",state:"予定",pitcher:"",player:""
      }));
    }
    for(const r of seed) {
      const p=parts(r);
      if(!p) continue;
      const dayKey=p.level+"|"+p.date;
      if(!coverage.has(dayKey)) coverage.set(dayKey,{expected:+r.当日試合数,seen:new Set()});
      const group=coverage.get(dayKey);
      if(group.expected!==+r.当日試合数) group.expected=-1;
      if(!p.home && !p.away && r.当日試合数==="0") continue;
      for(const g of sides(p,r)) {
        group.seen.add(fixture(g));
        base.set(key(g),g);
      }
    }
    const known=(level,m,d)=>{
      const group=coverage.get(level+"|"+dateOf(year,{month:m,day:d}));
      return !!group && group.seen.size===group.expected;
    };
    for(const r of updates) {
      const p=parts(r);
      if(!p) continue;
      const id=normalize(r.公式試合ID),stamp=r.取得日時;
      if(!validId(id,p.date,p.home,p.away,p.level) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+09:00$/.test(stamp)
        || !Number.isFinite(Date.parse(stamp)) || stamp.slice(0,10)>p.date && r.確認状態==="予告先発" && !stopped(r.試合状態) && !/終了/.test(r.試合状態)) continue;
      const side=sides(p,r).find(g=>g.team===shortTeam(r.球団));
      if(!side) continue;
      const k=side.level+"|"+id+"|"+side.team;
      if(latest.has(k) && latest.get(k).stamp>=stamp) continue;
      const state=String(r.試合状態||"");
      const g={...side,id,stamp,state:"予定"};
      if(stopped(state)) g.state=state.includes("ノーゲーム")?"ノーゲーム":state.includes("延期")?"延期":"中止";
      else if(/終了/.test(state)) g.state="実績未取得";
      else if(state==="試合中") g.state="試合中";
      else if(r.確認状態==="要確認") g.state="要確認";
      else if(r.確認状態==="予告未取得") g.state="予告未取得";
      else if(r.確認状態==="予告先発") {
        const day=stamp.slice(0,10);
        const age=(Date.parse(p.date)-Date.parse(day))/86400000;
        if(sourceOK(r.出典URL,p.level) && r.予告先発?.trim() && /^\d{8}$/.test(r.投手ID) && age>=0 && age<=1) {
          Object.assign(g,{state:"予告先発",player:r.投手ID,pitcher:r.予告先発.trim(),
            rosterName:r.予告先発.trim(),source:r.出典URL});
        } else g.state="予告未取得";
      }
      latest.set(k,g);
    }
    const overlay=new Map();
    for(const g of latest.values()){
      if(stopped(g.state)) cancelled.add(g.level+"|"+g.id);
      const k=key(g), old=base.get(k);
      if(old) {
        for(const field of ["stadium","time","scheduleSource"]) g[field] ||= old[field];
        base.delete(k);
      }
      if(!overlay.has(k)) overlay.set(k,[]);
      overlay.get(k).push(g);
    }
    // A cancellation is game-wide, even when only one side was received.
    for(const g of [...latest.values()]) if(stopped(g.state) && g.level==="1軍"){
      const rival={...g,team:g.opponent,opponent:g.team,venue:g.venue==="ホーム"?"ビジター":"ホーム"};
      const k=key(rival),list=overlay.get(k)||[];
      base.delete(k);
      const idx=list.findIndex(x=>x.id===g.id);
      if(idx<0) list.push(rival);
      else list[idx]=rival;
      overlay.set(k,list);
    }
    const played=actual.filter(g=>!cancelled.has(g.level+"|"+normalize(g.id)));
    for(const g of played) {
      const k=key(g);
      base.delete(k);
      if(overlay.has(k)) overlay.set(k,overlay.get(k).filter(o=>o.id!==normalize(g.id)));
    }
    const future=[...base.values(),...[...overlay.values()].flat()];
    for(const g of future) {
      const date=dateOf(year,g);
      if(stopped(g.state) || ["試合中","実績未取得"].includes(g.state)) continue;
      if(date<today || (failed && (date===today || date===tomorrow))) {
        g.state=date<today?"実績未取得":"予告未取得";
        g.pitcher=g.player="";
      }
    }
    const calendar=[...played,...future].sort((a,b)=>a.month-b.month||a.day-b.day||a.id.localeCompare(b.id));
    return {calendar,played,known,forecasts:future.filter(g=>g.state==="予告先発"),
      incomplete:future.filter(g=>g.state==="実績未取得")};
  }
  const api={build,stopped,sourceOK,validId,normalize,dateOf};
  if(typeof module==="object" && module.exports) module.exports=api;
  else root.PlayerLensSchedule=api;
})(globalThis);
