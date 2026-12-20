import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const root = new URL('../ha/www/', import.meta.url);

// Only serve the two public assets. A developer may have a private config in the checkout.
export function demoServer() {
  return createServer(async (req, res) => {
    const { pathname, search } = new URL(req.url, 'http://localhost');
    if (pathname === '/') {
      const query = new URLSearchParams(search);
      const lang = query.get('lang') === 'pt-BR' ? 'pt-BR' : 'en';
      const fixture = await readFile(new URL('./demo-data.js', import.meta.url), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><head><title>Sample dashboard</title>
        <style>body{margin:0;background:#0f1012}iframe{width:100%;height:100vh;display:block;border:0}</style></head>
        <body><home-assistant></home-assistant><script>${fixture}</script>
        <iframe title="Sample data" src="/claude-code.html?lang=${lang}"></iframe></body></html>`);
      return;
    }
    if (pathname !== '/claude-code.html' && pathname !== '/claude-code.js') {
      res.writeHead(404).end();
      return;
    }
    const type = pathname.endsWith('.js') ? 'text/javascript' : 'text/html';
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
    res.end(await readFile(new URL(pathname.slice(1), root)));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  demoServer().listen(4173, '127.0.0.1', () => console.log('Sample data at http://127.0.0.1:4173'));
}
