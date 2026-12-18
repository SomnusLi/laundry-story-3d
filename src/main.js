import './style.css';
import * as THREE from 'three';
import { STEPS, ITEM_TYPES, TOOL_UPGRADES } from './data.js';
import { WashableItem } from './washableItems.js';
import { sound } from './audio.js';

/**
 * 洗衣物语 3D（纯手洗阶段）- 主游戏控制器
 */
class HandWashGame {
  constructor() {
    this.state = {
      money: 50,
      reputation: 0,
      completedOrders: 0,
      unlockedItems: ['tshirt'],
      catalogStats: { tshirt: 0, sneaker: 0, quilt: 0, carpet: 0 },
      toolLevels: { brush_size: 0, premium_soap: 0 },
      currentStep: 0,
      isVipOrder: false,
      orderBonusEarned: 0,
      orderFinished: false,
    };

    // Three.js 渲染初始化
    this.container = document.getElementById('canvas-container');
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6f2fa);

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 轨道镜头参数
    this.camTarget = new THREE.Vector3(0, 0.25, 0);
    this.camSpherical = { theta: 0, phi: 0.85, radius: 5.8 };
    this.targetSpherical = { theta: 0, phi: 0.85, radius: 5.8 };

    // 交互状态
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.isLeftDown = false;
    this.isRightDown = false;
    this.lastPointer = { x: 0, y: 0 };

    // 3D 粒子池
    this.particles = [];
    this.particleGeo = new THREE.SphereGeometry(0.065, 6, 6);

