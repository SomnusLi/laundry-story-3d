import * as THREE from 'three';
import { STAIN_TYPES, POTIONS } from './data.js';

/**
 * 3D 可洗物品（v0.3.0 高精度模型 + 统一防重叠 UV + 随机污渍与药水克制系统）
 */
export class WashableItem {
  constructor(typeId, isVip = false) {
    this.typeId = typeId;
    this.isVip = isVip;
    this.group = new THREE.Group();
    this.hazards = [];
    this.removedHazards = 0;
    this.totalHazards = 0;

    // 衣物完好度（用错药水会扣除，归零则损毁）
    this.integrity = 100;
    this.lastDamageTime = 0;

    // 随机生成的独立污渍斑块列表
    this.stains = [];
    this.presentStainTypes = [];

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

    // 程序化织物凹凸贴图（增强真实布料质感）
    this.bumpTexture = this.createFabricBumpTexture();

    // 冲洗/烘干/精修阶段统计网格（只统计物品有效区域的格子）
    this.gridRes = 16;
    this.validMask = new Uint8Array(this.gridRes * this.gridRes);
    this.validCount = 0;
    this.cleanGrid = new Uint8Array(this.gridRes * this.gridRes);
    this.dryGrid = new Uint8Array(this.gridRes * this.gridRes);
    this.polishGrid = new Uint8Array(this.gridRes * this.gridRes);

    // 1. 先构建高精度 3D 模型并计算统一不重叠 UV
    this.texture = new THREE.CanvasTexture(this.compositeCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      bumpMap: this.bumpTexture,
      bumpScale: typeId === 'carpet' ? 0.035 : 0.015,
      roughness: 0.82,
      metalness: 0.02,
    });

    this.buildGeometry();

