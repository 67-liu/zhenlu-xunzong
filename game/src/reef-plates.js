const TAU = Math.PI * 2;
const ISOBATHS = [8, 12, 18, 28, 42, 65, 95, 135, 185];

export function chartRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function closedCurve(points) {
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
function polygon(points) {
  const p = new Path2D();
  p.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) p.lineTo(...points[i]);
  p.closePath();
  return p;
}
export function reliefWarp(n, angle) {
  return 1 + 0.13 * Math.sin(3 * angle + n.y) + 0.07 * Math.cos(5 * angle + n.x);
}
// Inverse of the relief's two oblique axes. One geographic unit here is one game-world unit.
function reefPoint(n, a, fraction) {
  const r = n.radius * reliefWarp(n, a) * fraction;
  const u = r * 1.45 * Math.cos(a),
    v = r * 0.93 * Math.sin(a);
  const x = (u - 0.29 * v) / (1 + 0.29 * 0.16);
  return [x, v + 0.16 * x];
}
function ring(n, fraction) {
  return closedCurve(Array.from({ length: 96 }, (_, i) => reefPoint(n, (i * TAU) / 96, fraction)));
}
function sampledContours(n, depth) {
  const loops = ISOBATHS.map(() => []);
  let maxX = n.radius * 1.45,
    maxY = n.radius;
  for (let i = 0; i < 96; i++) {
    const unit = reefPoint(n, (i * TAU) / 96, 1);
    const sample = (r) => depth(n.x + unit[0] * r, n.y + unit[1] * r);
    // The shallowest point on each radial transect is at r=.70 in the parent depth field.
    let r = 0.7;
    for (let k = 0; k < ISOBATHS.length; k++) {
      let lo = r,
        hi = r + 0.035;
      while (hi < 2.8 && sample(hi) < ISOBATHS[k]) {
        lo = hi;
        hi += 0.035;
      }
      for (let j = 0; j < 9; j++) {
        const mid = (lo + hi) / 2;
        if (sample(mid) < ISOBATHS[k]) lo = mid;
        else hi = mid;
      }
      r = (lo + hi) / 2;
      const x = unit[0] * r,
        y = unit[1] * r;
      loops[k].push([x, y]);
      maxX = Math.max(maxX, Math.abs(x));
      maxY = Math.max(maxY, Math.abs(y));
    }
  }
  return {
    curves: loops.map((points, i) => ({ depth: ISOBATHS[i], path: closedCurve(points) })),
    halfW: Math.ceil(maxX + 14),
    halfH: Math.ceil(maxY + 14)
  };
}

