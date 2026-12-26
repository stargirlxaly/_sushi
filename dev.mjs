// Optional local static file viewer. No API, database or production backend.
// GitHub Pages serves index.html, styles.css, app.js, and model.js directly.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const host = '127.0.0.1';
const port = 5174;
const assets = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/model.js': ['model.js', 'text/javascript; charset=utf-8']
};
createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url || '/', `http://${host}:${port}`);
    const asset = assets[pathname];
    if (!asset || !['GET','HEAD'].includes(req.method)) {
      res.writeHead(404).end('Not found');
      return;
    }
    const content = await readFile(new URL('./' + asset[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    res.writeHead(500).end('Unable to read the file');
  }
}).listen(port, host, () => {
  console.log(`Kicsi Japan Sushi: http://${host}:${port}`);
  console.log('Open the link in your browser. Press Ctrl+C to stop.');
});