    // 2. 绘制底层干净花纹 & 在有效表面随机生成多种独立污渍
    this.drawBasePattern();
    this.generateRandomStains();
    this.renderStainsToDirtCanvas();
    this.updateComposite();
  }

  createCanvas() {
    const c = document.createElement('canvas');
    c.width = this.texSize;
    c.height = this.texSize;
    return c;
  }

  /**
   * 生成细腻织物凹凸纹理，提升真实布料质感
   */
  createFabricBumpTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const v = (x + y) % 8 === 0 ? 158 : 108;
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
   * 核心防串位算法：根据物品局部世界坐标重新计算全局唯一、绝不重叠的平面 UV，
   * 并顺便标记 validMask 网格，确保进度统计只算真实布面。
   */
  applyUnifiedPlanarUV(geometry, minX, maxX, minZ, maxZ, offset = [0, 0, 0]) {
    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + offset[0];
      const wz = pos.getZ(i) + offset[2];
      const u = THREE.MathUtils.clamp((wx - minX) / spanX, 0.02, 0.98);
      const v = THREE.MathUtils.clamp(1 - (wz - minZ) / spanZ, 0.02, 0.98);
      uv.setXY(i, u, v);

      // 标记该 UV 格子为有效可洗表面
      const gx = Math.min(this.gridRes - 1, Math.floor(u * this.gridRes));
      const gy = Math.min(this.gridRes - 1, Math.floor((1 - v) * this.gridRes));
      const idx = gy * this.gridRes + gx;
      if (this.validMask[idx] === 0) {
        this.validMask[idx] = 1;
        this.validCount++;
      }
    }
    uv.needsUpdate = true;
  }

  /**
   * 构建 4 种真实感高精度 3D 模型
   */
  buildGeometry() {
    if (this.typeId === 'tshirt') {
      this.buildRealisticTShirt();
    } else if (this.typeId === 'sneaker') {
      this.buildRealisticSneaker();
    } else if (this.typeId === 'quilt') {
      this.buildRealisticQuilt();
    } else if (this.typeId === 'carpet') {
      this.buildRealisticCarpet();
    }
  }

  /**
   * 1. 一体化流线剪裁 + 自然布料褶皱的真实 3D 棉质 T 恤
   */
  buildRealisticTShirt() {
    const shape = new THREE.Shape();
    // 顺时针精细绘制真实 T 恤轮廓（单位：米，居中对称）
    shape.moveTo(-0.46, 1.48); // 左领口
    shape.quadraticCurveTo(0, 1.12, 0.46, 1.48); // 圆弧下凹领口
    shape.lineTo(1.08, 1.34); // 右肩斜线
    shape.lineTo(1.96, 0.68); // 右袖外沿
    shape.lineTo(1.52, 0.02); // 右袖口
    shape.quadraticCurveTo(1.22, 0.24, 1.08, 0.14); // 右腋下弧线
    shape.lineTo(1.04, -1.52); // 右侧衣摆
    shape.quadraticCurveTo(0, -1.62, -1.04, -1.52); // 下摆微弧
    shape.lineTo(-1.08, 0.14); // 左侧衣摆
    shape.quadraticCurveTo(-1.22, 0.24, -1.52, 0.02); // 左腋下弧线
    shape.lineTo(-1.96, 0.68); // 左袖口
    shape.lineTo(-1.08, 1.34); // 左肩斜线
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 5,
      curveSegments: 24,
    });

    // 平铺到 XZ 桌面（X 保持左右，Y->-Z 为前后，Z->Y 为厚度）
    geo.rotateX(-Math.PI / 2);

    // 施加柔和自然的布料起伏与褶皱变形
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const wrinkle =
        Math.sin(x * 2.6 + z * 1.4) * 0.032 +
        Math.cos(z * 3.1 - x * 1.2) * 0.024 +
        Math.max(0, 1 - (x * x + z * z) * 0.22) * 0.08;
      pos.setY(i, y + wrinkle + 0.08);
    }
    geo.computeVertexNormals();

    // 全局统一防重叠 UV（整件 T 恤 X∈[-2.1,2.1], Z∈[-1.7,1.7]）
    this.applyUnifiedPlanarUV(geo, -2.1, 2.1, -1.7, 1.7);

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.washable = true;
    this.group.add(mesh);

    // 贴合真实领口曲线的精致罗纹包边（不再是悬空甜甜圈）
    const collarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.48, 0.26, -1.46),
      new THREE.Vector3(-0.26, 0.27, -1.26),
      new THREE.Vector3(0, 0.27, -1.18),
      new THREE.Vector3(0.26, 0.27, -1.26),
      new THREE.Vector3(0.48, 0.26, -1.46),
    ]);
    const collarGeo = new THREE.TubeGeometry(collarCurve, 24, 0.055, 10, false);
    const collar = new THREE.Mesh(
      collarGeo,
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
    );
    collar.castShadow = true;
    this.group.add(collar);

    // 精致贴袋（使用同一套全局坐标 UV，绝对不串位）
    const pocketGeo = new THREE.BoxGeometry(0.46, 0.04, 0.5);
    this.applyUnifiedPlanarUV(pocketGeo, -2.1, 2.1, -1.7, 1.7, [0.52, 0, -0.45]);
    const pocket = new THREE.Mesh(pocketGeo, this.material);
    pocket.position.set(0.52, 0.3, -0.45);
    pocket.userData.washable = true;
    this.group.add(pocket);

    // 隐患点：口袋纸巾、硬币、衣服线头
    this.addHazard([0.52, 0.42, -0.58], 0xffffff, '口袋里的揉皱纸巾');
    this.addHazard([0.42, 0.38, -0.32], 0xfbbf24, '遗落的 ¥15 硬币');
    this.addHazard([-0.55, 0.34, 0.55], 0xf43f5e, '黏附的干枯菜叶');
  }

  /**
   * 2. 流线型立体 3D 潮流运动鞋（侧面弧形鞋楦 + 波浪缓震中底 + 立体鞋舌）
   */
  buildRealisticSneaker() {
    // 用 Shape 勾勒真实侧面运动鞋轮廓
    const shoeProfile = new THREE.Shape();
    shoeProfile.moveTo(-1.55, 0.16); // 鞋头前尖
    shoeProfile.quadraticCurveTo(-1.35, 0.62, -0.65, 0.78); // 弧形鞋头
    shoeProfile.lineTo(0.18, 1.32); // 斜向鞋背/鞋带区
    shoeProfile.quadraticCurveTo(0.45, 1.24, 0.62, 0.96); // 脚踝 U 型鞋口
    shoeProfile.quadraticCurveTo(0.95, 0.92, 1.22, 1.18); // 后跟提拉
    shoeProfile.quadraticCurveTo(1.48, 0.82, 1.45, 0.2); // 后跟包覆
    shoeProfile.lineTo(1.38, 0.08);
    shoeProfile.lineTo(-1.45, 0.08);
    shoeProfile.closePath();

    const upperGeo = new THREE.ExtrudeGeometry(shoeProfile, {
      depth: 0.92,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.12,
      bevelSegments: 6,
      curveSegments: 24,
    });
    // 居中并旋转为鞋头朝前(-Z)
    upperGeo.translate(0, 0, -0.46);
    upperGeo.rotateY(-Math.PI / 2);

    // 鞋面使用统一展开 UV（映射鞋长 Z 与鞋宽+高度，保证左右侧面与顶面不重叠）
    const pos = upperGeo.attributes.position;
    const uv = upperGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // 展开：左右侧分别映射到 UV 左半与右半，绝不串位
      const u = THREE.MathUtils.clamp((x + 0.85) / 1.7 + (y - 0.5) * 0.08, 0.03, 0.97);
      const v = THREE.MathUtils.clamp(1 - (z + 1.75) / 3.5, 0.03, 0.97);
      uv.setXY(i, u, v);
      const gx = Math.min(this.gridRes - 1, Math.floor(u * this.gridRes));
      const gy = Math.min(this.gridRes - 1, Math.floor((1 - v) * this.gridRes));
      const idx = gy * this.gridRes + gx;
      if (this.validMask[idx] === 0) {
        this.validMask[idx] = 1;
        this.validCount++;
      }
    }
    uv.needsUpdate = true;

    const upper = new THREE.Mesh(upperGeo, this.material);
    upper.position.y = 0.24;
    upper.castShadow = true;
    upper.receiveShadow = true;
    upper.userData.washable = true;
    this.group.add(upper);

    // 白色流线型缓震大底
    const soleShape = new THREE.Shape();
    soleShape.moveTo(-1.66, 0.12);
    soleShape.quadraticCurveTo(-1.55, 0.3, -1.2, 0.28);
    soleShape.lineTo(1.52, 0.34);
    soleShape.quadraticCurveTo(1.64, 0.16, 1.5, 0.0);
    soleShape.lineTo(-1.52, 0.0);
    soleShape.closePath();

    const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
      depth: 1.06,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 4,
    });
    soleGeo.translate(0, 0, -0.53);
    soleGeo.rotateY(-Math.PI / 2);
    const sole = new THREE.Mesh(
      soleGeo,
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 })
    );
    sole.position.y = 0.06;
    sole.castShadow = true;
    this.group.add(sole);

    // 深色鞋口内衬凹槽视觉
    const collarInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.36, 0.3, 18),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
    );
    collarInner.scale.set(1.0, 1.0, 1.28);
    collarInner.position.set(0, 1.24, 0.72);
    this.group.add(collarInner);

    // 隐患点：3 根交叉脏鞋带 + 鞋底石子
    this.addHazard([0, 1.22, -0.45], 0xcbd5e1, '泥泞鞋带 #1', [0.76, 0.09, 0.13]);
    this.addHazard([0, 1.38, -0.15], 0xcbd5e1, '泥泞鞋带 #2', [0.76, 0.09, 0.13]);
    this.addHazard([0.62, 0.24, 0.35], 0x78716c, '卡在鞋底的碎石', [0.22, 0.18, 0.22]);
  }

  /**
   * 3. 柔软鼓包的立体绗缝棉被（56x56 高细分正弦枕块高度场）
   */
  buildRealisticQuilt() {
    const geo = new THREE.BoxGeometry(3.4, 0.28, 3.0, 48, 2, 42);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > 0) {
        // 4x4 蓬松绗缝软枕鼓包
        const puffX = Math.abs(Math.sin((x + 1.7) * (Math.PI / 0.85)));
        const puffZ = Math.abs(Math.sin((z + 1.5) * (Math.PI / 0.75)));
        const edgeFade =
          Math.min(1, (1.7 - Math.abs(x)) * 3.5) * Math.min(1, (1.5 - Math.abs(z)) * 3.5);
        pos.setY(i, y + Math.pow(puffX * puffZ, 0.55) * 0.26 * edgeFade);
      }
    }
    geo.computeVertexNormals();
    this.applyUnifiedPlanarUV(geo, -1.75, 1.75, -1.55, 1.55);

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.y = 0.16;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.washable = true;
    this.group.add(mesh);

    this.addHazard([-0.85, 0.54, -0.6], 0xfb923c, '橘猫毛团');
    this.addHazard([0.9, 0.54, 0.45], 0xfb923c, '橘猫毛团');
    this.addHazard([0.05, 0.54, -0.05], 0xd97706, '宠物零食碎');
  }

  /**
   * 4. 复古波斯地毯（高细分柔和微卷 + 编织流苏）
   */
  buildRealisticCarpet() {
    const geo = new THREE.BoxGeometry(3.9, 0.12, 2.75, 40, 1, 28);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // 边角自然微卷 + 绒面柔和起伏
      const cornerLift = Math.max(0, (Math.abs(x) - 1.55) * (Math.abs(z) - 1.0)) * 0.22;
      const wave = Math.sin(x * 2.2) * Math.cos(z * 2.4) * 0.015;
      pos.setY(i, y + cornerLift + wave);
    }
    geo.computeVertexNormals();
    this.applyUnifiedPlanarUV(geo, -2.0, 2.0, -1.42, 1.42);

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.y = 0.09;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.washable = true;
    this.group.add(mesh);

    // 两侧细腻流苏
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

    this.addHazard([-1.1, 0.24, -0.55], 0x57534e, '干结泥块');
    this.addHazard([1.15, 0.24, 0.55], 0x78350f, '枯叶碎屑');
    this.addHazard([0.05, 0.24, 0.65], 0x57534e, '硬质石渣');
  }

  /**
   * 绘制各物品崭新的底层精致纹理
   */
  drawBasePattern() {
    const ctx = this.baseCtx;
    const S = this.texSize;

    if (this.typeId === 'tshirt') {
      const palettes = [
        { bg: '#f8fafc', stripe: '#38bdf8', accent: '#f59e0b' },
        { bg: '#fff7ed', stripe: '#fb923c', accent: '#0ea5e9' },
        { bg: '#f0fdf4', stripe: '#34d399', accent: '#6366f1' },
      ];
      const pal = palettes[Math.floor(Math.random() * palettes.length)];
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, S, S);

      // 柔和棉布纹理
      ctx.strokeStyle = 'rgba(15,23,42,0.035)';
      ctx.lineWidth = 1;
      for (let i = 0; i < S; i += 6) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(S, i);
        ctx.stroke();
      }

      // 胸前复古双条纹与精致海浪太阳徽章
      ctx.fillStyle = pal.stripe;
      ctx.fillRect(S * 0.22, S * 0.44, S * 0.56, 18);
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(S * 0.5, S * 0.37, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.bg;
      ctx.beginPath();
      ctx.arc(S * 0.5, S * 0.37, 20, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.typeId === 'sneaker') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, S, S);
      // 透气网眼
      ctx.fillStyle = 'rgba(148,163,184,0.22)';
      for (let y = 8; y < S; y += 12) {
        for (let x = 8; x < S; x += 12) {
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // 潮流撞色包边与闪电条纹
      ctx.fillStyle = this.isVip ? '#dc2626' : '#2563eb';
      ctx.fillRect(0, S * 0.62, S, S * 0.16);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(0, S * 0.56, S, 12);
    } else if (this.typeId === 'quilt') {
      ctx.fillStyle = this.isVip ? '#fdf4ff' : '#fffbeb';
      ctx.fillRect(0, 0, S, S);
      // 绗缝网格车线
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.25)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      const step = S / 4;
      for (let i = step; i < S; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, S);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(S, i);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      // 碎花点缀
      ctx.fillStyle = '#fb7185';
      for (let y = step / 2; y < S; y += step) {
        for (let x = step / 2; x < S; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (this.typeId === 'carpet') {
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 20;
      ctx.strokeRect(24, 24, S - 48, S - 48);
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 24;
      ctx.strokeRect(58, 58, S - 116, S - 116);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 5;
      ctx.strokeRect(80, 80, S - 160, S - 160);

      // 中心菱形波斯图腾
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.moveTo(S / 2, 106);
      ctx.lineTo(S - 106, S / 2);
      ctx.lineTo(S / 2, S - 106);
      ctx.lineTo(106, S / 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(S / 2, 162);
      ctx.lineTo(S - 162, S / 2);
      ctx.lineTo(S / 2, S - 162);
      ctx.lineTo(162, S / 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, 38, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * 在物品有效表面随机生成 2~3 类、共 5~6 块独立污渍斑块
   */
  generateRandomStains() {
    const allKeys = Object.keys(STAIN_TYPES);
    // 随机打乱并选出 2~3 种污渍类型
    const shuffled = allKeys.sort(() => Math.random() - 0.5);
    const typeCount = this.isVip ? 3 : 2 + (Math.random() > 0.5 ? 1 : 0);
    this.presentStainTypes = shuffled.slice(0, typeCount);

    // 针对不同物品设定安全的有效污渍落点 UV 范围（避免落到 T 恤挖空区）
    const getSafePoint = () => {
      if (this.typeId === 'tshirt') {
        // 躯干中心或两袖区域
        const zone = Math.random();
        if (zone < 0.72) {
          return {
            u: 0.30 + Math.random() * 0.40,
            v: 0.16 + Math.random() * 0.62,
          };
        }
        return {
          u: zone < 0.86 ? 0.16 + Math.random() * 0.12 : 0.72 + Math.random() * 0.12,
          v: 0.56 + Math.random() * 0.18,
        };
      }
      return {
        u: 0.18 + Math.random() * 0.64,
        v: 0.18 + Math.random() * 0.64,
      };
    };

    const stainCount = this.isVip ? 6 : 5;
    for (let i = 0; i < stainCount; i++) {
      const typeId = this.presentStainTypes[i % this.presentStainTypes.length];
      let pt = getSafePoint();
      // 尽量让不同污渍斑块互相错开，方便玩家识别与选药
      for (let tries = 0; tries < 12; tries++) {
        const tooClose = this.stains.some(
          (s) => Math.hypot(s.u - pt.u, s.v - pt.v) < 0.19
        );
        if (!tooClose) break;
        pt = getSafePoint();
      }

      const radiusNorm = 0.085 + Math.random() * 0.032;
      // 预先生成不规则多瓣子圆，让污渍看起来真实自然
      const subBlobs = [];
      for (let b = 0; b < 6; b++) {
        subBlobs.push({
          ox: (Math.random() - 0.5) * radiusNorm * 1.15,
          oy: (Math.random() - 0.5) * radiusNorm * 1.15,
          rScale: 0.45 + Math.random() * 0.55,
        });
      }

      this.stains.push({
        id: i,
        typeId,
        u: pt.u,
        v: pt.v,
        radiusNorm,
        treated: 0, // 0 ~ 1
        subBlobs,
      });
    }
  }

  /**
   * 将随机生成的污渍斑块绘制到 dirtCanvas
   */
  renderStainsToDirtCanvas() {
    const ctx = this.dirtCtx;
    const S = this.texSize;
    ctx.clearRect(0, 0, S, S);

    // 轻微的整体灰尘感
    ctx.fillStyle = 'rgba(120, 108, 92, 0.18)';
    ctx.fillRect(0, 0, S, S);

    for (const s of this.stains) {
      const def = STAIN_TYPES[s.typeId];
      const cx = s.u * S;
      const cy = (1 - s.v) * S;
      const baseR = s.radiusNorm * S;

      // 绘制不规则污渍核心与溅射边缘
      s.subBlobs.forEach((b) => {
        const bx = cx + b.ox * S;
        const by = cy - b.oy * S;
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

      // 污渍外圈淡淡的色标虚线提示（美观且直观，方便分辨污渍类型）
      ctx.save();
      ctx.strokeStyle = def.colorHex;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * 检测某个 UV 坐标下命中的污渍斑块
   */
  getStainAtUV(u, v) {
    let best = null;
    let bestDist = Infinity;
    for (const s of this.stains) {
      const dist = Math.hypot(s.u - u, s.v - v);
      if (dist <= s.radiusNorm * 1.18 && dist < bestDist) {
        best = s;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * 步骤 1 专用：使用指定药水涂抹 (u, v)
   * 返回：{ status: 'match' | 'wrong' | 'empty', stain, progress, integrity }
   */
  applyPotionAtUV(u, v, potionId, brushRadiusPx = 42) {
    const S = this.texSize;
    const cx = u * S;
    const cy = (1 - v) * S;
    const potion = POTIONS.find((p) => p.id === potionId);
    const stain = this.getStainAtUV(u, v);

    if (!stain) {
      // 涂在无污渍区域：仅起少量白泡，不扣完好度
      this.drawFoamDab(cx, cy, brushRadiusPx * 0.55, 'rgba(255,255,255,0.45)');
      this.updateComposite();
      return {
        status: 'empty',
        stain: null,
        progress: this.getStepProgress(1),
        integrity: this.integrity,
      };
    }

    // 校验药水是否与污渍一一对应
    if (potion.targetStain === stain.typeId) {
      // 匹配正确！分解污渍并起对应色调细腻泡沫
      stain.treated = Math.min(1, stain.treated + 0.14);
      this.drawFoamDab(cx, cy, brushRadiusPx * 0.85, potion.foamColor);
      // 轻微淡化该处污渍表示正在溶解
      this.eraseCircle(this.dirtCtx, cx, cy, brushRadiusPx * 0.55, 0.25);
      this.updateComposite();
      return {
        status: 'match',
        stain,
        progress: this.getStepProgress(1),
        integrity: this.integrity,
      };
    }

    // 药水用错！产生化学腐蚀褪色伤痕并扣除完好度
    const now = performance.now();
    if (now - this.lastDamageTime > 260) {
      this.lastDamageTime = now;
      this.integrity = Math.max(0, this.integrity - 8);
      this.drawChemicalBurn(cx, cy, brushRadiusPx * 0.72);
      this.updateComposite();
    }
    return {
      status: 'wrong',
      stain,
      progress: this.getStepProgress(1),
      integrity: this.integrity,
    };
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

  /**
   * 在损毁层绘制用错药水导致的化学褪色/焦痕
   */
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
   * 步骤 2~4：冲刷、烘干、精修涂抹（绝不串位）
   */
  applyToolAtUV(u, v, step, brushRadiusPx = 46) {
    const S = this.texSize;
    const cx = u * S;
    const cy = (1 - v) * S;

    if (step === 2) {
      // 高压冲刷：彻底清除污渍与泡沫，留下湿润水光
      this.eraseCircle(this.dirtCtx, cx, cy, brushRadiusPx * 1.05, 1.0);
      this.eraseCircle(this.foamCtx, cx, cy, brushRadiusPx * 1.15, 1.0);

      const wctx = this.wetCtx;
      const grad = wctx.createRadialGradient(cx, cy, 4, cx, cy, brushRadiusPx);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      wctx.fillStyle = grad;
      wctx.beginPath();
      wctx.arc(cx, cy, brushRadiusPx, 0, Math.PI * 2);
      wctx.fill();

      this.material.roughness = 0.36;
      this.markGrid(this.cleanGrid, u, 1 - v, brushRadiusPx / S);
    } else if (step === 3) {
      // 暖风烘干：清除水光层
      this.eraseCircle(this.wetCtx, cx, cy, brushRadiusPx * 1.2, 1.0);
      this.markGrid(this.dryGrid, u, 1 - v, (brushRadiusPx * 1.1) / S);
      const pct = this.getGridProgress(this.dryGrid);
      this.material.roughness = 0.36 + (pct / 100) * 0.46;
    } else if (step === 4) {
      // 精修增香：淡金护膜微光
      const pctx = this.polishCtx;
      const grad = pctx.createRadialGradient(cx, cy, 2, cx, cy, brushRadiusPx);
      grad.addColorStop(0, 'rgba(254, 249, 195, 0.22)');
      grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      pctx.fillStyle = grad;
      pctx.beginPath();
      pctx.arc(cx, cy, brushRadiusPx, 0, Math.PI * 2);
      pctx.fill();
      this.markGrid(this.polishGrid, u, 1 - v, (brushRadiusPx * 1.2) / S);
    }

    this.updateComposite();
    return this.getStepProgress(step);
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

  markGrid(grid, u, v, radiusNorm) {
    const N = this.gridRes;
    const gx = u * N;
    const gy = v * N;
    const rCells = Math.max(1.2, radiusNorm * N * 1.15);
    const minX = Math.max(0, Math.floor(gx - rCells));
    const maxX = Math.min(N - 1, Math.ceil(gx + rCells));
    const minY = Math.max(0, Math.floor(gy - rCells));
    const maxY = Math.min(N - 1, Math.ceil(gy + rCells));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x + 0.5 - gx;
        const dy = y + 0.5 - gy;
        if (dx * dx + dy * dy <= rCells * rCells) {
          grid[y * N + x] = 1;
        }
      }
    }
  }

  getGridProgress(grid) {
    let filled = 0;
    const total = Math.max(1, this.validCount);
    for (let i = 0; i < grid.length; i++) {
      if (this.validMask[i] && grid[i]) filled++;
    }
    const raw = filled / total;
    return Math.min(100, Math.round((raw / 0.78) * 100));
  }

  getStepProgress(step) {
    if (step === 0) {
      return this.totalHazards === 0
        ? 100
        : Math.round((this.removedHazards / this.totalHazards) * 100);
    }
    if (step === 1) {
      if (this.stains.length === 0) return 100;
      const sum = this.stains.reduce((acc, s) => acc + s.treated, 0);
      return Math.min(100, Math.round((sum / this.stains.length / 0.9) * 100));
    }
    if (step === 2) return this.getGridProgress(this.cleanGrid);
    if (step === 3) return this.getGridProgress(this.dryGrid);
    if (step === 4) return this.getGridProgress(this.polishGrid);
    return 100;
  }

  finalizeStepVisual(step) {
    const S = this.texSize;
    if (step === 2) {
      this.dirtCtx.clearRect(0, 0, S, S);
      this.foamCtx.clearRect(0, 0, S, S);
    } else if (step === 3) {
      this.wetCtx.clearRect(0, 0, S, S);
      this.material.roughness = 0.82;
    } else if (step === 4) {
      this.polishCtx.clearRect(0, 0, S, S);
    }
    this.updateComposite();
  }

  updateComposite() {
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

  addHazard(pos, color, label, size = [0.24, 0.2, 0.24]) {
    const holder = new THREE.Group();
    holder.position.set(...pos);

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(...size),
      new THREE.MeshStandardMaterial({
        color,
        emissive: 0xef4444,
        emissiveIntensity: 0.45,
        roughness: 0.5,
      })
    );
    mesh.castShadow = true;
    mesh.userData.isHazard = true;
    mesh.userData.hazardGroup = holder;
    mesh.userData.hazardLabel = label;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.28, 20),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.13;
    ring.userData.isHazard = true;
    ring.userData.hazardGroup = holder;
    ring.userData.hazardLabel = label;

    holder.add(mesh, ring);
    holder.userData.ring = ring;
    this.group.add(holder);
    this.hazards.push(holder);
    this.totalHazards++;
  }

  removeHazard(hazardGroup) {
    const idx = this.hazards.indexOf(hazardGroup);
    if (idx === -1) return false;
    this.hazards.splice(idx, 1);
    this.group.remove(hazardGroup);
    this.removedHazards++;
    return true;
  }

  updateAnimation(time) {
    this.hazards.forEach((h, idx) => {
      const s = 1 + Math.sin(time * 5 + idx) * 0.14;
      if (h.userData.ring) {
        h.userData.ring.scale.set(s, s, 1);
      }
    });
  }

  dispose() {
    this.texture.dispose();
    this.bumpTexture.dispose();
    this.material.dispose();
  }
}
