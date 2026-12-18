import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EMBEDDED_MODELS } from './embeddedModels.js';

const loader = new GLTFLoader();
const modelCache = new Map();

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
 * 离线解析并缓存开源 3D .glb 模型（零网络请求，完全兼容 file:// 双击运行）
 */
export function loadEmbeddedModel(key) {
  if (modelCache.has(key)) {
    return Promise.resolve(modelCache.get(key).clone(true));
  }
  const b64 = EMBEDDED_MODELS[key];
  if (!b64) return Promise.resolve(null);

  const arrayBuffer = base64ToArrayBuffer(b64);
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
 * 预加载所有内联写实 3D 模型
 */
export async function preloadAllModels() {
  await Promise.all(Object.keys(EMBEDDED_MODELS).map((k) => loadEmbeddedModel(k)));
}
