import fs from 'node:fs';
import path from 'node:path';

/**
 * 将精选的开源写实 .glb 模型转为离线 Base64 模块（配合 MeshoptDecoder 离线秒解）
 * 涵盖：3 款独立造型写实鞋（慢跑鞋/翻毛皮/空军一号）、写实丝绒抱枕、毛绒兔玩偶、立体棒球帽
 */
const root = process.cwd();
const files = {
  shoe_runner: 'assets/model-candidates/shoe_runner.glb',
  shoe_suede: 'assets/model-candidates/shoe_suede.glb',
  shoe_af1: 'assets/model-candidates/shoe_af1.glb',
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
