(async function () {
  "use strict";
  const D = window.PlayerLensData, season = window.PlayerLensSeason, rotation = window.PlayerLensRotation;
  const year = season.year, F = window.FarmBattery;
  const majorTeams = Object.keys(D.TEAM_TO_FULL);
  const teams = [...majorTeams,...F.teams.filter(F.independent)];
  const params = new URLSearchParams(location.search);
  const $ = id => document.getElementById(id);
  const club = $("club"), month = $("month"), info = $("info"), weeks = $("weeks");
  const abbrev = {巨人:"巨", 阪神:"神", DeNA:"De", 広島:"広", ヤクルト:"ヤ", 中日:"中",
    オリックス:"オ", ソフトバンク:"ソ", ロッテ:"ロ", 楽天:"楽", 西武:"西", 日本ハム:"日", オイシックス:"新", ハヤテ:"静"};
  function element(tag, css, text) {
    const node = document.createElement(tag);
    if (css) node.className = css;
    if (text != null) node.textContent = text;
    return node;
  }
  teams.forEach(t => club.add(new Option(t,t)));
  const team = D.shortTeam(params.get("team"));
  club.value = teams.includes(team) ? team : "巨人";
  for (let m = 1; m <= 12; m++) month.add(new Option(m+"月",m));
  const focusPitcher = $("focus-pitcher");
  const controls = [club, month, focusPitcher, $("prev"), $("next")];
  controls.forEach(c => c.disabled = true);

  async function load(file, normalize) {
    try {
      const rows = await season.read("./data/"+file+".csv", D.parseCsv);
      const list = normalize(rows, year, majorTeams, D.shortTeam);
      if (year === 2026 && list.length !== (1716))
        throw new Error("2026年の先発記録が不足しています");
      return {list,rows};
    } catch {
      return {list:[],rows:[],failed:true};
    }
  }
  const readHistory = file => season.read("./data/"+file+".csv",D.parseCsv).catch(()=>[]);
  const planned = year===2027;
  let failed=false;
  const fixtureFile = file => planned ? season.read("./data/"+file+".csv",D.parseCsv).catch(()=>{
    failed=true; return [];
  }) : [];
  const [major, farm, daily, roster, seed, updates, archive] = await Promise.all([
    load("starter_game_results",rotation.games),
    F.load(year),
    readHistory("pitcher_daily_results"), readHistory("current_player_master"),
    fixtureFile("rotation_schedule"),fixtureFile("rotation_updates"),
    planned ? [] : readHistory("rotation_forecasts")
  ]);
  const {calendar:records,played,known,forecasts,incomplete}=window.PlayerLensSchedule.build({
    year,seed,updates,actual:[...major.list,...farm.list],shortTeam:D.shortTeam,failed
  });
  const comparisons=window.PlayerLensComparison.compare({
    year,played,rows:planned?updates:archive,roster,shortTeam:D.shortTeam
  });
  const {results} = window.PlayerLensHistory.build({
    records:played, forecasts, incomplete, year, daily, roster, farm:farm.rows, shortTeam:D.shortTeam,
    missingMajor:!major.list.length || !daily.length || !roster.length,
    allFarm:true, missingFarm:farm.failed || farm.missingLog
  });
  month.value = rotation.initialMonth(year, params.get("month"), played.filter(g => g.team === club.value));
  if (planned) {
    $("dash-key").textContent="― 試合なし　？ 日程未取得";
    $("rot-note").textContent="公式戦の日程です。球場・開始時刻が未発表の場合は未定と表示します。予告先発の間隔は予定日に登板した場合の日数です。予告のみの試合は登板履歴に含みません。";
  }
  controls.forEach(c => c.disabled = false);

  function syncFilters() {
    const url = new URL(location.href);
    url.searchParams.set("team", club.value);
    url.searchParams.set("month", month.value);
    if (location.protocol !== "file:") history.replaceState(null, "", url);
    document.querySelectorAll(".season-strip a[data-season]").forEach(link => {
      const target = new URL(link.href);
      target.searchParams.set("team", club.value);
      target.searchParams.set("month", month.value);
      link.href = target.href;
    });
    $("prev").disabled = +month.value === 1;
    $("next").disabled = +month.value === 12;
  }

  function setPitchers() {
    const options = new Map();
    for (const g of records) if (g.team===club.value && g.player) options.set(g.player,g.rosterName);
    focusPitcher.replaceChildren(new Option("全投手",""));
    for (const [id,name] of [...options].sort((a,b)=>a[1].localeCompare(b[1],"ja")))
      focusPitcher.add(new Option(name,id));
  }
  function highlight(active) {
    for (const btn of weeks.querySelectorAll("button")) {
      const match=Boolean(focusPitcher.value && focusPitcher.value===btn.dataset.player);
      btn.classList.toggle("same",match);
      btn.setAttribute("aria-pressed",String(btn===active));
    }
  }
  function hint() {
    highlight(null);
    const n=weeks.querySelectorAll(".same:not(.announced)").length;
    const next=weeks.querySelectorAll(".same.announced").length;
    const message=focusPitcher.value
      ? focusPitcher.selectedOptions[0].text+"　"+month.value+"月の先発 "+n+"試合"+(next?"・予告 "+next+"試合":"")
      : planned ? "試合を選ぶと、球場や開始時刻、発表済みの予告先発を確認できます。" : "先発投手を選ぶと、前回の登板日と同じ軍での先発日を確認できます。";
    info.replaceChildren(element("span", "", message));
    info.className = "";
  }
  function detail(label,result,game) {
    const line=element("div","rest-line");
    const prev=result.previous;
    const team=prev && prev.team!==game.team ? prev.team+" " : "";
    const desc=prev ? prev.month+"/"+prev.day+"　"+team+prev.level+"・"+prev.role : "";
    line.append(element("span","",label),element("b","",result.text),element("span","",desc));
    return line;
  }
  function scheduleInfo(g,label) {
    const title=element("div","rest-heading");
    const state=g.state==="予定"?"試合予定":g.state;
    title.append(element("strong","",label+"　"+state), element("span","",
      "対 "+g.opponent+"（"+g.venue+"）　"+(g.stadium||"球場未定")+
      (window.PlayerLensSchedule.stopped(g.state)?"":"　"+(g.time||"時刻未定"))));
    if (g.scheduleSource) {
      const a=element("a","","NPB日程 ↗");
      a.href=g.scheduleSource;
      a.target="_blank"; a.rel="noopener";
      title.append(a);
    }
    info.className="chosen";
    info.replaceChildren(title);
  }
  function comparisonInfo(g) {
    const check=comparisons.get(g);
    const line=element("div","forecast-result");
    if(!check) {
      line.append(element("span","","予告未取得のため照合なし"));
      return line;
    }
    const tag=element("b","comparison-tag",check.status);
    tag.dataset.status=check.status;
    line.append(tag);
    if(check.reason) {
      line.append(element("span","",check.reason));
      return line;
    }
    const phrase=check.status==="変更"
      ? "予告 "+check.name+" → 先発 "+g.pitcher
      : "予告 "+check.name+"（先発と一致）";
    line.append(element("span","",phrase));
    if(check.revisions.length)
      line.append(element("span","correction","予告訂正　"+[...check.revisions.map(e=>e.name),check.name].join(" → ")));
    if(check.stamp) {
      const a=element("a","",g.level==="1軍"?"NPB公式 ↗":"巨人公式 ↗");
      a.href=check.url; a.target="_blank"; a.rel="noopener";
      line.append(a,element("span","",check.stamp.slice(0,16).replace("T"," ")+" JST 取得"));
    } else if(check.archived) line.append(element("small","","保存済みの予告と照合"));
    return line;
  }
  function selectGame(button, game, label) {
    const clear=button.getAttribute("aria-pressed")==="true";
    focusPitcher.value=clear ? "" : game.player;
    if (clear) return hint();
    highlight(button);
    if(!game.pitcher) return scheduleInfo(game,label);
    const hasPage=game.state!=="予告先発" || roster.some(r=>D.shortTeam(r.球団名||r.チーム)===game.team &&
      (r.投手||r.選手名)===game.rosterName && r.ポジション==="投手");
    const link = element(hasPage?"a":"strong", "", game.pitcher+(hasPage?" ↗":""));
    if(hasPage) link.href = D.playerUrl({"チーム":game.team, "選手名":game.rosterName}, "pitcher");
    if(hasPage) link.setAttribute("aria-label", game.pitcher + "の選手ページ");
    info.className = "chosen";
    const rest=results.get(game);
    const heading=element("div","rest-heading");
    heading.append(element("strong","",label), link, element("span","",
      "対 " + game.opponent + "・" + (game.stadium || "球場未定") + "（" + (game.venue || "区分未取得") + "）"));
    if (game.catcher) {
      const catcher=element("a","","捕手 "+game.catcher+" ↗");
      catcher.href=D.playerUrl({"チーム":game.team,"選手名":game.catcher},"batter");
      heading.append(catcher);
    }
    info.replaceChildren(heading,detail("前回登板",rest.last,game),
      detail("前回"+game.level+"先発",rest.start,game));
    if(!game.state && (game.level==="1軍" || comparisons.has(game))) info.append(comparisonInfo(game));
    if(game.state==="予告先発") {
      heading.prepend(element("b","forecast-tag","予告先発"));
      heading.append(element("span","",game.time||"時刻未定"));
      const source=element("a","",game.level==="1軍"?"NPB公式 ↗":"巨人公式 ↗");
      source.href=game.source; source.target="_blank"; source.rel="noopener";
      const note=element("div","forecast-source");
      note.append(element("span","","登板予定日で計算　"),source,
        document.createTextNode("　更新 "+game.stamp.slice(0,16).replace("T"," ")+" JST"));
      info.append(note);
    }
  }

  function gameButton(g, weekday, names) {
    const label = g.level + " " + g.month + "/" + g.day + "（" + "月火水木金土日"[weekday] + "）";
    const btn = element("button","rot-game");
    btn.type = "button";
    btn.dataset.player = g.player;
    btn.dataset.game = g.id;
    btn.dataset.level = g.level;
    btn.setAttribute("aria-pressed","false");
    if(g.state) {
      btn.classList.add("scheduled");
      const cancelled=window.PlayerLensSchedule.stopped(g.state);
      const home=g.venue==="ホーム", opponent=abbrev[g.opponent]||g.opponent;
      const matchup=element("span","rot-match");
      matchup.append(element("b",home?"home":"away",home?"H":"V"),
        element("span","wide",g.opponent),element("span","narrow",opponent));
      const time=g.time||"時刻未定";
      btn.append(matchup);
      if(g.state!=="予定") btn.append(element("span",cancelled?"stop-tag":"forecast-tag",g.state));
      if(!cancelled) btn.append(element("span","rot-time",time));
      btn.append(element("span","wide rot-stadium",g.stadium||"球場未定"));
      if(!g.pitcher) {
        btn.setAttribute("aria-label",[label,g.state,"対",g.opponent,g.venue,g.stadium||"球場未定",cancelled?"":time].join(" "));
        btn.addEventListener("click",()=>selectGame(btn,g,label));
        return btn;
      }
      btn.classList.add("announced");
    }
    const rest=results.get(g);
    const interval=element("span","rot-interval",rest.last.text);
    if (rest.last.text==="中10日以上") interval.replaceChildren("中10日",element("span","rest-plus","以上"));
    if (rest.last.text==="履歴不足") interval.classList.add("unknown");
    btn.setAttribute("aria-label",[label,g.pitcher,"前回登板",rest.last.text,"前回"+g.level+"先発",
      rest.start.text,"対",g.opponent,g.venue,g.stadium].join(" "));
    const [family, given] = g.pitcher.split(/\s+/);
    const short = family + (names.get(family).size > 1 && given ? given[0] : "");
    const title = element("strong","rot-pitcher");
    title.append(element("span","wide",g.pitcher),element("span","narrow",short));
    const matchup = element("span","rot-match");
    const home = g.venue === "ホーム", away = g.venue === "ビジター";
    matchup.append(element("b",home ? "home" : "away",home ? "H" : away ? "V" : "?"),
      element("span","wide",g.opponent),element("span","narrow",abbrev[g.opponent] || "?"));
    if(g.state) {
      btn.append(title,interval);
      btn.setAttribute("aria-label",label+" 予告先発 "+g.pitcher+" 対 "+g.opponent+" "+g.venue+" "+
        (g.stadium||"球場未定")+" "+(g.time||"時刻未定")+" 登板予定日なら "+rest.last.text);
    } else btn.append(title, interval, matchup, element("span","wide rot-stadium",g.stadium));
    const check=comparisons.get(g);
    if(check) {
      const summary=check.reason || (check.status==="変更" ? "予告 "+check.name+" から変更" : "予告と一致");
      btn.setAttribute("aria-label",btn.getAttribute("aria-label")+" "+summary);
      if(check.status!=="一致" || check.revisions?.length) {
        const label=check.status==="一致"?"予告訂正":check.status;
        const tag=element("span","comparison-tag",label);
        tag.dataset.status=label;
        btn.append(tag);
      }
    }
    btn.addEventListener("click", () => selectGame(btn,g,label));
    return btn;
  }

  function render() {
    syncFilters();
    const all = records.filter(g => g.team === club.value);
    const games = all.filter(g => g.month === +month.value);
    const label = year + "年" + month.value + "月 " + club.value;
    document.title = label + "の先発ローテーション | Player Lens";
    const farmOnly = F.independent(club.value);
    const levels = farmOnly ? ["2軍"] : ["1軍","2軍"];
    const paired = !farmOnly && levels.every(l=>all.some(g=>g.level===l));
    const grid = weeks.parentElement;
    grid.setAttribute("aria-label", label + " 先発カレンダー");
    grid.classList.toggle("paired",paired);
    $("level").hidden = !paired;
    weeks.replaceChildren();
    $("calendar").hidden = !all.length;
    $("count").replaceChildren();
    $("history-tools").hidden = !all.some(g=>g.pitcher);
    $("scope").textContent = "登板間隔　"+(farmOnly?"2軍のみ":"1・2軍通算")+"（救援含む）";
    const notices = [];
    let retryNeeded = failed;
    if(!planned && !farmOnly && !archive.length) {
      notices.push("保存済みの予告を読み込めませんでした");
      retryNeeded=true;
    }
    if(planned && !farmOnly && +month.value<=3) notices.push("1軍は3月26日開幕");
    if(planned && !farmOnly && !seed.length) notices.push("1軍の日程未取得");
    if(planned && failed) notices.push("日程または予告の更新情報を取得できませんでした");
    for (const level of levels) {
      const total = all.filter(g=>g.level===level).length;
      if (!total) {
        if (planned) {
          if(level==="2軍") notices.push("2軍は日程未取得");
          continue;
        }
        const failed = (level === "1軍" ? major : farm).failed;
        notices.push(level + (failed ? "の実績は未取得です（読み込み失敗）" : "の実績は未取得です"));
        retryNeeded ||= failed;
        continue;
      }
      const counted=g=>g.level===level && !window.PlayerLensSchedule.stopped(g.state);
      const n = games.filter(counted).length;
      const line = element("span", "total", level+"　月間 "+n+"試合 / "+(planned?"日程掲載 ":"年間 ")+all.filter(counted).length+"試合");
      $("count").append(line);
    }
    if (!farmOnly && major.list.length && (!daily.length || !roster.length)) {
      notices.push("一部の登板履歴を取得できませんでした");
      retryNeeded=true;
    }
    if (farm.missingLog && farm.list.length) {
      notices.push("2軍の全登板は未取得です。前回登板からの間隔は履歴不足です。");
      retryNeeded=true;
    }
    const coverage = $("coverage");
    coverage.textContent = notices.join("　");
    const monthSource = games.find(g=>g.scheduleSource?.includes("/games/"+year+"/schedule_"));
    if(monthSource) {
      const src=element("a","","NPB公式日程 ↗");
      src.href=monthSource.scheduleSource; src.target="_blank"; src.rel="noopener";
      coverage.append(src);
    }
    if (retryNeeded) {
      const retry = element("button","","再読み込み");
      retry.onclick = () => location.reload();
      coverage.append(retry);
    }
    info.className = "";
    if (!all.length) {
      info.className = "empty";
      info.textContent = year+"年の"+club.value+(planned?"の日程未取得":"の先発実績は表示できません。");
      return;
    }

    const names = new Map();
    for (const g of all) {
      if(!g.pitcher) continue;
      const family = g.pitcher.split(/\s+/)[0];
      if (!names.has(family)) names.set(family,new Set());
      names.get(family).add(g.pitcher);
    }
    for (const week of rotation.weeks(year,+month.value,games)) {
      if(planned && +month.value===3 && !paired && all.some(g=>g.level==="1軍") && week.every(entry=>!entry || (entry.day<26 && !entry.games.length))) continue;
      // Separate table rows keep both levels aligned even for long names and doubleheaders.
      for (const level of levels) {
        if (!all.some(g=>g.level===level)) continue;
        const tr = weeks.insertRow();
        tr.className = level === "1軍" ? "major" : "farm";
        if (paired) {
          const heading = element("th","tier",level);
          heading.scope = "row";
          tr.append(heading);
        }
        week.forEach((entry, weekday) => {
          const cell = tr.insertCell();
          if (!entry) { cell.className = "outside"; return; }
          cell.dataset.day = entry.day;
          cell.setAttribute("aria-label",entry.day+"日 "+level);
          if (!paired || level==="1軍") cell.append(element("span","rot-day",entry.day));
          const onDate = entry.games.filter(g=>g.level===level);
          if (!onDate.length) {
            if(planned && level==="1軍" && (+month.value<3 || (+month.value===3 && entry.day<26))) {
              cell.classList.add("preseason");
              cell.setAttribute("aria-label",entry.day+"日 開幕前");
              return;
            }
            const hasDay=known(level,+month.value,entry.day);
            const dash=element("span","rot-dash",planned && !hasDay?"？":"―");
            dash.title=planned?(hasDay?"試合なし":"日程未取得"):"先発実績なし";
            dash.setAttribute("aria-label",dash.title);
            cell.append(dash);
          }
          for (const game of onDate) cell.append(gameButton(game, weekday, names));
        });
      }
    }
    if (planned && +month.value<3 && !games.length) info.textContent="1軍公式戦の開幕前です。";
    else if (games.length || planned) hint();
    else info.textContent = label + "の先発実績は登録されていません。";
  }
  setPitchers();
  focusPitcher.onchange = hint;
  club.onchange = () => { setPitchers(); render(); };
  month.onchange = render;
  $("prev").onclick = () => { month.value = +month.value - 1; render(); };
  $("next").onclick = () => { month.value = +month.value + 1; render(); };
  render();
})();
