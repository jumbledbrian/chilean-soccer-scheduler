"""Fetch published static assets with no cookies, authentication or API tokens."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import argparse,json,hashlib,urllib.request,urllib.parse,datetime
ROOT=Path(__file__).resolve().parent.parent
parser=argparse.ArgumentParser();parser.add_argument('url');parser.add_argument('--output',type=Path,required=True);args=parser.parse_args()
base=args.url.rstrip('/')+'/'
assert urllib.parse.urlparse(base).scheme=='https'
manifest=json.loads((ROOT/'APPROVED-STATIC-HASHES.json').read_text())
def fetch(item):
 name,expected=item;relative=name.removeprefix('dist/');url=urllib.parse.urljoin(base,relative)
 # No HTTPCookieProcessor, authentication handlers, Cookie or Authorization header.
 opener=urllib.request.build_opener()
 with opener.open(urllib.request.Request(url,headers={'User-Agent':'ChileanSoccerScheduler-PublicAccessCheck/1.0'}),timeout=30) as response:
  body=response.read();final=response.geturl();mime=response.headers.get('Content-Type','')
  assert response.status==200 and urllib.parse.urlparse(final).netloc==urllib.parse.urlparse(base).netloc,(name,response.status,final)
  assert 'signin' not in final.lower() and 'login' not in final.lower(),final
  actual=hashlib.sha256(body).hexdigest()
  if relative=='index.html':assert b'Chilean Soccer Scheduler' in body and b'src="app.mjs"' in body
  else:assert actual==expected,('Published bytes differ',name)
  if relative.endswith('.wasm'):assert body[:4]==b'\x00asm' and 'application/wasm' in mime,mime
  return {'path':relative,'status':response.status,'final_url':final,'content_type':mime,'bytes':len(body),'sha256':actual,'matches_approved_bytes':actual==expected}
with ThreadPoolExecutor(max_workers=5) as pool:results=list(pool.map(fetch,manifest.items()))
result={'tested_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'url':base,'authentication_sent':False,'cookies_sent':False,'all_assets_publicly_accessible':True,'assets':results}
args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'url':base,'no_auth_or_cookies':True,'assets_verified':len(results),'all_assets_publicly_accessible':True}))
