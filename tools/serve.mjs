// 本機測試：網頁 + PeerServer。用法 node tools/serve.mjs [port=8080] [peerPort=9000]
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { extname, join, normalize } from 'node:path'; import { PeerServer } from 'peer';
const port = +process.argv[2] || 8080, pp = +process.argv[3] || 9000, root = new URL('..', import.meta.url).pathname;
const T = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
http.createServer(async (q, r) => { let p = normalize(decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); r.writeHead(200, { 'content-type': T[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); } catch { r.writeHead(404); r.end('404'); } }).listen(port);
PeerServer({ port: pp, host: '0.0.0.0', path: '/' }); console.log(`http://localhost:${port}/?peer=localhost:${pp}`);
