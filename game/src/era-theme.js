/**
 * era-theme.js
 * 古今双视界术语字典与以船只屏幕坐标为圆心的水墨晕染 / 高光谱脉冲波纹转场控制器
 */

export const ERA_ANCIENT = 'ancient';
export const ERA_MODERN = 'modern';

export const ERA_DICT = {
  ancient: {
    appTitle: '针路寻踪',
    appSubtitle: '更路簿·琼崖更夫手抄本',
    modeLabel: '更路舆图·水色罗经',
    labelFuel: '粮饷淡水',
    labelHull: '船体水密',
    labelTide: '朔望潮位',
    logTitle: '更夫日志 · 更路簿',
    reportTitle: '南海巡海纪功碑',
    scoreUnit: '更路考订绩点',
    targetTelemetry: '二十四山针位校核',
    lblTargetType: '水色礁相',
    lblTargetHazard: '水文凶险',
    lblTargetValue: '海珍物产',
    lblTargetCost: '水程更数',
    scanningDesc: '望水辨色·投铅测托中',
    calibrateBtn: '在水色共振峰投铅锁定',
    autopilotBtn: '顺风放舟',
    scanBtn: '望水辨色',
    mapBtn: '全域更图',
    probeBtn: '撒浮子探流',
    engineLabel: '风帆双橹工况',
    modeCruise: '顺风巡航',
    modeOverdrive: '满帆急进',
    modeScience: '慢橹测托',
    blessingsLabel: '舟楫法器与妈祖信物',
    recordClassPrefix: '【更路古簿考释】',
    acquisitionReady: '水色清朗·可投铅',
    acquisitionFar: '相隔尚远·宜循针而行',
    shipName: '琼海潭门双桅福船'
  },
  modern: {
    appTitle: '针路寻踪 · 遥感甲板',
    appSubtitle: '南海多波束高光谱科考终端',
    modeLabel: 'HYPERSPECTRAL · 遥感图层',
    labelFuel: '混动续航',
    labelHull: '舰体结构',
    labelTide: '天文潮位高程',
    logTitle: '科考遥测数据流 (TELEMETRY)',
    reportTitle: '南海综合科考航次报告',
    scoreUnit: '科研勘测积分',
    targetTelemetry: '多波束目标遥测锁定',
    lblTargetType: '海底地貌分类',
    lblTargetHazard: '航行水动力风险',
    lblTargetValue: '科考采样价值',
    lblTargetCost: '预计航程能耗',
    scanningDesc: '多波束声呐与高光谱反演中',
    calibrateBtn: '在信噪比峰值锁定采样',
    autopilotBtn: '自动驾驶导航',
    scanBtn: '高光谱扫描',
    mapBtn: '卫星海图',
    probeBtn: '投放无人浮标',
    engineLabel: '推进系统工况',
    modeCruise: '经济巡航',
    modeOverdrive: '全速推进',
    modeScience: '精细测绘',
    blessingsLabel: '搭载载荷与科考模块',
    recordClassPrefix: '【多波束遥感档案】',
    acquisitionReady: '进入声呐测绘包络线',
    acquisitionFar: '超出高分辨率测绘半径',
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
      duration: 0.72, // 秒
      originX: 0.5,   // 屏幕归一化或像素坐标，渲染时由船只位置实时锚定
      originY: 0.5,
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

  toggle(game, screenX, screenY) {
    const next = this.current === ERA_ANCIENT ? ERA_MODERN : ERA_ANCIENT;
    this.setEra(next, game, screenX, screenY);
  }

  setEra(nextEra, game, screenX, screenY) {
    if (nextEra === this.current && !this.transition.active) return;
    this.previous = this.current;
    this.current = nextEra;

    document.documentElement.setAttribute('data-era', nextEra);
    document.body.setAttribute('data-era', nextEra);

    this.transition.active = true;
    this.transition.progress = 0;
    this.transition.fromEra = this.previous;
    this.transition.toEra = nextEra;
    this.transition.originX = screenX != null ? screenX : window.innerWidth * 0.5;
    this.transition.originY = screenY != null ? screenY : window.innerHeight * 0.5;

    if (game) {
      game.hudDirty = true;
      game.repaint = true;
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
    this.transition.progress += dt / this.transition.duration;
    if (this.transition.progress >= 1) {
      this.transition.progress = 1;
      this.transition.active = false;
    }
    return true;
  }
}
