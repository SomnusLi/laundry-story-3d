import { defineConfig } from 'vite';

/**
 * 构建配置：输出 IIFE 格式单包，配合后处理脚本生成可直接双击打开的离线单文件 HTML
 */
export default defineConfig({
  base: './',
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/game.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
