// Run the bundled file offline. Only the existing fixed-step clock is accelerated.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(
  require.resolve('playwright-core', {
    paths: [__dirname, path.resolve(__dirname, '../../promo-shots')]
  })
);
const entry = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function buttonContrast(page, minima, era) {
  const weakest = await page.evaluate(() => {
    function color(css) {
      const channels = css.match(/[\d.]+/g).map(Number);
      return { rgb: channels.slice(0, 3), alpha: channels.length === 4 ? channels[3] : 1 };
    }
    function backing(el) {
      if (!el) return [255, 255, 255];
      const bg = color(getComputedStyle(el).backgroundColor);
      if (bg.alpha === 1) return bg.rgb;
      const under = backing(el.parentElement);
      return bg.rgb.map((v, i) => v * bg.alpha + under[i] * (1 - bg.alpha));
    }
    function luminance(rgb) {
      const c = rgb
        .map((v) => v / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
    }
    let result = { ratio: Infinity };
    for (const btn of document.querySelectorAll('button')) {
      const text = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT);
      while (text.nextNode()) {
        const node = text.currentNode,
          el = node.parentElement;
        if (!node.textContent.trim() || !el.getClientRects().length) continue;
        const fg = luminance(color(getComputedStyle(el).color).rgb),
          bg = luminance(backing(el));
        const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        if (ratio < result.ratio) result = { ratio, control: btn.id || btn.textContent.trim() };
      }
    }
    return result;
  });
  assert.ok(weakest.ratio >= 4.5, JSON.stringify(weakest));
  if (!minima[era] || weakest.ratio < minima[era].ratio) minima[era] = weakest;
}
async function main() {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, offline: true });
    // A hybrid laptop with a mouse as its primary pointer must still start with a clear deck.
    await context.addInitScript(() =>
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 })
    );
    const page = await context.newPage();
    const errors = [],
      requests = [],
      minima = {};
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('request', (req) => {
      if (/^https?:/.test(req.url())) requests.push(req.url());
    });
    await page.goto(entry);
    const ready = () => page.waitForFunction(() => window.ZhenluXunzong?.game?.frameCount > 3);
    await ready();
    const by = (id) => page.locator('#' + id);
    const get = (fn) => page.evaluate(fn);
    const flag = async (id) => by(id).isVisible();
    assert.equal(await flag('touch-controls'), false);
    assert.equal(await flag('scan-progress'), false);
    assert.equal(await flag('voyage-report'), false);
    assert.equal(await flag('helm-keys'), true);
    await buttonContrast(page, minima, 'ancient');
    await page.locator('[data-target-step="1"]').click();
    await page.waitForFunction(() => document.getElementById('target-id').textContent === '[NM-03]');
    await page.locator('[data-target-step="-1"]').click();
    await page.waitForFunction(() => document.getElementById('target-id').textContent === '[NM-02]');
    await by('log-toggle').click();
    assert.ok(await flag('log-content'));
    await by('log-toggle').click();
    const q = await get(() => {
      const g = ZhenluXunzong.game,
        n = g.worldMap.nodes[1];
      return g.renderer.worldToScreen(n.x, n.y);
    });
    await page.mouse.move(q.x, q.y);
    await by('chart-tooltip').waitFor();
    assert.match(await by('chart-tooltip').innerText(), /海里.*针/);
    const mid = await get(() => {
      const g = ZhenluXunzong.game,
        r = g.worldMap.plannedRoutes[0];
      return g.renderer.worldToScreen((r.from.x + r.to.x) / 2, (r.from.y + r.to.y) / 2);
    });
    await page.mouse.move(mid.x, mid.y);
    await page.waitForFunction(
      () => ZhenluXunzong.game.renderer.hoverRoute === ZhenluXunzong.game.worldMap.plannedRoutes[0]
    );
    const oldScale = await get(() => ZhenluXunzong.game.renderer.camera.scale);
    await page.mouse.wheel(0, -240);
    await page.waitForFunction((s) => ZhenluXunzong.game.renderer.camera.scale > s * 1.2, oldScale);
    assert.ok(
      await get(() => {
        const r = ZhenluXunzong.game.renderer,
          n = ZhenluXunzong.game.worldMap.nodes[1],
          p = r.worldToScreen(n.x, n.y),
          w = r.screenToWorld(p.x, p.y);
        return Math.hypot(w.x - n.x, w.y - n.y) < 0.000001;
      })
    );
    await page.keyboard.press('Tab');
    await page.waitForFunction(
      () =>
        ZhenluXunzong.game.eraCtrl.current === 'modern' && !ZhenluXunzong.game.eraCtrl.transition.active
    );
    assert.equal(await get(() => ZhenluXunzong.game.eraCtrl.transition.duration), 0.5);
    await buttonContrast(page, minima, 'modern');
    await page.keyboard.press('KeyT');
    await page.waitForFunction(
      () => ZhenluXunzong.game.eraCtrl.isAncient && !ZhenluXunzong.game.eraCtrl.transition.active
    );
    // Turning towards an empty tap goes through the autopilot's existing turn-rate limiter.
    const water = await get(() => {
      const g = ZhenluXunzong.game;
      return g.renderer.worldToScreen(g.ship.x - 118, g.ship.y + 87);
    });
    await page.mouse.click(water.x, water.y);
    assert.ok(
      await get(
        () =>
          ZhenluXunzong.game.ship.autopilotTarget?.waypoint &&
          ZhenluXunzong.game.renderer.ripples.length > 0
      )
    );
    await page.keyboard.down('KeyW');
    await get(() => {
      for (let i = 0; i < 5; i++) ZhenluXunzong.step();
    });
    await page.keyboard.up('KeyW');
    assert.equal(await get(() => ZhenluXunzong.game.ship.autopilotTarget), null);

    await by('touch-mode').click();
    assert.ok(await flag('stick'));
    assert.equal(await flag('helm-keys'), false);
    await buttonContrast(page, minima, 'ancient');
    await by('t-era').click();
    await buttonContrast(page, minima, 'modern');
    const startScore = await get(() => ZhenluXunzong.game.resources.score);
    await by('t-probe').click();
    for (let i = 0; i < 8; i++) await page.keyboard.press('KeyP');
    assert.deepEqual(
      await get(() => [ZhenluXunzong.game.buoys.length, ZhenluXunzong.game.resources.score]),
      [8, startScore + 9 * 25]
    );
    await by('touch-mode').click();
    await by('btn-era-toggle').click();
    await by('mode-overdrive').click();
    assert.equal(await get(() => ZhenluXunzong.game.engineMode), 'overdrive');
    await page.keyboard.press('Digit3');
    assert.equal(await get(() => ZhenluXunzong.game.engineMode), 'science');
    await by('mode-cruise').click();
    await by('tide-slider').press('Home');
    for (let i = 0; i < 7; i++) await by('tide-slider').press('ArrowRight');
    assert.equal(await get(() => ZhenluXunzong.game.tide.shoalPassable), false);
    await by('tide-slider').press('Home');

    const port = await get(() => {
      const g = ZhenluXunzong.game,
        n = g.worldMap.nodes[0];
      return g.renderer.worldToScreen(n.x, n.y);
    });
    await page.mouse.click(port.x, port.y);
    await by('harbor-dialog').waitFor();
    await by('btn-bless-matsu').click();
    await by('btn-repair-dock').click();
    assert.equal(await get(() => ZhenluXunzong.game.resources.fuel), 100);
    await buttonContrast(page, minima, 'ancient');
    await page.keyboard.press('Escape');
    await page.keyboard.press('KeyM');
    await by('map-dialog').waitFor();
    await buttonContrast(page, minima, 'ancient');
    const paused = await get(() => ZhenluXunzong.game.frameCount);
    await page.keyboard.press('KeyP');
    await page.keyboard.press('Tab');
    assert.ok(await get(() => document.querySelector('#map-dialog').contains(document.activeElement)));
    assert.equal(await get(() => ZhenluXunzong.game.frameCount), paused);
    await page.keyboard.press('KeyM');
    assert.equal(await flag('map-dialog'), false);
    let expected = startScore + 225;

    for (let i = 1; i < 8; i++) {
      if (i % 2 === 0) await by('btn-era-toggle').click();
      const modern = await get(() => !ZhenluXunzong.game.eraCtrl.isAncient),
        era = modern ? 'modern' : 'ancient';
      await by('btn-starmap').click();
      await by('map-dialog').waitFor();
      if (i === 1) {
        const target = await get(() => {
          const g = ZhenluXunzong.game,
            c = document.querySelector('#map-fullscreen-canvas'),
            r = c.getBoundingClientRect(),
            hit = g.hud._fullMapHits[1];
          return { x: r.left + (hit.x * r.width) / c.width, y: r.top + (hit.y * r.height) / c.height };
        });
        await page.mouse.click(target.x, target.y);
      } else await page.locator('#route-target-list button').nth(i).click();
      assert.equal(await get(() => ZhenluXunzong.game.hud.targetNodeIndex), i);
      await by('btn-autopilot').click();
      const arrived = await get(() => {
        const api = ZhenluXunzong,
          g = api.game,
          n = g.worldMap.nodes[g.hud.targetNodeIndex];
        for (let j = 0; j < 4000 && g.ship.autopilotTarget; j++) api.step();
        return Math.hypot(g.ship.x - n.x, g.ship.y - n.y);
      });
      assert.ok(arrived < 70, 'Autopilot arrival distance ' + arrived);
      await page.keyboard.press('Space');
      await by('scan-progress').waitFor();
      await buttonContrast(page, minima, era);
      const auto = i === 3;
      if (i === 1) {
        await get(() => {
          const a = ZhenluXunzong,
            s = a.game.scanner;
          for (let j = 0; j < 70 && s.inBand; j++) a.step();
          document.getElementById('calibrate').click();
        });
        assert.ok(await get(() => ZhenluXunzong.game.scanner.scanning));
        assert.equal(await get(() => ZhenluXunzong.game.resources.score), expected);
      }
      if (auto)
        await get(() => {
          const api = ZhenluXunzong;
          for (let j = 0; j < 250 && api.game.scanner.scanning; j++) api.step();
        });
      else
        await get(() => {
          const api = ZhenluXunzong,
            s = api.game.scanner;
          for (let j = 0; j < 70 && !s.inBand && s.scanning; j++) api.step();
          document.getElementById('calibrate').click();
        });
      await by('discovery-card').waitFor();
      assert.equal(await flag('scan-progress'), false);
      assert.equal(await flag('lock-badge'), !auto);
      assert.ok(
        (await by('ancient-chant').innerText()).length > 10 &&
          (await by('modern-note').innerText()).length > 10
      );
      await buttonContrast(page, minima, era);
      expected += 150 + (auto ? 0 : 100);
      assert.equal(await get(() => ZhenluXunzong.game.resources.score), expected);
      const fuel = await get(() => ZhenluXunzong.game.resources.fuel);
      const sample = i % 2 === 1;
      // Capture both the strategy cost and the reward synchronously before sailing resumes.
      const after = await page.evaluate(
        (id) => {
          document.getElementById(id).click();
          const g = ZhenluXunzong.game;
          return { fuel: g.resources.fuel, score: g.resources.score, count: g.worldMap.discoveredCount };
        },
        sample ? 'choice-a' : 'choice-b'
      );
      expected += sample ? 120 : 80;
      assert.equal(after.score, expected);
      assert.ok(Math.abs(after.fuel - fuel + (sample ? 5 : 0)) < 1e-8);
      assert.equal(after.count, i + 1);
      assert.equal(await flag('voyage-report'), i === 7);
    }
    assert.equal(await by('report-sites').locator('li').count(), 8);
    assert.equal(await by('report-archive').innerText(), String(expected));
    await buttonContrast(page, minima, await get(() => ZhenluXunzong.game.eraCtrl.current));
    await by('report-close').click();
    await by('report-badge').click();
    assert.equal(await by('report-archive').innerText(), String(expected));
    await Promise.all([page.waitForNavigation(), by('relaunch').click()]);
    await ready();
    assert.deepEqual(
      await get(() => [
        ZhenluXunzong.game.worldMap.discoveredCount,
        ZhenluXunzong.game.resources.score,
        ZhenluXunzong.game.buoys.length
      ]),
      [1, 0, 0]
    );
    assert.equal(await flag('voyage-report'), false);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    console.log(
      '[PASS] Offline desktop voyage, 8/8 sites, ' +
        expected +
        ' points, both archive strategies, timeout, hit/miss, buoys, zoom, hover, sea taps, port, overview, settlement and relaunch.'
    );
    console.log('Minimum button-text contrast across checked screens: ' + JSON.stringify(minima));
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
