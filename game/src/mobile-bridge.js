/**
 * mobile-bridge.js
 * 微信 WebView 与移动端触屏适配：
 * 1. 竖屏免锁屏自动 90° 横置甲板 + 旋转坐标系指针精准解算
 * 2. visualViewport 动态高度修正（消除微信顶栏/底栏遮挡）
 * 3. 虚拟操舵摇杆、折叠详情抽屉、日志开关与首次触摸自动唤醒 Web Audio
 */

export const touchBridge =
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0 ||
  matchMedia('(hover:none),(pointer:coarse)').matches ||
  /MicroMessenger|Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

export const isPortraitRotated = () =>
  document.documentElement.classList.contains('portrait-rotated');

/**
 * 将浏览器物理 clientX/clientY 转换为 #deck-shell 内部逻辑坐标 (x, y)
 * 自动兼容正常横屏与 90° 顺时针旋转后的竖屏甲板
 */
export function clientToDeckPoint(clientX, clientY) {
  const shell = document.getElementById('deck-shell');
  if (!shell) return { x: clientX, y: clientY };
  const rect = shell.getBoundingClientRect();
  if (isPortraitRotated()) {
    // 顺时针旋转 90° 后：屏幕纵向 (top->bottom) 对应甲板横向 (+X)，屏幕横向 (right->left) 对应甲板纵向 (+Y)
    return {
      x: clientY - rect.top,
      y: rect.right - clientX
    };
  }
  return {
    x: clientX - rect.left,
    y: clientY - rect.top
  };
}

/**
 * 获取任意元素在 #deck-shell 逻辑坐标系中的矩形包围盒
 */
export function getDeckElementBox(el) {
  const shell = document.getElementById('deck-shell');
  const r = el.getBoundingClientRect();
  if (!shell) return { left: r.left, top: r.top, width: r.width, height: r.height };
  const sr = shell.getBoundingClientRect();
  if (isPortraitRotated()) {
    return {
      left: r.top - sr.top,
      top: sr.right - r.right,
      width: r.height,
      height: r.width
    };
  }
  return {
    left: r.left - sr.left,
    top: r.top - sr.top,
    width: r.width,
    height: r.height
  };
}

export function prepareMobileScreen() {
  const root = document.documentElement;
  root.classList.toggle('touch', touchBridge);

  const viewport = window.visualViewport;
  const fit = () => {
    if (viewport && Math.abs((viewport.scale || 1) - 1) > 0.02) return;
    const vw = Math.round((viewport && viewport.width) || window.innerWidth || root.clientWidth || 800);
    const vh = Math.round((viewport && viewport.height) || window.innerHeight || root.clientHeight || 450);
    if (vw < 10 || vh < 10) return;

    root.style.setProperty('--view-w', `${vw}px`);
    root.style.setProperty('--view-h', `${vh}px`);

    const rotateDeck = touchBridge && vh > vw;
    root.classList.toggle('portrait-rotated', rotateDeck);
    if (rotateDeck) {
      root.style.setProperty('--deck-w', `${vh}px`);
      root.style.setProperty('--deck-h', `${vw}px`);
    } else {
      root.style.setProperty('--deck-w', `${vw}px`);
      root.style.setProperty('--deck-h', `${vh}px`);
    }
  };

  // 为所有弹窗统一使用容器内安全开关（兼容 CSS transform 旋转容器与旧版 WebView）
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.showModal = function () {
      this.setAttribute('open', '');
      this.classList.add('dialog-fallback');
      const shell = document.getElementById('deck-shell');
      if (shell) shell.classList.add('dialog-backdrop-active');
    };
    dialog.close = function () {
      this.removeAttribute('open');
      this.classList.remove('dialog-fallback');
      const anyOpen = document.querySelector('dialog[open]');
      const shell = document.getElementById('deck-shell');
      if (!anyOpen && shell) shell.classList.remove('dialog-backdrop-active');
    };
  }

  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('pageshow', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 120));
  if (viewport) viewport.addEventListener('resize', fit);

  // 兼容微信 JSBridge 准备完毕后解锁音频
  document.addEventListener('WeixinJSBridgeReady', () => {
    window.dispatchEvent(new Event('resize'));
  }, false);
}

