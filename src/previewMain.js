import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { PREVIEW_MODELS } from './previewData.js';
import { EMBEDDED_TEXTURES } from './embeddedTextures.js';
import { createResidue3DModel, createLostAndFoundTray } from './residueModels.js';

const container = document.getElementById('viewer-canvas');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.05, 100);
camera.position.set(0, 2.4, 3.8);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.autoRotate = true;
controls.autoRotateSpeed = 1.4;

// 三点影棚布光
scene.add(new THREE.AmbientLight(0xffffff, 0.92));
const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
keyLight.position.set(5, 8, 6);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
rimLight.position.set(-6, 4, -5);
scene.add(rimLight);

const grid = new THREE.GridHelper(8, 16, 0x38bdf8, 0x334155);
grid.position.y = -0.01;
scene.add(grid);

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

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

// 6 款 AI 照片级写实贴图平铺 3D 服装定义
const AI_FLAT_MODELS = [
  { id: 'ai_tshirt', cat: '✨ AI 写实贴图 · 3D 平铺', name: '平铺纯棉 T 恤（AI 棉布）', source: 'AI PBR 棉布 + 平铺剪裁', shapeType: 'tshirt', texKey: 'tshirt', sizeKB: 35 },
  { id: 'ai_shirt', cat: '✨ AI 写实贴图 · 3D 平铺', name: '平铺商务白衬衫（AI 丝光）', source: 'AI PBR 丝光衬衫 + 纽扣', shapeType: 'shirt', texKey: 'shirt', sizeKB: 19 },
  { id: 'ai_pants', cat: '✨ AI 写实贴图 · 3D 平铺', name: '平铺复古牛仔裤（AI 丹宁）', source: 'AI PBR 水洗牛仔斜纹', shapeType: 'pants', texKey: 'pants', sizeKB: 100 },
  { id: 'ai_coat', cat: '✨ AI 写实贴图 · 3D 平铺', name: '平铺蓬松羽绒服（AI 充绒）', source: 'AI PBR 横向充绒隔层', shapeType: 'coat', texKey: 'coat', sizeKB: 31 },
  { id: 'ai_sweater', cat: '✨ AI 写实贴图 · 3D 平铺', name: '平铺麻花毛衣（AI 粗棒针）', source: 'AI PBR 立体麻花羊毛', shapeType: 'sweater', texKey: 'sweater', sizeKB: 77 },
  { id: 'ai_carpet', cat: '✨ AI 写实贴图 · 3D 平铺', name: '复古波斯地毯（AI 手工毯）', source: 'AI PBR 民族风波斯绒毯', shapeType: 'carpet', texKey: 'carpet', sizeKB: 117 },
];

// 10 款精细多部件 3D 实物残留物 / 失物 / 托盘模型
const RESIDUE_3D_ITEMS = [
  { id: 'res_pouch', cat: '🎁 3D 精细失物与残留物', name: '❓ 鼓鼓的神秘口袋盲袋', source: '多部件 3D 实物模型', residueModelId: 'mystery_pouch', sizeKB: 3 },
  { id: 'res_usb', cat: '🎁 3D 精细失物与残留物', name: '💾 银黑金属 U 盘', source: '多部件 3D 实物模型', residueModelId: 'usb_drive', sizeKB: 3 },
  { id: 'res_earbud', cat: '🎁 3D 精细失物与残留物', name: '🎧 入耳式无线蓝牙耳机', source: '多部件 3D 实物模型', residueModelId: 'earbud', sizeKB: 3 },
  { id: 'res_ring', cat: '🎁 3D 精细失物与残留物', name: '💍 18K 黄金切割钻戒', source: '多部件 3D 实物模型', residueModelId: 'diamond_ring', sizeKB: 3 },
  { id: 'res_cash', cat: '🎁 3D 精细失物与残留物', name: '💵 卷起的 ¥20 绿钞', source: '多部件 3D 实物模型', residueModelId: 'cash_bill', sizeKB: 3 },
  { id: 'res_pen', cat: '🎁 3D 精细失物与残留物', name: '🖊️ 漏墨签字笔（带蓝墨滴）', source: '多部件 3D 实物模型', residueModelId: 'fountain_pen', sizeKB: 3 },
  { id: 'res_cat', cat: '🎁 3D 精细失物与残留物', name: '🐾 毛茸茸橘猫毛球簇', source: '多部件 3D 实物模型', residueModelId: 'cat_hair', sizeKB: 3 },
  { id: 'res_mud', cat: '🎁 3D 精细失物与残留物', name: '🪨 干结泥块与碎石', source: '多部件 3D 实物模型', residueModelId: 'mud_clump', sizeKB: 3 },
  { id: 'res_tissue', cat: '🎁 3D 精细失物与残留物', name: '🧻 揉皱餐巾纸团', source: '多部件 3D 实物模型', residueModelId: 'tissue_pack', sizeKB: 3 },
  { id: 'res_tray', cat: '🎁 3D 精细失物与残留物', name: '🪵 木质绒面失物招领托盘', source: '多部件 3D 实物模型', residueModelId: '__tray__', sizeKB: 3 },
];

