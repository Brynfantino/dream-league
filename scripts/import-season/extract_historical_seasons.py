# Requires season xlsx under UPLOADS (see SEASONS[].file).
# Also keeps Cup tab GF/GA on ties (home_gf/home_ga/away_gf/away_ga).
# Write comprehensive multi-season extract + seed generator
import openpyxl, json, re
from pathlib import Path
from collections import defaultdict, OrderedDict, Counter
from datetime import datetime, date

ROOT = Path('/agent/repos/dream-league/scripts/import-season')
UPLOADS = Path('/home/ubuntu/.cursor/projects/agent-repos-dream-league/uploads')

SEASONS = [
  {
    'name': '2020/2021', 'label': 'Dream League 2020/21', 'slug': '2020-21',
    'starts_on': '2020-08-01', 'ends_on': '2021-05-31',
    'file': UPLOADS/'DreamLeague20-21_5009.xlsx',
    'placeholders': {'I ROBOT', 'ROBOTICS ANONYMOUS'},
  },
  {
    'name': '2021/2022', 'label': 'Dream League 2021/22', 'slug': '2021-22',
    'starts_on': '2021-08-01', 'ends_on': '2022-05-31',
    'file': UPLOADS/'DreamLeague21-22_ed31.xlsx',
    'placeholders': {'I ROBOT', 'ROBOTICS ANONYMOUS'},
  },
  {
    'name': '2022/2023', 'label': 'Dream League 2022/23', 'slug': '2022-23',
    'starts_on': '2022-08-01', 'ends_on': '2023-05-31',
    'file': UPLOADS/'DreamLeague22-23_992a.xlsx',
    'placeholders': {'I ROBOT', 'ROBOTICS ANONYMOUS'},
  },
  {
    'name': '2023/2024', 'label': 'Dream League 2023/24', 'slug': '2023-24',
    'starts_on': '2023-08-01', 'ends_on': '2024-05-31',
    'file': UPLOADS/'DreamLeague23-24_05d0.xlsx',
    'placeholders': {'I ROBOT', 'ROBOTICS ANONYMOUS'},
  },
  {
    'name': '2024/2025', 'label': 'Dream League 2024/25', 'slug': '2024-25',
    'starts_on': '2024-08-01', 'ends_on': '2025-05-31',
    'file': UPLOADS/'DreamLeague24-25_95e7.xlsx',
    'placeholders': {'I ROBOT', 'ROBOTICS ANONYMOUS'},
  },
]

POS_MAP = {'GOALKEEPER':'GK','DEFENDER':'DEF','MIDFIELDER':'MID','FORWARD':'FWD'}

def sql_str(v):
  if v is None: return 'null'
  return "'" + str(v).replace("'", "''") + "'"

def dstr(d):
  if isinstance(d, datetime): return d.date().isoformat()
  if isinstance(d, date): return d.isoformat()
  return None

def split_managers(s):
  parts=[]
  for chunk in str(s).replace('&',',').split(','):
    p=chunk.strip()
    if p: parts.append(p)
  return parts

def parse_score_net(val):
  """Extract net points from various cup cell formats."""
  if isinstance(val, (int, float)):
    return int(val)
  if not isinstance(val, str):
    return None
  s=val.strip()
  # '(3-0) 3' or '(3-0)3'
  m=re.search(r'\)\s*([+-]?\d+)\s*$', s)
  if m: return int(m.group(1))
  # just '(3 - 0)' → compute gf-ga
  m=re.search(r'\((\d+)\s*-\s*(\d+)\)', s)
  if m: return int(m.group(1))-int(m.group(2))
  # bare number
  if re.fullmatch(r'[+-]?\d+', s): return int(s)
  return None


def parse_gf_ga(val):
  """Return (gf, ga) from a Cup tab '(GF-GA)' / '(GF - GA)' cell, else None."""
  if not isinstance(val, str):
    return None
  m = re.search(r'\(\s*(\d+)\s*-\s*(\d+)\s*\)', val)
  if not m:
    return None
  return int(m.group(1)), int(m.group(2))

