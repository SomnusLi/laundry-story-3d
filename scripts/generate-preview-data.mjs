import fs from 'node:fs';
import path from 'node:path';

/**
 * 打包 12 款已校验通过的开源 .glb 候选模型为预览器离线数据模块
 */
const root = process.cwd();
const list = [
  { id: 'tshirt_baked', cat: '上装', name: '写实褶皱短袖 T 恤', source: 'threejs_ai / shirt_baked.glb', file: 'assets/models/tshirt.opt.glb' },
  { id: 'top_jersey', cat: '上装', name: '复古棒球球衣', source: 'room-of-memory / jersey', file: 'assets/model-candidates/top_jersey.glb' },
  { id: 'shoe_shopify', cat: '鞋履', name: 'Shopify 官方运动鞋', source: 'Khronos CC-BY-4.0', file: 'assets/models/sneaker.opt.glb' },
  { id: 'shoe_runner', cat: '鞋履', name: '轻量慢跑鞋 Runner', source: 'shoe-forge / forge-runner', file: 'assets/model-candidates/shoe_runner.glb' },
  { id: 'shoe_suede', cat: '鞋履', name: '复古翻毛皮板鞋 Suede', source: 'shoe-forge / puma-suede', file: 'assets/model-candidates/shoe_suede.glb' },
  { id: 'shoe_canvas', cat: '鞋履', name: '经典高帮帆布鞋', source: 'shoe-forge / chuck-taylor', file: 'assets/model-candidates/shoe_canvas.glb' },
  { id: 'shoe_af1', cat: '鞋履', name: '经典空军一号 AF1', source: 'shoe-forge / air-force-1', file: 'assets/model-candidates/shoe_af1.glb' },
  { id: 'shoe_aj1', cat: '鞋履', name: '典藏限量 AJ1 高帮', source: 'shoe-forge / air-jordan-1', file: 'assets/model-candidates/shoe_aj1.glb' },
  { id: 'shoe_boot', cat: '鞋履', name: '户外大黄靴 Timberland', source: 'shoe-forge / timberland', file: 'assets/model-candidates/shoe_boot.glb' },
  { id: 'quilt_pouf', cat: '家纺/配饰', name: '写实丝绒大抱枕', source: 'Khronos SpecularSilkPouf', file: 'assets/models/quilt.opt.glb' },
  { id: 'doll_rabbit', cat: '家纺/配饰', name: '毛绒兔子玩偶', source: 'room-of-memory / rabbit-doll', file: 'assets/model-candidates/doll_rabbit.glb' },
  { id: 'cap_baseball', cat: '家纺/配饰', name: '立体棒球帽', source: 'room-of-memory / cap', file: 'assets/model-candidates/cap_baseball.glb' },
];

const payload = list.map((item) => {
  const buf = fs.readFileSync(path.join(root, item.file));
  return {
    id: item.id,
    cat: item.cat,
    name: item.name,
    source: item.source,
    sizeKB: Math.round(buf.length / 1024),
    b64: buf.toString('base64'),
  };
});

fs.writeFileSync(
  path.join(root, 'src', 'previewData.js'),
  `export const PREVIEW_MODELS = ${JSON.stringify(payload)};\n`,
  'utf8'
);
console.log(`✅ 已打包 ${payload.length} 款开源 GLB 预览数据到 src/previewData.js`);
