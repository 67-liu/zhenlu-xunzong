import { resolveCompassNeedle, radToNavDeg, pxToGeng } from './compass-tide.js';
import { GENGLU_STANZAS, TRADITIONAL_GEAR_LORE } from './lore-data.js';
import { WATER_SIGNS, shortName, drawSpecimen, latitude, longitude } from './sea-chart.js';
import { drawCompass } from './vessels.js';

export class HUD {
  constructor() {
    this.el = {};
    for (const element of document.querySelectorAll('[id]')) this.el[element.id] = element;
    this.targetNodeIndex = 1;
    this.activeDialog = null;
    this.currentPlate = '';
    this.report = null;
  }
  get overlayOpen() {
    return this.activeDialog !== null;
  }
  get cardOpen() {
    return this.activeDialog === this.el['discovery-card'];
  }
  get harborOpen() {
    return this.activeDialog === this.el['harbor-dialog'];
  }
  get mapOpen() {
    return this.activeDialog === this.el['map-dialog'];
  }
  get reportOpen() {
    return this.activeDialog === this.el['voyage-report'];
  }
  setText(id, value) {
    const el = this.el[id],
      str = String(value);
    if (el.textContent !== str) el.textContent = str;
  }
  addLogEntry(message, day = 1) {
    const row = document.createElement('div'),
      date = document.createElement('small');
    row.className = 'log-item';
    date.textContent = '第' + day + '日';
    row.appendChild(date);
    row.appendChild(document.createTextNode(message));
    const log = this.el['log-content'];
    log.prepend(row);
    if (log.children.length > 30) log.lastChild.remove();
    this.setText('log-count', log.children.length);
  }

