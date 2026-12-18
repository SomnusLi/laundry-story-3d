import fs from 'node:fs';
import path from 'node:path';

/**
 * 构建后处理脚本：将 dist 中的 CSS 与 IIFE JS 内联到单个 HTML 中，
 * 消除 file:// 协议下的 ES Module CORS 限制，支持本地直接双击运行。
 */
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const srcHtmlPath = path.join(rootDir, 'index.html');
const jsPath = path.join(distDir, 'assets', 'game.js');
const cssPath = path.join(distDir, 'assets', 'style.css');

const rawHtml = fs.readFileSync(srcHtmlPath, 'utf-8');
const jsCode = fs.readFileSync(jsPath, 'utf-8');
const cssCode = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf-8') : '';

// 移除开发期 module script，注入内联样式与非 module 脚本
let standaloneHtml = rawHtml.replace(
  /<script\s+type="module"\s+src="\/src\/main\.js"><\/script>/i,
  `<script>\n${jsCode}\n</script>`
);

standaloneHtml = standaloneHtml.replace(
  '</head>',
  `<style>\n${cssCode}\n</style>\n</head>`
);

const outFile = path.join(distDir, 'laundry-story-3d.html');
fs.writeFileSync(outFile, standaloneHtml, 'utf-8');
console.log(`✅ 离线单文件已生成：${outFile}`);
