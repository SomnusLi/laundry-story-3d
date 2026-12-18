import './style.css';
import * as THREE from 'three';
import { STEPS, ITEM_TYPES, TOOL_UPGRADES, STAIN_TYPES, POTIONS, RANDOM_EVENTS } from './data.js';
import { WashableItem } from './washableItems.js';
import { loadEmbeddedModel, preloadAllModels } from './modelLoader.js';
import { sound } from './audio.js';
import { telemetry } from './telemetry.js';

const SETTINGS_STORAGE_KEY = 'laundry_story_settings_v1';

/**
 * 洗衣物语 3D（v0.3.0 纯手洗精修版）- 主游戏控制器
 */
class HandWashGame {
  constructor() {
    this.state = {
      money: 50,
      reputation: 0,
      completedOrders: 0,
      unlockedItems: ['tshirt', 'sneaker', 'quilt', 'carpet'],
      catalogStats: { tshirt: 0, sneaker: 0, quilt: 0, carpet: 0 },
      toolLevels: { brush_size: 0, premium_soap: 0 },
      currentStep: 0,
      selectedPotionId: POTIONS[0].id,
      isVipOrder: false,
      orderBonusEarned: 0,
      orderFinished: false,
      activeBuffs: [],
      lastEventId: null,
    };

    // Three.js 渲染初始化
    this.container = document.getElementById('canvas-container');
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6f2fa);

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 轨道镜头参数
    this.camTarget = new THREE.Vector3(0, 0.25, 0);
    this.camSpherical = { theta: 0, phi: 0.78, radius: 5.5 };
    this.targetSpherical = { theta: 0, phi: 0.78, radius: 5.5 };

    // 交互状态（将高频 pointermove 射线检测合并至每帧最多一次，彻底消除卡顿）
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDirty = false;
    this.isLeftDown = false;
    this.isRightDown = false;
    this.lastPointer = { x: 0, y: 0 };
    this.lastWrongToastTime = 0;

    // 3D 粒子池 + 静态共享材质缓存（零每帧材质分配，消除 GC 抖动）
    this.particles = [];
    this.particleGeo = new THREE.SphereGeometry(0.055, 6, 6);
    this.particleMatCache = new Map();

