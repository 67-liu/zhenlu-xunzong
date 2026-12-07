import { MOUNTAINS_24 } from './compass-tide.js';
import { VESSEL_SCALE, SUN_SHADOW, woodenFootprint, vesselModel, blit } from './vessel-models.js';

const TAU = Math.PI * 2;

function spline(ctx, points, move = true) {
  if (move) ctx.moveTo(points[0].x, points[0].y);
  else ctx.lineTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1];
    ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

function drawWake(ctx, ship, ancient) {
  const wake = ship.wake;
  let start = 0;
  while (start < wake.length && wake[start].alpha < 0.045) start++;
  if (wake.length - start < 2) return;
  const samples = wake.slice(start);
  samples.push({ x: ship.x, y: ship.y, angle: ship.angle, alpha: samples[samples.length - 1].alpha });
  const tail = samples[0],
    head = samples[samples.length - 1],
    opacity = head.alpha;
  const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
  const pigment = ancient ? '65,102,99' : '123,234,221';
  grad.addColorStop(0, 'rgba(' + pigment + ',0)');
  grad.addColorStop(0.52, 'rgba(' + pigment + ',' + opacity * 0.34 + ')');
  grad.addColorStop(1, 'rgba(' + pigment + ',' + opacity * 0.86 + ')');
  function ribbon(side, halfWidth) {
    const a = [],
      b = [];
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i],
        t = i / (samples.length - 1),
        nx = -Math.sin(p.angle),
        ny = Math.cos(p.angle);
      const width = (0.35 + 0.65 * Math.sin(t * Math.PI * 0.8)) * halfWidth;
      const spread = side * (7.5 + (1 - t) * 19 + Math.sin(i * 0.62) * 0.8);
      const x = p.x - Math.cos(p.angle) * (24 * VESSEL_SCALE) + nx * spread,
        y = p.y - Math.sin(p.angle) * (24 * VESSEL_SCALE) + ny * spread;
      a.push({ x: x + nx * width, y: y + ny * width });
      b.push({ x: x - nx * width, y: y - ny * width });
    }
    ctx.beginPath();
    spline(ctx, a);
    spline(ctx, b.reverse(), false);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  ctx.fillStyle = grad;
  if (!ancient) {
    ctx.globalAlpha = 0.3;
    ribbon(0, 7);
    ribbon(-1, 4.5);
    ribbon(1, 4.5);
    ctx.globalAlpha = 1;
  }
  ribbon(-1, ancient ? 1.4 : 1.65);
  ribbon(1, ancient ? 1.05 : 1.65);
  ctx.restore();
}

const sailPlan = [
  { x: -2.2, y: -0.6, size: 1.0, angle: -0.12, height: 7.5 },
  { x: 11.4, y: 0.1, size: 0.73, angle: 0.11, height: 5.3 }
];
function sails(ctx, model, downX, downY, time, drive, shadow) {
  for (let i = 0; i < sailPlan.length; i++) {
    const sail = sailPlan[i];
    const sway = Math.sin(time * 1.8 + i * 0.65) * (0.012 + drive * 0.072);
    const offset = shadow ? sail.height : -2;
    ctx.save();
    ctx.translate(sail.x + downX * offset, sail.y + downY * offset);
    ctx.rotate(sail.angle + sway);
    ctx.scale(sail.size, sail.size * (shadow ? 0.87 : 1));
    blit(ctx, shadow ? model.sailShadow : model.sail);
    ctx.restore();
  }
}
function sternFlag(ctx, dx, dy, time, drive) {
  ctx.save();
  ctx.translate(-21 - dx * 3, -1 - dy * 3);
  const wave = Math.sin(time * (2.7 + drive * 2.5)) * (0.45 + 1.4 * drive);
  ctx.strokeStyle = '#68472e';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(-1.4, -4.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1.4, -4.6);
  ctx.bezierCurveTo(-4.5, -6.8 + wave, -6.6, -4.2 - wave, -9.7, -5.6 + wave);
  ctx.lineTo(-7.1, -3.7 + wave);
  ctx.lineTo(-8.2, -2.5 + wave);
  ctx.quadraticCurveTo(-4.1, -3.3 - wave, -0.75, -1.9);
  ctx.closePath();
  ctx.fillStyle = '#b23324';
  ctx.fill();
  ctx.lineWidth = 0.3;
  ctx.strokeStyle = '#d7a169';
  ctx.stroke();
  ctx.restore();
}

