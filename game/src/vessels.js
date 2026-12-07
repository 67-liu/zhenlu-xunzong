import { MOUNTAINS_24 } from './compass-tide.js';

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
      const spread = side * (6 + (1 - t) * 19 + Math.sin(i * 0.62) * 0.8);
      const x = p.x - Math.cos(p.angle) * 20 + nx * spread,
        y = p.y - Math.sin(p.angle) * 20 + ny * spread;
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

function hull(ctx, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(29, 0);
  ctx.bezierCurveTo(19, -8, 7, -11, -16, -9);
  ctx.lineTo(-24, -6);
  ctx.quadraticCurveTo(-27, 0, -24, 6);
  ctx.lineTo(-16, 9);
  ctx.bezierCurveTo(5, 11, 21, 7, 29, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function sail(ctx, x, span, billow) {
  ctx.save();
  ctx.translate(x, 0);
  const silk = ctx.createLinearGradient(-3, 0, billow, 0);
  silk.addColorStop(0, '#a88355');
  silk.addColorStop(0.34, '#e8c993');
  silk.addColorStop(0.72, '#fff0c8');
  silk.addColorStop(1, '#cfad77');
  ctx.fillStyle = silk;
  ctx.strokeStyle = '#725539';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-2, -span);
  ctx.quadraticCurveTo(billow * 0.95, -span - 1, billow + 1, -span * 0.64);
  ctx.quadraticCurveTo(billow + 4, 0, billow - 1, span * 0.8);
  ctx.lineTo(-3, span);
  ctx.quadraticCurveTo(0, 0, -2, -span);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  for (let j = 1; j < 5; j++) {
    const y = -span + j * span * 0.4;
    ctx.moveTo(-2, y);
    ctx.quadraticCurveTo(billow * 0.55, y - 1, billow + 1, y * 0.82);
  }
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-2, -span - 1);
  ctx.lineTo(-3, span + 1);
  ctx.stroke();
  ctx.restore();
}

function sonarFan(ctx, t, active) {
  const radius = active ? 106 : 70;
  const beam = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
  beam.addColorStop(0, 'rgba(125,239,220,.28)');
  beam.addColorStop(1, 'rgba(107,223,219,.02)');
  ctx.fillStyle = beam;
  for (const sign of [-1, 1]) {
    const mid = sign * Math.PI * 0.48,
      half = 0.54;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, mid - half, mid + half);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    for (let j = 0; j <= 8; j++) {
      const a = mid - half + (j * half) / 4;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    ctx.strokeStyle = 'rgba(129,231,220,.21)';
    ctx.lineWidth = 0.65;
    ctx.stroke();
    const pulse = (t * 0.7) % 1;
    ctx.beginPath();
    ctx.arc(0, 0, 4 + (radius - 4) * pulse, mid - half, mid + half);
    ctx.strokeStyle = 'rgba(156,248,229,' + (1 - pulse) * 0.7 + ')';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

export function drawVessel(ctx, ship, ancient, time, scanning) {
  drawWake(ctx, ship, ancient);
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ancient) {
    hull(ctx, '#794a31', '#4a382d');
    ctx.save();
    ctx.scale(0.89, 0.76);
    hull(ctx, '#b88a58', '#d1b07b');
    ctx.restore();
    ctx.strokeStyle = '#835c3c';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let y = -4; y <= 4; y += 2) {
      ctx.moveTo(-19, y);
      ctx.lineTo(14 - Math.abs(y), y);
    }
    ctx.stroke();
    ctx.fillStyle = '#624433';
    ctx.fillRect(-22, -5, 6, 10);
    ctx.strokeStyle = '#e2c48b';
    ctx.strokeRect(-22, -5, 6, 10);
    ctx.beginPath();
    ctx.moveTo(-22, -6);
    ctx.lineTo(8, -12);
    ctx.lineTo(27, 0);
    ctx.lineTo(8, 12);
    ctx.lineTo(-22, 6);
    ctx.strokeStyle = '#69523b';
    ctx.stroke();
    sail(ctx, 5, 12, 5 + Math.sin(time * 1.8) * 0.7);
    sail(ctx, -11, 15, 7 + Math.sin(time * 1.8 + 0.4));
    ctx.beginPath();
    ctx.moveTo(-20, -1);
    ctx.lineTo(-30, -4 + Math.sin(time * 2.4));
    ctx.lineTo(-26, 0);
    ctx.lineTo(-20, 1);
    ctx.fillStyle = '#a8382b';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(31, 0);
    ctx.lineTo(19, -2.8);
    ctx.lineTo(22, 0);
    ctx.lineTo(19, 2.8);
    ctx.closePath();
    ctx.fillStyle = '#a8382b';
    ctx.fill();
    ctx.strokeStyle = '#f3d39c';
    ctx.lineWidth = 0.85;
    ctx.stroke();
  } else {
    sonarFan(ctx, time, scanning);
    hull(ctx, '#a7c5c1', '#102c39');
    ctx.save();
    ctx.scale(0.85, 0.74);
    hull(ctx, '#33515c', '#a6d6c9');
    ctx.restore();
    ctx.fillStyle = '#adc6bc';
    ctx.fillRect(-6, -6, 15, 12);
    ctx.fillStyle = '#244954';
    ctx.fillRect(5, -5, 3, 10);
    ctx.fillStyle = '#487681';
    ctx.fillRect(-4, -5, 6, 10);
    ctx.fillStyle = '#c7dbcc';
    ctx.fillRect(-15, -4, 6, 8);
    ctx.strokeStyle = '#82b2a8';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-21, -5, 6, 10);
    ctx.strokeStyle = '#daf4e8';
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(-3, -8);
    ctx.moveTo(-5, -7);
    ctx.lineTo(0, -9);
    ctx.stroke();
    ctx.fillStyle = '#f89476';
    ctx.fillRect(3, -8, 4, 1.7);
    ctx.fillStyle = '#91f7c9';
    ctx.fillRect(3, 6.5, 4, 1.7);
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
