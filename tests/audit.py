"""Independent fixture and metric audit of actual dashboard browser records."""
from pathlib import Path
from itertools import combinations
import json,math
ROOT=Path(__file__).resolve().parent.parent
load=lambda p:json.loads(p.read_text())
D={p.stem:load(p) for p in (ROOT/'dist/data').glob('*.json')}
TEAMS=[t['id'] for t in D['teams']];strength={t['id']:t['strength_synthetic_0_100'] for t in D['teams']}
def check(fixtures,scenario,expected,six=False,require_policy=True):
 ids=list('ABCDEF') if six else TEAMS;N=len(ids)-1;roles={t:['']*N for t in ids};opps={t:[None]*N for t in ids}
 assert len(fixtures)==len(ids)*(len(ids)-1)//2
 assert {tuple(sorted((f['home'],f['away']))) for f in fixtures}=={tuple(sorted(p)) for p in combinations(ids,2)}
 for k in range(1,N+1):assert sorted(t for f in fixtures if f['round']==k for t in (f['home'],f['away']))==sorted(ids)
 for f in fixtures:
  k=f['round']-1;roles[f['home']][k]='H';roles[f['away']][k]='A';opps[f['home']][k]=f['away'];opps[f['away']][k]=f['home']
 breaks=0;violations=[]
 for t in ids:
  s=''.join(roles[t]);assert N//2<=s.count('H')<=math.ceil(N/2)
  hh=sum(s[k:k+2]=='HH' for k in range(N-1));aa=sum(s[k:k+2]=='AA' for k in range(N-1));breaks+=hh+aa
  if scenario['noThree'] and ('HHH' in s or 'AAA' in s):violations.append('run')
  if scenario['endpoints'] and (s[0]==s[1] or s[-2]==s[-1]):violations.append('endpoint')
  if scenario['caps'] and (hh>scenario['homeCap'] or aa>scenario['awayCap']):violations.append('cap')
 for c in scenario['closures']:
  if roles[c['team_id']][c['round']-1]!='A':violations.append('closure')
 for p in scenario['pins']:
  if not any(f['round']==p['round'] and set(p['team_ids'])=={f['home'],f['away']} for f in fixtures):violations.append('pin')
 if require_policy:assert not violations,violations
 if six:F=sum(10*f['round'] for f in fixtures if {f['home'],f['away']}=={'A','B'})
 else:F=sum((f['round']-1)*(200*({f['home'],f['away']} in [{'COLO','UCHI'},{'UCHI','UCAT'}])+100-abs(strength[f['home']]-strength[f['away']]))/800 for f in fixtures)
 score=F-scenario['lambda']*breaks
 assert abs(expected['attractiveness']-F)<1e-7 and expected['breaks']==breaks and abs(expected['objective']-score)<1e-7
 if not six:
  # Independent cosine-based distances instead of generator's haversine.
  def distance(a,b):
   if a==b:return 0
   p,q=[next(t for t in D['teams'] if t['id']==i) for i in (a,b)]
   x,y=map(math.radians,(p['latitude'],q['latitude']));dl=math.radians(p['longitude']-q['longitude'])
   return 6371*math.acos(max(-1,min(1,math.sin(x)*math.sin(y)+math.cos(x)*math.cos(y)*math.cos(dl))))
  separate=sum(2*distance(t,opps[t][k]) for t in ids for k in range(N) if roles[t][k]=='A');saved=0
  for t in ids:
   for k in (1,4):
    if roles[t][k:k+2]!=['A','A']:continue
    a,b=opps[t][k:k+2]
    if min(distance(t,a),distance(t,b))>=500 and distance(a,b)<=300:saved+=distance(t,a)+distance(t,b)-distance(a,b)
  tr=expected['travel'];assert abs(tr['combinedPolicyProxyKm']-(separate-saved))<.0001 and abs(tr['savingsProxyKm']-saved)<.0001
 return {'F':F,'B':breaks,'score':score,'policy_violations':violations}
records=[]
for p in sorted((ROOT/'evidence').glob('browser-record-*.json')):
 x=load(p);r=x['result'];six=x['kind']=='check'
 if r['hasPrimal']:
  out=check(r['validation']['fixtures'],r['scenario'],r['validation'],six)
  if six:assert r['status']=='optimal' and out['score']==49
  # Check every reported binary variable against the actual fixture witness.
  ids=list('ABCDEF') if six else TEAMS;N=len(ids)-1
  played={(ids.index(f['home']),ids.index(f['away']),f['round']) for f in r['validation']['fixtures']}
  for name,v in r['values'].items():
   assert abs(v-round(v))<1e-5 and -1e-5<=v<=1+1e-5
   if name.startswith('x_'):
    _,i,j,k=name.split('_');assert abs(v-int((int(i),int(j),int(k)) in played))<1e-5
  out['status']=r['status']
 else:
  assert r['validation'] is None and r['objectiveScaled'] is None
  assert r['status']=='infeasible' and r['scenario']['caps'] and r['scenario']['homeCap']==r['scenario']['awayCap']==0
  out={'status':'infeasible','independent_proof':'At least n-2 team breaks are necessary; all-team zero caps contradict this.'}
 if 'baseline' in x:
  b=x['baseline'];z=check(b['fixtures'],x['scenario'],b['evaluation'],require_policy=False)
  assert len(z['policy_violations'])==len(b['evaluation']['policyViolations'])
  assert z['F']==19.4525 and z['B']==8 and b['seed']==6462
  out['baseline']=z
 records.append({'file':p.name,'result':out})
export=load(ROOT/'evidence/browser-export.json');check(export['result']['validation']['fixtures'],export['scenario'],export['result']['validation'])
assert export['scenario']['pins']==[{'team_ids':['COLO','UCHI'],'round':2}]
assert len(export['sources']['teams'])==10 and all(t['club_source_url'] and t['coordinate_record_url'] for t in export['sources']['teams'])
# Data identity is checked against the original frozen generator manifest.
import hashlib
manifest=D['manifest'];identical={name:hashlib.sha256((ROOT/'dist/data'/name).read_bytes()).hexdigest()==sha for name,sha in manifest['generated_sha256'].items()}
assert all(identical.values())
result={'browser_records_audited':len(records),'records':records,'download_export_valid':True,'original_data_hashes_match':identical,'passed':True}
(ROOT/'evidence/independent-audit.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
