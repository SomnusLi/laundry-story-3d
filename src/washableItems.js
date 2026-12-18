import * as THREE from 'three';

/**
 * 3D 可洗物品与动态 UV 表面清洗系统
 * 支持：T恤(tshirt)、潮鞋(sneaker)、被套(quilt)、波斯地毯(carpet)
 */
export class WashableItem {
  constructor(typeId, isVip = false) {
    this.typeId = typeId;
    this.isVip = isVip;
    this.group = new THREE.Group();
    this.hazards = [];
    this.removedHazards = 0;
    this.totalHazards = 0;

    // 512x512 动态分层贴图
    this.texSize = 512;
    this.baseCanvas = this.createCanvas();
    this.dirtCanvas = this.createCanvas();
    this.foamCanvas = this.createCanvas();
    this.wetCanvas = this.createCanvas();
    this.polishCanvas = this.createCanvas();
    this.compositeCanvas = this.createCanvas();

    this.baseCtx = this.baseCanvas.getContext('2d');
    this.dirtCtx = this.dirtCanvas.getContext('2d');
    this.foamCtx = this.foamCanvas.getContext('2d');
    this.wetCtx = this.wetCanvas.getContext('2d');
    this.polishCtx = this.polishCanvas.getContext('2d');
    this.compCtx = this.compositeCanvas.getContext('2d');

    // 14x14 逻辑网格统计各阶段进度（高效且避免死角）
    this.gridRes = 14;
    this.foamGrid = new Uint8Array(this.gridRes * this.gridRes);
    this.cleanGrid = new Uint8Array(this.gridRes * this.gridRes);
    this.dryGrid = new Uint8Array(this.gridRes * this.gridRes);
    this.polishGrid = new Uint8Array(this.gridRes * this.gridRes);

    // 绘制底层花纹与初始污渍
    this.drawBasePattern();
    this.drawInitialDirt();

    this.texture = new THREE.CanvasTexture(this.compositeCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      roughness: 0.78,
      metalness: 0.04,
    });

