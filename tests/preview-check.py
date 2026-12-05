"""Exercise the shipped launcher and HTTP assets; bind loopback only, then stop."""
from pathlib import Path
import subprocess,sys,urllib.request,json
ROOT=Path(__file__).resolve().parent.parent
process=subprocess.Popen([sys.executable,str(ROOT/'preview.py'),'--port','8767'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
 line=process.stdout.readline().strip()
 assert '127.0.0.1:8767' in line,line
 out={}
 for path in ['/','/app.mjs','/worker.mjs','/vendor/highs.wasm','/inputs/sources.json']:
  with urllib.request.urlopen('http://127.0.0.1:8767'+path,timeout=5) as r:
   body=r.read();out[path]={'status':r.status,'content_type':r.headers.get('Content-Type'),'bytes':len(body)}
   assert r.status==200
   if path=='/':assert b'Chilean Soccer Scheduler' in body
   if path.endswith('.wasm'):assert body[:4]==b'\x00asm' and 'application/wasm' in r.headers.get('Content-Type','')
 print(json.dumps({'launcher_and_assets_passed':True,'routes':out}))
finally:
 process.terminate()
 try:process.wait(timeout=5)
 except subprocess.TimeoutExpired:process.kill();process.wait()
