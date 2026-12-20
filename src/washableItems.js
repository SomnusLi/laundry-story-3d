import * as THREE from 'three';
import { STAIN_TYPES, POTIONS, RESIDUE_POOL } from './data.js';
import { getFabricTextureImage } from './modelLoader.js';
import { createResidue3DModel } from './residueModels.js';

/**
 * 3D 可洗物品（v0.5.0 接入真实开源 .glb 模型 + 真实 UV 采样随机污渍 + 随机残留物事件）
 */
export class WashableItem {
  constructor(itemDef, isVip = false, gltfScene = null) {
    this.itemDef = itemDef;
    this.typeId = itemDef.shapeType || itemDef.id;
    this.fragility = itemDef.fragility || 1.0;
    this.isVip = isVip;
    this.gltfScene = gltfScene;
    this.group = new THREE.Group();
    this.hazards = [];
    this.removedHazards = 0;
    this.totalHazards = 0;

    // 衣物完好度（用错药水会扣除，归零则损毁）
    this.integrity = 100;
    this.lastDamageTime = 0;

    // 随机生成的独立污渍斑块
    this.stains = [];
    this.presentStainTypes = [];

    // 真实模型顶面采样点（用于精准贴合污渍 UV 与残留物 3D 位置）
    this.surfaceSamples = [];

    // 512x512 多图层动态贴图
    this.texSize = 512;
    this.baseCanvas = this.createCanvas();
    this.dirtCanvas = this.createCanvas();
    this.damageCanvas = this.createCanvas();
    this.foamCanvas = this.createCanvas();
    this.wetCanvas = this.createCanvas();
    this.polishCanvas = this.createCanvas();
    this.compositeCanvas = this.createCanvas();

    this.baseCtx = this.baseCanvas.getContext('2d');
    this.dirtCtx = this.dirtCanvas.getContext('2d');
    this.damageCtx = this.damageCanvas.getContext('2d');
    this.foamCtx = this.foamCanvas.getContext('2d');
    this.wetCtx = this.wetCanvas.getContext('2d');
    this.polishCtx = this.polishCanvas.getContext('2d');
    this.compCtx = this.compositeCanvas.getContext('2d');

    // 优先使用照片级 AI 织物贴图生成高精度 3D 凹凸纹理（立体织纹与毛线感拉满）
    this.aiFabricImg = getFabricTextureImage(this.typeId);
    this.bumpTexture = this.aiFabricImg
      ? this.createAIBumpTexture(this.aiFabricImg)
      : this.createFabricBumpTexture();

    this.gridRes = 16;
    this.validMask = new Uint8Array(this.gridRes * this.gridRes);
    this.validCount = 0;
    this.wetGrid = new Uint8Array(this.gridRes * this.gridRes); // 1 表示该区域潮湿，需吹干
    this.polishGrid = new Uint8Array(this.gridRes * this.gridRes);
    this.hasEverWet = false;

    this.texture = new THREE.CanvasTexture(this.compositeCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = false; // glTF 模型原生 UV 规范要求 flipY = false
    this.texture.anisotropy = 4;

    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      bumpMap: this.bumpTexture,
      bumpScale: this.typeId === 'carpet' || this.typeId === 'sweater' ? 0.042 : 0.024,
      roughness: this.itemDef.tier === 'couture' ? 0.56 : 0.8,
      metalness: this.itemDef.tier === 'couture' ? 0.08 : 0.03,
      side: THREE.DoubleSide,
    });

    // 脏标记：避免高频 pointermove 重复合成上传 512x512 贴图造成卡顿
    this._textureDirty = false;

    // 1. 按 8 大分类装配独立 3D 造型
    if (this.gltfScene) {
      this.setupExternalGLTFModel(this.gltfScene);
    } else {
      this.texture.flipY = true;
      if (this.typeId === 'carpet') {
        this.buildRealisticCarpet();
      } else {
        this.buildFlatGarment(this.typeId);
      }
    }