// Exposed shoreline footprints, as fractions of the station radius. Banks below datum are separate.
const COASTS = {
  qizhou: [
    [-0.95, 0.24, 0.24, 0.12, -0.38],
    [-0.62, 0.06, 0.2, 0.12, -0.4],
    [-0.42, -0.24, 0.22, 0.13, -0.2],
    [-0.12, -0.39, 0.24, 0.12, -0.36],
    [0.16, 0.01, 0.29, 0.15, -0.44],
    [0.52, -0.2, 0.22, 0.11, -0.48],
    [0.87, -0.38, 0.18, 0.1, -0.6]
  ],
  yongxing: [
    [-0.05, -0.02, 0.72, 0.29, -0.4],
    [0.79, -0.27, 0.11, 0.055, -0.2]
  ],
  nansha_shuangzi: [
    [-0.32, -0.22, 0.36, 0.16, -0.4],
    [0.25, 0.23, 0.42, 0.17, -0.47]
  ],
  huangyan: [
    [-0.63, -0.38, 0.077, 0.046, -0.3],
    [0.68, -0.22, 0.09, 0.052, -0.4]
  ]
};
const BANK_ARCS = {
  huaguang: [
    [-0.15, 0.78],
    [1.03, 2.72],
    [2.83, 3.93],
    [4.1, 5.89]
  ],
  huangyan: [
    [1.04, 2.88],
    [2.98, 4.5],
    [4.63, 6.31]
  ],
  zhongsha: [
    [0.06, 0.62],
    [0.9, 1.92],
    [2.15, 3.14],
    [3.8, 4.66],
    [5.02, 5.83]
  ],
  zenmu: [
    [2.7, 3.4],
    [3.56, 4.86],
    [5.22, 5.92]
  ],
  yongxing: [
    [0.12, 0.9],
    [2.22, 3.48],
    [4.15, 5.04]
  ],
  nansha_shuangzi: [
    [0.12, 1.32],
    [2.32, 3.38],
    [4.72, 5.82]
  ]
};
function sandRibbon(n, start, end, random) {
  const edge = [],
    back = [];
  const steps = Math.ceil((end - start) * 16);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      a = start + (end - start) * t,
      taper = Math.sin(Math.PI * t);
    const ridge = 0.73 + 0.024 * Math.sin(5 * a + n.x);
    edge.push(reefPoint(n, a, ridge + taper * (0.06 + 0.033 * random())));
    back.push(reefPoint(n, a, ridge - taper * (0.055 + 0.08 * random())));
  }
  return closedCurve(edge.concat(back.reverse()));
}
function landShape(n, def, random, i) {
  const [cx, cy, sx, sy, angle] = def,
    x = cx * n.radius,
    y = cy * n.radius;
  const w = sx * n.radius,
    h = sy * n.radius,
    ca = Math.cos(angle),
    sa = Math.sin(angle);
  const count = n.id === 'qizhou' ? 15 : 36;
  const pts = Array.from({ length: count }, (_, j) => {
    const a = (j * TAU) / count;
    const notch = n.id === 'qizhou' && (i + j) % 4 === 1 ? 0.21 : 0;
    const r = 0.93 + 0.075 * Math.sin(3 * a + i) - notch + random() * (n.id === 'qizhou' ? 0.23 : 0.1);
    const dx = w * r * Math.cos(a),
      dy = h * r * Math.sin(a);
    return [x + dx * ca - dy * sa, y + dx * sa + dy * ca];
  });
  return { x, y, w, h, angle, ca, sa, points: pts, path: polygon(pts), seed: Math.floor(random() * 99999) };
}
function flowLoop(x, y, rx, ry, turn) {
  const path = new Path2D();
  for (let j = 0; j <= 47; j++) {
    const u = j / 47,
      a = turn + u * TAU * 1.23,
      r = 1 - u * 0.78;
    const px = x + Math.cos(a) * rx * r,
      py = y + Math.sin(a) * ry * r;
    if (j) path.lineTo(px, py);
    else path.moveTo(px, py);
  }
  return path;
}
export function reefCurrentTraces(n, trails) {
  const path = new Path2D(),
    occupied = new Set();
  for (const trail of trails) {
    if (!trail.fast) continue;
    const section = [];
    for (const [wx, wy] of trail.points) {
      const x = wx - n.x,
        y = wy - n.y,
        relative = Math.hypot(x, y) / n.radius;
      if (relative < 0.48 || relative > 1.1) {
        if (section.length >= 5) break;
        section.length = 0;
      } else section.push([x, y]);
      if (section.length === 8) break;
    }
    if (section.length < 5) continue;
    const [x, y] = section[2],
      quadrant = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0);
    if (occupied.has(quadrant)) continue;
    occupied.add(quadrant);
    path.moveTo(...section[0]);
    for (let i = 1; i < section.length; i++) path.lineTo(...section[i]);
  }
  return path;
}
function drownedRidges(n) {
  const path = new Path2D();
  for (let i = 0; i < 4; i++)
    for (let j = 0; j <= 32; j++) {
      const x = (-0.65 + j * 0.039) * n.radius;
      const y = (0.24 - i * 0.108) * n.radius + Math.sin(j * 0.19 + i) * 2.8 - x * 0.17;
      if (j) path.lineTo(x, y);
      else path.moveTo(x, y);
    }
  return path;
}
export function createReef(n, depth) {
  const rng = chartRandom(n.x * 11 + n.y),
    isPort = n.type === 'harbor';
  const sampled = isPort ? { curves: [], halfW: 60, halfH: 46 } : sampledContours(n, depth);
  const lands = (COASTS[n.id] || []).map((p, i) => landShape(n, p, rng, i)).sort((a, b) => a.y - b.y);
  const banks = (BANK_ARCS[n.id] || []).map(([a, b]) => sandRibbon(n, a, b, rng));
  const rim = ring(n, 0.82),
    lagoon = ring(n, 0.56);
  const reefFlat = new Path2D(rim);
  reefFlat.addPath(lagoon);
  const isAtoll = n.type === 'atoll' || n.type === 'shipwreck' || n.id === 'zhongsha';
  const rocks = [];
  if (!isPort) {
    for (const [i, a] of (n.type === 'island' ? [0.85, 3.18] : [0.26, 2.25, 3.78]).entries()) {
      const [x, y] = reefPoint(n, a, [0.814, 0.706, 0.893][i]);
      rocks.push({ x, y, depth: depth(n.x + x, n.y + y) });
    }
  }
  const surf = [];
  function breaker(x, y, angle, size) {
    surf.push({ x, y, angle, size, style: Math.floor(rng() * 3) });
  }
  if (n.type === 'vortex' || n.type === 'island') {
    for (const l of lands) {
      const count = n.type === 'vortex' ? 6 : Math.ceil(l.w * 0.31);
      for (let j = 0; j < count; j++) {
        const a = (-0.28 + (j / count) * 0.86) * TAU + rng() * 0.19;
        const index = Math.floor(((a / TAU + 1) % 1) * l.points.length);
        const p = l.points[index],
          q = l.points[(index + 1) % l.points.length];
        const spread = n.type === 'vortex' ? 0.23 + rng() * 0.35 : 0.12 + rng() * 0.15;
        breaker(
          p[0] + (p[0] - l.x) * spread,
          p[1] + (p[1] - l.y) * spread,
          Math.atan2(q[1] - p[1], q[0] - p[0]),
          2.2 + rng() * (n.type === 'vortex' ? 3.0 : 1.7)
        );
      }
    }
  } else
    for (const [start, end] of BANK_ARCS[n.id] || []) {
      // Split only on a windward bank, never straight across a reef pass or a lagoon.
      const count = Math.ceil((end - start) * (n.type === 'shoal' ? 2.6 : 5.4));
      for (let j = 0; j < count; j++) {
        if (j % 5 === 3) continue;
        const a = start + ((end - start) * (j + rng() * 0.48)) / count,
          radius = 0.825 + rng() * 0.045;
        const [x, y] = reefPoint(n, a, radius),
          q = reefPoint(n, a + 0.055, radius);
        breaker(x, y, Math.atan2(q[1] - y, q[0] - x), 2.6 + rng() * 3.1);
      }
    }
  const swirl = n.type === 'vortex' ? flowLoop(0, 0, n.radius * 0.75, n.radius * 0.61, -0.4) : null;
  const beacon = isPort
    ? [-6, 7]
    : lands.length
      ? [lands[lands.length - 1].x, lands[lands.length - 1].y]
      : null;
  const wreck = n.type === 'shipwreck' ? [-n.radius * 0.29, n.radius * 0.2] : null;
  return {
    ...sampled,
    n,
    lands,
    banks,
    rim,
    lagoon,
    reefFlat,
    isAtoll,
    rocks,
    surf,
    swirl,
    currentTraces: null,
    ridges: n.id === 'zenmu' ? drownedRidges(n) : null,
    beacon,
    wreck,
    plates: []
  };
}

