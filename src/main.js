import './style.css';
import * as THREE from 'three';
import {
  TOOLS,
  ITEM_CATEGORIES,
  ITEM_TYPES,
  QUALITY_TIERS,
  TOOL_UPGRADES,
  STAIN_TYPES,
  POTIONS,
  RANDOM_EVENTS,
  WEATHERS,
  MID_WASH_CALLS,
} from './data.js';
import { WashableItem } from './washableItems.js';
import { createResidue3DModel, createLostAndFoundTray } from './residueModels.js';
import { loadEmbeddedModel, parseCustomGLBBuffer, preloadAllModels } from './modelLoader.js';
import { sound } from './audio.js';
import { telemetry } from './telemetry.js';

const SETTINGS_STORAGE_KEY = 'laundry_story_settings_v1';

/**
 * 洗衣物语 3D（v0.7.0 自由工具箱沙盒版）- 主游戏控制器
 */
class HandWashGame {
  constructor() {
    this.state = {
      money: 50,
      reputation: 0,
      completedOrders: 0,
      unlockedItems: ITEM_TYPES.map((i) => i.id),
      selectedCategory: 'tshirt',
      catalogStats: {},
      toolLevels: { brush_size: 0, premium_soap: 0 },
      selectedToolId: 'glove', // 'glove' | 'potion' | 'water' | 'dryer' | 'iron'
      selectedPotionId: POTIONS[0].id,
      isVipOrder: false,
      orderBonusEarned: 0,
      orderFinished: false,
      perfectNotified: false,
      activeBuffs: [],
      lastEventId: null,
      // 按天循环与每日统计
      day: 1,
      dayOrderDone: 0,
      dayOrderQuota: 3,
      dayGross: 0,
      daySCount: 0,
      dayRuined: 0,
      currentWeather: WEATHERS[0],
      nextWeather: WEATHERS[2],
      // 单件安全洗护倒计时
      orderTimeLimit: 55,
      orderTimeLeft: 55,
      overtimeWearAccum: 0,
      warnedLowTime: false,
      warnedOvertime: false,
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
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 轨道镜头参数
    this.camTarget = new THREE.Vector3(0, 0.25, 0);
    this.camSpherical = { theta: 0, phi: 0.78, radius: 5.5 };
    this.targetSpherical = { theta: 0, phi: 0.78, radius: 5.5 };

    // 交互状态（帧级合并射线检测）
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDirty = false;
    this.isLeftDown = false;
    this.isRightDown = false;
    this.lastPointer = { x: 0, y: 0 };
    this.lastMoveTime = performance.now();
    this.smoothSpeed = 0; // 平滑鼠标速度 (px/s)，用于模拟手洗轻重力度
    this.lastWrongToastTime = 0;
    this.lastUntreatedToastTime = 0;
    this.lastRoughToastTime = 0;

    // 残留物交互状态（拖拽拔出 + 3D 抛物线飞入托盘 + 中途来电）
    this.activeDragHazard = null;
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3);
    this.flyingItems = [];
    this.trayItemsGroup = new THREE.Group();
    this.trayPos = new THREE.Vector3(3.15, 0.12, -1.55);
    this.midCallTriggered = false;
    this.activeMidCall = null;
    this.midCallTimeout = null;

    // 3D 粒子池 + 静态共享材质缓存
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

    this.renderToolboxBar();
    this.renderPotionBar();

    this.currentItem = null;
    this.currentItemDef = null;

    // 读取本地偏好设置并初始化后台报错监控（EmailJS）
    this.loadSettings();
    telemetry.init(this.settings.telemetryEnabled, () => ({
      summary: `item=${this.currentItemDef ? this.currentItemDef.id : 'none'}, tool=${this.state.selectedToolId}, money=${Math.floor(this.state.money)}, rep=${this.state.reputation}, orders=${this.state.completedOrders}`,
    }));

    this.bindEvents();
    this.renderPanel();
    this.updateHUD();
    this.selectTool('glove', true);

    preloadAllModels().then(() => {
      telemetry.log('开源 3D 模型预加载完成', 'INFO');
      this.spawnOrder('tshirt_cotton', false);
    });

    this.lastFrameTime = performance.now();
    this.startTime = this.lastFrameTime;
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

    POTIONS.forEach((p, idx) => {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.56, 14),
        new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.3 })
      );
      bottle.position.set(-3.35, 0.28, -1.6 + idx * 0.55);
      bottle.castShadow = true;
      this.workbenchGroup.add(bottle);
    });

    // 右上角实体木质「失物招领小托盘」
    const tray = createLostAndFoundTray();
    tray.position.set(this.trayPos.x, 0.04, this.trayPos.z);
    this.workbenchGroup.add(tray);
    this.workbenchGroup.add(this.trayItemsGroup);
  }

  /**
   * 让掏出的 3D 实物失物划出优美抛物线飞进右上角木质失物托盘
   */
  launchItemToTray(modelId, startWorldPos) {
    const mesh = createResidue3DModel(modelId);
    mesh.position.copy(startWorldPos);
    mesh.scale.setScalar(1.25);
    this.workbenchGroup.add(mesh);

    const slotIdx = this.trayItemsGroup.children.length;
    const endPos = new THREE.Vector3(
      this.trayPos.x - 0.3 + (slotIdx % 3) * 0.3,
      this.trayPos.y + 0.04,
      this.trayPos.z - 0.14 + Math.floor(slotIdx / 3) * 0.28
    );

    this.flyingItems.push({
      mesh,
      start: startWorldPos.clone(),
      end: endPos,
      t: 0,
    });
  }

  /**
   * 渲染底部 5 槽自由工具箱
   */
  renderToolboxBar() {
    const bar = document.getElementById('toolbox-bar');
    bar.innerHTML = '';
    TOOLS.forEach((t) => {
      const btn = document.createElement('button');
      btn.className = `toolbox-btn ${this.state.selectedToolId === t.id ? 'active' : ''}`;
      btn.dataset.toolId = t.id;
      btn.innerHTML = `
        <span class="toolbox-key">${t.key}</span>
        <span class="toolbox-emoji">${t.emoji}</span>
        <span class="toolbox-name">${t.shortName}</span>
      `;
      btn.addEventListener('click', () => this.selectTool(t.id));
      bar.appendChild(btn);
    });
  }

  selectTool(toolId, silent = false) {
    this.state.selectedToolId = toolId;
    const def = TOOLS.find((t) => t.id === toolId) || TOOLS[0];
    if (!silent) sound.playPop(500);

    document.querySelectorAll('.toolbox-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.toolId === toolId);
    });
    document.getElementById('tool-tip-banner').textContent = `${def.emoji} ${def.name}：${def.tip}`;
    document.getElementById('potion-bar').style.display = toolId === 'potion' ? 'flex' : 'none';
    if (toolId !== 'potion') {
      document.getElementById('aim-pill').style.display = 'none';
    }
    this.pointerDirty = true;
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
    if (this.state.selectedToolId !== 'potion') {
      this.selectTool('potion', true);
    }
    sound.playPop(560);
    this.renderPotionBar();
  }

  async spawnOrder(forceTypeId = null, isVip = false) {
    if (this.currentItem) {
      this.workbenchGroup.remove(this.currentItem.group);
      this.currentItem.dispose();
    }

    const pool = this.state.unlockedItems;
    const typeId = forceTypeId || pool[Math.floor(Math.random() * pool.length)];
    this.currentItemDef = ITEM_TYPES.find((i) => i.id === typeId) || ITEM_TYPES[0];
    const modelKey = this.currentItemDef.modelKey || this.currentItemDef.shapeType;
    const gltfScene = await loadEmbeddedModel(modelKey);
    this.currentItem = new WashableItem(this.currentItemDef, isVip, gltfScene);
    this.workbenchGroup.add(this.currentItem.group);

    this.state.isVipOrder = isVip;
    this.state.orderBonusEarned = 0;
    this.state.orderFinished = false;
    this.state.perfectNotified = false;

    // 初始化单件安全洗护倒计时
    this.state.orderTimeLimit = this.currentItemDef.timeLimit || 60;
    this.state.orderTimeLeft = this.state.orderTimeLimit;
    this.state.overtimeWearAccum = 0;
    this.state.warnedLowTime = false;
    this.state.warnedOvertime = false;
    this.activeDragHazard = null;
    this.midCallTriggered = false;
    this.hideMidCallBanner();
    // 新订单清空上一单的失物托盘
    while (this.trayItemsGroup.children.length > 0) {
      this.trayItemsGroup.remove(this.trayItemsGroup.children[0]);
    }
    this.updateTimerUI();
    this.updateHUD();

    const shape = this.currentItemDef.shapeType;
    this.targetSpherical = {
      theta: shape === 'sneaker' ? 0.65 : 0,
      phi: shape === 'sneaker' ? 1.0 : 0.76,
      radius: shape === 'carpet' ? 6.4 : shape === 'coat' || shape === 'shirt' ? 5.9 : 5.4,
    };

    const badge = document.getElementById('order-badge');
    badge.textContent = isVip ? '👑 VIP (3倍)' : '常规单';
    badge.className = isVip ? 'order-badge vip' : 'order-badge';

    const tierDef = QUALITY_TIERS[this.currentItemDef.tier] || QUALITY_TIERS.common;
    const tierEl = document.getElementById('tier-badge');
    tierEl.textContent = tierDef.label;
    tierEl.style.color = tierDef.color;
    tierEl.style.backgroundColor = tierDef.bg;

    document.getElementById('order-title').textContent = `${this.currentItemDef.emoji} ${this.currentItemDef.name}`;
    const fabricEl = document.getElementById('fabric-badge');
    fabricEl.textContent = `${this.currentItemDef.fabricTag} · 毁损赔款 ¥${this.currentItemDef.penalty}`;
    fabricEl.className = this.currentItemDef.delicate ? 'fabric-badge' : 'fabric-badge tough';
    document.getElementById('order-desc').textContent = this.currentItemDef.customerNote;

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
    this.updateQualityUI();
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

  /**
   * 将平滑鼠标速度映射为手洗力度档位与数值倍率
   */
  getWashForceProfile() {
    const spd = this.smoothSpeed;
    const intensity = Math.min(1, spd / 1350);
    if (spd < 380) {
      return { level: 'gentle', label: '🟢 轻柔', mult: 0.85, intensity };
    }
    if (spd < 1050) {
      return { level: 'standard', label: '🔵 适中', mult: 1.18, intensity };
    }
    return { level: 'hard', label: '🔴 猛搓！', mult: 1.78, intensity };
  }

  updateForceMeterUI() {
    const profile = this.getWashForceProfile();
    const pct = Math.max(8, Math.round(profile.intensity * 100));
    document.getElementById('force-label').textContent = `✋ 手劲：${profile.label}`;
    const fill = document.getElementById('force-fill');
    fill.style.width = `${pct}%`;
    fill.className =
      profile.level === 'hard'
        ? 'force-fill hard'
        : profile.level === 'standard'
        ? 'force-fill mid'
        : 'force-fill';
  }

  spawnParticles(pos, colorHex, count = 3, speedMult = 1.0) {
    if (this.particles.length > 56) return;
    const mat = this.getParticleMaterial(colorHex);
    for (let i = 0; i < count; i++) {
      const p = new THREE.Mesh(this.particleGeo, mat);
      p.position.copy(pos);
      p.position.y += 0.06;
      p.userData = {
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.1 * speedMult,
          (1.0 + Math.random() * 1.6) * speedMult,
          (Math.random() - 0.5) * 2.1 * speedMult
        ),
        life: 0.36 + Math.random() * 0.2,
      };
      this.scene.add(p);
      this.particles.push(p);
    }
  }

  updateBrushCursorAndAim() {
    const aimPill = document.getElementById('aim-pill');
    const toolId = this.state.selectedToolId;
    if (this.state.orderFinished || !this.currentItem) {
      this.brushCursor.visible = false;
      aimPill.style.display = 'none';
      return;
    }

    // 检视手套悬停在残留物上时，提示专属手势（翻盲盒 / 拖拽拔出 / 来回刮除）
    if (toolId === 'glove') {
      this.brushCursor.visible = false;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hHits = this.raycaster.intersectObjects(this.currentItem.hazards, true);
      const hHit = hHits.find((h) => h.object.userData.isHazard);
      if (hHit) {
        const rd = hHit.object.userData.residueDef;
        aimPill.style.display = 'block';
        if (rd.interaction === 'blindbox') {
          aimPill.textContent = '❓ 鼓鼓的神秘暗袋 · 点击翻开盲盒！';
          aimPill.style.color = '#fde047';
        } else if (rd.interaction === 'drag') {
          aimPill.textContent = `✋ ${rd.label}`;
          aimPill.style.color = '#7dd3fc';
        } else {
          const pct = Math.round((hHit.object.userData.hazardGroup.userData.scrubProgress || 0) * 100);
          aimPill.textContent = `🧽 ${rd.label} (${pct}%)`;
          aimPill.style.color = '#fca5a5';
        }
      } else {
        aimPill.style.display = 'none';
      }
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

    if (toolId === 'potion') {
      const potion = POTIONS.find((p) => p.id === this.state.selectedPotionId);
      this.brushCursor.material.color.set(potion.color);
      const stain = this.currentItem.getStainAtUV(washHit.uv.x, washHit.uv.y);
      if (stain && stain.rinsed < 1) {
        const stDef = STAIN_TYPES[stain.typeId];
        const isMatch = potion.targetStain === stain.typeId;
        aimPill.style.display = 'block';
        aimPill.textContent =
          stain.treated >= 0.85
            ? `💧 ${stDef.emoji} ${stDef.name} 已分解，可拿【🚿 水枪】冲净`
            : isMatch
            ? `✅ 瞄准：${stDef.emoji} ${stDef.name}（药水匹配！）`
            : `⚠️ 瞄准：${stDef.emoji} ${stDef.name}（当前药水不匹配！）`;
        aimPill.style.color = stain.treated >= 0.85 ? '#7dd3fc' : isMatch ? '#86efac' : '#fca5a5';
      } else {
        aimPill.style.display = 'none';
      }
    } else {
      aimPill.style.display = 'none';
      const toolColors = { water: 0x0ea5e9, dryer: 0xf59e0b, iron: 0xfacc15 };
      this.brushCursor.material.color.setHex(toolColors[toolId] || 0x0ea5e9);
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
    const toolId = this.state.selectedToolId;

    // 1. 检视手套：支持 3 种差异化 3D 微交互（盲盒翻找 / 按住拖拽拔出 / 来回刮除剥离）
    if (toolId === 'glove') {
      // A. 正在拖拽拔出物体
      if (this.activeDragHazard) {
        const hitPt = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
          this.activeDragHazard.position.set(hitPt.x, this.activeDragHazard.userData.originPos.y + 0.14, hitPt.z);
          const pullDist = this.activeDragHazard.position.distanceTo(this.activeDragHazard.userData.originPos);
          if (pullDist >= 0.58) {
            const hGroup = this.activeDragHazard;
            const resDef = hGroup.userData.residueDef;
            const releasePos = hGroup.position.clone();
            this.activeDragHazard = null;
            this.completeResidueRemoval(hGroup, resDef, releasePos, true);
          }
        }
        return;
      }

      const hazardHits = this.raycaster.intersectObjects(this.currentItem.hazards, true);
      const hazardHit = hazardHits.find((h) => h.object.userData.isHazard);
      if (!hazardHit) return;

      const hGroup = hazardHit.object.userData.hazardGroup;
      const resDef = hazardHit.object.userData.residueDef;

      if (resDef.interaction === 'blindbox') {
        if (!isClick) return;
        this.completeResidueRemoval(hGroup, resDef, hazardHit.point, false);
      } else if (resDef.interaction === 'drag') {
        if (isClick) {
          this.activeDragHazard = hGroup;
          sound.playPop(460);
          this.showToast(
            resDef.inkRisk
              ? '🖊️ 按住慢慢往外拖出漏墨签字笔（拉太猛会甩出墨水哦！）'
              : '✋ 按住往外拖动即可拔出！'
          );
        }
      } else if (resDef.interaction === 'scrub') {
        // 来回刮除剥离：随刮擦进度模型缩小并喷出碎屑粒子
        hGroup.userData.scrubProgress = Math.min(1, (hGroup.userData.scrubProgress || 0) + 0.11);
        const p = hGroup.userData.scrubProgress;
        if (hGroup.userData.model3D) {
          hGroup.userData.model3D.scale.setScalar(Math.max(0.3, 1.22 * (1 - p * 0.65)));
        }
        sound.playNoiseBurst('foam', 0.65);
        this.spawnParticles(hazardHit.point, 0xfb923c, 2, 1.0);
        if (p >= 1) {
          this.completeResidueRemoval(hGroup, resDef, hazardHit.point, false);
        }
      }
      return;
    }

    const hits = this.raycaster.intersectObjects(this.currentItem.group.children, true);
    const washHit = hits.find((h) => h.object.userData.washable && h.uv);
    if (!washHit) return;

    const brushRadius = 42 + this.state.toolLevels.brush_size * 10 + this.getBuffBrushBoost();
    const force = this.getWashForceProfile();
    const particleCount = force.level === 'hard' ? 5 : force.level === 'standard' ? 3 : 2;
    const particleSpeed = 0.75 + force.intensity * 0.9;

    // 娇贵面料 + 高速狂搓（使用药剂或水枪）会真实搓伤面料
    if (
      force.level === 'hard' &&
      this.currentItemDef.delicate &&
      (toolId === 'potion' || toolId === 'water')
    ) {
      const damaged = this.currentItem.applyRoughWashDamage(washHit.uv.x, washHit.uv.y, 4);
      if (damaged) {
        this.updateIntegrityUI(this.currentItem.integrity);
        this.triggerDamageFlash();
        sound.playErrorBuzz();
        const now = performance.now();
        if (now - this.lastRoughToastTime > 1400) {
          this.lastRoughToastTime = now;
          this.showToast(`⚠️ 用力过猛！${this.currentItemDef.name}是娇贵面料，请放慢鼠标手速轻搓！`);
        }
        if (this.currentItem.integrity <= 0) {
          this.failOrderRuined('rough');
          return;
        }
      }
    }

    // 2. 去污药剂：随时涂抹/补涂任意污渍
    if (toolId === 'potion') {
      const res = this.currentItem.applyPotionAtUV(
        washHit.uv.x,
        washHit.uv.y,
        this.state.selectedPotionId,
        brushRadius,
        force.mult
      );

      if (res.status === 'match') {
        const potion = POTIONS.find((p) => p.id === this.state.selectedPotionId);
        sound.playNoiseBurst('foam', force.intensity);
        this.spawnParticles(washHit.point, new THREE.Color(potion.color).getHex(), particleCount, particleSpeed);
        this.updateQualityUI();
      } else if (res.status === 'wrong') {
        sound.playErrorBuzz();
        this.triggerDamageFlash();
        this.spawnParticles(washHit.point, 0xef4444, 5, 1.2);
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
        sound.playNoiseBurst('foam', force.intensity);
        this.spawnParticles(washHit.point, 0xffffff, 1, particleSpeed);
      }
      return;
    }

    // 3. 高压水枪 / 恒温吹风 / 蒸汽精修：随时自由操作与回退补洗（晴天烘干加成 + 鼠标手劲倍率）
    const weatherDryBonus = toolId === 'dryer' ? (this.state.currentWeather.dryBonus || 0) : 0;
    const res = this.currentItem.applyFreeToolAtUV(
      washHit.uv.x,
      washHit.uv.y,
      toolId,
      brushRadius + weatherDryBonus,
      force.mult
    );
    const noiseType = toolId === 'water' ? 'water' : toolId === 'dryer' ? 'dry' : 'polish';
    const pColor = toolId === 'water' ? 0x38bdf8 : toolId === 'dryer' ? 0xfde047 : 0xfbbf24;
    sound.playNoiseBurst(noiseType, force.intensity);
    this.spawnParticles(washHit.point, pColor, particleCount, particleSpeed);

    if (res.blockedByUntreated && res.stain) {
      const now = performance.now();
      if (now - this.lastUntreatedToastTime > 1600) {
        this.lastUntreatedToastTime = now;
        const stDef = STAIN_TYPES[res.stain.typeId];
        this.showToast(`💡 这块【${stDef.emoji}${stDef.name}】太顽固了，先拿【🧪 去污药剂】分解再冲！`);
      }
    }

    // 泥下寻宝彩蛋：高压水枪冲净暗藏金币的污渍，3D 金币弹飞进失物托盘！
    if (res.treasureFoundPos) {
      sound.playCash();
      this.launchItemToTray('gold_coin', res.treasureFoundPos);
      this.state.orderBonusEarned += 30;
      this.state.reputation += 8;
      this.updateHUD();
      this.showToast('🪙 泥下寻宝！冲出一枚闪亮复古金币，已飞入失物托盘 (+¥30)！');
    }

    this.updateQualityUI();
  }

  /**
   * 完成单个残留物清理后的演出与奖励结算
   */
  completeResidueRemoval(hGroup, resDef, worldPos, wasDragged) {
    const ok = this.currentItem.removeHazard(hGroup);
    if (!ok) return;

    sound.playPop(680);
    this.spawnParticles(worldPos, 0xfbbf24, 6, 1.2);

    // 漏墨签字笔如果拔太猛（手速过高），甩出一滴墨渍
    if (wasDragged && resDef.inkRisk && this.smoothSpeed > 980) {
      this.currentItem.addInkSplashAt(0.45 + Math.random() * 0.15, 0.45 + Math.random() * 0.15);
      sound.playErrorBuzz();
      this.showToast('💦 哎呀！拔漏墨签字笔太猛了，甩出一小滴蓝墨水！');
    } else if (resDef.event) {
      if (resDef.keepInTray) this.launchItemToTray(resDef.modelId, worldPos);
      this.openEventModal(resDef.event);
    } else {
      if (resDef.keepInTray) this.launchItemToTray(resDef.modelId, worldPos);
      if (resDef.instantMoney) this.state.money += resDef.instantMoney;
      if (resDef.instantRep) this.state.reputation += resDef.instantRep;
      this.updateHUD();
      this.showToast(resDef.instantToast || `🧤 已清理：${resDef.label}`);
    }
    this.updateQualityUI();
  }

  /**
   * 弹出洗护中途非阻塞顶部来电横幅
   */
  showMidWashCall() {
    const call = MID_WASH_CALLS[Math.floor(Math.random() * MID_WASH_CALLS.length)];
    this.activeMidCall = call;
    sound.playStepDone();
    document.getElementById('call-emoji').textContent = call.emoji;
    document.getElementById('call-title').textContent = call.title;
    document.getElementById('call-desc').textContent = call.desc;
    document.getElementById('btn-call-accept').textContent = call.acceptLabel;
    document.getElementById('btn-call-decline').textContent = call.declineLabel;
    document.getElementById('call-banner').style.display = 'flex';

    clearTimeout(this.midCallTimeout);
    this.midCallTimeout = setTimeout(() => this.hideMidCallBanner(), 14000);
  }

  hideMidCallBanner() {
    this.activeMidCall = null;
    clearTimeout(this.midCallTimeout);
    const el = document.getElementById('call-banner');
    if (el) el.style.display = 'none';
  }

  /**
   * 实时刷新顶部 5 项质检指示灯、交付按钮与左上角动态建议
   */
  updateQualityUI() {
    if (!this.currentItem) return;
    const q = this.currentItem.getQualityReport();

    const setPill = (id, valId, text, isDone, extraClass = '') => {
      const pill = document.getElementById(id);
      document.getElementById(valId).textContent = text;
      pill.className = `q-pill ${isDone ? 'done' : extraClass}`;
    };

    setPill('q-hazards', 'q-hazards-val', `${q.hazardsDone}/${q.hazardsTotal}`, q.hazardsOk);
    setPill('q-treated', 'q-treated-val', `${q.treatedPct}%`, q.treatedPct >= 100);
    setPill('q-clean', 'q-clean-val', `${q.cleanPct}%`, q.cleanPct >= 100);
    setPill('q-dry', 'q-dry-val', `${q.dryPct}%`, q.dryPct >= 100, q.dryPct < 100 ? 'wet-warn' : '');
    setPill('q-polish', 'q-polish-val', `${q.polishPct}%`, q.polishPct >= 100);

    const overall = Math.round(
      ((q.hazardsOk ? 100 : (q.hazardsDone / Math.max(1, q.hazardsTotal)) * 100) +
        q.treatedPct +
        q.cleanPct +
        q.dryPct +
        q.polishPct) /
        5
    );
    document.getElementById('overall-progress-pct').textContent = `${overall}%`;
    document.getElementById('overall-progress-fill').style.width = `${overall}%`;

    const deliverBtn = document.getElementById('btn-deliver');
    deliverBtn.disabled = !q.canDeliver;
    deliverBtn.classList.toggle('perfect', q.isAllPerfect);
    deliverBtn.textContent = q.isAllPerfect ? '📦 完美交付 ✨' : '📦 打包交付';

    if (q.isAllPerfect && !this.state.perfectNotified) {
      this.state.perfectNotified = true;
      sound.playStepDone();
      this.showToast('✨ 5 项质检全部完美达标！点击顶部【📦 完美交付】收钱吧！');
    }

    // 左上角柔性指南（仅作建议，绝不限制顺序）
    const questEl = document.getElementById('quest-text');
    if (q.isAllPerfect) {
      questEl.textContent = '✨ 完美达标！点击顶部【📦 完美交付】收钱，或继续精修细节。';
    } else {
      questEl.textContent =
        '自由工具箱模式：可随时按 Q/W/E/R/T 或点底部切换工具，边拆残留边涂药水冲刷，洗不净随时回去补洗！';
    }
  }

  failOrderRuined(reason = 'chemical') {
    this.state.orderFinished = true;
    this.brushCursor.visible = false;
    this.state.dayOrderDone++;
    this.state.dayRuined++;
    const penalty = this.currentItemDef.penalty;
    this.state.money = Math.max(0, this.state.money - penalty);
    this.state.reputation = Math.max(0, this.state.reputation - 5);

    this.updateHUD();
    this.renderPanel();

    const gradeEl = document.getElementById('res-grade');
    gradeEl.textContent = '毁';
    gradeEl.className = 'result-grade fail';
    document.getElementById('res-title').textContent =
      reason === 'overtime'
        ? `${this.currentItemDef.name} 因洗护超时已磨损报废！`
        : reason === 'rough'
        ? `${this.currentItemDef.name} 因用力过猛被搓坏了！`
        : `${this.currentItemDef.name} 已被化学损毁！`;
    document.getElementById('res-subtitle').textContent =
      reason === 'overtime'
        ? '浸泡与搓洗时间过长导致面料严重起球/开胶变形，需赔偿顾客损失。'
        : reason === 'rough'
        ? '娇贵面料经不起高速狂搓，已严重起球抽丝，需赔偿顾客损失。'
        : '多次使用错误去污剂导致面料严重腐蚀褪色，需赔偿顾客损失。';
    document.getElementById('res-base').textContent = '¥0';
    document.getElementById('res-tip').textContent = '¥0';
    document.getElementById('res-bonus-row').style.display = 'none';
    const totalRow = document.getElementById('res-total-row');
    totalRow.className = 'res-row total fail';
    document.getElementById('res-total').textContent = `-¥${penalty} (赔款)`;
    document.getElementById('btn-next-order').textContent =
      this.state.dayOrderDone >= this.state.dayOrderQuota ? '🌙 结束今日营业查看日报' : '接取下一单 ✨';
    document.getElementById('result-modal').style.display = 'flex';
  }

  /**
   * 玩家主动点击「打包交付」，按当前真实质检完成度与完好度结算
   */
  deliverCurrentOrder() {
    if (!this.currentItem || this.state.orderFinished) return;
    const q = this.currentItem.getQualityReport();
    if (!q.canDeliver) return;

    this.state.orderFinished = true;
    this.brushCursor.visible = false;
    this.state.completedOrders++;
    this.state.dayOrderDone++;
    this.state.catalogStats[this.currentItemDef.id] =
      (this.state.catalogStats[this.currentItemDef.id] || 0) + 1;

    const integrity = this.currentItem.integrity;
    const qualityScore = Math.round(
      integrity * 0.35 + q.cleanPct * 0.35 + q.dryPct * 0.2 + q.polishPct * 0.1
    );
    const grade =
      q.isAllPerfect && integrity >= 90
        ? 'S'
        : qualityScore >= 82
        ? 'A'
        : 'B';
    if (grade === 'S') this.state.daySCount++;

    // 安全期内利落洗完（剩余 >= 35%）额外拿 +15% 极速手艺小费
    const isFastFinish = this.state.orderTimeLeft / this.state.orderTimeLimit >= 0.35;
    const tipRate = (grade === 'S' ? 0.38 : grade === 'A' ? 0.18 : 0.05) + (isFastFinish ? 0.15 : 0);

    const soapMult = 1 + this.state.toolLevels.premium_soap * 0.3;
    const weatherMult = this.state.currentWeather.rewardMult || 1.0;
    const buffStats = this.consumeOrderBuffs(grade);

    const base = Math.round(
      (this.state.isVipOrder ? this.currentItemDef.vipReward : this.currentItemDef.baseReward) *
        soapMult *
        weatherMult *
        buffStats.rewardMult *
        Math.max(0.65, qualityScore / 100)
    );
    const tip = Math.round(base * tipRate * buffStats.tipMult);
    const bonus = this.state.orderBonusEarned + buffStats.extraMoney;
    const total = base + tip + bonus;

    this.state.money += total;
    this.state.dayGross += total;
    this.state.reputation += (grade === 'S' ? 8 : grade === 'A' ? 4 : 2) + buffStats.extraRep;

    sound.playCash();
    this.updateHUD();
    this.renderBuffBar();
    this.renderPanel();

    const gradeEl = document.getElementById('res-grade');
    gradeEl.textContent = grade;
    gradeEl.className = 'result-grade';
    document.getElementById('res-title').textContent = `${this.currentItemDef.name} · 已打包交付！`;
    document.getElementById('res-subtitle').textContent =
      buffStats.extraNote ||
      `净度 ${q.cleanPct}% · 干燥 ${q.dryPct}% · 完好度 ${integrity}%${isFastFinish ? ' · ⚡极速手艺 +15%小费！' : ''}`;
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
    document.getElementById('btn-next-order').textContent =
      this.state.dayOrderDone >= this.state.dayOrderQuota ? '🌙 结束今日营业查看日报' : '接取下一单 ✨';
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

  updateHUD() {
    document.getElementById('money-display').textContent = `¥${Math.floor(this.state.money).toLocaleString()}`;
    document.getElementById('rep-display').textContent = this.state.reputation;
    document.getElementById('orders-display').textContent = `${this.state.completedOrders} 件`;

    const currentIdx = Math.min(this.state.dayOrderQuota, this.state.dayOrderDone + (this.state.orderFinished ? 0 : 1));
    document.getElementById('day-display').textContent = `第 ${this.state.day} 天 · ${currentIdx}/${this.state.dayOrderQuota} 件`;
    document.getElementById('weather-icon').textContent = this.state.currentWeather.emoji;
    document.getElementById('weather-display').textContent = this.state.currentWeather.name;
  }

  updateTimerUI() {
    const left = Math.max(0, this.state.orderTimeLeft);
    const ratio = Math.max(0, Math.min(1, left / Math.max(1, this.state.orderTimeLimit)));
    const labelEl = document.getElementById('timer-label');
    const dispEl = document.getElementById('timer-display');
    const fillEl = document.getElementById('timer-fill');

    if (left <= 0) {
      labelEl.textContent = '⚠️ 过度洗护磨损中！';
      dispEl.textContent = '已超时';
      fillEl.style.width = '100%';
      fillEl.className = 'progress-fill timer-fill overtime';
    } else if (left <= 15) {
      labelEl.textContent = '⏱️ 即将超时（请尽快交付）';
      dispEl.textContent = `${Math.ceil(left)}s`;
      fillEl.style.width = `${ratio * 100}%`;
      fillEl.className = 'progress-fill timer-fill warn';
    } else {
      labelEl.textContent = '⏱️ 安全洗护时长';
      dispEl.textContent = `${Math.ceil(left)}s`;
      fillEl.style.width = `${ratio * 100}%`;
      fillEl.className = 'progress-fill timer-fill';
    }
  }

  isAnyModalOpen() {
    const ids = ['result-modal', 'event-modal', 'catalog-modal', 'settings-modal', 'day-summary-modal'];
    return ids.some((id) => {
      const el = document.getElementById(id);
      return el && el.style.display !== 'none';
    });
  }

  /**
   * 弹出每日打烊营业日报并扣除少量水电费
   */
  openDaySummary() {
    const upkeep = 15 + (this.state.day - 1) * 5;
    this.state.money = Math.max(0, this.state.money - upkeep);
    const net = this.state.dayGross - upkeep;
    this.updateHUD();
    this.renderPanel();

    document.getElementById('day-sum-title').textContent = `第 ${this.state.day} 天 · 打烊营业日报`;
    document.getElementById('day-sum-orders').textContent = `${this.state.dayOrderQuota} 件（S 级 ${this.state.daySCount} 件${this.state.dayRuined > 0 ? `，损毁 ${this.state.dayRuined} 件` : ''}）`;
    document.getElementById('day-sum-gross').textContent = `+¥${this.state.dayGross}`;
    document.getElementById('day-sum-cost').textContent = `-¥${upkeep}`;
    document.getElementById('day-sum-net').textContent = `${net >= 0 ? '+' : ''}¥${net}`;

    const nw = this.state.nextWeather;
    document.getElementById('day-next-weather').textContent = `${nw.emoji} ${nw.name} · ${nw.desc}`;
    document.getElementById('btn-start-next-day').textContent = `☀️ 开启第 ${this.state.day + 1} 天营业`;
    document.getElementById('day-summary-modal').style.display = 'flex';
    sound.playStepDone();
  }

  startNextDay() {
    document.getElementById('day-summary-modal').style.display = 'none';
    this.state.day += 1;
    this.state.dayOrderDone = 0;
    this.state.dayOrderQuota = Math.min(5, 3 + Math.floor(this.state.day / 2));
    this.state.dayGross = 0;
    this.state.daySCount = 0;
    this.state.dayRuined = 0;
    this.state.currentWeather = this.state.nextWeather;
    this.state.nextWeather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];

    this.showToast(`☀️ 第 ${this.state.day} 天开业！今日共 ${this.state.dayOrderQuota} 件待洗（${this.state.currentWeather.emoji}${this.state.currentWeather.name}）`);
    this.spawnOrder(null, false);
  }

  renderPanel() {
    const container = document.getElementById('panel-content');
    container.innerHTML = '';

    const sec1 = document.createElement('div');
    sec1.className = 'panel-section-title';
    sec1.textContent = `🧺 ${ITEM_CATEGORIES.length} 大洗护分类（共 ${ITEM_TYPES.length} 款材质/品质）`;
    container.appendChild(sec1);

    // 8 大分类快捷切换网格
    const catGrid = document.createElement('div');
    catGrid.className = 'cat-filter-grid';
    ITEM_CATEGORIES.forEach((cat) => {
      const btn = document.createElement('button');
      btn.className = `cat-filter-btn ${this.state.selectedCategory === cat.id ? 'active' : ''}`;
      btn.dataset.action = 'select-cat';
      btn.dataset.id = cat.id;
      btn.innerHTML = `<span>${cat.emoji}</span><span>${cat.name.slice(0, 2)}</span>`;
      catGrid.appendChild(btn);
    });
    container.appendChild(catGrid);

    // 当前分类下的 3~4 种品质/材质衣物
    const catItems = ITEM_TYPES.filter((i) => i.category === this.state.selectedCategory);
    catItems.forEach((item) => {
      const tier = QUALITY_TIERS[item.tier] || QUALITY_TIERS.common;
      const card = document.createElement('div');
      card.className = 'shop-item-card';
      card.style.borderLeft = `4px solid ${tier.color}`;
      card.innerHTML = `
        <div class="shop-item-top">
          <span class="shop-item-name">${item.emoji} ${item.name}</span>
          <span class="tier-badge" style="color:${tier.color};background:${tier.bg}">${tier.label}</span>
        </div>
        <div class="shop-item-desc">${item.fabricTag} · 毁损赔款 ¥${item.penalty}</div>
        <div class="shop-item-bottom">
          <span class="shop-item-yield">单价 ¥${item.baseReward} (VIP ¥${item.vipReward})</span>
          <button class="buy-btn owned" data-action="practice" data-id="${item.id}">洗这件</button>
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

    if (action === 'select-cat') {
      this.state.selectedCategory = id;
      sound.playPop(460);
      this.renderPanel();
      return;
    }

    if (action === 'practice') {
      const def = ITEM_TYPES.find((i) => i.id === id);
      this.spawnOrder(id, false);
      this.showToast(`🧺 已切换待洗物品：${def.name}（${QUALITY_TIERS[def.tier].label}）`);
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
      const tier = QUALITY_TIERS[item.tier] || QUALITY_TIERS.common;
      const div = document.createElement('div');
      div.className = 'catalog-item unlocked';
      div.style.borderLeft = `4px solid ${tier.color}`;
      div.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <h4 style="margin:0;">${item.emoji} ${item.name}</h4>
          <span class="tier-badge" style="color:${tier.color};background:${tier.bg}">${tier.label}</span>
        </div>
        <p>${item.catalogLore}</p>
        <div class="catalog-meta">${item.fabricTag} · 单价 ¥${item.baseReward} · 已洗 ${count} 件</div>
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

  getBuffBrushBoost() {
    return this.state.activeBuffs.reduce((sum, b) => sum + (b.brushBoost || 0), 0);
  }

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
    if (existing) existing.charges += buffDef.charges;
    else this.state.activeBuffs.push({ ...buffDef });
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
      const now = performance.now();
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      const dtSec = Math.max(0.008, (now - this.lastMoveTime) / 1000);
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.lastMoveTime = now;

      if (this.isRightDown) {
        this.targetSpherical.theta -= dx * 0.008;
        this.targetSpherical.phi = Math.max(
          0.32,
          Math.min(1.42, this.targetSpherical.phi - dy * 0.007)
        );
      } else {
        if (this.isLeftDown) {
          const instSpeed = Math.min(2200, Math.hypot(dx, dy) / dtSec);
          this.smoothSpeed = this.smoothSpeed * 0.72 + instSpeed * 0.28;
        }
        this.pointerDirty = true;
      }
    });

    window.addEventListener('pointerup', () => {
      this.isLeftDown = false;
      this.isRightDown = false;
      // 若拖拽未拉够距离松手，物体弹性归位
      if (this.activeDragHazard) {
        this.activeDragHazard.position.copy(this.activeDragHazard.userData.originPos);
        this.activeDragHazard = null;
      }
    });

    // 键盘快捷键：Q/W/E/R/T 自由切工具，1~4 快捷切药水
    window.addEventListener('keydown', (e) => {
      const k = e.key.toUpperCase();
      const toolMatch = TOOLS.find((t) => t.key === k);
      if (toolMatch) {
        this.selectTool(toolMatch.id);
        return;
      }
      const potionMatch = POTIONS.find((p) => p.key === e.key);
      if (potionMatch) {
        this.selectPotion(potionMatch.id);
      }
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

    // 点击顶部质检项快捷切到对应工具
    document.querySelectorAll('.q-pill[data-tool]').forEach((el) => {
      el.addEventListener('click', () => this.selectTool(el.dataset.tool));
    });
    document.getElementById('btn-deliver').addEventListener('click', () => this.deliverCurrentOrder());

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
      if (this.state.dayOrderDone >= this.state.dayOrderQuota) {
        this.openDaySummary();
        return;
      }
      // 当天压轴最后一件（第 2 天起）50% 概率刷出高价 VIP 单
      const isLastOfDay = this.state.dayOrderDone === this.state.dayOrderQuota - 1;
      const autoVip = this.state.day >= 2 && isLastOfDay && Math.random() < 0.5;
      this.spawnOrder(null, autoVip);
      if (autoVip) {
        this.showToast('👑 今日压轴大单：VIP 特护单来袭（3倍报酬）！');
      } else if (this.state.completedOrders === 1 || Math.random() < 0.55) {
        setTimeout(() => this.triggerRandomEvent(), 320);
      }
    });
    document.getElementById('btn-start-next-day').addEventListener('click', () => {
      this.startNextDay();
    });
    document.getElementById('btn-trigger-event').addEventListener('click', () => {
      this.triggerRandomEvent();
    });

    // 中途来电横幅按钮
    document.getElementById('btn-call-accept').addEventListener('click', () => {
      if (!this.activeMidCall) return;
      const eff = this.activeMidCall.acceptEffect || {};
      if (eff.bonusMoney) this.state.orderBonusEarned += eff.bonusMoney;
      if (eff.instantMoney) this.state.money += eff.instantMoney;
      if (eff.rep) this.state.reputation += eff.rep;
      if (eff.buff) this.addBuff(eff.buff);
      sound.playCash();
      this.showToast(eff.toast || '✅ 已回应顾客来电！');
      this.updateHUD();
      this.renderPanel();
      this.hideMidCallBanner();
    });
    document.getElementById('btn-call-decline').addEventListener('click', () => {
      sound.playPop(420);
      this.hideMidCallBanner();
    });

    // 支持按钮选择或直接拖入本地 / AI 生成的 .glb 模型即时上台试洗
    const glbInput = document.getElementById('input-glb-file');
    document.getElementById('btn-import-glb').addEventListener('click', () => glbInput.click());
    glbInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) this.loadCustomGLBFile(file);
      glbInput.value = '';
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file && file.name.toLowerCase().endsWith('.glb')) {
        this.loadCustomGLBFile(file);
      }
    });
    document.getElementById('btn-catalog').addEventListener('click', () => this.openCatalog());
    document.getElementById('btn-close-catalog').addEventListener('click', () => {
      document.getElementById('catalog-modal').style.display = 'none';
    });

    // 设置弹窗（音效开关 & EmailJS 报错上报）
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

  /**
   * 路线 2：加载玩家本地导入或 AI 3D 工具生成的自定义 .glb 文件并立刻上台试洗
   */
  async loadCustomGLBFile(file) {
    try {
      const buf = await file.arrayBuffer();
      const gltfScene = await parseCustomGLBBuffer(buf);
      if (this.currentItem) {
        this.workbenchGroup.remove(this.currentItem.group);
        this.currentItem.dispose();
      }
      const cleanName = file.name.replace(/\.glb$/i, '');
      this.currentItemDef = {
        id: 'custom_glb',
        category: 'accessory',
        shapeType: 'accessory',
        tier: 'luxury',
        name: `自定义模型 · ${cleanName}`,
        emoji: '✨',
        baseReward: 260,
        vipReward: 780,
        penalty: 120,
        timeLimit: 75,
        delicate: false,
        fragility: 1.0,
        fabricTag: '🧪 自定义导入 GLB · 自由测试',
        palette: { bg: '#f8fafc', accent: '#0ea5e9', sub: '#38bdf8' },
        customerNote: `“已加载自定义 3D 模型（${file.name}），已自动采样外表面污渍与残留物！”`,
        catalogLore: '自定义导入的 3D 模型。',
      };
      this.currentItem = new WashableItem(this.currentItemDef, false, gltfScene);
      this.workbenchGroup.add(this.currentItem.group);

      this.state.isVipOrder = false;
      this.state.orderBonusEarned = 0;
      this.state.orderFinished = false;
      this.state.perfectNotified = false;
      this.state.orderTimeLimit = 75;
      this.state.orderTimeLeft = 75;
      this.updateTimerUI();
      this.updateIntegrityUI(100);
      this.updateQualityUI();

      document.getElementById('order-title').textContent = `✨ ${cleanName}`;
      document.getElementById('fabric-badge').textContent = this.currentItemDef.fabricTag;
      document.getElementById('order-desc').textContent = this.currentItemDef.customerNote;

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

      sound.playCash();
      this.showToast(`🎉 已成功导入 ${file.name} 上台试洗！`);
    } catch (err) {
      sound.playErrorBuzz();
      this.showToast(`❌ GLB 解析失败：${err.message || err}`);
    }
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
      // 忽略异常
    }
    sound.enabled = this.settings.soundEnabled;
  }

  saveSettings() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // 忽略异常
    }
  }

  updatePointerNDC(e) {
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const now = performance.now();
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;
    const elapsed = (now - this.startTime) / 1000;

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

    // 手劲速度自然衰减并刷新实时手劲仪表条
    if (!this.isLeftDown || now - this.lastMoveTime > 90) {
      this.smoothSpeed *= Math.pow(0.06, dt);
      if (this.smoothSpeed < 5) this.smoothSpeed = 0;
    }
    this.updateForceMeterUI();

    if (this.currentItem) {
      // 单件安全洗护倒计时（弹窗打开时自动暂停，超时后每 2 秒触发过度洗护磨损 -6% 完好度）
      if (!this.state.orderFinished && !this.isAnyModalOpen()) {
        this.state.orderTimeLeft = Math.max(0, this.state.orderTimeLeft - dt);

        // 洗护进行到约 14 秒时，65% 概率滑出非阻塞顶部来电/推门突发事件
        const elapsedOrder = this.state.orderTimeLimit - this.state.orderTimeLeft;
        if (!this.midCallTriggered && elapsedOrder >= 14) {
          this.midCallTriggered = true;
          if (Math.random() < 0.65) {
            this.showMidWashCall();
          }
        }

        if (this.state.orderTimeLeft <= 15 && !this.state.warnedLowTime) {
          this.state.warnedLowTime = true;
          this.showToast('⏱️ 洗护时间即将耗尽！洗太久会磨损面料，请抓紧收尾！');
        }
        if (this.state.orderTimeLeft <= 0) {
          if (!this.state.warnedOvertime) {
            this.state.warnedOvertime = true;
            this.showToast('⚠️ 已超出安全洗护时长！面料正在持续磨损，请立刻打包交付！');
          }
          this.state.overtimeWearAccum += dt;
          if (this.state.overtimeWearAccum >= 2.0) {
            this.state.overtimeWearAccum = 0;
            const wearDmg = Math.max(4, Math.round(6 * (this.currentItemDef.fragility || 1.0)));
            this.currentItem.integrity = Math.max(0, this.currentItem.integrity - wearDmg);
            this.updateIntegrityUI(this.currentItem.integrity);
            this.triggerDamageFlash();
            sound.playErrorBuzz();
            if (this.currentItem.integrity <= 0) {
              this.failOrderRuined('overtime');
            }
          }
        }
        this.updateTimerUI();
      }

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

    // 更新 3D 抛物线飞入右上角失物招领托盘的实物动画
    for (let i = this.flyingItems.length - 1; i >= 0; i--) {
      const f = this.flyingItems[i];
      f.t = Math.min(1, f.t + dt * 1.65);
      f.mesh.position.lerpVectors(f.start, f.end, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 1.35;
      f.mesh.rotation.y += dt * 7.5;
      if (f.t >= 1) {
        this.workbenchGroup.remove(f.mesh);
        f.mesh.position.copy(f.end);
        f.mesh.rotation.set(0, Math.random() * Math.PI, 0);
        f.mesh.scale.setScalar(1.0);
        this.trayItemsGroup.add(f.mesh);
        this.flyingItems.splice(i, 1);
      }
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
