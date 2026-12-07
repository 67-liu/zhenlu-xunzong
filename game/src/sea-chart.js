import { MOUNTAINS_24 } from './compass-tide.js';

const TAU = Math.PI * 2;
const TILE = 384;
const STEP = 10;
const LEFT = -1152,
  TOP = -1152,
  COLS = 425,
  ROWS = 450;
const LEVELS = [20, 50, 100, 200, 350, 500, 750, 1000, 1250, 1500, 1800, 2100];
const KEY_LEVELS = [20, 200, 1500];
const PAPER = [
  [0, 167, 199, 157],
  [35, 148, 190, 165],
  [110, 177, 205, 183],
  [250, 204, 216, 192],
  [520, 226, 224, 198],
  [900, 232, 222, 194],
  [1250, 204, 208, 188],
  [1550, 154, 180, 175],
  [1950, 99, 139, 146],
  [2450, 63, 96, 113]
];
const SONAR = [
  [0, 116, 196, 158],
  [35, 73, 156, 139],
  [110, 54, 127, 123],
  [250, 45, 104, 112],
  [520, 32, 77, 95],
  [900, 33, 60, 84],
  [1250, 39, 49, 77],
  [1550, 48, 45, 75],
  [1950, 43, 40, 71],
  [2450, 28, 32, 57]
];
export const WATER_SIGNS = {
  harbor: ['青碧港湾', '港池岸线'],
  vortex: ['青水翻白', '坡折上升流'],
  island: ['浅青见沙', '灰沙岛'],
  atoll: ['外白内翠', '泻湖环礁'],
  shoal: ['翠底浮白', '淹没礁坪'],
  shipwreck: ['石绿含沙', '沉船环礁'],
  trench: ['墨黑见靛', '深海沟槽']
};
export const longitude = (x) => 111 + x * 0.002;
export const latitude = (y) => 15.5 + (2000 - y) * 0.002;
export const shortName = (n) => n.ancientName.split('（')[0];

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function surface(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function ramp(stops) {
  const lut = new Uint8ClampedArray(2601 * 3);
  let k = 1;
  for (let d = 0; d <= 2600; d++) {
    while (k < stops.length - 1 && stops[k][0] < d) k++;
    const a = stops[k - 1],
      b = stops[k];
    const f = Math.min(1, (d - a[0]) / (b[0] - a[0]));
    for (let ch = 0; ch < 3; ch++) lut[d * 3 + ch] = a[ch + 1] + (b[ch + 1] - a[ch + 1]) * f;
  }
  return lut;
}
// Both plates are sampled from this illustrative relief. Station soundings use the existing depth in 托.
function sounding(x, y, nodes) {
  const warp = 19 * Math.sin(x * 0.013 + y * 0.009) + 13 * Math.sin(y * 0.024 - x * 0.006);
  const axis = 690 + 0.32 * y + 175 * Math.sin(y * 0.0038) + warp;
  const cross = (x - axis) / 154;
  let d =
    620 +
    148 * Math.sin(x * 0.0049 - y * 0.002) +
    130 * Math.cos(y * 0.007 + x * 0.0019) +
    1390 * Math.exp(-cross * cross) +
    92 * Math.sin((x + y) * 0.011) +
    27 * Math.sin(y * 0.028 - x * 0.018);
  for (const n of nodes) {
    const dx = x - n.x,
      dy = y - n.y;
    if (Math.abs(dx) > n.radius * 4.3 || Math.abs(dy) > n.radius * 3.6) continue;
    const u = (dx + 0.29 * dy) / (n.radius * 1.45),
      v = (dy - 0.16 * dx) / (n.radius * 0.93);
    const a = Math.atan2(v, u);
    const r = Math.hypot(u, v) / (1 + 0.13 * Math.sin(3 * a + n.y) + 0.07 * Math.cos(5 * a + n.x));
    const floor = n.depthTuo * 1.7;
    const shoal = 5 + (floor - 5) * Math.min(1, Math.abs(r - 0.7) / 0.7);
    const t = Math.min(1, Math.max(0, (r - 0.78) / 1.95));
    d = Math.min(d, shoal + (d - shoal) * t * t * (3 - 2 * t));
  }
  return Math.max(2, Math.min(2600, d));
}

function closedCurve(points) {
  const p = new Path2D(),
    last = points[points.length - 1],
    first = points[0];
  p.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    p.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  p.closePath();
  return p;
}
function reefPoint(n, a, scale) {
  const s = n.x * 0.011;
  const r =
    n.radius *
    scale *
    (1 + 0.14 * Math.sin(3 * a + s) + 0.08 * Math.cos(5 * a - 2 * s) + 0.04 * Math.sin(9 * a + s));
  const x = Math.cos(a) * r * 1.15,
    y = Math.sin(a) * r * 0.62;
  return [x + 0.28 * y, y - 0.22 * x];
}
function reefRing(n, scale) {
  return closedCurve(Array.from({ length: 60 }, (_, i) => reefPoint(n, (i / 60) * TAU, scale)));
}
function sandbank(n, a, b, random) {
  const pts = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22,
      angle = a + (b - a) * t;
    pts.push(reefPoint(n, angle, 0.81 + 0.1 * Math.sin(t * Math.PI) + random() * 0.04));
  }
  for (let i = 22; i >= 0; i--) {
    const t = i / 22,
      angle = a + (b - a) * t;
    pts.push(reefPoint(n, angle, 0.8 - 0.085 * Math.sin(t * Math.PI) + random() * 0.025));
  }
  return closedCurve(pts);
}
function stationShape(n) {
  const random = rng(n.x * 11 + n.y);
  const lands = [],
    foam = Array.from({ length: 4 }, () => new Path2D()),
    banks = [],
    gravel = new Path2D();
  for (const [a, b] of [
    [0.75, 2.7],
    [2.89, 4.47],
    [4.62, 6.36]
  ])
    banks.push(sandbank(n, a, b, random));
  for (let i = 0; i < 155; i++) {
    const a = random() * TAU,
      q = reefPoint(n, a, 0.73 + random() * 0.35);
    gravel.moveTo(q[0], q[1]);
    gravel.lineTo(q[0] + 0.5 + random() * 1.6, q[1] - 0.5);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + random() * 0.2;
    const line = foam[i % foam.length];
    for (let j = 0; j <= 6; j++) {
      const q = reefPoint(n, a + j * 0.021, 1.14 + (i % 3) * 0.045);
      if (j) line.lineTo(q[0], q[1]);
      else line.moveTo(q[0], q[1]);
    }
  }
  const count = n.type === 'vortex' ? 7 : n.type === 'shoal' ? 0 : n.type === 'harbor' ? 1 : 4;
  for (let i = 0; i < count; i++) {
    const a = (i / Math.max(1, count)) * TAU + 0.65;
    const q = reefPoint(n, a, n.type === 'vortex' ? 0.64 : 0.78);
    const size = (n.type === 'island' && i === 0 ? 23 : n.type === 'vortex' ? 8 : 4) + random() * 6;
    const pts = Array.from({ length: 15 }, (_, j) => {
      const b = (j / 15) * TAU,
        r = size * (0.76 + random() * 0.38);
      return [q[0] + Math.cos(b) * r, q[1] + Math.sin(b) * r * 0.53];
    });
    lands.push({ path: closedCurve(pts), x: q[0], y: q[1], size });
  }
  return { outer: reefRing(n, 1.08), lagoon: reefRing(n, 0.69), lands, foam, banks, gravel };
}

