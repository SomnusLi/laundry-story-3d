import * as THREE from 'three';

/**
 * 精致多部件 3D 实物模型库（彻底告别方块，供游戏本体与 3D 预览器共用）
 * 包含：神秘盲袋、金属U盘、无线蓝牙耳机、求婚钻戒、卷起绿钞、漏墨签字笔、橘猫毛球、泥块碎石、纸巾团、复古金币、失物招领木托盘
 */

export function createResidue3DModel(modelId) {
  const g = new THREE.Group();

  if (modelId === 'mystery_pouch') {
    // 鼓鼓的神秘口袋盲袋 + 金色束口 + 悬浮立体问号光环
    const pouchMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.65,
      emissive: 0xd97706,
      emissiveIntensity: 0.18,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), pouchMat);
    body.scale.set(1.1, 0.85, 1.1);
    body.position.y = 0.12;
    g.add(body);

    // 束口褶皱颈
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.09, 14), pouchMat);
    neck.position.y = 0.25;
    g.add(neck);

    // 金色抽绳环
    const tie = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.018, 10, 20),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.6, roughness: 0.25 })
    );
    tie.rotation.x = Math.PI / 2;
    tie.position.y = 0.23;
    g.add(tie);

    // 顶部悬浮旋转小星标
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.7,
        metalness: 0.4,
        roughness: 0.2,
      })
    );
    gem.position.y = 0.42;
    gem.userData.spinBadge = true;
    g.add(gem);
  } else if (modelId === 'usb_drive') {
    // 烤漆蓝黑流线 U 盘 + 银色金属 USB-A 接口 + 挂绳环 + 绿灯
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.065, 0.18, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.35 })
    );
    body.rotation.z = Math.PI / 2;
    body.scale.set(0.65, 1, 1.15);
    body.position.set(-0.04, 0.06, 0);
    g.add(body);

    const accent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.06, 14),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25 })
    );
    accent.rotation.z = Math.PI / 2;
    accent.position.set(0.04, 0.06, 0);
    g.add(accent);

    // 银色金属插头
    const plug = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.042, 0.088),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 })
    );
    plug.position.set(0.14, 0.06, 0);
    g.add(plug);

    // 尾部金属钥匙圈
    const loop = new THREE.Mesh(
      new THREE.TorusGeometry(0.045, 0.01, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 })
    );
    loop.rotation.x = Math.PI / 2;
    loop.position.set(-0.2, 0.06, 0);
    g.add(loop);
  } else if (modelId === 'earbud') {
    // 精致入耳式无线蓝牙耳机（圆润腔体 + 耳机柄 + 银色充电触点）
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18, metalness: 0.05 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), whiteMat);
    head.scale.set(1.15, 0.9, 0.95);
    head.position.set(0.04, 0.1, 0);
    g.add(head);

    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.055, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
    );
    tip.rotation.z = -Math.PI / 3;
    tip.position.set(0.11, 0.12, 0);
    g.add(tip);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.2, 12), whiteMat);
    stem.rotation.z = 0.28;
    stem.position.set(-0.04, 0.06, 0.02);
    g.add(stem);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.025, 12),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.15 })
    );
    cap.rotation.z = 0.28;
    cap.position.set(-0.07, -0.02, 0.02);
    g.add(cap);
    g.position.y = 0.04;
  } else if (modelId === 'diamond_ring') {
    // 18K 黄金戒托 + 四爪 + 璀璨切割钻石
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.92, roughness: 0.16 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 12, 28), goldMat);
    band.position.y = 0.12;
    g.add(band);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.025, 0.05, 6), goldMat);
    crown.position.y = 0.24;
    g.add(crown);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065, 0),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        metalness: 0.25,
        roughness: 0.05,
      })
    );
    diamond.position.y = 0.29;
    g.add(diamond);
  } else if (modelId === 'cash_bill') {
    // 翠绿卷起钞票 + 白色扎钞纸带
    const billMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72, side: THREE.DoubleSide });
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.28, 18, 1, true), billMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.y = 0.07;
    g.add(roll);

    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.275, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.7, side: THREE.DoubleSide })
    );
    inner.rotation.z = Math.PI / 2;
    inner.position.y = 0.07;
    g.add(inner);

    const strap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.067, 0.067, 0.055, 18),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 })
    );
    strap.rotation.z = Math.PI / 2;
    strap.position.y = 0.07;
    g.add(strap);
  } else if (modelId === 'fountain_pen') {
    // 没盖帽的漏墨签字笔（漆黑笔杆 + 金色笔夹 + 金属笔尖 + 摇摇欲坠的蓝墨滴）
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.028, 0.36, 14),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.22, metalness: 0.35 })
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(-0.04, 0.05, 0);
    g.add(barrel);

    const goldRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.025, 14),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.18 })
    );
    goldRing.rotation.z = Math.PI / 2;
    goldRing.position.set(0.06, 0.05, 0);
    g.add(goldRing);

    const nib = new THREE.Mesh(
      new THREE.ConeGeometry(0.028, 0.11, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 })
    );
    nib.rotation.z = -Math.PI / 2;
    nib.position.set(0.19, 0.05, 0);
    g.add(nib);

    // 笔尖挂着的危险深蓝墨水滴
    const inkDrop = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        emissive: 0x2563eb,
        emissiveIntensity: 0.4,
        roughness: 0.1,
      })
    );
    inkDrop.position.set(0.25, 0.045, 0);
    g.add(inkDrop);
  } else if (modelId === 'cat_hair') {
    // 毛茸茸橘猫毛球簇（多颗蓬松小球拼接）
    const furColors = [0xfb923c, 0xf97316, 0xfdba74];
    const offsets = [
      [0, 0.08, 0, 0.095],
      [0.07, 0.06, 0.05, 0.07],
      [-0.07, 0.07, -0.04, 0.075],
      [0.04, 0.05, -0.07, 0.06],
      [-0.05, 0.11, 0.06, 0.065],
    ];
    offsets.forEach(([x, y, z, r], idx) => {
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({ color: furColors[idx % furColors.length], roughness: 0.95 })
      );
      puff.position.set(x, y, z);
      g.add(puff);
    });
  } else if (modelId === 'mud_clump') {
    // 不规则多面体干结泥块 + 嵌在里面的灰白小石子
    const mudMat = new THREE.MeshStandardMaterial({ color: 0x573b26, roughness: 0.96 });
    const mainClump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), mudMat);
    mainClump.scale.set(1.25, 0.72, 1.05);
    mainClump.position.y = 0.07;
    g.add(mainClump);

    const subClump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), mudMat);
    subClump.position.set(0.1, 0.05, 0.05);
    g.add(subClump);

    const pebble = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.042, 0),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 })
    );
    pebble.position.set(-0.08, 0.09, 0.04);
    g.add(pebble);
  } else if (modelId === 'tissue_pack') {
    // 揉皱的洁白纸巾团
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 });
    const blobs = [
      [0, 0.08, 0, 0.1],
      [0.06, 0.09, -0.04, 0.075],
      [-0.06, 0.07, 0.05, 0.08],
      [0.02, 0.12, 0.04, 0.065],
    ];
    blobs.forEach(([x, y, z, r]) => {
      const p = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), paperMat);
      p.position.set(x, y, z);
      g.add(p);
    });
  } else {
    // 默认：闪亮复古金币 / 胸针（泥下寻宝用）
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.025, 22),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.25,
        metalness: 0.92,
        roughness: 0.18,
      })
    );
    coin.position.y = 0.06;
    g.add(coin);
  }

  g.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

/**
 * 构建工作台右上角的实体木质「失物招领小托盘」
 */
export function createLostAndFoundTray() {
  const tray = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65 });
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.9 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.85), woodMat);
  base.receiveShadow = true;
  base.castShadow = true;
  tray.add(base);

  const liner = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.02, 0.72), velvetMat);
  liner.position.y = 0.04;
  liner.receiveShadow = true;
  tray.add(liner);

  const wallFB = new THREE.BoxGeometry(1.15, 0.14, 0.06);
  const wFront = new THREE.Mesh(wallFB, woodMat); wFront.position.set(0, 0.08, 0.4);
  const wBack = new THREE.Mesh(wallFB, woodMat); wBack.position.set(0, 0.08, -0.4);

  const wallLR = new THREE.BoxGeometry(0.06, 0.14, 0.85);
  const wLeft = new THREE.Mesh(wallLR, woodMat); wLeft.position.set(-0.545, 0.08, 0);
  const wRight = new THREE.Mesh(wallLR, woodMat); wRight.position.set(0.545, 0.08, 0);

  tray.add(wFront, wBack, wLeft, wRight);
  return tray;
}
