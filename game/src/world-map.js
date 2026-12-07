/**
 * world-map.js
 * 南海海域地理节点、珊瑚礁盘形态、暗沙浅滩、深海海沟、回鱼急流漩与宋代沉船坐标
 */

export const REEF_TYPES = {
  HARBOR: 'harbor',           // 母港避风港湾
  ATOLL: 'atoll',             // 环礁（外浪内平泻湖）
  SHOAL: 'shoal',             // 暗沙险滩（低潮易搁浅）
  TRENCH: 'trench',           // 深海海沟海盆
  VORTEX: 'vortex',           // 回鱼急流漩（顺流加速/逆流打旋）
  SHIPWRECK: 'shipwreck',     // 古沉船遗址（南宋福船瓷器）
  ISLAND: 'island'            // 灰沙岛（有植被淡水）
};

export const SOUTH_SEA_NODES = [
  {
    id: 'tanmen',
    code: 'NM-01',
    ancientName: '潭门祖港（草塘港）',
    modernName: '潭门中心渔港·更路母港',
    type: REEF_TYPES.HARBOR,
    x: 280,
    y: 220,
    radius: 54,
    colorAncient: '#785b3a',
    colorModern: '#26c6da',
    waterColor: '#3d6c75',
    depthTuo: 4,
    hazardLevel: '平安港湾',
    valueAncient: '淡水充足·起锚祭海·修补桐油',
    valueModern: '母港补给·装备维护·科考启航',
    discovered: true,
    loreKey: 'tanmen',
    storyAncient: '自琼海潭门草塘港扬帆，老更夫手捧《更路簿》向妈祖焚香。整装齐备，顺东南风放洋！',
    storyModern: '潭门母港泊位，科考艇完成声呐探头与浮标标定，北斗双向通信正常。'
  },
  {
    id: 'qizhou',
    code: 'NM-02',
    ancientName: '七洲列峙（七洲洋）',
    modernName: '七洲列岛·陆架坡折急流带',
    type: REEF_TYPES.VORTEX,
    x: 520,
    y: 360,
    radius: 46,
    colorAncient: '#39786a',
    colorModern: '#00e676',
    waterColor: '#2b5f54',
    depthTuo: 18,
    hazardLevel: '回鱼急流·激浪翻白',
    valueAncient: '借漩流疾行·捕捞深海大眼鲷',
    valueModern: '上升流营养盐反演·叶绿素监测',
    discovered: false,
    loreKey: 'qizhou',
    storyAncient: '水色自墨青转浅翠，浪头撞击暗石翻白花。更夫云：“七洲洋上回鱼转，贴急流右舷顺水走，可省三更之工！”',
    storyModern: '多波束测深显示大陆架坡折带剧烈变深，激流剪切区形成显著水声回波特征。'
  },
  {
    id: 'yongxing',
    code: 'NM-03',
    ancientName: '猫注（永兴岛·宣德环礁）',
    modernName: '永兴岛·西沙海洋环境观测站',
    type: REEF_TYPES.ISLAND,
    x: 640,
    y: 620,
    radius: 60,
    colorAncient: '#a88247',
    colorModern: '#4dd0e1',
    waterColor: '#307b85',
    depthTuo: 8,
    hazardLevel: '潮汐退尽石栏显露',
    valueAncient: '淡水透镜体补给·妈祖石庙祈福',
    valueModern: '海洋气象地面基站·遥感定标场',
    discovered: false,
    loreKey: 'yongxing',
    storyAncient: '岛上高林蔽日，海鸟翔集。石庙香火不绝，甘泉清冽，可补满淡水粮饷。',
    storyModern: '卫星遥感地面真实性验证点，海水透明度达28米，天然光学基准优良。'
  },
  {
    id: 'huaguang',
    code: 'NM-04',
    ancientName: '大筐环礁（华光礁）',
    modernName: '华光礁·沉船遗址与典型环礁',
    type: REEF_TYPES.SHIPWRECK,
    x: 440,
    y: 840,
    radius: 68,
    colorAncient: '#3f826d',
    colorModern: '#1de9b6',
    waterColor: '#207e69',
    depthTuo: 12,
    hazardLevel: '环礁石栏环峙·低潮易触底',
    valueAncient: '打捞南宋外销青瓷·采割大珠母贝',
    valueModern: '水下文化遗产物探·环礁三维重构',
    discovered: false,
    loreKey: 'huaguang',
    storyAncient: '环礁周遭如圆筐石栏。退潮时投牛油铅锤探底，粘起碎白瓷片与贝壳屑，赫然是古宋代沉船安卧白沙之中！',
    storyModern: '多波束微测深重建出800年前福船龙骨结构，高光谱圈定出环礁内潟湖水下沉积剖面。'
  },
  {
    id: 'zhongsha',
    code: 'NM-05',
    ancientName: '红草线（中沙大环礁）',
    modernName: '中沙群岛·水下淹没大环礁',
    type: REEF_TYPES.SHOAL,
    x: 960,
    y: 720,
    radius: 76,
    colorAncient: '#2c6d75',
    colorModern: '#00b0ff',
    waterColor: '#175661',
    depthTuo: 16,
    hazardLevel: '不见陆屿·全为水下暗沙珊瑚台地',
    valueAncient: '捕获梅花参·红珊瑚·马蹄螺',
    valueModern: '大面积活珊瑚礁水质与原位荧光监测',
    discovered: false,
    loreKey: 'zhongsha',
    storyAncient: '汪洋之中只见水底五彩斑斓，却无寸土出水。更夫以望水镜桶下窥，鹿角珊瑚漫布台地，大鱼成群在水底飞掠。',
    storyModern: '多波束三维点云展示壮丽水下高原，水深15米平坦台地绵延百里。'
  },
  {
    id: 'huangyan',
    code: 'NM-06',
    ancientName: '黄山马峙（黄岩岛）',
    modernName: '黄岩岛·中沙东部独立环礁',
    type: REEF_TYPES.ATOLL,
    x: 1320,
    y: 820,
    radius: 70,
    colorAncient: '#5b8c77',
    colorModern: '#00e5ff',
    waterColor: '#237865',
    depthTuo: 10,
    hazardLevel: '礁门狭窄·狂风涌浪',
    valueAncient: '避浪泊舟·泻湖渔捞·海金砂',
    valueModern: '深海盆孤立碳酸盐台地地质钻探',
    discovered: false,
    loreKey: 'huangyan',
    storyAncient: '等腰三角石屿破浪而出，周遭白浪滔滔，而东南礁门内碧水如镜。更簿云：“入得黄山马，四时无恶浪。”',
    storyModern: '高光谱假彩色影像上，东南口门潮汐通道与环礁内外水体交换流态清晰可辨。'
  },
  {
    id: 'nansha_shuangzi',
    code: 'NM-07',
    ancientName: '双峙（双子群礁·万里石塘北门）',
    modernName: '双子群礁·南沙深海阶梯门户',
    type: REEF_TYPES.ISLAND,
    x: 780,
    y: 1260,
    radius: 64,
    colorAncient: '#847551',
    colorModern: '#76ff03',
    waterColor: '#2b6f63',
    depthTuo: 14,
    hazardLevel: '深海洋流狂暴·南北向切变',
    valueAncient: '南十字牵星辨向·大绿海龟栖息',
    valueModern: '深海锚系潜标回收·温盐深断面观测',
    discovered: false,
    loreKey: 'nansha_shuangzi',
    storyAncient: '南天夜幕升起南十字星，两座石峙南北相望守护深海大门。在此点香敬拜兄弟公，祈求风调雨顺平安渡海。',
    storyModern: '成功回收3000米水深锚系海流潜标，获取整年南海深层水团循环数据。'
  },
  {
    id: 'zenmu',
    code: 'NM-08',
    ancientName: '极南海排（曾母暗沙）',
    modernName: '曾母暗沙·南疆基石水下暗礁',
    type: REEF_TYPES.SHOAL,
    x: 620,
    y: 1680,
    radius: 72,
    colorAncient: '#205c5a',
    colorModern: '#18ffff',
    waterColor: '#124545',
    depthTuo: 22,
    hazardLevel: '水深浪阔·暗沙伏卧二十托',
    valueAncient: '投下刻石纪功·立更路南疆终点',
    valueModern: '投放高精度深海海底基准站·主权界标',
    discovered: false,
    loreKey: 'zenmu',
    storyAncient: '更路簿上终章笔墨：“丁未坤申一路至极南，水深廿托见碧色暗沙，乃我琼崖渔家千载耕耘之尽头。”全船鸣锣焚香，投铸铁更牌于海！',
    storyModern: '多波束测深精准标定水下17.5米最高礁体，海底基准水听器网络完成组网！'
  }
];

