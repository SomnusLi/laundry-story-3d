import fs from 'node:fs';
import path from 'node:path';

/**
 * 极简 GLB 几何体瘦身工具：
 * 保留全部高精度 3D 网格（位置、法线、UV、索引、节点层级），
 * 仅剥离游戏内会被动态清洗贴图替换的内置图片缓冲（images/textures），
 * 使数 MB 的写实 GLB 瘦身至几百 KB，完美支持离线单文件内联！
 */
function stripImagesFromGLB(inputPath, outputPath) {
  const buf = fs.readFileSync(inputPath);
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error(`非合法 GLB 文件: ${inputPath}`);

  const jsonLen = buf.readUInt32LE(12);
  const jsonText = buf.subarray(20, 20 + jsonLen).toString('utf8');
  const gltf = JSON.parse(jsonText);

  const binHeaderOffset = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binHeaderOffset);
  const binData = buf.subarray(binHeaderOffset + 8, binHeaderOffset + 8 + binLen);

  // 收集所有被 accessors 引用的 bufferView 索引（保留几何体数据，丢弃图片数据）
  const usedViewIndices = new Set();
  for (const acc of gltf.accessors || []) {
    if (acc.bufferView !== undefined) usedViewIndices.add(acc.bufferView);
    if (acc.sparse) {
      if (acc.sparse.indices?.bufferView !== undefined) usedViewIndices.add(acc.sparse.indices.bufferView);
      if (acc.sparse.values?.bufferView !== undefined) usedViewIndices.add(acc.sparse.values.bufferView);
    }
  }

  // 重建紧凑的 BIN 缓冲与 bufferViews 映射
  const oldViews = gltf.bufferViews || [];
  const newViews = [];
  const viewRemap = new Map();
  const chunks = [];
  let byteOffset = 0;

  for (let i = 0; i < oldViews.length; i++) {
    if (!usedViewIndices.has(i)) continue;
    const bv = oldViews[i];
    const start = bv.byteOffset || 0;
    const slice = binData.subarray(start, start + bv.byteLength);
    // 4 字节对齐
    const pad = (4 - (byteOffset % 4)) % 4;
    if (pad > 0) {
      chunks.push(Buffer.alloc(pad));
      byteOffset += pad;
    }
    viewRemap.set(i, newViews.length);
    newViews.push({
      ...bv,
      buffer: 0,
      byteOffset,
    });
    chunks.push(slice);
    byteOffset += bv.byteLength;
  }

  const finalBinPad = (4 - (byteOffset % 4)) % 4;
  if (finalBinPad > 0) {
    chunks.push(Buffer.alloc(finalBinPad));
    byteOffset += finalBinPad;
  }
  const newBin = Buffer.concat(chunks);

  // 更新 accessors 引用
  for (const acc of gltf.accessors || []) {
    if (acc.bufferView !== undefined) acc.bufferView = viewRemap.get(acc.bufferView);
    if (acc.sparse) {
      if (acc.sparse.indices?.bufferView !== undefined) {
        acc.sparse.indices.bufferView = viewRemap.get(acc.sparse.indices.bufferView);
      }
      if (acc.sparse.values?.bufferView !== undefined) {
        acc.sparse.values.bufferView = viewRemap.get(acc.sparse.values.bufferView);
      }
    }
  }

  // 清除内置贴图与扩展，使用轻量默认材质（运行时替换为动态清洗材质）
  gltf.bufferViews = newViews;
  gltf.buffers = [{ byteLength: newBin.length }];
  delete gltf.images;
  delete gltf.textures;
  delete gltf.samplers;
  delete gltf.extensionsUsed;
  delete gltf.extensionsRequired;
  delete gltf.extensions;
  if (gltf.materials) {
    gltf.materials = gltf.materials.map((m) => ({
      name: m.name || 'mat',
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], roughnessFactor: 0.8, metallicFactor: 0 },
    }));
  }
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      delete prim.extensions;
    }
  }

  // 打包新 GLB
  let newJsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (newJsonBuf.length % 4)) % 4;
  if (jsonPad > 0) {
    newJsonBuf = Buffer.concat([newJsonBuf, Buffer.from(' '.repeat(jsonPad), 'utf8')]);
  }

  const totalLen = 12 + 8 + newJsonBuf.length + 8 + newBin.length;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x46546c67, 0); // magic "glTF"
  out.writeUInt32LE(2, 4); // version 2
  out.writeUInt32LE(totalLen, 8);

  out.writeUInt32LE(newJsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16); // JSON
  newJsonBuf.copy(out, 20);

  const binOff = 20 + newJsonBuf.length;
  out.writeUInt32LE(newBin.length, binOff);
  out.writeUInt32LE(0x004e4942, binOff + 4); // BIN
  newBin.copy(out, binOff + 8);

  fs.writeFileSync(outputPath, out);
  console.log(
    `✅ 瘦身完成 ${path.basename(outputPath)}: ${(buf.length / 1024).toFixed(1)} KB -> ${(out.length / 1024).toFixed(1)} KB`
  );
}

const dir = path.join(process.cwd(), 'assets', 'models');
stripImagesFromGLB(path.join(dir, 'tshirt.glb'), path.join(dir, 'tshirt.opt.glb'));
stripImagesFromGLB(path.join(dir, 'sneaker3.glb'), path.join(dir, 'sneaker.opt.glb'));
stripImagesFromGLB(path.join(dir, 'pouf.glb'), path.join(dir, 'quilt.opt.glb'));
