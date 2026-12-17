// Složí zdroj/main.js a zdroj/index.html do jednoho souboru index.html v kořeni.
import { buildSync } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const js = buildSync({ entryPoints: ['zdroj/main.js'], bundle: true, minify: true, target: 'safari15', legalComments: 'none', write: false })
  .outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
writeFileSync('index.html', readFileSync('zdroj/index.html', 'utf8').replace('/*JS*/', () => js));
