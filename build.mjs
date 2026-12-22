// 打包成单个 index.html：脚本、样式、字体子集全部内联，双击就能打开。
//   node build.mjs            → dist/index.html
//   node build.mjs --dev      → shots/dev.html（带测试钩子，不压缩）
//   node build.mjs --serve    → 构建后在 http://localhost:5173 预览
import { build } from 'esbuild';
import fs from 'node:fs/promises';
import http from 'node:http';
import subsetFont from 'subset-font';

const dev = process.argv.includes('--dev');
const F = 'node_modules/@fontsource';
const src = async (d) => (await Promise.all((await fs.readdir(d, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => fs.readFile(`${f.parentPath}/${f.name}`, 'utf8')))).join('');

/* 只收录页面真正用到的字 */
async function fontFace(family, weight, base, chars) {
  const out = [];
  for (const [part, range] of base) {
    const buf = await fs.readFile(`${F}/${part}`);
    const sub = await subsetFont(buf, chars, { targetFormat: 'woff2' });
    out.push(`@font-face{font-family:"${family}";font-weight:${weight};font-display:block;src:url(data:font/woff2;base64,${sub.toString('base64')}) format("woff2");unicode-range:${range}}`);
  }
  return out.join('');
}
const text = await src('src');
const chars = [...new Set(text)].filter((c) => c > ' ').join('') + ' ';
const zh = 'U+2E80-FFEF', la = 'U+0020-2E7F';
const S = (w) => [[`noto-serif-sc/files/noto-serif-sc-chinese-simplified-${w}-normal.woff2`, zh], [`noto-serif-sc/files/noto-serif-sc-latin-${w}-normal.woff2`, la]];
const [f6, f9, fc, js] = await Promise.all([
  fontFace('Noto Serif SC', 600, S(600), chars), fontFace('Noto Serif SC', 900, S(900), chars),
  fontFace('Caveat', 700, [['caveat/files/caveat-latin-700-normal.woff2', la]], chars),
  build({ entryPoints: ['src/main.js'], bundle: true, write: false, format: 'iife', target: 'es2022', minify: !dev, legalComments: 'none', define: { DEV: String(dev) }, logLevel: 'error' }).then((r) => r.outputFiles[0].text),
]);
const css = f6 + f9 + fc + (await fs.readFile('src/style.css', 'utf8'));
let html = await fs.readFile('src/index.html', 'utf8');
html = html.replace('/*CSS*/', () => css).replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
const out = dev ? 'shots/dev.html' : 'dist/index.html';
await fs.mkdir(dev ? 'shots' : 'dist', { recursive: true });
await fs.writeFile(out, html);
console.log(`${out}  ${(html.length / 1024).toFixed(0)} KB（字体 ${((f6.length + f9.length + fc.length) / 1024).toFixed(0)} KB，脚本 ${(js.length / 1024).toFixed(0)} KB）`);
if (process.argv.includes('--serve')) {
  const port = +process.env.PORT || 5173;
  http.createServer(async (q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(await fs.readFile(out)); }).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
}
