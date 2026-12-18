import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/**
 * 构建后处理脚本：读取 src/dev.html 模板，将 dist 中的 CSS 与 IIFE JS 安全内联，
 * 直接输出到项目根目录 index.html，支持本地直接双击运行（无需服务器）。
 */
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const srcHtmlPath = path.join(rootDir, 'src', 'dev.html');
const jsPath = path.join(distDir, 'assets', 'game.js');
const cssPath = path.join(distDir, 'assets', 'style.css');

const rawHtml = fs.readFileSync(srcHtmlPath, 'utf-8');
const jsCode = fs.readFileSync(jsPath, 'utf-8');
const cssCode = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf-8') : '';

// 1. 校验打包后的 JS 语法完全合法
new vm.Script(jsCode, { filename: 'game.js' });

// 2. 转义 </script 与 </style 防止 HTML 解析提前闭合
const safeJs = jsCode.replace(/<\/script/gi, '<\\/script');
const safeCss = cssCode.replace(/<\/style/gi, '<\\/style');

// 3. 使用函数回调安全替换，彻底规避 $&, $$, $' 等特殊替换符
let standaloneHtml = rawHtml.replace(
  /<script\s+type="module"\s+src="\/src\/main\.js"><\/script>/i,
  () => `<script>\n${safeJs}\n</script>`
);

standaloneHtml = standaloneHtml.replace(
  '</head>',
  () => `<style>\n${safeCss}\n</style>\n</head>`
);

if (standaloneHtml.includes('type="module"')) {
  throw new Error('构建校验失败：仍存在未替换的 type="module" 脚本标签！');
}

const outFile = path.join(rootDir, 'index.html');
fs.writeFileSync(outFile, standaloneHtml, 'utf-8');
console.log(`✅ 根目录可双击主文件已生成：${outFile} (${(standaloneHtml.length / 1024).toFixed(1)} KB)`);
