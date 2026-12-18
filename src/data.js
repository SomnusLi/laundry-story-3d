/**
 * 洗衣物语 3D（v0.3.0 纯手洗精修版）- 核心配置数据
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
    name: '去 · 选药去渍',
    toolEmoji: '🧪',
    toolName: '定向去污药剂',
    toolTip: '先在下方选对对应药水（快捷键 1~4），再左键涂抹污渍！用错会损毁衣物！',
    actionLabel: '污渍分解进度',
  },
  {
    id: 2,
    name: '洗 · 旋刷冲刷',
    toolEmoji: '🚿',
    toolName: '高压脉冲水枪 & 软毛旋刷',
    toolTip: '左键按住细致冲刷表面，洗净泡沫与分解后的污垢',
    actionLabel: '表面清洁度',
  },
  {
    id: 3,
    name: '干 · 暖风烘干',
    toolEmoji: '💨',
    toolName: '恒温吹干机',
    toolTip: '左键扫过潮湿区域，将水分彻底烘干',
    actionLabel: '干燥度',
  },
  {
    id: 4,
    name: '整 · 精修交付',
    toolEmoji: '✨',
    toolName: '蒸汽熨烫 & 留香护膜',
    toolTip: '左键轻扫定型增香，准备评级收钱！',
    actionLabel: '精修完成度',
  },
];

/**
 * 4 种特征鲜明的污渍与一一对应的专用去污药水
 */
export const STAIN_TYPES = {
  oil: {
    id: 'oil',
    name: '顽固油渍',
    emoji: '🍳',
    colorHex: '#b45309',
    rgbaCore: 'rgba(146, 64, 14, 0.88)',
    rgbaMid: 'rgba(217, 119, 6, 0.62)',
    potionId: 'degreaser',
  },
  wine: {
    id: 'wine',
    name: '红酒/果汁渍',
    emoji: '🍷',
    colorHex: '#9f1239',
    rgbaCore: 'rgba(136, 19, 55, 0.9)',
    rgbaMid: 'rgba(190, 24, 93, 0.58)',
    potionId: 'oxygen',
  },
  mud: {
    id: 'mud',
    name: '泥浆/草渍',
    emoji: '🌿',
    colorHex: '#3f6212',
    rgbaCore: 'rgba(54, 43, 28, 0.92)',
    rgbaMid: 'rgba(77, 124, 15, 0.62)',
    potionId: 'enzyme',
  },
  protein: {
    id: 'protein',
    name: '铁锈/血渍',
    emoji: '🩸',
    colorHex: '#7f1d1d',
    rgbaCore: 'rgba(127, 29, 29, 0.92)',
    rgbaMid: 'rgba(153, 27, 27, 0.56)',
    potionId: 'protease',
  },
};

export const POTIONS = [
  {
    id: 'degreaser',
    key: '1',
    name: '强效去油剂',
    shortName: '去油剂',
    emoji: '🧴',
    targetStain: 'oil',
    targetLabel: '专克：🍳 顽固油渍',
    color: '#f59e0b',
    foamColor: 'rgba(254, 243, 199, 0.92)',
  },
  {
    id: 'oxygen',
    key: '2',
    name: '活氧彩漂液',
    shortName: '活氧液',
    emoji: '🧪',
    targetStain: 'wine',
    targetLabel: '专克：🍷 红酒/果汁',
    color: '#ec4899',
    foamColor: 'rgba(252, 231, 243, 0.92)',
  },
  {
    id: 'enzyme',
    key: '3',
    name: '生物酵素液',
    shortName: '酵素液',
    emoji: '🧼',
    targetStain: 'mud',
    targetLabel: '专克：🌿 泥浆/草渍',
    color: '#22c55e',
    foamColor: 'rgba(220, 252, 231, 0.92)',
  },
  {
    id: 'protease',
    key: '4',
    name: '低温蛋白酶',
    shortName: '蛋白酶',
    emoji: '❄️',
    targetStain: 'protein',
    targetLabel: '专克：🩸 铁锈/血渍',
    color: '#0ea5e9',
    foamColor: 'rgba(224, 242, 254, 0.92)',
  },
];

/**
 * 可洗 3D 物品品类
 */
export const ITEM_TYPES = [
  {
    id: 'tshirt',
    name: '纯棉印花 T 恤',
    emoji: '👕',
    unlockCost: 0,
    baseReward: 40,
    vipReward: 120,
    penalty: 25,
    desc: '一体化自然剪裁棉质 T 恤，注意掏口袋并按污渍选对药水。',
    customerNote: '“聚餐弄脏了好几处，千万别用错药水把衣服烧坏了！”',
    hazardBonus: 15,
    catalogLore: '经典棉质圆领 T 恤，最考验洗护工对不同污渍药水的分辨力。',
  },
  {
    id: 'sneaker',
    name: '潮流限量运动鞋',
    emoji: '👟',
    unlockCost: 90,
    baseReward: 95,
    vipReward: 285,
    penalty: 60,
    desc: '流线型立体 3D 潮鞋！拆掉脏鞋带，精准去污还原鞋面。',
    customerNote: '“刚从户外徒步回来，这双鞋面材质娇贵，药水一定别用错！”',
    hazardBonus: 25,
    catalogLore: '立体鞋楦造型，360° 旋转刷洗鞋头与鞋侧极其治愈。',
  },
  {
    id: 'quilt',
    name: '蓬松绗缝棉被',
    emoji: '🛏️',
    unlockCost: 220,
    baseReward: 175,
    vipReward: 525,
    penalty: 100,
    desc: '柔软鼓包的立体绗缝棉被，清除毛团并按污渍分层去渍。',
    customerNote: '“家里宠物踩脏了被面，还打翻了饮料，拜托精细洗护！”',
    hazardBonus: 35,
    catalogLore: '换季期的王牌大件，洗净烘干后恢复蓬松柔软。',
  },
  {
    id: 'carpet',
    name: '复古波斯地毯',
    emoji: '🧶',
    unlockCost: 420,
    baseReward: 340,
    vipReward: 1020,
    penalty: 180,
    desc: '终极解压神器！分解厚重顽渍后高压冲刷，重现华丽波斯花纹。',
    customerNote: '“祖传复古地毯沾满各种陈年污渍，用错药剂可是会掉色的！”',
    hazardBonus: 65,
    catalogLore: '细腻编织流苏与民族风花纹，高压冲刷露底的一刻成就感爆棚。',
  },
];

/**
 * 纯手洗阶段：手工工具升级
 */
export const TOOL_UPGRADES = [
  {
    id: 'brush_size',
    name: '加宽软毛旋刷与喷头',
    emoji: '🔫',
    desc: '增大涂药、冲刷、烘干、精修的作用面积，手洗效率大幅提升！',
    baseCost: 60,
    costMult: 1.75,
    maxLevel: 5,
  },
  {
    id: 'premium_soap',
    name: '大师级护色留香剂',
    emoji: '✨',
    desc: '每级提升 30% 手洗订单报酬与完美手艺小费。',
    baseCost: 100,
    costMult: 1.8,
    maxLevel: 5,
  },
];
