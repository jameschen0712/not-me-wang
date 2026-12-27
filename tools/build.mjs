import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: ['safari15', 'chrome100'], outfile: 'app.js', logLevel: 'warning' });
const hash = f => createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 8);
let html = readFileSync('index.html', 'utf8');
html = html.replace(/app\.js(\?v=\w+)?/g, 'app.js?v=' + hash('app.js')).replace(/style\.css(\?v=\w+)?/g, 'style.css?v=' + hash('style.css'));
writeFileSync('index.html', html); console.log('build ok', hash('app.js'));
