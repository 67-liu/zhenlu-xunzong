/**
 * hud.js
 * 双主题 HUD 交互控制器、二十四山罗盘/雷达绘制、更路考释叙事卡与全景海图弹窗
 */

import { resolveCompassNeedle, radToNavDeg, pxToGeng, MOUNTAINS_24 } from './compass-tide.js';
import { GENGLU_STANZAS } from './lore-data.js';

export class HUD {
  constructor() {
    this.logEl = document.getElementById('log-content');
    this.compassCanvas = document.getElementById('compassCanvas');
    this.compassCtx = this.compassCanvas ? this.compassCanvas.getContext('2d') : null;
    this.targetCanvas = document.getElementById('target-preview');
    this.targetCtx = this.targetCanvas ? this.targetCanvas.getContext('2d') : null;
    this.cardOpen = false;
    this.harborOpen = false;
    this.mapOpen = false;
    this.targetNodeIndex = 1; // 默认聚焦七洲洋
  }

  addLogEntry(message, day = 1) {
    if (!this.logEl) return;
    const div = document.createElement('div');
    div.className = 'log-item';
    div.innerHTML = `<small>第${day}日</small><span>${message}</span>`;
    this.logEl.prepend(div);
    if (this.logEl.children.length > 30) {
      this.logEl.removeChild(this.logEl.lastChild);
    }
  }

  refresh(game) {
    const { ship, resources, tide, eraCtrl, worldMap, engineMode } = game;
    const isAncient = eraCtrl.isAncient;
    const dict = eraCtrl.dict;

    // 1. 顶栏文字与资源条
    this.setText('app-title', dict.appTitle);
    this.setText('app-subtitle', dict.appSubtitle);
    this.setText('mode-label', dict.modeLabel);
    this.setText('label-fuel', dict.labelFuel);
    this.setText('label-hull', dict.labelHull);
    this.setText('label-tide', dict.labelTide);
    this.setText('label-log-title', dict.logTitle);
    this.setText('label-target-telemetry', dict.targetTelemetry);
    this.setText('lbl-target-type', dict.lblTargetType);
    this.setText('lbl-target-hazard', dict.lblTargetHazard);
    this.setText('lbl-target-value', dict.lblTargetValue);
    this.setText('lbl-target-cost', dict.lblTargetCost);
    this.setText('lbl-scanning-desc', dict.scanningDesc);
    this.setText('calibrate', dict.calibrateBtn);
    this.setText('btn-autopilot-txt', dict.autopilotBtn);
    this.setText('btn-scan-txt', dict.scanBtn);
    this.setText('btn-starmap-txt', dict.mapBtn);
    this.setText('btn-probe-txt', dict.probeBtn);
    this.setText('lbl-engine-mode', dict.engineLabel);
    this.setText('mode-cruise', dict.modeCruise);
    this.setText('mode-overdrive', dict.modeOverdrive);
    this.setText('mode-science', dict.modeScience);
    this.setText('lbl-blessings', dict.blessingsLabel);

    // 资源数值更新
    const fuelPct = Math.round(resources.fuel);
    const hullPct = Math.round(resources.hull);
    const fuelBar = document.getElementById('bar-fuel');
    const hullBar = document.getElementById('bar-hull');
    if (fuelBar) fuelBar.style.width = `${fuelPct}%`;
    if (hullBar) hullBar.style.width = `${hullPct}%`;
    this.setText('val-fuel', `${fuelPct}%`);
    this.setText('val-hull', `${hullPct}%`);
    this.setText('val-tide', isAncient ? tide.ancientText : tide.modernText);
    this.setText('tide-offset-text', isAncient ? `更水：${tide.dayName}·${tide.tideTitle}` : `天文潮：+${tide.tideHeightMeters}m`);

    // 2. 罗经针位指示解算
    const navDeg = radToNavDeg(ship.angle);
    const needle = resolveCompassNeedle(navDeg);
    this.setText('needle-bearing', needle.full);
    this.setText('needle-degrees', `${needle.deg}°`);

    // 绘制罗盘
    this.drawCompass(navDeg, needle, isAncient);

    // 3. 目标岛礁遥测信息
    const nodes = worldMap.nodes;
    if (this.targetNodeIndex >= nodes.length) this.targetNodeIndex = 0;
    const targetNode = nodes[this.targetNodeIndex];
    if (targetNode) {
      this.setText('target-id', `[${targetNode.code}]`);
      this.setText('target-name', isAncient ? targetNode.ancientName : targetNode.modernName);
      this.setText('target-type', isAncient ? targetNode.hazardLevel : targetNode.type);
      this.setText('target-hazard', targetNode.hazardLevel);
      this.setText('target-value', isAncient ? targetNode.valueAncient : targetNode.valueModern);

      const distPx = Math.hypot(targetNode.x - ship.x, targetNode.y - ship.y);
      const geng = pxToGeng(distPx);
      this.setText('target-cost', isAncient ? `${geng} 更 · 约 ${Math.round(geng * 20)} 里` : `${Math.round(distPx)} 链 · 约 ${Math.round(distPx * 0.1)} 海里`);

      const canAcquire = distPx < 220;
      this.setText('acquisition', canAcquire ? dict.acquisitionReady : dict.acquisitionFar);

      this.drawTargetPreview(targetNode, isAncient);
    }

    // 4. 底部航行状态与坐标
    const coordLat = (15.5 + (2000 - ship.y) * 0.002).toFixed(2);
    const coordLon = (111.0 + ship.x * 0.002).toFixed(2);
    this.setText('coordinates', `位标: ${coordLat}°N, ${coordLon}°E · 航速 ${ship.speedKnots} 节`);

    // 工况状态描述
    this.setText('performance', `航速: ${ship.speedKnots} 节 · ${isAncient ? '顺季风扬帆' : '双机柴电静音推进'}`);

    // 模块列表
    this.renderModules(resources.modules);
  }

  setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  renderModules(modules) {
    const box = document.getElementById('modules');
    if (!box) return;
    box.innerHTML = '';
    for (const m of modules) {
      const span = document.createElement('span');
      span.className = 'badge-item';
      span.textContent = m;
      box.appendChild(span);
    }
  }

  drawCompass(navDeg, needle, isAncient) {
    if (!this.compassCtx || !this.compassCanvas) return;
    const ctx = this.compassCtx;
    const w = this.compassCanvas.width;
    const h = this.compassCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = cx - 8;

    ctx.clearRect(0, 0, w, h);

    if (isAncient) {
      // 古法二十四山木罗盘
      // 外盘楠木色
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#4a2912';
      ctx.fill();
      ctx.strokeStyle = '#c29543';
      ctx.lineWidth = 3;
      ctx.stroke();

      // 内盘天池宣纸白
      ctx.beginPath();
      ctx.arc(cx, cy, r - 18, 0, Math.PI * 2);
      ctx.fillStyle = '#f4ede2';
      ctx.fill();

      // 罗盘二十四山刻度（随船只航向旋转）
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-navDeg * Math.PI / 180);

      ctx.font = '10px "STKaiti", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const m of MOUNTAINS_24) {
        ctx.save();
        ctx.rotate(m.deg * Math.PI / 180);
        ctx.fillStyle = (m.name === '子' || m.name === '午' || m.name === '卯' || m.name === '酉') ? '#a6281e' : '#2b231a';
        ctx.fillText(m.name, 0, -r + 10);
        ctx.strokeStyle = '#8c6b45';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -r + 16);
        ctx.lineTo(0, -r + 20);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 固定磁针（天池中央红黑菱形磁针）
      ctx.save();
      ctx.translate(cx, cy);
      // 北端朱砂红
      ctx.fillStyle = '#a6281e';
      ctx.beginPath();
      ctx.moveTo(0, -r + 26);
      ctx.lineTo(5, 0);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      // 南端黑铁色
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.moveTo(0, r - 26);
      ctx.lineTo(5, 0);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      // 铜钉轴心
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#c29543';
      ctx.fill();
      ctx.restore();

    } else {
      // 现代雷达显示器
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#06131c';
      ctx.fill();
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 同心圆雷达刻度
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.33, 0, Math.PI * 2);
      ctx.arc(cx, cy, r * 0.66, 0, Math.PI * 2);
      ctx.stroke();

      // 旋转扫描线
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(navDeg * Math.PI / 180);
      ctx.strokeStyle = '#64ffda';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r + 2);
      ctx.stroke();
      ctx.restore();

      // 方位度数文字
      ctx.font = '10px Consolas, monospace';
      ctx.fillStyle = '#00e5ff';
      ctx.textAlign = 'center';
      ctx.fillText('N 000°', cx, 14);
    }
  }

  drawTargetPreview(target, isAncient) {
    if (!this.targetCtx || !this.targetCanvas) return;
    const ctx = this.targetCtx;
    const w = this.targetCanvas.width;
    const h = this.targetCanvas.height;

    ctx.clearRect(0, 0, w, h);

    if (isAncient) {
      // 古法水墨微缩图
      ctx.fillStyle = '#dfd3c3';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = target.waterColor;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.5, w * 0.35, h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#3a2717';
      ctx.font = '12px "STKaiti", serif';
      ctx.fillText(target.ancientName, 12, 20);
    } else {
      // 现代高光谱多波束假彩色
      ctx.fillStyle = '#040d14';
      ctx.fillRect(0, 0, w, h);

      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 5, w * 0.5, h * 0.5, w * 0.4);
      grad.addColorStop(0, '#1de9b6');
      grad.addColorStop(0.7, '#005b64');
      grad.addColorStop(1, '#040d14');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#00e5ff';
      ctx.font = '10px Consolas, monospace';
      ctx.fillText(`SONAR 3D // ${target.code}`, 12, 18);
    }
  }

  showDiscoveryCard(game, node) {
    this.cardOpen = true;
    const card = document.getElementById('discovery-card');
    if (!card) return;

    card.classList.remove('hidden');

    const isAncient = game.eraCtrl.isAncient;
    const stanza = GENGLU_STANZAS[node.loreKey] || { chant: '更路口诀传承未断。', modernNote: '深海科考节点。' };

    this.setText('file-id', `更字第 · ${node.code}`);
    this.setText('sample-site', isAncient ? node.ancientName : node.modernName);
    this.setText('discovery-title', isAncient ? `${node.ancientName} · 水色辨析` : `${node.modernName} · 多波束地貌`);
    this.setText('discovery-text', isAncient
      ? `${stanza.chant} \n\n${node.storyAncient}`
      : `${stanza.modernNote} \n\n${node.storyModern}`);

    // 绘制卡片特色岛礁大图
    const c = document.getElementById('discovery-icon');
    if (c) {
      const ctx = c.getContext('2d');
      ctx.fillStyle = isAncient ? '#3d5248' : '#03141f';
      ctx.fillRect(0, 0, c.width, c.height);

      // 绘制珊瑚礁与水体
      ctx.beginPath();
      ctx.arc(c.width * 0.5, c.height * 0.5, 80, 0, Math.PI * 2);
      ctx.fillStyle = isAncient ? '#629677' : '#00e5ff';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = isAncient ? '20px "STKaiti", serif' : '16px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isAncient ? `【${node.ancientName}】二十四山更路存卷` : `[${node.code}] HIGH-RESOLUTION BATHYMETRY`, c.width * 0.5, c.height * 0.5 + 6);
    }
  }

  closeDiscoveryCard() {
    this.cardOpen = false;
    const card = document.getElementById('discovery-card');
    if (card) card.classList.add('hidden');
  }

  openHarborDialog(game) {
    this.harborOpen = true;
    const d = document.getElementById('harbor-dialog');
    if (d && typeof d.showModal === 'function') d.showModal();
    else if (d) d.setAttribute('open', '');
    this.drawHarborCanvas(game);
  }

  closeHarborDialog() {
    this.harborOpen = false;
    const d = document.getElementById('harbor-dialog');
    if (d && typeof d.close === 'function') d.close();
    else if (d) d.removeAttribute('open');
  }

  openMapDialog(game) {
    this.mapOpen = true;
    const d = document.getElementById('map-dialog');
    if (d && typeof d.showModal === 'function') d.showModal();
    else if (d) d.setAttribute('open', '');
    if (game) this.renderFullMap(game);
  }

  closeMapDialog() {
    this.mapOpen = false;
    const d = document.getElementById('map-dialog');
    if (d && typeof d.close === 'function') d.close();
    else if (d) d.removeAttribute('open');
  }

  drawHarborCanvas(game) {
    const c = document.getElementById('harbor-canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const isAncient = !game || game.eraCtrl.isAncient;

    ctx.fillStyle = isAncient ? '#e8d8c0' : '#051520';
    ctx.fillRect(0, 0, w, h);

    // 港池水域
    ctx.fillStyle = isAncient ? '#3b6d72' : '#0a2d3d';
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.62, w * 0.42, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // 妈祖行宫 / 科考栈桥
    ctx.fillStyle = isAncient ? '#a6281e' : '#00e5ff';
    ctx.fillRect(w * 0.44, h * 0.16, w * 0.14, h * 0.15);
    ctx.fillStyle = isAncient ? '#4a2912' : '#64ffda';
    ctx.font = isAncient ? 'bold 16px "STKaiti", serif' : '14px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isAncient ? '潭门天后宫 · 祭海平安' : 'TANMEN MARINE RESEARCH BASE', w * 0.5, h * 0.12);
  }

  renderFullMap(game) {
    const c = document.getElementById('map-fullscreen-canvas');
    const list = document.getElementById('route-target-list');
    if (!c || !game) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const isAncient = game.eraCtrl.isAncient;

    // 世界范围 0~1800 x 0~2100 缩放到 900x520
    const mapX = wx => (wx / 1800) * (w - 80) + 40;
    const mapY = wy => (wy / 2100) * (h - 60) + 30;

    ctx.fillStyle = isAncient ? '#ebdcc7' : '#040d15';
    ctx.fillRect(0, 0, w, h);

    // 经纬网格
    ctx.strokeStyle = isAncient ? 'rgba(120,90,60,0.18)' : 'rgba(0,229,255,0.15)';
    ctx.lineWidth = 1;
    for (let x = 60; x < w; x += 90) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 50; y < h; y += 70) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // 规划更路航线
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = isAncient ? '#a6281e' : '#00e5ff';
    ctx.lineWidth = 1.8;
    for (const r of game.worldMap.plannedRoutes) {
      ctx.beginPath();
      ctx.moveTo(mapX(r.from.x), mapY(r.from.y));
      ctx.lineTo(mapX(r.to.x), mapY(r.to.y));
      ctx.stroke();
    }
    ctx.restore();

    // 已走航迹
    if (game.worldMap.trails.length > 1) {
      ctx.beginPath();
      ctx.moveTo(mapX(game.worldMap.trails[0].x), mapY(game.worldMap.trails[0].y));
      for (let i = 1; i < game.worldMap.trails.length; i++) {
        ctx.lineTo(mapX(game.worldMap.trails[i].x), mapY(game.worldMap.trails[i].y));
      }
      ctx.strokeStyle = isAncient ? '#4a2912' : '#64ffda';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 岛礁节点
    this._fullMapHits = [];
    game.worldMap.nodes.forEach((node, idx) => {
      const nx = mapX(node.x);
      const ny = mapY(node.y);
      this._fullMapHits.push({ idx, node, x: nx, y: ny });

      ctx.beginPath();
      ctx.arc(nx, ny, idx === this.targetNodeIndex ? 9 : 6, 0, Math.PI * 2);
      ctx.fillStyle = idx === this.targetNodeIndex
        ? (isAncient ? '#a6281e' : '#00e5ff')
        : (node.discovered ? '#c29543' : '#5f7d78');
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = isAncient ? '#2b221a' : '#e0f7fa';
      ctx.font = isAncient ? '13px "STKaiti", serif' : '11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(isAncient ? node.ancientName : `[${node.code}] ${node.modernName}`, nx + 11, ny + 4);
    });

    // 当前船位
    const sx = mapX(game.ship.x);
    const sy = mapY(game.ship.y);
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffab00';
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.stroke();

    // 右侧岛礁快速跳转列表
    if (list) {
      list.innerHTML = '';
      game.worldMap.nodes.forEach((node, idx) => {
        const li = document.createElement('li');
        const distGeng = pxToGeng(Math.hypot(node.x - game.ship.x, node.y - game.ship.y));
        li.textContent = `${isAncient ? node.ancientName : node.modernName} (${distGeng}更)`;
        if (idx === this.targetNodeIndex) {
          li.style.borderColor = 'var(--cinnabar)';
          li.style.fontWeight = 'bold';
        }
        li.onclick = () => {
          this.targetNodeIndex = idx;
          game.ship.autopilotTarget = node;
          game.ship.angle = Math.atan2(node.y - game.ship.y, node.x - game.ship.x);
          game.log(`【海图定针】选定【${isAncient ? node.ancientName : node.modernName}】，顺风起航！`);
          game.hudDirty = true;
          this.closeMapDialog();
        };
        list.appendChild(li);
      });
    }
  }
}
