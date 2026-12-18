import { defineConfig } from 'vite';
import path from 'node:path';

/**
 * 构建配置：以 src/dev.html 为开发入口，输出 IIFE 单包并由后处理脚本生成根目录可双击运行的 index.html
 */
export default defineConfig({
  base: './',
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'src/dev.html'),
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/game.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
