/**
 * compass-tide.js
 * 二十四山罗盘针位（单针 24 方位 + 缝针/双针 24 方位，共 48 针位）⇄ 360° 航向角换算
 * 以及南海朔望月相与潮汐流态推算系统
 */

// 二十四山正针（每山 15°，从正北 0° 子位顺时针排列）
export const MOUNTAINS_24 = [
  { name: '子', deg: 0,   dir: '正北' },
  { name: '癸', deg: 15,  dir: '北微东' },
  { name: '丑', deg: 30,  dir: '北东北' },
  { name: '艮', deg: 45,  dir: '东北' },
  { name: '寅', deg: 60,  dir: '东东北' },
  { name: '甲', deg: 75,  dir: '东微北' },
  { name: '卯', deg: 90,  dir: '正东' },
  { name: '乙', deg: 105, dir: '东微南' },
  { name: '辰', deg: 120, dir: '东东南' },
  { name: '巽', deg: 135, dir: '东南' },
  { name: '巳', deg: 150, dir: '南东南' },
  { name: '丙', deg: 165, dir: '南微东' },
  { name: '午', deg: 180, dir: '正南' },
  { name: '丁', deg: 195, dir: '南微西' },
  { name: '未', deg: 210, dir: '南西南' },
  { name: '坤', deg: 225, dir: '西南' },
  { name: '申', deg: 240, dir: '西西南' },
  { name: '庚', deg: 255, dir: '西微南' },
  { name: '酉', deg: 270, dir: '正西' },
  { name: '辛', deg: 285, dir: '西微北' },
  { name: '戌', deg: 300, dir: '西西北' },
  { name: '乾', deg: 315, dir: '西北' },
  { name: '亥', deg: 330, dir: '北西北' },
  { name: '壬', deg: 345, dir: '北微西' }
];

/**
 * 将画布弧度 (0 = 东, +π/2 = 南) 转换为航海方位角 (0° = 正北, 90° = 正东, 顺时针)
 */
export function radToNavDeg(rad) {
  let deg = (rad * 180 / Math.PI) + 90;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

/**
 * 将航海方位角 (0° = 正北) 转换为画布弧度
 */
export function navDegToRad(deg) {
  return ((deg - 90) * Math.PI) / 180;
}

/**
 * 根据 0~360 航海度数解算更路簿【单针 / 双针（缝针）】名称
 * 每 7.5° 为一针位：接近某山正中 (±3.75°) 为“单X针”，处于两山交界为“XY针”（缝针）
 */
export function resolveCompassNeedle(navDeg) {
  const norm = ((navDeg % 360) + 360) % 360;
  const step75 = Math.round(norm / 7.5) % 48;
  const idx = Math.floor(step75 / 2);
  const isSeam = (step75 % 2) === 1;

  const m1 = MOUNTAINS_24[idx];
  const m2 = MOUNTAINS_24[(idx + 1) % 24];

  if (!isSeam) {
    return {
      short: `单${m1.name}针`,
      full: `单针·${m1.name}位 (${m1.dir})`,
      mountain: m1.name,
      isSeam: false,
      deg: Math.round(norm)
    };
  } else {
    return {
      short: `${m1.name}${m2.name}针`,
      full: `缝针·${m1.name}${m2.name}`,
      mountain: `${m1.name}${m2.name}`,
      isSeam: true,
      deg: Math.round(norm)
    };
  }
}

/**
 * 距离换算为南海传统航程单位“更”（1更约 10 海里 / 20 华里，游戏世界中 120 像素 = 1 更）
 */
export function pxToGeng(distPx) {
  return Math.max(0.5, Math.round((distPx / 120) * 2) / 2);
}

/**
 * 农历月相与南海潮汐推算（30天朔望周期）
 * 渔谚：“初一十五涨大潮，初八廿三到处流（小潮平流），大潮退尽现礁盘，小潮顺水好行舟”
 */
const LUNAR_DAYS = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
];

export function computeLunarTide(lunarDayIndex) {
  const d = ((Math.floor(lunarDayIndex) % 30) + 30) % 30;
  const dayName = LUNAR_DAYS[d];

  // 潮差系数：初一(0)、十五(14) 达到峰值 1.0（朔望大潮）；初八(7)、廿三(22) 降至 0.15（上下弦小潮）
  const phaseAngle = (d / 15) * Math.PI * 2;
  const springFactor = (Math.cos(phaseAngle) + 1) * 0.5; // 0 ~ 1
  const tideHeightMeters = +(0.6 + springFactor * 2.1).toFixed(2);

  let moonPhase = '峨眉月';
  let tideTitle = '平潮缓流';
  let proverb = '水色微澜，暗沙半隐，宜循针稳行。';
  let shoalPassable = true; // 暗沙浅滩是否允许吃水通过

  if (d === 0 || d === 1 || d === 29) {
    moonPhase = '朔月(新月)';
    tideTitle = '朔日大潮';
    proverb = '“初一大潮涌过沙”——潮位高涨，可趁高潮越过暗沙浅滩！';
    shoalPassable = true;
  } else if (d >= 13 && d <= 16) {
    moonPhase = '望月(满月)';
    tideTitle = '望日大潮';
    proverb = '“十五大潮水漫礁”——潮水满溢，浅礁可渡，唯回鱼漩急流更猛。';
    shoalPassable = true;
  } else if (d >= 6 && d <= 9) {
    moonPhase = '上弦月';
    tideTitle = '上弦枯潮';
    proverb = '“初八廿三枯水现石塘”——低潮水落，珊瑚礁盘与沉船遗迹显露，暗沙搁浅风险增高！';
    shoalPassable = false;
  } else if (d >= 21 && d <= 24) {
    moonPhase = '下弦月';
    tideTitle = '下弦枯潮';
    proverb = '“廿三水退礁门窄”——低潮露出暗礁脊，最宜投铅采捕砗磲与勘测古沉船。';
    shoalPassable = false;
  } else if (d < 6) {
    moonPhase = '新月蛾眉';
    tideTitle = '涨潮期';
  } else if (d < 13) {
    moonPhase = '上弦盈凸';
    tideTitle = '盈潮期';
  } else {
    moonPhase = '下弦残月';
    tideTitle = '落潮期';
  }

  return {
    dayIndex: d,
    dayName,
    moonPhase,
    tideTitle,
    springFactor,
    tideHeightMeters,
    shoalPassable,
    proverb,
    ancientText: `${dayName}·${tideTitle}`,
    modernText: `潮高 +${tideHeightMeters}m (${moonPhase})`
  };
}