function paint(ctx, path, fill, stroke, width = 0.7) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(path);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
}
function stroke(ctx, path, color, width) {
  paint(ctx, path, null, color, width);
}
function mark(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}
const PIGMENT_UNIT = 1.48;
function bottomPigments(s) {
  // Paint one small plate at survey-pixel scale. Both materials sample the same coral heads
  // and drowned shelves. Ink diffuses across them; optical returns preserve their footprint.
  const n = s.n,
    unit = PIGMENT_UNIT,
    hw = Math.ceil((n.radius * 2.1) / unit),
    hh = Math.ceil((n.radius * 1.48) / unit);
  const width = hw * 2,
    height = hh * 2;
  const paper = new ImageData(width, height),
    sonar = new ImageData(width, height);
  const ink = paper.data,
    optical = sonar.data;
  const rand = chartRandom(n.x + 3 * n.y);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5 - hw) * unit,
        y = (j + 0.5 - hh) * unit;
      const u = (x + 0.29 * y) / (1.45 * n.radius),
        v = (y - 0.16 * x) / (0.93 * n.radius);
      const angle = Math.atan2(v, u),
        r = Math.hypot(u, v) / reliefWarp(n, angle);
      if (r > 1.27) continue;
      const wx = x + n.x,
        wy = y + n.y;
      const cross = Math.sin(wx * 0.083 + wy * 0.048 + 1.7 * Math.sin(wy * 0.093));
      const fine = Math.sin(wx * 0.24 - wy * 0.18 + 1.8 * Math.sin(wx * 0.123 + wy * 0.072));
      const grain = rand() - 0.5,
        patch = 0.49 + 0.22 * cross + 0.17 * fine + 0.12 * grain;
      let shore = 0;
      for (const l of s.lands) {
        const dx = x - l.x,
          dy = y - l.y;
        const along = (dx * l.ca + dy * l.sa) / (l.w + 4),
          across = (dy * l.ca - dx * l.sa) / (l.h + 4);
        shore = Math.max(shore, 1 - 0.4 * (along * along + across * across));
      }
      const shelf = Math.max(0, 1 - Math.abs(r - 0.71) / (0.13 + 0.11 * patch));
      let coral = shelf * (0.43 + 0.48 * patch);
      if (s.isAtoll && r < 0.59) coral += Math.max(0, patch - 0.53) * 0.88;
      if (n.type === 'vortex' || n.type === 'island') coral = shore * (0.7 + 0.27 * patch) + 0.13 * patch;
      if (n.id === 'zenmu') coral = (0.24 + 0.56 * patch) * Math.max(0, 1 - r * 0.7);
      coral = Math.min(1, coral);
      const edge = Math.min(1, Math.max(0, (1.27 - r) / 0.34));
      const offset = (j * width + i) * 4;
      const plume = shore * 0.48 + coral * 0.4 + patch * 0.1;
      ink[offset] = 81 + 91 * plume + grain * 10;
      ink[offset + 1] = 135 + 45 * plume + patch * 9;
      ink[offset + 2] = 129 + 12 * plume + grain * 7;
      ink[offset + 3] = Math.round(edge * (18 + coral * 50 + shore * 27 + patch * 31));
      const flat = Math.min(1, coral * (0.95 + 0.54 * patch)),
        glitter = grain * 13;
      optical[offset] = 32 + flat * 142 + patch * 20 + glitter;
      optical[offset + 1] = 115 + flat * 85 + patch * 23 + glitter * 0.65;
      optical[offset + 2] = 132 + flat * 28 + patch * 20 + glitter * 0.85;
      optical[offset + 3] = Math.round(edge * (119 + 48 * coral + patch * 38));
    }
  return [paper, sonar].map((im) => {
    const plate = document.createElement('canvas');
    plate.width = width;
    plate.height = height;
    plate.getContext('2d').putImageData(im, 0, 0);
    return plate;
  });
}
function placePigment(ctx, plate, ancient) {
  const w = plate.width * PIGMENT_UNIT,
    h = plate.height * PIGMENT_UNIT;
  ctx.save();
  ctx.imageSmoothingEnabled = ancient;
  ctx.drawImage(plate, -w / 2, -h / 2, w, h);
  ctx.restore();
}
function wash(ctx, s, pigment) {
  // Bands on both plates use the exact same solved contours; broad strokes soften only the ink edge.
  const { n, curves } = s;
  const rings = [
    [8, 'rgba(62,89,115,.052)', 2],
    [6, 'rgba(61,104,118,.06)', 1.6],
    [4, 'rgba(101,151,144,.10)', 1.25],
    [2, 'rgba(134,180,146,.12)', 1],
    [0, 'rgba(166,189,145,.14)', 0.8]
  ];
  for (const [i, color, feather] of rings) {
    if (n.type !== 'vortex' && n.type !== 'island') paint(ctx, curves[i].path, color, color, feather);
  }
  if (s.isAtoll) {
    ctx.fillStyle = '#a5bc91';
    ctx.fill(s.reefFlat, 'evenodd');
    const water = ctx.createLinearGradient(
      -n.radius * 0.6,
      -n.radius * 0.35,
      n.radius * 0.55,
      n.radius * 0.45
    );
    water.addColorStop(0, '#a4c39c');
    water.addColorStop(0.47, '#8cb8a5');
    water.addColorStop(1, '#77a89b');
    paint(ctx, s.lagoon, water, 'rgba(76,123,106,.62)', 0.8);
    stroke(ctx, s.lagoon, 'rgba(156,198,161,.43)', 3.2);
  }
  placePigment(ctx, pigment, true);
  ctx.fillStyle = n.type === 'shoal' ? '#a8bca0' : '#d4c69b';
  for (const bank of s.banks) {
    ctx.fill(bank);
    stroke(ctx, bank, 'rgba(109,122,86,.62)', 0.62);
  }
  const random = chartRandom(n.y + 319);
  ctx.beginPath();
  for (let j = 0; j < 116; j++) {
    const a = random() * TAU,
      q = reefPoint(n, a, 0.65 + random() * 0.18);
    const k = 1.1 + 2.3 * random();
    ctx.moveTo(...q);
    ctx.quadraticCurveTo(q[0] + k * 0.6, q[1] + 0.32, q[0] + k, q[1] - 0.7);
  }
  ctx.strokeStyle = 'rgba(77,101,76,.42)';
  ctx.lineWidth = 0.55;
  ctx.stroke();
  if (s.ridges) {
    stroke(ctx, s.ridges, 'rgba(103,130,98,.37)', 2.2);
    stroke(ctx, s.ridges, 'rgba(212,211,165,.73)', 0.72);
  }
}
function crag(ctx, l) {
  ctx.save();
  ctx.translate(l.x, l.y);
  const w = l.w,
    random = chartRandom(l.seed),
    h = l.w * (0.78 + random() * 0.65);
  const dx = (random() - 0.55) * w * 0.46;
  const shoulder = 0.36 + random() * 0.29;
  const mountain = polygon([
    [-w, 0.4],
    [-w * 0.88, -h * 0.24],
    [-w * 0.71, -h * 0.22],
    [-w * 0.57, -h * shoulder],
    [-w * 0.4, -h * (shoulder - 0.12)],
    [-w * 0.27, -h * 0.49],
    [dx, -h],
    [dx + w * 0.12, -h * 0.88],
    [w * 0.17, -h * 0.59],
    [w * 0.34, -h * 0.72],
    [w * 0.4, -h * 0.65],
    [w * 0.53, -h * 0.29],
    [w * 0.68, -h * 0.37],
    [w * 0.83, -h * 0.17],
    [w, 0.3],
    [w * 0.33, h * 0.13],
    [-w * 0.3, h * 0.11]
  ]);
  const mineral = ctx.createLinearGradient(-w, -h, w, h * 0.4);
  mineral.addColorStop(0, '#ded7ad');
  mineral.addColorStop(0.48, '#9aaa83');
  mineral.addColorStop(1, '#577668');
  paint(ctx, mountain, mineral, '#445d53', 0.9);
  paint(
    ctx,
    polygon([
      [dx, -h],
      [dx + 0.07 * w, -h * 0.38],
      [w * 0.4, h * 0.075],
      [w * 0.97, 0],
      [w * 0.49, -h * 0.29]
    ]),
    '#698775'
  );
  ctx.beginPath();
  for (let j = 0; j < 12; j++) {
    const a = j / 12,
      x = dx + a * w * 0.71,
      y = -h * (1 - a * 0.77);
    ctx.moveTo(x, y + 0.6);
    ctx.lineTo(x + w * (0.03 + random() * 0.09), y + h * 0.26);
    ctx.lineTo(x + w * 0.13, y + h * (0.29 + random() * 0.14));
  }
  ctx.strokeStyle = 'rgba(64,85,72,.75)';
  ctx.lineWidth = 0.52;
  ctx.stroke();
  const glint = new Path2D();
  glint.moveTo(-w * 0.66, -h * 0.31);
  glint.lineTo(-w * 0.5, -h * 0.26);
  glint.lineTo(dx, -h + 0.5);
  stroke(ctx, glint, '#e2d8ae', 0.83);
  ctx.beginPath();
  for (let i = 0; i < 13; i++) {
    const x = (random() - 0.51) * w * 1.45,
      y = h * (0.11 * random() - 0.01);
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.045, y - h * (0.035 + random() * 0.15));
  }
  ctx.strokeStyle = '#546c5a';
  ctx.lineWidth = 0.65;
  ctx.stroke();
  ctx.restore();
}
function grove(ctx, l, temple) {
  const random = chartRandom(l.seed);
  ctx.save();
  ctx.clip(l.path);
  const beach = ctx.createLinearGradient(l.x - l.w, l.y - l.h, l.x + l.w, l.y + l.h);
  beach.addColorStop(0, '#fbebc6');
  beach.addColorStop(0.54, '#eaddb0');
  beach.addColorStop(1, '#c8b787');
  paint(ctx, l.path, beach);
  for (let i = 0; i < Math.ceil(l.w * 1.65); i++) {
    const x = l.x + (random() - 0.5) * 1.94 * l.w;
    const y = l.y + (random() - 0.5) * l.h - (x - l.x) * 0.36;
    mark(ctx, x, y, 1 + random() * 2.1, 0.5 + random() * 1.0, i % 3 ? '#a4ad82' : '#79967a');
  }
  ctx.restore();
  if (l.w < 8) return;
  ctx.save();
  ctx.translate(l.x, l.y);
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.7) * l.w * 0.31,
      y = 1.1 - x * 0.39 + Math.sin(j * 3) * 2,
      h = 3.4 + random() * 3;
    const palm = new Path2D();
    palm.moveTo(x, y);
    palm.quadraticCurveTo(x + 0.9, y - h * 0.55, x + 0.1, y - h);
    for (let k = 0; k < 5; k++) {
      const s = k - 2;
      palm.moveTo(x + 0.1, y - h);
      palm.quadraticCurveTo(
        x + s * 1.45,
        y - h - 2.2 + Math.abs(s) * 0.28,
        x + s * 1.72,
        y - h + Math.abs(s) * 0.72
      );
    }
    stroke(ctx, palm, '#455f49', 0.68);
  }
  if (temple) {
    ctx.translate(l.w * 0.36, -l.w * 0.11);
    ctx.fillStyle = '#c2a576';
    ctx.fillRect(-3.4, -1.9, 6.8, 3.4);
    paint(
      ctx,
      new Path2D('M-5 -2 Q-2.2 -2.1 -1.1 -4.6 L1.8 -4.6 Q2.1 -2.6 5 -3 L3.1 -1.1 L-3.8 -.7Z'),
      '#8c4c37',
      '#644b37',
      0.55
    );
    ctx.fillStyle = '#6a553d';
    ctx.fillRect(-0.65, -1.3, 1.3, 2.6);
  }
  ctx.restore();
}
const waves = [
  new Path2D(
    'M-5 1.4 Q-3 1.7 -1.1 -.5 Q.4 -2.7 1.6 -1.8 Q.7 -1.6 .8 -.4 Q2.6 1.4 5 .15 M-3 2.9 Q-.4 3.0 2 1.6'
  ),
  new Path2D('M-5 .6 Q-3.8 1 -2 -.4 Q-.6 -1.6 1 .05 Q2.2 1.05 4 -.25 M.6 1.9 Q3 2 5.1 .7'),
  new Path2D('M-4.4 1.1 Q-2.6 1.8 .2 -.5 M1.1 -.8 l1.2 -.3 M-2.8 2.75 Q.4 2.5 3.2 .9 M3.9 .5 l.7 -.3')
];
const oldRock = new Path2D('M-4 1.2 L-2.3 .3 L-.75 -2.6 L.9 -.3 L2.0 -.95 L3.7 1.2');
function oldNote(ctx, text, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.065);
  ctx.font = '7.5px KaiTi, STKaiti, SimSun, serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(235,224,190,.82)';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = '#954533';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
