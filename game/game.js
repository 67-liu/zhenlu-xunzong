/**
 * game.js
 * 《针路寻踪》固定步长物理与渲染主循环、全局状态与所有交互入口
 */

import { EraController } from './src/era-theme.js';
import { computeLunarTide } from './src/compass-tide.js';
import { WorldMap } from './src/world-map.js';
import { Resources } from './src/resources.js';
import { updateShipPhysics, ENGINE_MODES } from './src/physics.js';
import { Renderer } from './src/renderer.js';
import { Scanner } from './src/scanner.js';
import { BuoyManager } from './src/buoys.js';
import { HUD } from './src/hud.js';
import { GameAudio } from './src/audio.js';
import { prepareMobileScreen, bindTouchBridge, clientToDeckPoint, getDeckElementBox } from './src/mobile-bridge.js';
import { bindDialogTaps } from './src/pointer-input.js';

export class GameInstance {
  constructor() {
    this.eraCtrl = new EraController();
    this.worldMap = new WorldMap();
    this.resources = new Resources();
    this.scanner = new Scanner();
    this.buoyMgr = new BuoyManager();
    this.audio = new GameAudio();
    this.hud = new HUD();
    this.renderer = null;

    this.ship = {
      x: 300,
      y: 240,
      vx: 0,
      vy: 0,
      angle: 0.8, // 朝向东南七洲洋
      speedKnots: 0,
      wake: []
    };

    this.lunarDay = 0; // 初一
    this.tide = computeLunarTide(this.lunarDay);
    this.engineMode = ENGINE_MODES.CRUISE;
    this.keys = {};
    this.running = true;
    this.frameCount = 0;
    this.hudDirty = true;
    this.repaint = true;
    this.buoys = this.buoyMgr.buoys;
  }

  log(msg) {
    this.hud.addLogEntry(msg, Math.floor(this.resources.day));
    this.hudDirty = true;
  }

  flashNotice(text) {
    const notice = document.getElementById('impact-notice');
    if (!notice) return;
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => { notice.hidden = true; }, 3200);
  }

  setTideDay(dayIdx) {
    this.lunarDay = dayIdx;
    this.tide = computeLunarTide(this.lunarDay);
    this.hudDirty = true;
    this.log(`【潮候演进】${this.tide.dayName}·${this.tide.tideTitle}。${this.tide.proverb}`);
  }
}

export let game = null;

const fixedStep = 1000 / 60;
let last = null;
let accumulator = 0;
let lastHudFrame = 0;

export function step() {
  if (!game.running || game.hud.cardOpen || game.hud.harborOpen || game.hud.mapOpen) return;
  game.frameCount++;

  // 1. 物理推进
  updateShipPhysics(game);

  // 2. 扫描器演进
  if (game.scanner.scanning) {
    game.scanner.advance(game);
  }

  // 3. 浮标漂移更新
  game.buoyMgr.update(1 / 60);

  // 4. 双视界转场插值
  game.eraCtrl.step(1 / 60);

  // 5. 记录航迹
  if (game.frameCount % 15 === 0) {
    game.worldMap.recordPosition(game.ship, game.eraCtrl.current);
  }

  // 6. 接近母港检测
  const tanmen = game.worldMap.getNode('tanmen');
  if (tanmen && Math.hypot(game.ship.x - tanmen.x, game.ship.y - tanmen.y) < tanmen.radius * 0.8) {
    if (!game.hud.harborOpen && game.frameCount > 120 && Math.hypot(game.ship.vx, game.ship.vy) < 0.6) {
      // 靠泊母港
      game.flashNotice('已停靠潭门母港，可补给粮饷淡水与祭拜妈祖。');
    }
  }
}

export function runMainLoop(now) {
  if (document.hidden) {
    last = null;
    accumulator = 0;
    requestAnimationFrame(runMainLoop);
    return;
  }

  if (last !== null) accumulator += Math.min(150, now - last);
  last = now;

  while (accumulator >= fixedStep) {
    step();
    accumulator -= fixedStep;
  }

  const refreshHud = game.hudDirty || game.frameCount - lastHudFrame >= 6 || game.scanner.scanning;
  if (refreshHud) {
    game.hud.refresh(game);
    lastHudFrame = game.frameCount;
    game.hudDirty = false;
  }

  game.renderer.render(game);
  requestAnimationFrame(runMainLoop);
}

