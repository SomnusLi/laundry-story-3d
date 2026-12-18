/**
 * 洗衣物语 3D - 核心配置数据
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
 * 可洗物品品类（从日常衣物到高价解压大件）
 */
export const ITEM_TYPES = [
  {
    id: 'tshirt',
    name: '纯棉印花 T 恤',
    emoji: '👕',
    unlockCost: 0,
    baseReward: 35,
    vipReward: 120,
    desc: '经典日常单，注意翻口袋掏出忘拿的纸巾和硬币。',
    customerNote: '“吃火锅溅了一身油，口袋里好像还有张纸巾忘了掏…”',
    hazardLabel: '口袋纸巾 / 硬币',
    hazardBonus: 12,
    catalogLore: '开店接到的第一种基础单，看似普通，但忘掏纸巾会毁掉一整锅衣服。',
  },
  {
    id: 'sneaker',
    name: '潮流限量运动鞋',
    emoji: '👟',
    unlockCost: 90,
    baseReward: 85,
    vipReward: 280,
    desc: '立体 3D 潮鞋！需先拆鞋带，刷净泥浆与氧化发黄鞋边。',
    customerNote: '“刚从泥浆音乐节回来，这双限量球鞋千万别洗开胶了！”',
    hazardLabel: '脏鞋带 / 卡底石子',
    hazardBonus: 25,
    catalogLore: '潮鞋洗护客单价极高，360° 刷白鞋底的瞬间极其治愈。',
  },
  {
    id: 'quilt',
    name: '蓬松绗缝被套',
    emoji: '🛏️',
    unlockCost: 240,
    baseReward: 160,
    vipReward: 500,
    desc: '大件家纺，沾满宠物猫毛与咖啡渍，洗净后蓬松洁白。',
    customerNote: '“我家橘猫在被子上打翻了拿铁，麻烦帮我除毛去渍！”',
    hazardLabel: '宠物毛团 / 零食碎',
    hazardBonus: 35,
    catalogLore: '换季期的绝对主力订单，大面积刷洗和烘干非常有成就感。',
  },
  {
    id: 'carpet',
    name: '重污波斯地毯',
    emoji: '🧶',
    unlockCost: 480,
    baseReward: 320,
    vipReward: 960,
    desc: '终极解压神器！高压水枪冲走厚重泥垢，露出华丽地毯花纹。',
    customerNote: '“地下室翻出来的复古波斯地毯，看看还能不能救回来！”',
    hazardLabel: '陈年碎屑 / 泥块',
    hazardBonus: 60,
    catalogLore: '短视频爆款同款洗地毯体验，黑水冲净显露纹路的一刻令人上头。',
  },
];

/**
 * 阶段一：手工工具升级
 */
export const TOOL_UPGRADES = [
  {
    id: 'brush_size',
    name: '加宽旋刷与高压喷头',
    emoji: '🔫',
    desc: '大幅增大泡沫、冲刷、烘干的作用范围，手工洗护效率飙升！',
    baseCost: 60,
    costMult: 1.85,
    maxLevel: 5,
  },
  {
    id: 'premium_soap',
    name: '大师级酵素留香剂',
    emoji: '🧪',
    desc: '每级提升 30% 手工洗护订单报酬与 VIP 小费。',
    baseCost: 110,
    costMult: 1.9,
    maxLevel: 5,
  },
];

/**
 * 阶段二：门店自动化设备（实体生成在 3D 门店中）
 */
export const MACHINES = [
  {
    id: 'washer',
    name: '全自动滚筒洗衣机',
    emoji: '🫧',
    desc: '自动承接社区 T 恤与日常衣物订单，解放双手！',
    baseCost: 120,
    costMult: 1.5,
    incomePerSec: 8,
    maxCount: 4,
    color: 0xf8fafc,
    accent: 0x38bdf8,
  },
  {
    id: 'shoe_washer',
    name: '超声波洗鞋烘鞋机',
    emoji: '👟',
    desc: '360° 超声波自动洗鞋，蓝光杀菌恒温烘干。',
    baseCost: 320,
    costMult: 1.55,
    incomePerSec: 22,
    maxCount: 3,
    color: 0xe0f2fe,
    accent: 0x6366f1,
  },
  {
    id: 'quilt_washer',
    name: '工业大型家纺洗烘机',
    emoji: '🏭',
    desc: '重型滚筒专洗被套、窗帘与厚羽绒服，收益丰厚。',
    baseCost: 750,
    costMult: 1.6,
    incomePerSec: 55,
    maxCount: 3,
    color: 0xfef3c7,
    accent: 0xf59e0b,
  },
  {
    id: 'carpet_line',
    name: '全自动履带洗毯机',
    emoji: '⚙️',
    desc: '传送带自动进毯、高压冲刷、自动卷毯，印钞机级别！',
    baseCost: 1600,
    costMult: 1.65,
    incomePerSec: 135,
    maxCount: 2,
    color: 0xfce7f3,
    accent: 0xec4899,
  },
  {
    id: 'staff',
    name: '雇佣全能洗护店员',
    emoji: '🧑‍🔧',
    desc: '店员在 3D 门店中来回调度上下料，每名员工提升全店机器收益 +25%！',
    baseCost: 450,
    costMult: 1.8,
    incomePerSec: 0,
    boostPct: 0.25,
    maxCount: 4,
  },
];

/**
 * 阶段三：城市分店帝国（实体生成在 3D 城市沙盘中）
 */
export const BRANCHES = [
  {
    id: 'campus',
    name: '大学城 24H 自助快洗店',
    emoji: '🎓',
    desc: '海量学生平价快洗 + 抓娃娃机副业，稳定高周转现金流。',
    baseCost: 1500,
    upgradeMult: 1.75,
    incomePerSec: 120,
    maxLevel: 5,
    color: 0x38bdf8,
    pos: [-6.5, 0, -4.5],
  },
  {
    id: 'cbd',
    name: 'CBD 潮鞋与奢护旗舰馆',
    emoji: '🏢',
    desc: '坐落于金融中心，专接高价西装干洗、限量球鞋与包包护理。',
    baseCost: 3800,
    upgradeMult: 1.8,
    incomePerSec: 320,
    maxLevel: 5,
    color: 0x8b5cf6,
    pos: [6.5, 0, -4.5],
  },
  {
    id: 'community',
    name: '老社区家纺与被褥中心',
    emoji: '🏘️',
    desc: '承包整片住宅区的换季被套、窗帘、毛毯大件洗护。',
    baseCost: 7200,
    upgradeMult: 1.85,
    incomePerSec: 680,
    maxLevel: 5,
    color: 0xf59e0b,
    pos: [-6.5, 0, 5.2],
  },
  {
    id: 'factory',
    name: '郊区中央地毯与酒店工厂',
    emoji: '🚛',
    desc: '签约五星级酒店布草与商业地毯大单，解锁全城 3D 物流货车配送！',
    baseCost: 15000,
    upgradeMult: 1.9,
    incomePerSec: 1650,
    maxLevel: 5,
    color: 0xec4899,
    pos: [6.5, 0, 5.2],
  },
];
