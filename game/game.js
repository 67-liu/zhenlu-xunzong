import { EraController } from './src/era-theme.js';
import { computeLunarTide } from './src/compass-tide.js';
import { WorldMap } from './src/world-map.js';
import { Resources } from './src/resources.js';
import { updateShipPhysics, ENGINE_MODES, limitToSea } from './src/physics.js';
import { Renderer } from './src/renderer.js';
import { Scanner } from './src/scanner.js';
import { BuoyManager } from './src/buoys.js';
import { HUD } from './src/hud.js';
import { GameAudio } from './src/audio.js';
import {
  prepareMobileScreen,
  bindTouchBridge,
  clientToDeckPoint,
  getDeckElementBox
} from './src/mobile-bridge.js';
import { bindDialogTaps } from './src/pointer-input.js';

export class GameInstance {
  constructor() {
    this.eraCtrl = new EraController();
    this.worldMap = new WorldMap();
    this.resources = new Resources();
    this.scanner = new Scanner();
    this.buoyMgr = new BuoyManager();
    this.buoys = this.buoyMgr.buoys;
    this.audio = new GameAudio();
    this.hud = new HUD();
    this.renderer = null;
    this.ship = { x: 300, y: 240, vx: 0, vy: 0, angle: 0.8, speedKnots: 0, wake: [] };
    this.lunarDay = 0;
    this.tide = computeLunarTide(0);
    this.engineMode = ENGINE_MODES.CRUISE;
    this.keys = {};
    this.running = true;
    this.frameCount = 0;
    this.hudDirty = true;
    this.inHarbor = true;
  }
  log(message) {
    this.hud.addLogEntry(message, Math.floor(this.resources.day));
    this.hudDirty = true;
  }
  flashNotice(text) {
    const notice = this.hud.el['impact-notice'];
    if (!notice.hidden && notice.textContent === text) return;
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => {
      notice.hidden = true;
    }, 2600);
  }
  flashLock() {
    const shell = this.hud.el['deck-shell'];
    shell.classList.remove('lock-flash');
    void shell.offsetWidth;
    shell.classList.add('lock-flash');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => shell.classList.remove('lock-flash'), 350);
  }
  setCourse(target) {
    this.ship.autopilotTarget = target;
    const name = this.eraCtrl.isAncient ? target.ancientName : target.modernName;
    this.log('【定航】驶向' + name + '。');
    this.hudDirty = true;
  }
  setTideDay(day) {
    this.lunarDay = day;
    this.tide = computeLunarTide(day);
    this.log('【潮候演进】' + this.tide.dayName + '·' + this.tide.tideTitle + '。' + this.tide.proverb);
  }
}
export let game = null;
const fixedStep = 1000 / 60;
let last = null,
  accumulator = 0,
  lastHudFrame = 0;

export function step() {
  game.eraCtrl.step(1 / 60);
  if (!game.running || game.hud.overlayOpen) return;
  game.frameCount++;
  updateShipPhysics(game);
  if (game.scanner.scanning) game.scanner.advance(game);
  game.buoyMgr.update(1 / 60);
  if (game.frameCount % 15 === 0) game.worldMap.recordPosition(game.ship, game.eraCtrl.current);
  const port = game.worldMap.getNode('tanmen');
  const nearby = Math.hypot(game.ship.x - port.x, game.ship.y - port.y) < port.radius * 0.8;
  if (nearby && !game.inHarbor && game.frameCount > 120)
    game.flashNotice('已进入潭门港湾，点选母港可修整补给。');
  game.inHarbor = nearby;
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
  if (game.hudDirty || game.frameCount - lastHudFrame >= 6) {
    game.hud.refresh(game);
    lastHudFrame = game.frameCount;
    game.hudDirty = false;
  }
  if (game.scanner.scanning && !game.hud.overlayOpen) game.scanner.drawWaveform(game.eraCtrl.isAncient);
  game.renderer.render(game, now);
  requestAnimationFrame(runMainLoop);
}