const ALL_ITEMS = [...RESIDUE_3D_ITEMS, ...AI_FLAT_MODELS, ...PREVIEW_MODELS];

let currentRoot = null;
let originalMats = new Map();
let viewMode = 'orig';
let wireframe = false;

function b64ToBuf(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/**
 * 构建带 AI 照片级贴图与 3D 凹凸的平铺服装预览模型
 */
function buildAIFlatPreviewGroup(item) {
  const group = new THREE.Group();
  const shapeType = item.shapeType;

  const img = new Image();
  const mapTex = new THREE.Texture(img);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.Texture(img);
  img.onload = () => {
    mapTex.needsUpdate = true;
    bumpTex.needsUpdate = true;
  };
  img.src = EMBEDDED_TEXTURES[item.texKey];

  const mat = new THREE.MeshStandardMaterial({
    map: mapTex,
    bumpMap: bumpTex,
    bumpScale: shapeType === 'carpet' || shapeType === 'sweater' ? 0.042 : 0.025,
    roughness: 0.78,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });

  if (shapeType === 'carpet') {
    const geo = new THREE.BoxGeometry(3.4, 0.1, 2.4, 40, 1, 28);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const lift = Math.max(0, (Math.abs(x) - 1.35) * (Math.abs(z) - 0.85)) * 0.22;
      pos.setY(i, y + lift + Math.sin(x * 2.2) * Math.cos(z * 2.4) * 0.015);
      uv.setXY(i, THREE.MathUtils.clamp((x + 1.7) / 3.4, 0.01, 0.99), THREE.MathUtils.clamp(1 - (z + 1.2) / 2.4, 0.01, 0.99));
    }
    geo.computeVertexNormals();
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.08;
    group.add(mesh);

    const fringeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 });
    const fGeo = new THREE.CylinderGeometry(0.016, 0.012, 0.26, 6);
    fGeo.rotateZ(Math.PI / 2);
    for (let z = -1.1; z <= 1.12; z += 0.12) {
      const fL = new THREE.Mesh(fGeo, fringeMat); fL.position.set(-1.82, 0.04, z);
      const fR = new THREE.Mesh(fGeo, fringeMat); fR.position.set(1.82, 0.04, z);
      group.add(fL, fR);
    }
    return group;
  }

  const shape = new THREE.Shape();
  let minX = -2.15, maxX = 2.15, minZ = -1.72, maxZ = 1.72, depth = 0.04;

  if (shapeType === 'tshirt') {
    shape.moveTo(-0.48, 1.56); shape.quadraticCurveTo(0, 1.24, 0.48, 1.56);
    shape.lineTo(1.12, 1.4); shape.lineTo(2.05, 0.72); shape.lineTo(1.56, -0.02);
    shape.quadraticCurveTo(1.22, 0.22, 1.12, 0.14); shape.lineTo(1.1, -1.58);
    shape.quadraticCurveTo(0, -1.66, -1.1, -1.58); shape.lineTo(-1.12, 0.14);
    shape.quadraticCurveTo(-1.22, 0.22, -1.56, -0.02); shape.lineTo(-2.05, 0.72);
    shape.lineTo(-1.12, 1.4); shape.closePath();
  } else if (shapeType === 'shirt') {
    minX = -2.35; maxX = 2.35; minZ = -1.75; maxZ = 1.75;
    shape.moveTo(-0.42, 1.62); shape.lineTo(0, 1.32); shape.lineTo(0.42, 1.62);
    shape.lineTo(1.08, 1.44); shape.lineTo(2.26, -0.42); shape.lineTo(1.82, -0.68);
    shape.lineTo(1.06, 0.42); shape.lineTo(1.04, -1.58);
    shape.quadraticCurveTo(0, -1.68, -1.04, -1.58); shape.lineTo(-1.06, 0.42);
    shape.lineTo(-1.82, -0.68); shape.lineTo(-2.26, -0.42); shape.lineTo(-1.08, 1.44);
    shape.closePath();
  } else if (shapeType === 'pants') {
    minX = -1.35; maxX = 1.35; minZ = -1.85; maxZ = 1.85; depth = 0.05;
    shape.moveTo(-1.02, 1.72); shape.lineTo(1.02, 1.72); shape.lineTo(1.16, -1.72);
    shape.lineTo(0.32, -1.72); shape.lineTo(0.06, 0.35); shape.quadraticCurveTo(0, 0.45, -0.06, 0.35);
    shape.lineTo(-0.32, -1.72); shape.lineTo(-1.16, -1.72); shape.closePath();
  } else if (shapeType === 'coat') {
    minX = -2.35; maxX = 2.35; minZ = -1.82; maxZ = 1.82; depth = 0.095;
    shape.moveTo(-0.5, 1.72); shape.lineTo(0.5, 1.72); shape.lineTo(1.24, 1.46);
    shape.lineTo(2.26, -0.35); shape.lineTo(1.72, -0.65); shape.lineTo(1.18, 0.42);
    shape.lineTo(1.2, -1.66); shape.quadraticCurveTo(0, -1.74, -1.2, -1.66);
    shape.lineTo(-1.18, 0.42); shape.lineTo(-1.72, -0.65); shape.lineTo(-2.26, -0.35);
    shape.lineTo(-1.24, 1.46); shape.closePath();
  } else {
    minX = -2.3; maxX = 2.3; minZ = -1.72; maxZ = 1.72; depth = 0.075;
    shape.moveTo(-0.46, 1.56); shape.quadraticCurveTo(0, 1.26, 0.46, 1.56);
    shape.lineTo(1.14, 1.4); shape.lineTo(2.2, -0.32); shape.lineTo(1.74, -0.6);
    shape.lineTo(1.1, 0.38); shape.lineTo(1.06, -1.55); shape.quadraticCurveTo(0, -1.62, -1.06, -1.55);
    shape.lineTo(-1.1, 0.38); shape.lineTo(-1.74, -0.6); shape.lineTo(-2.2, -0.32);
    shape.lineTo(-1.14, 1.4); shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: depth * 0.42, bevelSize: 0.025, bevelSegments: 3, curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const amp = shapeType === 'coat' ? 0.026 : shapeType === 'sweater' ? 0.02 : 0.013;
    pos.setY(i, y + Math.sin(x * 3.0 + z * 1.6) * amp + Math.cos(z * 2.8 - x * 1.3) * amp * 0.7 + 0.05);
    uv.setXY(i, THREE.MathUtils.clamp((x - minX) / (maxX - minX), 0.01, 0.99), THREE.MathUtils.clamp(1 - (z - minZ) / (maxZ - minZ), 0.01, 0.99));
  }
  geo.computeVertexNormals();
  uv.needsUpdate = true;

  const mesh = new THREE.Mesh(geo, mat);
  group.add(mesh);
  return group;
}

