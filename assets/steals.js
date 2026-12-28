(function () {
  "use strict";
  const D = window.PlayerLensData;
  const S = window.PlayerLensSteals;
  const esc = D.escapeHtml;
  const keys = Object.keys(S.labels);
  const get = id => document.getElementById(id);
  const year = get("year"), league = get("league"), team = get("team");
  const minimum = get("minimum"), search = get("search");
  const current = document.querySelector('.site-nav [aria-current="page"]');
  function showCurrentPage() {
    if (!current) return;
    const nav = current.parentElement;
    nav.scrollLeft = current.offsetLeft + (current.offsetWidth - nav.clientWidth) / 2;
  }
  showCurrentPage();
  window.addEventListener("resize", showCurrentPage);
  const params = new URLSearchParams(location.search);
  const normalize = name => name.normalize("NFKC").replace(/\s/g, "").toLowerCase();
  let players = [];
  let view = params.get("view") === "team" ? "team" : "player";
  let metric = keys.includes(params.get("metric")) ? params.get("metric") : "success";

  function selectIfValid(select, value) {
    if (Array.from(select.options).some(o => o.value === value)) select.value = value;
  }

  function refreshTeams(selected) {
    const teams = Object.keys(D.TEAM_TO_FULL).filter(t => !league.value || D.leagueOfTeam(t) === league.value);
    team.replaceChildren(new Option(`全${teams.length}球団`, ""), ...teams.map(t => new Option(t, t)));
    selectIfValid(team, selected);
  }

  function updateUrl() {
    const query = new URLSearchParams({ year: year.value, view, metric });
    if (league.value) query.set("league", league.value);
    if (view === "player") {
      if (team.value) query.set("team", team.value);
      query.set("min", minimum.value);
      if (search.value) query.set("name", search.value);
    }
    history.replaceState(null, "", "?" + query.toString());
  }

  function teamRows(rows) {
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.チーム)) groups.set(row.チーム, []);
      groups.get(row.チーム).push(row);
    }
    return Array.from(groups, ([club, members]) => ({
      チーム: club, league: D.leagueOfTeam(club), ...S.total(members)
    }));
  }

  function tableRow(row, byTeam) {
    const label = byTeam ? row.チーム : row.選手名;
    const detail = byTeam ? row.league + "・リーグ" : row.チーム;
    const href = byTeam ? D.teamUrl(row.チーム) : D.playerUrl(row, "batter");
    const values = keys.map(key => `<td${key === metric ? ' class="active-stat"' : ""}>${S.format(row, key)}</td>`).join("");
    return `<tr>
      <td><span class="place${row.position <= 3 ? " leading" : ""}">${row.position}</span></td>
      <td><a href="${esc(href)}">${esc(label)}</a><small>${esc(detail)}</small></td>
      <td class="affiliation">${esc(detail)}</td>${values}
    </tr>`;
  }

  function render() {
    if (!players.length) return;
    const byTeam = view === "team";
    for (const control of [team, minimum, search]) control.parentElement.hidden = byTeam;
    for (const [group, selected] of [["views", view], ["metrics", metric]]) {
      get(group).querySelectorAll("button").forEach(button => {
        button.setAttribute("aria-pressed", String(button.value === selected));
      });
    }

    const scoped = players.filter(row => (!league.value || row.league === league.value) &&
      (byTeam || !team.value || row.チーム === team.value));
    const scope = (!byTeam && team.value) || (league.value ? league.value + "・リーグ" : "全12球団");
    get("scope").textContent = scope + "の合計";
    const totals = S.total(scoped);
    get("totals").innerHTML = keys.map(key =>
      `<article class="summary-card"><span>盗塁${S.labels[key]}</span><strong>${S.format(totals, key)}</strong></article>`
    ).join("");

    const ranked = S.rank(byTeam ? teamRows(scoped) : scoped, metric, byTeam ? 1 : Number(minimum.value));
    const term = byTeam ? "" : normalize(search.value);
    const visible = term ? ranked.filter(row => normalize(row.選手名).includes(term)) : ranked;
    get("heading").textContent = (byTeam ? "球団別 " : "") + "盗塁" + S.labels[metric] + "ランキング";
    get("count").textContent = (term ? visible.length + "人 / " : "") + ranked.length + (byTeam ? "球団" : "人");
    get("rule").textContent = byTeam
      ? "各球団の全選手を集計しています。球団名からチームページを開けます。"
      : `${scope}で${minimum.value}企図以上の選手が対象です。選手名で検索しても順位は変わりません。`;
    get("head").innerHTML = `<tr><th scope="col">順位</th><th scope="col">${byTeam ? "球団" : "選手"}</th>
      <th scope="col" class="affiliation">${byTeam ? "リーグ" : "球団"}</th>` +
      keys.map(key => `<th scope="col"${key === metric ? ' aria-sort="descending"' : ""}>${S.labels[key]}</th>`).join("") + "</tr>";
    get("rows").innerHTML = visible.map(row => tableRow(row, byTeam)).join("");
    get("message").hidden = visible.length > 0;
    get("message").textContent = visible.length ? "" : "該当する記録がありません。最低企図数や絞り込み条件を変更してください。";
    updateUrl();
  }

  async function load() {
    players = [];
    get("count").textContent = "データ読込中";
    try {
      players = await S.load(year.value);
      if (!players.length) {
        get("count").textContent = "公開待ち";
        get("message").textContent = window.PlayerLensSeason.waiting;
        get("message").hidden = false;
        get("rows").replaceChildren();
        return;
      }
      render();
    } catch (error) {
      get("count").textContent = "読込エラー";
      get("totals").replaceChildren();
      get("rows").replaceChildren();
      get("message").textContent = "盗塁成績を読み込めませんでした。時間をおいて再読み込みしてください。";
      get("message").hidden = false;
      console.error(error);
    }
  }

  selectIfValid(year, params.get("year"));
  selectIfValid(league, params.get("league"));
  refreshTeams(params.get("team"));
  minimum.value = String(S.defaultMinimum(metric));
  selectIfValid(minimum, params.get("min"));
  search.value = params.get("name") || "";

  get("views").querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    view = button.value;
    render();
  }));
  get("metrics").querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    if (button.value === metric) return;
    if (button.value === "rate" || metric === "rate") minimum.value = String(S.defaultMinimum(button.value));
    metric = button.value;
    render();
  }));
  get("reset").addEventListener("click", () => {
    league.value = "";
    refreshTeams("");
    minimum.value = String(S.defaultMinimum(metric));
    search.value = "";
    render();
  });
  league.addEventListener("change", () => { refreshTeams(""); render(); });
  year.addEventListener("change", () => {
    const url = new URL(location.href);
    url.searchParams.set("year", year.value);
    location.assign(url.href);
  });
  if (D.year === 2027) document.querySelector('a[href*="bis/2026/stats"]')?.closest("p")?.remove();
  team.addEventListener("change", render);
  minimum.addEventListener("change", render);
  search.addEventListener("input", render);
  load();
})();
