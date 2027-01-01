// Normalize played games only. Calendar dates are Japanese game dates, never browser-local instants.
(function (root) {
  "use strict";
  function games(rows, year, teams, shortTeam) {
    const unique = new Map();
    for (const row of rows) {
      const date = String(row["試合日"] || "").trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (!date || +date[1] !== year || String(row["シーズン"]).trim() !== String(year)) continue;
      const month = +date[2], day = +date[3];
      if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) continue;
      const team = shortTeam(row["球団"]), opponent = shortTeam(row["相手球団"]);
      const id = String(row["公式試合ID"] || "").trim();
      const pitcher = String(row["先発投手名"] || "").trim();
      if (!id || !pitcher || !teams.includes(team) || !/^(試合)?終了$/.test(String(row["試合状態"]).trim())) continue;
      const player = String(row["先発投手ID"] || "").trim();
      // 20260720-e-l-16: the roster and pitching log include the initial omitted in the starter CSV.
      const rosterName = year === 2026 && team === "西武" && player === "73975150" && pitcher === "ラミレス"
        ? "Ｅ．ラミレス" : pitcher;
      // A second game on the same date has its own official ID.
      unique.set(team + "/" + id, {
        id, team, month, day, pitcher, level: "1軍",
        player, rosterName,
        opponent: teams.includes(opponent) && opponent !== team ? opponent : "相手未取得",
        stadium: String(row["球場"] || "").replace(/\s+/g, "") || "球場未取得",
        venue: String(row["ホーム／ビジター"] || "").trim()
      });
    }
    return [...unique.values()].sort((a,b) => a.month - b.month || a.day - b.day || a.id.localeCompare(b.id));
  }

  // Use only the Giants side. Farm-only opponents do not become selectable clubs.
  function farmGames(rows, year, teams, shortTeam) {
    const aliases = new Map([["オイシックス新潟アルビレックスBC","オイシックス"],
      ["ハヤテベンチャーズ静岡","ハヤテ"]]);
    const starters = new Map();
    for (const row of rows) {
      if (row.軍 !== "2軍" || row.役割 !== "先発" || shortTeam(row.球団) !== "巨人" ||
          row.試合状態 !== "終了" || +row.シーズン !== year) continue;
      const id = row.公式試合ID;
      const date = String(row.試合日).replaceAll("-", "");
      if (!/^\d{8}$/.test(date) || !id?.startsWith(year+"/"+date.slice(4)+"/") ||
          !/^(?:g-[a-z]+|[a-z]+-g)-\d+$/.test(id.split("/")[2]) || !/^\d{8}$/.test(row.投手ID)) continue;
      const previous = starters.get(id);
      if (previous && (previous.投手ID !== row.投手ID || previous.投手名 !== row.投手名))
        throw new Error("2軍先発の重複：" + id);
      starters.set(id, {...row, 先発投手ID:row.投手ID, 先発投手名:row.投手名});
    }
    const clubs = [...teams, ...aliases.values()];
    return games(starters.values(),year,clubs,t=>aliases.get(t) || shortTeam(t))
      .map(g=>({...g,level:"2軍"}));
  }

  function weeks(year, month, games) {
    const offset = (new Date(Date.UTC(year, month-1, 1)).getUTCDay() + 6) % 7;
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days = Array.from({length: last}, (_,i) => ({day: i+1, games: []}));
    for (const game of games) days[game.day-1].games.push(game);
    return Array.from({length: Math.ceil((offset + last) / 7)}, (_,w) =>
      Array.from({length: 7}, (_,d) => days[w*7+d-offset] || null));
  }

  function initialMonth(year, requested, records, now = Date.now()) {
    if (/^(0?[1-9]|1[0-2])$/.test(requested)) return Number(requested);
    const jst = new Date(now + 9*3600000);
    const current = jst.getUTCMonth()+1;
    if (year === jst.getUTCFullYear() && current >= 3 && current <= 10) return current;
    if (!records.length) return 3;
    // Outside the season, start on the last full month, before the final partial month.
    const last = records.reduce((latest,g) => Math.max(latest,g.month), 0);
    return records.some(g => g.month === last-1) ? last-1 : last;
  }

  const api = {games, farmGames, weeks, initialMonth};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PlayerLensRotation = api;
})(globalThis);
