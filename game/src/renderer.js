/**
 * renderer.js
 * 双视界海面 Canvas 渲染器
 * 核心：以船只屏幕坐标为圆心的水墨晕染 / 高光谱脉冲波纹遮罩转场
 * - 古法视界：泛黄宣纸底、宋代针路舆图墨线、白浪碎波、福船木构与古法二十四山方位环
 * - 现代视界：深海冷黑、高光谱假彩色珊瑚礁坪、多波束等深线同心环、科考艇与高频声呐网格
 */

import { radToNavDeg } from './compass-tide.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = 800;
    this.height = 450;
    this.camera = { x: 300, y: 300, scale: 1.0 };
    this.offscreenA = document.createElement('canvas');
    this.offscreenB = document.createElement('canvas');
    this.ctxA = this.offscreenA.getContext('2d');
    this.ctxB = this.offscreenB.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  getDeckSize() {
    const shell = document.getElementById('deck-shell');
    const w = (shell && shell.clientWidth) || this.canvas.clientWidth || window.innerWidth || 800;
    const h = (shell && shell.clientHeight) || this.canvas.clientHeight || window.innerHeight || 450;
    return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
  }

  resize() {
    const { w, h } = this.getDeckSize();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = w;
    this.height = h;
    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.offscreenA.width = pw;
    this.offscreenA.height = ph;
    this.offscreenB.width = pw;
    this.offscreenB.height = ph;
  }

  viewportChanged() {
    const { w, h } = this.getDeckSize();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return w !== this.width || h !== this.height || dpr !== this.dpr;
  }

  render(game) {
    if (this.viewportChanged()) this.resize();

    // 更新摄像机平滑跟随船只
    const targetCamX = game.ship.x;
    const targetCamY = game.ship.y;
    this.camera.x += (targetCamX - this.camera.x) * 0.12;
    this.camera.y += (targetCamY - this.camera.y) * 0.12;

    const eraCtrl = game.eraCtrl;
    const trans = eraCtrl.transition;

    // 若正处于古今转场过程中，分别将古今两态渲染到两个离屏缓冲，再通过圆形扩散遮罩合成
    if (trans.active && trans.progress < 1) {
      this.ctxA.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctxB.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.renderSceneToContext(this.ctxA, game, trans.fromEra);
      this.renderSceneToContext(this.ctxB, game, trans.toEra);

      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      // 1. 底层绘制旧视界（像素级 1:1 拷贝）
      this.ctx.drawImage(this.offscreenA, 0, 0);

      // 2. 顶层带圆形波纹遮罩绘制新视界
      const maxR = Math.hypot(this.width, this.height) * 1.1;
      const curR = maxR * Math.sin(trans.progress * Math.PI * 0.5);

      this.ctx.save();
      this.ctx.beginPath();
      const shipScreen = this.worldToScreen(game.ship.x, game.ship.y);
      this.ctx.arc(shipScreen.x * this.dpr, shipScreen.y * this.dpr, curR * this.dpr, 0, Math.PI * 2);
      this.ctx.clip();
      this.ctx.drawImage(this.offscreenB, 0, 0);

      // 绘制扩散光环与波纹边缘
      this.ctx.beginPath();
      this.ctx.arc(shipScreen.x * this.dpr, shipScreen.y * this.dpr, curR * this.dpr, 0, Math.PI * 2);
      this.ctx.lineWidth = 6 * this.dpr;
      this.ctx.strokeStyle = trans.toEra === 'modern' ? '#00e5ff' : '#a6281e';
      this.ctx.shadowColor = trans.toEra === 'modern' ? '#1de9b6' : '#c29543';
      this.ctx.shadowBlur = 15 * this.dpr;
      this.ctx.stroke();
      this.ctx.restore();
    } else {
      // 常态单一视界渲染
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.renderSceneToContext(this.ctx, game, eraCtrl.current);
    }
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.camera.x) + this.width * 0.5,
      y: (wy - this.camera.y) + this.height * 0.5
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.width * 0.5) + this.camera.x,
      y: (sy - this.height * 0.5) + this.camera.y
    };
  }

  renderSceneToContext(ctx, game, era) {
    const isAncient = era === 'ancient';
    ctx.save();

    // 1. 背景绘制
    if (isAncient) {
      // 古法：泛黄宣纸微黄底色 + 水墨海流纹
      ctx.fillStyle = '#ebdcc7';
      ctx.fillRect(0, 0, this.width, this.height);
      this.drawAncientWaterGrid(ctx);
    } else {
      // 现代：深渊夜黑 + 荧光多波束等深测网
      ctx.fillStyle = '#03080e';
      ctx.fillRect(0, 0, this.width, this.height);
      this.drawModernBathymetryGrid(ctx);
    }

    // 视口平移
    ctx.translate(-this.camera.x + this.width * 0.5, -this.camera.y + this.height * 0.5);

    // 2. 规划针路与历史航迹
    this.drawRoutesAndTrails(ctx, game, isAncient);

    // 3. 岛礁盘、暗沙与沉船
    this.drawNodes(ctx, game, isAncient);

    // 4. 浮子 / 采样浮标
    this.drawBuoys(ctx, game, isAncient);

    // 5. 扫描波纹圈与测距声呐
    if (game.scanner && game.scanner.scanning) {
      this.drawScannerPulse(ctx, game, isAncient);
    }

    // 6. 船体与浪花尾迹
    this.drawShipAndWake(ctx, game, isAncient);

    ctx.restore();
  }

  drawAncientWaterGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 95, 65, 0.1)';
    ctx.lineWidth = 1;
    const step = 80;
    const startX = -(this.camera.x % step);
    const startY = -(this.camera.y % step);
    ctx.beginPath();
    for (let x = startX; x < this.width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = startY; y < this.height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawModernBathymetryGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.12)';
    ctx.lineWidth = 1;
    const step = 60;
    const startX = -(this.camera.x % step);
    const startY = -(this.camera.y % step);
    ctx.beginPath();
    for (let x = startX; x < this.width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = startY; y < this.height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();

    // 叠加微弱十字标记
    ctx.fillStyle = 'rgba(29, 233, 182, 0.25)';
    ctx.font = '10px Consolas, monospace';
    ctx.fillText('MULTIBEAM SONAR // WGS-84 BATHYMETRY ACTIVE', 20, this.height - 20);
    ctx.restore();
  }

  drawRoutesAndTrails(ctx, game, isAncient) {
    const { worldMap } = game;
    ctx.save();

    // 规划航线虚线
    ctx.beginPath();
    for (const r of worldMap.plannedRoutes) {
      ctx.moveTo(r.from.x, r.from.y);
      ctx.lineTo(r.to.x, r.to.y);
    }
    ctx.lineWidth = isAncient ? 2 : 1.5;
    ctx.strokeStyle = isAncient ? 'rgba(166, 40, 30, 0.45)' : 'rgba(0, 229, 255, 0.45)';
    ctx.setLineDash(isAncient ? [8, 6] : [4, 4]);
    ctx.stroke();

    // 针路文字标注
    ctx.font = isAncient ? '12px "STKaiti", serif' : '10px Consolas, monospace';
    ctx.fillStyle = isAncient ? '#822316' : '#00e5ff';
    ctx.setLineDash([]);
    for (const r of worldMap.plannedRoutes) {
      const midX = (r.from.x + r.to.x) * 0.5;
      const midY = (r.from.y + r.to.y) * 0.5;
      ctx.fillText(isAncient ? `${r.needle}·${r.geng}更` : `RTE:${r.needle}`, midX + 6, midY - 6);
    }

    // 历史实际走过航迹
    if (worldMap.trails.length > 1) {
      ctx.beginPath();
      ctx.moveTo(worldMap.trails[0].x, worldMap.trails[0].y);
      for (let i = 1; i < worldMap.trails.length; i++) {
        ctx.lineTo(worldMap.trails[i].x, worldMap.trails[i].y);
      }
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isAncient ? 'rgba(80, 50, 30, 0.6)' : 'rgba(100, 255, 218, 0.7)';
      ctx.stroke();
    }

    ctx.restore();
  }

  drawNodes(ctx, game, isAncient) {
    const { worldMap } = game;
    ctx.save();

    for (const node of worldMap.nodes) {
      ctx.save();
      ctx.translate(node.x, node.y);

      // 礁盘多层水色渲染（环礁、暗沙、海沟特征）
      const r = node.radius;

      if (isAncient) {
        // 古法：水墨晕染渐变 + 朱砂岛名
        const grad = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
        grad.addColorStop(0, node.waterColor);
        grad.addColorStop(0.7, 'rgba(60, 110, 95, 0.4)');
        grad.addColorStop(1, 'rgba(235, 220, 199, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // 礁脊轮廓
        ctx.strokeStyle = node.colorAncient;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 岛礁核心图标
        if (node.type === 'harbor') {
          ctx.fillStyle = '#a6281e';
          ctx.fillRect(-6, -6, 12, 12);
        } else if (node.type === 'shipwreck') {
          ctx.fillStyle = '#c29543';
          ctx.font = '16px serif';
          ctx.fillText('⚓', -8, 6);
        } else if (node.type === 'vortex') {
          // 回旋波纹
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.4, 0, Math.PI * 1.5);
          ctx.strokeStyle = '#2b6f63';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // 铭文注记
        ctx.font = 'bold 13px "STKaiti", serif';
        ctx.fillStyle = '#3a2312';
        ctx.shadowColor = '#fff';
        ctx.shadowBlur = 4;
        ctx.fillText(node.ancientName, r + 8, 4);

      } else {
        // 现代：高光谱假彩色 + 多波束等深线同心环
        const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
        grad.addColorStop(0, node.colorModern);
        grad.addColorStop(0.5, 'rgba(0, 188, 212, 0.3)');
        grad.addColorStop(1, 'rgba(3, 8, 14, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // 测深等深线同心虚线
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.6)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 靶向十字标
        ctx.strokeStyle = '#00e5ff';
        ctx.beginPath();
        ctx.moveTo(-8, 0); ctx.lineTo(8, 0);
        ctx.moveTo(0, -8); ctx.lineTo(0, 8);
        ctx.stroke();

        // 现代编号与学名
        ctx.font = '11px Consolas, monospace';
        ctx.fillStyle = '#00e5ff';
        ctx.shadowColor = '#00bcd4';
        ctx.shadowBlur = 6;
        ctx.fillText(`[${node.code}] ${node.modernName}`, r + 10, 4);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  drawBuoys(ctx, game, isAncient) {
    if (!game.buoys) return;
    for (const b of game.buoys) {
      ctx.save();
      ctx.translate(b.x, b.y);
      if (isAncient) {
        // 古法：木质浮子红布条
        ctx.fillStyle = '#a6281e';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      } else {
        // 现代：高亮闪烁浮标
        ctx.fillStyle = '#64ffda';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawScannerPulse(ctx, game, isAncient) {
    const { ship, scanner } = game;
    ctx.save();
    ctx.translate(ship.x, ship.y);

    const radius = scanner.pulseRadius || 80;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = isAncient ? 'rgba(166, 40, 30, 0.7)' : 'rgba(0, 229, 255, 0.8)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = isAncient ? 'rgba(194, 149, 67, 0.12)' : 'rgba(0, 229, 255, 0.15)';
    ctx.fill();

    ctx.restore();
  }

  drawShipAndWake(ctx, game, isAncient) {
    const { ship } = game;
    ctx.save();

    // 浪花白迹
    for (const w of ship.wake) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.fillStyle = isAncient
        ? `rgba(245, 240, 230, ${w.alpha * 0.7})`
        : `rgba(100, 255, 218, ${w.alpha * 0.6})`;
      ctx.fill();
      ctx.restore();
    }

    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    if (isAncient) {
      // 琼海潭门双桅福船：木质福船船型、双桅横桁、船尾楼与两舷吃水线
      // 船体
      ctx.beginPath();
      ctx.moveTo(22, 0);     // 船首
      ctx.lineTo(8, -9);     // 右前舷
      ctx.lineTo(-18, -8);   // 右后舷
      ctx.lineTo(-24, -5);   // 船尾右角
      ctx.lineTo(-24, 5);    // 船尾左角
      ctx.lineTo(-18, 8);    // 左后舷
      ctx.lineTo(8, 9);      // 左前舷
      ctx.closePath();
      ctx.fillStyle = '#693816'; // 楠木深褐
      ctx.fill();
      ctx.strokeStyle = '#c29543'; // 铜件金边
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 双桅主帆与头帆 (横向白帆)
      ctx.strokeStyle = '#fff8e7';
      ctx.lineWidth = 4;
      // 头帆
      ctx.beginPath();
      ctx.moveTo(4, -10);
      ctx.lineTo(4, 10);
      ctx.stroke();
      // 主帆
      ctx.beginPath();
      ctx.moveTo(-10, -12);
      ctx.lineTo(-10, 12);
      ctx.stroke();

      // 朱砂红旗
      ctx.fillStyle = '#a6281e';
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-28, -4);
      ctx.lineTo(-24, 0);
      ctx.fill();

    } else {
      // 现代综合海洋科考艇：流线型隐身舰艏、后置甲板仪器架、荧光航行灯
      ctx.beginPath();
      ctx.moveTo(24, 0);     // 锐角球鼻艏
      ctx.lineTo(6, -8);
      ctx.lineTo(-16, -7);
      ctx.lineTo(-22, -4);
      ctx.lineTo(-22, 4);
      ctx.lineTo(-16, 7);
      ctx.lineTo(6, 8);
      ctx.closePath();
      ctx.fillStyle = '#102a3a';
      ctx.fill();
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 舰桥玻璃视窗
      ctx.fillStyle = '#64ffda';
      ctx.fillRect(-2, -4, 8, 8);

      // 两舷航行灯
      ctx.fillStyle = '#ff1744'; // 左红
      ctx.fillRect(4, -8, 2, 2);
      ctx.fillStyle = '#00e676'; // 右绿
      ctx.fillRect(4, 6, 2, 2);
    }

    ctx.restore();
  }
}
