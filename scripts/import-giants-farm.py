"""巨人2軍成績の3タブをCSVで書き出し、リポジトリのルートから実行。
python3 scripts/import-giants-farm.py 2026 スタメン一覧.csv 試合毎の成績.csv 選手管理.csv
入力は対象年度のファーム公式戦のみ。見出しは順に4, 4, 1行目。
出力は全件置換。未確定・不整合があれば既存CSVを変更しない。
"""
import csv
import datetime
import re
import sys
from collections import Counter
from pathlib import Path

CODES = dict(zip('a b c d db e f h l m s t v'.split(),
    'オイシックス新潟アルビレックスBC オリックス・バファローズ 広島東洋カープ 中日ドラゴンズ 横浜DeNAベイスターズ 東北楽天ゴールデンイーグルス 北海道日本ハムファイターズ 福岡ソフトバンクホークス 埼玉西武ライオンズ 千葉ロッテマリーンズ 東京ヤクルトスワローズ 阪神タイガース ハヤテベンチャーズ静岡'.split()))
# NPB試合結果で確認した、スタメン一覧側の球場名の文字欠け。
STADIUM = {'2026/0430/e-g-05':'利府', '2026/0630/s-g-04':'戸田',
           '2026/0829/db-g-13':'平塚', '2026/0830/db-g-14':'平塚'}

def read(path, skip=3):
    with open(path, encoding='utf-8-sig', newline='') as f:
        for _ in range(skip):
            next(f)
        for row in csv.DictReader(f):
            if any(row.values()):
                yield row

def check(ok, msg):
    if not ok:
        raise ValueError(msg)

def compact(value):
    return ''.join(value.split())

def build(year, lineup, logs, roster):
    players = {}
    for r in roster:
        if r['球団名'] != '読売ジャイアンツ' or r['ポジション'] != '投手':
            continue
        name = compact(r['選手名'])
        check(name not in players, '同名要確認 '+name)
        players[name] = (r['ID'], r['選手名'])
    games, starts, seen, rows, used = {}, Counter(), set(), [], {}
    for r in lineup:
        key = r['試合ID']
        date = datetime.date.fromisoformat(r['試合日'])
        m = re.fullmatch(date.strftime('%Y/%m%d/') + r'([a-z]+)-([a-z]+)-\d+', key)
        check(m and date.year == year and key not in games, key)
        home, away = m.groups()
        check(r['ホーム/ビジター'] in ('ホーム','ビジター'), key)
        team, opp = (home,away) if r['ホーム/ビジター']=='ホーム' else (away,home)
        check(team=='g' and CODES[opp]==r['相手'] and r['結果'] in ('勝','敗','分'), key)
        stadium = compact(r['球場'])
        if key in STADIUM:
            check(stadium and STADIUM[key].startswith(stadium), key)
            stadium = STADIUM[key]
        check(len(stadium)>1, '球場要確認 '+key)
        games[key] = (r,stadium)
    for p in logs:
        if p['区分']!='投手':
            continue
        key = p['試合ID']
        r, stadium = games[key]
        check(all(r[k]==p[k] for k in ('試合日','相手','ホーム/ビジター','結果','巨人得点','相手得点')), key)
        check(compact(p['球場']) and stadium.startswith(compact(p['球場'])), key)
        pid, name = players[compact(p['選手'])]
        check(re.fullmatch('[0-9]{8}',pid) and used.setdefault(pid,name)==name, name)
        check((key,pid) not in seen and p['先発'] in ('○','',None), key+' '+name)
        seen.add((key,pid))
        starter = p['先発']=='○'
        if starter:
            check(compact(name)==compact(r['先発投手']), key+' 先発相違')
            starts[key]+=1
        rows.append([year,r['試合日'],key,'2軍','巨人',r['相手'],r['ホーム/ビジター'],stadium,
                     pid,name,'先発' if starter else '救援','終了'])
    check(games and starts==Counter(games.keys()), '先発の過不足')
    if year==2026:
        check((len(games),len(rows),len(used))==(124,532,40), '2026年の件数不一致')
    return sorted(rows,key=lambda x:(x[1],x[2],x[10]!='先発',x[8]))

if __name__=='__main__':
    _, season, lineup, logs, roster = sys.argv
    year = int(season)
    rows = build(year,read(lineup),read(logs),read(roster,0))
    folder = Path('data') if year==2026 else Path('data')/str(year)
    folder.mkdir(parents=True,exist_ok=True)
    out = folder/'farm_pitching_games.csv'
    tmp = out.with_suffix('.tmp')
    with tmp.open('w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow('シーズン 試合日 公式試合ID 軍 球団 相手球団 ホーム／ビジター 球場 投手ID 投手名 役割 試合状態'.split())
        w.writerows(rows)
    tmp.replace(out)
    print(out,len(rows),Counter(x[10] for x in rows))
