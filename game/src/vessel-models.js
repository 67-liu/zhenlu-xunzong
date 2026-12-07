// Model space points forward along +x. Heights rise toward the top left of the chart.
export const VESSEL_SCALE = 1.3;
export const SUN_SHADOW = { x: 0.6, y: 0.8 };
const SAMPLES = 3;
const TAU = Math.PI * 2;
const sectors = 32;
const models = new Map();
const wood = new Path2D(
  'M29 0 Q21 -6 9 -8.2 Q-4 -10.4 -17 -8.9 L-24 -7.6 L-24.5 7.1 L-17 9 Q-2 10.3 11 7.5 Q24 4.5 29 0Z'
);
const steel = new Path2D(
  'M29 0 Q23 -5.8 14 -8.8 Q9 -10 -1 -10 L-20 -9.7 Q-24.1 -9.6 -24.4 -7.4 L-24.4 7.4 Q-24.1 9.6 -20 9.7 L-1 10 Q10 10 16 8 Q25 4.9 29 0Z'
);
export { wood as woodenFootprint };
const sailRows = [
  [3.7, -11.0, -2.2, -14.8],
  [3.6, -8.9, -6.6, -13.2],
  [3.2, -6.2, -9.6, -10.6],
  [2.7, -3.3, -11.6, -7.2],
  [2.1, -0.2, -12.5, -3.1],
  [1.2, 3.1, -12.3, 1.0],
  [0.2, 6.2, -11.2, 5.0],
  [-0.7, 8.9, -9.6, 8.7]
];
const sailOutline = new Path2D();
sailOutline.moveTo(sailRows[0][0], sailRows[0][1]);
sailOutline.lineTo(sailRows[0][2], sailRows[0][3]);
for (let i = 1; i < sailRows.length; i++) {
  const a = sailRows[i - 1],
    b = sailRows[i];
  sailOutline.quadraticCurveTo((a[2] + b[2]) / 2 + 0.7, (a[3] + b[3]) / 2, b[2], b[3]);
}
sailOutline.lineTo(-0.7, 8.9);
sailOutline.quadraticCurveTo(2.8, 0.4, 3.7, -11.0);
sailOutline.closePath();

function sprite(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * VESSEL_SCALE * SAMPLES);
  canvas.height = Math.ceil(h * VESSEL_SCALE * SAMPLES);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, canvas.width / 2, canvas.height / 2);
  ctx.lineCap = ctx.lineJoin = 'round';
  paint(ctx);
  return { canvas, w, h };
}
export function blit(ctx, s) {
  ctx.drawImage(s.canvas, -s.w / 2, -s.h / 2, s.w, s.h);
}
function tone(ctx, x, y, radius, down, colors) {
  const dx = radius * down.x,
    dy = radius * down.y;
  const g = ctx.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function ink(ctx, path, fill, line, width = 0.55) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(path);
  }
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
}
function lines(ctx, data, color, width) {
  ink(ctx, new Path2D(data), null, color, width);
}
function dot(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}
function rounded(x, y, w, h, r) {
  const p = new Path2D();
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
  return p;
}
function softMask(w, h, path, blur) {
  return sprite(w, h, (ctx) => {
    ctx.fillStyle = '#142931';
    // A small, cached penumbra without a hard silhouette or a per-frame blur filter.
    for (let y = -2; y <= 2; y++)
      for (let x = -2; x <= 2; x++) {
        const weight = Math.exp(-(x * x + y * y) * 0.52);
        ctx.save();
        ctx.translate(x * blur * 0.65, y * blur * 0.65);
        ctx.globalAlpha = weight * 0.33;
        ctx.fill(path);
        ctx.restore();
      }
  });
}
const shadows = {};
function shadowFor(name, shape, w, h, blur) {
  return shadows[name] || (shadows[name] = softMask(w, h, shape, blur));
}
function lift(ctx, d, height) {
  ctx.translate(-d.x * height, -d.y * height);
}
function scaledHull(ctx, shape, sx, sy, fill, stroke, width) {
  ctx.save();
  ctx.scale(sx, sy);
  ink(ctx, shape, fill, stroke, width);
  ctx.restore();
}

