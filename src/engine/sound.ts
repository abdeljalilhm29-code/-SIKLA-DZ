class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(enabled: boolean) { this.enabled = enabled; }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'triangle', gainPeak = 0.12, delay = 0, endFreq?: number) {
    const ctx = this.getContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(start); osc.stop(start + duration + 0.02);
  }

  // Short filtered noise burst: the dry wooden/plastic contact heard when a die hits a tabletop.
  private clack(duration: number, peak: number, frequency: number, delay = 0, low = false) {
    const ctx = this.getContext();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const envelope = Math.pow(1 - i / sampleCount, low ? 3.8 : 5.5);
      channel[i] = (Math.random() * 2 - 1) * envelope;
    }
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = buffer;
    filter.type = low ? 'lowpass' : 'bandpass';
    filter.frequency.setValueAtTime(frequency, ctx.currentTime + delay);
    filter.Q.value = low ? 0.7 : 1.15;
    const start = ctx.currentTime + delay;
    gain.gain.setValueAtTime(peak, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    source.start(start); source.stop(start + duration + 0.01);
  }

  playClick() { this.tone(540, 0.055, 'sine', 0.08); }

  playDiceRoll() {
    // A quick wooden-table rattle: several irregular, diminishing contacts.
    this.clack(0.19, 0.095, 1850, 0);
    this.clack(0.12, 0.075, 1450, 0.075);
    this.clack(0.15, 0.072, 2050, 0.17);
    this.clack(0.11, 0.052, 1180, 0.29, true);
    this.tone(168, 0.16, 'triangle', 0.045, 0.04, 112);
  }

  playDiceBounce() {
    this.clack(0.075, 0.105, 1350, 0);
    this.clack(0.045, 0.045, 820, 0.018, true);
    this.tone(142, 0.075, 'sine', 0.045, 0, 92);
  }

  playDiceSettle() {
    this.clack(0.065, 0.085, 1650, 0);
    this.clack(0.045, 0.035, 900, 0.028, true);
    this.tone(205, 0.055, 'triangle', 0.035, 0.01, 150);
  }

  playStepHop() { this.tone(420, 0.055, 'triangle', 0.1, 0, 520); }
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
    [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) =>
      this.tone(n, 0.22, 'triangle', 0.14, idx * 0.11)
    );
  }
}

export const soundEngine = new SoundEngine();