function surfaceWake(ctx, ancient, drive, forward, time) {
  if (drive < 0.015) return;
  ctx.save();
  ctx.lineCap = 'round';
  if (forward > 0) {
    const opening = 5 + drive * 7,
      length = 12 + drive * 24;
    for (const side of [-1, 1]) {
      const phase = (time * (0.85 + drive * 0.7) + (side + 1) * 0.11) % 1;
      ctx.beginPath();
      ctx.moveTo(29.1, side * 0.45);
      ctx.bezierCurveTo(25, side * 4, 19.2, side * 7.3, 29 - length, side * (8 + opening));
      ctx.bezierCurveTo(22, side * 9.2, 25.2, side * 4.1, 29.1, side * 0.45);
      ctx.fillStyle = 'rgba(249,255,244,' + (0.25 + 0.62 * drive) + ')';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(22 - 10 * phase, side * (7 + 5 * phase));
      ctx.quadraticCurveTo(
        17 - 10 * phase,
        side * (8.7 + 6 * phase),
        13 - length * 0.5 - 7 * phase,
        side * (10 + opening * 0.55 + phase * 5)
      );
      ctx.strokeStyle = 'rgba(241,254,245,' + drive * (1 - phase) * 0.78 + ')';
      ctx.lineWidth = 0.78;
      ctx.stroke();
    }
  }
  // Two braided propeller streams or a single, narrower rudder eddy start at the transom.
  const streams = ancient ? 1 : 2;
  for (let j = 0; j < streams; j++) {
    const side = j ? 1 : -1,
      y = ancient ? 0 : side * 3.6;
    const length = (ancient ? 11 : 18) + 16 * drive;
    const wash = ctx.createLinearGradient(-23, 0, -24 - length, 0);
    wash.addColorStop(0, 'rgba(244,255,244,' + (0.24 + 0.42 * drive) + ')');
    wash.addColorStop(1, 'rgba(202,246,232,0)');
    ctx.fillStyle = wash;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.moveTo(-23.8, y - 0.5);
    ctx.quadraticCurveTo(-28, y - 1.8, -24.2 - length, y - 3.2 + side * 2);
    ctx.quadraticCurveTo(-32, y + 2, -23.8, y + 0.5);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = wash;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const u = i / 18,
          x = -24.2 - u * length;
        const curl = Math.sin(u * 13 - time * (4 + drive * 3) + k * Math.PI) * (0.44 + u * 2.0);
        const yy = y + side * u * (ancient ? 0 : 2.3) + curl;
        if (i && (i + k * 3 + j) % 8 !== 5) ctx.lineTo(x, yy);
        else ctx.moveTo(x, yy);
      }
      ctx.lineWidth = k ? 0.44 : 0.82;
      ctx.stroke();
    }
  }
  ctx.restore();
}
function sonarFan(ctx, time, scanning, drive) {
  if (!scanning && drive < 0.55) return;
  ctx.save();
  // The forward wash is cast from the bow; the survey swaths originate at the keel transducer.
  ctx.translate(20, 0);
  const range = 20 + 27 * (scanning ? 1 : drive);
  const light = ctx.createRadialGradient(0, 0, 2, 0, 0, range);
  light.addColorStop(0, 'rgba(176,255,237,.26)');
  light.addColorStop(1, 'rgba(113,234,231,0)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range, -0.41, 0.41);
  ctx.fill();
  if (scanning) {
    ctx.translate(-18.5, 0);
    const radius = 82,
      pulse = (time * 0.77) % 1;
    const beam = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
    beam.addColorStop(0, 'rgba(124,246,223,.24)');
    beam.addColorStop(1, 'rgba(109,224,225,.026)');
    for (const side of [-1, 1]) {
      const mid = side * 1.48,
        half = 0.49;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, mid - half, mid + half);
      ctx.closePath();
      ctx.fillStyle = beam;
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const a = mid - half + (half * i) / 4;
        ctx.moveTo(0, 0);
        ctx.lineTo(radius * Math.cos(a), radius * Math.sin(a));
      }
      ctx.strokeStyle = 'rgba(143,239,228,.20)';
      ctx.lineWidth = 0.48;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 3 + (radius - 3) * pulse, mid - half, mid + half);
      ctx.strokeStyle = 'rgba(175,252,235,' + (1 - pulse) * 0.61 + ')';
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawVessel(ctx, ship, ancient, time, scanning) {
  drawWake(ctx, ship, ancient);
  const cos = Math.cos(ship.angle),
    sin = Math.sin(ship.angle);
  // Inverse rotation leaves offset and lighting fixed in chart space at every heading.
  const dx = SUN_SHADOW.x * cos + SUN_SHADOW.y * sin,
    dy = SUN_SHADOW.y * cos - SUN_SHADOW.x * sin;
  const drive = Math.max(0, Math.min(1, (ship.speedKnots - 0.6) / 10.5));
  const model = vesselModel(ancient, ship.angle);
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.scale(VESSEL_SCALE, VESSEL_SCALE);
  ctx.rotate(ship.angle);
  if (!ancient) sonarFan(ctx, time, scanning, drive);
  surfaceWake(ctx, ancient, drive, ship.vx * cos + ship.vy * sin, time);
  ctx.save();
  ctx.translate(dx * 4.1, dy * 4.1);
  ctx.globalAlpha = ancient ? 0.36 : 0.54;
  blit(ctx, model.hullShadow);
  ctx.restore();
  if (ancient) {
    ctx.save();
    ctx.globalAlpha = 0.21;
    sails(ctx, model, dx, dy, time, drive, true);
    ctx.restore();
  }
  blit(ctx, model.body);
  if (ancient) {
    ctx.save();
    // The second cast is clipped to the raised deck; the first remains on the water.
    ctx.translate(-dx * 2.3, -dy * 2.3);
    ctx.clip(woodenFootprint);
    ctx.translate(dx * 2.3, dy * 2.3);
    ctx.globalAlpha = 0.34;
    sails(ctx, model, dx * 0.72, dy * 0.72, time, drive, true);
    ctx.restore();
    sails(ctx, model, dx, dy, time, drive, false);
    sternFlag(ctx, dx, dy, time, drive);
  }
  ctx.restore();
}

export function drawCompass(canvas, deg, ancient, time) {
  const ctx = canvas.getContext('2d'),
    ink = ancient ? '#3e5a54' : '#a5d9ca',
    red = ancient ? '#a8382b' : '#89edcf',
    paper = ancient ? '#f3e8cb' : '#112b3b';
  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(canvas.width / 100, canvas.height / 100);
  ctx.translate(50, 51);
  ctx.strokeStyle = ink;
  ctx.fillStyle = paper;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(0, 0, 39, 0, TAU);
  ctx.fill();
  ctx.stroke();
  for (const r of [30, 35, 37.3]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU,
      r = i % 3 ? 36 : 33;
    ctx.moveTo(Math.sin(a) * r, -Math.cos(a) * r);
    ctx.lineTo(Math.sin(a) * 38.5, -Math.cos(a) * 38.5);
  }
  ctx.stroke();
  if (ancient) {
    ctx.font = '5px KaiTi, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const mountain of MOUNTAINS_24) {
      const angle = (mountain.deg * Math.PI) / 180;
      ctx.fillStyle = mountain.deg % 90 === 0 ? red : ink;
      ctx.fillText(mountain.name, Math.sin(angle) * 27.5, -Math.cos(angle) * 27.5);
    }
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      const r = i % 2 ? 16 : 22;
      ctx.fillStyle = i % 2 ? '#888369' : ink;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(0, 0);
      ctx.lineTo(-3.6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(3.6, 0);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    for (let j = 0; j < 12; j++) {
      const a = time * 1.4 - j * 0.052;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 30, a - 0.052, a);
      ctx.closePath();
      ctx.fillStyle = 'rgba(110,242,200,' + 0.26 * (1 - j / 12) + ')';
      ctx.fill();
    }
    ctx.strokeStyle = '#426e7d';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.lineTo(30, 0);
    ctx.moveTo(0, -30);
    ctx.lineTo(0, 30);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 8px Georgia, serif';
  for (const [s, x, y] of [
    ['N', 0, -45],
    ['E', 45, 0],
    ['S', 0, 44],
    ['W', -45, 0]
  ]) {
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = paper;
    ctx.strokeText(s, x, y);
    ctx.fillStyle = s === 'N' ? red : ink;
    ctx.fillText(s, x, y);
  }
  ctx.rotate((deg * Math.PI) / 180);
  ctx.fillStyle = red;
  ctx.strokeStyle = paper;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -31);
  ctx.lineTo(4.3, 5);
  ctx.lineTo(0, 2);
  ctx.lineTo(-4.3, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 2.3, 0, TAU);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.restore();
}