    this.updateComposite();
    this.buildGeometry();
  }

  createCanvas() {
    const c = document.createElement('canvas');
    c.width = this.texSize;
    c.height = this.texSize;
    return c;
  }

  /**
   * 绘制各物品崭新的底层纹理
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

      // 细微棉布织纹
      ctx.strokeStyle = 'rgba(15,23,42,0.035)';
      ctx.lineWidth = 1;
      for (let i = 0; i < S; i += 8) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(S, i);
        ctx.stroke();
      }

      // 胸口装饰条纹与太阳印花
      ctx.fillStyle = pal.stripe;
      ctx.fillRect(0, S * 0.42, S, 24);
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(S * 0.5, S * 0.36, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(S * 0.5, S * 0.36, 26, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.typeId === 'sneaker') {
      // 潮流运动鞋拼色网面
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, S, S);

      // 透气网眼点阵
      ctx.fillStyle = 'rgba(148,163,184,0.22)';
      for (let y = 10; y < S; y += 14) {
        for (let x = 10; x < S; x += 14) {
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 潮流色块拼接
      const shoeColor = this.isVip ? '#ef4444' : '#2563eb';
      ctx.fillStyle = shoeColor;
      ctx.fillRect(0, S * 0.58, S, S * 0.22);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, S * 0.78, S, 18);

      // 侧面亮色流线
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(40, S * 0.45);
      ctx.quadraticCurveTo(S * 0.5, S * 0.25, S - 40, S * 0.52);
      ctx.stroke();
    } else if (this.typeId === 'quilt') {
      // 奶油白绗缝被套
      ctx.fillStyle = this.isVip ? '#fdf4ff' : '#fffbeb';
      ctx.fillRect(0, 0, S, S);

      // 菱形绗缝车线
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.22)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      const step = 64;
      for (let i = -S; i < S * 2; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + S, S);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i + S, 0);
        ctx.lineTo(i, S);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // 可爱小碎花点缀
      ctx.fillStyle = '#fb7185';
      for (let y = 32; y < S; y += 64) {
        for (let x = 32; x < S; x += 64) {
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (this.typeId === 'carpet') {
      // 华丽波斯地毯纹理
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(0, 0, S, S);

      // 多层民族风边框
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 22;
      ctx.strokeRect(26, 26, S - 52, S - 52);

      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 26;
      ctx.strokeRect(62, 62, S - 124, S - 124);

      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 6;
      ctx.strokeRect(86, 86, S - 172, S - 172);

      // 中心菱形徽章
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.moveTo(S / 2, 110);
      ctx.lineTo(S - 110, S / 2);
      ctx.lineTo(S / 2, S - 110);
      ctx.lineTo(110, S / 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(S / 2, 165);
      ctx.lineTo(S - 165, S / 2);
      ctx.lineTo(S / 2, S - 165);
      ctx.lineTo(165, S / 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, 42, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * 绘制初始脏污层（泥浆、油渍、咖啡渍）
   */
  drawInitialDirt() {
    const ctx = this.dirtCtx;
    const S = this.texSize;
    ctx.clearRect(0, 0, S, S);

    // 基础泛黄/灰尘罩层
    ctx.fillStyle =
      this.typeId === 'carpet'
        ? 'rgba(74, 52, 34, 0.88)'
        : this.typeId === 'sneaker'
        ? 'rgba(101, 75, 48, 0.72)'
        : 'rgba(120, 96, 68, 0.56)';
    ctx.fillRect(0, 0, S, S);

    // 随机厚重污渍斑块
    const blobCount = this.typeId === 'carpet' ? 95 : 65;
    for (let i = 0; i < blobCount; i++) {
      const x = Math.random() * S;
      const y = Math.random() * S;
      const r = 18 + Math.random() * 54;
      const grad = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
      const tone =
        i % 3 === 0
          ? 'rgba(67, 40, 24, 0.85)' // 泥巴
          : i % 3 === 1
          ? 'rgba(113, 63, 18, 0.72)' // 咖啡/油渍
          : 'rgba(82, 82, 91, 0.65)'; // 灰垢
      grad.addColorStop(0, tone);
      grad.addColorStop(1, 'rgba(67, 40, 24, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * 合成最终渲染贴图
   */
  updateComposite() {
    const ctx = this.compCtx;
    const S = this.texSize;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(this.baseCanvas, 0, 0);
    ctx.drawImage(this.dirtCanvas, 0, 0);
    ctx.drawImage(this.wetCanvas, 0, 0);
    ctx.drawImage(this.foamCanvas, 0, 0);
    ctx.drawImage(this.polishCanvas, 0, 0);
    this.texture.needsUpdate = true;
  }

  /**
   * 构建 4 种风格鲜明的 3D 物品模型与可点击隐患物
   */
  buildGeometry() {
    const makeWashMesh = (geo, pos = [0, 0, 0], rot = [0, 0, 0]) => {
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.washable = true;
      this.group.add(mesh);
      return mesh;
    };

    if (this.typeId === 'tshirt') {
      // 躯干
      makeWashMesh(new THREE.BoxGeometry(2.3, 0.28, 2.9), [0, 0.18, 0.1]);
      // 左袖
      makeWashMesh(new THREE.BoxGeometry(1.05, 0.24, 0.95), [-1.45, 0.16, -0.75], [0, 0.35, 0]);
      // 右袖
      makeWashMesh(new THREE.BoxGeometry(1.05, 0.24, 0.95), [1.45, 0.16, -0.75], [0, -0.35, 0]);
      // 领口环
      const collarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 10, 24), collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.32, -1.28);
      this.group.add(collar);
      // 胸口口袋
      makeWashMesh(new THREE.BoxGeometry(0.55, 0.08, 0.6), [0.58, 0.34, -0.42]);

      // 隐患点：口袋纸巾、硬币、线头
      this.addHazard([0.58, 0.45, -0.55], 0xffffff, '揉皱的纸巾');
      this.addHazard([0.45, 0.42, -0.25], 0xfbbf24, '遗落的 ¥10 硬币');
      this.addHazard([-0.6, 0.36, 0.6], 0xf43f5e, '黏附的零食碎');
    } else if (this.typeId === 'sneaker') {
      // 厚实白色橡胶鞋底
      const soleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 });
      const sole = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.34, 3.05), soleMat);
      sole.position.set(0, 0.2, 0);
      sole.castShadow = true;
      sole.userData.washable = true;
      this.group.add(sole);

      // 鞋身主体
      makeWashMesh(new THREE.BoxGeometry(1.22, 0.85, 2.35), [0, 0.72, 0.18]);
      // 圆润鞋头
      const toeGeo = new THREE.SphereGeometry(0.62, 16, 12);
      toeGeo.scale(1.0, 0.62, 1.15);
      makeWashMesh(toeGeo, [0, 0.62, -1.02]);
      // 鞋舌
      makeWashMesh(new THREE.BoxGeometry(0.86, 0.65, 0.22), [0, 1.15, -0.32], [-0.35, 0, 0]);
      // 鞋口内衬
      const innerMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.95), innerMat);
      inner.position.set(0, 1.1, 0.75);
      this.group.add(inner);

      // 隐患点：3 根脏鞋带 + 卡住的石子
      this.addHazard([0, 1.18, -0.68], 0x94a3b8, '泥泞鞋带 #1', [0.85, 0.1, 0.14]);
      this.addHazard([0, 1.24, -0.45], 0x94a3b8, '泥泞鞋带 #2', [0.85, 0.1, 0.14]);
      this.addHazard([0.65, 0.32, 0.4], 0x78716c, '卡在鞋底的石子', [0.24, 0.2, 0.24]);
    } else if (this.typeId === 'quilt') {
      // 3x3 蓬松绗缝软块拼接
      const blockGeo = new THREE.BoxGeometry(1.12, 0.42, 1.05);
      for (let gx = -1; gx <= 1; gx++) {
        for (let gz = -1; gz <= 1; gz++) {
          makeWashMesh(blockGeo, [gx * 1.06, 0.24 + ((gx + gz) % 2 === 0 ? 0.03 : 0), gz * 0.98]);
        }
      }
      // 隐患点：宠物毛团
      this.addHazard([-0.9, 0.52, -0.6], 0xfb923c, '橘猫毛团');
      this.addHazard([0.85, 0.52, 0.4], 0xfb923c, '橘猫毛团');
      this.addHazard([0.05, 0.52, -0.1], 0xd97706, '干结零食碎');
    } else if (this.typeId === 'carpet') {
      // 厚实大尺寸波斯地毯
      makeWashMesh(new THREE.BoxGeometry(3.8, 0.16, 2.7), [0, 0.1, 0]);
      // 两侧精致金色流苏
      const fringeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 });
      const fringeGeo = new THREE.BoxGeometry(0.28, 0.05, 0.06);
      for (let i = -1.2; i <= 1.25; i += 0.18) {
        const fL = new THREE.Mesh(fringeGeo, fringeMat);
        fL.position.set(-2.04, 0.05, i);
        this.group.add(fL);
        const fR = new THREE.Mesh(fringeGeo, fringeMat);
        fR.position.set(2.04, 0.05, i);
        this.group.add(fR);
      }
      // 隐患点：4 块陈年泥块/杂物
      this.addHazard([-1.1, 0.26, -0.6], 0x57534e, '干结泥块');
      this.addHazard([1.2, 0.26, 0.5], 0x78350f, '陈年枯叶');
      this.addHazard([0.1, 0.26, 0.7], 0x57534e, '硬质碎屑');
      this.addHazard([-0.3, 0.26, -0.7], 0x78350f, '宠物毛结');
    }
  }

  /**
   * 在 3D 物品表面添加发光可点击的隐患物
   */
  addHazard(pos, color, label, size = [0.26, 0.22, 0.26]) {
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

    // 红色高亮提示光环
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.3, 20),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;
    ring.userData.isHazard = true;
    ring.userData.hazardGroup = holder;
    ring.userData.hazardLabel = label;

    holder.add(mesh);
    holder.add(ring);
    holder.userData.ring = ring;
    this.group.add(holder);
    this.hazards.push(holder);
    this.totalHazards++;
  }

  /**
   * 移除指定隐患物
   */
  removeHazard(hazardGroup) {
    const idx = this.hazards.indexOf(hazardGroup);
    if (idx === -1) return false;
    this.hazards.splice(idx, 1);
    this.group.remove(hazardGroup);
    this.removedHazards++;
    return true;
  }

  /**
   * 在指定 UV 坐标执行当前步骤的涂抹/清洗工具
   * @param {number} u 0~1
   * @param {number} v 0~1
   * @param {number} step 1:泡沫, 2:冲刷, 3:烘干, 4:精修
   * @param {number} brushRadiusPx 画笔像素半径
   * @returns {number} 当前步骤完成进度 (0~100)
   */
  applyToolAtUV(u, v, step, brushRadiusPx = 48) {
    const S = this.texSize;
    const cx = u * S;
    const cy = (1 - v) * S;

    if (step === 1) {
      // 喷涂白色去渍泡沫
      const ctx = this.foamCtx;
      for (let i = 0; i < 4; i++) {
        const ox = cx + (Math.random() - 0.5) * brushRadiusPx * 0.9;
        const oy = cy + (Math.random() - 0.5) * brushRadiusPx * 0.9;
        const r = brushRadiusPx * (0.45 + Math.random() * 0.45);
        const grad = ctx.createRadialGradient(ox, oy, r * 0.2, ox, oy, r);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        grad.addColorStop(0.7, 'rgba(224, 242, 254, 0.72)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      this.markGrid(this.foamGrid, u, 1 - v, brushRadiusPx / S);
    } else if (step === 2) {
      // 高压冲刷：擦除污渍与泡沫，留下微湿水光
      this.eraseCircle(this.dirtCtx, cx, cy, brushRadiusPx * 1.15);
      this.eraseCircle(this.foamCtx, cx, cy, brushRadiusPx * 1.25);

      const wctx = this.wetCtx;
      const grad = wctx.createRadialGradient(cx, cy, 4, cx, cy, brushRadiusPx);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      wctx.fillStyle = grad;
      wctx.beginPath();
      wctx.arc(cx, cy, brushRadiusPx, 0, Math.PI * 2);
      wctx.fill();

      this.material.roughness = 0.35;
      this.markGrid(this.cleanGrid, u, 1 - v, (brushRadiusPx * 1.15) / S);
    } else if (step === 3) {
      // 暖风烘干：清除水渍层
      this.eraseCircle(this.wetCtx, cx, cy, brushRadiusPx * 1.3);
      this.markGrid(this.dryGrid, u, 1 - v, (brushRadiusPx * 1.2) / S);
      const pct = this.getGridProgress(this.dryGrid);
      this.material.roughness = 0.35 + (pct / 100) * 0.45;
    } else if (step === 4) {
      // 精修增香：淡金星光微光
      const pctx = this.polishCtx;
      const grad = pctx.createRadialGradient(cx, cy, 2, cx, cy, brushRadiusPx);
      grad.addColorStop(0, 'rgba(254, 249, 195, 0.22)');
      grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      pctx.fillStyle = grad;
      pctx.beginPath();
      pctx.arc(cx, cy, brushRadiusPx, 0, Math.PI * 2);
      pctx.fill();
      this.markGrid(this.polishGrid, u, 1 - v, (brushRadiusPx * 1.3) / S);
    }

    this.updateComposite();
    return this.getStepProgress(step);
  }

  eraseCircle(ctx, x, y, r) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const grad = ctx.createRadialGradient(x, y, r * 0.35, x, y, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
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
          grid[y * N + x] = 1;
        }
      }
    }
  }

  getGridProgress(grid) {
    let filled = 0;
    for (let i = 0; i < grid.length; i++) filled += grid[i];
    // 达到 78% 覆盖即映射为 100%，手感极其友好无死角
    const raw = filled / grid.length;
    return Math.min(100, Math.round((raw / 0.78) * 100));
  }

  getStepProgress(step) {
    if (step === 0) {
      return this.totalHazards === 0
        ? 100
        : Math.round((this.removedHazards / this.totalHazards) * 100);
    }
    if (step === 1) return this.getGridProgress(this.foamGrid);
    if (step === 2) return this.getGridProgress(this.cleanGrid);
    if (step === 3) return this.getGridProgress(this.dryGrid);
    if (step === 4) return this.getGridProgress(this.polishGrid);
    return 100;
  }

  /**
   * 步骤完成时自动清理残留边角，保证完美视觉呈现
   */
  finalizeStepVisual(step) {
    const S = this.texSize;
    if (step === 2) {
      this.dirtCtx.clearRect(0, 0, S, S);
      this.foamCtx.clearRect(0, 0, S, S);
    } else if (step === 3) {
      this.wetCtx.clearRect(0, 0, S, S);
      this.material.roughness = 0.78;
    } else if (step === 4) {
      this.polishCtx.clearRect(0, 0, S, S);
    }
    this.updateComposite();
  }

  /**
   * 更新隐患物呼吸脉冲动画
   */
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
    this.material.dispose();
  }
}