function applyMaterialMode() {
  if (!currentRoot) return;
  currentRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    if (viewMode === 'orig') obj.material = originalMats.get(obj) || clayMat;
    else if (viewMode === 'clay') obj.material = clayMat;
    else obj.material = uvMat;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => { if (m) m.wireframe = wireframe; });
  });
}

function mountModelToStage(root, item) {
  if (currentRoot) scene.remove(currentRoot);
  originalMats.clear();

  let meshCount = 0, triCount = 0, hasUV = false;
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    meshCount++;
    if (obj.geometry.attributes.uv) hasUV = true;
    if (obj.geometry.index) triCount += obj.geometry.index.count / 3;
    else if (obj.geometry.attributes.position) triCount += obj.geometry.attributes.position.count / 3;
    originalMats.set(obj, obj.material);
  });

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  root.scale.multiplyScalar(2.8 / maxDim);
  root.updateMatrixWorld(true);

  const box2 = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  box2.getCenter(center);
  root.position.set(-center.x, -box2.min.y, -center.z);

  currentRoot = root;
  scene.add(root);
  applyMaterialMode();

  const isFlat = Boolean(item.texKey);
  controls.target.set(0, (box2.max.y - box2.min.y) * 0.45, 0);
  camera.position.set(0, isFlat ? 3.2 : 1.8, isFlat ? 2.6 : 4.2);

  document.getElementById('model-info').innerHTML =
    `<strong>${item.name}</strong> 来源: ${item.source} · ${item.sizeKB}KB · ${meshCount} 网格 · ${Math.round(triCount).toLocaleString()} 面 · UV: ${hasUV ? '✅ 完整' : '❌ 缺失'}`;
}

function selectModel(item) {
  document.querySelectorAll('.model-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.id === item.id);
  });

  if (item.residueModelId) {
    const group =
      item.residueModelId === '__tray__'
        ? createLostAndFoundTray()
        : createResidue3DModel(item.residueModelId);
    mountModelToStage(group, item);
    return;
  }

  if (item.texKey) {
    const group = buildAIFlatPreviewGroup(item);
    mountModelToStage(group, item);
    return;
  }

  document.getElementById('model-info').innerHTML = `<strong>${item.name}</strong> 解析中...`;
  loader.parse(
    b64ToBuf(item.b64),
    '',
    (gltf) => mountModelToStage(gltf.scene, item),
    (err) => {
      document.getElementById('model-info').innerHTML = `<strong>${item.name}</strong> 加载失败: ${err.message || err}`;
    }
  );
}

// 渲染左侧 18 款分类清单
const listEl = document.getElementById('model-list');
const cats = [...new Set(ALL_ITEMS.map((m) => m.cat))];
cats.forEach((cat) => {
  const title = document.createElement('div');
  title.className = 'cat-title';
  title.textContent = cat;
  listEl.appendChild(title);

  ALL_ITEMS.filter((m) => m.cat === cat).forEach((item) => {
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

// 默认展示第一款 AI 写实平铺 T 恤
selectModel(ALL_ITEMS[0]);

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