function bindControls(g) {
  // 键盘操舵
  window.addEventListener('keydown', e => {
    g.keys[e.code] = true;

    // 热键 T: 切换双视界
    if (e.code === 'KeyT') {
      const shipScreen = g.renderer.worldToScreen(g.ship.x, g.ship.y);
      g.eraCtrl.toggle(g, shipScreen.x, shipScreen.y);
    }
    // 热键 空格: 扫描 / 锁定
    if (e.code === 'Space') {
      e.preventDefault();
      if (g.scanner.scanning) g.scanner.calibrate(g);
      else g.scanner.start(g);
    }
    // 热键 P: 撒浮子
    if (e.code === 'KeyP') {
      g.buoyMgr.deploy(g);
    }
    // 热键 M: 打开全景海图
    if (e.code === 'KeyM') {
      if (g.hud.mapOpen) g.hud.closeMapDialog();
      else g.hud.openMapDialog(g);
    }
    // 热键 1/2/3: 切换工况
    if (e.code === 'Digit1') setEngineMode(g, ENGINE_MODES.CRUISE);
    if (e.code === 'Digit2') setEngineMode(g, ENGINE_MODES.OVERDRIVE);
    if (e.code === 'Digit3') setEngineMode(g, ENGINE_MODES.SCIENCE);
  });

  window.addEventListener('keyup', e => {
    delete g.keys[e.code];
  });

  // 双视界切换按钮
  const eraBtn = document.getElementById('btn-era-toggle');
  if (eraBtn) {
    eraBtn.onclick = () => {
      const shipScreen = g.renderer.worldToScreen(g.ship.x, g.ship.y);
      g.eraCtrl.toggle(g, shipScreen.x, shipScreen.y);
    };
  }

  // 音效切换
  const soundBtn = document.getElementById('btn-sound');
  if (soundBtn) {
    soundBtn.onclick = () => g.audio.toggle();
  }

  // 动作组
  const btnScan = document.getElementById('btn-scan');
  if (btnScan) {
    btnScan.onclick = () => {
      if (g.scanner.scanning) g.scanner.calibrate(g);
      else g.scanner.start(g);
    };
  }

  const btnCalibrate = document.getElementById('calibrate');
  if (btnCalibrate) {
    btnCalibrate.onclick = () => g.scanner.calibrate(g);
  }

  const btnProbe = document.getElementById('btn-probe');
  if (btnProbe) {
    btnProbe.onclick = () => g.buoyMgr.deploy(g);
  }

  const btnMap = document.getElementById('btn-starmap');
  if (btnMap) {
    btnMap.onclick = () => g.hud.openMapDialog(g);
  }

  const btnAutopilot = document.getElementById('btn-autopilot');
  if (btnAutopilot) {
    btnAutopilot.onclick = () => {
      // 自动顺风放舟驶向当前选定的目标岛礁
      const target = g.worldMap.nodes[g.hud.targetNodeIndex];
      if (target) {
        g.ship.autopilotTarget = target;
        g.ship.angle = Math.atan2(target.y - g.ship.y, target.x - g.ship.x);
        g.log(`【顺风放舟】定准针路，自动扬帆驶往【${g.eraCtrl.isAncient ? target.ancientName : target.modernName}】。`);
      }
    };
  }

  // 主海图 Canvas 点击选定岛礁（或靠近潭门母港时打开港口面板）
  const mainCanvas = document.getElementById('gameCanvas');
  if (mainCanvas) {
    mainCanvas.addEventListener('pointerup', e => {
      if (g.hud.cardOpen || g.hud.harborOpen || g.hud.mapOpen) return;
      const deckPt = clientToDeckPoint(e.clientX, e.clientY);
      const worldPt = g.renderer.screenToWorld(deckPt.x, deckPt.y);
      let hitIdx = -1;
      let minDist = 85;
      g.worldMap.nodes.forEach((n, idx) => {
        const d = Math.hypot(n.x - worldPt.x, n.y - worldPt.y);
        if (d < Math.max(minDist, n.radius + 16)) {
          minDist = d;
          hitIdx = idx;
        }
      });
      if (hitIdx >= 0) {
        const node = g.worldMap.nodes[hitIdx];
        g.hud.targetNodeIndex = hitIdx;
        g.hudDirty = true;
        if (node.id === 'tanmen' && Math.hypot(g.ship.x - node.x, g.ship.y - node.y) < 150) {
          g.hud.openHarborDialog(g);
        } else {
          g.log(`【罗经瞄准】已标定目标【${g.eraCtrl.isAncient ? node.ancientName : node.modernName}】，点击“${g.eraCtrl.dict.autopilotBtn}”可自动巡航。`);
        }
      }
    });
  }

  // 全景海图 Canvas 点击岛礁直航
  const mapCanvas = document.getElementById('map-fullscreen-canvas');
  if (mapCanvas) {
    mapCanvas.addEventListener('pointerup', e => {
      if (!g.hud.mapOpen || !g.hud._fullMapHits) return;
      const box = getDeckElementBox(mapCanvas);
      const pt = clientToDeckPoint(e.clientX, e.clientY);
      const cx = ((pt.x - box.left) / Math.max(1, box.width)) * mapCanvas.width;
      const cy = ((pt.y - box.top) / Math.max(1, box.height)) * mapCanvas.height;
      let picked = null;
      let best = 36;
      for (const item of g.hud._fullMapHits) {
        const d = Math.hypot(item.x - cx, item.y - cy);
        if (d < best) {
          best = d;
          picked = item;
        }
      }
      if (picked) {
        g.hud.targetNodeIndex = picked.idx;
        g.ship.autopilotTarget = picked.node;
        g.ship.angle = Math.atan2(picked.node.y - g.ship.y, picked.node.x - g.ship.x);
        g.log(`【更图选针】定航【${g.eraCtrl.isAncient ? picked.node.ancientName : picked.node.modernName}】，合卷起航！`);
        g.hudDirty = true;
        g.hud.closeMapDialog();
      }
    });
  }

  // 目标岛礁切换
  document.querySelectorAll('[data-target-step]').forEach(btn => {
    btn.onclick = () => {
      const step = parseInt(btn.getAttribute('data-target-step'), 10) || 1;
      const count = g.worldMap.nodes.length;
      g.hud.targetNodeIndex = (g.hud.targetNodeIndex + step + count) % count;
      g.hudDirty = true;
    };
  });

  // 工况模式切换
  document.querySelectorAll('.mode-switch button').forEach(btn => {
    btn.onclick = () => {
      const mode = btn.getAttribute('data-reactor');
      setEngineMode(g, mode);
    };
  });

  // 潮汐滑块
  const tideSlider = document.getElementById('tide-slider');
  if (tideSlider) {
    tideSlider.oninput = () => {
      g.setTideDay(parseInt(tideSlider.value, 10));
    };
  }

  // 叙事卡交互
  const cardClose = document.getElementById('card-close');
  if (cardClose) cardClose.onclick = () => g.hud.closeDiscoveryCard();

  const choiceA = document.getElementById('choice-a');
  if (choiceA) {
    choiceA.onclick = () => {
      g.resources.drainFuel(5);
      g.resources.addScore(120);
      g.log('【投铅采捕】探底采得砗磲贝雕与深海标本，入舱保存！绩点 +120');
      g.hud.closeDiscoveryCard();
    };
  }

  const choiceB = document.getElementById('choice-b');
  if (choiceB) {
    choiceB.onclick = () => {
      g.resources.addScore(80);
      g.log('【更路考订】将此处水道浅深、翻白暗沙针位详录于卷！绩点 +80');
      g.hud.closeDiscoveryCard();
    };
  }

  // 母港与全景图弹窗
  const harborClose = document.getElementById('harbor-close');
  if (harborClose) harborClose.onclick = () => g.hud.closeHarborDialog();

  const mapClose = document.getElementById('map-close');
  if (mapClose) mapClose.onclick = () => g.hud.closeMapDialog();

  const btnBless = document.getElementById('btn-bless-matsu');
  if (btnBless) {
    btnBless.onclick = () => {
      g.resources.refuel(40);
      g.log('【妈祖祈福】香案礼拜，心神宁定，粮饷补足！');
    };
  }

  const btnRepair = document.getElementById('btn-repair-dock');
  if (btnRepair) {
    btnRepair.onclick = () => {
      g.resources.repairHull(30);
      g.log('【船坞修造】桐油蛎灰捻缝，水密性提升 30%！');
    };
  }

  // 弹窗触屏防穿透
  document.querySelectorAll('dialog').forEach(bindDialogTaps);
}

