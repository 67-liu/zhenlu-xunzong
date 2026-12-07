// WeChat WebView (Android X5/Blink & iOS WKWebView) compatibility verification for 《针路寻踪》
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require(require.resolve('playwright-core', {
  paths: [__dirname, path.resolve(__dirname, '../../promo-shots')]
}));

const entry = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

async function testWeChatHandset(engine, agent) {
  const browser = await engine.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: portrait,
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: agent,
      offline: true
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.goto(entry);
    await page.waitForFunction(() => window.ZhenluXunzong && window.ZhenluXunzong.game && window.ZhenluXunzong.game.frameCount > 8);

    // 1. 竖屏直开不弹窗锁死，甲板自动 90° 横置为 844x390
    const layout = await page.evaluate(() => {
      const root = document.documentElement;
      const shell = document.getElementById('deck-shell');
      const canvas = document.getElementById('gameCanvas');
      return {
        isTouch: root.classList.contains('touch'),
        isRotated: root.classList.contains('portrait-rotated'),
        orientationBlocked: document.getElementById('orientation-screen').hasAttribute('open'),
        shellW: shell.clientWidth,
        shellH: shell.clientHeight,
        canvasW: canvas.width,
        canvasH: canvas.height
      };
    });
    assert.equal(layout.isTouch, true, 'WeChat mobile must activate .touch mode');
    assert.equal(layout.isRotated, true, 'Portrait WeChat must auto-rotate deck-shell');
    assert.equal(layout.orientationBlocked, false, 'Must NOT block play with orientation modal');
    assert.equal(layout.shellW, 844);
    assert.equal(layout.shellH, 390);
    assert.ok(layout.canvasW >= 844 * 2 && layout.canvasH >= 390 * 2, 'High-DPI Retina backing store required');

    // 辅助函数：按元素真实屏幕包围盒中心点击（兼容旋转后的物理屏幕坐标）
    async function tapPhysical(selector, fx = 0.5, fy = 0.5) {
      const pt = await page.locator(selector).evaluate((el, [rx, ry]) => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width * rx, r.top + r.height * ry];
      }, [fx, fy]);
      await page.touchscreen.tap(pt[0], pt[1]);
    }

    // 2. 验证旋转坐标系下虚拟摇杆推舵方向准确性：向甲板上方推舵（屏幕物理右侧）应使船向上 (-Y) 航行
    await page.evaluate(() => {
      document.getElementById('stick').addEventListener('pointerdown', () => {
        const g = window.ZhenluXunzong.game;
        g.ship.vx = 0; g.ship.vy = 0;
        const startY = g.ship.y;
        for (let i = 0; i < 8; i++) window.ZhenluXunzong.step();
        window.__dyUp = g.ship.y - startY;
      }, { once: true });
    });
    // 在旋转 90° 的元素里，getBoundingClientRect().right 对应甲板顶部 (deck top)
    await tapPhysical('#stick', 0.88, 0.5);
    const dyUp = await page.evaluate(() => window.__dyUp);
    assert.ok(dyUp < -0.2, `Pushing deck-up in portrait-rotated mode must move ship -Y (got ${dyUp})`);

    // 3. 验证一键古今双视界切换 (T / 触屏古今按钮)
    const eraBefore = await page.evaluate(() => document.documentElement.getAttribute('data-era'));
    assert.equal(eraBefore, 'ancient');
    await tapPhysical('#t-era');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-era') === 'modern');

    // 4. 验证全景海图弹窗在旋转容器内正常打开与选点合卷
    await tapPhysical('#btn-starmap');
    await page.waitForFunction(() => window.ZhenluXunzong.game.hud.mapOpen === true);
    const chartTap = await page.evaluate(() => {
      const c = document.getElementById('map-fullscreen-canvas');
      const box = c.getBoundingClientRect();
      const station = window.ZhenluXunzong.game.hud._fullMapHits[5];
      return [box.right - station.y / c.height * box.width, box.top + station.x / c.width * box.height];
    });
    await page.touchscreen.tap(...chartTap);
    await page.waitForFunction(() => !window.ZhenluXunzong.game.hud.mapOpen);
    assert.equal(await page.locator('#target-id').innerText(), '[NM-06]');
    await tapPhysical('#btn-starmap');
    await page.waitForFunction(() => window.ZhenluXunzong.game.hud.mapOpen);
    await tapPhysical('#route-target-list li:nth-child(4)');
    await page.waitForFunction(() => window.ZhenluXunzong.game.hud.mapOpen === false);
    const targetCode = await page.evaluate(() => document.getElementById('target-id').textContent);
    assert.equal(targetCode, '[NM-04]');

    // 5. 验证旋转手机到原生横屏时状态无损切换
    await page.setViewportSize(landscape);
    await page.waitForFunction(() => !document.documentElement.classList.contains('portrait-rotated'));
    await tapPhysical('#btn-era-toggle');
    await page.waitForFunction(() => document.documentElement.getAttribute('data-era') === 'ancient');

    // 触屏观测、档案合卷及浮标必须只响应一次物理轻触。
    await page.evaluate(() => {
      const api = window.ZhenluXunzong;
      for (let i = 0; i < 1600 && api.game.ship.autopilotTarget; i++) api.step();
    });
    await tapPhysical('#t-scan');
    await page.locator('#scan-progress').waitFor();
    await page.evaluate(() => {
      const api = window.ZhenluXunzong;
      for (let i = 0; i < 250 && api.game.scanner.scanning; i++) api.step();
    });
    await page.locator('#discovery-card').waitFor();
    const beforeChoice = await page.evaluate(() => window.ZhenluXunzong.game.resources.score);
    await page.locator('#choice-b').scrollIntoViewIfNeeded();
    await tapPhysical('#choice-b');
    await page.waitForFunction(() => !window.ZhenluXunzong.game.hud.cardOpen);
    await tapPhysical('#t-probe');
    await page.waitForFunction(() => window.ZhenluXunzong.game.buoys.length === 1);
    assert.equal(await page.evaluate(() => window.ZhenluXunzong.game.resources.score), beforeChoice + 80 + 25);
    assert.equal(await page.locator('#scan-progress').isVisible(), false);

    assert.deepEqual(errors, [], `Page errors detected: ${errors.join('; ')}`);
    console.log(`[PASS] ${engine.name()} offline WeChat simulation: rotation, Retina canvas, steering, dual-era scan, full map, archive choice and buoy tap.`);
  } finally {
    await browser.close();
  }
}

(async () => {
  const androidWeChatUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A.240205.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 XWEB/1160083 MMWEBSDK/20240404 MicroMessenger/8.0.49.2600 NetType/WIFI Language/zh_CN ABI/arm64';
  const iosWeChatUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18003137) NetType/WIFI Language/zh_CN';

  await testWeChatHandset(chromium, androidWeChatUA);
  await testWeChatHandset(webkit, iosWeChatUA);
})();