    // 3D 刷头指示环（跟随鼠标贴合在待洗物品表面）
    this.brushCursor = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.36, 28),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.brushCursor.visible = false;
    this.scene.add(this.brushCursor);

    // 搭建灯光与木质洗护台
    this.setupLights();
    this.workbenchGroup = new THREE.Group();
    this.buildWorkbenchTable();
    this.scene.add(this.workbenchGroup);

    // 生成初始 T 恤订单
    this.currentItem = null;
    this.currentItemDef = null;
    this.spawnOrder('tshirt', false);

    this.bindEvents();
    this.renderPanel();
    this.updateHUD();
    this.updateQuest();

    this.clock = new THREE.Clock();
    this.animate();
  }

  setupLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.82);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    dirLight.position.set(7, 14, 9);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.left = -8;
    dirLight.shadow.camera.right = 8;
    dirLight.shadow.camera.top = 8;
    dirLight.shadow.camera.bottom = -8;
    this.scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.45);
    fillLight.position.set(-7, 5, -7);
    this.scene.add(fillLight);
  }

  /**
   * 搭建温馨 3D 洗护工作台
   */
  buildWorkbenchTable() {
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 0.46, 5.4),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 })
    );
    table.position.y = -0.24;
    table.receiveShadow = true;
    this.workbenchGroup.add(table);

    // 防滑浅蓝洗护垫
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.04, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.85 })
    );
    mat.position.y = 0.0;
    mat.receiveShadow = true;
    this.workbenchGroup.add(mat);

    // 桌面装饰洗剂瓶与小盆
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.25, 0.78, 16),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.3 })
    );
    bottle.position.set(-3.1, 0.39, -1.8);
    bottle.castShadow = true;
    this.workbenchGroup.add(bottle);

    const soapBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.18, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.5 })
    );
    soapBar.position.set(-3.0, 0.1, -0.9);
    soapBar.rotation.y = 0.25;
    soapBar.castShadow = true;
    this.workbenchGroup.add(soapBar);
  }

  /**
   * 派发新 3D 待洗物品
   */
  spawnOrder(forceTypeId = null, isVip = false) {
    if (this.currentItem) {
      this.workbenchGroup.remove(this.currentItem.group);
      this.currentItem.dispose();
    }

    const pool = this.state.unlockedItems;
    const typeId = forceTypeId || pool[Math.floor(Math.random() * pool.length)];
    this.currentItemDef = ITEM_TYPES.find((i) => i.id === typeId);
    this.currentItem = new WashableItem(typeId, isVip);
    this.workbenchGroup.add(this.currentItem.group);

    this.state.currentStep = 0;
    this.state.isVipOrder = isVip;
    this.state.orderBonusEarned = 0;
    this.state.orderFinished = false;

    this.targetSpherical = {
      theta: typeId === 'sneaker' ? 0.55 : 0,
      phi: typeId === 'sneaker' ? 1.05 : 0.82,
      radius: typeId === 'carpet' ? 6.6 : 5.6,
    };

    const badge = document.getElementById('order-badge');
    badge.textContent = isVip ? '👑 VIP 特护单 (3倍报酬)' : '常规洗护单';
    badge.className = isVip ? 'order-badge vip' : 'order-badge';
    document.getElementById('order-title').textContent = `${this.currentItemDef.emoji} ${this.currentItemDef.name}`;
    document.getElementById('order-desc').textContent = this.currentItemDef.customerNote;

    this.updateStepUI(0);
    this.updateQuest();
  }

  spawnParticles(pos, step) {
    const colorMap = {
      1: 0xffffff,
      2: 0x38bdf8,
      3: 0xfde047,
      4: 0xfbbf24,
    };
    const mat = new THREE.MeshBasicMaterial({
      color: colorMap[step] || 0xffffff,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(this.particleGeo, mat);
      p.position.copy(pos);
      p.position.y += 0.08;
      p.userData = {
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          1.2 + Math.random() * 1.8,
          (Math.random() - 0.5) * 2.2
        ),
        life: 0.42 + Math.random() * 0.25,
      };
      this.scene.add(p);
      this.particles.push(p);
    }
  }

  /**
   * 更新 3D 表面刷头指示环位置
   */
  updateBrushCursor() {
    if (this.state.orderFinished || !this.currentItem || this.state.currentStep === 0) {
      this.brushCursor.visible = false;
      return;
    }

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.currentItem.group.children, true);
    const washHit = hits.find((h) => h.object.userData.washable && h.face);
    if (!washHit) {
      this.brushCursor.visible = false;
      return;
    }

    this.brushCursor.visible = true;
    const normal = washHit.face.normal.clone().transformDirection(washHit.object.matrixWorld);
    this.brushCursor.position.copy(washHit.point).addScaledVector(normal, 0.04);
    this.brushCursor.lookAt(this.brushCursor.position.clone().add(normal));

    const scale = 1 + this.state.toolLevels.brush_size * 0.22;
    this.brushCursor.scale.set(scale, scale, 1);

    const stepColors = { 1: 0xffffff, 2: 0x0ea5e9, 3: 0xf59e0b, 4: 0xfacc15 };
    this.brushCursor.material.color.setHex(stepColors[this.state.currentStep] || 0x0ea5e9);
  }

  /**
   * 处理工作台 3D 清洗与隐患清理交互
   */
  handleWorkbenchPointer(isClick = false) {
    if (this.state.orderFinished || !this.currentItem) return;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.currentItem.group.children, true);
    if (hits.length === 0) return;

    const step = this.state.currentStep;

    // 步骤 0：点击清理发光隐患点
    if (step === 0) {
      if (!isClick) return;
      const hazardHit = hits.find((h) => h.object.userData.isHazard);
      if (hazardHit) {
        const label = hazardHit.object.userData.hazardLabel;
        const ok = this.currentItem.removeHazard(hazardHit.object.userData.hazardGroup);
        if (ok) {
          sound.playPop(640);
          this.spawnParticles(hazardHit.point, 4);
          if (label.includes('硬币')) {
            this.state.orderBonusEarned += this.currentItemDef.hazardBonus;
            this.showToast(`🪙 发现${label}！归还顾客获额外小费 +¥${this.currentItemDef.hazardBonus}`);
          } else {
            this.showToast(`🧤 已清理：${label}`);
          }
          const pct = this.currentItem.getStepProgress(0);
          this.updateStepUI(pct);
          if (pct >= 100) this.advanceStep();
        }
      }
      return;
    }

    // 步骤 1~4：按住拖动物品表面进行实时涂抹
    const washHit = hits.find((h) => h.object.userData.washable && h.uv);
    if (!washHit) return;

    const brushRadius = 48 + this.state.toolLevels.brush_size * 12;
    const pct = this.currentItem.applyToolAtUV(washHit.uv.x, washHit.uv.y, step, brushRadius);

    const noiseType = step === 1 ? 'foam' : step === 2 ? 'water' : step === 3 ? 'dry' : 'polish';
    sound.playNoiseBurst(noiseType);
    this.spawnParticles(washHit.point, step);
    this.updateStepUI(pct);

    if (pct >= 100) {
      this.currentItem.finalizeStepVisual(step);
      this.advanceStep();
    }
  }

  advanceStep() {
    sound.playStepDone();
    if (this.state.currentStep < 4) {
      this.state.currentStep++;
      this.updateStepUI(0);
      this.updateQuest();
      this.showToast(`✅ 进入下一步：${STEPS[this.state.currentStep].name}`);
    } else {
      this.finishOrder();
    }
  }

  finishOrder() {
    this.state.orderFinished = true;
    this.brushCursor.visible = false;
    this.state.completedOrders++;
    this.state.catalogStats[this.currentItemDef.id] =
      (this.state.catalogStats[this.currentItemDef.id] || 0) + 1;

    const soapMult = 1 + this.state.toolLevels.premium_soap * 0.3;
    const base = Math.round(
      (this.state.isVipOrder ? this.currentItemDef.vipReward : this.currentItemDef.baseReward) * soapMult
    );
    const tip = Math.round(base * 0.35);
    const bonus = this.state.orderBonusEarned;
    const total = base + tip + bonus;

    this.state.money += total;
    this.state.reputation += this.state.isVipOrder ? 15 : 5;

    sound.playCash();
    this.updateHUD();
    this.renderPanel();
    this.updateQuest();

    document.getElementById('res-grade').textContent = 'S';
    document.getElementById('res-title').textContent = `${this.currentItemDef.name} · 焕然一新！`;
    document.getElementById('res-base').textContent = `+¥${base}`;
    document.getElementById('res-tip').textContent = `+¥${tip}`;
    const bonusRow = document.getElementById('res-bonus-row');
    if (bonus > 0) {
      bonusRow.style.display = 'flex';
      document.getElementById('res-bonus').textContent = `+¥${bonus}`;
    } else {
      bonusRow.style.display = 'none';
    }
    document.getElementById('res-total').textContent = `+¥${total}`;
    document.getElementById('result-modal').style.display = 'flex';
  }

  updateStepUI(pct) {
    const stepIdx = this.state.currentStep;
    const stepDef = STEPS[stepIdx];

    document.querySelectorAll('.step-item').forEach((el) => {
      const idx = Number(el.dataset.step);
      el.classList.toggle('active', idx === stepIdx);
      el.classList.toggle('done', idx < stepIdx);
    });

    document.getElementById('step-action-name').textContent = stepDef.actionLabel;
    document.getElementById('step-progress-pct').textContent = `${pct}%`;
    document.getElementById('step-progress-fill').style.width = `${pct}%`;

    document.getElementById('tool-emoji').textContent = stepDef.toolEmoji;
    document.getElementById('tool-name').textContent = stepDef.toolName;
    document.getElementById('tool-tip').textContent = stepDef.toolTip;
  }

  updateHUD() {
    document.getElementById('money-display').textContent = `¥${Math.floor(this.state.money).toLocaleString()}`;
    document.getElementById('rep-display').textContent = this.state.reputation;
    document.getElementById('orders-display').textContent = `${this.state.completedOrders} 件`;
  }

  updateQuest() {
    const el = document.getElementById('quest-text');
    const step = this.state.currentStep;
    if (this.state.completedOrders === 0) {
      if (step === 0) el.textContent = '第 1 步：点击 3D T 恤上发光的红色隐患物（口袋纸巾/硬币/碎屑）';
      else if (step === 1) el.textContent = '第 2 步：按住鼠标左键在 T 恤表面涂满白色去渍泡沫！';
      else if (step === 2) el.textContent = '第 3 步：按住左键用高压水枪冲走污渍与泡沫！';
      else if (step === 3) el.textContent = '第 4 步：按住左键吹干水分，恢复蓬松干爽！';
      else el.textContent = '第 5 步：轻扫完成最后精修增香，准备收钱！';
    } else if (!this.state.unlockedItems.includes('sneaker')) {
      el.textContent = '太棒了！攒够 ¥80 即可在右侧解锁【👟 潮流限量运动鞋】！';
    } else if (!this.state.unlockedItems.includes('quilt')) {
      el.textContent = '升级你的高压喷头，继续攒钱解锁【🛏️ 蓬松绗缝被套】！';
    } else if (!this.state.unlockedItems.includes('carpet')) {
      el.textContent = '终极目标：解锁【🧶 重污波斯地毯】，体验极致解压冲刷！';
    } else {
      el.textContent = '🏆 全部 4 大手洗品类已解锁！可随时在右侧切换任意物品或挑战 VIP 特护单！';
    }
  }

  /**
   * 渲染右侧手洗品类与工具升级面板
   */
  renderPanel() {
    const container = document.getElementById('panel-content');
    container.innerHTML = '';

    // 1. 可洗品类
    const sec1 = document.createElement('div');
    sec1.className = 'panel-section-title';
    sec1.textContent = '🧺 3D 洗护品类（点击可自由切换）';
    container.appendChild(sec1);

    ITEM_TYPES.forEach((item) => {
      const unlocked = this.state.unlockedItems.includes(item.id);
      const canAfford = this.state.money >= item.unlockCost;
      const card = document.createElement('div');
      card.className = 'shop-item-card';
      card.innerHTML = `
        <div class="shop-item-top">
          <span class="shop-item-name">${item.emoji} ${item.name}</span>
          <span class="shop-item-lv">单价 ¥${item.baseReward}</span>
        </div>
        <div class="shop-item-desc">${item.desc}</div>
        <div class="shop-item-bottom">
          <span class="shop-item-yield">VIP 单 ¥${item.vipReward}</span>
          ${
            unlocked
              ? `<button class="buy-btn owned" data-action="practice" data-id="${item.id}">立刻洗一件</button>`
              : `<button class="buy-btn" data-action="unlock-item" data-id="${item.id}" ${
                  canAfford ? '' : 'disabled'
                }>解锁 ¥${item.unlockCost}</button>`
          }
        </div>
      `;
      container.appendChild(card);
    });

    // 2. 手洗工具升级
    const sec2 = document.createElement('div');
    sec2.className = 'panel-section-title';
    sec2.textContent = '🛠️ 手洗工具升级';
    container.appendChild(sec2);

    TOOL_UPGRADES.forEach((upg) => {
      const lv = this.state.toolLevels[upg.id] || 0;
      const isMax = lv >= upg.maxLevel;
      const cost = Math.round(upg.baseCost * Math.pow(upg.costMult, lv));
      const canAfford = this.state.money >= cost;
      const card = document.createElement('div');
      card.className = 'shop-item-card';
      card.innerHTML = `
        <div class="shop-item-top">
          <span class="shop-item-name">${upg.emoji} ${upg.name}</span>
          <span class="shop-item-lv">Lv.${lv}/${upg.maxLevel}</span>
        </div>
        <div class="shop-item-desc">${upg.desc}</div>
        <div class="shop-item-bottom">
          <span class="shop-item-yield">${isMax ? '已满级' : '效率/收益提升'}</span>
          <button class="buy-btn" data-action="buy-tool" data-id="${upg.id}" ${
            isMax || !canAfford ? 'disabled' : ''
          }>${isMax ? 'MAX' : `升级 ¥${cost}`}</button>
        </div>
      `;
      container.appendChild(card);
    });
  }

  handlePanelClick(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn || btn.disabled) return;
    const { action, id } = btn.dataset;

    if (action === 'unlock-item') {
      const def = ITEM_TYPES.find((i) => i.id === id);
      if (this.state.money < def.unlockCost) return;
      this.state.money -= def.unlockCost;
      this.state.unlockedItems.push(id);
      sound.playCash();
      this.showToast(`🎉 解锁新品类：${def.name}！已放在工作台上`);
      this.spawnOrder(id, false);
    } else if (action === 'practice') {
      const def = ITEM_TYPES.find((i) => i.id === id);
      this.spawnOrder(id, false);
      this.showToast(`🧺 已切换待洗物品：${def.name}`);
    } else if (action === 'buy-tool') {
      const upg = TOOL_UPGRADES.find((u) => u.id === id);
      const lv = this.state.toolLevels[id] || 0;
      const cost = Math.round(upg.baseCost * Math.pow(upg.costMult, lv));
      if (this.state.money < cost) return;
      this.state.money -= cost;
      this.state.toolLevels[id] = lv + 1;
      sound.playCash();
      this.showToast(`🛠️ ${upg.name} 升至 Lv.${lv + 1}！`);
    }

    this.updateHUD();
    this.renderPanel();
    this.updateQuest();
  }

  openCatalog() {
    const grid = document.getElementById('catalog-grid');
    grid.innerHTML = '';
    ITEM_TYPES.forEach((item) => {
      const count = this.state.catalogStats[item.id] || 0;
      const unlocked = this.state.unlockedItems.includes(item.id);
      const div = document.createElement('div');
      div.className = `catalog-item ${unlocked ? 'unlocked' : ''}`;
      div.innerHTML = `
        <h4>${item.emoji} ${unlocked ? item.name : '??? (未解锁)'}</h4>
        <p>${unlocked ? item.catalogLore : '在右侧面板中解锁该洗护品类。'}</p>
        <div class="catalog-meta">累计洗净：${count} 件 · 基础单价 ¥${item.baseReward}</div>
      `;
      grid.appendChild(div);
    });
    document.getElementById('catalog-modal').style.display = 'flex';
  }

  showToast(msg) {
    const container = document.getElementById('toast-container');
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = msg;
    container.appendChild(div);
    setTimeout(() => div.remove(), 2500);
  }

  bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    dom.addEventListener('pointerdown', (e) => {
      this.updatePointerNDC(e);
      this.lastPointer = { x: e.clientX, y: e.clientY };
      if (e.button === 0) {
        this.isLeftDown = true;
        this.handleWorkbenchPointer(true);
      } else if (e.button === 2) {
        this.isRightDown = true;
      }
    });

    window.addEventListener('pointermove', (e) => {
      this.updatePointerNDC(e);
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };

      if (this.isRightDown) {
        this.targetSpherical.theta -= dx * 0.008;
        this.targetSpherical.phi = Math.max(
          0.32,
          Math.min(1.42, this.targetSpherical.phi - dy * 0.007)
        );
      } else {
        this.updateBrushCursor();
        if (this.isLeftDown) {
          this.handleWorkbenchPointer(false);
        }
      }
    });

    window.addEventListener('pointerup', () => {
      this.isLeftDown = false;
      this.isRightDown = false;
    });

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetSpherical.radius = Math.max(
          3.4,
          Math.min(9.5, this.targetSpherical.radius + e.deltaY * 0.008)
        );
      },
      { passive: false }
    );

    document.getElementById('panel-content').addEventListener('click', (e) => this.handlePanelClick(e));

    document.getElementById('btn-flip-item').addEventListener('click', () => {
      this.targetSpherical.theta += Math.PI;
      sound.playPop(420);
    });
    document.getElementById('btn-reset-cam').addEventListener('click', () => {
      this.targetSpherical = { theta: 0, phi: 0.85, radius: 5.8 };
      sound.playPop(500);
    });
    document.getElementById('btn-vip-order').addEventListener('click', () => {
      this.spawnOrder(null, true);
      this.showToast('👑 已接取 VIP 特护单！报酬翻 3 倍！');
    });

    document.getElementById('btn-next-order').addEventListener('click', () => {
      document.getElementById('result-modal').style.display = 'none';
      this.spawnOrder(null, false);
    });
    document.getElementById('btn-catalog').addEventListener('click', () => this.openCatalog());
    document.getElementById('btn-close-catalog').addEventListener('click', () => {
      document.getElementById('catalog-modal').style.display = 'none';
    });

    document.getElementById('btn-sound').addEventListener('click', (e) => {
      const on = sound.toggle();
      e.target.textContent = on ? '🔊 音效开' : '🔇 静音';
    });

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  updatePointerNDC(e) {
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.camSpherical.theta += (this.targetSpherical.theta - this.camSpherical.theta) * 0.12;
    this.camSpherical.phi += (this.targetSpherical.phi - this.camSpherical.phi) * 0.12;
    this.camSpherical.radius += (this.targetSpherical.radius - this.camSpherical.radius) * 0.12;

    const { theta, phi, radius } = this.camSpherical;
    this.camera.position.set(
      this.camTarget.x + radius * Math.sin(phi) * Math.sin(theta),
      this.camTarget.y + radius * Math.cos(phi),
      this.camTarget.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    this.camera.lookAt(this.camTarget);

    if (this.currentItem) {
      this.currentItem.updateAnimation(elapsed);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.userData.life -= dt;
      if (p.userData.life <= 0) {
        this.scene.remove(p);
        this.particles.splice(i, 1);
      } else {
        p.userData.vel.y -= 5.5 * dt;
        p.position.addScaledVector(p.userData.vel, dt);
        p.scale.setScalar(Math.max(0.01, p.userData.life * 1.5));
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new HandWashGame();
