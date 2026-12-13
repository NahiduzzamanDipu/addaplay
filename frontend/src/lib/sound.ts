// Zero-dependency Web Audio API synthesizer + mobile haptics

class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public hapticsEnabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.hapticsEnabled || typeof navigator === 'undefined') return;
    if (typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore on unsupported platforms
      }
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.12,
    delay = 0
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public pop(): void {
    this.playTone(540, 0.09, 'triangle', 0.11);
    this.vibrate(12);
  }

  public join(): void {
    this.playTone(440, 0.11, 'sine', 0.1, 0);
    this.playTone(660, 0.14, 'sine', 0.1, 0.08);
    this.vibrate(18);
  }

  public countdownTick(final = false): void {
    this.playTone(final ? 880 : 520, final ? 0.25 : 0.12, 'triangle', 0.14);
    this.vibrate(final ? [30, 20, 40] : 15);
  }

  public cardFlip(): void {
    this.playTone(320, 0.08, 'sine', 0.09, 0);
    this.playTone(590, 0.1, 'triangle', 0.09, 0.05);
    this.vibrate(20);
  }

  public voteLock(): void {
    this.playTone(480, 0.09, 'square', 0.06, 0);
    this.playTone(720, 0.13, 'triangle', 0.1, 0.06);
    this.vibrate(24);
  }

  public elimination(): void {
    this.playTone(340, 0.18, 'sawtooth', 0.08, 0);
    this.playTone(255, 0.22, 'sawtooth', 0.08, 0.16);
    this.playTone(190, 0.34, 'sawtooth', 0.09, 0.34);
    this.vibrate([40, 30, 80]);
  }

  public victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === 3 ? 0.45 : 0.15, 'triangle', 0.13, idx * 0.11);
    });
    this.vibrate([30, 25, 30, 25, 90]);
  }

  public spinClick(): void {
    this.playTone(640, 0.05, 'triangle', 0.08);
    this.vibrate(8);
  }
}

export const soundEngine = new SoundEngine();
