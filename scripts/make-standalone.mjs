import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/**
 * 构建后处理脚本：将 dist 中的 CSS 与 IIFE JS 安全内联到单个 HTML 中，
 * 使用函数回调避免 String.replace 的 $ 替换符问题，并转义 </script> 防止截断。
 */
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const srcHtmlPath = path.join(rootDir, 'index.html');
const jsPath = path.join(distDir, 'assets', 'game.js');
const cssPath = path.join(distDir, 'assets', 'style.css');

const rawHtml = fs.readFileSync(srcHtmlPath, 'utf-8');
const jsCode = fs.readFileSync(jsPath, 'utf-8');
const cssCode = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf-8') : '';

// 1. 校验打包后的 JS 语法完全合法
new vm.Script(jsCode, { filename: 'game.js' });

// 2. 转义 </script 防止 HTML 解析提前闭合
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

// 4. 验证生成的 HTML 中确实包含了完整的 script 内容且无残留 module 引用
if (standaloneHtml.includes('type="module"')) {
  throw new Error('构建校验失败：仍存在未替换的 type="module" 脚本标签！');
}

const rootOutFile = path.join(rootDir, 'play.html');
const distOutFile = path.join(distDir, 'laundry-story-3d.html');
fs.writeFileSync(rootOutFile, standaloneHtml, 'utf-8');
fs.writeFileSync(distOutFile, standaloneHtml, 'utf-8');
console.log(`✅ 离线单文件构建与语法校验通过：${rootOutFile} (${(standaloneHtml.length / 1024).toFixed(1)} KB)`);