def normalize_team_key(name):
  if not name: return None
  return re.sub(r'\s+', ' ', str(name).strip().upper())

# Cup aliases per season filled dynamically from table teams
def match_team(raw, dl_teams):
  if raw is None: return None
  key=normalize_team_key(raw)
  # exact
  for t in dl_teams:
    if normalize_team_key(t)==key: return t
  # common aliases
  aliases={
    'DYNAMO DURHAM': 'DURHAM DYNAMO',
    'DUGGANS DREAMERS': "DUGGAN'S DREAMERS",
    'HALF A HARPER FC': 'HALF-A-HARPER FC',
    'ONE AND A HALF HARPER FC': 'ONE AND A HALF A HARPER FC',
    'ALPEN FLAGE': 'ALPENFLAGE',
  }
  # try alias then match
  mapped=aliases.get(key, key)
  for t in dl_teams:
    if normalize_team_key(t)==mapped: return t
  # fuzzy: remove punctuation
  def slim(s): return re.sub(r'[^A-Z0-9]', '', s)
  sk=slim(key)
  for t in dl_teams:
    if slim(normalize_team_key(t))==sk: return t
  return None

def extract_season(cfg):
  wb=openpyxl.load_workbook(cfg['file'], data_only=True)
  ws=wb['Stats']
  rows=list(ws.iter_rows(min_row=1, max_col=9, values_only=True))
  headers=[]
  for i,r in enumerate(rows):
    if r[2] and isinstance(r[2],str) and r[1] in (None,'') and r[2] not in ('POSITION',) and r[3] and isinstance(r[3],str):
      headers.append(i)

  teams_out=[]; managers_map=OrderedDict(); players={}; gk_clubs=set()
  squad=[]; gk_mems=[]
  last_pos_in_block=None

  for idx,start in enumerate(headers):
    end=headers[idx+1] if idx+1<len(headers) else len(rows)
    team=rows[start][2].strip(); mgr=str(rows[start][3]).strip()
    if team in cfg['placeholders']:
      continue
    mlist=split_managers(mgr)
    teams_out.append({'team':team,'manager':mgr,'managers':mlist,'placeholder':False,'in_league_table':True})
    for m in mlist:
      managers_map.setdefault(m, []).append(team)
    last_pos_in_block=None
    for j in range(start+1, end):
      rr=rows[j]
      raw_pos=rr[1].strip().upper() if isinstance(rr[1], str) else rr[1]
      player=(rr[2] or '').strip() if rr[2] else ''
      club=rr[3].strip() if isinstance(rr[3], str) else rr[3]
      cost=rr[4]; goals=rr[5] if isinstance(rr[5],(int,float)) else 0
      g,h=rr[6],rr[7]
      source_row=j+1

      # Infer blank GK continuation rows
      if (raw_pos in (None,'') and not player and isinstance(club,str) and club
          and (cost=='TRANSFER' or isinstance(g,(datetime,date)) or g=='SOLD')
          and last_pos_in_block=='GOALKEEPER'):
        raw_pos='GOALKEEPER'

      if raw_pos not in ('GOALKEEPER','DEFENDER','MIDFIELDER','FORWARD'):
        continue
      last_pos_in_block=raw_pos

      if isinstance(g,(datetime,date)):
        how='transfer'; acquired=dstr(g)
        sold=dstr(h) if isinstance(h,(datetime,date)) else None
      elif g=='SOLD':
        how='auction'; acquired=None
        sold=dstr(h) if isinstance(h,(datetime,date)) else None
      else:
        how='auction'; acquired=None; sold=None
      status='sold' if sold else 'active'

      if raw_pos=='GOALKEEPER':
        if not club: continue
        gk_clubs.add(club)
        gk_mems.append({
          'id': f"{team}::{club}::r{source_row}", 'team':team,'manager':mgr,
          'goalkeeper_club':club,'acquired_how':how,
          'auction_cost': cost if isinstance(cost,(int,float)) else None,
          'status':status,'acquired_date':acquired,'sold_date':sold,
          'goals_against_while_owned':int(goals),'source_row':source_row
        })
      else:
        pos=POS_MAP[raw_pos]
        if not player: continue
        key=f"{player}::{club}"
        players[key]={'key':key,'name':player,'club':club,'position':pos}
        squad.append({
          'id': f"{team}::{player}::{club}::r{source_row}",
          'team':team,'manager':mgr,'player_key':key,'player_name':player,
          'club':club,'position':pos,'acquired_how':how,
          'auction_cost': cost if isinstance(cost,(int,float)) else None,
          'status':status,'acquired_date':acquired,'sold_date':sold,
          'goals_for_while_owned':int(goals),'source_row':source_row
        })

  # Table
  table=[]
  for row in wb['Table'].iter_rows(min_row=7, max_row=30, max_col=7, values_only=True):
    if row[3] and isinstance(row[1],(int,float)):
      table.append({
        'position':int(row[1]),'owner':row[2],'team':row[3],
        'points':int(row[4]),'goals_for':int(row[5]),'goals_against':int(row[6])
      })

  # Fix positions to PRD order if sheet typos (re-rank by points, GF)
  ranked=sorted(table, key=lambda t: (-t['points'], -t['goals_for'], t['team']))
  for i,t in enumerate(ranked,1):
    t['position']=i
  table=ranked

  by_gf=defaultdict(int); by_ga=defaultdict(int)
  for m in squad: by_gf[m['team']]+=m['goals_for_while_owned']
  for m in gk_mems: by_ga[m['team']]+=m['goals_against_while_owned']
  ok=0; bad=[]
  for t in table:
    gf,ga=by_gf[t['team']], by_ga[t['team']]; pts=gf-ga
    if gf==t['goals_for'] and ga==t['goals_against'] and pts==t['points']:
      ok+=1
    else:
      bad.append((t['team'], gf,ga,pts, t['goals_for'],t['goals_against'],t['points']))

  # Mark teams in table
  table_names={t['team'] for t in table}
  for t in teams_out:
    t['in_league_table']=t['team'] in table_names

  # Only keep teams that appear in table (drop orphan stats-only)
  teams_out=[t for t in teams_out if t['team'] in table_names]
  squad=[m for m in squad if m['team'] in table_names]
  gk_mems=[m for m in gk_mems if m['team'] in table_names]
  # rebuild players/gk from filtered
  players={}; gk_clubs=set()
  for m in squad:
    players[m['player_key']]={'key':m['player_key'],'name':m['player_name'],'club':m['club'],'position':m['position']}
  for m in gk_mems:
    gk_clubs.add(m['goalkeeper_club'])

  # Transfers / multi-swaps with adjacency
  outs=defaultdict(list); inns=defaultdict(list)
  for m in squad:
    if m['sold_date']: outs[(m['sold_date'], m['position'], m['team'])].append(m)
    if m['acquired_how']=='transfer' and m['acquired_date']:
      inns[(m['acquired_date'], m['position'], m['team'])].append(m)
  for m in gk_mems:
    if m['sold_date']: outs[(m['sold_date'], 'GK', m['team'])].append(m)
    if m['acquired_how']=='transfer' and m['acquired_date']:
      inns[(m['acquired_date'], 'GK', m['team'])].append(m)

  approved=[]
  clear=0; multi_buckets=0
  for k in sorted(set(outs)|set(inns)):
    o=sorted(outs.get(k,[]), key=lambda x:x['source_row'])
    i=sorted(inns.get(k,[]), key=lambda x:x['source_row'])
    if len(o)==1 and len(i)==1:
      clear+=1
    elif len(o)>0 and len(i)>0:
      multi_buckets+=1
      # adjacency: zip by sheet order among combined sequence
      # Use list-order pairing: walk merged by row, stack outs, pair with next in
      stack=[]
      seq=sorted(o+i, key=lambda x:x['source_row'])
      pairs=[]
      for item in seq:
        if item in o:
          stack.append(item)
        else:
          if stack:
            out=stack.pop(0)
            pairs.append((out,item))
          else:
            # unmatched in — leave for zip remainder
            pass
      # If stack leftover and unpaired inns somehow — already handled
      # For OUT-OUT-IN-IN, stack grows then drains → correct list order
      for out,inn in pairs:
        if k[1]=='GK':
          pass  # gk multis rare; skip approved outfield list
        else:
          approved.append({
            'team_name': k[2], 'position': k[1], 'transferred_on': k[0],
            'player_out_name': out['player_name'], 'player_in_name': inn['player_name'],
            'out_row': out['source_row'], 'in_row': inn['source_row'],
          })

  # Cup
  dl_teams=[t['team'] for t in teams_out]
  cup_ties=[]; current_round=None; winner=None
  if 'Cup' in wb.sheetnames:
    cw=wb['Cup']
    crow=list(cw.iter_rows(min_row=1, max_row=60, max_col=8, values_only=True))
    for i,row in enumerate(crow):
      if row[1] and isinstance(row[1],str) and not (row[0] and str(row[0]).startswith('Game')):
        label=row[1].strip()
        if label.lower()=='winner':
          if i+1 < len(crow) and crow[i+1][1]:
            winner_raw=crow[i+1][1]
            winner=match_team(winner_raw, dl_teams) or str(winner_raw).strip()
          continue
        if any(x in label.lower() for x in ('round','final','replay','qualifier','semi','quarter')):
          current_round=label
      if row[0] and isinstance(row[0],str) and str(row[0]).startswith('Game') and current_round:
        # Detect layout variants
        # Variant A (24/25, 22/23, 23/24): B=home, C=score str, D=net, E=away, F=score str, G=net
        # Variant B (21/22): B=home, C=net, D=score, E=away, F=net, G=score
        # Variant C (20/21): B=home, C='(gf-ga) net', D='(gf-ga) net', E=away
        home_raw, away_raw = row[1], None
        home_net=away_net=None
        home_gf=home_ga=away_gf=away_ga=None
        if isinstance(row[2], str) and '(' in row[2] and isinstance(row[3], (int,float)):
          # A-like: Team | (GF-GA) | Points | Team | (GF-GA) | Points
          home_net=int(row[3]); away_raw=row[4]
          away_net=int(row[6]) if isinstance(row[6],(int,float)) else parse_score_net(row[6])
          hg=parse_gf_ga(row[2]); ag=parse_gf_ga(row[5])
        elif isinstance(row[2], (int,float)) and isinstance(row[3], str):
          # B-like: Team | Points | (GF-GA) | Team | Points | (GF-GA)
          home_net=int(row[2]); away_raw=row[4]
          away_net=int(row[5]) if isinstance(row[5],(int,float)) else parse_score_net(row[5])
          hg=parse_gf_ga(row[3]); ag=parse_gf_ga(row[6])
        elif isinstance(row[2], str) and isinstance(row[3], str) and row[4]:
          # C-like: Team | '(gf-ga) net' | '(gf-ga) net' | Team
          home_net=parse_score_net(row[2]); away_net=parse_score_net(row[3]); away_raw=row[4]
          hg=parse_gf_ga(row[2]); ag=parse_gf_ga(row[3])
        else:
          home_net=parse_score_net(row[2]) if row[2] is not None else parse_score_net(row[3])
          away_raw=row[4]
          away_net=parse_score_net(row[5]) if row[5] is not None else parse_score_net(row[6])
          hg=parse_gf_ga(row[2]) or parse_gf_ga(row[3])
          ag=parse_gf_ga(row[5]) or parse_gf_ga(row[6])
        if hg: home_gf, home_ga = hg
        if ag: away_gf, away_ga = ag

        home=match_team(home_raw, dl_teams)
        away=match_team(away_raw, dl_teams)
        cup_ties.append({
          'competition':'dream_league_cup','round_name':current_round,'slot':row[0],
          'home_team':home, 'away_team':away,
          'home_name': home or (str(home_raw).strip() if home_raw else None),
          'away_name': away or (str(away_raw).strip() if away_raw else None),
          'home_score': home_net, 'away_score': away_net,
          'home_gf': home_gf, 'home_ga': home_ga,
          'away_gf': away_gf, 'away_ga': away_ga,
          'played_on': None, 'source_row': i+1,
        })

  honours=[]
  if table:
    honours.append({'title':'League Champions','team':table[0]['team'],'season_label':cfg['name'].replace('/20','/').replace('202','2') if False else cfg['name'][2:].replace('/20','/')})
    # season_label like 2024/25
    a,b=cfg['name'].split('/')
    season_label=f"{a[2:]}/{b[2:]}"
    honours=[{'title':'League Champions','team':table[0]['team'],'season_label':season_label}]
  if winner and winner in table_names:
    a,b=cfg['name'].split('/')
    season_label=f"{a[2:]}/{b[2:]}"
    honours.append({'title':'Cup Winners','team':winner,'season_label':season_label})
  elif winner:
    a,b=cfg['name'].split('/')
    season_label=f"{a[2:]}/{b[2:]}"
    # try match again
    w=match_team(winner, dl_teams)
    if w:
      honours.append({'title':'Cup Winners','team':w,'season_label':season_label})

  wb.close()
  return {
    'cfg':cfg,'teams':teams_out,'managers':managers_map,'players':players,'gk_clubs':sorted(gk_clubs),
    'squad':squad,'gk_mems':gk_mems,'table':table,'cup_ties':cup_ties,'honours':honours,
    'approved':approved,'ok':ok,'bad':bad,'clear':clear,'multi':multi_buckets,
    'winner':winner, 'gf_total':sum(by_gf[t] for t in table_names), 'ga_total':sum(by_ga[t] for t in table_names),
  }


