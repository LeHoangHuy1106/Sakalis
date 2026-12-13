#!/usr/bin/env python3
"""SAKALIS local preview server: launches its own folder on a free port, never on old port 5500."""
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import sys
import threading
import webbrowser

ROOT=Path(__file__).resolve().parent
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT),**kwargs)
    def end_headers(self):
        # In a local preview, prefer the latest extracted CSS/JS/JSON over the browser cache.
        if self.path.split('?',1)[0].endswith(('.html','.js','.css','.json')) or self.path=='/':
            self.send_header('Cache-Control','no-store, max-age=0')
        super().end_headers()

server=None
port=None
for candidate in range(5512,5540):
    try:
        server=ThreadingHTTPServer(('127.0.0.1',candidate),Handler)
        port=candidate
        break
    except OSError:
        continue
if server is None:
    print('Khong tim duoc cong trong (5512-5539). Dong server cu va chay lai.',file=sys.stderr)
    sys.exit(1)
url=f'http://127.0.0.1:{port}/'
print('\n==============================================',flush=True)
print(' SAKALIS READER WEB v1.6.0',flush=True)
print(' TU SACH THO + DOC VOICE + BANG XEP HANG',flush=True)
print(' DANG PHUC VU DUNG THU MUC:',ROOT,flush=True)
print(' MO:',url,flush=True)
print(' Giữ cửa sổ này mở khi sử dụng ứng dụng.',flush=True)
print('==============================================\n',flush=True)
if '--no-browser' not in sys.argv:
    threading.Timer(0.7,lambda:webbrowser.open_new_tab(url)).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    print('\nDa dung SAKALIS Reader.',flush=True)
finally:
    server.server_close()
