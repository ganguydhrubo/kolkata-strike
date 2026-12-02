import type { WeaponId } from './types';

class KolkataAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.7;
  private muted = false;

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildNoiseBuffer() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.0;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ready(): boolean {
    if (this.muted || this.volume <= 0.001) return false;
    return Boolean(this.ctx && this.masterGain && this.noiseBuffer && this.ctx.state === 'running');
  }

  public playGunshot(weaponId: WeaponId, distanceAttenuation = 1) {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const pitchVar = 0.92 + Math.random() * 0.16;
    const gainScale = Math.max(0.05, Math.min(1, distanceAttenuation));

    // Noise burst layer
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    // Low punch oscillator layer
    const osc = this.ctx.createOscillator();
    const oscEnv = this.ctx.createGain();

    if (weaponId === 'agni7') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150 * pitchVar, now);
      filter.Q.value = 0.9;
      env.gain.setValueAtTime(0.45 * gainScale, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
      oscEnv.gain.setValueAtTime(0.35 * gainScale, now);
      oscEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    } else if (weaponId === 'banga9') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1400 * pitchVar, now);
      env.gain.setValueAtTime(0.32 * gainScale, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.06);
      oscEnv.gain.setValueAtTime(0.2 * gainScale, now);
      oscEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    } else if (weaponId === 'hooghly') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200 * pitchVar, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.38);
      env.gain.setValueAtTime(0.68 * gainScale, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(130 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
      oscEnv.gain.setValueAtTime(0.55 * gainScale, now);
      oscEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    } else if (weaponId === 'dakshina12') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600 * pitchVar, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.28);
      env.gain.setValueAtTime(0.65 * gainScale, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.2);
      oscEnv.gain.setValueAtTime(0.5 * gainScale, now);
      oscEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else {
      // Shakti-45 Pistol
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1650 * pitchVar, now);
      env.gain.setValueAtTime(0.36 * gainScale, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);
      oscEnv.gain.setValueAtTime(0.28 * gainScale, now);
      oscEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    }

    noise.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    osc.connect(oscEnv);
    oscEnv.connect(this.masterGain);

    noise.start(now);
    noise.stop(now + 0.45);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playReload() {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const clicks = [0, 0.32, 0.65];
    const freqs = [520, 680, 940];
    clicks.forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freqs[idx], now + offset);
      osc.frequency.exponentialRampToValueAtTime(freqs[idx] * 0.6, now + offset + 0.05);
      gain.gain.setValueAtTime(0.14, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  public playFootstep(sprint: boolean) {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = (sprint ? 520 : 380) * (0.9 + Math.random() * 0.2);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(sprint ? 0.13 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.08);
  }

  public playHitMarker(headshot: boolean) {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = headshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1480 : 960, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2100 : 620, now + 0.065);
    gain.gain.setValueAtTime(headshot ? 0.26 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playElimination() {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [660, 880, 1175].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.2, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.18);
    });
  }

  public playHurt() {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.16);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playMatchStart() {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [330, 440, 554, 659].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.22, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.38);
    });
  }

  public playMatchEnd(victory: boolean) {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = victory ? [392, 494, 587, 784] : [330, 294, 247, 196];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = victory ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.13);
      gain.gain.setValueAtTime(0.2, now + i * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.13 + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.13);
      osc.stop(now + i * 0.13 + 0.48);
    });
  }

  public playPickup() {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [523, 784].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.06);
      gain.gain.setValueAtTime(0.16, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.15);
    });
  }

  public playJumpPad() {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.24);
    osc2.frequency.setValueAtTime(320, now);
    osc2.frequency.exponentialRampToValueAtTime(1320, now + 0.26);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.32);
    osc2.stop(now + 0.32);
  }

  public playDoubleJump() {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.12);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.12);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.14);
  }

  public playSlide() {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.34);
    filter.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.38);
  }

  public playExplosion(distanceAttenuation = 1) {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const scale = Math.max(0.12, Math.min(1, distanceAttenuation));

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.65);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.75 * scale, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    noise.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.72);

    const boom = this.ctx.createOscillator();
    const boomEnv = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(135, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.48);
    boomEnv.gain.setValueAtTime(0.68 * scale, now);
    boomEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    boom.connect(boomEnv);
    boomEnv.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.52);
  }
}

export const audioEngine = new KolkataAudioEngine();
