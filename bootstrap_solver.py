"""Restore the exact pinned HiGHS runtime using only the Python standard library."""
from pathlib import Path
import base64,hashlib,io,json,tarfile,urllib.request
ROOT=Path(__file__).resolve().parent
lock=json.loads((ROOT/'dependency-lock.json').read_text())['packages']['node_modules/highs']
with urllib.request.urlopen(lock['resolved'],timeout=60) as response:archive=response.read()
algorithm,expected=lock['integrity'].split('-',1)
assert algorithm=='sha512' and base64.b64encode(hashlib.sha512(archive).digest()).decode()==expected,'Solver package integrity mismatch'
files={'package/build/highs.mjs':'highs.mjs','package/build/highs.wasm':'highs.wasm','package/types.d.ts':'types.d.ts','package/LICENSE':'LICENSE'}
target=ROOT/'dist/vendor';target.mkdir(parents=True,exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(archive),mode='r:gz') as tar:
 for member,name in files.items():
  stream=tar.extractfile(member);assert stream is not None,member
  (target/name).write_bytes(stream.read())
approved=json.loads((ROOT/'APPROVED-STATIC-HASHES.json').read_text())
for name in files.values():
 relative='dist/vendor/'+name
 assert hashlib.sha256((ROOT/relative).read_bytes()).hexdigest()==approved[relative],relative
print(json.dumps({'solver':'highs@'+lock['version'],'package_integrity_verified':True,'exact_vendor_files_restored':len(files)}))