function setEngineMode(g, mode) {
  g.engineMode = mode;
  document.querySelectorAll('.mode-switch button').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-reactor') === mode);
  });
  g.hudDirty = true;
  const desc = g.eraCtrl.isAncient
    ? (mode === 'overdrive' ? '满升头帆双橹齐摇！' : mode === 'science' ? '慢橹细探水深！' : '顺季风巡航放洋。')
    : (mode === 'overdrive' ? '喷水推进满功率输出！' : mode === 'science' ? '低速多波束测绘！' : '经济巡航混动巡检。');
  g.log(`【工况变换】${desc}`);
}

async function init() {
  prepareMobileScreen();
  const canvas = document.getElementById('gameCanvas');
  game = new GameInstance();
  game.renderer = new Renderer(canvas);
  game.scanner.initWaveformCanvas(document.getElementById('waveform'));

  bindControls(game);
  bindTouchBridge(game);

  // 初始日志
  game.log('【启航】潭门草塘祖港开船。罗经端平，二十四山单双针引路！');
  game.log('更路簿有云：“自大潭过东海，用辰巽针行十更收七洲洋。”');

  const startup = document.getElementById('startup');
  if (startup) {
    setTimeout(() => {
      startup.classList.add('hidden');
    }, 300);
  }

  requestAnimationFrame(runMainLoop);
  window.ZhenluXunzong = { GameInstance, game, step, runMainLoop };
}

function boot() {
  init().catch(err => {
    console.error('初始化失败:', err);
    const msg = document.getElementById('startup-message');
    if (msg) msg.textContent = '航海系统载入异常，请刷新重试。';
    const retry = document.getElementById('startup-retry');
    if (retry) {
      retry.hidden = false;
      retry.onclick = () => location.reload();
    }
  });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