function shoreline(capes) {
  const random = rng(330),
    points = [];
  capes.forEach(([x, y], i) => {
    const end = capes[(i + 1) % capes.length],
      dx = end[0] - x,
      dy = end[1] - y,
      d = Math.hypot(dx, dy),
      steps = Math.ceil(d / 5);
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        inlet = Math.sin(t * Math.PI) * (2.8 * Math.sin(t * 8 + i) + 2.6 * (random() - 0.5));
      points.push([x + dx * t - (dy / d) * inlet, y + dy * t + (dx / d) * inlet]);
    }
  });
  return closedCurve(points);
}
const HAINAN = shoreline([
  [-260, -82],
  [-236, -164],
  [-157, -227],
  [-51, -264],
  [16, -248],
  [80, -225],
  [96, -173],
  [130, -139],
  [159, -94],
  [175, -38],
  [209, 9],
  [234, 55],
  [230, 82],
  [261, 111],
  [247, 145],
  [278, 184],
  [270, 217],
  [241, 221],
  [218, 242],
  [203, 261],
  [166, 264],
  [130, 299],
  [91, 306],
  [51, 329],
  [22, 318],
  [-3, 331],
  [-58, 294],
  [-109, 270],
  [-138, 217],
  [-171, 181],
  [-202, 157],
  [-233, 121],
  [-244, 68],
  [-263, 38],
  [-241, 6]
]);
function ridge(ctx, x, y, w, h, seed, ancient) {
  const random = rng(seed),
    skew = w * (random() * 0.22 - 0.11);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.56, y);
  ctx.lineTo(x - w * 0.29, y - h * 0.32);
  ctx.lineTo(x - w * 0.19, y - h * 0.28);
  ctx.lineTo(x + skew, y - h);
  ctx.lineTo(x + w * 0.14, y - h * 0.62);
  ctx.lineTo(x + w * 0.24, y - h * 0.65);
  ctx.lineTo(x + w * 0.4, y - h * 0.19);
  ctx.lineTo(x + w * 0.57, y + 1);
  ctx.fillStyle = ancient ? '#b8b89a' : '#51897e';
  ctx.fill();
  ctx.strokeStyle = ancient ? '#566d60' : '#9ac8a4';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.beginPath();
  for (let j = 0; j < 8; j++) {
    const k = j / 8;
    ctx.moveTo(x + skew + w * 0.25 * k, y - h * (1 - 0.62 * k));
    ctx.quadraticCurveTo(
      x + skew + w * (0.09 + 0.21 * k),
      y - h * (0.37 - 0.1 * k),
      x + w * (0.12 + 0.39 * k),
      y - random() * 2
    );
  }
  ctx.strokeStyle = ancient ? 'rgba(65,83,69,.52)' : 'rgba(13,53,61,.7)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
}

