import './style.css';
import * as THREE from 'three';
import { STEPS, ITEM_TYPES, TOOL_UPGRADES, MACHINES, BRANCHES } from './data.js';
import { WashableItem } from './washableItems.js';
import { ShopScene } from './scenes/shopScene.js';
import { CityScene } from './scenes/cityScene.js';
import { sound } from './audio.js';

/**
 * 洗衣物语 3D - 主游戏控制器
 */
class LaundryGame {
  constructor() {
    // 核心经济与进度状态
    this.state = {
      money: 50,
      reputation: 0,
      stage: 'workbench', // 'workbench' | 'shop' | 'city'
      activeTab: 'tools', // 'tools' | 'machines' | 'branches'
      unlockedItems: ['tshirt'],
      catalogStats: { tshirt: 0, sneaker: 0, quilt: 0, carpet: 0 },
      toolLevels: { brush_size: 0, premium_soap: 0 },
      machineCounts: { washer: 0, shoe_washer: 0, quilt_washer: 0, carpet_line: 0, staff: 0 },
      branchLevels: { campus: 0, cbd: 0, community: 0, factory: 0 },
      completedOrders: 0,
      currentStep: 0,
      isVipOrder: false,
      orderBonusEarned: 0,
      orderFinished: false,
    };

    // Three.js 核心对象
    this.container = document.getElementById('canvas-container');
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6f2fa);

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 120);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 轨道镜头参数
    this.camTarget = new THREE.Vector3(0, 0.3, 0);
    this.camSpherical = { theta: 0, phi: 0.92, radius: 6.2 };
    this.targetSpherical = { theta: 0, phi: 0.92, radius: 6.2 };

    // 交互状态
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.isLeftDown = false;
    this.isRightDown = false;
    this.lastPointer = { x: 0, y: 0 };

    // 3D 粒子池
    this.particles = [];
    this.particleGeo = new THREE.SphereGeometry(0.06, 6, 6);

    // 初始化灯光与三个阶段场景
    this.setupLights();
    this.workbenchGroup = new THREE.Group();
    this.buildWorkbenchTable();
    this.scene.add(this.workbenchGroup);

    this.shopScene = new ShopScene();
    this.shopScene.group.visible = false;
    this.scene.add(this.shopScene.group);

    this.cityScene = new CityScene();
    this.cityScene.group.visible = false;
    this.scene.add(this.cityScene.group);

    // 生成第一件待洗物品
    this.currentItem = null;
    this.currentItemDef = null;
    this.spawnOrder('tshirt', false);

    // 绑定事件与 UI
    this.bindEvents();
    this.renderPanel();
    this.updateHUD();
    this.updateQuest();

    // 启动主循环
    this.clock = new THREE.Clock();
    this.incomeAccum = 0;
    this.floatTimer = 0;
    this.animate();
  }

  setupLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    dirLight.position.set(8, 16, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.left = -14;
    dirLight.shadow.camera.right = 14;
    dirLight.shadow.camera.top = 14;
    dirLight.shadow.camera.bottom = -14;
    this.scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.45);
    fillLight.position.set(-8, 6, -8);
    this.scene.add(fillLight);
  }

  /**
   * 阶段一：温馨木质洗护工作台
   */
  buildWorkbenchTable() {
    const tableMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 });
    const table = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 5.2), tableMat);
    table.position.y = -0.24;
    table.receiveShadow = true;
    this.workbenchGroup.add(table);

    // 防滑蓝色洗护垫
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.04, 4.0),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.85 })
    );
    mat.position.y = 0.0;
    mat.receiveShadow = true;
    this.workbenchGroup.add(mat);

    // 角落装饰洗剂瓶
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.25, 0.75, 14),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.3 })
    );
    bottle.position.set(-2.9, 0.38, -1.7);
    bottle.castShadow = true;
    this.workbenchGroup.add(bottle);
  }

  /**
   * 生成新订单物品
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

    // 重置视角到最佳操作角度
    this.targetSpherical = { theta: 0, phi: 0.85, radius: typeId === 'carpet' ? 6.8 : 5.8 };

    // 更新订单卡片 UI
    const badge = document.getElementById('order-badge');
    badge.textContent = isVip ? '👑 VIP 特护单 (3倍报酬)' : '常规洗护单';
    badge.className = isVip ? 'order-badge vip' : 'order-badge';
    document.getElementById('order-title').textContent = `${this.currentItemDef.emoji} ${this.currentItemDef.name}`;
    document.getElementById('order-desc').textContent = this.currentItemDef.customerNote;

    this.updateStepUI(0);
  }

  /**
   * 切换三阶段 3D 场景视角
   */
  switchStage(stage) {
    this.state.stage = stage;
    this.workbenchGroup.visible = stage === 'workbench';
    this.shopScene.group.visible = stage === 'shop';
    this.cityScene.group.visible = stage === 'city';

    // 更新顶部按钮与覆盖层
    document.querySelectorAll('.stage-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stage === stage);
    });
    document.getElementById('workbench-ui').classList.toggle('active', stage === 'workbench');
    document.getElementById('shop-ui').classList.toggle('active', stage === 'shop');
    document.getElementById('city-ui').classList.toggle('active', stage === 'city');

    if (stage === 'workbench') {
      this.scene.background = new THREE.Color(0xe6f2fa);
      this.targetSpherical = { theta: 0, phi: 0.85, radius: 6.0 };
      this.camTarget.set(0, 0.3, 0);
      this.switchPanelTab('tools');
    } else if (stage === 'shop') {
      document.getElementById('badge-shop').style.display = 'none';
      this.scene.background = new THREE.Color(0xdbeafe);
      this.shopScene.syncMachines(this.state.machineCounts);
      this.targetSpherical = { theta: 0.65, phi: 0.92, radius: 17.5 };
      this.camTarget.set(0, 0.8, 0);
      this.switchPanelTab('machines');
    } else if (stage === 'city') {
      document.getElementById('badge-city').style.display = 'none';
      this.scene.background = new THREE.Color(0xcffafe);
      this.cityScene.syncBranches(this.state.branchLevels);
      this.targetSpherical = { theta: 0.55, phi: 0.88, radius: 24.0 };
      this.camTarget.set(0, 0, 0);
      this.switchPanelTab('branches');
    }

    sound.playPop(480);
  }

  switchPanelTab(tab) {
    this.state.activeTab = tab;
    document.querySelectorAll('.panel-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    this.renderPanel();
  }

  /**
   * 计算全店 + 全城分店的每秒自动收益
   */
  getPassiveIncomePerSec() {
    let shopBase = 0;
    for (const m of MACHINES) {
      if (m.incomePerSec > 0) {
        shopBase += (this.state.machineCounts[m.id] || 0) * m.incomePerSec;
      }
    }
    const staffBoost = 1 + (this.state.machineCounts.staff || 0) * 0.25;
    let total = shopBase * staffBoost;

    for (const b of BRANCHES) {
      const lv = this.state.branchLevels[b.id] || 0;
      if (lv > 0) {
        total += b.incomePerSec * lv * (1 + (lv - 1) * 0.25);
      }
    }
    return Math.round(total);
  }

  /**
   * 在 3D 空间喷出解压粒子
   */
  spawnParticles(pos, step) {
    const colorMap = {
      1: 0xffffff, // 泡沫白
      2: 0x38bdf8, // 水花蓝
      3: 0xfde047, // 暖风黄
      4: 0xfbbf24, // 精修金星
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
        life: 0.45 + Math.random() * 0.25,
      };
      this.scene.add(p);
      this.particles.push(p);
    }
  }

  /**
   * 处理工作台上的射线清洗交互
   */
  handleWorkbenchPointer(isClick = false) {
    if (this.state.stage !== 'workbench' || this.state.orderFinished || !this.currentItem) return;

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
          sound.playPop(620);
          this.spawnParticles(hazardHit.point, 4);
          if (label.includes('硬币')) {
            this.state.orderBonusEarned += this.currentItemDef.hazardBonus;
            this.showToast(`🪙 发现${label}！归还顾客获得额外小费 +¥${this.currentItemDef.hazardBonus}`);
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

    // 步骤 1~4：按住拖动物品表面进行实时涂抹/冲刷/烘干/精修
    const washHit = hits.find((h) => h.object.userData.washable && h.uv);
    if (!washHit) return;

    const brushRadius = 46 + this.state.toolLevels.brush_size * 12;
    const pct = this.currentItem.applyToolAtUV(washHit.uv.x, washHit.uv.y, step, brushRadius);

    // 播放音效与粒子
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
      this.showToast(`✅ 进入下一工序：${STEPS[this.state.currentStep].name}`);
    } else {
      this.finishOrder();
    }
  }

  finishOrder() {
    this.state.orderFinished = true;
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

    // 若已买自动化设备，解锁 VIP 特护单入口
    if (this.getPassiveIncomePerSec() > 0) {
      document.getElementById('btn-vip-order').style.display = 'inline-block';
    }

    // 展示结算卡片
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
    const rate = this.getPassiveIncomePerSec();
    document.getElementById('income-rate').textContent = `¥${rate.toLocaleString()} / 秒`;
    document.getElementById('rep-display').textContent = this.state.reputation;
  }

  updateQuest() {
    const el = document.getElementById('quest-text');
    const totalMachines = Object.values(this.state.machineCounts).reduce((a, b) => a + b, 0);
    const totalBranches = Object.values(this.state.branchLevels).reduce((a, b) => a + b, 0);

    if (this.state.completedOrders === 0) {
      el.textContent = '完成第一件 T 恤的 5 步清洗（先点红色隐患，再依次涂泡、冲刷、烘干、精修）';
    } else if (!this.state.unlockedItems.includes('sneaker') && totalMachines === 0) {
      el.textContent = '攒钱解锁【潮流运动鞋】或购买第一台【全自动滚筒洗衣机】解放双手！';
    } else if (totalMachines === 0) {
      el.textContent = '切到右侧【自动化设备】，买下你的第一台全自动洗衣机，开启阶段二！';
    } else if (!this.state.unlockedItems.includes('carpet')) {
      el.textContent = '体验 3D 自动化门店运转，并攒钱解锁终极解压神器【重污波斯地毯】！';
    } else if (totalBranches === 0) {
      el.textContent = '资金充裕后切到【③ 城市分店帝国】，开出你的第一家连锁分店！';
    } else if ((this.state.branchLevels.factory || 0) === 0) {
      el.textContent = '扩张全城版图，目标买下【郊区中央工厂】，让物流货车跑遍全城！';
    } else {
      el.textContent = '🏆 恭喜建成全城洗衣帝国！随时可切回工作台接取高价 VIP 特护单！';
    }
  }

  /**
   * 渲染右侧商店/自动化/分店面板
   */
  renderPanel() {
    const container = document.getElementById('panel-content');
    container.innerHTML = '';

    if (this.state.activeTab === 'tools') {
      // 1. 解锁新品类
      container.innerHTML += `<div class="panel-section-title">🧺 解锁新洗护品类</div>`;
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

      // 2. 工具升级
      container.innerHTML += `<div class="panel-section-title">🛠️ 手工工具升级</div>`;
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
            <span class="shop-item-yield">${isMax ? '已满级' : '立即生效'}</span>
            <button class="buy-btn" data-action="buy-tool" data-id="${upg.id}" ${
              isMax || !canAfford ? 'disabled' : ''
            }>${isMax ? 'MAX' : `升级 ¥${cost}`}</button>
          </div>
        `;
        container.appendChild(card);
      });
    } else if (this.state.activeTab === 'machines') {
      container.innerHTML += `<div class="panel-section-title">🏭 阶段二：3D 门店自动化设备</div>`;
      MACHINES.forEach((m) => {
        const count = this.state.machineCounts[m.id] || 0;
        const isMax = count >= m.maxCount;
        const cost = Math.round(m.baseCost * Math.pow(m.costMult, count));
        const canAfford = this.state.money >= cost;
        const yieldText = m.incomePerSec > 0 ? `+¥${m.incomePerSec}/秒` : `全店收益 +${m.boostPct * 100}%`;
        const card = document.createElement('div');
        card.className = 'shop-item-card';
        card.innerHTML = `
          <div class="shop-item-top">
            <span class="shop-item-name">${m.emoji} ${m.name}</span>
            <span class="shop-item-lv">${count}/${m.maxCount} 台</span>
          </div>
          <div class="shop-item-desc">${m.desc}</div>
          <div class="shop-item-bottom">
            <span class="shop-item-yield">${yieldText}</span>
            <button class="buy-btn" data-action="buy-machine" data-id="${m.id}" ${
              isMax || !canAfford ? 'disabled' : ''
            }>${isMax ? '已满位' : `购置 ¥${cost}`}</button>
          </div>
        `;
        container.appendChild(card);
      });
    } else if (this.state.activeTab === 'branches') {
      container.innerHTML += `<div class="panel-section-title">🏙️ 阶段三：全城特色连锁分店</div>`;
      BRANCHES.forEach((b) => {
        const lv = this.state.branchLevels[b.id] || 0;
        const isMax = lv >= b.maxLevel;
        const cost = Math.round(b.baseCost * Math.pow(b.upgradeMult, lv));
        const canAfford = this.state.money >= cost;
        const card = document.createElement('div');
        card.className = 'shop-item-card';
        card.innerHTML = `
          <div class="shop-item-top">
            <span class="shop-item-name">${b.emoji} ${b.name}</span>
            <span class="shop-item-lv">${lv === 0 ? '未开业' : `Lv.${lv}/${b.maxLevel}`}</span>
          </div>
          <div class="shop-item-desc">${b.desc}</div>
          <div class="shop-item-bottom">
            <span class="shop-item-yield">+¥${b.incomePerSec}/秒 起</span>
            <button class="buy-btn" data-action="buy-branch" data-id="${b.id}" ${
              isMax || !canAfford ? 'disabled' : ''
            }>${isMax ? '旗舰满级' : lv === 0 ? `开业 ¥${cost}` : `扩建 ¥${cost}`}</button>
          </div>
        `;
        container.appendChild(card);
      });
    }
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
      this.showToast(`🎉 解锁新品类：${def.name}！已为你派发新订单`);
      this.switchStage('workbench');
      this.spawnOrder(id, false);
    } else if (action === 'practice') {
      this.switchStage('workbench');
      this.spawnOrder(id, false);
      this.showToast(`🧺 已切换至：${ITEM_TYPES.find((i) => i.id === id).name}`);
    } else if (action === 'buy-tool') {
      const upg = TOOL_UPGRADES.find((u) => u.id === id);
      const lv = this.state.toolLevels[id] || 0;
      const cost = Math.round(upg.baseCost * Math.pow(upg.costMult, lv));
      if (this.state.money < cost) return;
      this.state.money -= cost;
      this.state.toolLevels[id] = lv + 1;
      sound.playCash();
      this.showToast(`🛠️ ${upg.name} 升至 Lv.${lv + 1}！`);
    } else if (action === 'buy-machine') {
      const m = MACHINES.find((x) => x.id === id);
      const count = this.state.machineCounts[id] || 0;
      const cost = Math.round(m.baseCost * Math.pow(m.costMult, count));
      if (this.state.money < cost) return;
      this.state.money -= cost;
      this.state.machineCounts[id] = count + 1;
      this.shopScene.syncMachines(this.state.machineCounts);
      sound.playCash();
      this.showToast(`🏭 已部署 ${m.name}！切到【② 自动化门店】查看运转`);
      if (this.state.stage !== 'shop') {
        document.getElementById('badge-shop').style.display = 'inline-block';
      }
      document.getElementById('btn-vip-order').style.display = 'inline-block';
    } else if (action === 'buy-branch') {
      const b = BRANCHES.find((x) => x.id === id);
      const lv = this.state.branchLevels[id] || 0;
      const cost = Math.round(b.baseCost * Math.pow(b.upgradeMult, lv));
      if (this.state.money < cost) return;
      this.state.money -= cost;
      this.state.branchLevels[id] = lv + 1;
      this.cityScene.syncBranches(this.state.branchLevels);
      sound.playCash();
      this.showToast(`🏙️ ${b.name} ${lv === 0 ? '正式开业！' : `扩建至 Lv.${lv + 1}！`}`);
      if (this.state.stage !== 'city') {
        document.getElementById('badge-city').style.display = 'inline-block';
      }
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
        <p>${unlocked ? item.catalogLore : '在右侧【工具&品类】中解锁该洗护品类。'}</p>
        <div class="catalog-meta">累计洗净：${count} 件 · 单价 ¥${item.baseReward}</div>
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

  spawnFloatingMoney(amount) {
    const layer = document.getElementById('floating-texts');
    const el = document.createElement('div');
    el.className = 'float-text';
    el.textContent = `+¥${amount}`;
    el.style.left = `${38 + Math.random() * 24}%`;
    el.style.top = `${36 + Math.random() * 22}%`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1350);
  }

  bindEvents() {
    // 画布鼠标交互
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

      // 旋转镜头：工作台用右键，门店/城市用左键或右键
      const shouldOrbit =
        this.isRightDown || (this.isLeftDown && this.state.stage !== 'workbench');
      if (shouldOrbit) {
        this.targetSpherical.theta -= dx * 0.008;
        this.targetSpherical.phi = Math.max(
          0.35,
          Math.min(1.42, this.targetSpherical.phi - dy * 0.007)
        );
      } else if (this.isLeftDown && this.state.stage === 'workbench') {
        this.handleWorkbenchPointer(false);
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
        const minR = this.state.stage === 'workbench' ? 3.8 : 10;
        const maxR = this.state.stage === 'workbench' ? 9.5 : 34;
        this.targetSpherical.radius = Math.max(
          minR,
          Math.min(maxR, this.targetSpherical.radius + e.deltaY * 0.008)
        );
      },
      { passive: false }
    );

    // 顶部阶段切换
    document.querySelectorAll('.stage-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.switchStage(btn.dataset.stage));
    });

    // 右侧面板 Tabs & 购买代理
    document.querySelectorAll('.panel-tab').forEach((tab) => {
      tab.addEventListener('click', () => this.switchPanelTab(tab.dataset.tab));
    });
    document.getElementById('panel-content').addEventListener('click', (e) => this.handlePanelClick(e));

    // 工作台快捷操作
    document.getElementById('btn-flip-item').addEventListener('click', () => {
      this.targetSpherical.theta += Math.PI;
      sound.playPop(420);
    });
    document.getElementById('btn-reset-cam').addEventListener('click', () => {
      this.targetSpherical = { theta: 0, phi: 0.85, radius: 6.0 };
      sound.playPop(500);
    });
    document.getElementById('btn-vip-order').addEventListener('click', () => {
      this.spawnOrder(null, true);
      this.showToast('👑 已接取高价 VIP 特护单！报酬翻 3 倍！');
    });

    // 结算与图鉴弹窗
    document.getElementById('btn-next-order').addEventListener('click', () => {
      document.getElementById('result-modal').style.display = 'none';
      this.spawnOrder(null, false);
    });
    document.getElementById('btn-catalog').addEventListener('click', () => this.openCatalog());
    document.getElementById('btn-close-catalog').addEventListener('click', () => {
      document.getElementById('catalog-modal').style.display = 'none';
    });

    // 静音按钮
    document.getElementById('btn-sound').addEventListener('click', (e) => {
      const on = sound.toggle();
      e.target.textContent = on ? '🔊' : '🔇';
    });

    // 窗口自适应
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

    // 镜头平滑插值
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

    // 各阶段动画更新
    if (this.currentItem && this.state.stage === 'workbench') {
      this.currentItem.updateAnimation(elapsed);
    }
    if (this.state.stage === 'shop') {
      this.shopScene.update(elapsed, dt);
    }
    if (this.state.stage === 'city') {
      this.cityScene.update(dt);
    }

    // 更新 3D 粒子物理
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

    // 被动自动化收益结算
    const rate = this.getPassiveIncomePerSec();
    if (rate > 0) {
      this.incomeAccum += rate * dt;
      if (this.incomeAccum >= 1) {
        const gain = Math.floor(this.incomeAccum);
        this.incomeAccum -= gain;
        this.state.money += gain;
        this.updateHUD();
        // 刷新按钮可购买状态（避免每帧重绘 DOM，简单节流）
      }
      this.floatTimer += dt;
      if (this.floatTimer >= 1.6) {
        this.floatTimer = 0;
        this.renderPanel();
        if (this.state.stage !== 'workbench') {
          this.spawnFloatingMoney(Math.round(rate * 1.6));
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new LaundryGame();
