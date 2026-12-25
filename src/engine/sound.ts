class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.12,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  /** Short filtered surface noise gives the die a dry wooden-table texture. */
  private surfaceNoise(
    duration: number,
    peak: number,
    delay = 0,
    lowPassHz = 2600,
    highPassHz = 180
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const frameCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      const fade = Math.pow(1 - i / frameCount, 1.35);
      samples[i] = (Math.random() * 2 - 1) * fade;
    }

    const source = ctx.createBufferSource();
    const highPass = ctx.createBiquadFilter();
    const lowPass = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;

    source.buffer = buffer;
    highPass.type = 'highpass';
    highPass.frequency.setValueAtTime(highPassHz, start);
    lowPass.type = 'lowpass';
    lowPass.frequency.setValueAtTime(lowPassHz, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(peak, start + Math.min(0.009, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    source.connect(highPass);
    highPass.connect(lowPass);
    lowPass.connect(gain);
    gain.connect(ctx.destination);
    source.start(start);
    source.stop(start + duration + 0.015);
  }

  /** A compact hollow knock plus a crisp contact tick, like a die on wood. */
  private woodKnock(intensity = 1, delay = 0) {
    this.surfaceNoise(0.045, 0.052 * intensity, delay, 4200, 520);
    this.tone(158, 0.105, 'sine', 0.105 * intensity, delay, 88);
    this.tone(510, 0.026, 'triangle', 0.035 * intensity, delay, 275);
  }

  playClick() {
    this.tone(540, 0.055, 'sine', 0.08);
  }

  /** A short rolling scrape with irregular wooden clacks at the start. */
  playDiceRoll() {
    this.surfaceNoise(0.48, 0.043, 0, 2300, 230);
    this.woodKnock(0.88, 0.015);
    this.woodKnock(0.68, 0.14);
    this.woodKnock(0.54, 0.30);
    this.woodKnock(0.38, 0.43);
  }

  playDiceBounce() {
    this.woodKnock(0.62);
  }

  playDiceSettle() {
    this.woodKnock(0.76, 0);
    this.woodKnock(0.34, 0.045);
    this.surfaceNoise(0.075, 0.018, 0.012, 1800, 300);
  }

  playStepHop() {
    this.tone(420, 0.055, 'triangle', 0.1, 0, 520);
  }

  playExitHome() {
    this.tone(392, 0.09, 'sine', 0.12, 0, 523);
    this.tone(587, 0.12, 'sine', 0.12, 0.07);
  }

  playCapture() {
    this.tone(260, 0.14, 'sawtooth', 0.14, 0, 110);
    this.tone(520, 0.12, 'triangle', 0.12, 0.08, 720);
  }

  playReachFinish() {
    this.tone(523.25, 0.1, 'sine', 0.12, 0);
    this.tone(659.25, 0.1, 'sine', 0.12, 0.08);
    this.tone(783.99, 0.18, 'sine', 0.14, 0.16);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((note, index) => {
      this.tone(note, 0.22, 'triangle', 0.14, index * 0.11);
    });
  }
}

export const soundEngine = new SoundEngine();
