/**
 * 洗衣物语 3D（v0.3.0 纯手洗精修版）- 核心配置数据
 */

/**
 * 自由工具箱定义（随时自由切换，不锁死工序，支持快捷键 Q/W/E/R/T）
 */
export const TOOLS = [
  {
    id: 'glove',
    key: 'Q',
    name: '检视手套',
    shortName: '手套',
    emoji: '🧤',
    tip: '点击衣物表面发光的残留物（口袋杂物/U盘/耳机/泥块）',
  },
  {
    id: 'potion',
    key: 'W',
    name: '去污药剂',
    shortName: '药剂',
    emoji: '🧪',
    tip: '选对对应药水（快捷键 1~4）涂抹分解污渍，用错会损毁衣物！',
  },
  {
    id: 'water',
    key: 'E',
    name: '高压水枪',
    shortName: '水枪',
    emoji: '🚿',
    tip: '冲走已分解的污渍与泡沫（冲水会弄湿衣物，需随后吹干）',
  },
  {
    id: 'dryer',
    key: 'R',
    name: '恒温吹风',
    shortName: '吹风',
    emoji: '💨',
    tip: '烘干被水枪冲湿的区域，恢复蓬松干爽',
  },
  {
    id: 'iron',
    key: 'T',
    name: '蒸汽精修',
    shortName: '精修',
    emoji: '✨',
    tip: '熨烫定型并喷涂留香护膜，提升最终完美评级',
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
    timeLimit: 55,
    delicate: true,
    fabricTag: '🪶 娇贵棉质 · 忌猛搓',
    desc: '一体化自然剪裁棉质 T 恤，注意掏口袋并按污渍选对药水。',
    customerNote: '“聚餐弄脏了好几处，千万别用错药水或洗太久把衣服搓坏了！”',
    hazardBonus: 15,
    catalogLore: '经典棉质圆领 T 恤，最考验洗护工对不同污渍药水的分辨力。',
  },
  {
    id: 'sneaker',
    name: '潮流限量运动鞋',
    emoji: '👟',
    unlockCost: 0,
    baseReward: 95,
    vipReward: 285,
    penalty: 60,
    timeLimit: 65,
    delicate: false,
    fabricTag: '🛡️ 耐磨网面 · 可猛刷',
    desc: '写实 3D 潮流运动鞋！清理异物与残留，精准去污还原鞋面。',
    customerNote: '“刚从户外徒步回来，这双鞋面娇贵，泡太久容易开胶！”',
    hazardBonus: 25,
    catalogLore: 'Shopify 开源写实 3D 运动鞋模型，360° 旋转刷洗极其治愈。',
  },
  {
    id: 'quilt',
    name: '丝绒绗缝大抱枕',
    emoji: '🛋️',
    unlockCost: 0,
    baseReward: 175,
    vipReward: 525,
    penalty: 100,
    timeLimit: 70,
    delicate: true,
    fabricTag: '🪶 娇贵丝绒 · 忌猛搓',
    desc: '写实 3D 丝绒大软垫抱枕！清理隐藏毛团与杂物后精细去渍。',
    customerNote: '“客厅最贵的丝绒大软垫被弄脏了，千万别洗超时起球了！”',
    hazardBonus: 35,
    catalogLore: 'Khronos 开源写实丝绒软垫模型，立体褶皱与去渍反馈极具质感。',
  },
  {
    id: 'carpet',
    name: '复古波斯地毯',
    emoji: '🧶',
    unlockCost: 0,
    baseReward: 340,
    vipReward: 1020,
    penalty: 180,
    timeLimit: 80,
    delicate: false,
    fabricTag: '🛡️ 厚实编织 · 可狂刷',
    desc: '终极解压神器！分解厚重顽渍后高压冲刷，重现华丽波斯花纹。',
    customerNote: '“祖传复古地毯沾满陈年污渍，浸泡太久可是会掉色脱绒的！”',
    hazardBonus: 65,
    catalogLore: '细腻编织流苏与民族风花纹，高压冲刷露底的一刻成就感爆棚。',
  },
];