    // 2. 绘制底层干净纹理、在真实表面生成随机污渍与随机残留物
    this.drawBasePattern();
    this.generateRandomStains();
    this.renderStainsToDirtCanvas();
    this.spawnRandomResidues();
    this.updateComposite(true);
  }

  createCanvas() {
    const c = document.createElement('canvas');
    c.width = this.texSize;
    c.height = this.texSize;
    return c;
  }

  /**
   * 直接用照片级 AI 织物贴图构建真实 3D 凹凸纹理，让光照打在毛线/牛仔斜纹/羽绒缝线上
   */
  createAIBumpTexture(img) {
    const tex = new THREE.Texture(img);
    tex.flipY = this.typeId === 'carpet' || !this.gltfScene;
    tex.needsUpdate = true;
    return tex;
  }

  createFabricBumpTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const v = (x + y) % 8 === 0 ? 155 : 112;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
  }

  /**
   * 适配外部开源 .glb 模型：自动缩放居中、保留专业不重叠 UV、采样表面点
   */
  setupExternalGLTFModel(root) {
    const holder = new THREE.Group();
    holder.add(root);

    // 针对 T 恤将其平铺放倒在工作台上（正面朝上），方便手洗与 360° 翻转
    if (this.typeId === 'tshirt') {
      root.rotation.x = -Math.PI / 2;
    } else if (this.typeId === 'sneaker') {
      root.rotation.y = Math.PI * 0.25;
    }

    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const targetSpan = this.typeId === 'sneaker' ? 3.2 : this.typeId === 'quilt' ? 3.1 : 3.5;
    const scale = targetSpan / maxDim;

    root.scale.multiplyScalar(scale);
    holder.updateMatrixWorld(true);

    // 重新计算缩放后包围盒，居中并稳稳落到工作台垫上 (y = 0.04)
    const box2 = new THREE.Box3().setFromObject(holder);
    const center2 = new THREE.Vector3();
    box2.getCenter(center2);
    holder.position.set(-center2.x, -box2.min.y + 0.04, -center2.z);
    holder.updateMatrixWorld(true);

    this.group.add(holder);

    // 遍历所有网格：赋予动态清洗材质并统计有效 UV 网格
    holder.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const geo = obj.geometry;
      if (!geo.attributes.uv) return;

      obj.material = this.material;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.userData.washable = true;

      const uvAttr = geo.attributes.uv;
      const stride = Math.max(1, Math.floor(uvAttr.count / 180));
      for (let i = 0; i < uvAttr.count; i += stride) {
        const u = THREE.MathUtils.clamp(uvAttr.getX(i), 0.01, 0.99);
        const v = THREE.MathUtils.clamp(uvAttr.getY(i), 0.01, 0.99);
        const gx = Math.min(this.gridRes - 1, Math.floor(u * this.gridRes));
        const gy = Math.min(this.gridRes - 1, Math.floor(v * this.gridRes));
        const idx = gy * this.gridRes + gx;
        if (this.validMask[idx] === 0) {
          this.validMask[idx] = 1;
          this.validCount++;
        }
      }
    });

    // 核心根治：从正上方发射密集外部射线，只取最外层第一个交点 hits[0]，
    // 100% 保证污渍和残留物只落在玩家肉眼可见、鼠标直接可点的外表面！
    this.sampleOuterVisibleSurface(holder, box2);
  }

  /**
   * 外部物理射线采样：从模型包围盒正上方均匀向下发射射线，仅采集最外层表面交点
   */
  sampleOuterVisibleSurface(targetGroup, bounds) {
    const raycaster = new THREE.Raycaster();
    const downDir = new THREE.Vector3(0, -1, 0);
    const sizeX = bounds.max.x - bounds.min.x;
    const sizeZ = bounds.max.z - bounds.min.z;
    const startY = bounds.max.y + 4.0;
    const steps = 14;

    for (let ix = 1; ix < steps; ix++) {
      for (let iz = 1; iz < steps; iz++) {
        const rx = bounds.min.x + (ix / steps) * sizeX;
        const rz = bounds.min.z + (iz / steps) * sizeZ;
        raycaster.set(new THREE.Vector3(rx, startY, rz), downDir);
        const hits = raycaster.intersectObject(targetGroup, true);
        if (hits.length === 0) continue;

        const topHit = hits[0];
        if (!topHit.uv || !topHit.face) continue;

        const worldNormal = topHit.face.normal
          .clone()
          .transformDirection(topHit.object.matrixWorld)
          .normalize();
        // 只保留外表面朝上的击中点
        if (worldNormal.y < 0.2) continue;

        this.surfaceSamples.push({
          pos: topHit.point.clone(),
          normal: worldNormal,
          u: THREE.MathUtils.clamp(topHit.uv.x, 0.02, 0.98),
          v: THREE.MathUtils.clamp(topHit.uv.y, 0.02, 0.98),
        });
      }
    }
  }

  /**
   * 统一构建 5 种平面感写实平铺服装（T恤/长袖衬衫/长裤/蓬松外套/针织毛衣）
   * 拥有各自独立剪裁轮廓、自然薄布微褶皱与 100% 不重叠平面 UV
   */
  buildFlatGarment(shapeType) {
    const shape = new THREE.Shape();
    let minX = -2.15, maxX = 2.15, minZ = -1.72, maxZ = 1.72;
    let depth = 0.035;

    if (shapeType === 'tshirt') {
      shape.moveTo(-0.48, 1.56);
      shape.quadraticCurveTo(0, 1.24, 0.48, 1.56);
      shape.lineTo(1.12, 1.4);
      shape.lineTo(2.05, 0.72);
      shape.quadraticCurveTo(2.08, 0.66, 2.02, 0.6);
      shape.lineTo(1.56, -0.02);
      shape.quadraticCurveTo(1.22, 0.22, 1.12, 0.14);
      shape.lineTo(1.1, -1.58);
      shape.quadraticCurveTo(0, -1.66, -1.1, -1.58);
      shape.lineTo(-1.12, 0.14);
      shape.quadraticCurveTo(-1.22, 0.22, -1.56, -0.02);
      shape.lineTo(-2.02, 0.6);
      shape.quadraticCurveTo(-2.08, 0.66, -2.05, 0.72);
      shape.lineTo(-1.12, 1.4);
      shape.closePath();
    } else if (shapeType === 'shirt') {
      // 长袖商务翻领衬衫
      minX = -2.35; maxX = 2.35; minZ = -1.75; maxZ = 1.75;
      shape.moveTo(-0.42, 1.62);
      shape.lineTo(0, 1.32);
      shape.lineTo(0.42, 1.62);
      shape.lineTo(1.08, 1.44);
      shape.lineTo(2.26, -0.42);
      shape.lineTo(1.82, -0.68);
      shape.lineTo(1.06, 0.42);
      shape.lineTo(1.04, -1.58);
      shape.quadraticCurveTo(0, -1.68, -1.04, -1.58);
      shape.lineTo(-1.06, 0.42);
      shape.lineTo(-1.82, -0.68);
      shape.lineTo(-2.26, -0.42);
      shape.lineTo(-1.08, 1.44);
      shape.closePath();
    } else if (shapeType === 'pants') {
      // 平铺双腿长裤
      minX = -1.35; maxX = 1.35; minZ = -1.85; maxZ = 1.85;
      depth = 0.045;
      shape.moveTo(-1.02, 1.72);
      shape.lineTo(1.02, 1.72);
      shape.lineTo(1.16, -1.72);
      shape.lineTo(0.32, -1.72);
      shape.lineTo(0.06, 0.35);
      shape.quadraticCurveTo(0, 0.45, -0.06, 0.35);
      shape.lineTo(-0.32, -1.72);
      shape.lineTo(-1.16, -1.72);
      shape.closePath();
    } else if (shapeType === 'coat') {
      // 宽大立领蓬松外套 / 羽绒服 / 夹克
      minX = -2.35; maxX = 2.35; minZ = -1.82; maxZ = 1.82;
      depth = 0.095;
      shape.moveTo(-0.5, 1.72);
      shape.lineTo(0.5, 1.72);
      shape.lineTo(1.24, 1.46);
      shape.lineTo(2.26, -0.35);
      shape.lineTo(1.72, -0.65);
      shape.lineTo(1.18, 0.42);
      shape.lineTo(1.2, -1.66);
      shape.quadraticCurveTo(0, -1.74, -1.2, -1.66);
      shape.lineTo(-1.18, 0.42);
      shape.lineTo(-1.72, -0.65);
      shape.lineTo(-2.26, -0.35);
      shape.lineTo(-1.24, 1.46);
      shape.closePath();
    } else {
      // sweater: 圆领厚织长袖毛衣
      minX = -2.3; maxX = 2.3; minZ = -1.72; maxZ = 1.72;
      depth = 0.075;
      shape.moveTo(-0.46, 1.56);
      shape.quadraticCurveTo(0, 1.26, 0.46, 1.56);
      shape.lineTo(1.14, 1.4);
      shape.lineTo(2.2, -0.32);
      shape.lineTo(1.74, -0.6);
      shape.lineTo(1.1, 0.38);
      shape.lineTo(1.06, -1.55);
      shape.quadraticCurveTo(0, -1.62, -1.06, -1.55);
      shape.lineTo(-1.1, 0.38);
      shape.lineTo(-1.74, -0.6);
      shape.lineTo(-2.2, -0.32);
      shape.lineTo(-1.14, 1.4);
      shape.closePath();
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.42,
      bevelSize: 0.025,
      bevelSegments: 3,
      curveSegments: 24,
    });
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // 外套/毛衣增加柔和蓬松感，衬衫/T恤保持轻柔平铺褶皱
      const amp = shapeType === 'coat' ? 0.026 : shapeType === 'sweater' ? 0.02 : 0.013;
      const gentleFold =
        Math.sin(x * 3.0 + z * 1.6) * amp + Math.cos(z * 2.8 - x * 1.3) * (amp * 0.7);
      pos.setY(i, y + gentleFold + 0.055);

      const u = THREE.MathUtils.clamp((x - minX) / spanX, 0.02, 0.98);
      const v = THREE.MathUtils.clamp(1 - (z - minZ) / spanZ, 0.02, 0.98);
      uv.setXY(i, u, v);

      const gx = Math.min(this.gridRes - 1, Math.floor(u * this.gridRes));
      const gy = Math.min(this.gridRes - 1, Math.floor((1 - v) * this.gridRes));
      const idx = gy * this.gridRes + gx;
      if (this.validMask[idx] === 0) {
        this.validMask[idx] = 1;
        this.validCount++;
      }
    }
    geo.computeVertexNormals();
    uv.needsUpdate = true;

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.washable = true;
    this.group.add(mesh);

    this.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(mesh);
    this.sampleOuterVisibleSurface(mesh, bounds);
  }

  /**
   * 复古波斯地毯（高细分柔和微卷 + 两侧自然编织流苏）
   */
  buildRealisticCarpet() {
    const geo = new THREE.BoxGeometry(3.9, 0.12, 2.75, 40, 1, 28);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const cornerLift = Math.max(0, (Math.abs(x) - 1.55) * (Math.abs(z) - 1.0)) * 0.22;
      const wave = Math.sin(x * 2.2) * Math.cos(z * 2.4) * 0.015;
      pos.setY(i, y + cornerLift + wave);

      const u = THREE.MathUtils.clamp((x + 2.0) / 4.0, 0.02, 0.98);
      const v = THREE.MathUtils.clamp(1 - (z + 1.42) / 2.84, 0.02, 0.98);
      uv.setXY(i, u, v);

      const gx = Math.min(this.gridRes - 1, Math.floor(u * this.gridRes));
      const gy = Math.min(this.gridRes - 1, Math.floor((1 - v) * this.gridRes));
      const idx = gy * this.gridRes + gx;
      if (this.validMask[idx] === 0) {
        this.validMask[idx] = 1;
        this.validCount++;
      }

      if (y > 0 && Math.abs(x) < 1.55 && Math.abs(z) < 1.05 && i % 7 === 0) {
        this.surfaceSamples.push({
          pos: new THREE.Vector3(x, y + 0.12, z),
          u,
          v,
        });
      }
    }
    geo.computeVertexNormals();
    uv.needsUpdate = true;

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.y = 0.09;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.washable = true;
    this.group.add(mesh);

    // 两侧细腻编织流苏
    const fringeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 });
    const fringeGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.3, 6);
    fringeGeo.rotateZ(Math.PI / 2);
    for (let z = -1.28; z <= 1.3; z += 0.13) {
      const fL = new THREE.Mesh(fringeGeo, fringeMat);
      fL.position.set(-2.08, 0.05, z);
      fL.rotation.y = (Math.random() - 0.5) * 0.16;
      this.group.add(fL);

      const fR = new THREE.Mesh(fringeGeo, fringeMat);
      fR.position.set(2.08, 0.05, z);
      fR.rotation.y = (Math.random() - 0.5) * 0.16;
      this.group.add(fR);
    }
  }

  /**
   * 统一将 (u, v) 映射到 Canvas 像素坐标（兼容 glTF flipY=false 与 地毯 flipY=true）
   */
  uvToCanvasXY(u, v) {
    const S = this.texSize;
    const cx = u * S;
    const cy = this.texture.flipY ? (1 - v) * S : v * S;
    return [cx, cy];
  }

  /**
   * 叠加真实平铺布料柔和斜向褶皱阴影与边缘暗角，显著消除纯色平纸感
   */
  drawClothFoldShading(ctx, S) {
    // 1. 柔和斜向褶皱光影条纹
    const foldGrad = ctx.createLinearGradient(0, 0, S, S * 0.85);
    foldGrad.addColorStop(0, 'rgba(15, 23, 42, 0.08)');
    foldGrad.addColorStop(0.22, 'rgba(255, 255, 255, 0.14)');
    foldGrad.addColorStop(0.45, 'rgba(15, 23, 42, 0.09)');
    foldGrad.addColorStop(0.68, 'rgba(255, 255, 255, 0.12)');
    foldGrad.addColorStop(0.88, 'rgba(15, 23, 42, 0.11)');
    foldGrad.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(0, 0, S, S);

    // 2. 轻微边缘环境光遮蔽（AO）
    const ao = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.25, S * 0.5, S * 0.5, S * 0.68);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(1, 'rgba(15,23,42,0.14)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, 0, S, S);
  }

  /**
   * 将照片级 AI 写实布料贴图绘制到画布，并按当前材质色板进行柔和染色（保留全部真实织纹与布褶）
   */
  drawAIFabricBase(ctx, S, tintHex, tintAlpha = 0.55) {
    if (!this.aiFabricImg) return false;
    ctx.drawImage(this.aiFabricImg, 0, 0, S, S);
    if (tintHex && tintAlpha > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = tintAlpha;
      ctx.fillStyle = tintHex;
      ctx.fillRect(0, 0, S, S);
      ctx.restore();
    }
    return true;
  }

  drawBasePattern() {
    const ctx = this.baseCtx;
    const S = this.texSize;
    const pal = this.itemDef.palette || { bg: '#f8fafc', collar: '#e2e8f0', accent: '#0ea5e9', sub: '#f59e0b' };

    if (this.typeId === 'tshirt') {
      if (!this.drawAIFabricBase(ctx, S, pal.bg, 0.45)) {
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, S, S);
      }
      ctx.strokeStyle = pal.collar;
      ctx.lineWidth = 14;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(S * 0.5, S * 0.04, S * 0.115, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#334155';
      ctx.fillRect(S * 0.475, S * 0.135, S * 0.05, 10);

      // 胸口精致复古印花（带柔和融合让布料纹理透出来）
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = pal.sub;
      ctx.beginPath(); ctx.arc(S * 0.5, S * 0.37, 44, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(S * 0.35, S * 0.41, S * 0.3, 12);
      ctx.fillRect(S * 0.39, S * 0.45, S * 0.22, 8);
      ctx.restore();
    } else if (this.typeId === 'shirt') {
      if (!this.drawAIFabricBase(ctx, S, pal.bg, 0.42)) {
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, S, S);
      }
      // 门襟阴影与一排立体高光纽扣
      ctx.fillStyle = 'rgba(15,23,42,0.08)';
      ctx.fillRect(S * 0.48, S * 0.14, S * 0.04, S * 0.82);
      for (let y = S * 0.2; y < S * 0.88; y += 54) {
        ctx.fillStyle = 'rgba(15,23,42,0.28)';
        ctx.beginPath(); ctx.arc(S * 0.504, y + 2, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pal.accent;
        ctx.beginPath(); ctx.arc(S * 0.5, y, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath(); ctx.arc(S * 0.496, y - 1.5, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(S * 0.57, S * 0.28, S * 0.1, S * 0.12);
      ctx.globalAlpha = 1;
    } else if (this.typeId === 'pants') {
      // 牛仔裤原汁原味保留 AI 写实复古水洗牛仔布，其他裤装柔和染色
      const isDenim = this.itemDef.id === 'pants_denim';
      if (!this.drawAIFabricBase(ctx, S, isDenim ? null : pal.bg, isDenim ? 0 : 0.72)) {
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, S, S);
      }
      // 腰头压线、门襟虚线与金属扣
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.fillRect(0, 0, S, S * 0.1);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(S * 0.5, S * 0.1);
      ctx.lineTo(S * 0.5, S * 0.35);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.arc(S * 0.5, S * 0.055, 9, 0, Math.PI * 2); ctx.fill();
    } else if (this.typeId === 'coat') {
      const tintAlpha = this.itemDef.id === 'coat_down' ? 0.35 : 0.78;
      if (!this.drawAIFabricBase(ctx, S, pal.bg, tintAlpha)) {
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, S, S);
      }
      // 中央金属拉链与两侧斜插口袋
      ctx.fillStyle = pal.accent;
      ctx.fillRect(S * 0.492, S * 0.08, S * 0.016, S * 0.88);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(S * 0.32, S * 0.58); ctx.lineTo(S * 0.37, S * 0.72);
      ctx.moveTo(S * 0.68, S * 0.58); ctx.lineTo(S * 0.63, S * 0.72);
      ctx.stroke();
    } else if (this.typeId === 'sweater') {
      const tintAlpha = this.itemDef.id === 'sweater_cashmere' ? 0.25 : 0.68;
      if (!this.drawAIFabricBase(ctx, S, pal.bg, tintAlpha)) {
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, S, S);
      }
      ctx.fillStyle = 'rgba(15,23,42,0.14)';
      ctx.fillRect(0, S * 0.89, S, S * 0.11);
    } else if (this.typeId === 'accessory') {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.2;
      for (let y = 12; y < S; y += 22) {
        for (let x = 12; x < S; x += 22) {
          ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      this.drawClothFoldShading(ctx, S);
    } else if (this.typeId === 'sneaker') {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = pal.sub || 'rgba(37, 99, 235, 0.2)';
      ctx.globalAlpha = 0.22;
      for (let y = 8; y < S; y += 14) {
        for (let x = 8; x < S; x += 14) {
          ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.32;
      ctx.fillRect(0, S * 0.4, S, S * 0.22);
      ctx.globalAlpha = 1;
    } else if (this.typeId === 'quilt') {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.26;
      ctx.lineWidth = 3;
      const step = 48;
      for (let i = -S; i < S * 2; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + S, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i + S, 0); ctx.lineTo(i, S); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (this.typeId === 'carpet') {
      // 照片级 AI 复古波斯地毯（经典波斯毯原色展示，其他款式叠柔和色调区分）
      const isClassic = this.itemDef.id === 'carpet_persian';
      if (!this.drawAIFabricBase(ctx, S, isClassic ? null : pal.bg, isClassic ? 0 : 0.48)) {
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, S, S);
      }
    }
  }

  /**
   * 严格零重叠随机污渍生成：
   * 同时校验 UV 安全间距（含溅射边缘）与 3D 空间距离，确保不同污渍清晰分离、互不误伤
   */
  generateRandomStains() {
    const allKeys = Object.keys(STAIN_TYPES).sort(() => Math.random() - 0.5);
    const typeCount = this.isVip ? 3 : 2 + (Math.random() > 0.5 ? 1 : 0);
    const plannedTypes = allKeys.slice(0, typeCount);

    const targetCount = this.isVip ? 6 : 5;
    const pool = this.surfaceSamples.length > 0 ? this.surfaceSamples : [];
    const placedTypes = new Set();

    for (let i = 0; i < targetCount; i++) {
      const typeId = plannedTypes[i % plannedTypes.length];
      const radiusNorm = 0.068 + Math.random() * 0.022;
      let chosen = null;

      if (pool.length > 0) {
        // 最多尝试 90 次寻找严格不重叠的有效表面落点
        for (let tries = 0; tries < 90; tries++) {
          const cand = pool[Math.floor(Math.random() * pool.length)];
          const overlaps = this.stains.some((s) => {
            const minUvDist = (s.radiusNorm + radiusNorm) * 1.55;
            const uvTooClose = Math.hypot(s.u - cand.u, s.v - cand.v) < minUvDist;
            const posTooClose =
              s.worldPos && cand.pos ? s.worldPos.distanceTo(cand.pos) < 0.72 : false;
            return uvTooClose || posTooClose;
          });
          if (!overlaps) {
            chosen = cand;
            break;
          }
        }
      }

      // 若空间已满宁缺毋滥，绝不强行重叠覆盖已有污渍
      if (!chosen) continue;

      const subBlobs = [];
      for (let b = 0; b < 5; b++) {
        subBlobs.push({
          ox: (Math.random() - 0.5) * radiusNorm * 0.75,
          oy: (Math.random() - 0.5) * radiusNorm * 0.75,
          rScale: 0.48 + Math.random() * 0.42,
        });
      }

      this.stains.push({
        id: this.stains.length,
        typeId,
        u: chosen.u,
        v: chosen.v,
        worldPos: chosen.pos ? chosen.pos.clone() : null,
        radiusNorm,
        treated: 0, // 药水分解进度 0~1
        rinsed: 0,  // 水枪冲净进度 0~1（必须先分解才能高效冲净）
        hasHiddenTreasure: false,
        treasureClaimed: false,
        subBlobs,
      });
      placedTypes.add(typeId);
    }

    // 泥下寻宝：随机挑选 1 块污渍底下暗藏一枚闪亮复古金币，冲净后弹出！
    if (this.stains.length > 0) {
      const idx = Math.floor(Math.random() * this.stains.length);
      this.stains[idx].hasHiddenTreasure = true;
    }

    this.presentStainTypes = Array.from(placedTypes);
  }

  renderStainsToDirtCanvas() {
    const ctx = this.dirtCtx;
    const S = this.texSize;
    ctx.clearRect(0, 0, S, S);

    ctx.fillStyle = 'rgba(110, 96, 80, 0.2)';
    ctx.fillRect(0, 0, S, S);

    for (const s of this.stains) {
      const def = STAIN_TYPES[s.typeId];
      const [cx, cy] = this.uvToCanvasXY(s.u, s.v);
      const baseR = s.radiusNorm * S;

      s.subBlobs.forEach((b) => {
        const bx = cx + b.ox * S;
        const by = cy + b.oy * S;
        const br = baseR * b.rScale;
        const grad = ctx.createRadialGradient(bx, by, br * 0.15, bx, by, br);
        grad.addColorStop(0, def.rgbaCore);
        grad.addColorStop(0.6, def.rgbaMid);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.save();
      ctx.strokeStyle = def.colorHex;
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * 随机在真实模型表面生成 3 个精细 3D 实物残留物：
   * 1 个盲盒暗袋 (blindbox) + 1 个拖拽拔出物 (drag) + 1 个来回刮除物 (scrub)
   */
  spawnRandomResidues() {
    const blindboxes = RESIDUE_POOL.filter((r) => r.interaction === 'blindbox').sort(() => Math.random() - 0.5);
    const drags = RESIDUE_POOL.filter((r) => r.interaction === 'drag').sort(() => Math.random() - 0.5);
    const scrubs = RESIDUE_POOL.filter((r) => r.interaction === 'scrub').sort(() => Math.random() - 0.5);
    const picked = [blindboxes[0], drags[0], scrubs[0]].filter(Boolean);

    const chosenPositions = [];
    const pool = this.surfaceSamples;

    picked.forEach((resDef, idx) => {
      let chosenSample = {
        pos: new THREE.Vector3((idx - 1) * 0.85, 0.45, idx % 2 === 0 ? -0.35 : 0.35),
        normal: new THREE.Vector3(0, 1, 0),
      };
      if (pool.length > 0) {
        for (let tries = 0; tries < 35; tries++) {
          const cand = pool[Math.floor(Math.random() * pool.length)];
          const farEnough = chosenPositions.every((p) => p.distanceTo(cand.pos) > 0.72);
          if (farEnough) {
            chosenSample = cand;
            break;
          }
          chosenSample = cand;
        }
      }
      const normal = chosenSample.normal || new THREE.Vector3(0, 1, 0);
      const finalPos = chosenSample.pos.clone().addScaledVector(normal, 0.08);
      chosenPositions.push(finalPos);
      this.addHazard([finalPos.x, finalPos.y, finalPos.z], resDef);
    });
  }

  addHazard(pos, residueDef) {
    const holder = new THREE.Group();
    holder.position.set(...pos);

    // 盲盒先以鼓鼓的神秘袋呈现，其余直接呈现精细多部件 3D 实物模型（彻底告别方块）
    const visualModelId = residueDef.interaction === 'blindbox' ? 'mystery_pouch' : residueDef.modelId;
    const model3D = createResidue3DModel(visualModelId);
    model3D.scale.setScalar(1.22);
    model3D.rotation.y = Math.random() * Math.PI * 2;
    holder.add(model3D);

    // 透明碰撞热球，确保任何角度点击/拖拽/刮擦都无比顺滑
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.position.y = 0.12;
    holder.add(hitSphere);

    // 交互类型色标光环（金色=盲盒翻找，青色=按住拖拽拔出，橙红=来回刮除）
    const ringColor =
      residueDef.interaction === 'blindbox'
        ? 0xf59e0b
        : residueDef.interaction === 'drag'
        ? 0x0ea5e9
        : 0xf43f5e;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.29, 24),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    holder.add(ring);

    holder.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.isHazard = true;
        obj.userData.hazardGroup = holder;
        obj.userData.residueDef = residueDef;
      }
    });

    holder.userData.ring = ring;
    holder.userData.model3D = model3D;
    holder.userData.residueDef = residueDef;
    holder.userData.originPos = holder.position.clone();
    holder.userData.scrubProgress = 0; // 刮除进度 0~1

    this.group.add(holder);
    this.hazards.push(holder);
    this.totalHazards++;
  }

  /**
   * 漏墨签字笔拔太猛时，在衣服上甩出一小块墨水污渍
   */
  addInkSplashAt(u, v) {
    const [cx, cy] = this.uvToCanvasXY(u, v);
    const ctx = this.dirtCtx;
    const r = 34;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, 'rgba(30, 58, 138, 0.92)');
    grad.addColorStop(0.65, 'rgba(37, 99, 235, 0.55)');
    grad.addColorStop(1, 'rgba(37, 99, 235, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    this.updateComposite();
  }

  removeHazard(hazardGroup) {
    const idx = this.hazards.indexOf(hazardGroup);
    if (idx === -1) return false;
    this.hazards.splice(idx, 1);
    this.group.remove(hazardGroup);
    this.removedHazards++;
    return true;
  }

  getStainAtUV(u, v) {
    let best = null;
    let bestDist = Infinity;
    for (const s of this.stains) {
      const dist = Math.hypot(s.u - u, s.v - v);
      if (dist <= s.radiusNorm * 1.05 && dist < bestDist) {
        best = s;
        bestDist = dist;
      }
    }
    return best;
  }

  applyPotionAtUV(u, v, potionId, brushRadiusPx = 42, forceMult = 1.0) {
    const [cx, cy] = this.uvToCanvasXY(u, v);
    const potion = POTIONS.find((p) => p.id === potionId);
    const stain = this.getStainAtUV(u, v);

    if (!stain) {
      this.drawFoamDab(cx, cy, brushRadiusPx * 0.55, 'rgba(255,255,255,0.45)');
      this.updateComposite();
      return { status: 'empty', stain: null, integrity: this.integrity };
    }

    if (potion.targetStain === stain.typeId) {
      stain.treated = Math.min(1, stain.treated + 0.12 * forceMult);
      if (stain.treated >= 0.85) stain.treated = 1;
      this.drawFoamDab(cx, cy, brushRadiusPx * (0.78 + forceMult * 0.12), potion.foamColor);
      this.eraseCircle(this.dirtCtx, cx, cy, brushRadiusPx * 0.5, 0.22);
      this.updateComposite();
      return { status: 'match', stain, integrity: this.integrity };
    }

    const now = performance.now();
    if (now - this.lastDamageTime > 260) {
      this.lastDamageTime = now;
      const dmg = Math.max(4, Math.round(8 * this.fragility));
      this.integrity = Math.max(0, this.integrity - dmg);
      this.drawChemicalBurn(cx, cy, brushRadiusPx * 0.72);
      this.updateComposite();
    }
    return { status: 'wrong', stain, integrity: this.integrity };
  }

  drawFoamDab(cx, cy, r, color) {
    const ctx = this.foamCtx;
    for (let i = 0; i < 4; i++) {
      const ox = cx + (Math.random() - 0.5) * r * 0.8;
      const oy = cy + (Math.random() - 0.5) * r * 0.8;
      const br = r * (0.4 + Math.random() * 0.45);
      const grad = ctx.createRadialGradient(ox, oy, br * 0.15, ox, oy, br);
      grad.addColorStop(0, color);
      grad.addColorStop(0.7, 'rgba(255,255,255,0.65)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ox, oy, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawChemicalBurn(cx, cy, r) {
    const ctx = this.damageCtx;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, 'rgba(30, 27, 24, 0.75)');
    grad.addColorStop(0.55, 'rgba(180, 83, 9, 0.45)');
    grad.addColorStop(1, 'rgba(254, 202, 202, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * 娇贵面料被鼠标高速猛搓造成的轻微起球/磨损
   */
  applyRoughWashDamage(u, v, baseAmount = 4) {
    const now = performance.now();
    if (now - this.lastDamageTime < 550) return false;
    this.lastDamageTime = now;
    const dmg = Math.max(3, Math.round(baseAmount * this.fragility));
    this.integrity = Math.max(0, this.integrity - dmg);
    if (u !== undefined && v !== undefined) {
      const [cx, cy] = this.uvToCanvasXY(u, v);
      const ctx = this.damageCtx;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
      this.updateComposite();
    }
    return true;
  }

  /**
   * 自由使用水枪/吹风/精修工具（真实物理因果 + 鼠标手劲力度倍率）
   * @param {string} toolId 'water' | 'dryer' | 'iron'
   * @param {number} forceMult 鼠标移动速度映射的力度倍率 (0.8 ~ 1.8)
   */
  applyFreeToolAtUV(u, v, toolId, brushRadiusPx = 46, forceMult = 1.0) {
    const S = this.texSize;
    const [cx, cy] = this.uvToCanvasXY(u, v);
    const gridV = this.texture.flipY ? 1 - v : v;
    const effRadius = brushRadiusPx * (0.85 + forceMult * 0.18);

    if (toolId === 'water') {
      this.eraseCircle(this.foamCtx, cx, cy, effRadius * 1.15, 1.0);

      const stain = this.getStainAtUV(u, v);
      let blockedByUntreated = false;
      let treasureFoundPos = null;
      if (stain && stain.rinsed < 1) {
        if (stain.treated >= 0.55) {
          stain.rinsed = Math.min(1, stain.rinsed + 0.18 * forceMult);
          if (stain.rinsed >= 0.85) {
            stain.rinsed = 1;
            const [sx, sy] = this.uvToCanvasXY(stain.u, stain.v);
            this.eraseCircle(this.dirtCtx, sx, sy, stain.radiusNorm * S * 1.35, 1.0);
            if (stain.hasHiddenTreasure && !stain.treasureClaimed) {
              stain.treasureClaimed = true;
              treasureFoundPos = stain.worldPos ? stain.worldPos.clone() : new THREE.Vector3(0, 0.35, 0);
            }
          } else {
            this.eraseCircle(this.dirtCtx, cx, cy, effRadius * 1.05, 0.85);
          }
        } else {
          blockedByUntreated = true;
        }
      } else {
        this.eraseCircle(this.dirtCtx, cx, cy, effRadius * 0.95, 0.55);
      }

      // 真实弄湿布面（标记 wetGrid = 1，需吹风机吹干）
      const wctx = this.wetCtx;
      const grad = wctx.createRadialGradient(cx, cy, 4, cx, cy, brushRadiusPx);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      wctx.fillStyle = grad;
      wctx.beginPath();
      wctx.arc(cx, cy, brushRadiusPx, 0, Math.PI * 2);
      wctx.fill();

      this.hasEverWet = true;
      this.setGridValue(this.wetGrid, u, gridV, brushRadiusPx / S, 1);
      this.material.roughness = 0.36;
      this.updateComposite();
      return { blockedByUntreated, stain, treasureFoundPos };
    }

    if (toolId === 'dryer') {
      // 烘干清除水光层与 wetGrid 潮湿标记
      this.eraseCircle(this.wetCtx, cx, cy, brushRadiusPx * 1.35, 1.0);
      this.setGridValue(this.wetGrid, u, gridV, (brushRadiusPx * 1.3) / S, 0);
      const report = this.getQualityReport();
      this.material.roughness = 0.36 + (report.dryPct / 100) * 0.44;
      if (report.dryPct >= 100) {
        this.wetCtx.clearRect(0, 0, S, S);
      }
      this.updateComposite();
      return {};
    }

    if (toolId === 'iron') {
      const pctx = this.polishCtx;
      const grad = pctx.createRadialGradient(cx, cy, 2, cx, cy, brushRadiusPx);
      grad.addColorStop(0, 'rgba(254, 249, 195, 0.22)');
      grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      pctx.fillStyle = grad;
      pctx.beginPath();
      pctx.arc(cx, cy, brushRadiusPx, 0, Math.PI * 2);
      pctx.fill();
      this.setGridValue(this.polishGrid, u, gridV, (brushRadiusPx * 1.25) / S, 1);
      this.updateComposite();
      return {};
    }

    return {};
  }

  eraseCircle(ctx, x, y, r, alpha = 1.0) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const grad = ctx.createRadialGradient(x, y, r * 0.35, x, y, r);
    grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  setGridValue(grid, u, v, radiusNorm, val) {
    const N = this.gridRes;
    const gx = u * N;
    const gy = v * N;
    const rCells = Math.max(1.3, radiusNorm * N * 1.25);
    const minX = Math.max(0, Math.floor(gx - rCells));
    const maxX = Math.min(N - 1, Math.ceil(gx + rCells));
    const minY = Math.max(0, Math.floor(gy - rCells));
    const maxY = Math.min(N - 1, Math.ceil(gy + rCells));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x + 0.5 - gx;
        const dy = y + 0.5 - gy;
        if (dx * dx + dy * dy <= rCells * rCells) {
          grid[y * N + x] = val;
        }
      }
    }
  }

  /**
   * 实时计算 5 项独立质检指标（自由模式核心状态）
   */
  getQualityReport() {
    // 1. 残留清理
    const hazardsDone = this.removedHazards;
    const hazardsTotal = this.totalHazards;
    const hazardsOk = hazardsDone >= hazardsTotal;

    // 2. 污渍分解（逐块达标）
    const totalStains = Math.max(1, this.stains.length);
    const allTreated = this.stains.every((s) => s.treated >= 0.85);
    const treatedSum = this.stains.reduce((acc, s) => acc + Math.min(1, s.treated / 0.85), 0);
    const treatedPct = allTreated ? 100 : Math.min(99, Math.round((treatedSum / totalStains) * 100));

    // 3. 表面冲刷净度（逐块冲净达标）
    const allRinsed = this.stains.every((s) => s.rinsed >= 0.85);
    const rinsedSum = this.stains.reduce((acc, s) => acc + Math.min(1, s.rinsed / 0.85), 0);
    const cleanPct = allRinsed ? 100 : Math.min(99, Math.round((rinsedSum / totalStains) * 100));

    // 4. 干燥度（初始 100%，被水枪冲湿后会下降，吹风可实时恢复至 100%）
    let wetCells = 0;
    const validTotal = Math.max(1, this.validCount);
    for (let i = 0; i < this.wetGrid.length; i++) {
      if (this.wetGrid[i]) wetCells++;
    }
    const dryPct =
      wetCells <= 2 ? 100 : Math.max(0, Math.round((1 - wetCells / (validTotal * 0.7)) * 100));

    // 5. 蒸汽精修度
    let polishedCells = 0;
    for (let i = 0; i < this.polishGrid.length; i++) {
      if (this.validMask[i] && this.polishGrid[i]) polishedCells++;
    }
    const targetPolishRatio = this.gltfScene ? 0.36 : 0.65;
    const polishPct = Math.min(100, Math.round((polishedCells / validTotal / targetPolishRatio) * 100));

    // 是否可交付：清理完残留且净度 >= 60% 即可随时交货；全达标则完美发光
    const canDeliver = hazardsOk && cleanPct >= 60;
    const isAllPerfect = hazardsOk && treatedPct >= 100 && cleanPct >= 100 && dryPct >= 100 && polishPct >= 100;

    return {
      hazardsDone,
      hazardsTotal,
      hazardsOk,
      treatedPct,
      cleanPct,
      dryPct,
      polishPct,
      canDeliver,
      isAllPerfect,
    };
  }

  /**
   * 标记贴图已脏；immediate=true 时立即合成，否则由主循环每帧统一上传一次，彻底消除涂抹卡顿
   */
  updateComposite(immediate = false) {
    if (!immediate) {
      this._textureDirty = true;
      return;
    }
    this._textureDirty = false;
    const ctx = this.compCtx;
    const S = this.texSize;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(this.baseCanvas, 0, 0);
    ctx.drawImage(this.dirtCanvas, 0, 0);
    ctx.drawImage(this.damageCanvas, 0, 0);
    ctx.drawImage(this.wetCanvas, 0, 0);
    ctx.drawImage(this.foamCanvas, 0, 0);
    ctx.drawImage(this.polishCanvas, 0, 0);
    this.texture.needsUpdate = true;
  }

  /**
   * 供主渲染循环每帧调用一次，按需刷新 GPU 纹理
   */
  flushTexture() {
    if (this._textureDirty) {
      this.updateComposite(true);
    }
  }

  updateAnimation(time) {
    this.hazards.forEach((h, idx) => {
      const s = 1 + Math.sin(time * 5 + idx) * 0.14;
      if (h.userData.ring) {
        h.userData.ring.scale.set(s, s, 1);
      }
      if (h.userData.model3D) {
        h.userData.model3D.traverse((c) => {
          if (c.userData.spinBadge) {
            c.rotation.y = time * 2.6;
            c.position.y = 0.42 + Math.sin(time * 4) * 0.04;
          }
        });
      }
    });
  }

  dispose() {
    this.texture.dispose();
    this.bumpTexture.dispose();
    this.material.dispose();
  }
}
