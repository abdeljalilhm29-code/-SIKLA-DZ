class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private diceRollAudio: HTMLAudioElement | null = null;

  constructor() {
    // Fetch and decode the supplied recording before the first roll so playback
    // can start immediately alongside the 3D animation.
    if (typeof window !== 'undefined') {
      this.diceRollAudio = new Audio('/sounds/Dice_Roll_Sound_Effect_~_Rolling_dice_sound(48k).mp3');
      this.diceRollAudio.preload = 'auto';
      this.diceRollAudio.volume = 0.95;
      this.diceRollAudio.load();
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled && this.diceRollAudio) {
      this.diceRollAudio.pause();
      this.diceRollAudio.currentTime = 0;
    }
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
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
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    }

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  playClick() {
    this.tone(540, 0.055, 'sine', 0.08);
  }

  playDiceRoll() {
    if (!this.enabled || typeof window === 'undefined') return;
    if (!this.diceRollAudio) {
      this.diceRollAudio = new Audio('/sounds/Dice_Roll_Sound_Effect_~_Rolling_dice_sound(48k).mp3');
      this.diceRollAudio.preload = 'auto';
      this.diceRollAudio.volume = 0.95;
      this.diceRollAudio.load();
    }
    this.diceRollAudio.pause();
    this.diceRollAudio.currentTime = 0;
    void this.diceRollAudio.play().catch(() => {});
  }

  // The supplied recording includes the complete roll and settling sequence.
  // Keep the hooks for the original 3D animation without layering synthetic dice sounds.
  playDiceBounce() {}

  playDiceSettle() {}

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
    notes.forEach((n, idx) => {
      this.tone(n, 0.22, 'triangle', 0.14, idx * 0.11);
    });
  }
}

export const soundEngine = new SoundEngine();