export class WorldMap {
  constructor() {
    this.nodes = SOUTH_SEA_NODES.map(node => ({ ...node }));
    this.trails = []; // 已走航迹点 {x, y, era}
    this.plannedRoutes = []; // 规划针路连接段 [{from, to, needle, geng}]
    this.initRoutes();
  }

  get discoveredCount() {
    return this.nodes.filter(node => node.discovered).length;
  }

  initRoutes() {
    // 经典更路针路拓扑连接
    this.connect('tanmen', 'qizhou', '辰巽针', 10);
    this.connect('qizhou', 'yongxing', '丙午针', 15);
    this.connect('yongxing', 'huaguang', '丁未针', 8);
    this.connect('huaguang', 'zhongsha', '乙辰针', 18);
    this.connect('zhongsha', 'huangyan', '甲卯针', 14);
    this.connect('huaguang', 'nansha_shuangzi', '单午针', 35);
    this.connect('nansha_shuangzi', 'zenmu', '丁未坤申针', 42);
  }

  connect(id1, id2, needle, geng) {
    const n1 = this.getNode(id1);
    const n2 = this.getNode(id2);
    if (n1 && n2) {
      this.plannedRoutes.push({ from: n1, to: n2, needle, geng });
    }
  }

  getNode(id) {
    return this.nodes.find(n => n.id === id);
  }

  recordPosition(ship, era) {
    const last = this.trails[this.trails.length - 1];
    if (!last || Math.hypot(ship.x - last.x, ship.y - last.y) > 8) {
      this.trails.push({ x: ship.x, y: ship.y, era });
      if (this.trails.length > 300) this.trails.shift();
    }
  }

  findNearest(x, y, maxDist = 90) {
    let nearest = null;
    let minDist = maxDist;
    for (const node of this.nodes) {
      const d = Math.hypot(node.x - x, node.y - y);
      if (d < minDist) {
        minDist = d;
        nearest = node;
      }
    }
    return nearest;
  }
}
