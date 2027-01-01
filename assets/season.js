// The original URLs are the 2026 archive. Season selection is URL-local, never global storage.
(function () {
  "use strict";
  const current = new URL(location.href);
  const year = current.searchParams.get("year") === "2027" ? 2027 : 2026;
  const root = new URL("../", document.currentScript.src);
  const pages = new Set([
    "", "index", "articles", "award-race", "batter-streaks", "central-league-watch", "data-question",
    "defense", "insights", "interleague", "interleague-watch", "monthly-stats", "opponent-watch",
    "outfield-ranking", "pacific-league-watch", "pennant-race", "pitcher-usage", "player", "position-ranking",
    "qualified-players", "recent-form", "rookie-watch", "roster", "rotation", "standings", "starter-battery",
    "starting-lineup", "steals", "team", "teams", "updates"
  ]);
  function route(url) {
    return url.pathname.slice(root.pathname.length).replace(/\.html$/, "").replace(/\/$/, "");
  }
  const page = route(current);
  // All season files, even those without a year in their names, stay in the same directory.
  function csvPath(path) {
    if (year === 2026) return path;
    return path.replace(/(^|\/)data\/([^/]+\.csv)$/, (_, prefix, file) =>
      prefix + "data/" + year + "/" + file.replace(/^2026(?=stats|_)/, String(year)));
  }

  // Use today's birthday cutoff during the season. Past seasons stop aging at Dec 31.
  const jst = new Date(Date.now() + 9 * 3600 * 1000);
  const asOf = year === jst.getUTCFullYear()
    ? new Date(year, jst.getUTCMonth(), jst.getUTCDate())
    : new Date(year, 11, 31);
  const missing = new Set();
  function unavailable(path) {
    missing.add(csvPath(path).split("/").pop());
    return [];
  }

  async function read(path, parse, optional = false, options = {}) {
    const response = await fetch(csvPath(path), {cache: "no-store", ...options});
    if (!response.ok) {
      if (year === 2027 && response.status === 404) return unavailable(path);
      if (optional) return [];
      throw new Error("データを読み込めませんでした。");
    }
    const text = await response.text();
    // A static host may serve the HTML error page with status 200.
    if (/^\s*</.test(text) || !text.trim()) return unavailable(path);
    const rows = parse(text);
    if (year === 2026) return rows;
    const selected = rows.filter(row => {
      const season = String(row["シーズン"] || row["年度"] || row["年"] || "").trim();
      if (/^20\d{2}/.test(season) && !season.startsWith(String(year))) return false;
      const date = String(row["試合日"] || row["更新基準日"] || row["更新日"] || row["更新日時"] || "").trim();
      return !/^20\d{2}[/年.-]/.test(date) || date.startsWith(String(year));
    });
    if (!selected.length) return unavailable(path);
    missing.delete(csvPath(path).split("/").pop());
    return selected;
  }

  const waiting = year + "年のデータはまだ届いていません。";
  function showWaiting(container, message = waiting) {
    const p = document.createElement("p");
    p.className = "content-card season-wait";
    p.setAttribute("role", "status");
    p.textContent = message;
    container.replaceChildren(p);
  }

  function withYear(href) {
    if (year === 2026) return href;
    const url = new URL(href, location.href);
    url.searchParams.set("year", year);
    return url.pathname + url.search + url.hash;
  }

  window.PlayerLensSeason = Object.freeze({ year, asOf, csvPath, read, waiting, showWaiting, withYear,
    isMissing: path => missing.has(path.split("/").pop()) });

  function switchUrl(target) {
    const url = new URL(location.href);
    if (target === 2026) url.searchParams.delete("year");
    else url.searchParams.set("year", target);
    // Filters identifying a date must not restrict the new year to the old season.
    for (const key of ["date", "month"]) {
      const value = url.searchParams.get(key);
      if (/^20\d\d[-/]/.test(value || "")) url.searchParams.delete(key);
    }
    return url.pathname + url.search + url.hash;
  }

  function addSwitch() {
    const nav = document.querySelector(".site-nav");
    if (!nav || page === "steals") return;
    const box = document.createElement("div");
    box.className = "season-strip";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "成績の年度");
    const label = document.createElement("span");
    label.textContent = "表示年度";
    box.append(label);
    for (const option of [2026, 2027]) {
      const link = document.createElement("a");
      link.textContent = option + "年";
      link.href = switchUrl(option);
      link.dataset.season = option;
      if (year === option) link.setAttribute("aria-current", "page");
      link.addEventListener("click", () => { link.href = switchUrl(option); });
      box.append(link);
    }
    nav.before(box);
  }

  // Keep campaign articles, the farm, the draft and international tournaments on their own calendars.
  function updateLink(link) {
    const raw = link.getAttribute("href");
    if (page === "updates" && link.closest("main")) return;
    if (!raw || raw.startsWith("#") || link.hasAttribute("data-season")) return;
    if (!link.matches("a[href]")) return;
    const url = new URL(raw, location.href);
    if (url.origin !== current.origin || !url.pathname.startsWith(root.pathname) || url.searchParams.has("year")) return;
    const dest = route(url);
    if (pages.has(dest) || dest.startsWith("teams/") || dest === "career") link.setAttribute("href", withYear(raw));
  }

  function updateLabels() {
    if (page === "updates") return; // Dated changelog entries are historical.
    const replace = text => text.replace(/\b2026(?!\d|年\d+月)/g, year);
    document.title = replace(document.title);
    for (const meta of document.querySelectorAll('meta[name="description"],meta[property$=":title"],meta[property$=":description"],meta[name^="twitter:description"],meta[name="twitter:title"]')) {
      meta.content = replace(meta.content);
    }
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const schema = JSON.parse(script.textContent);
        for (const key of ["name", "description", "headline"]) {
          if (typeof schema[key] === "string") schema[key] = replace(schema[key]);
        }
        script.textContent = JSON.stringify(schema);
      } catch { /* Non-season metadata remains unchanged. */ }
    }
    for (const el of document.querySelectorAll("[data-season-copy]")) {
      for (const child of el.childNodes) if (child.nodeType === Node.TEXT_NODE) child.data = replace(child.data);
    }
  }

  addSwitch();
  if (year === 2026) return;
  updateLabels();
  document.querySelectorAll("a[href]").forEach(updateLink);
  // Players, stat filters and team cards are rendered again after each user action.
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "attributes") updateLink(record.target);
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches("a[href]")) updateLink(node);
        node.querySelectorAll("a[href]").forEach(updateLink);
      }
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
})();
