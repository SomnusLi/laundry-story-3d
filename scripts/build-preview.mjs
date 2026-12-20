import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { build } from 'vite';

const rootDir = process.cwd();
const outDir = path.join(rootDir, 'dist-preview');

await build({
  root: rootDir,
  base: './',
  build: {
    outDir,
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      input: path.resolve(rootDir, 'src/preview.html'),
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'preview.js',
      },
    },
  },
});

const rawHtml = fs.readFileSync(path.join(rootDir, 'src', 'preview.html'), 'utf-8');
const jsCode = fs.readFileSync(path.join(outDir, 'preview.js'), 'utf-8');
new vm.Script(jsCode, { filename: 'preview.js' });

const safeJs = jsCode.replace(/<\/script/gi, '<\\/script');
const standalone = rawHtml.replace(
  /<script\s+type="module"\s+src="\/src\/previewMain\.js"><\/script>/i,
  () => `<script>\n${safeJs}\n</script>`
);

const finalPath = path.join(rootDir, 'model-preview.html');
fs.writeFileSync(finalPath, standalone, 'utf-8');
fs.rmSync(outDir, { recursive: true, force: true });
console.log(`✅ 3D 模型挑款预览器已生成：${finalPath} (${(standalone.length / 1024 / 1024).toFixed(2)} MB)`);
