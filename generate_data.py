"""Generate the approved prototype inputs; no solver, fixtures, UI, or network.

Python 3 standard library only. Frozen real inputs live in inputs/.
All ratings, requests, rounds and policy choices are classroom assumptions.
Run: python3 generate_data.py [--seed 6460] [--output generated]
"""
import argparse
import hashlib
import json
import math
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INPUTS = ROOT / 'inputs'
EARTH_RADIUS_KM = 6371.0
SCORE_SCALE = 800
DEFAULT_SEED = 6460


class Random32:
    """Specified 32-bit LCG plus rejection sampling, for portable reproduction."""
    def __init__(self, seed): self.state = seed & 0xFFFFFFFF
    def next(self):
        self.state = (1664525 * self.state + 1013904223) & 0xFFFFFFFF
        return self.state
    def below(self, n):
        assert n > 0
        limit = (2**32 // n) * n
        while True:
            value = self.next()
            if value < limit: return value % n
    def shuffle(self, items):
        for i in range(len(items)-1,0,-1):
            j=self.below(i+1); items[i],items[j]=items[j],items[i]
        return items


def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def read(name): return json.loads((INPUTS / name).read_text(encoding='utf-8'))
def json_bytes(value): return (json.dumps(value,ensure_ascii=False,indent=2,sort_keys=True)+'\n').encode()


def distance(lat1,lon1,lat2,lon2):
    p1,p2=math.radians(lat1),math.radians(lat2)
    dp=math.radians(lat2-lat1); dl=math.radians(lon2-lon1)
    a=math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*EARTH_RADIUS_KM*math.atan2(math.sqrt(max(0,a)),math.sqrt(max(0,1-a)))


def build(seed=DEFAULT_SEED):
    real=read('clubs-real.json'); source_register=read('sources.json')
    source_by_id={s['id']:s for s in source_register['sources']}
    geo={}
    for line in (INPUTS/'geonames-selected.tsv').read_text(encoding='utf-8').splitlines():
        row=line.split('\t')
        assert len(row)==19
        geo[int(row[0])]=row
    assert len(real)==10 and len(geo)==10
    high=[84,89,94]; others=[42,48,54,60,66,72,78]
    rng=Random32(seed); rng.shuffle(high); rng.shuffle(others)
    high_it=iter(high); other_it=iter(others)
    teams=[]
    for club in real:
        x=geo[club['geoname_id']]
        assert x[8]=='CL' and x[10]==club['expected_admin1_code']
        assert x[7]==club['expected_feature_code'] and x[1]==club['reference_locality']
        lat,lon=float(x[4]),float(x[5]); strength=next(high_it if club['paper_top_trio_anchor'] else other_it)
        zone='North' if lat>-32 else 'South' if lat<-35 else 'Center'
        teams.append({**club,'country_code':'CL','latitude':lat,'longitude':lon,
          'coordinate_scope':'GeoNames locality/division reference point; not a stadium or address geocode',
          'geonames_feature_class':x[6],'geonames_feature_code':x[7],'geonames_modified_date':x[18],
          'coordinate_record_url':f"https://www.geonames.org/{club['geoname_id']}/",
          'club_source_url':source_by_id['ANFP-CLUBS']['url'],
          'locality_source_url':source_by_id['ANFP-2024']['url']+f"#page={club['anfp_report_page']}",
          'coordinate_download_url':source_by_id['GEONAMES-CL']['url'],
          'real_field_source_ids':{'name':['ANFP-CLUBS','ANFP-2024'],'reference_locality':['ANFP-2024'],
                                  'latitude':['GEONAMES-CL'],'longitude':['GEONAMES-CL']},
          'strength_synthetic_0_100':strength,'strength_provenance':'SYNTHETIC; two-tier classroom scenario, not observed performance',
          'strength_structure_anchor':'Paper 2017 p.54 qualitative top-trio distinction' if club['paper_top_trio_anchor'] else 'Synthetic remainder tier',
          'zone_modeling_group':zone,'zone_provenance':'DERIVED classroom latitude cutoffs: North > -32; South < -35; otherwise Center'})
    ids=[t['id'] for t in teams]; by_id={t['id']:t for t in teams}
    rivalry=read('rivalries-real.json')
    rivalry_by_pair={frozenset(r['team_ids']):r for r in rivalry}
    pairs=[]; weights=[]
    for left,right in combinations(ids,2):
        diff=abs(by_id[left]['strength_synthetic_0_100']-by_id[right]['strength_synthetic_0_100'])
        ri=rivalry_by_pair.get(frozenset((left,right))); bonus=int(ri is not None)
        pair_id=f'{left}__{right}'
        pairs.append({'pair_id':pair_id,'team_ids':[left,right],'strength_difference':diff,
           'similarity_points_0_100':100-diff,'selected_rivalry_bonus_applies':bonus,
           'rivalry_label':ri['label'] if ri else None,
           'rivalry_source_id':ri['source_id'] if ri else None,
           'rivalry_source_url':source_by_id[ri['source_id']]['url'] if ri else None,
           'rivalry_source_locator':ri['source_locator'] if ri else None,
           'zero_flag_meaning':'No rivalry bonus modeled; not a claim that no rivalry exists',
           'importance_points':200*bonus+100-diff,'score_provenance':'DERIVED from synthetic strengths, selected real rivalry, and chosen bonus 200'})
        for k in range(1,10):
            integer=(k-1)*(200*bonus+100-diff)
            weights.append({'pair_id':pair_id,'round':k,'coefficient_integer':integer,
                'attractiveness_points':integer/SCORE_SCALE,'orientation_symmetric':True,
                'provenance':'MODELING PROXY; not revenue or an observed match value'})
    matrix=[[round(distance(a['latitude'],a['longitude'],b['latitude'],b['longitude']),6)
             for b in teams] for a in teams]
    distances={'team_ids':ids,'km':matrix,'metric':'Spherical great-circle distance between locality reference points',
        'radius_km':EARTH_RADIUS_KM,'radius_source_id':'NASA-EARTH','coordinate_source_id':'GEONAMES-CL',
        'rounding_decimals':6,'precision_note':'Stored decimals are calculation precision, not geographic accuracy. Not road, flight route, or stadium-to-stadium distance.'}
    offsets=[0,7,10,14,21,24,28,35,42]
    rounds=[{'round':i+1,'day_offset':d,'day_label':'Saturday' if d%7==0 else 'Tuesday',
       'provenance':'SYNTHETIC relative calendar; no actual season date'} for i,d in enumerate(offsets)]
    eligible_windows=[i+1 for i in range(8) if offsets[i+1]-offsets[i]<=3]
    assert eligible_windows==[2,5]
    trips=[]
    for i,origin in enumerate(ids):
        hosts=[j for j in range(10) if j!=i]
        for j,l in combinations(hosts,2):
            if min(matrix[i][j],matrix[i][l])>=500 and matrix[j][l]<=300:
                trips.append({'traveler_id':origin,'host_ids':[ids[j],ids[l]],
                    'either_visit_order_allowed':True,'eligible_start_rounds':eligible_windows,
                    'savings_proxy_km':round(matrix[i][j]+matrix[i][l]-matrix[j][l],6),
                    'provenance':'DERIVED eligibility under synthetic stay-away policy, not a historical itinerary'})
    req_rng=Random32((seed+1)&0xFFFFFFFF)
    candidates=[t['id'] for t in teams if not t['paper_top_trio_anchor']]
    req_rng.shuffle(candidates)
    requests=[{'id':f'CL{i+1}','kind':'no_home','team_id':t,'round':2+req_rng.below(7),
               'enabled_by_default':False,'provenance':'SYNTHETIC illustrative closure; no real club or authority requested it'}
              for i,t in enumerate(candidates[:2])]
    requests.append({'id':'PIN1','kind':'pin_pair_round','team_ids':['COLO','UCHI'],'round':8,
           'host':'either','enabled_by_default':False,
           'provenance':'SYNTHETIC requested timing for a documented real rivalry; not an actual fixture'})
    config={'schema_version':'1.0','master_seed':seed,'n_teams':10,'n_rounds':9,
       'tournament_label':'Illustrative ten-club Chilean scheduling scenario; not an actual season',
       'score_scale':SCORE_SCALE,'rivalry_bonus_similarity_units':200,
       'default_lambda_attractiveness_points_per_team_break':0.25,
       'default_lambda_integer_penalty':200,
       'policy_defaults':{'home_away_totals_balance':True,'forbid_three_equal_venue_statuses':True,
          'forbid_endpoint_breaks':True,'per_team_break_caps_enabled':False,
          'optional_home_break_cap':1,'optional_away_break_cap':1,
          'synthetic_closures_enabled':False,'rivalry_pin_enabled':False},
       'travel_policy':{'enabled_for_secondary_metric':True,'eligible_start_rounds':eligible_windows,
          'max_calendar_gap_days':3,'minimum_one_way_distance_to_each_host_km':500,
          'maximum_distance_between_hosts_km':300,
          'otherwise':'Separate out-and-back trip for each away game',
          'combination_rule':'Combine two eligible consecutive away visits in either host order; return home after the second. Windows 2-3 and 5-6 are disjoint.',
          'provenance':'SYNTHETIC policy illustrating paper mechanism; not claimed as original production thresholds'},
       'feasibility_status':'NOT SOLVED. Dataset validated structurally; global model feasibility and runtime await the next authorized stage.',
       'random_generator':{'algorithm':'LCG32; Fisher-Yates shuffle; rejection-sampled bounded draws',
           'multiplier':1664525,'increment':1013904223,'modulus':4294967296,
           'rating_seed':seed,'request_seed':(seed+1)&0xFFFFFFFF},
       'strength_grid':{'paper_top_trio_synthetic':[84,89,94],'other_clubs_synthetic':[42,48,54,60,66,72,78]}}
    files={'teams.json':teams,'pairs.json':pairs,'match_weights.json':weights,'distances.json':distances,
        'rounds.json':rounds,'synthetic_requests.json':requests,'eligible_two_game_trips.json':trips,'config.json':config}
    manifest={'schema_version':'1.0','master_seed':seed,'source_register_file':'../inputs/sources.json',
        'generator_sha256':sha(Path(__file__)),
        'counts':{'teams':10,'unordered_pairs':len(pairs),'pair_round_weights':len(weights),
                  'distance_entries':100,'rounds':9,'synthetic_requests':len(requests),'eligible_traveler_host_pairs':len(trips)},
        'input_sha256':{p.name:sha(p) for p in sorted(INPUTS.iterdir()) if p.is_file()},
        'generated_sha256':{name:hashlib.sha256(json_bytes(value)).hexdigest() for name,value in files.items()},
        'important_limit':'No fixture schedule, optimization, feasibility certification, UI, or deployment is generated.'}
    files['manifest.json']=manifest
    return files


def write(output,seed=DEFAULT_SEED):
    output=Path(output); output.mkdir(parents=True,exist_ok=True)
    files=build(seed)
    for name,value in files.items(): (output/name).write_bytes(json_bytes(value))
    return files


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seed',type=int,default=DEFAULT_SEED)
    parser.add_argument('--output',type=Path,default=ROOT/'generated')
    args=parser.parse_args()
    if not 0<=args.seed<2**32: parser.error('seed must be a 32-bit unsigned integer')
    files=write(args.output,args.seed)
    print(json.dumps({'output':str(args.output),'seed':args.seed,'counts':files['manifest.json']['counts']},indent=2))