function timberDeck(ctx, d) {
  ink(ctx, wood, '#372821', '#362820', 0.9);
  lift(ctx, d, 1.15);
  ink(ctx, wood, tone(ctx, 0, 0, 11, d, ['#e8b57f', '#86502e', '#482e26']), '#623c2c', 0.65);
  lift(ctx, d, 1.15);
  ink(ctx, wood, '#805035', '#4c3126', 0.55);
  const floor = tone(ctx, 0, 0, 13, d, ['#93623c', '#c99158', '#e6b77a', '#a47247']);
  scaledHull(ctx, wood, 0.91, 0.78, floor, '#e4bb84', 0.85);
  ctx.save();
  ctx.scale(0.91, 0.78);
  ctx.clip(wood);
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) {
    const y = i * 2.5;
    ctx.moveTo(-26, y);
    ctx.quadraticCurveTo(2, y + 0.6, 27, y * 0.77);
    for (let x = -23 + ((i + 4) % 3) * 4; x < 24; x += 13) {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 2.35);
    }
  }
  ctx.strokeStyle = 'rgba(80,50,31,.62)';
  ctx.lineWidth = 0.35;
  ctx.stroke();
  ctx.restore();
  lines(ctx, 'M-22 -7.2 Q-1 -11 18 -5 M-22 7.1 Q0 10.8 18 5', '#efcb94', 0.65);
  // Painted prow, a carved eye and a stocked anchor on the foredeck.
  ink(ctx, new Path2D('M18 -5 Q24 -3.7 29 0 L20 3.6 L22.6 0Z'), '#a73528', '#61372b', 0.6);
  lines(ctx, 'M21 -3.5 Q25 -2.5 26.8 -0.5 M20.8 2.5 L25.7 0.4', '#f5ca83', 0.7);
  dot(ctx, 23.1, -1.5, 1.05, '#f5da94');
  dot(ctx, 23.15, -1.5, 0.45, '#302b25');
  lines(ctx, 'M14.2 -2 L17.8 2 M13.9 -0.3 L16 -2.1 M15.1 2.2 Q19 4.7 18.4 -0.7', '#403931', 0.85);
  dot(ctx, 14, -2.4, 0.7, '#645043');
  // Raised stern house, woven walls and two distinct planes of its upturned canopy.
  ink(ctx, new Path2D('M-23.2 -6 L-15.3 -6.5 L-14.5 6.3 L-23 6.5Z'), '#563c2d', '#3e3028');
  lines(ctx, 'M-22 -5 L-21.9 5.8 M-19 -5.8 L-18.8 6 M-16.4 -5.8 L-16.1 5.8', '#c59356', 0.72);
  ctx.save();
  lift(ctx, d, 2.0);
  const canopy = new Path2D(
    'M-24.7 -7.9 Q-20 -6.5 -15.3 -7.6 Q-14.7 -1 -13.1 6.5 Q-18.8 5.7 -24.5 7.7 Q-23.5 0 -24.7 -7.9Z'
  );
  ink(ctx, canopy, tone(ctx, -19, 0, 6, d, ['#d1ab70', '#967348', '#654c38']), '#49382b', 0.8);
  ctx.save();
  ctx.clip(canopy);
  for (let x = -24; x <= -13; x += 1.55)
    lines(ctx, 'M' + x + ' -8 Q' + (x + 1.6) + ' 0 ' + (x + 0.6) + ' 8', '#dfc38b', 0.38);
  lines(ctx, 'M-25 -1 Q-20 -2 -13 -2', '#493d30', 0.85);
  lines(ctx, 'M-25 -1.7 Q-20 -2.7 -13 -2.7', '#f0d599', 0.55);
  ctx.restore();
  ctx.restore();
  // Standing rigging remains visible in the clear spaces between the two sails.
  lines(ctx, 'M-22 -6 L-2.6 -12.5 L27 0 M-21 6 L-2.5 -11.7 M12 -8 L25.5 0', '#62543c', 0.48);
}

