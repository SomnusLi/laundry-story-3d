import * as THREE from 'three';

/**
 * 阶段二：3D 自动化洗衣门店场景
 * 实体展示滚筒洗衣机、洗鞋机、工业洗烘机、履带洗毯机及巡逻员工
 */
export class ShopScene {
  constructor() {
    this.group = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.group.add(this.dynamicGroup);

    this.animatedDrums = [];
    this.animatedCarpets = [];
    this.staffList = [];

    this.buildBaseRoom();
  }

  buildBaseRoom() {
    // 温馨格子瓷砖地板
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 256;
    floorCanvas.height = 256;
    const fctx = floorCanvas.getContext('2d');
    fctx.fillStyle = '#f8fafc';
    fctx.fillRect(0, 0, 256, 256);
    fctx.fillStyle = '#e2e8f0';
    fctx.fillRect(0, 0, 128, 128);
    fctx.fillRect(128, 128, 128, 128);

    const floorTex = new THREE.CanvasTexture(floorCanvas);
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(6, 5);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.4, 12),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 })
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // 后墙与左墙（开放式等距视角）
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.85 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 4.5, 0.35), wallMat);
    backWall.position.set(0, 2.25, -6);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.5, 12), wallMat);
    leftWall.position.set(-8, 2.25, 0);
    leftWall.receiveShadow = true;
    this.group.add(leftWall);

    // 墙面招牌横幅
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 1.1, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
    );
    signBoard.position.set(0, 3.4, -5.75);
    this.group.add(signBoard);

    // 前台收银台
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.1, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 })
    );
    counter.position.set(-5.2, 0.55, 3.8);
    counter.castShadow = true;
    counter.receiveShadow = true;
    this.group.add(counter);

    // 门口待洗筐
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.45, 0.75, 16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 })
    );
    basket.position.set(-2.5, 0.38, 4.0);
    basket.castShadow = true;
    this.group.add(basket);
  }

  /**
   * 根据当前拥有的设备和员工数量重建 3D 实体
   */
  syncMachines(counts) {
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.animatedDrums = [];
    this.animatedCarpets = [];
    this.staffList = [];

    // 1. 滚筒洗衣机（沿后墙左半排开）
    const washerCount = counts.washer || 0;
    for (let i = 0; i < washerCount; i++) {
      this.createWasher(-5.6 + i * 2.1, -4.5);
    }

    // 2. 超声波洗鞋机（沿后墙右半排开）
    const shoeCount = counts.shoe_washer || 0;
    for (let i = 0; i < shoeCount; i++) {
      this.createShoeMachine(2.8 + i * 2.0, -4.5);
    }

    // 3. 工业大型家纺洗烘机（沿左墙排开）
    const quiltCount = counts.quilt_washer || 0;
    for (let i = 0; i < quiltCount; i++) {
      this.createIndustrialMachine(-6.2, -1.6 + i * 2.3);
    }

    // 4. 全自动履带洗毯机（中右侧宽阔区域）
    const carpetCount = counts.carpet_line || 0;
    for (let i = 0; i < carpetCount; i++) {
      this.createCarpetLine(2.6, -0.5 + i * 3.1);
    }

    // 5. 巡逻洗护员工
    const staffCount = counts.staff || 0;
    for (let i = 0; i < staffCount; i++) {
      this.createStaff(i);
    }
  }

  createWasher(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.8, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
    );
    body.position.y = 0.9;
    body.castShadow = true;
    g.add(body);

    // 控制面板蓝条
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.28, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.3 })
    );
    panel.position.set(0, 1.56, 0.7);
    g.add(panel);

    // 透明滚筒门 + 内部旋转彩色衣物
    const drumGroup = new THREE.Group();
    drumGroup.position.set(0, 0.78, 0.72);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.07, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.25 })
    );
    drumGroup.add(ring);

    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 20),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.65 })
    );
    drumGroup.add(glass);

    // 里面旋转的彩色衣物小块
    const clothColors = [0xf43f5e, 0xfbbf24, 0x34d399];
    clothColors.forEach((col, idx) => {
      const c = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.16, 0.08),
        new THREE.MeshStandardMaterial({ color: col })
      );
      const angle = (idx / 3) * Math.PI * 2;
      c.position.set(Math.cos(angle) * 0.2, Math.sin(angle) * 0.2, 0.03);
      drumGroup.add(c);
    });

    g.add(drumGroup);
    this.animatedDrums.push(drumGroup);
    this.dynamicGroup.add(g);
  }

  createShoeMachine(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 1.6, 1.3),
      new THREE.MeshStandardMaterial({ color: 0xe0e7ff, roughness: 0.35 })
    );
    body.position.y = 0.8;
    body.castShadow = true;
    g.add(body);

    // 蓝光超声波舱
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.75, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0x6366f1,
        emissive: 0x4f46e5,
        emissiveIntensity: 0.6,
      })
    );
    glow.position.set(0, 0.85, 0.64);
    g.add(glow);

    this.dynamicGroup.add(g);
  }

  createIndustrialMachine(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = Math.PI / 2;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 2.3, 1.75),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45 })
    );
    body.position.y = 1.15;
    body.castShadow = true;
    g.add(body);

    const drum = new THREE.Group();
    drum.position.set(0, 1.05, 0.9);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.09, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.5 })
    );
    drum.add(ring);

    const quiltBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.35, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    quiltBlock.position.set(0.15, 0.15, 0.02);
    drum.add(quiltBlock);

    g.add(drum);
    this.animatedDrums.push(drum);
    this.dynamicGroup.add(g);
  }

  createCarpetLine(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // 传送带底座
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.65, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    );
    belt.position.y = 0.35;
    belt.castShadow = true;
    g.add(belt);

    // 龙门式高压喷淋桥
    const arch = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.9, 2.25),
      new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.35 })
    );
    arch.position.set(0, 1.25, 0);
    arch.castShadow = true;
    g.add(arch);

    // 移动中的地毯
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.09, 1.45),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 })
    );
    carpet.position.set(-1.5, 0.73, 0);
    g.add(carpet);

    this.animatedCarpets.push(carpet);
    this.dynamicGroup.add(g);
  }

  createStaff(idx) {
    const staff = new THREE.Group();
    // 蓝色工装身体
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.85, 12),
      new THREE.MeshStandardMaterial({ color: 0x0284c7 })
    );
    body.position.y = 0.55;
    body.castShadow = true;
    staff.add(body);

    // 头部
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xfde68a })
    );
    head.position.y = 1.18;
    head.castShadow = true;
    staff.add(head);

    // 巡逻路径参数
    staff.userData = {
      phase: idx * 1.7,
      radiusX: 2.2 + (idx % 2) * 1.4,
      radiusZ: 1.8 + (idx % 3) * 0.8,
      centerX: -0.5,
      centerZ: 0.5,
    };

    this.staffList.push(staff);
    this.dynamicGroup.add(staff);
  }

  update(time, dt) {
    // 滚筒高速旋转
    for (const drum of this.animatedDrums) {
      drum.rotation.z -= dt * 4.2;
    }

    // 履带地毯循环前进
    for (const carpet of this.animatedCarpets) {
      carpet.position.x += dt * 1.1;
      if (carpet.position.x > 1.7) carpet.position.x = -1.7;
    }

    // 员工来回巡逻干活
    for (const s of this.staffList) {
      const d = s.userData;
      const t = time * 0.75 + d.phase;
      const nx = d.centerX + Math.cos(t) * d.radiusX;
      const nz = d.centerZ + Math.sin(t * 1.3) * d.radiusZ;
      s.lookAt(nx, 0, nz);
      s.position.set(nx, Math.abs(Math.sin(time * 9 + d.phase)) * 0.12, nz);
    }
  }
}