    // 3D 表面贴合刷头指示环
    this.brushCursor = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.31, 28),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.brushCursor.visible = false;
    this.scene.add(this.brushCursor);

    this.setupLights();
    this.workbenchGroup = new THREE.Group();
    this.buildWorkbenchTable();
    this.scene.add(this.workbenchGroup);

    this.renderPotionBar();

    this.currentItem = null;
    this.currentItemDef = null;

    // 读取本地偏好设置并初始化后台报错监控（EmailJS）
    this.loadSettings();
    telemetry.init(this.settings.telemetryEnabled, () => ({
      summary: `item=${this.currentItemDef ? this.currentItemDef.id : 'none'}, step=${this.state.currentStep}, money=${Math.floor(this.state.money)}, rep=${this.state.reputation}, orders=${this.state.completedOrders}`,
    }));

    this.bindEvents();
    this.renderPanel();
    this.updateHUD();
    this.updateQuest();

    // 预加载内联开源写实 3D 模型后派发第一单
    preloadAllModels().then(() => {
      telemetry.log('开源 3D 模型预加载完成', 'INFO');
      this.spawnOrder('tshirt', false);
    });

    this.clock = new THREE.Clock();
    this.animate();
  }

  setupLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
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

  buildWorkbenchTable() {
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 0.46, 5.4),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 })
    );
    table.position.y = -0.24;
    table.receiveShadow = true;
    this.workbenchGroup.add(table);

    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 0.04, 4.3),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.88 })
    );
    mat.position.y = 0.0;
    mat.receiveShadow = true;
    this.workbenchGroup.add(mat);

    // 桌面 4 瓶彩色去污药水装饰实体
    POTIONS.forEach((p, idx) => {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.56, 14),
        new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.3 })
      );
      bottle.position.set(-3.35, 0.28, -1.6 + idx * 0.55);
      bottle.castShadow = true;
      this.workbenchGroup.add(bottle);
    });
  }

  renderPotionBar() {
    const bar = document.getElementById('potion-bar');
    bar.innerHTML = '';
    POTIONS.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = `potion-btn ${this.state.selectedPotionId === p.id ? 'active' : ''}`;
      btn.dataset.potionId = p.id;
      btn.style.borderColor = this.state.selectedPotionId === p.id ? p.color : 'transparent';
      btn.innerHTML = `
        <div class="potion-btn-top">
          <span>${p.emoji} ${p.shortName}</span>
          <span class="potion-key">${p.key}</span>
        </div>
        <div class="potion-target">${p.targetLabel}</div>
      `;
      btn.addEventListener('click', () => this.selectPotion(p.id));
      bar.appendChild(btn);
    });
  }

  selectPotion(potionId) {
    this.state.selectedPotionId = potionId;
    sound.playPop(540);
    this.renderPotionBar();
  }

  async spawnOrder(forceTypeId = null, isVip = false) {
    if (this.currentItem) {
      this.workbenchGroup.remove(this.currentItem.group);
      this.currentItem.dispose();
    }

    const pool = this.state.unlockedItems;
    const typeId = forceTypeId || pool[Math.floor(Math.random() * pool.length)];
    this.currentItemDef = ITEM_TYPES.find((i) => i.id === typeId);
    const gltfScene = await loadEmbeddedModel(typeId);
    this.currentItem = new WashableItem(typeId, isVip, gltfScene);
    this.workbenchGroup.add(this.currentItem.group);

    this.state.currentStep = 0;
    this.state.isVipOrder = isVip;
    this.state.orderBonusEarned = 0;
    this.state.orderFinished = false;

    this.targetSpherical = {
      theta: typeId === 'sneaker' ? 0.65 : 0,
      phi: typeId === 'sneaker' ? 1.0 : 0.76,
      radius: typeId === 'carpet' ? 6.4 : 5.4,
    };

    const badge = document.getElementById('order-badge');
    badge.textContent = isVip ? '👑 VIP 特护单 (3倍报酬)' : '常规洗护单';
    badge.className = isVip ? 'order-badge vip' : 'order-badge';
    document.getElementById('order-title').textContent = `${this.currentItemDef.emoji} ${this.currentItemDef.name}`;
    document.getElementById('order-desc').textContent = this.currentItemDef.customerNote;

    // 渲染本件随机检测到的污渍种类标签
    const tagsEl = document.getElementById('stain-tags');
    tagsEl.innerHTML = '';
    this.currentItem.presentStainTypes.forEach((stId) => {
      const st = STAIN_TYPES[stId];
      const span = document.createElement('span');
      span.className = 'stain-chip';
      span.style.backgroundColor = st.colorHex;
      span.textContent = `${st.emoji} ${st.name}`;
      tagsEl.appendChild(span);
    });

    this.updateIntegrityUI(100);
    this.updateStepUI(0);
    this.updateQuest();
    telemetry.log(`派发新订单: ${this.currentItemDef.name} (VIP=${isVip})`, 'RUN');
  }

  getParticleMaterial(colorHex) {
    if (!this.particleMatCache.has(colorHex)) {
      this.particleMatCache.set(
        colorHex,
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.9,
        })
      );
    }
    return this.particleMatCache.get(colorHex);
  }

  spawnParticles(pos, colorHex, count = 3) {
    if (this.particles.length > 48) return;
    const mat = this.getParticleMaterial(colorHex);
    for (let i = 0; i < count; i++) {
      const p = new THREE.Mesh(this.particleGeo, mat);
      p.position.copy(pos);
      p.position.y += 0.06;
      p.userData = {
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.1,
          1.1 + Math.random() * 1.7,
          (Math.random() - 0.5) * 2.1
        ),
        life: 0.38 + Math.random() * 0.2,
      };
      this.scene.add(p);
      this.particles.push(p);
    }
  }

  /**
   * 实时更新 3D 刷头光环 + 光标瞄准污渍类型提示
   */
  updateBrushCursorAndAim() {
    const aimPill = document.getElementById('aim-pill');
    if (this.state.orderFinished || !this.currentItem || this.state.currentStep === 0) {
      this.brushCursor.visible = false;
      aimPill.style.display = 'none';
      return;
    }

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.currentItem.group.children, true);
    const washHit = hits.find((h) => h.object.userData.washable && h.face && h.uv);
    if (!washHit) {
      this.brushCursor.visible = false;
      aimPill.style.display = 'none';
      return;
    }

    this.brushCursor.visible = true;
    const normal = washHit.face.normal.clone().transformDirection(washHit.object.matrixWorld);
    this.brushCursor.position.copy(washHit.point).addScaledVector(normal, 0.035);
    this.brushCursor.lookAt(this.brushCursor.position.clone().add(normal));

    const buffBrushScale = this.getBuffBrushBoost() > 0 ? 0.25 : 0;
    const scale = 1 + this.state.toolLevels.brush_size * 0.2 + buffBrushScale;
    this.brushCursor.scale.set(scale, scale, 1);

    if (this.state.currentStep === 1) {
      const potion = POTIONS.find((p) => p.id === this.state.selectedPotionId);
      this.brushCursor.material.color.set(potion.color);

      // 检测光标下方的污渍类型并提示玩家
      const stain = this.currentItem.getStainAtUV(washHit.uv.x, washHit.uv.y);
      if (stain && stain.treated < 0.98) {
        const stDef = STAIN_TYPES[stain.typeId];
        const isMatch = potion.targetStain === stain.typeId;
        aimPill.style.display = 'block';
        aimPill.textContent = isMatch
          ? `✅ 瞄准：${stDef.emoji} ${stDef.name}（药水匹配！）`
          : `⚠️ 瞄准：${stDef.emoji} ${stDef.name}（当前药水不匹配！）`;
        aimPill.style.color = isMatch ? '#86efac' : '#fca5a5';
      } else {
        aimPill.style.display = 'none';
      }
    } else {
      aimPill.style.display = 'none';
      const stepColors = { 2: 0x0ea5e9, 3: 0xf59e0b, 4: 0xfacc15 };
      this.brushCursor.material.color.setHex(stepColors[this.state.currentStep] || 0x0ea5e9);
    }
  }

  triggerDamageFlash() {
    const el = document.getElementById('damage-flash');
    el.classList.add('show');
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => el.classList.remove('show'), 220);
  }

  handleWorkbenchPointer(isClick = false) {
    if (this.state.orderFinished || !this.currentItem) return;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.currentItem.group.children, true);
    if (hits.length === 0) return;

    const step = this.state.currentStep;

    // 步骤 0：专门优先检测残留物对象，避免被模型其他部位遮挡，一点即中
    if (step === 0) {
      if (!isClick) return;
      const hazardHits = this.raycaster.intersectObjects(this.currentItem.hazards, true);
      const hazardHit = hazardHits.find((h) => h.object.userData.isHazard);
      if (hazardHit) {
        const resDef = hazardHit.object.userData.residueDef;
        const ok = this.currentItem.removeHazard(hazardHit.object.userData.hazardGroup);
        if (ok) {
          sound.playPop(640);
          this.spawnParticles(hazardHit.point, 0xfbbf24, 6);
          if (resDef.event) {
            this.openEventModal(resDef.event);
          } else {
            if (resDef.instantMoney) this.state.money += resDef.instantMoney;
            if (resDef.instantRep) this.state.reputation += resDef.instantRep;
            this.updateHUD();
            this.showToast(resDef.instantToast || `🧤 已清理：${resDef.label}`);
          }
          const pct = this.currentItem.getStepProgress(0);
          this.updateStepUI(pct);
          if (pct >= 100) this.advanceStep();
        }
      }
      return;
    }

    const washHit = hits.find((h) => h.object.userData.washable && h.uv);
    if (!washHit) return;
    const brushRadius = 42 + this.state.toolLevels.brush_size * 10 + this.getBuffBrushBoost();

    // 步骤 1：定向选药去渍（一一对应检测）
    if (step === 1) {
      const res = this.currentItem.applyPotionAtUV(
        washHit.uv.x,
        washHit.uv.y,
        this.state.selectedPotionId,
        brushRadius
      );

      if (res.status === 'match') {
        const potion = POTIONS.find((p) => p.id === this.state.selectedPotionId);
        sound.playNoiseBurst('foam');
        this.spawnParticles(washHit.point, new THREE.Color(potion.color).getHex(), 3);
        this.updateStepUI(res.progress);
        if (res.progress >= 100) {
          this.advanceStep();
        }
      } else if (res.status === 'wrong') {
        sound.playErrorBuzz();
        this.triggerDamageFlash();
        this.spawnParticles(washHit.point, 0xef4444, 5);
        this.updateIntegrityUI(res.integrity);

        const now = performance.now();
        if (now - this.lastWrongToastTime > 1100) {
          this.lastWrongToastTime = now;
          const stDef = STAIN_TYPES[res.stain.typeId];
          const rightPotion = POTIONS.find((p) => p.id === stDef.potionId);
          this.showToast(`⚠️ 药水用错！${stDef.emoji}${stDef.name} 需要用【${rightPotion.name}】！`);
        }

        if (res.integrity <= 0) {
          this.failOrderRuined();
        }
      } else {
        sound.playNoiseBurst('foam');
        this.spawnParticles(washHit.point, 0xffffff, 1);
      }
      return;
    }

    // 步骤 2~4：冲刷、烘干、精修
    const pct = this.currentItem.applyToolAtUV(washHit.uv.x, washHit.uv.y, step, brushRadius);
    const noiseType = step === 2 ? 'water' : step === 3 ? 'dry' : 'polish';
    const pColor = step === 2 ? 0x38bdf8 : step === 3 ? 0xfde047 : 0xfbbf24;
    sound.playNoiseBurst(noiseType);
    this.spawnParticles(washHit.point, pColor, 3);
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

  /**
   * 完好度归零：衣物被药水严重烧毁，赔偿违约金
   */
  failOrderRuined() {
    this.state.orderFinished = true;
    this.brushCursor.visible = false;
    const penalty = this.currentItemDef.penalty;
    this.state.money = Math.max(0, this.state.money - penalty);
    this.state.reputation = Math.max(0, this.state.reputation - 5);

    this.updateHUD();
    this.renderPanel();

    const gradeEl = document.getElementById('res-grade');
    gradeEl.textContent = '毁';
    gradeEl.className = 'result-grade fail';
    document.getElementById('res-title').textContent = `${this.currentItemDef.name} 已被化学损毁！`;
    document.getElementById('res-subtitle').textContent = '多次使用错误去污剂导致面料严重腐蚀褪色，需赔偿顾客损失。';
    document.getElementById('res-base').textContent = '¥0';
    document.getElementById('res-tip').textContent = '¥0';
    document.getElementById('res-bonus-row').style.display = 'none';
    const totalRow = document.getElementById('res-total-row');
    totalRow.className = 'res-row total fail';
    document.getElementById('res-total').textContent = `-¥${penalty} (赔款)`;
    document.getElementById('result-modal').style.display = 'flex';
  }

  finishOrder() {
    this.state.orderFinished = true;
    this.brushCursor.visible = false;
    this.state.completedOrders++;
    this.state.catalogStats[this.currentItemDef.id] =
      (this.state.catalogStats[this.currentItemDef.id] || 0) + 1;

    const integrity = this.currentItem.integrity;
    const grade = integrity >= 90 ? 'S' : integrity >= 70 ? 'A' : 'B';
    const tipRate = grade === 'S' ? 0.35 : grade === 'A' ? 0.15 : 0;

    const soapMult = 1 + this.state.toolLevels.premium_soap * 0.3;
    const buffStats = this.consumeOrderBuffs(grade);

    const base = Math.round(
      (this.state.isVipOrder ? this.currentItemDef.vipReward : this.currentItemDef.baseReward) *
        soapMult *
        buffStats.rewardMult
    );
    const tip = Math.round(base * tipRate * buffStats.tipMult);
    const bonus = this.state.orderBonusEarned + buffStats.extraMoney;
    const total = base + tip + bonus;

    this.state.money += total;
    this.state.reputation += (grade === 'S' ? 8 : grade === 'A' ? 4 : 1) + buffStats.extraRep;

    sound.playCash();
    this.updateHUD();
    this.renderBuffBar();
    this.renderPanel();
    this.updateQuest();

    const gradeEl = document.getElementById('res-grade');
    gradeEl.textContent = grade;
    gradeEl.className = 'result-grade';
    document.getElementById('res-title').textContent = `${this.currentItemDef.name} · 清洗完成！`;
    document.getElementById('res-subtitle').textContent =
      buffStats.extraNote ||
      (grade === 'S'
        ? `完好度 ${integrity}%！药水精准零损伤，顾客给出五星好评！`
        : `完好度 ${integrity}%，存在少量药水误伤痕迹，下次记得看准污渍选药水哦。`);
    document.getElementById('res-base').textContent = `+¥${base}`;
    document.getElementById('res-tip').textContent = `+¥${tip}`;
    const bonusRow = document.getElementById('res-bonus-row');
    if (bonus > 0) {
      bonusRow.style.display = 'flex';
      bonusRow.querySelector('span').textContent =
        buffStats.extraMoney > 0 ? '事件/失物额外奖励' : '口袋失物彩蛋';
      document.getElementById('res-bonus').textContent = `+¥${bonus}`;
    } else {
      bonusRow.style.display = 'none';
    }
    const totalRow = document.getElementById('res-total-row');
    totalRow.className = 'res-row total';
    document.getElementById('res-total').textContent = `+¥${total}`;
    document.getElementById('result-modal').style.display = 'flex';
  }

  updateIntegrityUI(val) {
    document.getElementById('integrity-pct').textContent = `${val}%`;
    const fill = document.getElementById('integrity-fill');
    fill.style.width = `${val}%`;
    fill.className =
      val >= 75
        ? 'progress-fill integrity-fill'
        : val >= 40
        ? 'progress-fill integrity-fill warn'
        : 'progress-fill integrity-fill danger';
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

    // 仅在步骤 1（去 · 选药去渍）展示 4 瓶药水选择器
    document.getElementById('potion-bar').style.display = stepIdx === 1 ? 'flex' : 'none';
    if (stepIdx !== 1) {
      document.getElementById('aim-pill').style.display = 'none';
    }
  }

  updateHUD() {
    document.getElementById('money-display').textContent = `¥${Math.floor(this.state.money).toLocaleString()}`;
    document.getElementById('rep-display').textContent = this.state.reputation;
    document.getElementById('orders-display').textContent = `${this.state.completedOrders} 件`;
  }

  updateQuest() {
    const el = document.getElementById('quest-text');
    const step = this.state.currentStep;
    if (step === 0) {
      el.textContent = '第 1 步：点击物品上红色发光的隐患物（口袋纸巾/硬币/鞋带/泥块）';
    } else if (step === 1) {
      el.textContent = '第 2 步：在底部选对对应药水（快捷键 1~4），对准污渍涂抹！用错会烧坏衣物！';
    } else if (step === 2) {
      el.textContent = '第 3 步：按住左键细致冲刷表面，洗净泡沫与分解后的污渍！';
    } else if (step === 3) {
      el.textContent = '第 4 步：按住左键用恒温吹风机烘干水分！';
    } else {
      el.textContent = '第 5 步：轻扫完成最后蒸汽精修增香，准备收钱！';
    }
  }

  renderPanel() {
    const container = document.getElementById('panel-content');
    container.innerHTML = '';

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
      this.showToast(`🎉 解锁新品类：${def.name}！`);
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

  /**
   * 汇总当前 Buff 提供的刷头尺寸加成
   */
  getBuffBrushBoost() {
    return this.state.activeBuffs.reduce((sum, b) => sum + (b.brushBoost || 0), 0);
  }

  /**
   * 订单完成时结算所有生效 Buff 并扣减剩余次数
   */
  consumeOrderBuffs(grade) {
    let rewardMult = 1;
    let tipMult = 1;
    let extraMoney = 0;
    let extraRep = 0;
    let extraNote = '';

    for (const b of this.state.activeBuffs) {
      if (b.rewardMult) rewardMult *= b.rewardMult;
      if (b.tipMult) tipMult *= b.tipMult;
      if (b.flatBonus) extraMoney += b.flatBonus;
      if (b.liveBonus) {
        if (grade === 'S') {
          extraMoney += b.liveBonus;
          extraRep += 25;
          extraNote = `🎥 直播挑战大成功！S 级完美手艺赢得观众狂刷打赏 +¥${b.liveBonus}！`;
        } else {
          extraNote = '🎥 直播结束，可惜未达 S 级无伤评级，未能触发额外打赏。';
        }
      }
      b.charges--;
    }

    this.state.activeBuffs = this.state.activeBuffs.filter((b) => b.charges > 0);
    return { rewardMult, tipMult, extraMoney, extraRep, extraNote };
  }

  addBuff(buffDef) {
    const existing = this.state.activeBuffs.find((b) => b.id === buffDef.id);
    if (existing) {
      existing.charges += buffDef.charges;
    } else {
      this.state.activeBuffs.push({ ...buffDef });
    }
    this.renderBuffBar();
  }

  renderBuffBar() {
    const bar = document.getElementById('buff-bar');
    bar.innerHTML = '';
    this.state.activeBuffs.forEach((b) => {
      const div = document.createElement('div');
      div.className = 'buff-pill';
      div.innerHTML = `<span>${b.name}</span><span class="buff-charges">剩 ${b.charges} 单</span>`;
      bar.appendChild(div);
    });
  }

  /**
   * 弹出随机事件或残留物奇遇抉择窗口
   */
  triggerRandomEvent() {
    const candidates = RANDOM_EVENTS.filter((e) => e.id !== this.state.lastEventId);
    const ev = candidates[Math.floor(Math.random() * candidates.length)];
    this.state.lastEventId = ev.id;
    this.openEventModal(ev);
  }

  openEventModal(ev) {
    sound.playStepDone();
    document.getElementById('event-tag').textContent = ev.tag;
    document.getElementById('event-emoji').textContent = ev.emoji;
    document.getElementById('event-title').textContent = ev.title;
    document.getElementById('event-desc').textContent = ev.desc;

    const choicesEl = document.getElementById('event-choices');
    choicesEl.innerHTML = '';
    ev.choices.forEach((choice) => {
      const btn = document.createElement('button');
      btn.className = 'event-choice-btn';
      const lackMoney = choice.cost && this.state.money < choice.cost;
      btn.disabled = Boolean(lackMoney);
      btn.innerHTML = `
        <div class="event-choice-title">${choice.label}${lackMoney ? '（资金不足）' : ''}</div>
        <div class="event-choice-hint">${choice.hint}</div>
      `;
      btn.addEventListener('click', () => this.resolveEventChoice(choice));
      choicesEl.appendChild(btn);
    });

    document.getElementById('event-modal').style.display = 'flex';
  }

  resolveEventChoice(choice) {
    const eff = choice.effect || {};
    if (eff.gamble) {
      this.state.money = Math.max(0, this.state.money - eff.cost);
      if (Math.random() < 0.7) {
        sound.playCash();
        this.addBuff({
          id: 'super_concentrate',
          name: '✨ 浓缩神液 (刷头+40% / 报酬+40%)',
          charges: 2,
          brushBoost: 24,
          rewardMult: 1.4,
        });
        this.showToast('🎉 捡到宝了！真是极品浓缩去渍原液，持续 2 单！');
      } else {
        sound.playErrorBuzz();
        this.showToast('😅 哎呀！居然是兑水货，白花了 ¥35 当买个教训！');
      }
    } else {
      if (eff.money) this.state.money = Math.max(0, this.state.money + eff.money);
      if (eff.rep) this.state.reputation += eff.rep;
      if (eff.buff) this.addBuff(eff.buff);
      sound.playCash();
      this.showToast(`✅ 事件已处理：${choice.label}`);
    }

    document.getElementById('event-modal').style.display = 'none';
    this.updateHUD();
    this.renderPanel();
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
        // 仅标记脏位，由 animate() 每帧统一执行一次射线检测，彻底避免高刷新率鼠标导致的卡顿
        this.pointerDirty = true;
      }
    });

    window.addEventListener('pointerup', () => {
      this.isLeftDown = false;
      this.isRightDown = false;
    });

    // 键盘 1~4 快捷切换药水
    window.addEventListener('keydown', (e) => {
      if (this.state.currentStep !== 1) return;
      const match = POTIONS.find((p) => p.key === e.key);
      if (match) this.selectPotion(match.id);
    });

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetSpherical.radius = Math.max(
          3.2,
          Math.min(9.2, this.targetSpherical.radius + e.deltaY * 0.008)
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
      this.targetSpherical = { theta: 0, phi: 0.78, radius: 5.5 };
      sound.playPop(500);
    });
    document.getElementById('btn-vip-order').addEventListener('click', () => {
      this.spawnOrder(null, true);
      this.showToast('👑 已接取 VIP 特护单！报酬翻 3 倍，污渍更复杂！');
    });

    document.getElementById('btn-next-order').addEventListener('click', () => {
      document.getElementById('result-modal').style.display = 'none';
      this.spawnOrder(null, false);
      // 首单完成后必触发一次随机事件，之后每单 65% 概率触发突发事件
      if (this.state.completedOrders === 1 || Math.random() < 0.65) {
        setTimeout(() => this.triggerRandomEvent(), 320);
      }
    });
    document.getElementById('btn-trigger-event').addEventListener('click', () => {
      this.triggerRandomEvent();
    });
    document.getElementById('btn-catalog').addEventListener('click', () => this.openCatalog());
    document.getElementById('btn-close-catalog').addEventListener('click', () => {
      document.getElementById('catalog-modal').style.display = 'none';
    });

    // 设置弹窗（音效开关 & 报错上报）
    const settingsModal = document.getElementById('settings-modal');
    const toggleSound = document.getElementById('toggle-sound');
    const toggleTelemetry = document.getElementById('toggle-telemetry');
    const statusBox = document.getElementById('telemetry-status');

    toggleSound.checked = this.settings.soundEnabled;
    toggleTelemetry.checked = this.settings.telemetryEnabled;

    const closeSettings = () => {
      settingsModal.style.display = 'none';
    };

    document.getElementById('btn-settings').addEventListener('click', () => {
      statusBox.style.display = 'none';
      settingsModal.style.display = 'flex';
    });
    document.getElementById('btn-close-settings').addEventListener('click', closeSettings);
    document.getElementById('btn-close-settings-x').addEventListener('click', closeSettings);

    toggleSound.addEventListener('change', (e) => {
      this.settings.soundEnabled = e.target.checked;
      sound.enabled = this.settings.soundEnabled;
      this.saveSettings();
      if (sound.enabled) sound.playPop(560);
    });

    toggleTelemetry.addEventListener('change', (e) => {
      this.settings.telemetryEnabled = e.target.checked;
      telemetry.setEnabled(this.settings.telemetryEnabled);
      this.saveSettings();
    });

    document.getElementById('btn-test-report').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      statusBox.className = 'telemetry-status';
      statusBox.textContent = '⏳ 正在打包本局日志与设备信息并发送至开发者邮箱...';
      statusBox.style.display = 'block';
      const res = await telemetry.sendTestReport();
      statusBox.className = `telemetry-status ${res.ok ? 'ok' : 'err'}`;
      statusBox.textContent = res.ok ? `✅ ${res.message}` : `❌ ${res.message}`;
      btn.disabled = false;
    });

    document.getElementById('btn-copy-logs').addEventListener('click', async () => {
      const txt = telemetry.exportLogsText();
      try {
        await navigator.clipboard.writeText(txt);
        statusBox.className = 'telemetry-status ok';
        statusBox.textContent = '✅ 已将完整运行日志与设备指纹复制到剪贴板！';
      } catch {
        statusBox.className = 'telemetry-status err';
        statusBox.textContent = '❌ 剪贴板权限受限，请尝试直接点击手动上报。';
      }
      statusBox.style.display = 'block';
    });

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  loadSettings() {
    this.settings = { soundEnabled: true, telemetryEnabled: true };
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.soundEnabled === 'boolean') this.settings.soundEnabled = parsed.soundEnabled;
        if (typeof parsed.telemetryEnabled === 'boolean') this.settings.telemetryEnabled = parsed.telemetryEnabled;
      }
    } catch {
      // 忽略本地存储异常
    }
    sound.enabled = this.settings.soundEnabled;
  }

  saveSettings() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // 忽略本地存储异常
    }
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
      // 每帧最多执行一次射线更新与涂抹，彻底解决高面数 3D 模型上的卡顿
      if (this.pointerDirty || this.isLeftDown) {
        this.pointerDirty = false;
        this.updateBrushCursorAndAim();
        if (this.isLeftDown) {
          this.handleWorkbenchPointer(false);
        }
      }
      this.currentItem.flushTexture();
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
