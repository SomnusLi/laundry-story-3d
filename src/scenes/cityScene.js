import * as THREE from 'three';
import { BRANCHES } from '../data.js';

/**
 * 阶段三：3D 城市分店帝国沙盘场景
 * 展示 4 大特色商圈分店建筑成长与全城 3D 洗衣物流小货车配送
 */
export class CityScene {
  constructor() {
    this.group = new THREE.Group();
    this.branchGroup = new THREE.Group();
    this.truckGroup = new THREE.Group();
    this.group.add(this.branchGroup);
    this.group.add(this.truckGroup);

    this.trucks = [];
    this.buildCityMap();
  }

  buildCityMap() {
    // 绿色城市沙盘底座
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.8, 19),
      new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.9 })
    );
    ground.position.y = -0.4;
    ground.receiveShadow = true;
    this.group.add(ground);

    // 十字柏油主干道
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const roadH = new THREE.Mesh(new THREE.BoxGeometry(24, 0.08, 2.6), roadMat);
    roadH.position.y = 0.04;
    roadH.receiveShadow = true;
    this.group.add(roadH);

    const roadV = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 19), roadMat);
    roadV.position.y = 0.04;
    roadV.receiveShadow = true;
    this.group.add(roadV);

    // 白色车道虚线
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let x = -10.5; x <= 10.5; x += 2.2) {
      if (Math.abs(x) < 1.8) continue;
      const d = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.09, 0.14), dashMat);
      d.position.set(x, 0.05, 0);
      this.group.add(d);
    }
    for (let z = -8; z <= 8; z += 2.2) {
      if (Math.abs(z) < 1.8) continue;
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 1.0), dashMat);
      d.position.set(0, 0.05, z);
      this.group.add(d);
    }

    // 中央环岛（总店发源地标志）
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 2.1, 0.25, 24),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 })
    );
    plaza.position.y = 0.12;
    this.group.add(plaza);

    const hq = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.4, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 })
    );
    hq.position.y = 0.9;
    hq.castShadow = true;
    this.group.add(hq);

    // 街边装饰小树
    const treePositions = [
      [-10, -7.2], [10, -7.2], [-10, 7.2], [10, 7.2],
      [-2.4, -7.5], [2.4, -7.5], [-2.4, 7.5], [2.4, 7.5],
    ];
    treePositions.forEach(([tx, tz]) => {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.15, 0.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x78350f })
      );
      trunk.position.set(tx, 0.3, tz);
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.6, 1.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x16a34a })
      );
      crown.position.set(tx, 1.15, tz);
      crown.castShadow = true;
      this.group.add(trunk, crown);
    });
  }

  /**
   * 根据各分店等级动态渲染 3D 商圈建筑与物流货车
   */
  syncBranches(branchLevels) {
    while (this.branchGroup.children.length > 0) {
      this.branchGroup.remove(this.branchGroup.children[0]);
    }
    while (this.truckGroup.children.length > 0) {
      this.truckGroup.remove(this.truckGroup.children[0]);
    }
    this.trucks = [];

    let unlockedCount = 0;

    BRANCHES.forEach((b) => {
      const lv = branchLevels[b.id] || 0;
      const [bx, , bz] = b.pos;

      // 地块底座
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 0.18, 4.4),
        new THREE.MeshStandardMaterial({
          color: lv > 0 ? 0xe2e8f0 : 0xd1fae5,
          roughness: 0.8,
        })
      );
      pad.position.set(bx, 0.09, bz);
      pad.receiveShadow = true;
      this.branchGroup.add(pad);

      if (lv === 0) {
        // 未购置：半透明待开发地块标识
        const ghost = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 1.4, 2.6),
          new THREE.MeshStandardMaterial({
            color: b.color,
            transparent: true,
            opacity: 0.28,
            wireframe: true,
          })
        );
        ghost.position.set(bx, 0.85, bz);
        this.branchGroup.add(ghost);
      } else {
        unlockedCount++;
        // 已开业：等级越高楼层越高、越气派
        const height = 1.4 + lv * 0.72;
        const width = b.id === 'factory' ? 4.4 : 3.4;
        const depth = b.id === 'factory' ? 3.2 : 2.8;

        const building = new THREE.Mesh(
          new THREE.BoxGeometry(width, height, depth),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
        );
        building.position.set(bx, 0.18 + height / 2, bz);
        building.castShadow = true;
        building.receiveShadow = true;
        this.branchGroup.add(building);

        // 品牌屋顶发光招牌
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(width + 0.25, 0.36, depth + 0.25),
          new THREE.MeshStandardMaterial({
            color: b.color,
            emissive: b.color,
            emissiveIntensity: 0.25,
          })
        );
        roof.position.set(bx, 0.18 + height + 0.18, bz);
        this.branchGroup.add(roof);

        // 建筑窗户条纹
        for (let f = 0; f < lv; f++) {
          const win = new THREE.Mesh(
            new THREE.BoxGeometry(width + 0.06, 0.28, depth - 0.5),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 })
          );
          win.position.set(bx, 0.85 + f * 0.7, bz);
          this.branchGroup.add(win);
        }
      }
    });

    // 解锁分店后派发 3D 洗衣物流货车巡航
    const truckCount = Math.min(4, unlockedCount + (branchLevels.factory > 0 ? 1 : 0));
    for (let i = 0; i < truckCount; i++) {
      this.createDeliveryTruck(i);
    }
  }

  createDeliveryTruck(idx) {
    const truck = new THREE.Group();
    // 货箱
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.75, 0.68),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    cargo.position.set(-0.2, 0.52, 0);
    cargo.castShadow = true;
    truck.add(cargo);

    // 车头
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.58, 0.64),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9 })
    );
    cab.position.set(0.58, 0.44, 0);
    cab.castShadow = true;
    truck.add(cab);

    truck.userData = {
      axis: idx % 2 === 0 ? 'x' : 'z',
      dir: idx < 2 ? 1 : -1,
      pos: -9 + idx * 4.5,
      speed: 3.4 + idx * 0.4,
    };

    this.trucks.push(truck);
    this.truckGroup.add(truck);
  }

  update(dt) {
    for (const t of this.trucks) {
      const d = t.userData;
      d.pos += d.speed * d.dir * dt;
      if (d.axis === 'x') {
        if (d.pos > 11) d.pos = -11;
        if (d.pos < -11) d.pos = 11;
        t.position.set(d.pos, 0.08, d.dir > 0 ? 0.55 : -0.55);
        t.rotation.y = d.dir > 0 ? 0 : Math.PI;
      } else {
        if (d.pos > 8.5) d.pos = -8.5;
        if (d.pos < -8.5) d.pos = 8.5;
        t.position.set(d.dir > 0 ? -0.55 : 0.55, 0.08, d.pos);
        t.rotation.y = d.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
    }
  }
}
