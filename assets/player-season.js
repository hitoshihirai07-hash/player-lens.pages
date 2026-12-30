(function () {
  'use strict';
  const D = window.PlayerLensData;
  const farm = window.PlayerLensFarm;
  const {year} = window.PlayerLensSeason;
  const esc = D.escapeHtml;
  const number = v => farm.number(v);
  const played = (row, batter) => number(row?.[batter ? '試合' : '登板']) > 0;
  const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  function waiting(level) {
    // The farm opens separately. Do not infer its opening day from the first team.
    const before = level === '一軍' ? year === 2027 && today() < '2027-03-26' : today() < year + '-01-01';
    return before ? level + '公式戦の開幕前です。' : level + '成績は集計待ちです。';
  }
  function noGames(level, batter) {
    return '今季の' + level + (batter ? '出場' : '登板') + '記録はありません。';
  }
  function firstState(rows, directory, person, batter, failed) {
    const teamRows = rows.filter(r => r.チーム === person.チーム);
    const matches = teamRows.filter(r => directory.match(person, r));
    const row = matches[0];
    if (failed) return {message:'一軍成績を取得できませんでした。'};
    if (matches.length > 1 || (!row && teamRows.some(r => directory.find(r.チーム, r.選手名) === person))) {
      return {message:'一軍の選手情報を照合中です。'};
    }
    if (played(row, batter)) return {row};
    if (!batter && /へ移籍/.test(person.備考) && rows.some(r => r.移籍選手 && r.選手名 === person.選手名)) {
      return {message:'一軍の年間投手成績は移籍先のページで確認できます。'};
    }
    return {message:teamRows.some(r => played(r, batter)) ? noGames('一軍', batter) : waiting('一軍')};
  }

  // Only this player's category is needed. Standings and the other CSV may arrive later.
  async function loadFarm(batter) {
    const file = './data/farm/farm_' + (batter ? 'batter' : 'pitcher') + '_stats_' + year + '.csv';
    try {
      const response = await fetch(file, {cache:'no-store', signal:AbortSignal.timeout(9000)});
      if (response.status === 404) return {message:waiting('二軍')};
      if (!response.ok) throw new Error('farm');
      const text = await response.text();
      if (!text.trim() || /^\s*</.test(text)) return {message:waiting('二軍')};
      const all = farm.parseCsv(text);
      const fields = ['球団','年度','選手', ...(batter ? ['試合','打席','最終出場日'] : ['登板','投球回','最終登板日'])];
      if (all.length && fields.some(k => !(k in all[0]))) throw new Error('schema');
      const rows = all.filter(r => Number(r.年度) === year && r.選手 && r.球団);
      return rows.length ? {rows} : {message:waiting('二軍')};
    } catch {
      return {message:'二軍成績を取得できませんでした。'};
    }
  }
  function farmState(source, directory, person, batter) {
    if (!source.rows) return source;
    const teamRows = source.rows.filter(r => farm.normalizeTeam(r.球団) === person.チーム);
    const matches = teamRows.filter(r => directory.match(person, r));
    const row = matches[0];
    if (matches.length > 1 || (!row && teamRows.some(r => directory.find(r.球団, r.選手) === person))) {
      return {message:'二軍の選手情報を照合中です。'};
    }
    if (!played(row, batter)) {
      return {message:teamRows.some(r => played(r, batter)) ? noGames('二軍', batter) : waiting('二軍')};
    }
    const metrics = batter ? farm.batterMetrics(row) : farm.pitcherMetrics(row);
    const score = batter ? farm.batterScore(metrics) : farm.pitcherScore(metrics);
    const date = String(row.最終出場日 || row.最終登板日 || '').replace(/[.\/]/g, '-');
    if (date && !date.startsWith(year + '-')) return {message:waiting('二軍')};
    return {row:{...row, OPS:metrics.ops, 'K/9':metrics.k9, 与四球:row.四球}, date, score};
  }

  function value(row, field) {
    const v = number(row[field]);
    if (v === null) return '—';
    if (['打率','OPS','出塁率','長打率'].includes(field)) return v.toFixed(3).replace(/^0\./,'.');
    if (['防御率','K/9'].includes(field)) return v.toFixed(2);
    if (field === '投球回') {
      const outs = farm.inningsToOuts(row[field]);
      return outs === null ? '—' : Math.floor(outs / 3) + ['','⅓','⅔'][outs % 3];
    }
    return String(v);
  }
  function summary(first, second, batter) {
    const columns = [['一軍', first], ['二軍', second]];
    const active = columns.filter(([,s]) => s.row);
    const fields = batter ? ['試合','打席','打率','安打','本塁打','打点','盗塁','出塁率','長打率','OPS']
      : ['登板','勝','敗','防御率','投球回','奪三振','与四球','K/9'];
    const notes = columns.filter(([,s]) => s.message).map(([,s]) => '<p class="level-note">' + esc(s.message) + '</p>').join('');
    if (!active.length) return notes;
    const header = active.map(([label]) => '<th scope="col">' + label + '</th>').join('');
    const rows = fields.map(field => {
      const entries = active.map(([,s]) => value(s.row, field));
      if (entries.every(v => v === '—')) return '';
      return '<tr><th scope="row">' + (field === 'K/9' ? '奪三振率' : field) + '</th>' +
        entries.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>';
    }).join('');
    const last = second.date ? '<p class="farm-last">二軍最終' + (batter ? '出場' : '登板') + '日　<strong>' +
      esc(second.date.replaceAll('-', '/')) + '</strong></p>' : '';
    const scores = active.filter(([,s]) => number(s.score) !== null).map(([label,s]) =>
      '<div><span>' + label + 'スコア</span><strong>' + number(s.score).toFixed(1) + '</strong></div>').join('');
    return notes + '<table class="level-table" aria-label="公式戦の主要成績"><thead><tr><th scope="col">項目</th>' +
      header + '</tr></thead><tbody>' + rows + '</tbody></table>' + last +
      (scores ? '<div class="level-scores">' + scores + '</div><p class="small-note">Player Lens独自の評価です。一軍と二軍で計算方法が異なります。</p>' : '');
  }
  window.PlayerSeasonStats = {firstState, loadFarm, farmState, summary};
})();