  refresh(game) {
    const { ship, resources, tide, eraCtrl, worldMap, renderer } = game,
      a = eraCtrl.isAncient,
      dict = eraCtrl.dict;
    if (this.era !== eraCtrl.current) {
      this.era = eraCtrl.current;
      const labels = {
        'app-subtitle': dict.appSubtitle,
        'mode-label': dict.modeLabel,
        'sector-title': a ? '南海更路舆图' : '南海遥感海图',
        'panel-title': a ? '勘察手记' : '科考遥测',
        'label-log-title': dict.logTitle,
        'route-key': a ? '针路' : '航线',
        'label-target-telemetry': dict.targetTelemetry,
        'lbl-target-type': dict.lblTargetType,
        'lbl-target-hazard': dict.lblTargetHazard,
        'lbl-target-value': dict.lblTargetValue,
        'lbl-target-cost': dict.lblTargetCost,
        'label-fuel': dict.labelFuel,
        'label-hull': dict.labelHull,
        'label-tide': dict.labelTide,
        'action-title': a ? '航行与观测' : '导航与探测',
        'plate-label': a ? '地貌小景 · 水色辨识' : '站点剖面 · 模拟水深',
        'btn-autopilot-txt': dict.autopilotBtn,
        'btn-starmap-txt': dict.mapBtn,
        'btn-probe-txt': dict.probeBtn,
        'lbl-scanning-desc': dict.scanningDesc,
        calibrate: dict.calibrateBtn,
        'lbl-engine-mode': dict.engineLabel,
        'mode-cruise': dict.modeCruise,
        'mode-overdrive': dict.modeOverdrive,
        'mode-science': dict.modeScience,
        'lbl-blessings': dict.blessingsLabel
      };
      for (const [id, str] of Object.entries(labels)) this.setText(id, str);
      this.el['flight-status'].title = dict.shipName;
      this.el['btn-era-toggle'].setAttribute('aria-pressed', String(!a));
      this.el['btn-era-toggle'].setAttribute(
        'aria-label',
        a ? '切换到现代遥感科考' : '切换到古法更路簿'
      );
      this.setText(
        'modules',
        a ? resources.modules.join(' · ') : TRADITIONAL_GEAR_LORE.map((m) => m.modernName).join(' · ')
      );
    }
    for (const id of ['fuel', 'hull']) {
      const text = Math.round(resources[id]) + '%';
      this.setText('val-' + id, text);
      if (this.el['bar-' + id].style.width !== text) this.el['bar-' + id].style.width = text;
    }
    this.setText('val-tide', a ? tide.ancientText : '潮高 +' + tide.tideHeightMeters + ' m');
    this.el['tide-slider'].setAttribute('aria-valuetext', a ? tide.ancientText : tide.modernText);
    this.setText('btn-scan-txt', game.scanner.scanning ? '校准锁定' : dict.scanBtn);
    this.setText('btn-sound', '声效 · ' + (game.audio.enabled ? '开' : '关'));
    this.setText('score-total', resources.score);
    this.setText('discovered-count', worldMap.discoveredCount + ' / ' + worldMap.nodes.length);
    this.setText('flight-status', ship.autopilotTarget ? '定向航行' : '手动操舵');
    const deg = radToNavDeg(ship.angle),
      needle = resolveCompassNeedle(deg);
    this.setText('needle-bearing', a ? needle.short : 'HDG');
    this.setText('needle-degrees', String(Math.round(deg) % 360).padStart(3, '0') + '°');
    drawCompass(this.el.compassCanvas, deg, a, performance.now() / 1000);
    const target = worldMap.nodes[this.targetNodeIndex];
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y),
      geng = pxToGeng(dist);
    const names = a ? target.ancientName.replace('）', '').split('（') : target.modernName.split('·');
    this.setText('target-name', names[0]);
    this.setText('target-alias', names.slice(1).join(' · '));
    this.setText('target-id', '[' + target.code + ']');
    this.setText(
      'plate-code',
      target.code +
        '  /  ' +
        (a ? target.depthTuo + ' 托' : Math.round(renderer.chart.depthAt(target.x, target.y)) + ' m')
    );
    this.setText('target-type', WATER_SIGNS[target.type][a ? 0 : 1]);
    this.setText('target-hazard', target.hazardLevel);
    this.setText('target-value', a ? target.valueAncient : target.valueModern);
    this.setText(
      'target-cost',
      a
        ? geng + ' 更 · 约 ' + Math.round(geng * 20) + ' 里'
        : Math.round(dist) + ' 链 · 约 ' + Math.round(dist * 0.1) + ' 海里'
    );
    this.setText('acquisition', dist < 160 ? dict.acquisitionReady : dict.acquisitionFar);
    const destination = ship.autopilotTarget;
    this.setText(
      'flight-objective',
      (destination ? '正在驶向 ' : '本次航向 · ') +
        (destination ? (a ? destination.ancientName : destination.modernName) : names[0])
    );
    this.setText(
      'coordinates',
      latitude(ship.y).toFixed(2) +
        '°N  ' +
        longitude(ship.x).toFixed(2) +
        '°E  /  ' +
        (a ? '实航' : 'SOG') +
        ' ' +
        ship.speedKnots.toFixed(1) +
        ' kn'
    );
    this.setText('performance', ship.speedKnots.toFixed(1) + ' 节');
    const scaleWidth = Math.round(renderer.camera.scale * 50) + 'px';
    if (!this.scaleBar) this.scaleBar = document.querySelector('.map-scale i');
    if (this.scaleBar.style.width !== scaleWidth) this.scaleBar.style.width = scaleWidth;
    const plate = target.id + this.era;
    if (this.currentPlate !== plate) {
      drawSpecimen(this.el['target-preview'], renderer.chart, target, a);
      this.currentPlate = plate;
    }
  }

  openDialog(id, game, focusId) {
    if (this.overlayOpen) return false;
    this.game = game;
    this.previousFocus = document.activeElement;
    game.keys = {};
    game.renderer.clearHover();
    const dialog = this.el[id];
    this.activeDialog = dialog;
    dialog.showModal();
    const focus = this.el[focusId];
    if (focus) focus.focus({ preventScroll: true });
    return true;
  }
  dismiss() {
    if (!this.activeDialog) return;
    this.activeDialog.close();
    this.activeDialog = null;
    const old = this.previousFocus;
    const restore =
      old && old !== document.body && old.getClientRects().length ? old : this.el.gameCanvas;
    restore.focus({ preventScroll: true });
    this.game.hudDirty = true;
    this.game.renderer.needsDraw = true;
  }
  showDiscoveryCard(game, node, locked) {
    if (!this.openDialog('discovery-card', game, 'choice-a')) return;
    const a = game.eraCtrl.isAncient,
      stanza = GENGLU_STANZAS[node.loreKey];
    this.setText('record-class', game.eraCtrl.dict.recordClassPrefix);
    this.setText('file-id', node.code);
    this.setText('sample-site', a ? node.ancientName : node.modernName);
    this.setText('discovery-title', shortName(node) + ' · 古今对读');
    this.setText('ancient-chant', stanza.chant);
    this.setText('ancient-account', node.storyAncient);
    this.setText('modern-note', stanza.modernNote);
    this.setText('modern-account', node.storyModern);
    this.setText('choice-a-title', a ? '投铅采样' : '采集样本');
    this.setText('choice-b-title', a ? '抄录针路' : '记录剖面');
    this.el['lock-badge'].hidden = !locked;
    drawSpecimen(this.el['discovery-icon'], game.renderer.chart, node, a);
  }
  closeDiscoveryCard() {
    if (!this.cardOpen) return;
    this.dismiss();
    const g = this.game;
    if (!this.report && g.worldMap.discoveredCount === g.worldMap.nodes.length) this.showReport(g);
  }
  showReport(g) {
    if (!this.openDialog('voyage-report', g, 'report-close')) return;
    if (!this.report) {
      this.report = {
        score: g.resources.score,
        fuel: Math.round(g.resources.fuel),
        hull: Math.round(g.resources.hull)
      };
      this.el['report-badge'].hidden = false;
    }
    this.setText('label-report-title', g.eraCtrl.dict.reportTitle);
    this.setText('report-title', '南海巡航勘定完竣');
    this.setText('report-story', '自潭门放洋，八处站点的水色与地貌均已入卷。');
    this.setText('report-archive', this.report.score);
    this.setText('report-score-unit', g.eraCtrl.dict.scoreUnit);
    this.setText(
      'report-ledger',
      '结卷时补给 ' + this.report.fuel + '% · 船体水密 ' + this.report.hull + '%'
    );
    const list = this.el['report-sites'];
    list.textContent = '';
    for (const n of g.worldMap.nodes) {
      const li = document.createElement('li');
      li.textContent = shortName(n);
      list.appendChild(li);
    }
  }
  openHarborDialog(g) {
    if (!this.openDialog('harbor-dialog', g, 'harbor-close')) return;
    const n = g.worldMap.getNode('tanmen'),
      a = g.eraCtrl.isAncient;
    this.setText('harbor-title', a ? '潭门草塘祖港' : '潭门海洋科考基地');
    this.setText('harbor-lore', a ? n.storyAncient : n.storyModern);
    this.setText('btn-bless-matsu', a ? '祭海补给 · 粮饷 +40' : '靠泊补给 · 续航 +40');
    this.setText('btn-repair-dock', a ? '修补水密 · 船体 +30' : '船坞维护 · 结构 +30');
    this.setText('harbor-receipt', '');
    drawSpecimen(this.el['harbor-canvas'], g.renderer.chart, n, a);
  }
  closeHarborDialog() {
    if (this.harborOpen) this.dismiss();
  }
  openMapDialog(g) {
    if (!this.openDialog('map-dialog', g, 'map-close')) return;
    const a = g.eraCtrl.isAncient;
    this.setText('map-dialog-title', a ? '南海针路全图' : '南海科考总览');
    this.setText('map-category', a ? '千里长沙 · 万里石塘' : 'ECDIS  /  航次总图');
    this._fullMapHits = g.renderer.overview(this.el['map-fullscreen-canvas'], g);
    const list = this.el['route-target-list'];
    list.textContent = '';
    for (const [idx, n] of g.worldMap.nodes.entries()) {
      const li = document.createElement('li'),
        btn = document.createElement('button'),
        distance = document.createElement('small');
      const d = Math.hypot(n.x - g.ship.x, n.y - g.ship.y);
      btn.textContent =
        (a ? shortName(n) : n.modernName.split('·')[0]) + (n.discovered ? ' · 已勘' : '');
      distance.textContent = a ? pxToGeng(d) + ' 更' : Math.round(d * 0.1) + ' NM';
      if (idx === this.targetNodeIndex) btn.classList.add('active');
      btn.appendChild(distance);
      li.appendChild(btn);
      list.appendChild(li);
      btn.onclick = () => this.pickMapTarget(g, idx);
    }
  }
  pickMapTarget(g, idx) {
    if (!this.mapOpen) return;
    this.targetNodeIndex = idx;
    g.setCourse(g.worldMap.nodes[idx]);
    this.refresh(g);
    this.closeMapDialog();
  }
  closeMapDialog() {
    if (this.mapOpen) this.dismiss();
  }
}
