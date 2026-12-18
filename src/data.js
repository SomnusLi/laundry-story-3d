/**
 * 洗衣物语 3D（纯手洗阶段）- 核心配置数据
 */

export const STEPS = [
  {
    id: 0,
    name: '检 · 预处理',
    toolEmoji: '🧤',
    toolName: '检视手套',
    toolTip: '点击物品上发光的红色隐患点（口袋杂物/鞋带/碎屑）',
    actionLabel: '清理隐患点',
  },
  {
    id: 1,
    name: '去 · 涂泡沫',
    toolEmoji: '🧴',
    toolName: '酵素去渍泡沫枪',
    toolTip: '左键按住拖动物品表面，均匀覆盖去渍白泡',
    actionLabel: '泡沫覆盖率',
  },
  {
    id: 2,
    name: '洗 · 冲刷去渍',
    toolEmoji: '🚿',
    toolName: '高压脉冲水枪 & 旋刷',
    toolTip: '左键按住刷洗表面，冲走污渍与泡沫露出崭新原色！',
    actionLabel: '清洁度',
  },
  {
    id: 3,
    name: '干 · 暖风烘干',
    toolEmoji: '💨',
    toolName: '恒温吹干机',
    toolTip: '左键扫过潮湿表面，将水分彻底烘干',
    actionLabel: '干燥度',
  },
  {
    id: 4,
    name: '整 · 精修交付',
    toolEmoji: '✨',
    toolName: '蒸汽熨烫 & 留香护膜',
    toolTip: '左键轻扫进行最后定型增香，准备交付收钱！',
    actionLabel: '精修完成度',
  },
];

/**
 * 可洗 3D 物品品类（从日常衣物到高价解压大件）
 */
export const ITEM_TYPES = [
  {
    id: 'tshirt',
    name: '纯棉印花 T 恤',
    emoji: '👕',
    unlockCost: 0,
    baseReward: 35,
    vipReward: 105,
    desc: '经典日常单，注意翻口袋掏出忘拿的纸巾和硬币。',
    customerNote: '“吃火锅溅了一身油，口袋里好像还有张纸巾忘了掏…”',
    hazardBonus: 12,
    catalogLore: '开店接到的第一种基础单，看似普通，但忘掏纸巾会毁掉一整锅衣服。',
  },
  {
    id: 'sneaker',
    name: '潮流限量运动鞋',
    emoji: '👟',
    unlockCost: 80,
    baseReward: 85,
    vipReward: 255,
    desc: '立体 3D 潮鞋！需先拆鞋带，刷净泥浆与氧化发黄鞋边。',
    customerNote: '“刚从泥浆音乐节回来，这双限量球鞋千万别洗开胶了！”',
    hazardBonus: 25,
    catalogLore: '潮鞋洗护客单价极高，360° 刷白鞋底的瞬间极其治愈。',
  },
  {
    id: 'quilt',
    name: '蓬松绗缝被套',
    emoji: '🛏️',
    unlockCost: 200,
    baseReward: 160,
    vipReward: 480,
    desc: '大件家纺，沾满宠物猫毛与咖啡渍，洗净后蓬松洁白。',
    customerNote: '“我家橘猫在被子上打翻了拿铁，麻烦帮我除毛去渍！”',
    hazardBonus: 35,
    catalogLore: '换季期的绝对主力订单，大面积刷洗和烘干非常有成就感。',
  },
  {
    id: 'carpet',
    name: '重污波斯地毯',
    emoji: '🧶',
    unlockCost: 380,
    baseReward: 320,
    vipReward: 960,
    desc: '终极解压神器！高压水枪冲走厚重泥垢，露出华丽地毯花纹。',
    customerNote: '“地下室翻出来的复古波斯地毯，看看还能不能救回来！”',
    hazardBonus: 60,
    catalogLore: '短视频爆款同款洗地毯体验，黑水冲净显露纹路的一刻令人上头。',
  },
];

/**
 * 纯手洗阶段：手工工具升级
 */
export const TOOL_UPGRADES = [
  {
    id: 'brush_size',
    name: '加宽旋刷与高压喷头',
    emoji: '🔫',
    desc: '大幅增大泡沫、冲刷、烘干的作用范围，手洗效率飙升！',
    baseCost: 50,
    costMult: 1.75,
    maxLevel: 5,
  },
  {
    id: 'premium_soap',
    name: '大师级酵素留香剂',
    emoji: '🧪',
    desc: '每级提升 30% 手洗订单报酬与完美手艺小费。',
    baseCost: 90,
    costMult: 1.8,
    maxLevel: 5,
  },
];
