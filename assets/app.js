const season = window.PlayerLensSeason;
const DATA_FILES = {
  batters: "./data/2026stats_batter.csv",
  pitchers: "./data/2026stats_pitcher.csv",
  master: "./data/current_player_master.csv",
  batterSplits: "./data/2026_batter_left_and_right_stats.csv",
  pitcherSplits: "./data/2026_pitcher_left_and_right_stats.csv",
  recentBatters: "./data/recent_batter_6days.csv",
  recentSteals: "./data/recent_steal_6days.csv",
  recentPitchers: "./data/recent_pitcher_6days.csv",
};

const CORE_TIMEOUT_MS = 10000;
const OPTIONAL_TIMEOUT_MS = 7000;

const TEAM_TO_FULL = {
  "巨人": "読売ジャイアンツ",
  "阪神": "阪神タイガース",
  "DeNA": "横浜DeNAベイスターズ",
  "広島": "広島東洋カープ",
  "ヤクルト": "東京ヤクルトスワローズ",
  "中日": "中日ドラゴンズ",
  "オリックス": "オリックス・バファローズ",
  "ソフトバンク": "福岡ソフトバンクホークス",
  "ロッテ": "千葉ロッテマリーンズ",
  "楽天": "東北楽天ゴールデンイーグルス",
  "西武": "埼玉西武ライオンズ",
  "日本ハム": "北海道日本ハムファイターズ",
};

const FULL_TO_TEAM = Object.fromEntries(Object.entries(TEAM_TO_FULL).map(([short, full]) => [full, short]));
const CENTRAL_TEAMS = ["巨人", "阪神", "DeNA", "広島", "ヤクルト", "中日"];
const PACIFIC_TEAMS = ["オリックス", "ソフトバンク", "ロッテ", "楽天", "西武", "日本ハム"];
const TEAM_SLUGS = {
  "巨人": "giants",
  "阪神": "tigers",
  "DeNA": "baystars",
  "広島": "carp",
  "ヤクルト": "swallows",
  "中日": "dragons",
  "オリックス": "buffaloes",
  "ソフトバンク": "hawks",
  "ロッテ": "marines",
  "楽天": "eagles",
  "西武": "lions",
  "日本ハム": "fighters",
};

const DATA_QUESTION_MINIMUMS = {
  seasonStarterStarts: 5,
  seasonStarterOuts: 90,
  seasonRelieverGames: 20,
  seasonRelieverOuts: 45,
  recentBatterPa: 18,
  recentPitcherGames: 3,
  recentPitcherOuts: 12,
};

const RANKINGS = [
  {
    id: "batter-overall",
    label: "打者総合",
    group: "打者",
    type: "batter",
    scoreKey: "打者総合スコア",
    minKey: "打席",
    minValue: 20,
    columns: ["打席", "打率", "OPS", "本塁打", "打点", "安打", "盗塁"],
  },
  {
    id: "batter-power",
    label: "長打",
    group: "打者",
    type: "batter",
    scoreKey: "長打スコア",
    minKey: "打席",
    minValue: 20,
    columns: ["打席", "長打率", "OPS", "本塁打", "打点"],
  },
  {
    id: "batter-qualified",
    label: "規定打席",
    group: "打者",
    type: "batter",
    scoreKey: "打者総合スコア",
    minKey: "打席",
    minValue: 0,
    columns: ["打席", "規定打席目安", "打率", "OPS", "本塁打", "打点", "安打"],
    filter: (row) => row["規定打席到達"] === "到達",
  },
  {
    id: "batter-young",
    label: "25歳以下",
    group: "打者",
    type: "batter",
    scoreKey: "若手スコア",
    minKey: "打席",
    minValue: 10,
    columns: ["年齢", "打席", "打率", "OPS", "本塁打", "打点"],
    filter: (row) => (season.year === 2026 || toNumber(row["年齢"]) > 0) && toNumber(row["年齢"]) <= 25,
  },
  {
    id: "batter-hidden",
    label: "穴場打者",
    group: "打者",
    type: "batter",
    scoreKey: "穴場スコア",
    minKey: "打席",
    minValue: 10,
    columns: ["打席", "打率", "OPS", "本塁打", "打点"],
    filter: (row) => toNumber(row["打席"]) <= 90,
  },
  {
    id: "batter-vs-right",
    label: "対右打者",
    group: "左右",
    type: "batter",
    scoreKey: "対右スコア",
    minKey: "対右打数",
    minValue: 10,
    columns: ["対右打数", "対右打率", "対右安打", "対右本塁打", "対右三振", "対右四球"],
  },
  {
    id: "batter-vs-left",
    label: "対左打者",
    group: "左右",
    type: "batter",
    scoreKey: "対左スコア",
    minKey: "対左打数",
    minValue: 8,
    columns: ["対左打数", "対左打率", "対左安打", "対左本塁打", "対左三振", "対左四球"],
  },
  {
    id: "pitcher-overall",
    label: "投手総合",
    group: "投手",
    type: "pitcher",
    scoreKey: "投手総合スコア",
    minKey: "投球回_計算用",
    minValue: 5,
    columns: ["登板", "投球回", "防御率", "WHIP", "奪三振", "K-BB%"],
  },
  {
    id: "starter",
    label: "先発",
    group: "投手",
    type: "pitcher",
    scoreKey: "先発スコア",
    minKey: "先発",
    minValue: 5,
    columns: ["先発", "投球回", "防御率", "WHIP", "奪三振", "平均Game Score"],
    filter: (row) => isSeasonStarterEligible(row),
  },
  {
    id: "pitcher-qualified",
    label: "規定投球回",
    group: "投手",
    type: "pitcher",
    scoreKey: "投手総合スコア",
    minKey: "投球回_計算用",
    minValue: 0,
    columns: ["投球回", "規定投球回目安", "防御率", "奪三振", "勝利", "敗戦"],
    filter: (row) => row["規定投球回到達"] === "到達",
  },
  {
    id: "reliever",
    label: "救援",
    group: "投手",
    type: "pitcher",
    scoreKey: "救援スコア",
    minKey: "救援",
    minValue: 20,
    columns: ["救援", "投球回", "防御率", "WHIP", "奪三振", "セーブ", "ホールド"],
    filter: (row) => isSeasonRelieverEligible(row),
  },
  {
    id: "pitcher-young",
    label: "若手投手",
    group: "投手",
    type: "pitcher",
    scoreKey: "若手投手スコア",
    minKey: "投球回_計算用",
    minValue: 3,
    columns: ["年齢", "投球回", "防御率", "奪三振", "勝利"],
    filter: (row) => (season.year === 2026 || toNumber(row["年齢"]) > 0) && toNumber(row["年齢"]) <= 25,
  },
  {
    id: "pitcher-vs-right",
    label: "対右投手",
    group: "左右",
    type: "pitcher",
    scoreKey: "対右投球スコア",
    minKey: "対右被打数",
    minValue: 10,
    columns: ["対右被打数", "対右被打率", "対右被安打", "対右被本塁打", "対右奪三振", "対右与四球"],
  },
  {
    id: "pitcher-vs-left",
    label: "対左投手",
    group: "左右",
    type: "pitcher",
    scoreKey: "対左投球スコア",
    minKey: "対左被打数",
    minValue: 10,
    columns: ["対左被打数", "対左被打率", "対左被安打", "対左被本塁打", "対左奪三振", "対左与四球"],
  },
];

