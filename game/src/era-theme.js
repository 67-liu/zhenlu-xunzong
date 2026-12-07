/**
 * era-theme.js
 * 古今双视界术语字典与以船只屏幕坐标为圆心的水墨晕染 / 高光谱脉冲波纹转场控制器
 */

export const ERA_ANCIENT = 'ancient';
export const ERA_MODERN = 'modern';

export const ERA_DICT = {
  ancient: {
    appTitle: '针路寻踪',
    appSubtitle: '《更路簿》里的古法海洋观测仪',
    modeLabel: '航海图志  /  NAUTICAL ATLAS',
    labelFuel: '粮饷淡水',
    labelHull: '船体水密',
    labelTide: '推步潮候',
    logTitle: '航海日志',
    reportTitle: '南海巡海纪功碑',
    scoreUnit: '更路考订绩点',
    targetTelemetry: '巡航目标',
    lblTargetType: '水色礁相',
    lblTargetHazard: '水文险情',
    lblTargetValue: '海珍物产',
    lblTargetCost: '水程更数',
    scanningDesc: '水色反射光谱',
    calibrateBtn: '投铅锁定金带',
    autopilotBtn: '顺风放舟',
    scanBtn: '望水辨色',
    mapBtn: '全域更图',
    probeBtn: '撒浮子探流',
    engineLabel: '风帆工况',
    modeCruise: '顺风巡航',
    modeOverdrive: '满帆急进',
    modeScience: '慢橹测托',
    blessingsLabel: '随船器具',
    recordClassPrefix: '更路簿 · 发现档案',
    acquisitionReady: '本站可投铅',
    acquisitionFar: '循针接近目标',
    shipName: '琼海潭门双桅福船'
  },
  modern: {
    appTitle: '针路寻踪 · 遥感甲板',
    appSubtitle: '南海光学遥感与水深反演',
    modeLabel: '电子海图  /  ECDIS',
    labelFuel: '混动续航',
    labelHull: '舰体结构',
    labelTide: '潮位预报',
    logTitle: '遥测日志',
    reportTitle: '南海综合科考航次报告',
    scoreUnit: '科研勘测积分',
    targetTelemetry: '目标站点',
    lblTargetType: '海底地貌',
    lblTargetHazard: '水动力风险',
    lblTargetValue: '科考样本',
    lblTargetCost: '预计航程',
    scanningDesc: '声呐信噪比',
    calibrateBtn: '锁定金带回波',
    autopilotBtn: '自动驾驶导航',
    scanBtn: '高光谱扫描',
    mapBtn: '卫星海图',
    probeBtn: '投放无人浮标',
    engineLabel: '推进工况',
    modeCruise: '经济巡航',
    modeOverdrive: '全速推进',
    modeScience: '精细测绘',
    blessingsLabel: '科考载荷',
    recordClassPrefix: '海洋科考 · 站点档案',
    acquisitionReady: '本站可采样',
    acquisitionFar: '驶近目标站点',
    shipName: '南海综合海洋科考艇'
  }
};

export class EraController {
  constructor() {
    this.current = ERA_ANCIENT;
    this.previous = ERA_ANCIENT;
    // 转场动画状态：0~1，1 表示无需遮罩混合
    this.transition = {
      active: false,
      progress: 1,
      duration: 0.5,
      direction: 1,
      fromEra: ERA_ANCIENT,
      toEra: ERA_ANCIENT
    };
  }

  get isAncient() {
    return this.current === ERA_ANCIENT;
  }

  get dict() {
    return ERA_DICT[this.current];
  }

  toggle(game) {
    const next = this.current === ERA_ANCIENT ? ERA_MODERN : ERA_ANCIENT;
    this.setEra(next, game);
  }

  setEra(nextEra, game) {
    if (nextEra === this.current) return;
    this.previous = this.current;
    this.current = nextEra;

    document.documentElement.setAttribute('data-era', nextEra);
    document.body.setAttribute('data-era', nextEra);

    const t = this.transition;
    if (t.active) {
      t.direction = nextEra === t.toEra ? 1 : -1;
    } else {
      t.progress = 0;
      t.direction = 1;
      t.fromEra = this.previous;
      t.toEra = nextEra;
    }
    t.active = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!t.active) t.progress = 1;

    if (game) {
      game.hudDirty = true;
      game.renderer.needsDraw = true;
      if (game.audio) {
        game.audio.playEraSwitch(nextEra === ERA_MODERN);
      }
      const msg = nextEra === ERA_ANCIENT
        ? '展卷【古法·更路簿罗经舆图】：观水色深浅，循二十四山单双针定航。'
        : '切换【现代·遥感科考甲板】：开启多波束等深线与高光谱珊瑚礁假彩色图层。';
      game.log(msg);
    }
  }

  step(dt) {
    if (!this.transition.active) return false;
    const t = this.transition;
    t.progress += t.direction * dt / t.duration;
    if (t.progress >= 1 - 1e-9 || t.progress <= 0) {
      t.progress = t.direction > 0 ? 1 : 0;
      t.active = false;
    }
    return true;
  }
}
