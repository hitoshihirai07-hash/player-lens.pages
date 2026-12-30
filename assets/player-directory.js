// Season-specific, team-scoped identities. A player may have rows for two clubs.
(function (root) {
  'use strict';
  const key = s => String(s ?? '').normalize('NFKC').replace(/[\s・]/g, '').toLowerCase();
  // Verified against NPB 63565150 / 31935159 and the 2026 roster.
  function nameKey(name, team, year) {
    const value = key(name);
    if (Number(year) === 2026 && team === 'ソフトバンク') {
      if (value === '張峻瑋') return '張峻ウェイ';
      if (value === '佐倉俠史朗') return '佐倉侠史朗';
    }
    return value;
  }
  const idOf = row => String(row.選手ID || row.ID || '').trim();
  function create(rows, year, shortTeam) {
    const people = [];
    const byClub = new Map();
    const token = (team, name) => team + '|' + nameKey(name, team, year);
    for (const raw of rows) {
      const team = shortTeam(raw.球団名 || raw.チーム);
      const name = String(raw.投手 || raw.選手名 || '').trim();
      if (!team || !name || (raw.年度 && Number(raw.年度) !== year)) continue;
      const person = { ...raw, チーム: team, 選手名: name, type: raw.ポジション === '投手' ? 'pitcher' : 'batter' };
      people.push(person);
      const k = token(team, name);
      if (!byClub.has(k)) byClub.set(k, []);
      byClub.get(k).push(person);
    }
    function find(team, name) {
      const matches = team ? byClub.get(token(shortTeam(team), name))
        : people.filter(p => token(p.チーム, p.選手名) === token(p.チーム, name));
      return matches?.length === 1 ? matches[0] : null;
    }
    function match(person, row) {
      const club = shortTeam(row.チーム || row.球団 || row.球団名);
      return (!row.年度 || Number(row.年度) === year)
        && club === person.チーム && find(club, row.選手名 || row.選手) === person
        && (!idOf(person) || !idOf(row) || idOf(person) === idOf(row));
    }
    function search(query) {
      return people.filter(p => key(p.選手名).includes(key(query)) ||
        nameKey(p.選手名, p.チーム, year).includes(nameKey(query, p.チーム, year)));
    }
    return {people, find, match, search};
  }

  function links(directory, players, makeUrl, escape, showClub) {
    return '<div class="directory-links">' + players.map(p => {
      const name = escape(p.選手名);
      const detail = [showClub ? p.チーム : '', p['No.'] ? '#' + p['No.'] : '',
        showClub ? p.ポジション : '', p.区分, /へ移籍/.test(p.備考) ? '移籍前' : ''].filter(Boolean).join(' · ');
      const label = '<strong>' + name + '</strong><small>' + escape(detail) + '</small>';
      return directory.find(p.チーム, p.選手名) === p
        ? '<a href="' + escape(makeUrl(p, p.type)) + '">' + label + '</a>'
        : '<span>' + label + '</span>';
    }).join('') + '</div>';
  }
  const api = {create, links, key};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlayerDirectory = api;
})(typeof window === 'undefined' ? globalThis : window);