def write_season(data):
  cfg=data['cfg']; slug=cfg['slug']; out=ROOT/f'data-{slug}'; out.mkdir(parents=True, exist_ok=True)
  def dump(name, obj):
    (out/name).write_text(json.dumps(obj, indent=2, ensure_ascii=False)+'\n')

  a,b=cfg['name'].split('/')
  season_label=f"{a[2:]}/{b[2:]}"
  dump('season.json', {
    'name':cfg['name'],'label':cfg['label'],'starts_on':cfg['starts_on'],'ends_on':cfg['ends_on'],
    'is_active':False,'source_file':cfg['file'].name,
    'team_count_in_table':len(data['table']),
    'placeholder_note':'I ROBOT / ROBOTICS ANONYMOUS skipped; not official franchises.',
    'verification':{'all_table_rows_match_summed_membership_stats': len(data['bad'])==0, 'ok':data['ok'], 'bad':data['bad']},
    'outfield_membership_count':len(data['squad']),'goalkeeper_membership_count':len(data['gk_mems']),
    'goal_events_estimate': data['gf_total']+data['ga_total'],
    'transfer_clear_pairs':data['clear'],'transfer_multi_buckets':data['multi'],
  })
  dump('teams.json', {'season':cfg['name'],'teams':data['teams']})
  dump('managers.json', {'season':cfg['name'],'managers':[{'display_name':n,'teams':ts} for n,ts in data['managers'].items()],'count':len(data['managers'])})
  dump('players.json', {'season':cfg['name'],'players':sorted(data['players'].values(), key=lambda p:(p['position'],p['name'],p['club'] or ''))})
  dump('goalkeeper_clubs.json', {'season':cfg['name'],'clubs':[{'name':c} for c in data['gk_clubs']]})
  dump('squad_memberships.json', {'season':cfg['name'],'count':len(data['squad']),'memberships':data['squad']})
  dump('goalkeeper_memberships.json', {'season':cfg['name'],'count':len(data['gk_mems']),'memberships':data['gk_mems']})
  dump('table_snapshot.json', {'season':cfg['name'],'standings':data['table']})
  dump('cup_dream_league.json', {'competition':f"Dream League Cup",'season':cfg['name'],'status':'complete','winner':data['winner'],'ties':data['cup_ties'],'count':len(data['cup_ties']),'score_semantics':'home_score/away_score = weekend net (GF−GA); home_gf/home_ga/away_* from Cup tab (GF-GA)'})
  dump('honours.json', {'season':cfg['name'],'honours':data['honours']})
  dump('approved_transfer_pairings.json', {'season':cfg['name'],'note':'Adjacency-derived multi-swap pairs (pending Bryn batch approval).','pairings':[{k:v for k,v in p.items() if k in ('team_name','position','transferred_on','player_out_name','player_in_name')} for p in data['approved']]})

  # Generate seed SQL
  season=cfg['name']; start=cfg['starts_on']
  lines=[]
  a=lines.append
  a(f"-- Auto-generated seed for Dream League {season} (historical, inactive)")
  a("-- Apply AFTER core + RLS + cup_ties competition migration.")
  a(f"-- Dates {start} → {cfg['ends_on']}; skip I ROBOT / ROBOTICS ANONYMOUS.")
  a("begin;")
  a(f"delete from public.seasons where name = {sql_str(season)};")
  a("insert into public.seasons (name, starts_on, ends_on, is_active)")
  a(f"values ({sql_str(season)}, {sql_str(start)}, {sql_str(cfg['ends_on'])}, false);")
  a("insert into public.teams (season_id, name)")
  a("select s.id, v.team_name from public.seasons s cross join (values")
  for i,t in enumerate(data['teams']):
    a(f"  ({sql_str(t['team'])}){',' if i < len(data['teams'])-1 else ''}")
  a(f") as v(team_name) where s.name = {sql_str(season)};")

  mgr_rows=[]
  for t in data['teams']:
    for m in t['managers']: mgr_rows.append((t['team'], m))
  a("insert into public.team_managers (team_id, profile_id, display_name)")
  a("select t.id, null, v.display_name from public.teams t")
  a(f"join public.seasons s on s.id=t.season_id and s.name={sql_str(season)}")
  a("join (values")
  for i,(tn,mn) in enumerate(mgr_rows):
    a(f"  ({sql_str(tn)}, {sql_str(mn)}){',' if i < len(mgr_rows)-1 else ''}")
  a(") as v(team_name, display_name) on v.team_name=t.name;")

  if data['gk_clubs']:
    a("insert into public.goalkeeper_clubs (name) select club_name from (values")
    for i,c in enumerate(data['gk_clubs']):
      a(f"  ({sql_str(c)}){',' if i < len(data['gk_clubs'])-1 else ''}")
    a(") as v(club_name) on conflict (name) do nothing;")

  plist=sorted(data['players'].values(), key=lambda p:(p['position'],p['name'],p['club'] or ''))
  if plist:
    a("insert into public.players (name, club, position)")
    a("select v.name, v.club, v.position::public.player_position from (values")
    for i,p in enumerate(plist):
      a(f"  ({sql_str(p['name'])}, {sql_str(p['club'])}, {sql_str(p['position'])}){',' if i < len(plist)-1 else ''}")
    a(") as v(name, club, position) where not exists (")
    a("  select 1 from public.players p where p.name=v.name and p.position=v.position::public.player_position and p.club is not distinct from v.club);")

  if data['squad']:
    a("insert into public.squad_memberships (season_id, team_id, player_id, acquired_at, released_at)")
    a("select s.id, t.id, p.id,")
    a(f"  (coalesce(v.acquired_date, {sql_str(start)}) || 'T00:00:00.000Z')::timestamptz,")
    a("  case when v.sold_date is null then null else (v.sold_date || 'T23:59:59.000Z')::timestamptz end")
    a(f"from public.seasons s join public.teams t on t.season_id=s.id and s.name={sql_str(season)}")
    a("join (values")
    for i,m in enumerate(data['squad']):
      a(f"  ({sql_str(m['team'])}, {sql_str(m['player_name'])}, {sql_str(m['club'])}, {sql_str(m['position'])}, {sql_str(m['acquired_date'])}, {sql_str(m['sold_date'])}){',' if i < len(data['squad'])-1 else ''}")
    a(") as v(team_name, player_name, club, position, acquired_date, sold_date) on v.team_name=t.name")
    a("join public.players p on p.name=v.player_name and p.position=v.position::public.player_position and p.club is not distinct from v.club;")

  if data['gk_mems']:
    a("insert into public.goalkeeper_memberships (season_id, team_id, goalkeeper_club_id, acquired_at, released_at)")
    a("select s.id, t.id, g.id,")
    a(f"  (coalesce(v.acquired_date, {sql_str(start)}) || 'T00:00:00.000Z')::timestamptz,")
    a("  case when v.sold_date is null then null else (v.sold_date || 'T23:59:59.000Z')::timestamptz end")
    a(f"from public.seasons s join public.teams t on t.season_id=s.id and s.name={sql_str(season)}")
    a("join (values")
    for i,m in enumerate(data['gk_mems']):
      a(f"  ({sql_str(m['team'])}, {sql_str(m['goalkeeper_club'])}, {sql_str(m['acquired_date'])}, {sql_str(m['sold_date'])}){',' if i < len(data['gk_mems'])-1 else ''}")
    a(") as v(team_name, club_name, acquired_date, sold_date) on v.team_name=t.name")
    a("join public.goalkeeper_clubs g on g.name=v.club_name;")

  # goal events
  of_rows=[]
  for m in data['squad']:
    for _ in range(m['goals_for_while_owned']):
      of_rows.append((m['team'], m['player_name'], m['club'], m['position'], m['acquired_date']))
  if of_rows:
    a("insert into public.goal_events (season_id, team_id, event_type, player_id, goalkeeper_club_id, occurred_on, notes)")
    a("select s.id, t.id, 'outfield_goal'::public.goal_event_type, p.id, null,")
    a(f"  coalesce(v.acquired_date, {sql_str(start)})::date,")
    a("  'import: expanded from spreadsheet cumulative FOR (ownership stint)'")
    a(f"from public.seasons s join public.teams t on t.season_id=s.id and s.name={sql_str(season)}")
    a("join (values")
    for i,r in enumerate(of_rows):
      a(f"  ({sql_str(r[0])}, {sql_str(r[1])}, {sql_str(r[2])}, {sql_str(r[3])}, {sql_str(r[4])}){',' if i < len(of_rows)-1 else ''}")
    a(") as v(team_name, player_name, club, position, acquired_date) on v.team_name=t.name")
    a("join public.players p on p.name=v.player_name and p.position=v.position::public.player_position and p.club is not distinct from v.club;")

  gk_rows=[]
  for m in data['gk_mems']:
    for _ in range(m['goals_against_while_owned']):
      gk_rows.append((m['team'], m['goalkeeper_club'], m['acquired_date']))
  if gk_rows:
    a("insert into public.goal_events (season_id, team_id, event_type, player_id, goalkeeper_club_id, occurred_on, notes)")
    a("select s.id, t.id, 'gk_conceded'::public.goal_event_type, null, g.id,")
    a(f"  coalesce(v.acquired_date, {sql_str(start)})::date,")
    a("  'import: expanded from spreadsheet cumulative AGAINST (GK ownership stint)'")
    a(f"from public.seasons s join public.teams t on t.season_id=s.id and s.name={sql_str(season)}")
    a("join (values")
    for i,r in enumerate(gk_rows):
      a(f"  ({sql_str(r[0])}, {sql_str(r[1])}, {sql_str(r[2])}){',' if i < len(gk_rows)-1 else ''}")
    a(") as v(team_name, club_name, acquired_date) on v.team_name=t.name")
    a("join public.goalkeeper_clubs g on g.name=v.club_name;")

  ties=[t for t in data['cup_ties'] if t['home_name'] and t['away_name']]
  if ties:
    def ni(v):
      return 'null' if v is None else str(int(v))
    a("insert into public.cup_ties (season_id, competition, round_name, home_team_id, away_team_id, home_name, away_name, home_score, away_score, home_gf, home_ga, away_gf, away_ga, played_on)")
    a("select s.id, v.competition, v.round_name, ht.id, at.id, v.home_name, v.away_name, v.home_score, v.away_score, v.home_gf, v.home_ga, v.away_gf, v.away_ga, v.played_on::date")
    a("from public.seasons s join (values")
    for i,t in enumerate(ties):
      a("  ("
        f"{sql_str(t['competition'])}, {sql_str(t['round_name'])}, {sql_str(t['home_team'])}, {sql_str(t['away_team'])}, "
        f"{sql_str(t['home_name'])}, {sql_str(t['away_name'])}, "
        f"{ni(t.get('home_score'))}, {ni(t.get('away_score'))}, "
        f"{ni(t.get('home_gf'))}, {ni(t.get('home_ga'))}, {ni(t.get('away_gf'))}, {ni(t.get('away_ga'))}, "
        f"{sql_str(t.get('played_on'))}"
        f"){',' if i < len(ties)-1 else ''}")
    a(") as v(competition, round_name, home_team, away_team, home_name, away_name, home_score, away_score, home_gf, home_ga, away_gf, away_ga, played_on)")
    a(f" on s.name={sql_str(season)}")
    a("left join public.teams ht on ht.season_id=s.id and ht.name=v.home_team")
    a("left join public.teams at on at.season_id=s.id and at.name=v.away_team;")

  if data['honours']:
    a("insert into public.honours (season_id, team_id, title, season_label)")
    a("select s.id, t.id, v.title, v.season_label from public.seasons s join (values")
    for i,h in enumerate(data['honours']):
      a(f"  ({sql_str(h['team'])}, {sql_str(h['title'])}, {sql_str(h['season_label'])}){',' if i < len(data['honours'])-1 else ''}")
    a(f") as v(team_name, title, season_label) on s.name={sql_str(season)}")
    a("join public.teams t on t.season_id=s.id and t.name=v.team_name;")

  a("commit;")
  a(f"-- teams={len(data['teams'])} events={len(of_rows)+len(gk_rows)} cup={len(ties)} honours={len(data['honours'])} multi_pairs={len(data['approved'])}")
  seed_path=ROOT/f'seed_{slug.replace("-","_")}.sql'
  # slug 2020-21 → seed_2020_21.sql
  seed_path=ROOT/f"seed_{cfg['name'][:4]}_{cfg['name'][7:9]}.sql"
  seed_path.write_text('\n'.join(lines)+'\n')
  return out, seed_path


