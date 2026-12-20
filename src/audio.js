/**
 * 纯 Web Audio API 程序化解压音效引擎（零外部音频依赖）
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastBrushTime = 0;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  /**
   * 播放白噪音滤波音效（根据鼠标手劲 intensity: 0~1 动态调节音调、音量与节奏）
   */
  playNoiseBurst(type = 'foam', intensity = 0.45) {
    const now = performance.now();
    const minInterval = Math.max(42, 95 - intensity * 48);
    if (now - this.lastBrushTime < minInterval) return;
    this.lastBrushTime = now;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const duration = type === 'dry' ? 0.14 : 0.085;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (0.25 + intensity * 0.28);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const volBoost = 0.75 + intensity * 0.75;

    if (type === 'foam') {
      filter.type = 'bandpass';
      filter.frequency.value = 2100 + intensity * 1400 + Math.random() * 400;
      filter.Q.value = 2.0;
      gain.gain.setValueAtTime(0.11 * volBoost, ctx.currentTime);
    } else if (type === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 950 + intensity * 1100 + Math.random() * 350;
      filter.Q.value = 0.9;
      gain.gain.setValueAtTime(0.14 * volBoost, ctx.currentTime);
    } else if (type === 'dry') {
      filter.type = 'lowpass';
      filter.frequency.value = 460 + intensity * 260 + Math.random() * 100;
      gain.gain.setValueAtTime(0.13 * volBoost, ctx.currentTime);
    } else {
      filter.type = 'highpass';
      filter.frequency.value = 3000 + intensity * 900;
      gain.gain.setValueAtTime(0.09 * volBoost, ctx.currentTime);
    }

    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  /**
   * 播放清脆弹出声（清理口袋隐患/按钮点击）
   */
  playPop(pitch = 560) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.65, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.11);
  }

  /**
   * 播放步骤完成提示音
   */
  playStepDone() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = ctx.currentTime + idx * 0.06;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }

  /**
   * 播放收银/购买成功音效
   */
  playCash() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [880, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = ctx.currentTime + idx * 0.055;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  /**
   * 播放用错药水腐蚀警告音
   */
  playErrorBuzz() {
    const now = performance.now();
    if (now - this.lastBrushTime < 180) return;
    this.lastBrushTime = now;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(110, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
  }
}

export const sound = new SoundEngine();
