import { build } from 'esbuild'; import { readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
// 遊戲規則與連線的程式有動，編號就會變：進房時雙方互報，不同就提醒重新整理（只改圖不算）
const parts = ['src/data.js', 'src/ui/session.js', ...['engine', 'net'].flatMap(d => readdirSync('src/' + d).sort().map(f => `src/${d}/${f}`))];
const id = createHash('sha1'); for (const f of parts) id.update(readFileSync(f));
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: ['safari14.1', 'chrome87'], define: { __BUILD__: JSON.stringify(id.digest('hex').slice(0, 6)) }, outfile: 'app.js', logLevel: 'warning' });
const hash = f => createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 8);
let html = readFileSync('index.html', 'utf8');
html = html.replace(/app\.js(\?v=\w+)?/g, 'app.js?v=' + hash('app.js')).replace(/style\.css(\?v=\w+)?/g, 'style.css?v=' + hash('style.css'));
writeFileSync('index.html', html); console.log('build ok', hash('app.js'));