results=[]
all_approved=[]
for cfg in SEASONS:
  print('Extracting', cfg['name'], '...')
  data=extract_season(cfg)
  out, seed=write_season(data)
  print(f"  reconcile {data['ok']}/{len(data['table'])} bad={data['bad']}")
  print(f"  teams={len(data['teams'])} events~{data['gf_total']+data['ga_total']} cup={len(data['cup_ties'])} winner={data['winner']} honours={data['honours']}")
  print(f"  transfers clear={data['clear']} multi_buckets={data['multi']} adjacency_pairs={len(data['approved'])}")
  print(f"  wrote {out.name} + {seed.name}")
  results.append(data)
  for p in data['approved']:
    all_approved.append({**p, 'season': cfg['name']})

# summary report
summary={
  'seasons':[
    {
      'name':d['cfg']['name'], 'teams':len(d['teams']), 'reconcile':f"{d['ok']}/{len(d['table'])}",
      'bad':d['bad'], 'cup_ties':len(d['cup_ties']), 'winner':d['winner'],
      'honours':d['honours'], 'multi_buckets':d['multi'], 'adjacency_pairs':len(d['approved']),
      'goal_events': d['gf_total']+d['ga_total'],
    } for d in results
  ],
  'total_adjacency_pairs': len(all_approved),
}
(ROOT/'data-historical-summary.json').write_text(json.dumps(summary, indent=2, ensure_ascii=False)+'\n')
print('\nSUMMARY', json.dumps(summary, indent=2))