const state = {
  rankingId: "batter-overall",
  league: "all",
  team: "all",
  query: "",
  selectedKey: "",
  batters: [],
  pitchers: [],
  recentBatters: [],
  recentPitchers: [],
  indexes: null,
  splitsReady: false,
  recentReady: false,
  recentAvailable: false,
  splitDate: "",
  coreDate: "",
  recentDate: "",
  splitsPromise: null,
  recentPromise: null,
};

const els = {
  status: document.getElementById("status"),
  rankingButtons: document.getElementById("rankingButtons"),
  leagueFilter: document.getElementById("leagueFilter"),
  teamFilter: document.getElementById("teamFilter"),
  searchInput: document.getElementById("searchInput"),
  summaryCards: document.getElementById("summaryCards"),
  dailyFocus: document.getElementById("dailyFocus"),
  rankingGroup: document.getElementById("rankingGroup"),
  rankingTitle: document.getElementById("rankingTitle"),
  resultCount: document.getElementById("resultCount"),
  rankingHead: document.getElementById("rankingHead"),
  rankingBody: document.getElementById("rankingBody"),
  detailPanel: document.getElementById("detailPanel"),
  dataStatus: document.getElementById("dataStatus"),
  recentForm: document.getElementById("recentForm"),
};

function normalizeName(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/\u3000/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function toNumber(value, fallback = 0) {
  const text = String(value ?? "").replace(/,/g, "").replace(/%$/, "").trim();
  if (!text || text === "-" || text === "－") return fallback;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toInt(value, fallback = 0) {
  return Math.trunc(toNumber(value, fallback));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

function parseInnings(value) {
  const text = String(value ?? "").trim();
  if (!text) return 0;
  if (!text.includes(".")) return toNumber(text);
  const [whole, fraction] = text.split(".");
  const outs = { "0": 0, "1": 1, "2": 2 }[fraction.slice(0, 1)];
  if (outs === undefined) return toNumber(text);
  return toInt(whole) + outs / 3;
}

function inningsDisplayFromOuts(value) {
  const outs = toInt(value);
  const whole = Math.floor(outs / 3);
  const rest = outs % 3;
  return rest ? `${whole}.${rest}` : String(whole);
}

function isSeasonStarterEligible(row) {
  return toInt(row["先発"]) >= DATA_QUESTION_MINIMUMS.seasonStarterStarts
    && toInt(row["投球アウト数"]) >= DATA_QUESTION_MINIMUMS.seasonStarterOuts;
}

function isSeasonRelieverEligible(row) {
  return toInt(row["救援"]) >= DATA_QUESTION_MINIMUMS.seasonRelieverGames
    && toInt(row["投球アウト数"]) >= DATA_QUESTION_MINIMUMS.seasonRelieverOuts;
}

function ageFromBirthdate(value) {
  const text = String(value ?? "").trim();
  const match = text.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (!match) return "";
  const [, y, m, d] = match.map(Number);
  const today = season.asOf;
  let age = today.getFullYear() - y;
  const passed = today.getMonth() + 1 > m || (today.getMonth() + 1 === m && today.getDate() >= d);
  if (!passed) age -= 1;
  return age;
}

function shortTeam(team) {
  return FULL_TO_TEAM[team] || team;
}

function leagueOfTeam(team) {
  if (CENTRAL_TEAMS.includes(team)) return "セ";
  if (PACIFIC_TEAMS.includes(team)) return "パ";
  return "";
}

function playerKey(row) {
  const name = normalizeName(row["選手名"]).replace(/[\s\u3000]/g, "");
  return `${name}|${row["チーム"]}`;
}

function playerDetailUrl(row, type) {
  const params = new URLSearchParams({ type, team: shortTeam(row["チーム"]), name: row["選手名"] });
  return season.withYear(`./player?${params.toString()}`);
}

function teamDetailUrl(team) {
  if (TEAM_SLUGS[team]) return season.withYear(`./teams/${TEAM_SLUGS[team]}`);
  const params = new URLSearchParams({ team });
  return `./team?${params.toString()}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  const input = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const next = input[i + 1];
    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cell);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  const headers = rows.shift() || [];
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

async function loadCsv(path, optional = false, timeoutMs = CORE_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await season.read(path, parseCsv, optional, { cache: season.year === 2026 ? "default" : "no-store", signal: controller.signal });
  } catch (error) {
    if (optional) {
      console.warn(`Optional data could not be loaded: ${path}`, error);
      return [];
    }
    if (error?.name === "AbortError") {
      throw new Error("データ取得に時間がかかっています。時間をおいて再度開いてください。");
    }
    throw new Error("データを表示できませんでした。時間をおいて再度開いてください。");
  } finally {
    window.clearTimeout(timer);
  }
}

function buildMasterIndexes(masterRows) {
  const byKey = new Map();
  const byName = new Map();
  const transferCurrentByName = new Map();

  for (const row of masterRows) {
    const name = normalizeName(row["投手"] || row["選手名"]);
    const team = shortTeam(row["球団名"] || row["チーム"]);
    if (!name || !team) continue;
    const normalized = {
      ...row,
      選手名: name,
      チーム: team,
      年齢: ageFromBirthdate(row["生年月日"]),
    };
    byKey.set(`${name}|${team}`, normalized);
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(normalized);
  }

  for (const [name, rows] of byName) {
    const destinations = rows.filter((row) => String(row["備考"] || "").includes("より移籍"));
    if (destinations.length === 1) transferCurrentByName.set(name, destinations[0]);
  }

  return { byKey, byName, transferCurrentByName };
}

function normalizePitcherRow(row) {
  const team = shortTeam(row["チーム"] || row["球団"] || row["球団名"] || "");
  const outsSource = row["投球アウト数"] ?? row["投球回(アウト)"];
  const outs = outsSource !== undefined && outsSource !== "" ? toInt(outsSource) : Math.round(parseInnings(row["投球回"]) * 3);
  const wins = row["勝利"] ?? row["勝"] ?? "";
  const losses = row["敗戦"] ?? row["敗"] ?? "";
  const holds = row["ホールド"] ?? row["ＨＰ"] ?? row["HLD"] ?? "";
  return {
    ...row,
    選手名: normalizeName(row["選手名"] || row["投手"] || ""),
    チーム: team,
    勝: wins,
    勝利: wins,
    敗: losses,
    敗戦: losses,
    ホールド: holds,
    ＨＰ: holds,
    "投球回(アウト)": outs,
    投球アウト数: outs,
    投球回: row["投球回"] || inningsDisplayFromOuts(outs),
  };
}

function dedupeTransferredPitchers(rows, indexes) {
  const grouped = new Map();
  rows.forEach((row) => {
    const name = normalizeName(row["選手名"]);
    if (!grouped.has(name)) grouped.set(name, []);
    grouped.get(name).push(row);
  });

  const result = [];
  for (const [name, nameRows] of grouped) {
    const current = indexes.transferCurrentByName.get(name);
    const currentRow = current && nameRows.length > 1 ? nameRows.find((row) => row["チーム"] === current["チーム"]) : null;
    if (!currentRow) {
      result.push(...nameRows);
      continue;
    }
    result.push({
      ...currentRow,
      移籍選手: "TRUE",
      移籍前球団: nameRows.filter((row) => row !== currentRow).map((row) => row["チーム"]).filter(Boolean).join("・"),
    });
  }
  return result;
}

function enrichRows(rows, indexes) {
  return rows.map((row) => {
    const name = normalizeName(row["選手名"] || row["投手"] || "");
    const team = shortTeam(row["チーム"] || row["球団"] || row["球団名"] || "");
    const exact = indexes.byKey.get(`${name}|${team}`);
    const nameMatches = indexes.byName.get(name) || [];
    const master = exact || (nameMatches.length === 1 ? nameMatches[0] : null);
    return {
      ...row,
      選手名: name,
      チーム: team,
      リーグ: leagueOfTeam(team),
      年齢: master?.["年齢"] ?? "",
      投: master?.["投"] ?? "",
      打: master?.["打"] ?? "",
      ポジション: master?.["ポジション"] ?? row["ポジション"] ?? "",
      区分: master?.["区分"] ?? "",
    };
  });
}

function mergeBatterSplits(rows, splitRows) {
  const grouped = new Map();
  for (const split of splitRows) {
    const team = shortTeam(split["チーム"] || split["球団"] || split["球団名"] || "");
    const sideValue = String(split["区分"] || split["左右"] || "").trim();
    const side = ["対左", "対左投手", "左", "左投", "左投手"].includes(sideValue)
      ? "対左"
      : ["対右", "対右投手", "右", "右投", "右投手"].includes(sideValue)
        ? "対右"
        : "";
    if (!split["選手名"] || !team || !side) continue;
    const key = playerKey({ 選手名: split["選手名"], チーム: team });
    const record = grouped.get(key) || {};
    record[`${side}打率`] = split["打率"] || "";
    record[`${side}打席`] = split["打席"] || "";
    record[`${side}打数`] = split["打数"] || "";
    record[`${side}安打`] = split["安打"] || "";
    record[`${side}本塁打`] = split["本塁打"] || "";
    record[`${side}三振`] = split["三振"] || "";
    record[`${side}四球`] = split["四球"] || "";
    record[`${side}死球`] = split["死球"] || "";
    record[`${side}犠打`] = split["犠打"] || "";
    record[`${side}犠飛`] = split["犠飛"] || "";
    grouped.set(key, record);
  }
  return rows.map((row) => ({ ...row, ...(grouped.get(playerKey(row)) || {}) }));
}

function mergePitcherSplits(rows, splitRows) {
  const grouped = new Map();
  for (const split of splitRows) {
    const team = shortTeam(split["チーム"] || split["球団"] || split["球団名"] || "");
    const sideValue = String(split["区分"] || split["左右"] || "").trim();
    const side = ["対左打者", "左打者", "対左", "左"].includes(sideValue)
      ? "対左"
      : ["対右打者", "右打者", "対右", "右"].includes(sideValue)
        ? "対右"
        : "";
    if (!split["選手名"] || !team || !side) continue;
    const key = playerKey({ 選手名: split["選手名"], チーム: team });
    const record = grouped.get(key) || {};
    record[`${side}被打率`] = split["被打率"] || "";
    record[`${side}被打数`] = split["被打数"] || "";
    record[`${side}被安打`] = split["被安打"] || "";
    record[`${side}被本塁打`] = split["被本塁打"] || "";
    record[`${side}奪三振`] = split["奪三振"] || "";
    record[`${side}与四球`] = split["与四球"] || "";
    record[`${side}与死球`] = split["与死球"] || "";
    grouped.set(key, record);
  }
  return rows.map((row) => ({ ...row, ...(grouped.get(playerKey(row)) || {}) }));
}

function ageBonus(age, cap = 32) {
  if (age === "" || age === undefined) return 0;
  return Math.max(0, cap - Number(age));
}

function splitBatterScore(row, side) {
  const avg = toNumber(row[`${side}打率`]);
  const ab = toInt(row[`${side}打数`]);
  const hits = toInt(row[`${side}安打`]);
  const hr = toInt(row[`${side}本塁打`]);
  const strikeouts = toInt(row[`${side}三振`]);
  const walks = toInt(row[`${side}四球`]);
  const reliability = ab > 0 ? Math.min(1, ab / 40) : 0;
  return avg * 760 * reliability + hits * 1.5 + hr * 12 + walks * 1.2 - strikeouts * 0.4 + Math.min(ab, 90) * 0.45;
}

function addBatterScores(row) {
  const ops = toNumber(row["OPS"]);
  const slg = toNumber(row["長打率"]);
  const obp = toNumber(row["出塁率"]);
  const avg = toNumber(row["打率"]);
  const hr = toInt(row["本塁打"]);
  const rbi = toInt(row["打点"]);
  const hits = toInt(row["安打"]);
  const sb = toInt(row["盗塁"]);
  const pa = toInt(row["打席"]);
  const reliability = pa > 0 ? Math.min(1, pa / 80) : 0;
  const hiddenReliability = pa > 0 ? Math.min(1, pa / 35) : 0;

  const overall = ops * 520 * reliability + hr * 9 + rbi * 1.7 + hits * 0.65 + sb * 2.3 + Math.min(pa, 260) * 0.12;
  const power = slg * 650 * reliability + hr * 16 + rbi * 1.4;
  const onbase = obp * 850 * reliability + sb * 9 + hits * 0.5 + avg * 130 * reliability;
  const hidden = ops * 680 * hiddenReliability + ageBonus(row["年齢"], 30) * 6 - Math.max(0, pa - 90) * 1.1;

  return {
    ...row,
    打者総合スコア: round1(overall),
    長打スコア: round1(power),
    出塁走塁スコア: round1(onbase),
    若手スコア: round1(overall + ageBonus(row["年齢"], 29) * 9),
    穴場スコア: round1(hidden),
    対右スコア: round1(splitBatterScore(row, "対右")),
    対左スコア: round1(splitBatterScore(row, "対左")),
  };
}

function splitPitcherScore(row, side) {
  const avg = toNumber(row[`${side}被打率`], 0.4);
  const ab = toInt(row[`${side}被打数`]);
  const hits = toInt(row[`${side}被安打`]);
  const hr = toInt(row[`${side}被本塁打`]);
  const strikeouts = toInt(row[`${side}奪三振`]);
  const walks = toInt(row[`${side}与四球`]);
  const reliability = ab > 0 ? Math.min(1, ab / 45) : 0;
  return Math.max(0, 0.38 - avg) * 900 * reliability + strikeouts * 2.2 + Math.min(ab, 110) * 0.6 - hits * 0.8 - hr * 7 - walks * 1.2;
}

function addPitcherScores(row) {
  const era = toNumber(row["防御率"], 9.99);
  const strikeouts = toInt(row["奪三振"]);
  const wins = toInt(row["勝利"]);
  const losses = toInt(row["敗戦"]);
  const saves = toInt(row["セーブ"]);
  const holds = toInt(row["ＨＰ"]);
  const games = toInt(row["登板"]);
  const ip = parseInnings(row["投球回"]);
  const winPct = toNumber(row["勝率"]);
  const ipReliability = ip > 0 ? Math.min(1, ip / 25) : 0;
  const starterReliability = ip > 0 ? Math.min(1, ip / 35) : 0;
  const reliefReliability = Math.max(ip, games) > 0 ? Math.min(1, Math.max(ip, games) / 12) : 0;

  const overall = Math.max(0, 7 - era) * 25 * ipReliability + strikeouts * 2.2 + ip * 2.7 + wins * 7 + saves * 5 + holds * 3.5 + winPct * 12 - losses * 4;
  const starter = Math.max(0, 6 - era) * 30 * starterReliability + strikeouts * 2.4 + ip * 4 + wins * 9 - losses * 5;
  const relief = Math.max(0, 5.5 - era) * 34 * reliefReliability + strikeouts * 2 + games * 2 + saves * 7 + holds * 5 + ip * 1.5;

  return {
    ...row,
    投球回_計算用: round3(ip),
    投手総合スコア: round1(overall),
    先発スコア: round1(starter),
    救援スコア: round1(relief),
    若手投手スコア: round1(overall + ageBonus(row["年齢"], 29) * 9),
    対右投球スコア: round1(splitPitcherScore(row, "対右")),
    対左投球スコア: round1(splitPitcherScore(row, "対左")),
  };
}

function addQualificationFlags(batters, pitchers) {
  const teamGames = new Map();
  for (const row of batters) {
    const team = row["チーム"];
    const games = toInt(row["試合"]);
    teamGames.set(team, Math.max(teamGames.get(team) || 0, games));
  }

  for (const row of batters) {
    const games = teamGames.get(row["チーム"]) || 0;
    const threshold = Math.floor(games * 3.1);
    row["チーム試合数目安"] = games;
    row["規定打席目安"] = threshold;
    row["規定打席到達"] = toInt(row["打席"]) >= threshold && threshold > 0 ? "到達" : "未到達";
  }

  for (const row of pitchers) {
    const games = teamGames.get(row["チーム"]) || 0;
    row["チーム試合数目安"] = games;
    row["規定投球回目安"] = games;
    row["規定投球回到達"] = toNumber(row["投球回_計算用"]) >= games && games > 0 ? "到達" : "未到達";
  }
}

function currentRanking() {
  return RANKINGS.find((ranking) => ranking.id === state.rankingId) || RANKINGS[0];
}

function rowsForRanking(ranking) {
  const rows = ranking.type === "batter" ? state.batters : state.pitchers;
  const query = normalizeName(state.query).toLowerCase();
  return [...rows]
    .filter((row) => state.league === "all" || row["リーグ"] === state.league)
    .filter((row) => state.team === "all" || row["チーム"] === state.team)
    .filter((row) => !query || normalizeName(row["選手名"]).toLowerCase().includes(query))
    .filter((row) => toNumber(row[ranking.minKey]) >= ranking.minValue)
    .filter((row) => !ranking.filter || ranking.filter(row))
    .sort((a, b) => toNumber(b[ranking.scoreKey]) - toNumber(a[ranking.scoreKey]));
}

function setStatus(text, type = "ready") {
  if (!els.status) return;
  els.status.textContent = text;
  els.status.classList.remove("is-ready", "is-error");
  els.status.classList.add(type === "error" ? "is-error" : "is-ready");
}

async function selectRanking(ranking) {
  if (ranking.group === "左右" && !state.splitsReady) {
    if (!state.splitsPromise) {
      state.splitsPromise = hydrateSplits().catch((error) => {
        console.warn("Split data update failed:", error);
      });
    }
    await state.splitsPromise;
    if (!state.splitsReady) {
      setStatus("左右別データを取得できません", "error");
      return;
    }
  }
  state.rankingId = ranking.id;
  state.selectedKey = "";
  render();
}

function renderRankingButtons() {
  if (!els.rankingButtons) return;
  els.rankingButtons.innerHTML = "";
  for (const ranking of RANKINGS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = ranking.label;
    button.setAttribute("aria-pressed", String(ranking.id === state.rankingId));
    button.addEventListener("click", () => void selectRanking(ranking));
    els.rankingButtons.append(button);
  }
}

function renderTeamFilter() {
  if (!els.teamFilter) return;
  const teams = Object.keys(TEAM_TO_FULL).filter((team) => state.league === "all" || leagueOfTeam(team) === state.league);
  if (state.team !== "all" && !teams.includes(state.team)) state.team = "all";
  const allLabel = state.league === "all" ? "全12球団" : `${state.league}・リーグ全体`;
  els.teamFilter.innerHTML = [
    `<option value="all">${escapeHtml(allLabel)}</option>`,
    ...teams.map((team) => `<option value="${escapeHtml(team)}">${escapeHtml(team)}</option>`),
  ].join("");
  els.teamFilter.value = state.team;
}

function renderSummary() {
  if (!els.summaryCards) return;
  const batters = state.batters.filter((row) => (state.league === "all" || row["リーグ"] === state.league) && (state.team === "all" || row["チーム"] === state.team));
  const pitchers = state.pitchers.filter((row) => (state.league === "all" || row["リーグ"] === state.league) && (state.team === "all" || row["チーム"] === state.team));
  const teams = new Set([...batters, ...pitchers].map((row) => row["チーム"]).filter(Boolean));
  const qualifiedRows = batters.filter((row) => row["規定打席到達"] === "到達").length + pitchers.filter((row) => row["規定投球回到達"] === "到達").length;
  const items = [
    ["打者", batters.length],
    ["投手", pitchers.length],
    ["球団", teams.size],
    ["規定到達", qualifiedRows],
  ];
  if (state.splitsReady) {
    const splitRows = batters.filter((row) => row["対右打率"] || row["対左打率"]).length + pitchers.filter((row) => row["対右被打率"] || row["対左被打率"]).length;
    items.push(["左右成績", splitRows]);
  }
  els.summaryCards.innerHTML = items
    .map(([label, value]) => `<article class="summary-card"><span>${escapeHtml(label)}</span><strong>${Number(value).toLocaleString("ja-JP")}</strong></article>`)
    .join("");
}

function topFocusRow(type, rankingId) {
  const ranking = RANKINGS.find((item) => item.id === rankingId);
  if (!ranking) return null;
  const rows = type === "batter" ? state.batters : state.pitchers;
  return [...rows]
    .filter((row) => state.league === "all" || row["リーグ"] === state.league)
    .filter((row) => state.team === "all" || row["チーム"] === state.team)
    .filter((row) => toNumber(row[ranking.minKey]) >= ranking.minValue)
    .filter((row) => !ranking.filter || ranking.filter(row))
    .sort((a, b) => toNumber(b[ranking.scoreKey]) - toNumber(a[ranking.scoreKey]))[0] || null;
}

function renderDailyFocus() {
  if (!els.dailyFocus) return;
  const scope = state.team !== "all" ? state.team : state.league !== "all" ? `${state.league}・リーグ` : "全体";
  const cards = [
    ["注目打者", "batter", "batter-overall", "打者総合スコア"],
    ["注目投手", "pitcher", "pitcher-overall", "投手総合スコア"],
    ["規定打席", "batter", "batter-qualified", "打者総合スコア"],
    ["若手注目", "batter", "batter-young", "若手スコア"],
  ].map(([label, type, rankingId, scoreKey]) => {
    const row = topFocusRow(type, rankingId);
    if (!row) return `<article class="focus-card"><span>${escapeHtml(label)}</span><strong>該当なし</strong><small>${escapeHtml(scope)}</small></article>`;
    return `
      <article class="focus-card">
        <span>${escapeHtml(label)}</span>
        <strong><a href="${playerDetailUrl(row, type)}">${escapeHtml(row["選手名"])}</a></strong>
        <small><a href="${teamDetailUrl(row["チーム"])}">${escapeHtml(row["チーム"])}</a> / ${formatValue(row[scoreKey], "スコア")}</small>
      </article>
    `;
  });
  els.dailyFocus.innerHTML = `
    <div class="focus-heading">
      <div><p class="eyebrow">Today's Focus</p><h2>今日の注目</h2></div>
      <span>${escapeHtml(scope)}</span>
    </div>
    <div class="focus-grid">${cards.join("")}</div>
  `;
}

function ensureRankingCards() {
  let cards = document.getElementById("rankingCards");
  if (cards) return cards;
  cards = document.createElement("div");
  cards.id = "rankingCards";
  cards.className = "ranking-cards";
  const tableWrap = els.rankingBody?.closest(".table-wrap");
  if (tableWrap) tableWrap.insertAdjacentElement("afterend", cards);
  return cards;
}

function scoreBar(score, maxScore) {
  const numeric = toNumber(score);
  const width = Math.max(4, Math.min(100, (numeric / maxScore) * 100));
  return `
    <div class="bar">
      <div class="bar-track"><div class="bar-fill" style="--value:${width}%"></div></div>
      <span class="score">${formatValue(numeric, "スコア")}</span>
    </div>
  `;
}

function formatValue(value, column) {
  if (value === undefined || value === null || value === "") return "";
  const numericColumns = new Set(["打率", "出塁率", "長打率", "OPS", "防御率", "勝率", "対右打率", "対左打率", "対右被打率", "対左被打率", "盗塁成功率"]);
  if (numericColumns.has(column)) {
    const number = toNumber(value);
    return number.toFixed(3).replace(/^0(?=\.)/, "");
  }
  if (["K%", "BB%", "K-BB%"].includes(column)) return String(value).includes("%") ? String(value) : `${toNumber(value).toFixed(1)}%`;
  if (column === "スコア" || column.endsWith("スコア")) return toNumber(value).toFixed(1);
  return value;
}

function renderRankingCards(rows, ranking, maxScore) {
  const cards = ensureRankingCards();
  const visibleRows = rows.slice(0, 60);
  const statColumns = ranking.columns.filter((column) => column !== "年齢").slice(0, 6);
  if (!visibleRows.length) {
    cards.innerHTML = `<div class="empty-state">該当データなし</div>`;
    return;
  }

  cards.innerHTML = visibleRows.map((row, index) => {
    const key = playerKey(row);
    const meta = [row["チーム"], row["年齢"] ? `${row["年齢"]}歳` : "", row["ポジション"]].filter(Boolean).join(" / ");
    const stats = statColumns.map((column) => `
      <div><dt>${escapeHtml(column)}</dt><dd>${escapeHtml(formatValue(row[column], column))}</dd></div>
    `).join("");
    return `
      <article class="ranking-card ${key === state.selectedKey ? "is-selected" : ""}" data-key="${escapeHtml(key)}">
        <div class="ranking-card-head">
          <span class="mobile-rank">${index + 1}</span>
          <div>
            <a class="ranking-player" href="${playerDetailUrl(row, ranking.type)}">${escapeHtml(row["選手名"])}</a>
            <div class="ranking-meta"><a href="${teamDetailUrl(row["チーム"])}">${escapeHtml(row["チーム"])}</a>${escapeHtml(meta.replace(row["チーム"], ""))}</div>
          </div>
        </div>
        <div class="mobile-score"><span>スコア</span>${scoreBar(row[ranking.scoreKey], maxScore)}</div>
        <dl class="ranking-card-stats">${stats}</dl>
      </article>
    `;
  }).join("");

  cards.querySelectorAll(".ranking-card[data-key]").forEach((card) => {
    card.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      state.selectedKey = card.dataset.key;
      render();
    });
  });
}

function renderTable(rows, ranking) {
  if (!els.rankingHead || !els.rankingBody) return;
  const columns = ["順位", "選手名", "チーム", "年齢", "ポジション", "スコア", ...ranking.columns.filter((column) => column !== "年齢")];
  els.rankingHead.innerHTML = `<tr>${columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr>`;
  const maxScore = Math.max(...rows.slice(0, 50).map((row) => toNumber(row[ranking.scoreKey])), 1);
  const visibleRows = rows.slice(0, 100);
  if (!visibleRows.length) {
    els.rankingBody.innerHTML = `<tr><td colspan="${columns.length}" class="empty-state">該当データなし</td></tr>`;
    renderRankingCards([], ranking, maxScore);
    return;
  }

  els.rankingBody.innerHTML = visibleRows.map((row, index) => {
    const key = playerKey(row);
    const cells = columns.map((column) => {
      if (column === "順位") return `<td class="rank">${index + 1}</td>`;
      if (column === "スコア") return `<td class="bar-cell">${scoreBar(row[ranking.scoreKey], maxScore)}</td>`;
      if (column === "選手名") return `<td><a href="${playerDetailUrl(row, ranking.type)}">${escapeHtml(row[column])}</a></td>`;
      if (column === "チーム") return `<td><a href="${teamDetailUrl(row[column])}">${escapeHtml(row[column])}</a></td>`;
      return `<td>${escapeHtml(formatValue(row[column], column))}</td>`;
    });
    return `<tr data-key="${escapeHtml(key)}" class="${key === state.selectedKey ? "is-selected" : ""}">${cells.join("")}</tr>`;
  }).join("");

  els.rankingBody.querySelectorAll("tr[data-key]").forEach((rowEl) => {
    rowEl.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      state.selectedKey = rowEl.dataset.key;
      render();
    });
  });
  renderRankingCards(rows, ranking, maxScore);
}

function splitCardsMarkup(columns, rows) {
  return `
    <div class="split-mobile-cards">
      ${rows.map((row) => `
        <article class="split-mobile-card">
          <strong>${escapeHtml(row[0] ?? "")}</strong>
          <dl>${columns.slice(1).map((column, index) => `<div><dt>${escapeHtml(column)}</dt><dd>${escapeHtml(row[index + 1] ?? "")}</dd></div>`).join("")}</dl>
        </article>
      `).join("")}
    </div>
  `;
}

function splitTable(columns, rows) {
  const hasAny = rows.some((row) => row.slice(1).some((value) => value !== undefined && value !== ""));
  if (!hasAny) return `<div class="notice">左右成績なし</div>`;
  return `
    <div class="split-block">
      <h3>左右成績</h3>
      <table class="split-table">
        <thead><tr>${columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value ?? "")}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
      ${splitCardsMarkup(columns, rows)}
    </div>
  `;
}

function splitMarkup(row, isBatter) {
  if (!state.splitsReady) return "";
  if (isBatter) {
    const columns = ["区分", "打数", "打率", "安打", "本塁打", "三振", "四球", "死球", "犠打", "犠飛"];
    const right = ["対右", row["対右打数"], formatValue(row["対右打率"], "対右打率"), row["対右安打"], row["対右本塁打"], row["対右三振"], row["対右四球"], row["対右死球"], row["対右犠打"], row["対右犠飛"]];
    const left = ["対左", row["対左打数"], formatValue(row["対左打率"], "対左打率"), row["対左安打"], row["対左本塁打"], row["対左三振"], row["対左四球"], row["対左死球"], row["対左犠打"], row["対左犠飛"]];
    return splitTable(columns, [right, left]);
  }
  const columns = ["区分", "被打数", "被打率", "被安打", "被本塁打", "奪三振", "与四球"];
  const right = ["対右", row["対右被打数"], formatValue(row["対右被打率"], "対右被打率"), row["対右被安打"], row["対右被本塁打"], row["対右奪三振"], row["対右与四球"]];
  const left = ["対左", row["対左被打数"], formatValue(row["対左被打率"], "対左被打率"), row["対左被安打"], row["対左被本塁打"], row["対左奪三振"], row["対左与四球"]];
  return splitTable(columns, [right, left]);
}

function renderDetail(rows, ranking) {
  if (!els.detailPanel) return;
  const selected = rows.find((row) => playerKey(row) === state.selectedKey) || rows[0];
  if (!selected) {
    els.detailPanel.innerHTML = `<div class="empty-detail">選手を選択</div>`;
    return;
  }
  state.selectedKey = playerKey(selected);
  const isBatter = ranking.type === "batter";
  const metrics = isBatter
    ? [["打席", selected["打席"]], ["OPS", formatValue(selected["OPS"], "OPS")], ["本塁打", selected["本塁打"]], ["打点", selected["打点"]]]
    : [["投球回", selected["投球回"]], ["防御率", formatValue(selected["防御率"], "防御率")], ["WHIP", selected["WHIP"]], ["奪三振", selected["奪三振"]], ["K-BB%", formatValue(selected["K-BB%"], "K-BB%")]];

  els.detailPanel.innerHTML = `
    <div class="detail-head">
      <p class="eyebrow"><a href="${teamDetailUrl(selected["チーム"])}">${escapeHtml(selected["チーム"])}</a></p>
      <h3>${escapeHtml(selected["選手名"])}</h3>
      <div class="detail-meta">${escapeHtml([selected["年齢"] ? `${selected["年齢"]}歳` : "", selected["ポジション"], selected["投"] && selected["打"] ? `${selected["投"]}投${selected["打"]}打` : ""].filter(Boolean).join(" / "))}</div>
      <a class="detail-link" href="${playerDetailUrl(selected, ranking.type)}">選手詳細を見る</a>
    </div>
    <div class="metric-grid">${metrics.map(([label, value]) => `<div class="metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value ?? "")}</strong></div>`).join("")}</div>
    ${splitMarkup(selected, isBatter)}
  `;
}

function normalizeInsightRows(rows) {
  return rows
    .map((row) => {
      const team = shortTeam(row["チーム"] || row["球団"] || row["球団名"] || "");
      return { ...row, 選手名: normalizeName(row["選手名"] || row["投手"] || ""), チーム: team };
    })
    .filter((row) => row["選手名"] && row["チーム"]);
}

function normalizeRecentBatterRows(rows) {
  return normalizeInsightRows(rows)
    .map((row) => {
      const atBats = toInt(row["打数"]);
      const hits = toInt(row["安打"]);
      const singles = toInt(row["単打"]);
      const doubles = toInt(row["二塁打"]);
      const triples = toInt(row["三塁打"]);
      const homeRuns = toInt(row["本塁打"]);
      const walks = toInt(row["四球"]);
      const hitByPitch = toInt(row["死球"]);
      const sacrificeFlies = toInt(row["犠飛"]);
      const onBaseDenominator = atBats + walks + hitByPitch + sacrificeFlies;
      const average = row["打率"] !== "" ? toNumber(row["打率"]) : atBats > 0 ? hits / atBats : "";
      const onBase = row["出塁率"] !== undefined && row["出塁率"] !== ""
        ? toNumber(row["出塁率"])
        : onBaseDenominator > 0 ? (hits + walks + hitByPitch) / onBaseDenominator : "";
      const totalBases = singles + doubles * 2 + triples * 3 + homeRuns * 4;
      const slugging = row["長打率"] !== undefined && row["長打率"] !== ""
        ? toNumber(row["長打率"])
        : atBats > 0 ? totalBases / atBats : "";
      const ops = row["OPS"] !== undefined && row["OPS"] !== ""
        ? toNumber(row["OPS"])
        : onBase !== "" && slugging !== "" ? onBase + slugging : "";
      return {
        ...row,
        打率: average === "" ? "" : round3(average),
        出塁率: onBase === "" ? "" : round3(onBase),
        長打率: slugging === "" ? "" : round3(slugging),
        OPS: ops === "" ? "" : round3(ops),
      };
    })
    .filter((row) => row["ポジション"] !== "投手");
}

function mergeRecentSteals(rows, stealRows) {
  const stealMap = new Map(normalizeInsightRows(stealRows).map((row) => [playerKey(row), row]));
  return rows.map((row) => {
    const steal = stealMap.get(playerKey(row));
    return {
      ...row,
      盗塁: steal?.["盗塁成功"] || "0",
      盗塁成功: steal?.["盗塁成功"] || "0",
      盗塁死: steal?.["盗塁死"] || "0",
      盗塁企図: steal?.["盗塁企図"] || "0",
      盗塁成功率: steal?.["盗塁成功率"] || "",
      盗塁データ更新日: steal?.["更新日"] || "",
    };
  });
}

function recentBatterScore(row) {
  const ab = toInt(row["打数"]);
  const ops = toNumber(row["OPS"]);
  const hits = toInt(row["安打"]);
  const hr = toInt(row["本塁打"]);
  const rbi = toInt(row["打点"]);
  const walks = toInt(row["四球"]);
  const strikeouts = toInt(row["三振"]);
  const reliability = Math.min(1, ab / 16);
  return ops * 520 * reliability + hits * 4 + hr * 14 + rbi * 2.2 + walks * 1.2 - strikeouts * 0.5;
}

function recentPitcherScore(row) {
  const outs = toInt(row["投球アウト数"]);
  const ip = outs / 3;
  const era = toNumber(row["防御率"], 9.99);
  const whip = toNumber(row["WHIP"], 3);
  const strikeouts = toInt(row["奪三振"]);
  const walks = toInt(row["与四球"]);
  const hits = toInt(row["被安打"]);
  const hr = toInt(row["被本塁打"]);
  const reliability = Math.min(1, outs / 12);
  return Math.max(0, 5 - era) * 18 * reliability + Math.max(0, 2 - whip) * 16 * reliability + ip * 7 + strikeouts * 3.5 - walks * 2 - hits * 0.6 - hr * 5;
}

function maxDateFromRows(rows, column = "更新日") {
  const values = rows.map((row) => String(row[column] || "").trim()).filter(Boolean);
  if (!values.length) return "";
  return values.sort((a, b) => a.localeCompare(b))[values.length - 1];
}

function formatJapaneseDate(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (!match) return text || "";
  return `${Number(match[1])}年${Number(match[2])}月${Number(match[3])}日`;
}

function renderDataStatus() {
  if (!els.dataStatus) return;
  const cards = [
    ["基本成績", state.coreDate ? formatJapaneseDate(state.coreDate) : "公開中", "打者・投手ランキング"],
    ["左右別", state.splitsReady && state.splitDate ? formatJapaneseDate(state.splitDate) : season.year === 2027 ? (state.splitsReady ? "公開中" : "未取得") : "左右別あり", "対右・対左の成績"],
    ["直近6試合", state.recentReady && state.recentDate ? formatJapaneseDate(state.recentDate) : season.year === 2027 && !state.recentAvailable ? "未取得" : "直近6試合", "選手ごとに集計"],
    ["守備・登録状況", "専用ページ", "守備・登録・守備位置は各ページで確認"],
  ];
  els.dataStatus.innerHTML = cards.map(([label, value, note]) => `
    <article class="status-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(note)}</small></article>
  `).join("");
}

function renderRecentForm() {
  if (!els.recentForm || !state.recentReady) return;
  const grid = els.recentForm.querySelector(".recent-home-grid");
  if (!grid) return;
  if (!state.recentAvailable) {
    grid.innerHTML = '<article class="content-card"><a href="./recent-form">直近6試合の一覧を見る</a></article>';
    return;
  }

  const batterRows = [...state.recentBatters]
    .filter((row) => toInt(row["打席"]) >= DATA_QUESTION_MINIMUMS.recentBatterPa)
    .sort((a, b) => recentBatterScore(b) - recentBatterScore(a))
    .slice(0, 3);
  const pitcherRows = [...state.recentPitchers]
    .filter((row) => toInt(row["登板"]) >= DATA_QUESTION_MINIMUMS.recentPitcherGames && toInt(row["投球アウト数"]) >= DATA_QUESTION_MINIMUMS.recentPitcherOuts)
    .sort((a, b) => recentPitcherScore(b) - recentPitcherScore(a))
    .slice(0, 3);

  const batterCards = batterRows.map((row) => `
    <article class="recent-player-card">
      <span>打者</span><strong><a href="${playerDetailUrl(row, "batter")}">${escapeHtml(row["選手名"])}</a></strong>
      <small><a href="${teamDetailUrl(row["チーム"])}">${escapeHtml(row["チーム"])}</a> / 出場した直近6試合</small>
      <dl><div><dt>打率</dt><dd>${escapeHtml(formatValue(row["打率"], "打率"))}</dd></div><div><dt>本塁打</dt><dd>${escapeHtml(row["本塁打"] || "0")}</dd></div><div><dt>盗塁</dt><dd>${escapeHtml(row["盗塁成功"] || "0")}</dd></div><div><dt>OPS</dt><dd>${escapeHtml(formatValue(row["OPS"], "OPS"))}</dd></div></dl>
    </article>`).join("");

  const pitcherCards = pitcherRows.map((row) => `
    <article class="recent-player-card">
      <span>投手</span><strong><a href="${playerDetailUrl(row, "pitcher")}">${escapeHtml(row["選手名"])}</a></strong>
      <small><a href="${teamDetailUrl(row["チーム"])}">${escapeHtml(row["チーム"])}</a> / 出場した直近6試合</small>
      <dl><div><dt>投球回</dt><dd>${escapeHtml(inningsDisplayFromOuts(row["投球アウト数"]))}</dd></div><div><dt>防御率</dt><dd>${escapeHtml(formatValue(row["防御率"], "防御率"))}</dd></div><div><dt>奪三振</dt><dd>${escapeHtml(row["奪三振"] || "0")}</dd></div></dl>
    </article>`).join("");

  grid.innerHTML = batterCards + pitcherCards || '<article class="content-card"><a href="./recent-form">直近6試合の一覧を見る</a></article>';
}

function renderDirectory() {
  const box = document.getElementById("directoryMatches");
  if (!box) return;
  box.hidden = !state.query.trim() || !state.directory;
  if (box.hidden) return;
  const list = state.directory.search(state.query).filter(p =>
    (state.league === "all" || leagueOfTeam(p.チーム) === state.league) &&
    (state.team === "all" || p.チーム === state.team));
  box.innerHTML = '<h3>選手名簿から探す · ' + list.length + '人</h3>' +
    PlayerDirectory.links(state.directory, list, playerDetailUrl, escapeHtml, true);
}

function render() {
  renderDirectory();
  if (state.waiting) return;
  const ranking = currentRanking();
  const rows = rowsForRanking(ranking);
  renderRankingButtons();
  renderSummary();
  renderDailyFocus();
  renderDataStatus();
  renderRecentForm();
  if (els.rankingGroup) els.rankingGroup.textContent = ranking.group;
  if (els.rankingTitle) els.rankingTitle.textContent = ranking.label;
  if (els.resultCount) els.resultCount.textContent = `${rows.length.toLocaleString("ja-JP")}件`;
  renderTable(rows, ranking);
  renderDetail(rows, ranking);
}

async function hydrateSplits() {
  const [batterSplitsRaw, pitcherSplitsRaw] = await Promise.all([
    loadCsv(DATA_FILES.batterSplits, true, OPTIONAL_TIMEOUT_MS),
    loadCsv(DATA_FILES.pitcherSplits, true, OPTIONAL_TIMEOUT_MS),
  ]);

  if (!batterSplitsRaw.length && !pitcherSplitsRaw.length) return;
  state.batters = mergeBatterSplits(state.batters, batterSplitsRaw).map(addBatterScores);
  state.pitchers = mergePitcherSplits(state.pitchers, pitcherSplitsRaw).map(addPitcherScores);
  state.splitsReady = true;
  state.splitDate = maxDateFromRows(batterSplitsRaw);
  addQualificationFlags(state.batters, state.pitchers);
  render();
}

async function hydrateRecent() {
  const [recentBattersRaw, recentStealsRaw, recentPitchersRaw] = await Promise.all([
    loadCsv(DATA_FILES.recentBatters, true, OPTIONAL_TIMEOUT_MS),
    loadCsv(DATA_FILES.recentSteals, true, OPTIONAL_TIMEOUT_MS),
    loadCsv(DATA_FILES.recentPitchers, true, OPTIONAL_TIMEOUT_MS),
  ]);

  state.recentBatters = mergeRecentSteals(normalizeRecentBatterRows(recentBattersRaw), recentStealsRaw);
  state.recentPitchers = normalizeInsightRows(dedupeTransferredPitchers(recentPitchersRaw.map(normalizePitcherRow), state.indexes));
  state.recentReady = true;
  state.recentAvailable = state.recentBatters.length > 0 || state.recentPitchers.length > 0;
  state.recentDate = [maxDateFromRows(recentBattersRaw), maxDateFromRows(recentPitchersRaw), maxDateFromRows(recentStealsRaw)]
    .filter(Boolean)
    .sort()
    .at(-1) || "";
  renderRecentForm();
  renderDataStatus();
}

async function boot() {
  try {
    if (window.performance?.mark) performance.mark("player-lens-boot-start");
    const [battersRaw, pitchersRaw, masterRaw] = await Promise.all([
      loadCsv(DATA_FILES.batters, false, CORE_TIMEOUT_MS),
      loadCsv(DATA_FILES.pitchers, false, CORE_TIMEOUT_MS),
      loadCsv(DATA_FILES.master, false, CORE_TIMEOUT_MS),
    ]);

    state.directory = PlayerDirectory.create(masterRaw, season.year, shortTeam);
    if (season.year === 2027 && !battersRaw.length && !pitchersRaw.length) {
      setStatus("2027年・公開待ち");
      state.waiting = true;
      const controls = document.querySelector(".home-ranking-controls");
      season.showWaiting(document.querySelector("main"), "2027年の打者・投手成績は公開待ちです。2026年の確定成績は年度を切り替えて確認できます。");
      if (state.directory.people.length) {
        document.querySelector("main").prepend(controls);
        controls.querySelector("h2").textContent = "選手名簿から探す";
        controls.querySelector(".control-heading a").hidden = true;
        renderTeamFilter();
        renderDirectory();
      }
      return;
    }
    state.indexes = buildMasterIndexes(masterRaw);
    state.query = els.searchInput?.value || "";
    state.batters = enrichRows(battersRaw, state.indexes).map(addBatterScores);
    const normalizedPitchers = dedupeTransferredPitchers(pitchersRaw.map(normalizePitcherRow), state.indexes);
    state.pitchers = enrichRows(normalizedPitchers, state.indexes).map(addPitcherScores);
    state.coreDate = maxDateFromRows(pitchersRaw);
    addQualificationFlags(state.batters, state.pitchers);

    if (season.year === 2027 && !state.batters.length && state.pitchers.length) state.rankingId = "pitcher-overall";
    renderTeamFilter();
    render();
    setStatus(`${season.year}年データ`);

    if (window.performance?.mark && window.performance?.measure) {
      performance.mark("player-lens-core-ready");
      performance.measure("player-lens-core-ready-ms", "player-lens-boot-start", "player-lens-core-ready");
    }

    state.splitsPromise = hydrateSplits().catch((error) => console.warn("Split data update failed:", error));
    state.recentPromise = hydrateRecent().catch((error) => {
      state.recentReady = true;
      state.recentAvailable = false;
      renderRecentForm();
      console.warn("Recent data update failed:", error);
    });
  } catch (error) {
    setStatus("データ表示エラー", "error");
    if (els.rankingBody) {
      els.rankingBody.innerHTML = `<tr><td colspan="12" class="empty-state">${escapeHtml(error.message)}</td></tr>`;
    }
    if (els.dailyFocus) {
      els.dailyFocus.innerHTML = '<article class="content-card"><a href="./teams">球団別データを見る</a></article>';
    }
  }
}

if (els.leagueFilter) {
  els.leagueFilter.addEventListener("change", (event) => {
    state.league = event.target.value;
    state.selectedKey = "";
    renderTeamFilter();
    render();
  });
}

if (els.teamFilter) {
  els.teamFilter.addEventListener("change", (event) => {
    state.team = event.target.value;
    state.selectedKey = "";
    render();
  });
}

if (els.searchInput) {
  els.searchInput.addEventListener("input", (event) => {
    state.query = event.target.value;
    state.selectedKey = "";
    render();
  });
}

void boot();
