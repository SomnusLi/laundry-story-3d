import fs from 'node:fs';
import path from 'node:path';

/**
 * 将瘦身后的开源 .opt.glb 模型转为 Base64 模块，供 GLTFLoader 离线解析
 * （T 恤已改用专属平铺写实薄布模型，保留写实运动鞋与丝绒抱枕 .glb）
 */
const dir = path.join(process.cwd(), 'assets', 'models');
const models = {
  sneaker: fs.readFileSync(path.join(dir, 'sneaker.opt.glb')).toString('base64'),
  quilt: fs.readFileSync(path.join(dir, 'quilt.opt.glb')).toString('base64'),
};

const code = `// 自动生成的开源 3D 模型离线内联数据（请勿手动编辑）\nexport const EMBEDDED_MODELS = ${JSON.stringify(models)};\n`;
fs.writeFileSync(path.join(process.cwd(), 'src', 'embeddedModels.js'), code, 'utf8');
console.log('✅ 已更新 src/embeddedModels.js（已移除硬立体 T 恤）');