function port(ctx, ancient) {
  const pier = new Path2D('M-38 -19 L-9 -5 L-4 1 L-6 7 M-23 -12 L-27 -3 M-17 -9 L-21 .3');
  stroke(ctx, pier, ancient ? '#64513d' : '#142f43', ancient ? 3.7 : 4.5);
  stroke(ctx, pier, ancient ? '#cfb58a' : '#c9d8bc', ancient ? 2.2 : 2.8);
  const plank = new Path2D();
  for (let i = 0; i < 11; i++) {
    const x = -37 + i * 2.6,
      y = -18.4 + i * 1.24;
    plank.moveTo(x - 0.35, y + 1);
    plank.lineTo(x + 0.48, y - 0.82);
  }
  stroke(ctx, plank, ancient ? '#846a48' : '#73959a', 0.62);
}
function paintInk(ctx, s, pigment) {
  const n = s.n;
  if (n.type === 'harbor') {
    port(ctx, true);
    return;
  }
  wash(ctx, s, pigment);
  if (s.swirl) {
    if (s.currentTraces) stroke(ctx, s.currentTraces, 'rgba(74,110,106,.55)', 0.72);
    stroke(ctx, s.swirl, 'rgba(68,107,101,.56)', 0.82);
    ctx.save();
    ctx.scale(0.86, 0.86);
    stroke(ctx, s.swirl, 'rgba(255,248,212,.65)', 0.92);
    ctx.restore();
  }
  for (const l of s.lands) {
    paint(ctx, l.path, n.id === 'qizhou' ? '#b0af88' : '#e7dab1', '#657862', 0.85);
    if (n.id === 'qizhou' || n.id === 'huangyan') crag(ctx, l);
    else grove(ctx, l, n.id === 'yongxing');
  }
  for (const a of s.surf) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.angle);
    ctx.scale(a.size / 5, 0.72 + a.size * 0.04);
    stroke(ctx, waves[a.style], 'rgba(99,129,119,.40)', 1.25);
    ctx.translate(0, -0.32);
    stroke(ctx, waves[a.style], '#fff9e1', 0.81);
    ctx.restore();
  }
  for (const rock of s.rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    paint(ctx, oldRock, '#75816c', '#455b52', 0.6);
    stroke(ctx, waves[1], '#faf3d9', 0.63);
    ctx.restore();
  }
  if (s.swirl) oldNote(ctx, '回鱼急溜', n.radius * 0.57, n.radius * 0.5);
  if (s.wreck) {
    const [x, y] = s.wreck;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.24);
    ctx.strokeStyle = '#a34a38';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 3.6, 0, 0.2, TAU);
    ctx.stroke();
    ctx.restore();
    oldNote(ctx, '沉舟', x + 13, y + 3);
  } else if (n.type === 'shoal') {
    oldNote(ctx, n.id === 'zenmu' ? '暗沙' : '伏礁', n.radius * 0.16, n.radius * 0.27);
  }
}

