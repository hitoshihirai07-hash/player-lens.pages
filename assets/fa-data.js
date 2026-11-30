/* FA / protected-list CSV helpers. No server or cookie dependency. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlayerLensFAData = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = v => String(v ?? '').normalize('NFKC').replace(/\s/g, '').toLowerCase();
  // NPB 12球団の正式名・短縮名・既存site-data.js準拠スラッグの相互変換テーブル
  const TEAMS = [
    { full: '読売ジャイアンツ', short: '巨人', slug: 'giants', aliases: ['読売', 'yomiuri'] },
    { full: '阪神タイガース', short: '阪神', slug: 'tigers', aliases: ['hanshin'] },
    { full: '横浜DeNAベイスターズ', short: 'DeNA', slug: 'baystars', aliases: ['dena', '横浜', '横浜dena'] },
    { full: '広島東洋カープ', short: '広島', slug: 'carp', aliases: ['hiroshima'] },
    { full: '中日ドラゴンズ', short: '中日', slug: 'dragons', aliases: ['chunichi'] },
    { full: '東京ヤクルトスワローズ', short: 'ヤクルト', slug: 'swallows', aliases: ['東京ヤクルト', 'yakult'] },
    { full: '福岡ソフトバンクホークス', short: 'ソフトバンク', slug: 'hawks', aliases: ['softbank', '福岡ソフトバンク'] },
    { full: '北海道日本ハムファイターズ', short: '日本ハム', slug: 'fighters', aliases: ['日ハム', 'nipponham', '北海道日本ハム'] },
    { full: 'オリックス・バファローズ', short: 'オリックス', slug: 'buffaloes', aliases: ['orix'] },
    { full: '埼玉西武ライオンズ', short: '西武', slug: 'lions', aliases: ['埼玉西武', 'seibu'] },
    { full: '東北楽天ゴールデンイーグルス', short: '楽天', slug: 'eagles', aliases: ['東北楽天', 'rakuten'] },
    { full: '千葉ロッテマリーンズ', short: 'ロッテ', slug: 'marines', aliases: ['千葉ロッテ', 'lotte'] }
  ];
  const TEAM_LOOKUP = new Map();
  TEAMS.forEach(t => {
    [t.full, t.short, t.slug, ...t.aliases].forEach(k => TEAM_LOOKUP.set(norm(k), t));
  });
  const teamMeta = value => TEAM_LOOKUP.get(norm(value)) || null;
  const resolveTeamName = value => teamMeta(value)?.full || '';
  const teamSlug = value => teamMeta(value)?.slug || '';
  const teamShortName = value => teamMeta(value)?.short || '';
  function parseCsv(text) {
    const rows=[]; let line=[],cell='',quote=false;
    const input=String(text).replace(/^\uFEFF/,'');
    for(let i=0;i<input.length;i++){
      const c=input[i];
      if(c==='"'){
        if(quote&&input[i+1]==='"'){cell+='"';i++;}
        else if(quote){quote=false;}
        else if(cell===''){quote=true;}
        else throw new Error('CSVの引用符の位置が不正です。');
      } else if(c===','&&!quote){line.push(cell);cell='';}
      else if((c==='\n'||c==='\r')&&!quote){
        if(c==='\r'&&input[i+1]==='\n')i++;
        line.push(cell);if(line.some(v=>v.trim()))rows.push(line);
        line=[];cell='';
      }else{cell+=c;}
    }
    if(quote)throw new Error('CSVの引用符が閉じていません。');
    line.push(cell);if(line.some(v=>v.trim()))rows.push(line);
    const headers=(rows.shift()||[]).map(v=>v.trim());
    return {headers,rows:rows.map(line=>Object.fromEntries(headers.map((h,i)=>[h,line[i]??''])))};
  }
  function requireColumns(parsed,names) {
    const missing=names.filter(name=>!parsed.headers.includes(name));
    if(missing.length)throw new Error('必要な項目がありません：'+missing.join('、'));
    return parsed.rows;
  }
  async function loadCsv(path,required) {
    const response=await fetch(new URL(path,document.baseURI),{cache:'no-store'});
    if(!response.ok)throw new Error('データを取得できません（'+response.status+'）');
    return requireColumns(parseCsv(await response.text()),required);
  }
  return {parseCsv,requireColumns,loadCsv,esc,norm,resolveTeamName,teamSlug,teamShortName};
});