/**
 * 每日天气配置（影响今日氛围与轻度经营加成）
 */
export const WEATHERS = [
  {
    id: 'sunny',
    emoji: '☀️',
    name: '晴朗微风',
    desc: '阳光正好，空气干爽，今日洗护手感顺滑（烘干效率 +20%）',
    dryBonus: 12,
    rewardMult: 1.0,
  },
  {
    id: 'cloudy',
    emoji: '⛅',
    name: '多云舒适',
    desc: '微风宜人，客流平稳，适合安心精修每一件衣物',
    dryBonus: 0,
    rewardMult: 1.0,
  },
  {
    id: 'rainy',
    emoji: '🌧️',
    name: '细雨绵绵',
    desc: '雨天急洗需求增加，今日全单洗护报酬额外 +15%',
    dryBonus: 0,
    rewardMult: 1.15,
  },
  {
    id: 'windy',
    emoji: '🍂',
    name: '换季清风',
    desc: '换季清洗大件增多，今日订单完美小费格外丰厚（报酬 +10%）',
    dryBonus: 6,
    rewardMult: 1.1,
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

/**
 * 随机事件池（带策略抉择与持续 Buff 效果）
 */
export const RANDOM_EVENTS = [
  {
    id: 'rainstorm',
    emoji: '🌧️',
    tag: '天气突发',
    title: '突降暴雨 · 上班族急单潮',
    desc: '外面下起倾盆大雨，几位淋湿泥泞的上班族冲进店里，希望你能加急把衣服洗干净！',
    choices: [
      {
        label: '接下加急雨天单',
        hint: '下一单报酬 +60%，口碑 +5',
        effect: { buff: { id: 'rain_rush', name: '🌧️ 暴雨加急 (+60%报酬)', charges: 1, rewardMult: 1.6 }, rep: 5 },
      },
      {
        label: '免费提供热毛巾与雨伞 (-¥15)',
        hint: '花费 ¥15，口碑 +15，接下来 2 单小费翻倍',
        cost: 15,
        effect: { money: -15, rep: 15, buff: { id: 'warm_service', name: '☂️ 暖心好评 (小费×2)', charges: 2, tipMult: 2 } },
      },
    ],
  },
  {
    id: 'lost_ring',
    emoji: '💍',
    tag: '失物奇遇',
    title: '口袋里的求婚钻戒',
    desc: '你在整理待洗衣服时，摸到一枚闪闪发光的求婚钻戒！失主正满头大汗地打来电话询问……',
    choices: [
      {
        label: '立刻原物奉还并收下谢礼',
        hint: '直接获得 +¥80 感谢费，口碑 +15',
        effect: { money: 80, rep: 15 },
      },
      {
        label: '归还钻戒并婉拒谢礼',
        hint: '口碑暴涨 +35，获【诚信招牌】3 单小费翻倍',
        effect: { rep: 35, buff: { id: 'honest_brand', name: '🏅 诚信招牌 (小费×2)', charges: 3, tipMult: 2 } },
      },
    ],
  },
  {
    id: 'streamer',
    emoji: '🎥',
    tag: '热点事件',
    title: '解压博主现场直播洗护',
    desc: '一位百万粉丝的解压博主路过你的小店，想架起手机直播你亲手去渍冲刷的全过程！',
    choices: [
      {
        label: '接受直播挑战！',
        hint: '下一单若以 S 级完成，爆赚 +¥150 打赏与 +25 口碑',
        effect: { buff: { id: 'live_challenge', name: '🎥 直播挑战 (S级+¥150)', charges: 1, liveBonus: 150 } },
      },
      {
        label: '低调婉拒，给张店铺名片',
        hint: '稳健获得 +¥30 宣传收益与 +5 口碑',
        effect: { money: 30, rep: 5 },
      },
    ],
  },
  {
    id: 'salesman',
    emoji: '🧴',
    tag: '神秘商贩',
    title: '推销员的浓缩去渍原液',
    desc: '门口来了位背着大包的推销员，神秘兮兮地兜售号称“高效浓缩去渍原液”的试用品，只需 ¥35。',
    choices: [
      {
        label: '花 ¥35 赌一把试试',
        hint: '70% 获【浓缩神液】2 单刷头+40%且报酬+40%；30% 买到兑水货',
        cost: 35,
        effect: { gamble: true, cost: 35 },
      },
      {
        label: '坚持使用正规药剂',
        hint: '稳妥省钱，手艺口碑 +4',
        effect: { rep: 4 },
      },
    ],
  },
  {
    id: 'lucky_cat',
    emoji: '🐱',
    tag: '温馨日常',
    title: '胖橘猫来洗衣店蹭暖气',
    desc: '一只毛茸茸的流浪胖橘猫钻进店里打呼噜，路过的顾客们都被吸引进来拍照围观！',
    choices: [
      {
        label: '买猫罐头留它当招财猫 (-¥20)',
        hint: '口碑 +12，接下来 3 单每单额外吸引 +¥25 小费',
        cost: 20,
        effect: { money: -20, rep: 12, buff: { id: 'lucky_cat', name: '🐱 招财橘猫 (+¥25/单)', charges: 3, flatBonus: 25 } },
      },
      {
        label: '温柔抱到门外晒太阳',
        hint: '店面一尘不染，下一单刷洗速度更顺畅',
        effect: { rep: 5, buff: { id: 'clean_shop', name: '✨ 洁净工坊 (刷头+20%)', charges: 1, brushBoost: 12 } },
      },
    ],
  },
  {
    id: 'water_pressure',
    emoji: '⚡',
    tag: '设备突发',
    title: '街道水管检修 · 水压波动',
    desc: '社区通知临时检修水管，水龙头水压忽大忽小，但客人的脏衣服还在等着洗呢！',
    choices: [
      {
        label: '启用备用高压增压泵 (-¥25)',
        hint: '水压直接拉满！接下来 2 单刷头范围大幅提升',
        cost: 25,
        effect: { money: -25, buff: { id: 'turbo_pump', name: '💧 涡轮增压 (刷头+35%)', charges: 2, brushBoost: 22 } },
      },
      {
        label: '手动节水精细慢洗',
        hint: '省下开支，获得社区节水环保补贴 +¥25',
        effect: { money: 25, rep: 6 },
      },
    ],
  },
];

/**
 * 衣物残留物随机事件池（清理步骤 1 的残留物时随机触发彩蛋或微型抉择）
 */
export const RESIDUE_POOL = [
  {
    id: 'usb_drive',
    label: '贴着“年终PPT”的 U 盘',
    color: 0x38bdf8,
    size: [0.18, 0.08, 0.28],
    isSpecial: true,
    event: {
      emoji: '💾',
      tag: '残留物奇遇',
      title: '掏出打工人的救命 U 盘！',
      desc: '你在衣物缝隙里摸出一个贴着“年终汇报最终版_绝不改了.ppt”标签的 U 盘，要是直接下水就完了！',
      choices: [
        {
          label: '立刻打电话通知失主来拿',
          hint: '失主感动哭了！当场发来 +¥50 救命红包，口碑 +20',
          effect: { money: 50, rep: 20 },
        },
        {
          label: '用防水袋封好随衣服归还',
          hint: '专业细致赢得信赖！口碑 +15，下 1 单小费翻倍',
          effect: { rep: 15, buff: { id: 'pro_care', name: '💼 贴心封存 (小费×2)', charges: 1, tipMult: 2 } },
        },
      ],
    },
  },
  {
    id: 'earbud',
    label: '单只无线蓝牙耳机',
    color: 0xf8fafc,
    size: [0.16, 0.16, 0.16],
    isSpecial: true,
    event: {
      emoji: '🎧',
      tag: '残留物奇遇',
      title: '发现失踪的蓝牙耳机！',
      desc: '清理残留时摸到一只昂贵的无线降噪耳机，顾客找了三天都没找到，正以为掉地铁上了！',
      choices: [
        {
          label: '擦干净立刻物归原主',
          hint: '顾客惊喜万分！获得 +¥40 感谢费与口碑 +16',
          effect: { money: 40, rep: 16 },
        },
        {
          label: '附赠耳机清洁小棉签归还',
          hint: '贴心爆棚！口碑 +25，接下来 2 单小费额外 +¥20',
          effect: { rep: 25, buff: { id: 'earbud_care', name: '🎧 贴心口碑 (+¥20/单)', charges: 2, flatBonus: 20 } },
        },
      ],
    },
  },
  {
    id: 'cash_bill',
    label: '皱巴巴的 ¥20 纸币',
    color: 0x22c55e,
    size: [0.24, 0.06, 0.16],
    isSpecial: true,
    event: {
      emoji: '💵',
      tag: '口袋财宝',
      title: '掏出遗落的 ¥20 钞票',
      desc: '褶皱里藏着一张叠得整整齐齐的 ¥20 纸币，顾客似乎完全忘了这件事。',
      choices: [
        {
          label: '拍照发微信归还顾客',
          hint: '赢得诚信好评！口碑 +14，顾客爽快送你 +¥15 小费',
          effect: { money: 15, rep: 14 },
        },
        {
          label: '当作“找零惊喜”留作店里零钱',
          hint: '立刻入账 +¥20，但手艺口碑 -5',
          effect: { money: 20, rep: -5 },
        },
      ],
    },
  },
  {
    id: 'love_letter',
    label: '泛黄电影票与手写情书',
    color: 0xfb7185,
    size: [0.24, 0.05, 0.2],
    isSpecial: true,
    event: {
      emoji: '💌',
      tag: '温情残留',
      title: '珍藏的电影票根与情书',
      desc: '一张五年前的电影票根夹在衣物夹层里，背面写着青涩的告白。幸好下水前被你发现了！',
      choices: [
        {
          label: '用透明塑封套保护好归还',
          hint: '顾客感动发朋友圈宣传！口碑 +22，下 2 单小费翻倍',
          effect: { rep: 22, buff: { id: 'warm_memory', name: '💌 朋友圈爆赞 (小费×2)', charges: 2, tipMult: 2 } },
        },
      ],
    },
  },
  {
    id: 'fountain_pen',
    label: '没盖帽的漏墨签字笔',
    color: 0x1e293b,
    size: [0.3, 0.08, 0.08],
    isSpecial: false,
    instantToast: '🖊️ 惊险排雷！及时取出漏墨签字笔，避免毁衣！额外奖励 +¥15 & 口碑 +6',
    instantMoney: 15,
    instantRep: 6,
  },
  {
    id: 'tissue_pack',
    label: '揉皱的整包餐巾纸',
    color: 0xffffff,
    size: [0.22, 0.14, 0.18],
    isSpecial: false,
    instantToast: '🧻 幸好提前掏出整包纸巾，不然洗完满屋雪花！口碑 +4',
    instantMoney: 0,
    instantRep: 4,
  },
  {
    id: 'cat_hair',
    label: '顽固橘猫毛团',
    color: 0xfb923c,
    size: [0.2, 0.16, 0.2],
    isSpecial: false,
    instantToast: '🐾 已粘除顽固宠物毛团！',
    instantMoney: 0,
    instantRep: 2,
  },
  {
    id: 'mud_clump',
    label: '干结泥块与小碎石',
    color: 0x78716c,
    size: [0.2, 0.15, 0.2],
    isSpecial: false,
    instantToast: '🪨 已剔除硬质泥块与碎石！',
    instantMoney: 0,
    instantRep: 2,
  },
];
