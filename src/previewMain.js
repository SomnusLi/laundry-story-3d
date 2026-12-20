import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { PREVIEW_MODELS } from './previewData.js';

const container = document.getElementById('viewer-canvas');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.05, 100);
camera.position.set(0, 1.8, 4.2);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.autoRotate = true;
controls.autoRotateSpeed = 1.6;

// 三点影棚布光
scene.add(new THREE.AmbientLight(0xffffff, 0.9));
const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.5);
keyLight.position.set(5, 8, 6);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.8);
rimLight.position.set(-6, 4, -5);
scene.add(rimLight);

// 影棚地面网格参照
const grid = new THREE.GridHelper(8, 16, 0x38bdf8, 0x334155);
grid.position.y = -0.01;
scene.add(grid);

// GLTF 加载器（内置离线 MeshoptDecoder）
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

// 生成 UV 检查棋盘格贴图
function createUVCheckTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cells = 16;
  const step = 512 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#38bdf8' : '#f8fafc';
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const clayMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.05 });
const uvMat = new THREE.MeshStandardMaterial({ map: createUVCheckTexture(), roughness: 0.6 });

let currentRoot = null;
let originalMats = new Map();
let viewMode = 'orig'; // 'orig' | 'clay' | 'uv'
let wireframe = false;

function b64ToBuf(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function applyMaterialMode() {
  if (!currentRoot) return;
  currentRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    if (viewMode === 'orig') {
      obj.material = originalMats.get(obj) || clayMat;
    } else if (viewMode === 'clay') {
      obj.material = clayMat;
    } else {
      obj.material = uvMat;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (m) m.wireframe = wireframe;
    });
  });
}

function selectModel(item) {
  document.querySelectorAll('.model-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.id === item.id);
  });

  document.getElementById('model-info').innerHTML = `<strong>${item.name}</strong> 解析中...`;
  const buf = b64ToBuf(item.b64);

  loader.parse(
    buf,
    '',
    (gltf) => {
      if (currentRoot) scene.remove(currentRoot);
      originalMats.clear();

      const root = gltf.scene;
      let meshCount = 0;
      let triCount = 0;
      let hasUV = false;

      root.traverse((obj) => {
        if (!obj.isMesh) return;
        meshCount++;
        if (obj.geometry.attributes.uv) hasUV = true;
        if (obj.geometry.index) triCount += obj.geometry.index.count / 3;
        else if (obj.geometry.attributes.position) triCount += obj.geometry.attributes.position.count / 3;
        originalMats.set(obj, obj.material);
      });

      // 自动归一化缩放并居中落到地面
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = 2.6 / maxDim;
      root.scale.multiplyScalar(scale);
      root.updateMatrixWorld(true);

      const box2 = new THREE.Box3().setFromObject(root);
      const center = new THREE.Vector3();
      box2.getCenter(center);
      root.position.set(-center.x, -box2.min.y, -center.z);

      currentRoot = root;
      scene.add(root);
      applyMaterialMode();

      controls.target.set(0, (box2.max.y - box2.min.y) * 0.48, 0);
      camera.position.set(0, 1.8, 4.2);

      document.getElementById('model-info').innerHTML =
        `<strong>${item.name}</strong> 来源: ${item.source} · ${item.sizeKB}KB · ${meshCount} 网格 · ${Math.round(triCount).toLocaleString()} 面 · UV: ${hasUV ? '✅ 完整' : '❌ 缺失'}`;
    },
    (err) => {
      document.getElementById('model-info').innerHTML = `<strong>${item.name}</strong> 加载失败: ${err.message || err}`;
    }
  );
}

// 渲染左侧分类清单
const listEl = document.getElementById('model-list');
const cats = [...new Set(PREVIEW_MODELS.map((m) => m.cat))];
cats.forEach((cat) => {
  const title = document.createElement('div');
  title.className = 'cat-title';
  title.textContent = cat;
  listEl.appendChild(title);

  PREVIEW_MODELS.filter((m) => m.cat === cat).forEach((item) => {
    const btn = document.createElement('button');
    btn.className = 'model-btn';
    btn.dataset.id = item.id;
    btn.innerHTML = `
      <div class="model-btn-top"><span>${item.name}</span><span class="model-size">${item.sizeKB} KB</span></div>
      <div class="model-src">${item.source}</div>
    `;
    btn.addEventListener('click', () => selectModel(item));
    listEl.appendChild(btn);
  });
});

// 顶部模式按钮
const setMode = (mode) => {
  viewMode = mode;
  document.getElementById('btn-mode-orig').classList.toggle('active', mode === 'orig');
  document.getElementById('btn-mode-clay').classList.toggle('active', mode === 'clay');
  document.getElementById('btn-mode-uv').classList.toggle('active', mode === 'uv');
  applyMaterialMode();
};
document.getElementById('btn-mode-orig').addEventListener('click', () => setMode('orig'));
document.getElementById('btn-mode-clay').addEventListener('click', () => setMode('clay'));
document.getElementById('btn-mode-uv').addEventListener('click', () => setMode('uv'));

document.getElementById('btn-wireframe').addEventListener('click', (e) => {
  wireframe = !wireframe;
  e.currentTarget.classList.toggle('active', wireframe);
  applyMaterialMode();
});
document.getElementById('btn-autorot').addEventListener('click', (e) => {
  controls.autoRotate = !controls.autoRotate;
  e.currentTarget.classList.toggle('active', controls.autoRotate);
});

window.addEventListener('resize', () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

// 默认选中第一个模型
selectModel(PREVIEW_MODELS[0]);

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
