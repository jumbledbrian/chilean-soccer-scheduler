"""Serve the local dashboard without installing any Python packages."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import argparse
ROOT=Path(__file__).resolve().parent/'dist'
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
 def do_POST(self):
  # Optional local QA notifications are discarded by the review server.
  self.rfile.read(int(self.headers.get('Content-Length',0)))
  self.send_response(204);self.end_headers()
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8766);args=parser.parse_args()
 server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
 print(f'Open http://127.0.0.1:{args.port} in your browser. Stop with Ctrl+C.',flush=True)
 try:server.serve_forever()
 except KeyboardInterrupt:server.server_close()
