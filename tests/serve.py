"""Local static server mirroring GitHub Pages MIME types (including AppCache).

Usage: python3 tests/serve.py [port] [root]
"""
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVE_ROOT = ROOT if len(sys.argv) <= 2 else os.path.abspath(sys.argv[2])


class Handler(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map)
    extensions_map.update({
        '.appcache': 'text/cache-manifest',
        '.webmanifest': 'application/manifest+json',
        '.js': 'application/javascript',
        '.png': 'image/png',
        '.html': 'text/html; charset=utf-8',
    })

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SERVE_ROOT, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write('%s - %s\n' % (self.address_string(), fmt % args))


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    print('Serving %s on http://127.0.0.1:%d' % (SERVE_ROOT, port), flush=True)
    server.serve_forever()
