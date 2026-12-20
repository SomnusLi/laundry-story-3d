import fs from 'node:fs';
import path from 'node:path';

/**
 * 将全部 10 款精选开源写实 .glb 模型转为离线 Base64 模块（配合 MeshoptDecoder 离线秒解）
 */
const root = process.cwd();
const files = {
  top_jersey: 'assets/model-candidates/top_jersey.glb',
  shoe_runner: 'assets/model-candidates/shoe_runner.glb',
  shoe_canvas: 'assets/model-candidates/shoe_canvas.glb',
  shoe_suede: 'assets/model-candidates/shoe_suede.glb',
  shoe_af1: 'assets/model-candidates/shoe_af1.glb',
  shoe_aj1: 'assets/model-candidates/shoe_aj1.glb',
  shoe_boot: 'assets/model-candidates/shoe_boot.glb',
  quilt: 'assets/models/quilt.opt.glb',
  doll_rabbit: 'assets/model-candidates/doll_rabbit.glb',
  cap_baseball: 'assets/model-candidates/cap_baseball.glb',
};

const models = {};
let totalBytes = 0;
for (const [key, rel] of Object.entries(files)) {
  const buf = fs.readFileSync(path.join(root, rel));
  totalBytes += buf.length;
  models[key] = buf.toString('base64');
}

const code = `// 自动生成的开源写实 3D 模型离线内联数据（请勿手动编辑）\nexport const EMBEDDED_MODELS = ${JSON.stringify(models)};\n`;
fs.writeFileSync(path.join(root, 'src', 'embeddedModels.js'), code, 'utf8');
console.log(`✅ 已生成 src/embeddedModels.js（共 ${Object.keys(models).length} 款开源 GLB，总计 ${(totalBytes / 1024 / 1024).toFixed(2)} MB）`);
