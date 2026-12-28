(function () {
  "use strict";
  const D = window.PlayerLensData;
  const labels = { attempts: "企図", success: "成功", failure: "失敗", rate: "成功率" };
  const defaultMinimum = metric => metric === "rate" ? 10 : 1;

  function record(success, failure) {
    const attempts = success + failure;
    return { attempts, success, failure, rate: attempts ? success / attempts : null };
  }

  function total(rows) {
    let success = 0, failure = 0;
    for (const row of rows) {
      success += row.success;
      failure += row.failure;
    }
    return record(success, failure);
  }

  async function load(year) {
    const season = window.PlayerLensSeason;
    const path = `./data/${year}_steal.csv`;
    let rows;
    if (season) {
      rows = await season.read(path, D.parseCsv);
    } else {
      if (Number(year) !== 2026) throw new Error("年度設定を読み込めませんでした。");
      const response = await fetch(path, { cache: "no-store" });
      if (!response.ok) throw new Error("盗塁成績を読み込めませんでした。");
      rows = D.parseCsv(await response.text());
    }
    if (!rows.length && Number(year) === 2027) return [];
    const seen = new Set();
    if (!rows.length) throw new Error("盗塁成績がありません。");
    return rows.map(row => {
      const team = D.shortTeam(row.球団名);
      const player = { チーム: team, 選手名: row.選手名?.trim(), league: D.leagueOfTeam(team) };
      const key = D.playerKey(player);
      const counts = [row.盗塁成功, row.盗塁失敗, row.盗塁回数];
      const stats = record(Number(row.盗塁成功), Number(row.盗塁失敗));
      if (!player.league || !player.選手名 || seen.has(key) ||
          !counts.every(value => /^\d+$/.test(value)) || stats.attempts !== Number(row.盗塁回数)) {
        throw new Error("盗塁成績の形式に誤りがあります。");
      }
      seen.add(key);
      return { ...player, ...stats };
    });
  }

  function rank(rows, metric, minimum) {
    const sorted = rows.filter(row => row.attempts >= minimum)
      .sort((a, b) => b[metric] - a[metric] || b.attempts - a.attempts || b.success - a.success);
    let position = 0;
    return sorted.map((row, index) => {
      if (!index || row[metric] !== sorted[index - 1][metric]) position = index + 1;
      return { ...row, position };
    });
  }

  function format(row, metric) {
    if (metric === "rate") return row.rate === null ? "—" : D.formatValue(row.rate, "盗塁成功率");
    return row[metric].toLocaleString("ja-JP");
  }

  window.PlayerLensSteals = { labels, defaultMinimum, load, total, rank, format };
})();
