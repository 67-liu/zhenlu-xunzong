export class Scanner {
  constructor() {
    this.scanning = false;
    this.target = null;
    this.progress = 0;
    this.pulseRadius = 60;
    this.wavePhase = 0;
    this.peakTarget = 65;
    this.missUntil = 0;
  }
  initWaveformCanvas(canvas) {
    this.canvasWave = canvas;
    this.ctxWave = canvas.getContext('2d');
    this.box = document.getElementById('scan-progress');
    this.scanButton = document.getElementById('btn-scan');
    this.percent = document.getElementById('scan-percent');
    this.pane = document.getElementById('flight-instruments');
  }
  get value() {
    return Math.sin(this.wavePhase * 2) * 50 + 50;
  }
  get inBand() {
    return Math.abs(this.value - this.peakTarget) < 20;
  }

  start(game, targetNode) {
    if (this.scanning || game.hud.overlayOpen) return;
    this.scanning = true;
    this.target = targetNode || game.worldMap.findNearest(game.ship.x, game.ship.y, 160);
    this.progress = 0;
    this.pulseRadius = 60;
    this.peakTarget = Math.floor(45 + Math.random() * 35);
    this.missUntil = 0;
    this.percent.textContent = '0';
    this.box.hidden = false;
    delete this.box.dataset.feedback;
    this.scanButton.setAttribute('aria-expanded', 'true');
    this.priorScroll = this.pane.scrollTop;
    const bottom = this.box.offsetTop + this.box.offsetHeight;
    if (bottom > this.pane.scrollTop + this.pane.clientHeight)
      this.pane.scrollTop = bottom - this.pane.clientHeight + 5;
    this.scanScroll = this.pane.scrollTop;
    game.audio.playScanPulse(game.eraCtrl.isAncient);
    this.drawWaveform(game.eraCtrl.isAncient);
    game.log(
      game.eraCtrl.isAncient
        ? '【望水辨色】放下测深锤，游标进入金带时投铅。'
        : '【多波束扫测】正在采集回波，游标进入金带时锁定。'
    );
  }
  cancel() {
    const restoreScroll = Math.abs(this.pane.scrollTop - this.scanScroll) < 3;
    this.scanning = false;
    this.target = null;
    this.progress = 0;
    this.box.hidden = true;
    this.scanButton.setAttribute('aria-expanded', 'false');
    if (restoreScroll) this.pane.scrollTop = this.priorScroll;
  }
  advance(game) {
    if (!this.scanning) return;
    this.pulseRadius += 2.2;
    if (this.pulseRadius > 260) this.pulseRadius = 40;
    this.progress += 0.45;
    this.wavePhase += 0.08;
    if (this.progress >= 100) this.complete(game, true);
  }
  calibrate(game) {
    if (!this.scanning || game.hud.overlayOpen) return;
    if (this.inBand) {
      game.resources.addScore(100);
      game.log(
        game.eraCtrl.isAncient
          ? '【水色辨准】投铅命中，取回完整活沙。绩点 +100'
          : '【共振锁定】高信噪比回波闭合。绩点 +100'
      );
      game.flashLock();
      this.complete(game, false);
    } else {
      this.missUntil = performance.now() + 400;
      this.box.dataset.feedback = 'miss';
      game.flashNotice('偏离金带，等待下一次交会。');
      game.log(
        game.eraCtrl.isAncient
          ? '【落铅偏倚】水流推偏了铅锤，再看一次金带。'
          : '【回波失锁】信号偏离校准区，可再次锁定。'
      );
    }
  }
  complete(game, autoTimedOut) {
    const node = this.target || game.worldMap.findNearest(game.ship.x, game.ship.y, 220);
    this.cancel();
    game.hudDirty = true;
    if (node) {
      node.discovered = true;
      game.resources.addScore(150);
      game.hud.showDiscoveryCard(game, node, !autoTimedOut);
      game.audio.playDiscoveryBell(game.eraCtrl.isAncient);
    } else {
      game.flashNotice(
        autoTimedOut ? '本次扫测范围内未发现站点。' : '古今验证吻合度 99% · 当前海域无站点'
      );
    }
  }
  drawWaveform(ancient) {
    const ctx = this.ctxWave,
      w = this.canvasWave.width,
      h = this.canvasWave.height,
      pad = 24,
      width = w - pad * 2;
    const xAt = (value) => pad + (value / 100) * width;
    const now = performance.now();
    if (now >= this.missUntil && this.box.dataset.feedback) delete this.box.dataset.feedback;
    const percent = String(Math.min(100, Math.floor(this.progress)));
    if (this.percent.textContent !== percent) this.percent.textContent = percent;
    ctx.fillStyle = ancient ? '#eee5ce' : '#0c2534';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ancient ? '#ccbea5' : '#294754';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = pad; x < w; x += width / 10) {
      ctx.moveTo(x, 8);
      ctx.lineTo(x, h - 20);
    }
    for (let y = 12; y < h - 16; y += 18) {
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
    }
    ctx.stroke();
    const lo = xAt(Math.max(0, this.peakTarget - 20)),
      hi = xAt(Math.min(100, this.peakTarget + 20));
    ctx.fillStyle = 'rgba(223,171,64,' + (0.22 + 0.08 * Math.sin(this.wavePhase * 2)) + ')';
    ctx.fillRect(lo, 7, hi - lo, h - 26);
    ctx.strokeStyle = ancient ? '#876321' : '#e7c875';
    ctx.lineWidth = 2;
    ctx.strokeRect(lo, 7, hi - lo, h - 26);
    const seed = this.target ? this.target.depthTuo : 12;
    const signal = (v) => {
      const a = (v - 0.45 - seed * 0.002) / 0.155,
        b = (v - 0.76) / 0.085;
      const envelope = ancient
        ? 0.18 + 0.59 * Math.exp(-a * a) + 0.16 * Math.exp(-b * b)
        : 0.22 + 0.47 * Math.exp(-a * a) + 0.24 * Math.exp(-b * b);
      const ripple =
        Math.sin(v * (ancient ? 32 : 94) + this.wavePhase) * Math.cos(v * 19 - this.wavePhase * 0.64);
      return h - 24 - (envelope + ripple * (ancient ? 0.055 : 0.12)) * (h - 24);
    };
    const grad = ctx.createLinearGradient(0, 14, 0, h - 22);
    grad.addColorStop(0, ancient ? 'rgba(55,114,94,.42)' : 'rgba(104,224,199,.43)');
    grad.addColorStop(1, 'rgba(86,159,140,.02)');
    ctx.beginPath();
    for (let x = 0; x <= width; x += 2) {
      const y = signal(x / width);
      if (x) ctx.lineTo(pad + x, y);
      else ctx.moveTo(pad, y);
    }
    ctx.strokeStyle = ancient ? '#356658' : '#9ae6d1';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.lineTo(w - pad, h - 22);
    ctx.lineTo(pad, h - 22);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    const val = this.value,
      x = xAt(val),
      y = signal(val / 100);
    ctx.strokeStyle =
      now < this.missUntil ? (ancient ? '#a8382b' : '#ffac91') : ancient ? '#76531c' : '#f6d998';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 5);
    ctx.lineTo(x, h - 20);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(x, y, this.inBand ? 4.8 : 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '13px Consolas, monospace';
    ctx.fillStyle = ancient ? '#574b36' : '#c0ded6';
    ctx.textAlign = 'left';
    ctx.fillText(ancient ? '400 nm' : '0 dB', pad, h - 4);
    ctx.textAlign = 'right';
    ctx.fillText(ancient ? '700 nm' : '60 dB', w - pad, h - 4);
    ctx.textAlign = 'center';
    ctx.fillText(now < this.missUntil ? '偏离金带' : this.inBand ? '可锁定' : '等待金带', w / 2, h - 4);
    ctx.textAlign = 'left';
  }
}
