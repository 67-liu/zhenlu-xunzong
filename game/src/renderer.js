import { radToNavDeg, resolveCompassNeedle, pxToGeng } from './compass-tide.js';
import { getDeckElementBox } from './mobile-bridge.js';
import { SeaChart, WATER_SIGNS, latitude, longitude, shortName } from './sea-chart.js';
import { drawVessel } from './vessels.js';
import { drawReefSignals, prepareReefPlates, reefCurrentTraces } from './reef-plates.js';

const TAU = Math.PI * 2,
  clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const inkFont = 'KaiTi, STKaiti, SimSun, serif',
  mono = 'Consolas, monospace';
function segmentDistance(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
}
function brackets(ctx, x, y, w, h, len) {
  ctx.beginPath();
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const a = x + sx * w,
        b = y + sy * h;
      ctx.moveTo(a - sx * len, b);
      ctx.lineTo(a, b);
      ctx.lineTo(a, b - sy * len);
    }
  ctx.stroke();
}
function brushRoute(route) {
  const path = new Path2D(),
    dx = route.to.x - route.from.x,
    dy = route.to.y - route.from.y;
  const length = Math.hypot(dx, dy),
    ux = dx / length,
    uy = dy / length;
  for (let d = 0, stroke = 0; d < length; stroke++) {
    const size = Math.min(length - d, 6.5 + 2.8 * Math.sin(stroke * 2.3)),
      width = 1.45 + 0.32 * Math.cos(stroke * 3.5);
    const x = route.from.x + d * ux,
      y = route.from.y + d * uy;
    path.moveTo(x, y);
    path.quadraticCurveTo(
      x + ux * size * 0.3 - uy * width,
      y + uy * size * 0.3 + ux * width,
      x + ux * size,
      y + uy * size
    );
    path.quadraticCurveTo(x + ux * size * 0.55 + uy * width, y + uy * size * 0.55 - ux * width, x, y);
    path.closePath();
    d += size + 3.5 + (stroke % 3);
  }
  return path;
}
function label(ctx, str, x, y, fg, bg) {
  ctx.strokeStyle = bg;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = fg;
  ctx.fillText(str, x, y);
}