function makePaper() {
  const c = surface(160, 160),
    ctx = c.getContext('2d'),
    im = ctx.createImageData(160, 160),
    random = rng(7719);
  for (let i = 0; i < im.data.length; i += 4) {
    const light = random() > 0.5;
    im.data[i] = light ? 255 : 80;
    im.data[i + 1] = light ? 250 : 69;
    im.data[i + 2] = light ? 229 : 50;
    im.data[i + 3] = Math.floor(random() * 27);
  }
  ctx.putImageData(im, 0, 0);
  ctx.lineWidth = 0.55;
  for (let i = 0; i < 160; i++) {
    const x = random() * 160,
      y = random() * 160,
      len = 2 + random() * 12;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y - 1, x + len, y + random() * 2);
    ctx.strokeStyle = i % 3 ? 'rgba(100,85,57,.12)' : 'rgba(255,251,232,.55)';
    ctx.stroke();
  }
  return c;
}
const tileKey = (x, y) => x + ',' + y;

export class SeaChart {
  constructor(nodes) {
    this.nodes = nodes;
    this.shapes = new Map(nodes.map((n) => [n.id, stationShape(n)]));
    this.tiles = new Map();
    this.contours = new Map();
    this.paper = makePaper();
    this.depth = new Float32Array(COLS * ROWS);
    this.rasters = [surface(COLS, ROWS), surface(COLS, ROWS)];
    const contexts = this.rasters.map((c) => c.getContext('2d'));
    const images = contexts.map((c) => c.createImageData(COLS, ROWS));
    const palettes = [ramp(PAPER), ramp(SONAR)];
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        const x = LEFT + i * STEP,
          y = TOP + j * STEP,
          idx = j * COLS + i;
        const d = sounding(x, y, nodes);
        this.depth[idx] = d;
        const wash = 2.4 * Math.sin(x * 0.021 + y * 0.012) + 1.7 * Math.cos(y * 0.033 - x * 0.019);
        for (let m = 0; m < 2; m++) {
          const data = images[m].data,
            lut = palettes[m],
            k = Math.round(d) * 3;
          for (let ch = 0; ch < 3; ch++) data[idx * 4 + ch] = lut[k + ch] + wash;
          data[idx * 4 + 3] = 255;
        }
      }
    contexts.forEach((ctx, i) => ctx.putImageData(images[i], 0, 0));
    this.buildContours();
  }

  depthAt(x, y) {
    const i = Math.max(0, Math.min(COLS - 2, (x - LEFT) / STEP)),
      j = Math.max(0, Math.min(ROWS - 2, (y - TOP) / STEP));
    const k = Math.floor(i) + Math.floor(j) * COLS,
      fx = i % 1,
      fy = j % 1,
      d = this.depth;
    return (
      (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fy) + (d[k + COLS] * (1 - fx) + d[k + COLS + 1] * fx) * fy
    );
  }

  onMainland(x, y) {
    return this.rasters[0].getContext('2d').isPointInPath(HAINAN, x, y);
  }

  buildContours() {
    const d = this.depth;
    for (let j = 0; j < ROWS - 1; j++)
      for (let i = 0; i < COLS - 1; i++) {
        const k = j * COLS + i,
          a = d[k],
          b = d[k + 1],
          c = d[k + COLS + 1],
          e = d[k + COLS];
        const low = Math.min(a, b, c, e),
          high = Math.max(a, b, c, e),
          x = LEFT + i * STEP,
          y = TOP + j * STEP;
        for (const level of LEVELS) {
          if (level <= low || level > high) continue;
          const pts = [];
          if (a < level !== b < level) pts.push([x + (STEP * (level - a)) / (b - a), y]);
          if (b < level !== c < level) pts.push([x + STEP, y + (STEP * (level - b)) / (c - b)]);
          if (c < level !== e < level) pts.push([x + (STEP * (level - e)) / (c - e), y + STEP]);
          if (e < level !== a < level) pts.push([x, y + (STEP * (level - a)) / (e - a)]);
          if (pts.length === 4 && (a + b + c + e) / 4 < level) pts.push(pts.shift());
          const key = tileKey(Math.floor(x / TILE), Math.floor(y / TILE));
          let group = this.contours.get(key);
          if (!group) {
            group = { minor: new Path2D(), major: new Path2D(), labels: new Map() };
            this.contours.set(key, group);
          }
          const major = KEY_LEVELS.includes(level),
            path = major ? group.major : group.minor;
          for (let s = 0; s < pts.length; s += 2) {
            path.moveTo(...pts[s]);
            path.lineTo(...pts[s + 1]);
          }
          if (major) {
            const lx = x - Math.floor(x / TILE) * TILE,
              ly = y - Math.floor(y / TILE) * TILE;
            const cost = Math.hypot(lx - 100 - level * 0.04, ly - 130 - level * 0.08);
            const old = group.labels.get(level);
            if (lx > 32 && lx < TILE - 42 && ly > 16 && ly < TILE - 16 && (!old || old.cost > cost))
              group.labels.set(level, { x, y, cost });
          }
        }
      }
  }

  draw(ctx, bounds, ancient) {
    const left = Math.floor(bounds.left / TILE),
      right = Math.floor(bounds.right / TILE);
    const top = Math.floor(bounds.top / TILE),
      bottom = Math.floor(bounds.bottom / TILE);
    const limit = Math.max(56, 2 * (right - left + 1) * (bottom - top + 1) + 4);
    for (let ty = top; ty <= bottom; ty++)
      for (let tx = left; tx <= right; tx++) {
        const key = (ancient ? 'p' : 's') + tileKey(tx, ty);
        let c = this.tiles.get(key);
        if (!c) c = this.makeTile(tx, ty, ancient);
        else this.tiles.delete(key);
        this.tiles.set(key, c);
        while (this.tiles.size > limit) this.tiles.delete(this.tiles.keys().next().value);
        // A one-pixel bleed prevents seams when the camera zoom is fractional.
        ctx.drawImage(c, tx * TILE - 1, ty * TILE - 1);
      }
  }

  makeTile(tx, ty, ancient) {
    const c = surface(TILE + 2, TILE + 2),
      ctx = c.getContext('2d'),
      x = tx * TILE - 1,
      y = ty * TILE - 1;
    ctx.fillStyle = ancient ? '#dfddc2' : '#203b50';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.translate(-x, -y);
    ctx.drawImage(
      this.rasters[ancient ? 0 : 1],
      LEFT - STEP / 2,
      TOP - STEP / 2,
      COLS * STEP,
      ROWS * STEP
    );
    if (ancient) this.drawRhumbs(ctx, x, y);
    // Include adjacent marching cells: their segments can cross the tile boundary.
    for (let cy = ty - 1; cy <= ty + 1; cy++)
      for (let cx = tx - 1; cx <= tx + 1; cx++) {
        const g = this.contours.get(tileKey(cx, cy));
        if (!g) continue;
        ctx.lineWidth = ancient ? 0.58 : 0.8;
        ctx.strokeStyle = ancient ? 'rgba(80,116,104,.17)' : 'rgba(136,205,208,.44)';
        ctx.stroke(g.minor);
        ctx.lineWidth = ancient ? 0.85 : 1.15;
        ctx.strokeStyle = ancient ? 'rgba(76,110,100,.23)' : 'rgba(161,223,213,.70)';
        ctx.stroke(g.major);
        if (!ancient) {
          ctx.font = '10px Consolas, monospace';
          ctx.lineWidth = 3;
          for (const [level, p] of g.labels) {
            const label = '−' + level + ' m';
            ctx.strokeStyle = '#244052';
            ctx.strokeText(label, p.x, p.y);
            ctx.fillStyle = '#d0eee6';
            ctx.fillText(label, p.x, p.y);
          }
        }
      }
    if (x < 330 && y < 370 && x + TILE > -310 && y + TILE > -300) this.drawCoast(ctx, ancient);
    for (const n of this.nodes)
      if (
        n.x + n.radius * 2 > x &&
        n.x - n.radius * 2 < x + TILE + 2 &&
        n.y + n.radius * 2 > y &&
        n.y - n.radius * 2 < y + TILE + 2
      )
        this.drawStation(ctx, n, ancient);
    if (ancient) {
      const random = rng((tx + 123) * 7769 + (ty + 77) * 241);
      ctx.strokeStyle = 'rgba(61,99,97,.31)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const wx = x + random() * TILE,
          wy = y + random() * TILE;
        if (wx < 235 && wx > -265 && wy < 277 && wy > -220) continue;
        for (let j = 0; j < 3; j++) {
          const xx = wx + j * 5,
            yy = wy + (j % 2) * 2;
          ctx.moveTo(xx, yy);
          ctx.quadraticCurveTo(xx + 2, yy - 1.8, xx + 4.5, yy);
        }
      }
      ctx.stroke();
      ctx.fillStyle = ctx.createPattern(this.paper, 'repeat');
      ctx.fillRect(x, y, c.width, c.height);
    }
    return c;
  }

  drawRhumbs(ctx, x, y) {
    // Fixed geographic origins keep the 24 bearings registered while panning or zooming.
    for (const [ox, oy] of [
      [165, 455],
      [1070, 1170]
    ]) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.strokeStyle = 'rgba(108,91,54,.23)';
      ctx.lineWidth = 0.78;
      ctx.beginPath();
      for (const m of MOUNTAINS_24) {
        const a = ((m.deg - 90) * Math.PI) / 180;
        ctx.moveTo(0, 0);
        ctx.lineTo(4800 * Math.cos(a), 4800 * Math.sin(a));
      }
      ctx.stroke();
      if (ox >= x - 64 && ox < x + TILE + 65 && oy >= y - 64 && oy < y + TILE + 65) {
        ctx.strokeStyle = 'rgba(96,90,59,.35)';
        ctx.beginPath();
        ctx.arc(0, 0, 36, 0, TAU);
        ctx.stroke();
        ctx.font = '9px KaiTi, serif';
        ctx.fillStyle = '#524e38';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const m of MOUNTAINS_24) {
          const a = ((m.deg - 90) * Math.PI) / 180;
          ctx.fillText(m.name, 43 * Math.cos(a), 43 * Math.sin(a));
        }
      }
      ctx.restore();
    }
  }

  drawCoast(ctx, ancient) {
    ctx.save();
    for (const [s, w, color] of [
      [1.075, 1, ancient ? '#9cae92' : '#477e85'],
      [1.045, 2, ancient ? '#c3c8a5' : '#528e8a'],
      [1.018, 3, ancient ? '#efe3b5' : '#85bda0']
    ]) {
      ctx.save();
      ctx.scale(s, s);
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke(HAINAN);
      ctx.restore();
    }
    ctx.fillStyle = ancient ? '#d7c9a3' : '#456b62';
    ctx.fill(HAINAN);
    ctx.strokeStyle = ancient ? '#716c50' : '#9ed7b5';
    ctx.lineWidth = 1.65;
    ctx.stroke(HAINAN);
    ctx.save();
    ctx.clip(HAINAN);
    for (let k = 1; k <= 9; k++) {
      ctx.save();
      ctx.scale(1 - k * 0.067, 1 - k * 0.063);
      ctx.strokeStyle = ancient ? 'rgba(137,123,84,.30)' : 'rgba(171,204,150,.22)';
      ctx.lineWidth = 0.8;
      ctx.stroke(HAINAN);
      ctx.restore();
    }
    const random = rng(48293);
    if (ancient) {
      for (let i = 0; i < 76; i++) {
        const y = -215 + i * 6.55 + random() * 12;
        const x = -42 + Math.sin(y * 0.018) * 55 + (random() - 0.5) * 265;
        ridge(ctx, x, y, 18 + random() * 38, 8 + random() * 17, i * 259 + 123, true);
      }
    } else {
      // Stacked relief contours and multispectral swaths on the land mask.
      for (let k = 0; k < 38; k++) {
        ctx.beginPath();
        for (let j = 0; j <= 96; j++) {
          const a = (j / 96) * TAU,
            r = 1 - k * 0.024;
          const w = r * (1 + 0.09 * Math.sin(5 * a + r * 3) + 0.04 * Math.sin(9 * a - r * 8));
          const x = -9 + Math.cos(a) * w * 210 + 30 * Math.sin(a * 2),
            y = 22 + Math.sin(a) * w * 250;
          if (j) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = k % 5 === 0 ? 'rgba(168,187,130,.10)' : 'rgba(87,129,103,.06)';
        ctx.fill();
        ctx.strokeStyle = k % 5 === 0 ? 'rgba(178,204,155,.45)' : 'rgba(151,189,151,.27)';
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(173,208,186,.065)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = -450; x < 330; x += 9) {
        ctx.moveTo(x, -300);
        ctx.lineTo(x + 190, 350);
      }
      ctx.stroke();
    }
    ctx.fillStyle = ancient ? '#3d4d3e' : '#eff5db';
    ctx.textAlign = 'center';
    ctx.strokeStyle = ancient ? '#d7c9a3' : '#456656';
    ctx.lineWidth = 3;
    ctx.font = ancient ? 'bold 22px KaiTi, serif' : 'bold 17px sans-serif';
    ctx.strokeText('海 南 岛', 85, 125);
    ctx.fillText('海 南 岛', 85, 125);
    ctx.font = '10px Georgia, serif';
    ctx.strokeText('H A I N A N   D A O', 85, 143);
    ctx.fillText('H A I N A N   D A O', 85, 143);
    ctx.restore();
    ctx.restore();
  }

  drawStation(ctx, n, ancient) {
    const s = this.shapes.get(n.id);
    ctx.save();
    ctx.translate(n.x, n.y);
    const ring = n.type !== 'harbor' && n.type !== 'vortex';
    if (ring) {
      ctx.fillStyle = ancient ? 'rgba(123,166,144,.68)' : 'rgba(102,180,152,.63)';
      ctx.fill(s.outer);
      ctx.strokeStyle = ancient ? '#7a9b85' : '#88c7ad';
      ctx.lineWidth = 0.8;
      ctx.stroke(s.outer);
      ctx.fillStyle = ancient ? '#90b7a5' : '#427f7e';
      ctx.fill(s.lagoon);
      ctx.strokeStyle = ancient ? '#709b87' : '#61a294';
      ctx.stroke(s.lagoon);
      ctx.fillStyle =
        n.type === 'shoal' ? (ancient ? '#a3b998' : '#73a795') : ancient ? '#e4d6aa' : '#a4c4a3';
      for (const bank of s.banks) ctx.fill(bank);
    }
    ctx.strokeStyle = ancient ? 'rgba(74,107,84,.37)' : 'rgba(161,225,183,.45)';
    ctx.lineWidth = 0.65;
    ctx.stroke(s.gravel);
    for (const land of s.lands) {
      ctx.fillStyle = ancient ? '#d2c59a' : '#9db997';
      ctx.fill(land.path);
      ctx.strokeStyle = ancient ? '#607b65' : '#bad3a4';
      ctx.stroke(land.path);
      if (ancient)
        ridge(ctx, land.x, land.y, land.size * 1.7, land.size * 0.68, Math.round(land.x + 580), true);
      else {
        ctx.save();
        ctx.translate(land.x * 0.3, land.y * 0.3);
        ctx.scale(0.7, 0.7);
        ctx.fillStyle = '#5d927b';
        ctx.fill(land.path);
        ctx.restore();
      }
    }
    if (n.type === 'harbor') {
      ctx.strokeStyle = ancient ? '#6e563d' : '#bdcb9b';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-30, -15);
      ctx.lineTo(-5, 3);
      ctx.lineTo(-9, 14);
      ctx.moveTo(-14, -3);
      ctx.lineTo(-19, 7);
      ctx.stroke();
    }
    if (n.type === 'shoal' || n.type === 'shipwreck') {
      ctx.strokeStyle = ancient ? '#536d60' : '#c2dab3';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const a of [0.4, 2.2, 3.4]) {
        const [x, y] = reefPoint(n, a, 1.17);
        ctx.moveTo(x - 4, y + 2);
        ctx.lineTo(x - 1, y - 3);
        ctx.lineTo(x + 2, y);
        ctx.lineTo(x + 4, y - 2);
        ctx.lineTo(x + 6, y + 2);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

// A small engraved landscape in the logbook, or a water-column profile cut through the same station.
export function drawSpecimen(canvas, chart, node, ancient) {
  const ctx = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height,
    random = rng(node.x * 31 + node.y);
  ctx.save();
  ctx.scale(w / 400, h / 132);
  ctx.fillStyle = ancient ? '#ece2c4' : '#102b3c';
  ctx.fillRect(0, 0, 400, 132);
  if (ancient) {
    const sky = ctx.createLinearGradient(0, 0, 0, 132);
    sky.addColorStop(0, '#f2e8ce');
    sky.addColorStop(0.68, '#e9dfbe');
    sky.addColorStop(1, '#c6d2b7');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 400, 132);
    ctx.strokeStyle = '#b7a579';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(318, 28, 12, 0, TAU);
    ctx.stroke();
    for (let row = 0; row < 2; row++) {
      const base = 77 + row * 14;
      const peaks = node.type === 'shoal' ? 3 : node.type === 'vortex' ? 7 : 5;
      for (let i = 0; i < peaks; i++) {
        const x = 36 + (i * 326) / peaks + random() * 26;
        const ht = node.type === 'shoal' ? 3 + random() * 6 : 10 + random() * 30;
        ridge(ctx, x, base + random() * 9, 27 + random() * 57, ht, Math.floor(random() * 90000), true);
      }
    }
    ctx.strokeStyle = 'rgba(71,103,91,.66)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let i = 0; i < 170; i++) {
      const x = random() * 400,
        y = 78 + random() * 53,
        len = 3 + random() * 24;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y - 1.7, x + len, y);
    }
    ctx.stroke();
    ctx.fillStyle = ctx.createPattern(chart.paper, 'repeat');
    ctx.fillRect(0, 0, 400, 132);
  } else {
    ctx.strokeStyle = '#315263';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let x = 0; x < 400; x += 20) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 132);
    }
    for (let y = 12; y < 132; y += 20) {
      ctx.moveTo(0, y);
      ctx.lineTo(400, y);
    }
    ctx.stroke();
    const grad = ctx.createLinearGradient(0, 22, 0, 132);
    grad.addColorStop(0, '#83be9e');
    grad.addColorStop(0.54, '#347975');
    grad.addColorStop(1, '#233957');
    for (let j = 0; j < 6; j++) {
      ctx.beginPath();
      for (let i = 0; i <= 400; i += 3) {
        const d = chart.depthAt(node.x + (i - 200) * 1.4, node.y + (j - 2) * 14);
        const y = 29 + Math.sqrt(d) * 2.2 + j * 3;
        if (i) ctx.lineTo(i, y);
        else ctx.moveTo(i, y);
      }
      ctx.strokeStyle = j === 0 ? '#b6efd0' : 'rgba(95,167,156,.85)';
      ctx.stroke();
      if (!j) {
        ctx.lineTo(400, 132);
        ctx.lineTo(0, 132);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }
    }
    ctx.font = '9px Consolas, monospace';
    ctx.fillStyle = '#cbebe0';
    ctx.fillText('MBES  /  ' + node.code, 10, 14);
  }
  ctx.restore();
}
