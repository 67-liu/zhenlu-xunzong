/**
 * audio.js
 * Web Audio 程序化音效引擎（免外部音频文件，百分之百离线可靠）
 * - 古法模式：中国五声调式（宫商角徵羽）、木鱼击节、铜锣清鸣、海浪拍舷
 * - 现代模式：高频声呐脉冲平移（FM chirp）、多波束扫描嗡鸣、数据握手蜂鸣
 */

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
  }

  ensureContext() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    } catch {}
  }

  unlockOnGesture() {
    // 微信 iOS/Android 首次手指触屏时预解锁音频管道，不强制打扰静音偏好，仅激活 AudioContext
    this.ensureContext();
  }

  toggle() {
    this.ensureContext();
    this.enabled = !this.enabled;
    const btn = document.getElementById('btn-sound');
    if (btn) btn.setAttribute('aria-pressed', this.enabled ? 'true' : 'false');
    return this.enabled;
  }

  playEraSwitch(toModern) {
    if (!this.enabled || !this.ctx) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    if (toModern) {
      // 现代电子扫频脉冲：自低频 220Hz 升至 880Hz
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.35);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    } else {
      // 古法铜锣余韵：基频 392Hz (G4) 泛音振荡
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.8);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.8);
    }
  }

  playScanPulse(isAncient) {
    if (!this.enabled || !this.ctx) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (isAncient) {
      // 木鱼击水声：短促木质冲击
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    } else {
      // 声呐 Chirp
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, now);
      osc.frequency.linearRampToValueAtTime(2400, now + 0.15);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    }

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playSplash(isAncient) {
    if (!this.enabled || !this.ctx) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    // 白噪声水浪浪花
    const bufferSize = this.ctx.sampleRate * 0.25;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

    noise.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  playDiscoveryBell(isAncient) {
    if (!this.enabled || !this.ctx) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    // 发现成就和弦（五声羽调 / 现代大三和弦）
    const freqs = isAncient ? [440, 523.25, 659.25] : [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isAncient ? 'triangle' : 'sine';
      osc.frequency.value = f;

      const tStart = now + idx * 0.08;
      gain.gain.setValueAtTime(0.15, tStart);
      gain.gain.exponentialRampToValueAtTime(0.001, tStart + 0.8);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(tStart);
      osc.stop(tStart + 0.85);
    });
  }
}
