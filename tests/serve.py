from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit

root=(Path(__file__).resolve().parent.parent/'dist').resolve()
class Preview(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.js':'text/javascript','.webp':'image/webp'}
    def translate_path(self,path):
        path=urlsplit(path).path.removeprefix('/waybook/').lstrip('/')
        target=(root/path).resolve()
        return str(target if target.is_relative_to(root) else root/'404')
    def log_message(self,*args):
        pass
    def end_headers(self):
        self.send_header('Cache-Control','no-cache')
        super().end_headers()

if __name__=='__main__': ThreadingHTTPServer(('127.0.0.1',4185),Preview).serve_forever()