function spectralBottom(ctx, s, pigment) {
  const n = s.n;
  const palette = [
    'rgba(147,225,193,.55)',
    'rgba(108,206,179,.55)',
    'rgba(56,171,158,.52)',
    'rgba(34,143,149,.49)',
    'rgba(31,114,140,.46)',
    'rgba(38,93,130,.42)',
    'rgba(57,77,122,.39)',
    'rgba(57,67,113,.32)',
    'rgba(67,62,106,.21)'
  ];
  for (let i = s.curves.length - 1; i >= 0; i--) {
    const curve = s.curves[i];
    paint(
      ctx,
      curve.path,
      palette[i],
      i % 3 === 1 ? 'rgba(169,223,220,.8)' : 'rgba(137,206,213,.61)',
      i % 3 === 1 ? 0.76 : 0.46
    );
  }
  if (s.isAtoll) {
    ctx.fillStyle = 'rgba(157,222,183,.65)';
    ctx.fill(s.reefFlat, 'evenodd');
    paint(ctx, s.lagoon, '#338e8d', '#94dcc7', 0.95);
  }
  placePigment(ctx, pigment, false);
  // Spectral samples are spatially clustered returns with discrete footprints in a survey swath.
  const rand = chartRandom(n.x + 13 * n.y);
  ctx.save();
  ctx.clip(s.rim);
  const pixelColors = s.isAtoll
    ? ['#b3dfbb', '#d6dfad', '#479c8d', '#8ed6af']
    : ['#6cb9a9', '#91c5a2', '#4da6a2', '#b5d8b0'];
  for (let j = 0; j < (s.isAtoll ? 260 : 108); j++) {
    const a = rand() * TAU,
      r = 0.49 + rand() * 0.36,
      [x, y] = reefPoint(n, a, r);
    ctx.fillStyle = pixelColors[(j + Math.floor(a * 4)) % 4];
    ctx.globalAlpha = 0.25 + rand() * 0.46;
    ctx.fillRect(Math.round(x), Math.round(y), 1.0 + rand() * 2.7, 0.6 + rand() * 1.1);
  }
  ctx.restore();
  for (const b of s.banks) {
    const bright = n.type === 'shoal' ? '#a4d8b9' : '#d0dcaa';
    paint(ctx, b, bright, '#d7ebc7', 0.68);
  }
  if (s.ridges) stroke(ctx, s.ridges, '#b3dabb', 0.78);
  const returns = new Path2D();
  for (const p of s.surf) {
    const dx = Math.cos(p.angle) * p.size * 0.44,
      dy = Math.sin(p.angle) * p.size * 0.44;
    returns.moveTo(p.x - dx, p.y - dy);
    returns.lineTo(p.x + dx, p.y + dy);
  }
  stroke(ctx, returns, 'rgba(202,238,203,.72)', 0.6);
}
function hatchCoast(ctx, l) {
  // A hard orthographic shore and a clipped cartographic land tint, using the same survey footprint.
  paint(ctx, l.path, '#cfcc93', '#183b4b', 2);
  ctx.save();
  ctx.clip(l.path);
  const hatch = new Path2D();
  const extent = l.w + l.h + 2;
  for (let i = -extent * 2; i < extent * 2; i += 3.1) {
    hatch.moveTo(l.x + i, l.y + extent);
    hatch.lineTo(l.x + i + extent, l.y - extent);
  }
  stroke(ctx, hatch, '#8e987e', 0.65);
  ctx.restore();
  stroke(ctx, l.path, '#f1edbd', 0.78);
}
function hotSpots(ctx, s) {
  const n = s.n;
  // The vortex is centered on the very same node as the current simulation and the ink spiral.
  const path = s.swirl;
  if (path) {
    ctx.save();
    ctx.setLineDash([2.5, 2.8]);
    stroke(ctx, path, 'rgba(132,244,174,.77)', 0.88);
    if (s.currentTraces) stroke(ctx, s.currentTraces, 'rgba(157,242,187,.73)', 0.86);
    ctx.restore();
  }
  const rand = chartRandom(53 * n.x + n.y);
  const hits = new Path2D();
  const count = path ? 120 : 36;
  for (let i = 0; i < count; i++) {
    const a = path ? -0.42 + rand() * TAU : 2.7 + rand() * 0.93;
    let x, y;
    if (path) {
      const radius = n.radius * (0.42 + 0.34 * rand());
      x = Math.cos(a) * radius;
      y = Math.sin(a) * radius * 0.82;
    } else [x, y] = reefPoint(n, a, 0.88 + rand() * 0.17);
    hits.rect(x, y, 0.9, 0.8);
  }
  paint(ctx, hits, path ? 'rgba(117,240,165,.65)' : 'rgba(123,231,175,.52)');
}
const submergedRock = new Path2D('M-3.4 0 H3.4 M0 -3.4 V3.4 M-2.45 -2.45 L2.45 2.45 M-2.45 2.45 L2.45 -2.45');
const wreckMark = new Path2D('M-5.8 0 H5.8 M-3.7 -1.9 V1.9 M0 -2.9 V2.9 M3.7 -1.9 V1.9');
function typeOnWater(ctx, str, x, y) {
  ctx.font = 'bold 6.4px Consolas, Menlo, monospace';
  ctx.lineWidth = 1.65;
  ctx.strokeStyle = '#24525f';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = '#e1f2db';
  ctx.fillText(str, x, y);
}
function hazardSymbols(ctx, s) {
  const n = s.n;
  if (n.type === 'shoal' || s.wreck) {
    ctx.save();
    ctx.setLineDash([3.5, 2.8]);
    stroke(ctx, s.rim, '#184f83', 1.48);
    ctx.lineDashOffset = 1;
    stroke(ctx, s.rim, '#82c9ed', 0.66);
    ctx.restore();
  }
  for (const [i, rock] of s.rocks.entries()) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.lineJoin = 'round';
    stroke(ctx, submergedRock, '#d2ecd7', 1.65);
    stroke(ctx, submergedRock, '#234f65', 0.78);
    if (i !== 1 && (n.type !== 'vortex' || i === 0)) typeOnWater(ctx, rock.depth.toFixed(1) + 'm', 4.3, -2.5);
    ctx.restore();
  }
  if (s.wreck) {
    ctx.save();
    ctx.translate(...s.wreck);
    ctx.rotate(-0.28);
    ctx.fillStyle = 'rgba(115,232,214,.12)';
    ctx.fillRect(-14, -9, 28, 18);
    const grid = new Path2D();
    for (let x = -14; x <= 14; x += 3.5) {
      grid.moveTo(x, -9);
      grid.lineTo(x, 9);
    }
    for (let y = -9; y <= 9; y += 3) {
      grid.moveTo(-14, y);
      grid.lineTo(14, y);
    }
    stroke(ctx, grid, 'rgba(162,237,224,.58)', 0.45);
    ctx.setLineDash([1.5, 1.5]);
    ctx.strokeStyle = '#b8dfd2';
    ctx.lineWidth = 0.65;
    ctx.strokeRect(-14, -9, 28, 18);
    ctx.setLineDash([]);
    stroke(ctx, wreckMark, '#ddedd6', 2);
    stroke(ctx, wreckMark, '#28495d', 0.98);
    ctx.restore();
    typeOnWater(ctx, 'Wk', s.wreck[0] + 8, s.wreck[1] + 9);
  }
}
function beaconMark(ctx, s) {
  if (!s.beacon) return;
  const [x, y] = s.beacon;
  ctx.save();
  ctx.translate(x, y);
  const tower = new Path2D('M0 0 L-1.6 -4.4 L-1.2 -7.1 L1.2 -7.1 L1.6 -4.4Z M-2.2 -7.2 L0 -9.4 L2.2 -7.2Z');
  paint(ctx, tower, '#dfdec0', '#193e4f', 0.84);
  mark(ctx, 0, 0, 1.35, 1.35, '#233e4d');
  const flare = new Path2D('M0 -7.2 Q2.9 -10.8 5.9 -10.8 Q4.2 -8.5 0 -7.2Z');
  paint(ctx, flare, '#d5a8c2', '#925e8c', 0.45);
  ctx.restore();
}
function paintSurvey(ctx, s, pigment) {
  if (s.n.type === 'harbor') port(ctx, false);
  else {
    spectralBottom(ctx, s, pigment);
    hotSpots(ctx, s);
    for (const l of s.lands) hatchCoast(ctx, l);
    hazardSymbols(ctx, s);
    if (s.n.id === 'yongxing') {
      const l = s.lands.reduce((a, b) => (a.w > b.w ? a : b));
      ctx.save();
      ctx.translate(l.x + 6, l.y - 2);
      ctx.rotate(-0.38);
      ctx.fillStyle = '#49656a';
      ctx.fillRect(-5, -1.1, 10, 2.2);
      ctx.strokeStyle = '#edf1c2';
      ctx.lineWidth = 0.55;
      ctx.strokeRect(-5, -1.1, 10, 2.2);
      ctx.fillStyle = '#7a8c7d';
      ctx.fillRect(-1, 2, 3.5, 2);
      ctx.restore();
    }
  }
  beaconMark(ctx, s);
}
function paintPlate(s, ancient, paper, pigment) {
  const c = document.createElement('canvas'),
    scale = 2;
  c.width = s.halfW * 2 * scale;
  c.height = s.halfH * 2 * scale;
  const ctx = c.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, s.halfW * scale, s.halfH * scale);
  ctx.lineJoin = ctx.lineCap = 'round';
  if (ancient) {
    paintInk(ctx, s, pigment);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = ctx.createPattern(paper, 'repeat');
    ctx.fillRect(-s.halfW, -s.halfH, 2 * s.halfW, 2 * s.halfH);
  } else paintSurvey(ctx, s, pigment);
  return c;
}
export function prepareReefPlates(s, paper) {
  if (s.plates.length) return;
  const pigments = s.n.type === 'harbor' ? [] : bottomPigments(s);
  s.plates = [paintPlate(s, true, paper, pigments[0]), paintPlate(s, false, paper, pigments[1])];
  for (const pigment of pigments) pigment.width = 1;
}
export function drawReefSignals(ctx, s, ancient, time) {
  if (ancient) {
    // Only the rising whitecaps move; their anchors stay on the registered breaker line.
    for (let i = 0; i < s.surf.length; i += 3) {
      const p = s.surf[i],
        pulse = 0.5 + 0.5 * Math.sin(time * 1.85 + i * 1.63);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.translate(0, -pulse * 0.7);
      ctx.scale(p.size / 5, 1);
      stroke(ctx, waves[p.style], 'rgba(255,253,233,' + pulse * 0.63 + ')', 0.72);
      ctx.restore();
    }
  } else if (s.beacon) {
    const pulse = Math.max(0, Math.cos(time * 2.6 + s.n.y * 0.01)) ** 8;
    if (pulse > 0.035) {
      const [x, y] = s.beacon;
      mark(ctx, x, y - 7.5, 2 + pulse * 1.6, 2 + pulse * 1.6, 'rgba(248,226,159,' + pulse * 0.26 + ')');
      mark(ctx, x, y - 7.5, 1.05, 1.05, 'rgba(255,247,203,' + pulse + ')');
    }
  }
}