function setEngineMode(g, mode) {
  g.engineMode = mode;
  for (const btn of document.querySelectorAll('[data-reactor]')) {
    const active = btn.dataset.reactor === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  const text = document.querySelector('[data-reactor="' + mode + '"]').textContent;
  g.log('【工况变换】' + text + '。');
}

function modalKeys(g, e) {
  const hud = g.hud;
  if (e.code === 'Tab') {
    const items = Array.from(
      hud.activeDialog.querySelectorAll('button:not([disabled]),input,summary')
    ).filter((el) => el.getClientRects().length);
    if (items.length) {
      const idx = items.indexOf(document.activeElement);
      items[(idx + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus({ preventScroll: true });
    }
    e.preventDefault();
    return;
  }
  if (e.repeat) return;
  if (e.code === 'Escape' || (e.code === 'KeyM' && hud.mapOpen)) {
    e.preventDefault();
    if (hud.cardOpen) hud.closeDiscoveryCard();
    else hud.dismiss();
  } else if (e.code === 'KeyR' && hud.reportOpen) {
    e.preventDefault();
    location.reload();
  }
}

function bindControls(g) {
  const hud = g.hud,
    el = hud.el,
    r = g.renderer;
  const toggle = () => {
    if (!hud.overlayOpen) g.eraCtrl.toggle(g);
  };
  const observe = () => {
    if (!hud.overlayOpen) {
      if (g.scanner.scanning) g.scanner.calibrate(g);
      else g.scanner.start(g);
    }
  };
  const deploy = () => {
    if (!hud.overlayOpen) g.buoyMgr.deploy(g);
  };
  const openMap = () => hud.openMapDialog(g);
  const moves = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowLeft',
    'ArrowDown',
    'ArrowRight',
    'ShiftLeft',
    'ShiftRight'
  ]);
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (hud.overlayOpen) {
      modalKeys(g, e);
      return;
    }
    if (e.code === 'Tab' && e.shiftKey) return;
    if (e.target.tagName === 'INPUT' && e.code !== 'Tab') return;
    if (moves.has(e.code)) {
      g.keys[e.code] = true;
      if (e.code.startsWith('Arrow')) e.preventDefault();
      return;
    }
    if (e.repeat) {
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      return;
    }
    switch (e.code) {
      case 'KeyT':
      case 'Tab':
        e.preventDefault();
        toggle();
        break;
      case 'Space':
        e.preventDefault();
        observe();
        break;
      case 'KeyP':
        deploy();
        break;
      case 'KeyM':
        e.preventDefault();
        openMap();
        break;
      case 'Digit1':
        setEngineMode(g, ENGINE_MODES.CRUISE);
        break;
      case 'Digit2':
        setEngineMode(g, ENGINE_MODES.OVERDRIVE);
        break;
      case 'Digit3':
        setEngineMode(g, ENGINE_MODES.SCIENCE);
        break;
    }
  });
  window.addEventListener('keyup', (e) => {
    delete g.keys[e.code];
  });
  window.addEventListener('blur', () => {
    g.keys = {};
    r.clearHover();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) g.keys = {};
  });
  el['btn-era-toggle'].onclick = toggle;
  el['btn-scan'].onclick = observe;
  el.calibrate.onclick = observe;
  el['btn-probe'].onclick = deploy;
  el['btn-starmap'].onclick = openMap;
  el['btn-autopilot'].onclick = () => g.setCourse(g.worldMap.nodes[hud.targetNodeIndex]);
  el['btn-sound'].onclick = () => {
    g.audio.toggle();
    g.hudDirty = true;
  };
  for (const btn of document.querySelectorAll('[data-target-step]'))
    btn.onclick = () => {
      const count = g.worldMap.nodes.length;
      hud.targetNodeIndex = (hud.targetNodeIndex + Number(btn.dataset.targetStep) + count) % count;
      g.hudDirty = true;
    };
  for (const btn of document.querySelectorAll('[data-reactor]'))
    btn.onclick = () => setEngineMode(g, btn.dataset.reactor);
  el['tide-slider'].oninput = (e) => g.setTideDay(Number(e.target.value));
  const main = el.gameCanvas;
  main.addEventListener(
    'wheel',
    (e) => {
      if (hud.overlayOpen) return;
      e.preventDefault();
      r.changeZoom(e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.view.h : 1));
    },
    { passive: false }
  );
  main.onpointermove = (e) => {
    if (e.pointerType !== 'touch' && !hud.overlayOpen)
      r.pointer = clientToDeckPoint(e.clientX, e.clientY);
  };
  main.onpointerleave = () => r.clearHover();
  let down = null;
  main.onpointerdown = (e) => {
    down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
  };
  main.onpointercancel = () => {
    down = null;
    r.clearHover();
  };
  main.onclick = (e) => {
    const press = down;
    down = null;
    if (
      hud.overlayOpen ||
      e.button !== 0 ||
      (window.PointerEvent && !press) ||
      (press && Math.hypot(press.x - e.clientX, press.y - e.clientY) > 12)
    )
      return;
    const pt = clientToDeckPoint(e.clientX, e.clientY),
      world = r.screenToWorld(pt.x, pt.y);
    const n = r.pickNode(g.worldMap, world);
    if (n) {
      hud.targetNodeIndex = g.worldMap.nodes.indexOf(n);
      g.hudDirty = true;
      if (n.id === 'tanmen' && Math.hypot(g.ship.x - n.x, g.ship.y - n.y) < 150) hud.openHarborDialog(g);
      else g.flashNotice('已选 ' + (g.eraCtrl.isAncient ? n.ancientName : n.modernName));
    } else if (r.chart.onMainland(world.x, world.y)) {
      g.flashNotice('请在海面点选航点。');
    } else {
      r.markWater(world.x, world.y);
      const target = limitToSea(world.x, world.y);
      g.setCourse({ ...target, waypoint: true, ancientName: '所标水域', modernName: '自定航点' });
    }
  };
  const map = el['map-fullscreen-canvas'];
  map.onclick = (e) => {
    if (!hud.mapOpen || !hud._fullMapHits || e.button !== 0) return;
    const box = getDeckElementBox(map),
      p = clientToDeckPoint(e.clientX, e.clientY);
    const x = ((p.x - box.left) * map.width) / box.width,
      y = ((p.y - box.top) * map.height) / box.height;
    let best = 26,
      picked = null;
    for (const hit of hud._fullMapHits) {
      const d = Math.hypot(hit.x - x, hit.y - y);
      if (d < best) {
        best = d;
        picked = hit;
      }
    }
    if (picked) hud.pickMapTarget(g, picked.idx);
  };
  el['card-close'].onclick = () => hud.closeDiscoveryCard();
  el['choice-a'].onclick = () => {
    if (!hud.cardOpen) return;
    g.resources.drainFuel(5);
    g.resources.addScore(120);
    g.log('【投铅采样】入舱保存，绩点 +120。');
    hud.closeDiscoveryCard();
  };
  el['choice-b'].onclick = () => {
    if (!hud.cardOpen) return;
    g.resources.addScore(80);
    g.log('【更路考订】将此处水道详录入卷，绩点 +80。');
    hud.closeDiscoveryCard();
  };
  el['harbor-close'].onclick = () => hud.closeHarborDialog();
  el['map-close'].onclick = () => hud.closeMapDialog();
  el['report-close'].onclick = () => hud.dismiss();
  el['report-badge'].onclick = () => hud.showReport(g);
  el.relaunch.onclick = () => location.reload();
  el['btn-bless-matsu'].onclick = () => {
    g.resources.refuel(40);
    hud.setText('harbor-receipt', '补给完成 · 现有 ' + Math.round(g.resources.fuel) + '%');
    g.log('【港口补给】粮饷淡水补足。');
  };
  el['btn-repair-dock'].onclick = () => {
    g.resources.repairHull(30);
    hud.setText('harbor-receipt', '检修完成 · 船体 ' + Math.round(g.resources.hull) + '%');
    g.log('【船坞维护】船体修整完毕。');
  };
  bindDialogTaps(el['deck-shell']);
}

function boot() {
  try {
    prepareMobileScreen();
    game = new GameInstance();
    game.renderer = new Renderer(game.hud.el.gameCanvas, game.worldMap);
    game.scanner.initWaveformCanvas(game.hud.el.waveform);
    bindControls(game);
    bindTouchBridge(game);
    game.log('【启航】潭门草塘祖港开船。罗经端平，二十四山单双针引路。');
    game.log('“自大潭过东海，用辰巽针行十更收七洲洋。”');
    game.hud.refresh(game);
    game.renderer.render(game);
    game.hud.el.startup.hidden = true;
    window.ZhenluXunzong = { GameInstance, game, step, runMainLoop };
    requestAnimationFrame(runMainLoop);
  } catch (err) {
    console.error('航海系统载入异常', err);
    document.getElementById('startup-message').textContent = '航海系统载入异常，请重新载入。';
    const retry = document.getElementById('startup-retry');
    retry.hidden = false;
    retry.onclick = () => location.reload();
  }
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