export function bindTouchBridge(game) {
  const by = id => document.getElementById(id);

  // 触屏抽屉开关（桌面与触屏皆可安全绑定）
  const deckToggle = by('deck-toggle');
  if (deckToggle) {
    deckToggle.onclick = () => {
      const open = document.body.getAttribute('data-instruments') === 'open';
      if (open) {
        document.body.removeAttribute('data-instruments');
        deckToggle.setAttribute('aria-expanded', 'false');
        deckToggle.textContent = '展开舱面详情';
      } else {
        document.body.setAttribute('data-instruments', 'open');
        deckToggle.setAttribute('aria-expanded', 'true');
        deckToggle.textContent = '收起舱面详情';
      }
    };
    deckToggle.textContent = '展开舱面详情';
  }

  if (!touchBridge) return;

  // 首次触摸自动解锁 Web Audio 上下文（微信 iOS 必须由用户手势触发 resume）
  const unlockAudioOnce = () => {
    if (game.audio) game.audio.unlockOnGesture();
  };
  window.addEventListener('touchstart', unlockAudioOnce, { passive: true, once: true });
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true, once: true });

  const stick = by('stick');
  const knob = by('stick-knob');
  const boost = by('t-boost');

  let helmPointer = null;

  const clear = () => {
    helmPointer = null;
    delete game.keys.helm;
    delete game.keys.Boost;
    if (knob) {
      knob.style.left = '50%';
      knob.style.top = '50%';
    }
    if (boost) boost.setAttribute('aria-pressed', 'false');
  };

  const free = () =>
    game.running && !game.hud.cardOpen && !game.hud.harborOpen && !game.hud.mapOpen;

  const steerAt = (clientX, clientY) => {
    if (!free() || !stick || !knob) return clear();
    const box = getDeckElementBox(stick);
    const pt = clientToDeckPoint(clientX, clientY);
    const x = ((pt.x - box.left) / Math.max(1, box.width)) * 2 - 1;
    const y = ((pt.y - box.top) / Math.max(1, box.height)) * 2 - 1;
    const distance = Math.hypot(x, y);
    const travel = Math.max(1, distance);

    knob.style.left = `${50 + (32 * x) / travel}%`;
    knob.style.top = `${50 + (32 * y) / travel}%`;

    const power = Math.min(1, Math.max(0, (distance - 0.08) / 0.78));
    game.keys.helm = power > 0
      ? { x: (x / distance) * power, y: (y / distance) * power, power }
      : { x: 0, y: 0, power: 0 };
  };

  if (stick) {
    stick.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
    if (window.PointerEvent) {
      stick.onpointerdown = e => {
        if (helmPointer !== null || !free()) return;
        e.preventDefault();
        helmPointer = e.pointerId;
        if (stick.setPointerCapture) {
          try { stick.setPointerCapture(e.pointerId); } catch {}
        }
        steerAt(e.clientX, e.clientY);
      };
      stick.onpointermove = e => {
        if (e.pointerId === helmPointer) steerAt(e.clientX, e.clientY);
      };
      const releaseHelm = e => {
        if (e.pointerId !== helmPointer) return;
        helmPointer = null;
        if (game.keys.helm) game.keys.helm = { x: 0, y: 0, power: 0 };
        if (knob) {
          knob.style.left = '50%';
          knob.style.top = '50%';
        }
      };
      stick.onpointerup = releaseHelm;
      stick.onpointercancel = releaseHelm;
    } else {
      // 极老款 WebView Touch Events 兜底
      stick.addEventListener('touchstart', e => {
        if (!free() || !e.changedTouches.length) return;
        const t = e.changedTouches[0];
        helmPointer = t.identifier;
        steerAt(t.clientX, t.clientY);
      }, { passive: false });
      stick.addEventListener('touchmove', e => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === helmPointer) {
            e.preventDefault();
            steerAt(t.clientX, t.clientY);
          }
        }
      }, { passive: false });
      const endTouch = e => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === helmPointer) clear();
        }
      };
      stick.addEventListener('touchend', endTouch);
      stick.addEventListener('touchcancel', endTouch);
    }
  }

  // 辅助按键绑定
  if (boost) {
    boost.onpointerdown = e => {
      e.preventDefault();
      game.keys.Boost = true;
      boost.setAttribute('aria-pressed', 'true');
    };
    boost.onpointerup = boost.onpointercancel = () => {
      game.keys.Boost = false;
      boost.setAttribute('aria-pressed', 'false');
    };
  }

  const tScan = by('t-scan');
  if (tScan) {
    tScan.onclick = () => {
      if (game.scanner.scanning) game.scanner.calibrate(game);
      else game.scanner.start(game);
    };
  }

  const tProbe = by('t-probe');
  if (tProbe) {
    tProbe.onclick = () => game.buoyMgr.deploy(game);
  }

  const tEra = by('t-era');
  if (tEra) {
    tEra.onclick = () => {
      const shipScreen = game.renderer.worldToScreen(game.ship.x, game.ship.y);
      game.eraCtrl.toggle(game, shipScreen.x, shipScreen.y);
    };
  }

  const logToggle = by('log-toggle');
  if (logToggle) {
    logToggle.onclick = () => {
      const open = document.body.getAttribute('data-logs') === 'open';
      if (open) {
        document.body.removeAttribute('data-logs');
        logToggle.setAttribute('aria-expanded', 'false');
      } else {
        document.body.setAttribute('data-logs', 'open');
        logToggle.setAttribute('aria-expanded', 'true');
      }
    };
  }
}
