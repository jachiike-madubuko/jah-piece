/**
 * Zero-dependency procedural Web Audio soundscape & SFX synthesizer for Azure Horizon.
 * Supports 4 live-switchable audio profiles: Grand Line Brass, Shonen Synth, Ocean Foley, and Muted.
 * Safe in headless browsers (gracefully no-ops if AudioContext is unavailable/suspended).
 */

import { AudioSoundscapeId } from './variations';

class NauticalAudioEngine {
  private ctx: AudioContext | null = null;
  private oceanNode: AudioBufferSourceNode | null = null;
  private oceanGain: GainNode | null = null;
  public muted = false;
  public profile: AudioSoundscapeId = 'brass';

  private ensureContext(): AudioContext | null {
    if (this.muted || this.profile === 'muted' || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    if (muted) {
      this.stopAmbientSurf();
    } else if (this.profile !== 'muted') {
      this.updateAmbientSurf(this.profile === 'ocean' ? 0.045 : 0.018);
    }
  }

  public setProfile(profile: AudioSoundscapeId) {
    this.profile = profile;
    this.muted = profile === 'muted';
    if (this.muted) {
      this.stopAmbientSurf();
      return;
    }
    // Audible signature preview chord so switching profiles on the HUD is felt immediately
    if (profile === 'brass') {
      this.updateAmbientSurf(0.018);
      this.playTone(220, 0.22, 'sawtooth', 0.055, 224);
      setTimeout(() => this.playTone(329.63, 0.28, 'sawtooth', 0.055), 85);
    } else if (profile === 'synth') {
      this.updateAmbientSurf(0.01);
      this.playTone(330, 0.1, 'square', 0.045, 440);
      setTimeout(() => this.playTone(554.37, 0.14, 'square', 0.045, 659.25), 70);
    } else if (profile === 'ocean') {
      this.updateAmbientSurf(0.052);
      this.playNoiseBurst(0.28, 420, 0.05);
    }
  }

  private stopAmbientSurf() {
    if (this.oceanGain && this.ctx) {
      try {
        this.oceanGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      } catch {
        // ignore
      }
    }
    if (this.oceanNode) {
      try {
        this.oceanNode.stop();
        this.oceanNode.disconnect();
      } catch {
        // ignore
      }
      this.oceanNode = null;
      this.oceanGain = null;
    }
  }

  public updateAmbientSurf(targetGain = 0.024) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.oceanNode) {
      try {
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.996 * b0 + white * 0.04;
          b1 = 0.985 * b1 + white * 0.08;
          data[i] = (b0 + b1) * 0.45;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 340;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 0.4);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start();

        this.oceanNode = source;
        this.oceanGain = gain;
      } catch {
        // ignore in headless contexts
      }
    } else if (this.oceanGain) {
      try {
        this.oceanGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.2);
      } catch {
        // ignore
      }
    }
  }

  public playNoiseBurst(duration: number, cutoffHz = 900, peak = 0.06) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const length = Math.max(128, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = cutoffHz;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch {
      // ignore
    }
  }

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    endFreq?: number,
  ) {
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
    if (this.profile === 'synth') {
      this.playTone(260, 0.12, 'square', 0.05, 580);
    } else if (this.profile === 'ocean') {
      this.playNoiseBurst(0.11, 750, 0.045);
    } else {
      this.playTone(210, 0.14, 'sine', 0.07, 420);
    }
  }

  public playDodge() {
    if (this.profile === 'synth') {
      this.playTone(640, 0.11, 'square', 0.05, 220);
    } else {
      this.playNoiseBurst(0.14, 1400, 0.06);
      this.playTone(320, 0.12, 'triangle', 0.045, 540);
    }
  }

  public playGather() {
    const oscType: OscillatorType = this.profile === 'synth' ? 'square' : 'triangle';
    this.playTone(520, 0.12, oscType, 0.065, 780);
    setTimeout(() => this.playTone(780, 0.16, oscType, 0.06, 1040), 75);
  }

  public playCraft() {
    this.playTone(320, 0.18, 'square', 0.06, 210);
    setTimeout(() => this.playTone(660, 0.2, 'triangle', 0.075, 880), 90);
  }

  public playCook() {
    this.playTone(440, 0.12, 'sine', 0.07, 560);
    setTimeout(() => this.playTone(587, 0.15, 'sine', 0.07, 740), 110);
  }

  public playDiceRoll() {
    this.playTone(480, 0.06, 'square', 0.04, 340);
    setTimeout(() => this.playTone(590, 0.06, 'square', 0.04, 420), 65);
    setTimeout(() => this.playTone(720, 0.09, 'triangle', 0.055, 660), 130);
  }

  public playSlash() {
    if (this.profile === 'synth') {
      this.playTone(520, 0.11, 'square', 0.06, 140);
    } else if (this.profile === 'ocean') {
      this.playNoiseBurst(0.12, 1800, 0.07);
      this.playTone(180, 0.1, 'triangle', 0.06, 90);
    } else {
      this.playTone(340, 0.14, 'sawtooth', 0.07, 110);
    }
  }

  public playCannon() {
    this.playNoiseBurst(0.28, 220, 0.11);
    this.playTone(130, 0.35, 'sawtooth', 0.11, 38);
  }

  public playBossTelegraph() {
    if (this.profile === 'synth') {
      this.playTone(440, 0.14, 'square', 0.06, 290);
      setTimeout(() => this.playTone(290, 0.18, 'square', 0.06, 220), 120);
    } else {
      this.playTone(174.6, 0.26, 'sawtooth', 0.085, 130.8);
      setTimeout(() => this.playTone(233.1, 0.22, 'sawtooth', 0.07, 155.6), 110);
    }
  }

  public playBossPhase2() {
    const notes = this.profile === 'synth' ? [220, 330, 440, 660] : [146.8, 220, 293.7, 440];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.34, 'sawtooth', 0.08, n * 1.05), i * 85);
    });
  }

  public playSeaGateUnlock() {
    const notes = [196, 246.9, 293.7, 392];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.36, 'sawtooth', 0.07), i * 110);
    });
  }

  public playFeastFanfare() {
    const notes = [392, 493.88, 587.33, 783.99, 659.25, 783.99];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.19, 'triangle', 0.075), i * 95);
    });
  }

  public playNewsCoo() {
    this.playTone(784, 0.11, 'sine', 0.06, 1046.5);
    setTimeout(() => this.playTone(1046.5, 0.18, 'sine', 0.065), 115);
  }

  public playVictory() {
    const oscType: OscillatorType = this.profile === 'synth' ? 'square' : 'triangle';
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.24, oscType, 0.075), i * 110);
    });
  }

  public playSailHorn() {
    this.playTone(196, 0.38, 'sawtooth', 0.06, 220);
  }

  public playAlarmBell() {
    const notes = [660, 523.25, 660, 523.25];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.16, 'sawtooth', 0.065, n * 0.96), i * 130);
    });
  }

  /** Subtle <60ms tactile tick when navigating menu/modal focus via keyboard or PS5 D-pad. */
  public playUiFocus() {
    this.playTone(540, 0.045, 'triangle', 0.032, 620);
  }

  /** Crisp confirm chime on button activation. */
  public playUiConfirm() {
    this.playTone(620, 0.075, 'triangle', 0.045, 840);
  }

  /** Soft descending tick on Cancel / Back / Close. */
  public playUiCancel() {
    this.playTone(420, 0.075, 'sine', 0.04, 290);
  }

  /** Low muted buzz when pressing a recharging/locked/out-of-stamina action. */
  public playUiError() {
    this.playTone(170, 0.1, 'sawtooth', 0.045, 130);
  }
}

export const soundFx = new NauticalAudioEngine();

