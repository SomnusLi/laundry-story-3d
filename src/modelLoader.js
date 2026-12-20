import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { EMBEDDED_MODELS } from './embeddedModels.js';
import { EMBEDDED_TEXTURES } from './embeddedTextures.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const modelCache = new Map();
const textureImageCache = new Map();

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * 离线解析并缓存开源 3D .glb 模型（支持标准 GLB 与 Meshopt 压缩 GLB）
 */
export function loadEmbeddedModel(key) {
  if (!key || !EMBEDDED_MODELS[key]) return Promise.resolve(null);
  if (modelCache.has(key)) {
    return Promise.resolve(modelCache.get(key).clone(true));
  }

  const arrayBuffer = base64ToArrayBuffer(EMBEDDED_MODELS[key]);
  return new Promise((resolve, reject) => {
    loader.parse(
      arrayBuffer,
      '',
      (gltf) => {
        modelCache.set(key, gltf.scene);
        resolve(gltf.scene.clone(true));
      },
      (err) => reject(err)
    );
  });
}

/**
 * 解析用户本地导入/拖拽的自定义 .glb 文件（用于直接测试 AI 3D 工具生成的模型）
 */
export function parseCustomGLBBuffer(arrayBuffer) {
  return new Promise((resolve, reject) => {
    loader.parse(
      arrayBuffer,
      '',
      (gltf) => resolve(gltf.scene),
      (err) => reject(err)
    );
  });
}

/**
 * 获取已预加载的照片级 AI 写实布料贴图（HTMLImageElement）
 */
export function getFabricTextureImage(key) {
  return textureImageCache.get(key) || null;
}

/**
 * 预加载所有内联写实 3D 模型与 AI 照片级织物贴图
 */
export async function preloadAllModels() {
  const modelTasks = Object.keys(EMBEDDED_MODELS).map((k) => loadEmbeddedModel(k));
  const texTasks = Object.entries(EMBEDDED_TEXTURES).map(
    ([key, dataUri]) =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          textureImageCache.set(key, img);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = dataUri;
      })
  );
  await Promise.all([...modelTasks, ...texTasks]);
}