function battenSail(ctx, d) {
  ink(
    ctx,
    sailOutline,
    tone(ctx, -4, -2, 11, d, ['#fff6d6', '#eddeb9', '#b9a889', '#8f8373']),
    '#675640',
    0.72
  );
  ctx.save();
  ctx.clip(sailOutline);
  // Each pocket bulges between two stiff bamboo battens.
  for (let i = 1; i < sailRows.length; i++) {
    const a = sailRows[i - 1],
      b = sailRows[i];
    const p = new Path2D();
    p.moveTo(a[0], a[1]);
    p.quadraticCurveTo((a[0] + a[2]) / 2, a[1] + 0.5, a[2], a[3]);
    p.lineTo(b[2], b[3]);
    p.quadraticCurveTo((b[0] + b[2]) / 2, b[1] + 0.55, b[0], b[1]);
    p.closePath();
    const fold = ctx.createLinearGradient(0, a[1] - 0.25, 0, b[1] + 0.55);
    fold.addColorStop(0, 'rgba(101,74,49,.35)');
    fold.addColorStop(0.46, 'rgba(255,249,215,.42)');
    fold.addColorStop(1, 'rgba(250,235,194,.03)');
    ink(ctx, p, fold);
  }
  lines(ctx, 'M-2.5 -14 Q-3 -3 -6 9 M-4.4 -14 Q-5 -4 -7.8 9', 'rgba(141,109,74,.50)', 0.3);
  ctx.restore();
  for (const [x, y, tx, ty] of sailRows) {
    const b = new Path2D();
    b.moveTo(x + 0.4, y);
    b.quadraticCurveTo((x + tx) / 2, y + 0.5, tx - 0.55, ty);
    ink(ctx, b, null, '#715333', 0.88);
    ctx.save();
    ctx.translate(-0.1, -0.24);
    ink(ctx, b, null, '#dcc48a', 0.36);
    ctx.restore();
  }
  lines(ctx, 'M-0.8 9.8 Q2.1 0 3.9 -12', '#64472e', 1.05);
  lines(ctx, 'M-1.2 9.7 Q1.65 -0.2 3.5 -12', '#edd294', 0.43);
}
function dome(ctx, x, y, r, d) {
  dot(ctx, x + d.x * 0.6, y + d.y * 0.6, r + 0.24, '#566f79');
  const gx = x - d.x * r * 0.42,
    gy = y - d.y * r * 0.42;
  const glow = ctx.createRadialGradient(gx, gy, 0.1, x, y, r);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.42, '#f9ffff');
  glow.addColorStop(0.78, '#c7d8df');
  glow.addColorStop(1, '#7893a2');
  dot(ctx, x, y, r, glow);
}
function bridgeTier(ctx, d, x, y, w, h, height) {
  const rim = rounded(x, y, w, h, Math.min(2.6, h / 3));
  ink(ctx, rim, '#66818d', '#526e7c', 0.45);
  lift(ctx, d, height);
  ink(ctx, rim, tone(ctx, x + w / 2, 0, 9, d, ['#ffffff', '#fbfcf7', '#dce7e6']), '#a3b7b9', 0.48);
}
function researchDeck(ctx, d) {
  ink(ctx, steel, '#1d4462', '#122e45', 0.95);
  lift(ctx, d, 0.85);
  ink(ctx, steel, '#ed6543');
  lift(ctx, d, 0.92);
  ink(ctx, steel, tone(ctx, 0, 0, 13, d, ['#408db0', '#226184', '#1a486b']));
  lift(ctx, d, 0.85);
  scaledHull(ctx, steel, 0.986, 0.92, '#edf1e9', '#ffffff', 0.7);
  // A dark non-slip working deck carries the lab, winch and orange stern gantry.
  const aft = rounded(-23.5, -8.2, 18.6, 16.4, 1.25);
  ink(ctx, aft, '#334c59', '#95a6aa', 0.55);
  ctx.save();
  ctx.clip(aft);
  ctx.beginPath();
  for (let x = -33; x < 2; x += 2.1) {
    ctx.moveTo(x, -9);
    ctx.lineTo(x + 5, 9);
  }
  ctx.strokeStyle = '#566b74';
  ctx.lineWidth = 0.42;
  ctx.stroke();
  ctx.restore();
  lines(ctx, 'M-21.9 -6.4 L-7.1 -6.4 M-21.9 6.4 L-7.1 6.4', '#d5b774', 0.56);
  const lab = rounded(-16.6, 0.5, 7.3, 4.8, 0.45);
  ink(ctx, lab, '#adc3ca', '#223f51', 0.65);
  ctx.save();
  lift(ctx, d, 1.05);
  ink(ctx, lab, '#e0e7de', '#8297a2', 0.4);
  for (let x = -15.6; x < -9.5; x += 1.2) lines(ctx, 'M' + x + ' 1 L' + x + ' 4.8', '#869ea5', 0.42);
  ctx.restore();
  ink(ctx, rounded(-16.3, -4.9, 3.6, 4.1, 0.75), '#738893', '#233c4a', 0.6);
  lines(ctx, 'M-15.5 -4.5 L-15.5 -1.2 M-14.4 -4.5 L-14.4 -1.2', '#c0c9bd', 0.58);
  const gantry = 'M-16.9 -7 L-23.8 -2.8 L-23.8 2.8 L-16.9 7 M-21.9 -6.8 L-23.8 -2.8 M-21.9 6.8 L-23.8 2.8';
  lines(ctx, gantry, '#693e2f', 2.25);
  ctx.save();
  lift(ctx, d, 0.9);
  lines(ctx, gantry, '#ff7135', 1.75);
  lines(ctx, 'M-17 -7.15 L-23.95 -3 L-23.95 2.55', '#ffd294', 0.55);
  lines(ctx, 'M-20.3 -4.7 L-20.3 4.7', '#cf643a', 0.68);
  ctx.restore();
  lines(ctx, 'M-23.7 0 L-19.8 0 L-15 -2.9', '#cbd3c5', 0.48);
  lines(ctx, 'M-12.7 -5.8 L-17.3 -3.6 L-19.1 -0.9', '#ed8843', 1.15);
  // Anchors, twin chain runs and fairleads on the pointed foredeck.
  lines(ctx, 'M16.9 -2 L24.7 -1.6 M17.2 2 L24.7 1.4', '#526b75', 0.76);
  dot(ctx, 19.4, -1.9, 1.1, '#324b58');
  dot(ctx, 19.4, 1.7, 1.1, '#324b58');
  dot(ctx, 19.15, -2.2, 0.42, '#c2c9bd');
  dot(ctx, 19.15, 1.4, 0.42, '#c2c9bd');
  lines(ctx, 'M22.3 -3.6 Q26 -1.7 27.5 0 Q25.8 1.6 22.3 3.6', '#7894a0', 0.5);
  for (const side of [-1, 1]) {
    const y = side * 9.0;
    dot(ctx, 4.2, y, 1.22, side < 0 ? 'rgba(222,66,53,.48)' : 'rgba(57,182,129,.55)');
    dot(ctx, 4.2, y, 0.76, side < 0 ? '#ff5746' : '#65ffc2');
  }
  bridgeTier(ctx, d, -7.3, -7.7, 22.8, 15.4, 1.35);
  bridgeTier(ctx, d, -5.8, -6.5, 20.1, 13, 1.05);
  // The bridge face bows forward. White mullions divide the continuous dark glazing.
  const glass = new Path2D(
    'M9.8 -6 L12.9 -5 Q16 -2.9 16 0 Q15.9 3.3 12.6 5.1 L9.8 6 L11 3.5 Q13 -0.2 10.9 -3.6Z'
  );
  ink(ctx, glass, tone(ctx, 13, 0, 5, d, ['#598d9a', '#195164', '#102e42']), '#426373', 0.5);
  lines(
    ctx,
    'M11.9 -4.2 L13.2 -4.9 M12.2 -2.0 L15.1 -2.7 M12.5 0.3 L15.7 0.3 M11.9 2.7 L14.7 3.6',
    '#daeae7',
    0.48
  );
  bridgeTier(ctx, d, -4.9, -4.9, 14.6, 9.8, 0.9);
  dome(ctx, 0.0, -2.15, 2.25, d);
  dome(ctx, 4.8, 1.65, 1.8, d);
  lines(ctx, 'M5.4 -2.2 L7.6 -4.7 M5.4 -4.8 L9.2 -4.4', '#3a5766', 0.74);
  dot(ctx, 7.4, -4.7, 0.58, '#f9edc5');
}

export function vesselModel(ancient, heading) {
  const sector = ((Math.round((heading * sectors) / TAU) % sectors) + sectors) % sectors;
  let pair = models.get(sector);
  if (!pair) {
    const a = (sector * TAU) / sectors,
      c = Math.cos(a),
      s = Math.sin(a);
    const down = { x: SUN_SHADOW.x * c + SUN_SHADOW.y * s, y: SUN_SHADOW.y * c - SUN_SHADOW.x * s };
    // Prepare both hulls at the current bearing before the optical sweep can reveal either one.
    pair = [
      {
        body: sprite(76, 44, (ctx) => timberDeck(ctx, down)),
        hullShadow: shadowFor('wood', wood, 76, 44, 2.6),
        sail: sprite(34, 36, (ctx) => battenSail(ctx, down)),
        sailShadow: shadowFor('cloth', sailOutline, 38, 40, 1.65)
      },
      {
        body: sprite(76, 44, (ctx) => researchDeck(ctx, down)),
        hullShadow: shadowFor('steel', steel, 76, 44, 2.6)
      }
    ];
    if (models.size >= 12) models.delete(models.keys().next().value);
    models.set(sector, pair);
  }
  return pair[ancient ? 0 : 1];
}
