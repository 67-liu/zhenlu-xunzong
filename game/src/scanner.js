/**
 * scanner.js
 * 古法「望水辨色·投铅探底」⇄ 现代「多波束·高光谱锁定」探测系统与谐振波形小游戏
 */

export class Scanner {
  constructor() {
    this.scanning = false;
    this.target = null;
    this.progress = 0;       // 0 ~ 100
    this.pulseRadius = 60;   // 画布水波脉冲半径
    this.wavePhase = 0;
    this.peakTarget = 65;    // 目标共振峰值区间 60~75
    this.canvasWave = null;
    this.ctxWave = null;
  }

  initWaveformCanvas(canvas) {
    this.canvasWave = canvas;
    if (canvas) this.ctxWave = canvas.getContext('2d');
  }

  start(game, targetNode) {
    if (this.scanning) return;
    this.scanning = true;
    this.target = targetNode || game.worldMap.findNearest(game.ship.x, game.ship.y, 160);
    this.progress = 0;
    this.pulseRadius = 60;
    this.peakTarget = Math.floor(45 + Math.random() * 35); // 随机生成锁定峰位

    const scanUi = document.getElementById('scan-progress');
    if (scanUi) scanUi.classList.remove('hidden');

    if (game.audio) {
      game.audio.playScanPulse(game.eraCtrl.isAncient);
    }

    const msg = game.eraCtrl.isAncient
      ? `【望水辨色】更夫伏身船舷，望水下暗礁反光，提牛油铅锤探底……`
      : `【多波束扫测】启动宽带相控阵换能器，多频脉冲穿透水层探测水深剖面……`;
    game.log(msg);
  }

  cancel() {
    this.scanning = false;
    this.target = null;
    this.progress = 0;
    const scanUi = document.getElementById('scan-progress');
    if (scanUi) scanUi.classList.add('hidden');
  }

  advance(game) {
    if (!this.scanning) return;

    // 波纹扩散
    this.pulseRadius += 2.2;
    if (this.pulseRadius > 260) this.pulseRadius = 40;

    // 扫描进度累加
    this.progress += 0.45;
    this.wavePhase += 0.08;

    const percentEl = document.getElementById('scan-percent');
    if (percentEl) percentEl.textContent = Math.min(100, Math.floor(this.progress));

    // 绘制波形交互
    this.drawWaveform(game.eraCtrl.isAncient);

    // 自动扫描完成
    if (this.progress >= 100) {
      this.complete(game, true);
    }
  }

  calibrate(game) {
    if (!this.scanning) return;
    // 检查当前波峰是否在黄金共振区间
    const curWaveVal = Math.sin(this.wavePhase * 2) * 50 + 50;
    const diff = Math.abs(curWaveVal - this.peakTarget);
    const success = diff < 20;

    if (success) {
      game.resources.addScore(100);
      const bonusMsg = game.eraCtrl.isAncient
        ? '【水色辨准】牛油铅锤精准落入礁缝！粘起完整珊瑚活沙与贝瓷！绩点 +100'
        : '【声呐共振锁定】高信噪比多波束回波闭合！获取高保真海底数字高程模型！积分 +100';
      game.log(bonusMsg);
      this.complete(game, false);
    } else {
      const failMsg = game.eraCtrl.isAncient
        ? '【落铅偏倚】水流湍急，铅锤擦滑礁石，需重新调和船位。'
        : '【回波失锁】海面微气泡干扰，信噪比过低，未能捕获稳定反射。';
      game.log(failMsg);
    }
  }

  complete(game, autoTimedOut) {
    const node = this.target || game.worldMap.findNearest(game.ship.x, game.ship.y, 220);
    this.cancel();

    if (node) {
      node.discovered = true;
      game.resources.addScore(150);
      game.hud.showDiscoveryCard(game, node);
      if (game.audio) {
        game.audio.playDiscoveryBell(game.eraCtrl.isAncient);
      }
    }
  }

  drawWaveform(isAncient) {
    if (!this.ctxWave || !this.canvasWave) return;
    const ctx = this.ctxWave;
    const w = this.canvasWave.width;
    const h = this.canvasWave.height;

    ctx.clearRect(0, 0, w, h);

    // 背景标尺
    ctx.strokeStyle = isAncient ? 'rgba(120, 95, 65, 0.2)' : 'rgba(0, 229, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    // 目标金色共振峰区域
    const targetX = (this.peakTarget / 100) * w;
    ctx.fillStyle = isAncient ? 'rgba(194, 149, 67, 0.25)' : 'rgba(100, 255, 218, 0.3)';
    ctx.fillRect(targetX - 18, 0, 36, h);

    // 正弦/调频波纹
    ctx.beginPath();
    for (let x = 0; x < w; x += 3) {
      const angle = (x / w) * Math.PI * 4 + this.wavePhase;
      const y = h * 0.5 + Math.sin(angle) * (h * 0.35) * Math.cos(angle * 0.4);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = isAncient ? '#a6281e' : '#00e5ff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
