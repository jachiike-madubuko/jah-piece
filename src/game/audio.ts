/**
 * Zero-dependency procedural Web Audio sound synthesizer for Azure Horizon.
 * Safe in headless browsers (gracefully no-ops if AudioContext is unavailable/suspended).
 */

class NauticalAudioEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public playTone(freq: number, duration: number, type: OscillatorType = 'triangle', gainPeak = 0.08, endFreq?: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playJump() {
    this.playTone(210, 0.14, 'sine', 0.07, 420);
  }

  public playGather() {
    this.playTone(520, 0.12, 'triangle', 0.08, 780);
    setTimeout(() => this.playTone(780, 0.16, 'triangle', 0.07, 1040), 75);
  }

  public playCraft() {
    this.playTone(320, 0.18, 'square', 0.06, 210);
    setTimeout(() => this.playTone(660, 0.2, 'triangle', 0.08, 880), 90);
  }

  public playCook() {
    this.playTone(440, 0.12, 'sine', 0.07, 560);
    setTimeout(() => this.playTone(587, 0.15, 'sine', 0.07, 740), 110);
  }

  public playDiceRoll() {
    this.playTone(480, 0.06, 'square', 0.04, 340);
    setTimeout(() => this.playTone(590, 0.06, 'square', 0.04, 420), 65);
    setTimeout(() => this.playTone(720, 0.09, 'triangle', 0.06, 660), 130);
  }

  public playSlash() {
    this.playTone(340, 0.14, 'sawtooth', 0.07, 110);
  }

  public playCannon() {
    this.playTone(130, 0.35, 'sawtooth', 0.12, 38);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.24, 'triangle', 0.08), i * 110);
    });
  }

  public playSailHorn() {
    this.playTone(196, 0.38, 'sawtooth', 0.06, 220);
  }
}

export const soundFx = new NauticalAudioEngine();