export class Renderer {
  constructor(canvas, map) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shell = document.getElementById('deck-shell');
    this.region = document.getElementById('flight-region');
    this.chart = new SeaChart(map.nodes);
    this.brushRoutes = new Map(map.plannedRoutes.map((r) => [r, brushRoute(r)]));
    this.overviewPlates = new Map();
    this.camera = { x: 300, y: 240, scale: 1 };
    this.zoom = 1;
    this.ripples = [];
    this.flowTiles = new Map();
    for (const s of this.chart.shapes.values()) {
      if (s.swirl) {
        const n = s.n;
        const tile = this.flowTile(Math.floor(n.x / 220), Math.floor(n.y / 220));
        s.currentTraces = reefCurrentTraces(n, tile);
      }
      prepareReefPlates(s, this.chart.paper);
    }
    this.pointer = null;
    this.hoverNode = null;
    this.hoverRoute = null;
    this.tooltip = document.getElementById('chart-tooltip');
    this.tipName = document.getElementById('hover-name');
    this.tipWater = document.getElementById('hover-water');
    this.tipLeg = document.getElementById('hover-leg');
    this.resize();
    if (this.view) this.prepareSurveyView();
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(() => this.resize());
      observer.observe(this.region);
      observer.observe(this.shell);
    }
    window.addEventListener('resize', () => this.resize());
  }

  prepareSurveyView() {
    // Rasterize the other plate for the opening waters before the first optical sweep.
    const v = this.view;
    const a = this.screenToWorld(v.x, v.y), b = this.screenToWorld(v.x + v.w, v.y + v.h);
    const bounds = { left: a.x, top: a.y, right: b.x, bottom: b.y };
    const preview = document.createElement('canvas');
    preview.width = 160;
    preview.height = Math.max(1, Math.round(preview.width * v.h / v.w));
    const ctx = preview.getContext('2d'), scale = preview.width / (b.x - a.x);
    ctx.scale(scale, scale);
    ctx.translate(-a.x, -a.y);
    this.chart.draw(ctx, bounds, false);
    this.drawFlow(ctx, bounds, 0);
    ctx.getImageData(0, 0, 1, 1);
    preview.width = 1;
  }

  resize() {
    const w = this.shell.clientWidth,
      h = this.shell.clientHeight,
      dpr = Math.min(2, window.devicePixelRatio || 1);
    const box = getDeckElementBox(this.region);
    if (!w || !h || !box.width) return;
    if (!this.view || this.width !== w || this.height !== h || this.dpr !== dpr) {
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.view = { x: box.left, y: box.top, w: box.width, h: box.height };
    this.anchor = { x: box.left + box.width * 0.39, y: box.top + box.height * 0.46 };
    this.baseScale = clamp(box.width / 930, 0.65, 1.28);
    this.camera.scale = this.baseScale * this.zoom;
    // Rasterize the soft paper edge once instead of shading every display pixel on every frame.
    this.vignette = document.createElement('canvas');
    this.vignette.width = 240;
    this.vignette.height = Math.max(1, Math.round((240 * box.height) / box.width));
    const shade = this.vignette.getContext('2d');
    const cx = this.vignette.width * 0.5,
      cy = this.vignette.height * 0.46;
    const wash = shade.createRadialGradient(
      cx,
      cy,
      this.vignette.width * 0.16,
      cx,
      cy,
      Math.hypot(this.vignette.width * 0.55, this.vignette.height * 0.62)
    );
    wash.addColorStop(0, 'rgba(77,58,30,0)');
    wash.addColorStop(0.8, 'rgba(77,58,30,.025)');
    wash.addColorStop(1, 'rgba(77,58,30,.17)');
    shade.fillStyle = wash;
    shade.fillRect(0, 0, this.vignette.width, this.vignette.height);
    const l = box.left + 7,
      r = box.left + box.width - 7;
    const top = box.top + 7,
      bottom = box.top + box.height - 26;
    this.inkBorder = new Path2D();
    const corners = [
      [l, top],
      [r, top],
      [r, bottom],
      [l, bottom],
      [l, top]
    ];
    this.inkBorder.moveTo(l, top);
    for (let side = 0; side < 4; side++) {
      const [x, y] = corners[side],
        dx = corners[side + 1][0] - x,
        dy = corners[side + 1][1] - y;
      const length = Math.hypot(dx, dy),
        steps = Math.max(1, Math.ceil(length / 17));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps,
          wobble = Math.sin(t * Math.PI) * Math.sin(i * 1.8 + side) * 0.55;
        this.inkBorder.lineTo(x + dx * t - (dy / length) * wobble, y + dy * t + (dx / length) * wobble);
      }
    }
    this.needsDraw = true;
  }
  worldToScreen(x, y) {
    const c = this.camera;
    return { x: this.anchor.x + (x - c.x) * c.scale, y: this.anchor.y + (y - c.y) * c.scale };
  }
  screenToWorld(x, y) {
    const c = this.camera;
    return { x: c.x + (x - this.anchor.x) / c.scale, y: c.y + (y - this.anchor.y) / c.scale };
  }
  changeZoom(delta) {
    this.zoom = clamp(this.zoom * Math.exp(-delta * 0.00145), 0.62, 2.35);
  }
  markWater(x, y) {
    this.ripples.push({ x, y, at: performance.now() / 1000 });
    if (this.ripples.length > 8) this.ripples.shift();
  }
  clearHover() {
    this.pointer = null;
    this.hoverNode = null;
    this.hoverRoute = null;
    this.tooltip.hidden = true;
    this.canvas.style.cursor = 'crosshair';
  }
  pickNode(map, p) {
    let best = null,
      dist = Infinity;
    for (const n of map.nodes) {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < dist && d < Math.max(19 / this.camera.scale, n.radius * 1.12)) {
        best = n;
        dist = d;
      }
    }
    return best;
  }
  updateHover(g) {
    if (!this.pointer || g.hud.overlayOpen) {
      if (!this.tooltip.hidden || this.hoverNode || this.hoverRoute) this.clearHover();
      return;
    }
    const p = this.screenToWorld(this.pointer.x, this.pointer.y);
    const n = this.pickNode(g.worldMap, p);
    let segment = null,
      delta = 10 / this.camera.scale;
    for (const r of g.worldMap.plannedRoutes) {
      const dist = segmentDistance(p, r.from, r.to);
      if (dist < delta) {
        segment = r;
        delta = dist;
      }
    }
    const movingToNew = n !== this.hoverNode || this.tipEra !== g.eraCtrl.current;
    this.hoverNode = n;
    this.hoverRoute = segment;
    this.tipEra = g.eraCtrl.current;
    const cursor = n ? 'pointer' : 'crosshair';
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;
    if (!n) {
      this.tooltip.hidden = true;
      return;
    }
    if (movingToNew) {
      this.tipName.textContent = g.eraCtrl.isAncient ? n.ancientName : n.modernName;
      this.tipWater.textContent = '古法水色 · ' + WATER_SIGNS[n.type][0] + '，约 ' + n.depthTuo + ' 托';
    }
    const dx = n.x - g.ship.x,
      dy = n.y - g.ship.y,
      d = Math.hypot(dx, dy);
    const leg =
      pxToGeng(d) +
      ' 更 / ' +
      Math.round(d * 0.1) +
      ' 海里 · ' +
      resolveCompassNeedle(radToNavDeg(Math.atan2(dy, dx))).short;
    if (this.tipLeg.textContent !== leg) this.tipLeg.textContent = leg;
    this.tooltip.hidden = false;
    const v = this.view;
    const x = clamp(this.pointer.x + 14, v.x + 4, v.x + v.w - this.tooltip.offsetWidth - 5);
    const y = clamp(this.pointer.y + 16, v.y + 4, v.y + v.h - this.tooltip.offsetHeight - 5);
    this.tooltip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }

  render(g, now = performance.now()) {
    if (!this.view) return;
    const trans = g.eraCtrl.transition;
    if (g.hud.overlayOpen && !trans.active && !this.needsDraw) {
      if (this.pointer) this.clearHover();
      return;
    }
    this.needsDraw = false;
    const c = this.camera,
      v = this.view,
      ctx = this.ctx,
      t = now / 1000;
    c.x += (g.ship.x - c.x) * 0.12;
    c.y += (g.ship.y - c.y) * 0.12;
    c.scale += (this.baseScale * this.zoom - c.scale) * 0.17;
    this.updateHover(g);
    this.ripples = this.ripples.filter((r) => t - r.at < 1.05);
    const a = this.screenToWorld(v.x, v.y),
      b = this.screenToWorld(v.x + v.w, v.y + v.h);
    const bounds = { left: a.x, top: a.y, right: b.x, bottom: b.y };
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    if (trans.active) {
      this.scene(ctx, g, trans.fromEra === 'ancient', bounds, t);
      const ship = this.worldToScreen(g.ship.x, g.ship.y);
      const maxR = Math.hypot(
        Math.max(ship.x - v.x, v.x + v.w - ship.x),
        Math.max(ship.y - v.y, v.y + v.h - ship.y)
      );
      const r = Math.max(0, maxR * trans.progress);
      ctx.save();
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, r, 0, TAU);
      ctx.clip();
      this.scene(ctx, g, trans.toEra === 'ancient', bounds, t);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, r, 0, TAU);
      ctx.strokeStyle = 'rgba(235,246,209,.24)';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = trans.toEra === 'modern' ? '#baf4d8' : '#fae6b0';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else this.scene(ctx, g, g.eraCtrl.isAncient, bounds, t);
    ctx.restore();
  }

  scene(ctx, g, ancient, bounds, t) {
    const c = this.camera,
      v = this.view;
    ctx.save();
    ctx.translate(this.anchor.x, this.anchor.y);
    ctx.scale(c.scale, c.scale);
    ctx.translate(-c.x, -c.y);
    this.chart.draw(ctx, bounds, ancient);
    if (!ancient) this.drawFlow(ctx, bounds, t);
    this.geographicNames(ctx, ancient, bounds);
    this.routes(ctx, g, ancient, c.scale, bounds);
    const selected = g.worldMap.nodes[g.hud.targetNodeIndex];
    for (const n of g.worldMap.nodes) {
      if (
        n.x < bounds.left - 140 ||
        n.x > bounds.right + 140 ||
        n.y < bounds.top - 95 ||
        n.y > bounds.bottom + 95
      )
        continue;
      this.station(ctx, n, selected === n, ancient, g, t);
    }
    const dest = this.hoverNode || g.ship.autopilotTarget;
    if (dest) this.prediction(ctx, g.ship, dest, ancient, t);
    for (const buoy of g.buoys) {
      ctx.save();
      ctx.translate(buoy.x, buoy.y + Math.sin(t * 2 + buoy.age) * 1.2);
      ctx.fillStyle = ancient ? '#e7ca89' : '#c0ecbe';
      ctx.strokeStyle = ancient ? '#65452b' : '#123c49';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 2, 4, 2.5, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.lineTo(0, -8);
      ctx.stroke();
      ctx.fillStyle = ancient ? '#a8382b' : '#a1f5c0';
      ctx.fillRect(0, -8, 4, 2.5);
      ctx.restore();
    }
    for (const r of this.ripples) {
      const age = clamp((t - r.at) / 1.05, 0, 1);
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.globalAlpha = 1 - age;
      ctx.strokeStyle = ancient ? '#386964' : '#9ef6cf';
      for (const k of [1, 0.68]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, 3 + age * 44 * k, 2 + age * 34 * k, 0, 0, TAU);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }
    if (g.scanner.scanning) {
      ctx.beginPath();
      ctx.arc(g.ship.x, g.ship.y, g.scanner.pulseRadius, 0, TAU);
      ctx.strokeStyle = ancient ? 'rgba(150,57,40,.47)' : 'rgba(135,241,212,.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    drawVessel(ctx, g.ship, ancient, t, g.scanner.scanning);
    ctx.restore();
    if (ancient) ctx.drawImage(this.vignette, v.x, v.y, v.w, v.h);
    this.frame(ctx, ancient, bounds);
  }

  geographicNames(ctx, ancient, bounds) {
    for (const [x, y, zh, en] of [
      [568, 115, '琼 东 陆 架', 'QIONGDONG SHELF'],
      [654, 520, '七 洲 洋', 'QIZHOU WATERS'],
      [378, 480, '南  海', 'SOUTH CHINA SEA'],
      [829, 968, '中 沙 海 盆', 'ZHONGSHA BASIN'],
      [409, 1482, '万 里 石 塘', 'NANSHA ISLANDS']
    ]) {
      if (x < bounds.left - 80 || x > bounds.right + 80 || y < bounds.top - 50 || y > bounds.bottom + 50)
        continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.textAlign = 'center';
      const ink = ancient ? '#475d50' : '#b9d4d5',
        ground = ancient ? '#dce0c6' : '#254557';
      ctx.font = (zh === '南  海' ? 'italic 32px ' : '17px ') + inkFont;
      label(ctx, zh, 0, 0, ink, ground);
      ctx.font = '9px Georgia, serif';
      label(ctx, en, 0, 15, ink, ground);
      ctx.restore();
    }
  }

  routes(ctx, g, ancient, scale, bounds) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const r of g.worldMap.plannedRoutes) {
      if (
        bounds &&
        (Math.max(r.from.x, r.to.x) < bounds.left - 50 ||
          Math.min(r.from.x, r.to.x) > bounds.right + 50 ||
          Math.max(r.from.y, r.to.y) < bounds.top - 50 ||
          Math.min(r.from.y, r.to.y) > bounds.bottom + 50)
      )
        continue;
      const hot = bounds && r === this.hoverRoute;
      ctx.strokeStyle = ancient ? (hot ? '#8e251c' : '#ad5843') : hot ? '#fff1b2' : '#a5d5c6';
      ctx.lineWidth = (hot ? 2.7 : 1.3) / scale;
      ctx.setLineDash(ancient ? [7 / scale, 4 / scale, 2 / scale, 4 / scale] : [5 / scale, 5 / scale]);
      if (ancient && bounds && !hot) {
        ctx.fillStyle = '#9e4838';
        ctx.fill(this.brushRoutes.get(r));
      } else {
        ctx.beginPath();
        ctx.moveTo(r.from.x, r.from.y);
        ctx.lineTo(r.to.x, r.to.y);
        ctx.stroke();
      }
      if (bounds) {
        const dx = r.to.x - r.from.x,
          dy = r.to.y - r.from.y;
        ctx.save();
        ctx.translate(r.from.x + dx * 0.53, r.from.y + dy * 0.53);
        ctx.rotate(Math.atan2(dy, dx) + (dx < 0 ? Math.PI : 0));
        ctx.scale(1 / scale, 1 / scale);
        ctx.textAlign = 'center';
        ctx.font = ancient ? '13px ' + inkFont : '10px ' + mono;
        label(
          ctx,
          ancient
            ? r.needle + ' · ' + r.geng + '更'
            : r.from.code.slice(-2) + '  →  ' + r.to.code.slice(-2),
          0,
          -5,
          ancient ? '#853b2e' : '#ccebdc',
          ancient ? '#e6dfc4' : '#294755'
        );
        ctx.restore();
      }
    }
    ctx.setLineDash([]);
    const trail = g.worldMap.trails;
    if (trail.length > 1) {
      ctx.strokeStyle = ancient ? 'rgba(56,84,79,.55)' : 'rgba(131,220,202,.58)';
      ctx.lineWidth = 1.2 / scale;
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  station(ctx, n, selected, ancient, g, t) {
    const scale = this.camera.scale,
      s = this.chart.shapes.get(n.id);
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.lineCap = 'round';
    drawReefSignals(ctx, s, ancient, t);
    const hover = this.hoverNode === n;
    if (selected || hover) {
      ctx.strokeStyle = ancient ? '#994332' : '#ade8ce';
      ctx.lineWidth = (hover ? 1.9 : 1.3) / scale;
      brackets(ctx, 0, 0, n.radius * 1.31, n.radius * 0.87, 9 / scale);
    }
    const dy = n.type === 'harbor' ? -n.radius * 0.86 : n.radius * 0.88 + 14 / scale;
    ctx.translate(0, dy);
    ctx.scale(1 / scale, 1 / scale);
    ctx.textAlign = 'center';
    ctx.font = ancient ? 'bold 15px ' + inkFont : 'bold 12px ' + mono + ', "Microsoft YaHei"';
    const fg = ancient ? '#283e37' : '#e2f5e7',
      bg = ancient ? '#e9e2c7' : '#254454';
    label(ctx, ancient ? shortName(n) : n.modernName.split('·')[0], 0, 0, fg, bg);
    if (ancient && n.discovered) {
      const x = ctx.measureText(shortName(n)).width / 2 + 4;
      ctx.save();
      ctx.translate(x, -12);
      ctx.rotate(-0.045);
      ctx.fillStyle = '#a8382b';
      ctx.fillRect(0, 0, 17, 17);
      ctx.strokeStyle = '#f6e8cb';
      ctx.lineWidth = 0.55;
      ctx.strokeRect(1.5, 1.5, 14, 14);
      ctx.fillStyle = '#fff3d8';
      ctx.font = '8px ' + inkFont;
      ctx.fillText('已', 8.5, 8);
      ctx.fillText('勘', 8.5, 14.5);
      ctx.restore();
    }
    if (!ancient && (selected || hover)) {
      ctx.font = '10px ' + mono;
      const range = Math.hypot(n.x - g.ship.x, n.y - g.ship.y) * 0.1;
      label(
        ctx,
        n.code +
          '  /  ' +
          range.toFixed(1) +
          ' NM  /  ' +
          Math.round(this.chart.depthAt(n.x, n.y)) +
          ' m',
        0,
        15,
        fg,
        bg
      );
    }
    ctx.restore();
  }

  prediction(ctx, ship, target, ancient, t) {
    ctx.save();
    ctx.strokeStyle = ancient ? '#425d61' : '#f4d28a';
    ctx.lineWidth = 1.6 / this.camera.scale;
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = -t * 14;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    if (target.waypoint) {
      ctx.setLineDash([]);
      brackets(ctx, target.x, target.y, 6, 6, 4);
    }
    ctx.restore();
  }

  flowTile(tx, ty) {
    const key = tx + ',' + ty;
    if (this.flowTiles.has(key)) return this.flowTiles.get(key);
    let seed = ((tx + 1031) * 4271 + (ty + 761) * 9001) >>> 0;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const eddies = this.chart.nodes.filter((n) => n.type === 'vortex');
    const trails = [];
    function trace(x, y, fast) {
      const points = [];
      for (let j = 0; j < 38; j++) {
        points.push([x, y]);
        let vx = 0.74 + 0.34 * Math.sin(y * 0.012 + x * 0.003),
          vy = 0.24 + 0.41 * Math.cos(x * 0.015 - y * 0.004);
        for (const n of eddies) {
          const dx = x - n.x,
            dy = y - n.y,
            dist = Math.max(7, Math.hypot(dx, dy)),
            spin = 2.25 * Math.exp((-dist * dist) / 15200);
          vx -= (spin * dy) / dist;
          vy += (spin * dx) / dist;
        }
        x += vx * 3.3;
        y += vy * 3.3;
      }
      trails.push({ points, phase: random() * 40, fast });
    }
    for (let i = 0; i < 10; i++) trace((tx + random()) * 220, (ty + random()) * 220, false);
    for (const n of eddies)
      if (Math.floor(n.x / 220) === tx && Math.floor(n.y / 220) === ty) {
        for (let i = 0; i < 32; i++) {
          const a = random() * TAU,
            r = 18 + random() * 92;
          trace(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r, true);
        }
      }
    this.flowTiles.set(key, trails);
    if (this.flowTiles.size > 160) this.flowTiles.delete(this.flowTiles.keys().next().value);
    return trails;
  }
  drawFlow(ctx, b, t) {
    ctx.save();
    for (const fast of [false, true]) {
      ctx.beginPath();
      for (let ty = Math.floor((b.top - 130) / 220); ty <= Math.floor((b.bottom + 60) / 220); ty++)
        for (let tx = Math.floor((b.left - 160) / 220); tx <= Math.floor((b.right + 60) / 220); tx++) {
          for (const l of this.flowTile(tx, ty)) {
            if (fast !== l.fast) continue;
            const progress = (t * (fast ? 15 : 6) + l.phase) % 38,
              head = Math.floor(progress),
              a = Math.max(0, head - (fast ? 8 : 5)),
              p = l.points;
            ctx.moveTo(...p[a]);
            for (let k = a + 1; k <= head; k++) ctx.lineTo(...p[k]);
            if (head + 1 < p.length)
              ctx.lineTo(
                p[head][0] + (p[head + 1][0] - p[head][0]) * (progress - head),
                p[head][1] + (p[head + 1][1] - p[head][1]) * (progress - head)
              );
          }
        }
      ctx.strokeStyle = fast ? 'rgba(159,237,204,.60)' : 'rgba(163,220,218,.34)';
      ctx.lineWidth = fast ? 1.45 : 1.05;
      ctx.stroke();
    }
    ctx.restore();
  }

  frame(ctx, ancient, b) {
    const v = this.view,
      left = v.x + 7,
      right = v.x + v.w - 7,
      top = v.y + 7,
      bottom = v.y + v.h - 26;
    ctx.save();
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = ancient ? '#938967' : '#759da2';
    if (ancient) ctx.stroke(this.inkBorder);
    else ctx.strokeRect(left, top, right - left, bottom - top);
    const unit = this.camera.scale > 0.85 ? 100 : 200;
    ctx.font = '9px ' + mono;
    ctx.fillStyle = ancient ? '#505644' : '#bfd8d8';
    ctx.textAlign = 'center';
    for (let x = Math.ceil(b.left / unit) * unit; x <= b.right; x += unit) {
      const sx = this.worldToScreen(x, 0).x;
      if (sx < left + 20 || sx > right - 20) continue;
      ctx.beginPath();
      ctx.moveTo(sx, top);
      ctx.lineTo(sx, top + 4);
      ctx.moveTo(sx, bottom);
      ctx.lineTo(sx, bottom - 4);
      ctx.stroke();
      if (x % (unit * 2) === 0) ctx.fillText(longitude(x).toFixed(1) + '°E', sx, bottom - 6);
      if (!ancient) {
        ctx.strokeStyle = 'rgba(157,196,205,.20)';
        ctx.beginPath();
        ctx.moveTo(sx, top);
        ctx.lineTo(sx, bottom);
        ctx.stroke();
        ctx.strokeStyle = '#759da2';
      }
    }
    for (let y = Math.ceil(b.top / unit) * unit; y <= b.bottom; y += unit) {
      const sy = this.worldToScreen(0, y).y;
      if (sy < top + 16 || sy > bottom - 16) continue;
      ctx.beginPath();
      ctx.moveTo(left, sy);
      ctx.lineTo(left + 4, sy);
      ctx.moveTo(right, sy);
      ctx.lineTo(right - 4, sy);
      ctx.stroke();
      if (y % (unit * 2) === 0) {
        ctx.save();
        ctx.translate(right - 4, sy);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(latitude(y).toFixed(1) + '°N', 0, 0);
        ctx.restore();
      }
      if (!ancient) {
        ctx.strokeStyle = 'rgba(157,196,205,.20)';
        ctx.beginPath();
        ctx.moveTo(left, sy);
        ctx.lineTo(right, sy);
        ctx.stroke();
        ctx.strokeStyle = '#759da2';
      }
    }
    ctx.restore();
  }

  overview(canvas, g) {
    const ctx = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height,
      ancient = g.eraCtrl.isAncient;
    const scale = Math.min(w / 1730, h / 1930),
      ox = w / 2 - 800 * scale,
      oy = h / 2 - 945 * scale;
    const key = g.eraCtrl.current + '-' + w + '-' + h;
    let plate = this.overviewPlates.get(key);
    if (!plate) {
      plate = document.createElement('canvas');
      plate.width = w;
      plate.height = h;
      const background = plate.getContext('2d');
      background.translate(ox, oy);
      background.scale(scale, scale);
      this.chart.draw(
        background,
        { left: -ox / scale, top: -oy / scale, right: (w - ox) / scale, bottom: (h - oy) / scale },
        ancient
      );
      this.overviewPlates.set(key, plate);
    }
    ctx.drawImage(plate, 0, 0);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    this.routes(ctx, g, ancient, scale);
    ctx.restore();
    const hits = [];
    ctx.font = ancient ? 'bold 14px ' + inkFont : '12px ' + mono + ', sans-serif';
    for (const [idx, n] of g.worldMap.nodes.entries()) {
      const x = ox + n.x * scale,
        y = oy + n.y * scale;
      hits.push({ idx, node: n, x, y });
      ctx.beginPath();
      ctx.arc(x, y, idx === g.hud.targetNodeIndex ? 5 : 3.8, 0, TAU);
      ctx.fillStyle = n.discovered ? (ancient ? '#a8382b' : '#bdf3d7') : ancient ? '#f3e8cf' : '#1b3c4b';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = ancient ? '#73432f' : '#a3d6ca';
      ctx.stroke();
      label(
        ctx,
        ancient ? shortName(n) : n.code + ' ' + n.modernName.split('·')[0],
        x + 9,
        y - 4,
        ancient ? '#30433b' : '#e5f6ee',
        ancient ? '#e4dcc4' : '#294757'
      );
    }
    ctx.save();
    ctx.translate(ox + g.ship.x * scale, oy + g.ship.y * scale);
    ctx.rotate(g.ship.angle);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -4);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-5, 4);
    ctx.closePath();
    ctx.fillStyle = ancient ? '#303f3b' : '#efd184';
    ctx.fill();
    ctx.restore();
    return hits;
  }
}
